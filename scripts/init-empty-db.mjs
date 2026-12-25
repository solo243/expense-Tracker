// Explicit initialization for a NEW, independent database only.
import assert from "node:assert/strict";
import {database,initialize,close} from "../server/store.js";
try {
  const db=await database();
  const existing=await db.collection("metadata").findOne({_id:"blob-migration-v1"});
  assert(!existing,"Database already initialized; no changes made.");
  const names=await db.listCollections({}, {nameOnly:true}).toArray();
  for(const {name} of names) {
    assert.equal(await db.collection(name).countDocuments({}, {limit:1}),0,"Database is not empty; no initialization performed.");
  }
  const c=await initialize();
  await c.metadata.insertOne({_id:"blob-migration-v1",source:"fresh-empty-database",transactions:0,budgets:0,goals:0,initializedAt:new Date()});
  console.log("New empty Ledger database initialized.");
} finally {await close()}
