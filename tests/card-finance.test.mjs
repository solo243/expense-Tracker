import {test} from "node:test";
import assert from "node:assert/strict";
import {statementStatus,utilization,emiProgress,nextMonth,calendarEvent} from "../src/card-finance.ts";
const s={id:"statement-1",statementDate:"2026-12-01",dueDate:"2026-12-25",amount:180000,minimumDue:10000,paidBefore:20000};
const p=(id,amount,statementId,date="2026-12-20",type="transfer")=>({id,amount,statementId,date,type,balanceAccount:"bank",category:"Credit card repayment"});
test("actual bill and minimum due reduce only by linked repayments",()=>{
 const rows=[p("new",50000,s.id),p("old",40000,"other"),p("unlinked",5000,null),p("before",50000,s.id,"2026-11-30"),p("future",10000,s.id,"2026-12-26"),p("expense",50000,s.id,"2026-12-20","expense")];
 const a=statementStatus(s,rows,"2026-12-25");
 assert.equal(a.logged,50000);assert.equal(a.remaining,110000);assert.equal(a.minimumRemaining,0);assert.equal(a.status,"today");assert.equal(statementStatus(s,rows,"2026-12-26").status,"overdue");
 assert.equal(statementStatus(s,[p("paid",200000,s.id)],"2026-12-25").remaining,0);
 assert.equal(statementStatus(s,[p("paid",200000,s.id)],"2026-12-25").status,"paid");
});
test("zero limit, over-limit usage and installment schedule",()=>{
 assert.equal(utilization(180000,400000),45);assert.equal(utilization(450000,400000),112.5);assert.equal(utilization(0,0),null);
 assert.deepEqual(emiProgress({amount:10000,total:6,completed:2}),{remaining:4,scheduled:40000});
 assert.equal(nextMonth("2026-01-31"),"2026-02-28");assert.equal(nextMonth("2028-01-31"),"2028-02-29");
 assert.match(calendarEvent("test","2026-12-25"),/DTSTART;VALUE=DATE:20261225\r\n/);
});
