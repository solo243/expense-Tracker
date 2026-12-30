import test from "node:test";
import assert from "node:assert/strict";
import {breakdown,equalShares,validShares} from "../src/split.js";
const members=["a","b","c"];
test("₹100 between three friends preserves every paise",()=>{
 const shares=equalShares(10000,members);
 assert.deepEqual(shares.map(s=>s.amount),[3334,3333,3333]);
 assert.ok(validShares(10000,shares,members));assert.ok(!validShares(10001,shares,members));
 assert.ok(!validShares(2,equalShares(2,["a","a"]),members));
 assert.ok(!validShares(2,equalShares(2,["a","x"]),members));
});
test("partial settlement and reciprocal spending net only the two friends",()=>{
 const g={members,entries:[{payer:"a",amount:30000,shares:equalShares(30000,members)},{payer:"b",amount:4000,shares:[{name:"a",amount:4000}]},{payer:"b",to:"a",amount:2000}]};
 const r=breakdown(g);assert.equal(r.total,34000);assert.deepEqual(r.stats.map(x=>x.net),[14000,-4000,-10000]);
 assert.deepEqual(r.debts,[{from:"b",to:"a",amount:4000},{from:"c",to:"a",amount:10000}]);
});
import {personalBalances,pairHistory} from "../src/split.js";
test("a zero net still shows separate friends to pay and collect from",()=>{
 const entries=[{payer:"a",amount:300,shares:equalShares(300,members)},
 {payer:"c",amount:200,shares:[{name:"a",amount:200}]},
 {payer:"c",amount:25,shares:[{name:"b",amount:25}]}];
 const r=personalBalances(breakdown({members,entries}).debts,"a");
 assert.equal(r.pay,100);assert.equal(r.receive,100);
 assert.deepEqual(r.incoming,[{from:"b",to:"a",amount:100}]);
 assert.deepEqual(r.outgoing,[{from:"a",to:"c",amount:100}]);
 entries.push({payer:"b",to:"a",amount:70},{payer:"a",to:"c",amount:100});
 for(const me of members)for(const friend of members.filter(n=>n!==me)){
  const {incoming,outgoing}=personalBalances(breakdown({members,entries}).debts,me);
  const net=(incoming.find(d=>d.from===friend)?.amount||0)-(outgoing.find(d=>d.to===friend)?.amount||0);
  assert.equal(pairHistory(entries,me,friend).reduce((n,x)=>n+x.delta,0),net);
 }
 assert.deepEqual(pairHistory(entries,"a","b").map(x=>x.delta),[-70,100]);
});
test("departed payers and participants keep their settled history without regaining membership",()=>{
 const group={members:["b"],entries:[
  {payer:"a",amount:500,shares:[{name:"b",amount:300},{name:"c",amount:200}]},
  {payer:"b",to:"a",amount:300},{payer:"c",to:"a",amount:200}
 ]};
 const report=breakdown(group);
 assert.equal(report.total,500);
 assert.deepEqual(report.debts,[]);
 assert.equal(report.stats.find(s=>s.name==="b").share,300);
 assert.deepEqual(group.members,["b"]);
});
