import {z} from "zod";
import {authenticate,json,body,validMutation} from "../server/auth.js";
import {collections} from "../server/store.js";
import {remaining} from "../src/loans.js";

const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{
 const d=new Date(s);
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;
});
const amount=z.number().int().positive().max(99999999999);
const method=z.enum(["Cash","UPI","Bank","Other"]);
const base={id:z.string().uuid(),rev:z.number().int().nonnegative()};
const schema=z.discriminatedUnion("action",[
 z.object({...base,action:z.literal("save"),method,kind:z.enum(["lent","borrowed"]),name:z.string().trim().min(1).max(64),date,due:z.union([date,z.literal("")]),note:z.string().trim().max(200),amount}).strict(),
 z.object({...base,action:z.literal("pay"),method,amount,date}).strict(),
 z.object({...base,action:z.literal("undo")}).strict(),
 z.object({...base,action:z.literal("delete")}).strict()
]);
export default async function handler(req,res){
 const send=(s,v)=>json(res,s,v),bad=error=>send(400,{error});
 const conflict=()=>send(409,{error:"This reminder changed. Review the latest details before trying again."});
 try{
  const user=await authenticate(req);
  if(!user)return send(401,{error:"Sign in again."});
  if(req.headers["x-ledger-user"]!==user.username)return send(403,{error:"Account changed. Reopen Ledger."});
  const {loans}=await collections(),owner=user.owner;
  if(req.method==="GET"){
   const rows=await loans.find({"_id.owner":owner},{projection:{_id:0}}).sort({updated:-1}).toArray();
   return send(200,rows);
  }
  if(req.method!=="POST"||!validMutation(req))return send(403,{error:"Invalid request."});
  const parsed=schema.safeParse(body(req));
  if(!parsed.success)return bad("Check the name, amount and dates.");
  const {action,rev,id,...fields}=parsed.data,key={owner,id},filter={_id:key,rev};
  const updated=Date.now();
  if(action==="save"&&fields.due&&fields.due<fields.date)return bad("The due date must be on or after the start date.");
  if(action==="save"&&rev===0){
   const row={id,...fields,updated,rev:1,payments:[]};
   await loans.insertOne({_id:key,...row});return send(201,row);
  }
  const old=await loans.findOne(filter);
  if(!old)return conflict();
  if(action==="delete"){
   const result=await loans.deleteOne(filter);
   return result.deletedCount?send(200,{id,deleted:true}):conflict();
  }
  const next={updated,rev:rev+1};
  if(action==="save"){
   if(old.payments.length&&(fields.kind!==old.kind||fields.amount<old.amount-remaining(old)||old.payments.some(p=>p.date<fields.date)))return bad("Check the amount and date against existing payments.");
   Object.assign(next,fields);
  }else if(action==="pay"){
   if(fields.amount>remaining(old)||fields.date<old.date)return bad("Check the payment amount and date.");
   next.payments=[...old.payments,fields];
  }else{
   if(!old.payments.length)return bad("No payments to undo.");
   next.payments=old.payments.slice(0,-1);
  }
  const saved=await loans.findOneAndUpdate(filter,{$set:next},{projection:{_id:0},returnDocument:"after",includeResultMetadata:false});
  return saved?send(200,saved):conflict();
 }catch(e){
  if(e?.code===11000)return conflict();
  return send(503,{error:"Could not update reminders. Refresh before retrying."});
 }
}
