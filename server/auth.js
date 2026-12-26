import {randomBytes} from "node:crypto";
import {collections} from "./store.js";
import {equal,hash,keyMatches,normalizeUsername,passwordHash,validPassword,verifyPassword} from "./auth-core.js";
import {LEGACY_OWNER} from "./scope.js";
const COOKIE="ledger_session",MAX_AGE=60*60*24*365;
export const owner=LEGACY_OWNER;
export const json=(res,status,value)=>{res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");return res.status(status).json(value)};
function token(req){
 const raw=String(req.headers.cookie||"").split(/;\s*/).find(x=>x.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
 return typeof raw==="string"&&/^v[23]\.[A-Za-z0-9_-]{43}$/.test(raw)?raw:null;
}
export async function authenticate(req){
 const raw=token(req);if(!raw)return null;
 const c=await collections(),legacy=raw.startsWith("v2.");
 const row=await (legacy?c.sessions:c.userSessions).findOne({_id:hash(raw),expiresAt:{$gt:new Date()}});
 if(!row)return null;
 if(legacy){const account=await c.accounts.findOne({_id:"owner"},{projection:{username:1}});return account?{owner:LEGACY_OWNER,username:account.username}:null}
 if(!/^[a-f0-9]{64}$/.test(row.owner)||row.owner===LEGACY_OWNER||typeof row.username!=="string")return null;
 return {owner:row.owner,username:row.username};
}
export async function hasAccess(req){return Boolean(await authenticate(req))}
async function createSession(accountOwner,username){
 const legacy=accountOwner===LEGACY_OWNER;
 const raw=(legacy?"v2.":"v3.")+randomBytes(32).toString("base64url");
 const c=await collections(),now=new Date(),expiry=new Date(now.getTime()+MAX_AGE*1000);
 await (legacy?c.sessions:c.userSessions).insertOne({_id:hash(raw),createdAt:now,expiresAt:expiry,...(legacy?{}:{owner:accountOwner,username})});
 return COOKIE+"="+raw+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+MAX_AGE;
}
export async function revokeSession(req){
 const raw=token(req);
 if(raw){const c=await collections();await (raw.startsWith("v2.")?c.sessions:c.userSessions).deleteOne({_id:hash(raw)})}
 return COOKIE+"=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0";
}
export async function setupRequired(){
 const {accounts}=await collections();return !(await accounts.findOne({_id:"owner"},{projection:{_id:1}}));
}
export async function rateLimit(req,action,username){
 const {attempts}=await collections();
 const ip=String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||req.socket?.remoteAddress||"unknown").split(",")[0].trim().slice(0,100);
 async function limit(scope,window,max){
  const bucket=Math.floor(Date.now()/window),key=hash("ledger-auth-v3:"+scope+":"+bucket),expiry=new Date((bucket+2)*window);
  const filter={_id:key},update={$inc:{count:1},$setOnInsert:{expiresAt:expiry}};
  let result;try{result=await attempts.findOneAndUpdate(filter,update,{upsert:true,returnDocument:"after",includeResultMetadata:false})}
  catch(e){if(e?.code!==11000)throw e;result=await attempts.findOneAndUpdate(filter,update,{returnDocument:"after",includeResultMetadata:false})}
  return result&&result.count<=max;
 }
 if(!await limit("ip:"+ip,300000,12))return false;
 if(action==="register")return limit("signup:"+ip,3600000,5);
 const name=normalizeUsername(username);
 return !name||await limit("login:"+name,900000,12);
}
export async function enroll({username,password,key}){
 const name=normalizeUsername(username);
 if(!name||!validPassword(password))return {status:400,error:"Choose a 3–64 character username and a password of at least 12 characters."};
 const {accounts,users}=await collections();
 if(await accounts.findOne({_id:"owner"},{projection:{_id:1}}))return {status:409,error:"Account setup is already complete. Sign in instead."};
 if(!keyMatches(typeof key==="string"?key.trim():key))return {status:401,error:"The existing access key is incorrect."};
 if(key?.trim()===password)return {status:400,error:"Choose a password different from the old access key."};
 if(await users.findOne({_id:name}))return {status:409,error:"Username unavailable."};
 const verifier=await passwordHash(password);
 try{await accounts.insertOne({_id:"owner",username:name,...verifier,createdAt:new Date()})}
 catch(e){if(e?.code===11000)return {status:409,error:"Account setup is already complete. Sign in instead."};throw e}
 return {status:200,cookie:await createSession(LEGACY_OWNER,name)};
}
export async function register({username,password}){
 const name=normalizeUsername(username);
 if(!name||!validPassword(password))return {status:400,error:"Choose a 3–64 character username and a password of at least 12 characters."};
 const {accounts,users}=await collections();
 const legacy=await accounts.findOne({_id:"owner"},{projection:{username:1}});
 if(!legacy)return {status:503,error:"Account registration is temporarily unavailable."};
 if(equal(name,legacy.username)||await users.findOne({_id:name},{projection:{_id:1}}))return {status:409,error:"That username is unavailable. Choose another."};
 const accountOwner=randomBytes(32).toString("hex"),verifier=await passwordHash(password);
 try{await users.insertOne({_id:name,owner:accountOwner,username:name,...verifier,createdAt:new Date()})}
 catch(e){if(e?.code===11000)return {status:409,error:"That username is unavailable. Choose another."};throw e}
 return {status:200,cookie:await createSession(accountOwner,name)};
}
export async function login({username,password}){
 const name=normalizeUsername(username);
 const {accounts,users}=await collections();
 const legacy=await accounts.findOne({_id:"owner"});
 const isLegacy=Boolean(name&&legacy&&equal(name,legacy.username));
 const record=isLegacy?legacy:name?await users.findOne({_id:name}):null;
 const valid=await verifyPassword(password,record);
 if(!name||!record||!valid)return {status:401,error:"Username or password is incorrect."};
 return {status:200,cookie:await createSession(isLegacy?LEGACY_OWNER:record.owner,name)};
}
export function validMutation(req){
 if(!String(req.headers["content-type"]||"").toLowerCase().startsWith("application/json"))return false;
 const origin=req.headers.origin,host=req.headers.host;
 if(origin&&origin!=="https://"+host&&origin!=="http://"+host)return false;
 return req.headers["sec-fetch-site"]!=="cross-site";
}
export function body(req){if(typeof req.body==="string"){try{return JSON.parse(req.body)}catch{return null}}return req.body||null}
export function ownerMatches(req,accountOwner){return !req.headers["x-ledger-owner"]||req.headers["x-ledger-owner"]===accountOwner}
