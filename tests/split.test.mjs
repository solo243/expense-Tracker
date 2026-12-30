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
