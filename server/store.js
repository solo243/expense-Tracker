import {MongoClient} from "mongodb";
import {LEGACY_OWNER,identity,scopeCollection} from "./scope.js";
let clientPromise;
export async function database(){
 if(!process.env.MONGODB_URI)throw Error("Database connection is not configured");
 if(!clientPromise){
  // Serverless app: a small warm pool, short idle window and bounded timeouts limit Atlas connections.
  const client=new MongoClient(process.env.MONGODB_URI,{maxPoolSize:4,minPoolSize:0,maxIdleTimeMS:25000,serverSelectionTimeoutMS:10000,connectTimeoutMS:8000,socketTimeoutMS:12000,waitQueueTimeoutMS:4000,appName:"Ledger"});
  clientPromise=client.connect().catch(e=>{clientPromise=undefined;throw e});
 }
 return (await clientPromise).db("ledger");
}
export async function close(){if(clientPromise){await (await clientPromise).close();clientPromise=undefined}}
export async function collections(){
 const db=await database();
 const prefix=process.env.LEDGER_QA_PREFIX||"";
 if(prefix&&!/^qa_[a-f0-9]{16}_$/.test(prefix))throw Error("Invalid test prefix");
 return {loans:db.collection(prefix+"personal_loans"),groups:db.collection(prefix+"trip_groups"),tx:db.collection(prefix+"transactions"),budgets:db.collection(prefix+"budgets"),goals:db.collection(prefix+"goals"),metadata:db.collection(prefix+"metadata"),accounts:db.collection(prefix+"auth_accounts"),sessions:db.collection(prefix+"auth_sessions"),attempts:db.collection(prefix+"auth_attempts"),users:db.collection(prefix+"v2_users"),userSessions:db.collection(prefix+"v2_sessions"),userTx:db.collection(prefix+"v2_transactions"),userBudgets:db.collection(prefix+"v2_budgets"),userGoals:db.collection(prefix+"v2_goals"),userMetadata:db.collection(prefix+"v2_metadata")};
}
export async function initialize(){
 const c=await collections();
 await Promise.all([c.loans.createIndex({"_id.owner":1}),c.groups.createIndex({members:1}),c.groups.createIndex({invite:1},{unique:true,sparse:true}),c.tx.createIndex({date:-1,createdAt:-1}),c.budgets.createIndex({month:1,category:1},{unique:true}),c.goals.createIndex({createdAt:-1}),c.sessions.createIndex({expiresAt:1},{expireAfterSeconds:0}),c.attempts.createIndex({expiresAt:1},{expireAfterSeconds:0}),c.users.createIndex({owner:1},{unique:true}),c.userSessions.createIndex({expiresAt:1},{expireAfterSeconds:0}),c.userTx.createIndex({"_id.owner":1,date:-1,createdAt:-1}),c.userBudgets.createIndex({"_id.owner":1,month:1,category:1}),c.userGoals.createIndex({"_id.owner":1,createdAt:-1}),c.userMetadata.createIndex({"_id.owner":1,"_id.key":1},{unique:true})]);
 return c;
}
const clean=({_id,...data})=>data;
async function records(owner){
 identity(owner);const c=await collections();
 if(owner===LEGACY_OWNER)return c;
 return {tx:scopeCollection(c.userTx,owner),budgets:scopeCollection(c.userBudgets,owner),goals:scopeCollection(c.userGoals,owner),metadata:scopeCollection(c.userMetadata,owner)};
}
export async function transactions(owner){const c=await records(owner);return (await c.tx.find({}).sort({date:-1,createdAt:-1}).toArray()).map(clean)}
export async function mutateTransaction(owner,method,value){
 const {tx}=await records(owner),key={_id:value.id};
 if(method==="DELETE"){await tx.deleteOne(key);return {status:200,data:{ok:true}}}
 if(method==="POST"){
  const now=Date.now();
  // Atomic insert-once by UUID; retried offline operations cannot duplicate records.
  const doc=await tx.findOneAndUpdate(key,{$setOnInsert:{...value,createdAt:now,updatedAt:now}},{upsert:true,returnDocument:"after",includeResultMetadata:false});
  return {status:201,data:{transaction:clean(doc)}};
 }
 const doc=await tx.findOneAndUpdate(key,{$set:{...value,updatedAt:Date.now()}},{returnDocument:"after",includeResultMetadata:false});
 return doc?{status:200,data:{transaction:clean(doc)}}:{status:404,data:{error:"Transaction not found"}};
}
export async function plan(owner){const {budgets,goals,metadata}=await records(owner);const [b,g,balances,statement,emis,forecastItems,forecastSettings]=await Promise.all([budgets.find({}).toArray(),goals.find({}).sort({createdAt:-1}).toArray(),metadata.findOne({_id:"balance-settings-v1"}),metadata.findOne({_id:"card-statement-v1"}),metadata.find({_id:{$regex:"^card-emi:"}}).sort({nextDate:1}).toArray(),metadata.find({_id:{$regex:"^forecast-item:"}}).sort({date:1}).toArray(),metadata.findOne({_id:"forecast-settings-v1"})]);return {budgets:b.map(clean),goals:g.map(clean),balances:balances?clean(balances):null,cardStatement:statement?clean(statement):null,cardEmis:emis.map(clean),forecastItems:forecastItems.map(clean),forecastSettings:forecastSettings?clean(forecastSettings):{reserve:0}}}
export async function writePlan(owner,p){
 const c=await records(owner);
 if(p.action==="cardStatement"){
  const {action,...value}=p;
  await c.metadata.updateOne({_id:"card-statement-v1"},{$set:value},{upsert:true});
 }else if(p.action==="cardEmi"){
  const {action,...value}=p;
  await c.metadata.updateOne({_id:"card-emi:"+p.id},{$set:value},{upsert:true});
 }else if(p.action==="removeCardEmi"){
  await c.metadata.deleteOne({_id:"card-emi:"+p.id});
 }else if(p.action==="forecastItem"){
  const {action,...value}=p;await c.metadata.updateOne({_id:"forecast-item:"+p.id},{$set:value},{upsert:true});
 }else if(p.action==="removeForecastItem"){
  await c.metadata.deleteOne({_id:"forecast-item:"+p.id});
 }else if(p.action==="forecastSettings"){
  await c.metadata.updateOne({_id:"forecast-settings-v1"},{$set:{reserve:p.reserve}},{upsert:true});
 }else if(p.action==="balances"){
  await c.metadata.updateOne({_id:"balance-settings-v1"},{$set:{bankOpening:p.bankOpening,cardLimit:p.cardLimit,cardOpeningDebt:p.cardOpeningDebt}},{upsert:true});
 }else if(p.action==="budget"){
  const key={_id:p.month+"|"+p.category};
  await c.budgets.updateOne(key,{$set:{month:p.month,category:p.category,amount:p.amount}},{upsert:true});
 }else if(p.action==="removeBudget"){
  await c.budgets.deleteOne({_id:p.month+"|"+p.category});
 }else if(p.action==="goal"){
  await c.goals.updateOne({_id:p.id},{$set:{id:p.id,name:p.name,target:p.target,saved:p.saved,deadline:p.deadline},$setOnInsert:{createdAt:Date.now()}},{upsert:true});
 }else{await c.goals.deleteOne({_id:p.id})}
}
