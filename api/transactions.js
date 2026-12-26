import {z} from "zod";
import {json,body,validMutation,authenticate,ownerMatches} from "../server/auth.js";
import {transactions,mutateTransaction} from "../server/store.js";
const cats={transfer:["Credit card repayment"],income:["Salary","Business","Freelance","Investment","Gift","Refund","Other income"],expense:["Food & drinks","Groceries","Transport","Shopping","Bills & utilities","Health","Rent","Entertainment","Education","Travel","Family","Other expense"]};
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>{const n=new Date(d+"T00:00:00Z");return Number.isFinite(n.getTime())&&n.toISOString().slice(0,10)===d&&d>="1900-01-01"&&d<="2100-12-31"});
const schema=z.object({id:z.string().uuid(),type:z.enum(["income","expense","transfer"]),amount:z.number().int().min(1).max(99999999999),category:z.string().max(40),title:z.string().trim().min(1).max(80),account:z.enum(["UPI","Cash","Bank","Card","Other"]),statementId:z.string().uuid().nullable().optional(),balanceAccount:z.enum(["bank","card","none","untracked"]).default("untracked"),date,note:z.string().trim().max(400).default("")}).refine(t=>(!t.statementId||t.type==="transfer")&&cats[t.type].includes(t.category)&&(t.type!=="transfer"||(t.balanceAccount==="bank"&&t.account==="Bank"))&&(t.balanceAccount!=="bank"||["UPI","Bank"].includes(t.account))&&(t.balanceAccount!=="card"||t.account==="Card"));
export default async function handler(req,res){
 try{
 const account=await authenticate(req);
 if(!account)return json(res,401,{error:"Unlock Ledger to access your records."});
 if(!ownerMatches(req,account.owner))return json(res,409,{error:"This change belongs to another ledger."});
  if(req.method==="GET"){return json(res,200,{owner:account.owner,username:account.username,transactions:await transactions(account.owner)})}
  if(!["POST","PATCH","DELETE"].includes(req.method))return json(res,405,{error:"Method not allowed"});
  if(!validMutation(req))return json(res,403,{error:"Invalid request"});
  const parsed=(req.method==="DELETE"?z.object({id:z.string().uuid()}):schema).safeParse(body(req));
  if(!parsed.success)return json(res,400,{error:"Please check the amount, category, date and name."});
  const value=parsed.data;
  const result=await mutateTransaction(account.owner,req.method,value);
  return json(res,result.status,result.data);
 }catch(e){console.error("Ledger data operation failed",e?.name);return json(res,503,{error:"Unable to connect to your ledger. Your pending changes can be retried."})}
}
