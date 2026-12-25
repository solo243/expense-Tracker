import assert from "node:assert/strict";
import {test} from "node:test";
import {makeSnapshot,appendChange,visibleRows,acknowledge} from "../src/offline-store.ts";
const item={id:"tx",type:"expense",title:"QA",amount:10000,date:"2026-12-25",createdAt:1};
test("queued create, edit and delete survive base refresh, acknowledgement and retry",()=>{
 let s=makeSnapshot("owner",[]);
 let create={method:"POST",opId:"create",transaction:item};
 let edit={method:"PATCH",opId:"edit",transaction:{...item,amount:20000}};
 s=appendChange(s,create);s=appendChange(s,edit);
 assert.equal(visibleRows(s)[0].amount,20000);
 s=makeSnapshot("owner",[item],s);
 assert.equal(s.queue.length,2);assert.equal(visibleRows(s).length,1);
 s=acknowledge(s,"create",item);
 assert.equal(s.queue.length,1);assert.equal(visibleRows(s)[0].amount,20000);
 assert.equal(acknowledge(s,"create",item),s);
 s=acknowledge(s,"edit",edit.transaction);
 assert.equal(s.queue.length,0);assert.equal(s.server[0].amount,20000);
 s=appendChange(s,{method:"DELETE",opId:"delete",id:item.id});
 assert.equal(visibleRows(s).length,0);
 s=acknowledge(s,"delete");assert.deepEqual(s.server,[]);
});
test("new owner's cached state is not inherited",()=>{
 assert.deepEqual(makeSnapshot("other",[]).queue,[]);
});
