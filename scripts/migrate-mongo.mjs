import {get} from "@vercel/blob";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {initialize,close} from "../server/store.js";
if(process.env.VERCEL!=="1"||process.env.VERCEL_ENV!=="production"){console.log("Skipping live data migration outside Vercel production.");process.exit(0)}
try{
 const c=await initialize();
 const marker=await c.metadata.findOne({_id:"blob-migration-v1"});
 if(marker){console.log("Migration already completed; retained MongoDB data.");process.exitCode=0}
 else{
  if(process.env.LEDGER_BLOB_MIGRATION_APPROVED!=="1")throw Error("Migration not approved: confirm original Blob writes are frozen");
  const blob=await get("ledger-v1/records.json",{access:"private",useCache:false});
  if(!blob||blob.statusCode!==200||!blob.stream)throw Error("Original data could not be read; do not switch storage");
  const text=await new Response(blob.stream).text(),data=JSON.parse(text);
  assert.equal(data.version,1);assert(Array.isArray(data.transactions)&&Array.isArray(data.budgets)&&Array.isArray(data.goals));
  const groups=[[c.tx,data.transactions,x=>x.id],[c.budgets,data.budgets,x=>x.month+"|"+x.category],[c.goals,data.goals,x=>x.id]];
  // Only a new database or a partially failed migration may be populated.
  for(const [collection,rows,id] of groups){
   const expected=new Set(rows.map(id));assert.equal(expected.size,rows.length,"duplicate record IDs in source");
   const existing=await collection.find({},{projection:{_id:1}}).toArray();
   assert(existing.every(x=>expected.has(x._id)),"Target contains unrelated records");
   for(let i=0;i<rows.length;i+=100){
    await collection.bulkWrite(rows.slice(i,i+100).map(row=>({replaceOne:{filter:{_id:id(row)},replacement:{...row,_id:id(row)},upsert:true}})),{ordered:true});
   }
   const persisted=await collection.find({}).toArray();
   assert.equal(persisted.length,rows.length);
   const byId=new Map(persisted.map(({_id,...x})=>[_id,x]));
   for(const row of rows)assert.deepEqual(byId.get(id(row)),row);
  }
  await c.metadata.insertOne({_id:"blob-migration-v1",sourceSha256:createHash("sha256").update(text).digest("hex"),transactions:data.transactions.length,budgets:data.budgets.length,goals:data.goals.length,migratedAt:new Date()});
  console.log("Migration verified: "+data.transactions.length+" transactions, "+data.budgets.length+" budgets, "+data.goals.length+" goals.");
 }
}finally{await close()}
