import {test} from "node:test";
import assert from "node:assert/strict";
import {parseQuickEntry,quickURL} from "../src/quick-entry.ts";
test("expense and income shortcuts open a review form",()=>{
 assert.deepEqual(parseQuickEntry("?quick=expense",""),{type:"expense"});
 assert.deepEqual(parseQuickEntry("","#quick=income"),{type:"income"});
 assert.equal(quickURL("https://ledger-solo-finance.vercel.app","expense"),"https://ledger-solo-finance.vercel.app/#quick=expense");
 assert.equal(parseQuickEntry("","#quick=delete"),null);
});
test("fragment prefills valid details and never accepts actions or credentials",()=>{
 assert.deepEqual(parseQuickEntry("","#quick=expense&amount=250.50&title=Tea%20%26%20snacks&category=Food%20%26%20drinks&account=UPI&save=1&token=secret"),{type:"expense",amount:"250.50",title:"Tea & snacks",category:"Food & drinks",account:"UPI"});
 assert.deepEqual(parseQuickEntry("?quick=expense&amount=10&title=private",""),{type:"expense"});
});
test("malformed values are discarded, not saved",()=>{
 assert.deepEqual(parseQuickEntry("","#quick=income&amount=-5&category=Groceries&account=unknown"),{type:"income"});
 assert.deepEqual(parseQuickEntry("","#quick=expense&amount=0"),{type:"expense"});
 assert.equal(parseQuickEntry("","#quick=expense&title="+ "x".repeat(100)).title.length,80);
});
