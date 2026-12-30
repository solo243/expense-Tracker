import {randomBytes} from "node:crypto";
import {z} from "zod";
import {collections} from "../server/store.js";
import {authenticate,json,body,validMutation} from "../server/auth.js";
import {hash} from "../server/auth-core.js";
import {breakdown,validShares} from "../src/split.js";
const uuid=z.string().uuid(),name=z.string().min(1).max(64),amount=z.number().int().positive().max(99999999999);
const common={group:uuid,rev:z.number().int().nonnegative()};
const entry={...common,id:uuid,amount,payer:name,date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s);return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s})};
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("create"),title:z.string().trim().min(1).max(60),id:uuid}),
 z.object({action:z.literal("join"),token:z.string().regex(/^[\w-]{32}$/)}),
 z.object({action:z.literal("invite"),...common}),
 z.object({action:z.literal("close"),...common}),
 z.object({action:z.literal("archive"),...common}),
 z.object({action:z.literal("restore"),...common}),
 z.object({action:z.literal("leave"),...common}),
 z.object({action:z.literal("remove"),...common,member:name}),
 z.object({action:z.literal("deleteGroup"),...common,confirm:z.literal("DELETE"),acknowledge:z.boolean()}),
 z.object({action:z.literal("expense"),...entry,title:z.string().trim().min(1).max(80),shares:z.array(z.object({name,amount:z.number().int().min(0).max(99999999999)})).min(1).max(50)}),
 z.object({action:z.literal("settle"),...entry,to:name}),
 z.object({action:z.literal("delete"),...common,id:uuid})
]);
async function view(g,me){
 const {_id,title,members,entries,rev,expires}=g;
 const {accounts,users}=await collections();
 const projection={_id:0,username:1,profile:1};
 const [legacy,others]=await Promise.all([
  accounts.findOne({_id:"owner",username:{$in:members}},{projection}),
  users.find({_id:{$in:members},profile:{$exists:true}},{projection}).toArray()
 ]);
 const profiles=Object.fromEntries([...others,legacy].filter(a=>a?.profile).map(a=>[a.username,{name:a.profile.name,photo:a.profile.photo}]));
 return {profiles,archived:!!g.archived,id:_id,title,members,entries,rev,inviteActive:me===members[0]&&expires>Date.now()};
}
export default async function handler(req,res){
 const send=(code,data)=>json(res,code,data),bad=error=>send(400,{error}),missing=()=>send(404,{error:"Group or invitation unavailable."}),stale=()=>send(409,{error:"The group changed. Review the updated details and try again."});
 try{
  const account=await authenticate(req);if(!account)return send(401,{error:"Sign in again."});
  const me=account.username;
  if(req.headers["x-ledger-user"]!==me)return send(409,{error:"Account changed. Reopen Ledger."});
  const {groups}=await collections();
  async function listGroups(){
   const list=await groups.find({members:me},{projection:{title:1,members:1,archived:1,updated:1}}).sort({updated:-1}).toArray();
   return send(200,list.map(g=>({id:g._id,archived:!!g.archived,title:g.title,count:g.members.length})));
  }
  if(req.method==="GET"){
   if(req.query?.id){if(!uuid.safeParse(req.query.id).success)return missing();const g=await groups.findOne({_id:req.query.id,members:me});return g?send(200,await view(g,me)):missing()}
   return await listGroups();
  }
  if(req.method!=="POST"||!validMutation(req))return send(403,{error:"Invalid request."});
  const parsed=schema.safeParse(body(req));if(!parsed.success)return bad("Check the invitation, dates and amounts.");
  const p=parsed.data,now=Date.now();
  if(p.action==="create"){
   const g={_id:p.id,title:p.title,members:[me],entries:[],rev:0,updated:now};
   await groups.insertOne(g);return send(200,await view(g,me));
  }
  if(p.action==="join"){
   const filter={archived:{$ne:true},invite:hash(p.token),expires:{$gt:now}};
   const g=await groups.findOneAndUpdate({...filter,members:{$ne:me},"members.49":{$exists:false}},{$push:{members:me},$inc:{rev:1},$set:{updated:now}},{returnDocument:"after",includeResultMetadata:false})||await groups.findOne({...filter,members:me});
   return g?send(200,await view(g,me)):missing();
  }
  const filter={_id:p.group,members:me};
  const g=await groups.findOne(filter);if(!g)return missing();
  if(g.rev!==p.rev)return stale();
  let token,update={$inc:{rev:1},$set:{updated:now}};
  const organizer=g.members[0]===me;
  if(["archive","restore","remove","deleteGroup"].includes(p.action)&&!organizer)
   return send(403,{error:"Only the organizer can do that."});
  if(g.archived&&!["restore","deleteGroup","leave"].includes(p.action))
   return bad("This group is archived. Ask the organizer to restore it first.");
  if(p.action==="deleteGroup"){
   if(breakdown(g).debts.length&&!p.acknowledge)return bad("Confirm the outstanding balances before deleting.");
   const result=await groups.deleteOne({...filter,rev:p.rev});
   if(!result.deletedCount)return stale();
   return await listGroups();
  }
  if(p.action==="archive"||p.action==="restore"){
   update.$set.archived=p.action==="archive";
   update.$unset={invite:"",expires:""};
  }else if(p.action==="leave"||p.action==="remove"){
   const member=p.action==="leave"?me:p.member;
   if(member===g.members[0]||!g.members.includes(member))return bad("Choose a current member other than the organizer.");
   if(breakdown(g).debts.some(d=>d.from===member||d.to===member))
    return bad("Settle every balance with this member first.");
   update.$pull={members:member};
   update.$unset={invite:"",expires:""};
  }else if(p.action==="invite"||p.action==="close"){
   if(g.members[0]!==me)return send(403,{error:"Only the organizer can manage invitations."});
   if(p.action==="invite"){token=randomBytes(24).toString("base64url");Object.assign(update.$set,{invite:hash(token),expires:now+604800000})}
   else update.$unset={invite:"",expires:""};
  }else if(p.action==="delete"){
   if(!g.entries.some(e=>e.id===p.id&&e.author===me))return send(403,{error:"Only the person who added this entry can remove it."});
   const remaining=g.entries.filter(e=>e.id!==p.id);
   if(breakdown({...g,entries:remaining}).debts.some(d=>!g.members.includes(d.from)||!g.members.includes(d.to)))
    return bad("Removing this would reopen a balance with a former member.");
   update.$pull={entries:{id:p.id}};
  }else{
   if(g.entries.length>=1500)return bad("This group is full. Start another group.");
   if(!g.members.includes(p.payer)||g.entries.some(e=>e.id===p.id))return bad("Check the payer or refresh the group.");
   const {action,group,rev,...data}=p;
   if(action==="expense"){
    if(!validShares(p.amount,p.shares,g.members))return bad("Choose group members and split the exact total.");
   }else{
    const debt=breakdown(g).debts.find(d=>d.from===p.payer&&d.to===p.to);
    if(![p.payer,p.to].includes(me)||!debt||p.amount>debt.amount)return bad("Check the current balance before recording payment.");
   }
   update.$push={entries:{...data,author:me}};
  }
  const saved=await groups.findOneAndUpdate({...filter,rev:p.rev},update,{returnDocument:"after",includeResultMetadata:false});
  if(saved&&p.action==="leave")return await listGroups();
  return saved?send(200,{...await view(saved,me),token}):stale();
 }catch(e){if(e?.code===11000)return stale();return send(503,{error:"Could not reach the group. Refresh before retrying."})}
}
