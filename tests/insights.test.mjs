import test from "node:test";
import assert from "node:assert/strict";
import {monthlyReport,purchasePreview} from "../src/insights.ts";
const row=(date,amount,type="expense",category="Meals")=>({date,amount,type,category});
test("compares like days across years and excludes repayments and future records",()=>{
 const r=monthlyReport([row("2026-12-01",40000),row("2026-12-06",70000),row("2027-01-02",50000),row("2027-01-02",30000,"transfer"),row("2027-01-06",80000)],"2027-01","2027-01-05");
 assert.equal(r.daily[1],50000);assert.equal(r.expense,50000);assert.equal(r.before,40000);assert.equal(r.spikes[0].difference,10000);assert.equal(r.score,null);
});
test("leap February limits the comparison but not the March total",()=>{
 const r=monthlyReport([row("2024-02-29",30000),row("2024-03-31",50000)],"2024-03","2024-03-31");
 assert.equal(r.compareDays,29);assert.equal(r.expense,50000);assert.equal(r.comparable,0);assert.deepEqual(r.spikes,[]);
});
test("score uses live credit only for the current month",()=>{
 const data=[row("2026-12-01",100000,"income"),row("2026-12-01",80000)];
 const card={debt:500,limit:1000};
 assert.equal(monthlyReport(data,"2026-12","2026-12-20",card).score,90);
 assert.equal(monthlyReport(data,"2026-12","2027-01-10",card).score,100);
 assert.equal(monthlyReport(data,"2026-12","2026-11-20",card).score,null);
});
test("purchase preview preserves paise and negative balances",()=>{
 assert.deepEqual(purchasePreview(100,200,400,"2.01"),{net:-101,remaining:-1});
 assert.equal(purchasePreview(100,200,undefined,"0.001"),null);
 assert.equal(purchasePreview(100,200,undefined,"1").remaining,null);
});
test("new categories and small increases are not alerts",()=>{
 const data=[row("2026-11-01",100),row("2026-12-01",2000),row("2026-12-02",80000,"expense","Travel")];
 assert.deepEqual(monthlyReport(data,"2026-12","2026-12-20").spikes,[]);
});
