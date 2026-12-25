import {test} from "node:test";
import assert from "node:assert/strict";
import {accountBalances,paymentAccount} from "../src/balances.ts";
import {makeSnapshot,appendChange,visibleRows,acknowledge} from "../src/offline-store.ts";
const opening={bankOpening:700000,cardLimit:400000,cardOpeningDebt:180000};
const item=(id,type,amount,balanceAccount)=>({id,type,amount,balanceAccount,date:"2026-12-25"});
test("opening balances do not double count historical transactions",()=>{
 assert.deepEqual(accountBalances(opening,[item("old","expense",30000,undefined)]),{bank:700000,debt:180000,available:220000,net:520000});
});
test("credit purchase, bank expenses, income, repayment and refund remain separate",()=>{
 const card=item("c","expense",50000,"card"),bank=item("b","expense",10000,"bank"),pay=item("p","transfer",100000,"bank"),income=item("i","income",20000,"bank"),refund=item("r","income",10000,"card");
 assert.deepEqual(accountBalances(opening,[card]),{bank:700000,debt:230000,available:170000,net:470000});
 assert.deepEqual(accountBalances(opening,[card,bank,pay,income,refund]),{bank:610000,debt:120000,available:280000,net:490000});
 assert.equal(paymentAccount("UPI"),"bank");assert.equal(paymentAccount("Card"),"card");assert.equal(paymentAccount("Cash"),"none");
});
test("offline repayment immediately updates both balances and retry cannot double apply",()=>{
 let s=makeSnapshot("owner",[]);const p=item("p","transfer",100000,"bank");s=appendChange(s,{opId:"p",method:"POST",transaction:p});
 assert.deepEqual(accountBalances(opening,visibleRows(s)),{bank:600000,debt:80000,available:320000,net:520000});
 s=makeSnapshot("owner",[p],s);s=acknowledge(s,"p",p);
 assert.deepEqual(accountBalances(opening,visibleRows(s)),{bank:600000,debt:80000,available:320000,net:520000});
});
