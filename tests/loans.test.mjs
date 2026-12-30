import test from "node:test";
import assert from "node:assert/strict";
import {loanSummary,paise} from "../src/loans.js";
import {parseQuickEntry} from "../src/quick-entry.ts";
import {cashOnly,cashIncome} from "../src/categories.js";
import {accountBalances,paymentAccount} from "../src/balances.ts";
test("reminders never offset the two directions or count settled payments",()=>{
 const a={date:"2026-11-01",kind:"lent",due:"2026-12-30",amount:50000,payments:[{amount:15000}]};
 const b={...a,kind:"borrowed",due:"2026-12-31"};
 const c={...a,amount:15000};
 const d={...a,due:""};
 const x=loanSummary([d,b,c,a],"2026-12-31");
 assert.deepEqual(x.active,[a,b,d]);assert.deepEqual(x.closed,[c]);
 assert.deepEqual([x.collect,x.repay,x.overdue,x.due],[70000,35000,1,1]);
});
test("payment amounts keep exact paise",()=>{
 assert.equal(paise("3.05"),305);
 for(const s of ["1.001","-1","0","1e4",""])assert.equal(paise(s),0);
});
test("cash categories use cash without changing tracked bank or card balances",()=>{
 const rows=cashOnly.map(category=>{
  const type=cashIncome.includes(category)?"income":"expense";
  const entry=parseQuickEntry("","#quick="+type+"&category="+encodeURIComponent(category)+"&account=UPI");
  assert.equal(entry.account,"Cash");
  return {...entry,amount:type==="income"?900:400,balanceAccount:paymentAccount(entry.account)};
 });
 const opening={bankOpening:12345,cardOpeningDebt:22,cardLimit:1000};
 assert.deepEqual(accountBalances(opening,rows),accountBalances(opening,[]));
});
