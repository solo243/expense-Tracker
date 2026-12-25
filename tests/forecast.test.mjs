import test from "node:test";
import assert from "node:assert/strict";
import {forecast,monthEnd} from "../src/forecast.ts";
const today="2026-12-25",balances={bankOpening:700000,cardLimit:360000,cardOpeningDebt:172600},settings={reserve:50000};
const statement={id:"statement",statementDate:"2026-12-01",dueDate:"2027-01-05",amount:172600,minimumDue:10000,paidBefore:0};
const item=(id,direction,amount,date)=>({id,name:id,direction,amount,date});
const row=(type,amount,balanceAccount,date,more={})=>({id:Math.random().toString(),type,amount,balanceAccount,date,category:type==="transfer"?"Credit card repayment":"Other",...more});
test("safe to spend reserves existing card debt, expenses and buffer, not expected income",()=>{
 const r=forecast(balances,[],statement,[item("bill","expense",100000,"2026-12-31"),item("salary","income",300000,"2026-12-28"),item("next","expense",400000,"2027-01-03")],settings,today);
 assert.equal(r.safe,377400);assert.equal(r.expectedIncome,300000);assert.equal(r.monthEndBank,900000);assert.equal(r.monthEndFree,677400);assert.equal(r.daily,53914);assert.equal(r.days,7);assert.equal(r.billPayment,0);
});
test("card repayment booked in the future and future purchases are not double counted",()=>{
 const due={...statement,dueDate:"2026-12-27"};
 const rows=[row("transfer",100000,"bank","2026-12-26",{statementId:statement.id}),row("expense",20000,"card","2026-12-28"),row("income",300000,"bank","2026-12-29")];
 const r=forecast(balances,rows,due,[],settings,today);
 assert.equal(r.bank,700000);assert.equal(r.safe,457400);assert.equal(r.billPayment,72600);assert.equal(r.monthEndBank,827400);assert.equal(r.monthEndFree,757400);
});
test("overdue plans retained, cash shortfall never shown as spendable",()=>{
 const r=forecast({...balances,bankOpening:50000},[],statement,[item("late","expense",10000,"2026-12-01")],settings,today);
 assert.equal(r.safe,0);assert.equal(r.daily,0);assert.equal(r.shortfall,182600);assert.equal(r.unpaid,1);assert.equal(monthEnd("2028-02-07"),"2028-02-29");assert.equal(monthEnd("2026-12-31"),"2026-12-31");
});
test("actual repayment reduces debt and cash equally, excludes future incomes and outside-month rows",()=>{
 const rows=[row("transfer",50000,"bank",today,{statementId:statement.id}),row("income",900000,"bank","2027-01-01"),row("income",200000,"bank","2026-12-30"),row("expense",25000,"bank","2026-12-30")];
 const r=forecast(balances,rows,statement,[],settings,today);
 assert.equal(r.bank,650000);assert.equal(r.cardReserve,122600);assert.equal(r.safe,452400);assert.equal(r.monthEndBank,825000);
});
