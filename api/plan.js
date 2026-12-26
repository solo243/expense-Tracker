import {z} from "zod";
import {json,body,validMutation,authenticate,ownerMatches} from "../server/auth.js";
import {plan,writePlan} from "../server/store.js";
const cats=["All spending","Food & drinks","Groceries","Transport","Shopping","Bills & utilities","Health","Rent","Entertainment","Education","Travel","Family","Other expense"];
const month=z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).refine(v=>v>="1900-01"&&v<="2100-12");
const cash=z.number().int().min(1).max(99999999999);
const date=z.string().refine(d=>{if(!d)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d<"1900-01-01"||d>"2100-12-31")return false;const n=new Date(d+"T00:00:00Z");return Number.isFinite(n.getTime())&&n.toISOString().slice(0,10)===d});
const nonnegative=z.number().int().min(0).max(99999999999);
const requiredDate=date.refine(Boolean);
const schema=z.discriminatedUnion("action",[
z.object({action:z.literal("balances"),bankOpening:z.number().int().min(-99999999999).max(99999999999),cardLimit:z.number().int().min(0).max(99999999999),cardOpeningDebt:z.number().int().min(-99999999999).max(99999999999)}),
z.object({action:z.literal("cardStatement"),id:z.string().uuid(),statementDate:requiredDate,dueDate:requiredDate,amount:nonnegative,minimumDue:nonnegative,paidBefore:nonnegative}),
z.object({action:z.literal("cardEmi"),id:z.string().uuid(),name:z.string().trim().min(1).max(60),amount:cash,total:z.number().int().min(1).max(360),completed:z.number().int().min(0).max(360),nextDate:requiredDate}),
z.object({action:z.literal("removeCardEmi"),id:z.string().uuid()}),
z.object({action:z.literal("forecastItem"),id:z.string().uuid(),name:z.string().trim().min(1).max(60),direction:z.enum(["income","expense"]),amount:cash,date:requiredDate}),
z.object({action:z.literal("removeForecastItem"),id:z.string().uuid()}),
z.object({action:z.literal("forecastSettings"),reserve:nonnegative}),
z.object({action:z.literal("budget"),month,category:z.enum(cats),amount:cash}),
z.object({action:z.literal("removeBudget"),month,category:z.enum(cats)}),
z.object({action:z.literal("goal"),id:z.string().uuid(),name:z.string().trim().min(1).max(60),target:cash,saved:z.number().int().min(0).max(99999999999),deadline:date}),
z.object({action:z.literal("removeGoal"),id:z.string().uuid()})]);
export default async function handler(req,res){
 try{
 const account=await authenticate(req);
 if(!account)return json(res,401,{error:"Unlock Ledger to access your plan."});
 if(!ownerMatches(req,account.owner))return json(res,409,{error:"This change belongs to another ledger."});
  if(req.method==="GET"){return json(res,200,await plan(account.owner))}
  if(req.method!=="POST")return json(res,405,{error:"Method not allowed"});
  if(!validMutation(req))return json(res,403,{error:"Invalid request"});
  const parsed=schema.safeParse(body(req));if(!parsed.success)return json(res,400,{error:"Check the amount, category, name and date."});
  const p=parsed.data;
  if(p.action==="cardStatement"&&(p.dueDate<p.statementDate||p.minimumDue>p.amount||p.paidBefore>p.amount))return json(res,400,{error:"Check statement dates and amounts."});
  if(p.action==="cardEmi"&&p.completed>p.total)return json(res,400,{error:"Completed installments cannot exceed total installments."});
  await writePlan(account.owner,p);
  return json(res,200,{ok:true});
 }catch(e){console.error("Ledger plan operation failed",e?.name);return json(res,503,{error:"Could not connect to your plan. Please try again."})}
}
