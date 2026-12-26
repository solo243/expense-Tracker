import {test} from "node:test";
import assert from "node:assert/strict";
import {LEGACY_OWNER,scopeFilter,scopeCollection} from "../server/scope.js";
import {makeSnapshot,appendChange} from "../src/offline-store.ts";
const a="a".repeat(64),b="b".repeat(64);
test("account filters isolate all new-user reads and mutations; legacy keys are unchanged",()=>{
 assert.deepEqual(scopeFilter(a,{}),{"_id.owner":a});
 assert.deepEqual(scopeFilter(a,{_id:"same"}),{_id:{owner:a,key:"same"}});
 assert.notDeepEqual(scopeFilter(a,{_id:"same"}),scopeFilter(b,{_id:"same"}));
 assert.deepEqual(scopeFilter(a,{_id:{$regex:"^card-emi:"}}),{"_id.owner":a,"_id.key":{$regex:"^card-emi:"}});
 assert.deepEqual(scopeFilter(LEGACY_OWNER,{_id:"same"}),{_id:"same"});
 assert.throws(()=>scopeFilter(undefined,{}));assert.throws(()=>scopeFilter(a,{owner:b}));
 const calls=[];const db={find:f=>calls.push(f),updateOne:(f,u,o)=>calls.push(f),deleteOne:f=>calls.push(f),findOneAndUpdate:(f)=>calls.push(f)};
 const c=scopeCollection(db,a);c.find({});c.updateOne({_id:"x"},{$set:{test:1}},{upsert:true});c.deleteOne({_id:"y"});c.findOneAndUpdate({_id:"z"},{$set:{test:1}},{upsert:true});
 assert.deepEqual(calls,[{"_id.owner":a},{_id:{owner:a,key:"x"}},{_id:{owner:a,key:"y"}},{_id:{owner:a,key:"z"}}]);
});
test("account switch cannot inherit a different owner's cached queue, plan or username",()=>{
 let old=makeSnapshot(a,[],undefined,"alice");old.plan={budgets:[{month:"2026-12",category:"All spending",amount:100}],goals:[]};old=appendChange(old,{opId:"pending",method:"DELETE",id:"abc"});
 const next=makeSnapshot(b,[],old,"bob");assert.equal(next.owner,b);assert.equal(next.username,"bob");assert.deepEqual(next.queue,[]);assert.deepEqual(next.plan.budgets,[]);
 assert.equal(makeSnapshot(a,[],old).queue.length,1);
});
