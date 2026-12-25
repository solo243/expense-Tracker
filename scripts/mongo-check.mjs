import assert from "node:assert/strict";
import {randomUUID,randomBytes,createHash} from "node:crypto";
if(process.env.VERCEL!=="1"||process.env.VERCEL_ENV!=="production"){console.log("Skipping live MongoDB verification outside Vercel production.");process.exit(0)}
process.env.LEDGER_QA_PREFIX="qa_"+randomBytes(8).toString("hex")+"_";
const {initialize,close}=await import("../server/store.js");
const priorHash=process.env.LEDGER_ACCESS_HASH,priorSecret=process.env.LEDGER_SESSION_SECRET;
const key=randomBytes(24).toString("base64url");
assert(priorHash&&priorSecret,"Production authentication configuration is missing");
process.env.LEDGER_ACCESS_HASH=createHash("sha256").update(key).digest("hex");process.env.LEDGER_SESSION_SECRET=randomBytes(32).toString("hex");
const [{default:session},{default:tx},{default:plan}]=await Promise.all([import("../api/session.js"),import("../api/transactions.js"),import("../api/plan.js")]);
const c=await initialize();let cookie="",owner="";
async function request(handler,method,data,auth=true){
 const headers={"content-type":"application/json",host:"ledger-test.local",origin:"https://ledger-test.local"};
 if(auth&&cookie)headers.cookie=cookie;if(auth&&owner)headers["x-ledger-owner"]=owner;
 const result={status:0,data:null,headers:{}},res={setHeader(k,v){result.headers[k]=v},status(s){result.status=s;return this},json(v){result.data=v;return this}};
 await handler({method,headers,body:data},res);return result;
}
try{
 assert.equal((await request(tx,"GET",null,false)).status,401);
 const username="qa-owner",password="Test-"+randomBytes(16).toString("hex");
 assert.equal((await request(session,"GET",null,false)).data.setupRequired,true);
 assert.equal((await request(session,"POST",{action:"enroll",username,password,key:"invalid"},false)).status,401);
 const register=await request(session,"POST",{action:"enroll",username,password,key},false);assert.equal(register.status,200);cookie=register.headers["Set-Cookie"].split(";")[0];
 const account=await c.accounts.findOne({_id:"owner"});assert.equal(account.username,username);assert.ok(account.salt&&account.digest);assert.notEqual(account.digest,password);assert.ok(!JSON.stringify(account).includes(password));
 const status=await request(session,"GET");assert.equal(status.data.authenticated,true);assert.equal(status.data.setupRequired,false);
 assert.equal((await request(session,"POST",{action:"enroll",username,password,key},false)).status,409);
 assert.equal((await request(session,"POST",{key},false)).status,400);
 assert.equal((await request(session,"POST",{action:"login",username,password:"incorrect"},false)).status,401);
 const login=await request(session,"POST",{action:"login",username:"QA-OWNER",password},false);assert.equal(login.status,200);cookie=login.headers["Set-Cookie"].split(";")[0];
 let r=await request(tx,"GET");assert.equal(r.status,200);assert.equal(r.data.transactions.length,0);owner=r.data.owner;
 const id=randomUUID(),item={id,type:"expense",amount:100,category:"Food & drinks",title:"Test only",account:"Cash",date:"2026-12-25",note:""};
 assert.equal((await request(tx,"POST",item)).status,201);assert.equal((await request(tx,"POST",item)).status,201);
 r=await request(tx,"GET");assert.equal(r.data.transactions.length,1);
 assert.equal((await request(tx,"PATCH",{...item,amount:250})).status,200);r=await request(tx,"GET");assert.equal(r.data.transactions[0].amount,250);
 assert.equal((await request(plan,"POST",{action:"budget",month:"2026-12",category:"All spending",amount:50000})).status,200);
 r=await request(plan,"GET");assert.equal(r.data.budgets.length,1);
 const goalId=randomUUID();assert.equal((await request(plan,"POST",{action:"goal",id:goalId,name:"Test goal",target:20000,saved:100,deadline:""})).status,200);
 r=await request(plan,"GET");assert.equal(r.data.goals.length,1);
 assert.equal((await request(plan,"POST",{action:"balances",bankOpening:700000,cardLimit:400000,cardOpeningDebt:180000})).status,200);
 r=await request(plan,"GET");assert.deepEqual(r.data.balances,{bankOpening:700000,cardLimit:400000,cardOpeningDebt:180000});
 const purchase={...item,id:randomUUID(),amount:50000,account:"Card",balanceAccount:"card"};
 const repayment={...item,id:randomUUID(),amount:100000,type:"transfer",category:"Credit card repayment",title:"QA repayment",account:"Bank",balanceAccount:"bank"};
 assert.equal((await request(tx,"POST",purchase)).status,201);
 assert.equal((await request(tx,"POST",repayment)).status,201);
 assert.equal((await request(tx,"POST",repayment)).status,201);
 r=await request(tx,"GET");assert.equal(r.data.transactions.length,3);assert.equal(r.data.transactions.find(t=>t.id===purchase.id).balanceAccount,"card");assert.equal(r.data.transactions.find(t=>t.id===repayment.id).type,"transfer");
 assert.equal((await request(tx,"POST",{...repayment,id:randomUUID(),balanceAccount:"card"})).status,400);
 assert.equal((await request(tx,"DELETE",{id:purchase.id})).status,200);assert.equal((await request(tx,"DELETE",{id:repayment.id})).status,200);
 assert.equal((await request(tx,"DELETE",{id})).status,200);r=await request(tx,"GET");assert.equal(r.data.transactions.length,0);
 assert.equal((await request(plan,"POST",{action:"removeBudget",month:"2026-12",category:"All spending"})).status,200);
 assert.equal((await request(plan,"POST",{action:"removeGoal",id:goalId})).status,200);
 assert.equal((await request(session,"POST",{action:"logout"})).status,200);
 assert.equal((await request(tx,"GET")).status,401);
 assert.equal((await request(session,"GET")).data.authenticated,false);
 assert.equal((await request(session,"POST",{action:"login",username,password},false)).status,200);
 console.log("Verified MongoDB persistence, transaction edits, retries, deletes, budgets, goals, one-time enrollment, salted password hash, rejection of old keys, login and session revocation, account opening balances, card purchases and idempotent repayments with isolated test collections.");
}finally{for(const x of [c.tx,c.budgets,c.goals,c.metadata,c.accounts,c.sessions,c.attempts])await x.drop().catch(e=>{if(e.code!==26)throw e});await close();delete process.env.LEDGER_QA_PREFIX;process.env.LEDGER_ACCESS_HASH=priorHash;process.env.LEDGER_SESSION_SECRET=priorSecret}
