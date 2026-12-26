import type {Tx,Change,Snapshot,PlanPayload} from "./ledger-types";
const DB_NAME="ledger-device-v1", STORE="ledger", ACTIVE="@active";
const emptyPlan:PlanPayload={budgets:[],goals:[]};
let opening:Promise<IDBDatabase>|undefined;
function openDB():Promise<IDBDatabase>{
 if(opening)return opening;
 opening=new Promise((resolve,reject)=>{
  if(typeof indexedDB==="undefined"){reject(new Error("Device storage is unavailable."));return}
  const req=indexedDB.open(DB_NAME,1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE)};
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=undefined};resolve(db)};
  req.onerror=()=>reject(req.error||new Error("Unable to open device storage."));
  req.onblocked=()=>reject(new Error("Device storage is busy. Reopen Ledger."));
 });
 opening.catch(()=>{opening=undefined});
 return opening;
}
function request<T>(req:IDBRequest<T>):Promise<T>{return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function done(t:IDBTransaction):Promise<void>{return new Promise((resolve,reject)=>{t.oncomplete=()=>resolve();t.onabort=()=>reject(t.error||new Error("Could not save to device."));t.onerror=()=>reject(t.error||new Error("Could not save to device."))})}
export function makeSnapshot(owner:string,rows:Tx[],prior?:Snapshot,username?:string):Snapshot{
 const same=prior?.owner===owner?prior:undefined;
 return {owner,username:username??same?.username,server:rows,queue:same?.queue??[],plan:same?.plan??emptyPlan,updatedAt:Date.now()};
}
export function appendChange(snapshot:Snapshot,change:Change):Snapshot{
 return {...snapshot,queue:[...snapshot.queue,change]};
}
export function applyChange(rows:Tx[],change:Change,canonical?:Tx):Tx[]{
 if(change.method==="DELETE")return rows.filter(t=>t.id!==change.id);
 const tx=canonical??change.transaction;
 return [...rows.filter(t=>t.id!==tx.id),tx];
}
export function visibleRows(s:Snapshot):Tx[]{return s.queue.reduce((rows,c)=>applyChange(rows,c),s.server).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||0)-(a.createdAt||0))}
export function acknowledge(s:Snapshot,opId:string,canonical?:Tx):Snapshot{
 const c=s.queue.find(x=>x.opId===opId);
 if(!c)return s;
 return {...s,server:applyChange(s.server,c,canonical),queue:s.queue.filter(q=>q.opId!==opId),updatedAt:Date.now()};
}
export async function getSnapshot(owner:string):Promise<Snapshot|undefined>{
 const db=await openDB();return request(db.transaction(STORE,"readonly").objectStore(STORE).get(owner));
}
export async function getActive():Promise<Snapshot|undefined>{
 const db=await openDB();const t=db.transaction(STORE,"readonly"),store=t.objectStore(STORE);
 const owner=await request(store.get(ACTIVE));if(typeof owner!=="string")return undefined;
 return getSnapshot(owner);
}
export async function deactivate(owner?:string,purge=false):Promise<void>{
 const db=await openDB();const t=db.transaction(STORE,"readwrite"),fin=done(t),store=t.objectStore(STORE);
 const active=store.get(ACTIVE);
 active.onsuccess=()=>{
  const id=typeof active.result==="string"?active.result:undefined;
  if(!owner||id===owner)store.delete(ACTIVE);
  if(purge&&owner){const cached=store.get(owner);cached.onsuccess=()=>{if(!cached.result?.queue?.length)store.delete(owner)}}
 };
 await fin;
}
async function modify(owner:string,apply:(old:Snapshot|undefined)=>Snapshot,active=false):Promise<Snapshot>{
 const db=await openDB(),t=db.transaction(STORE,"readwrite"),fin=done(t);
 const store=t.objectStore(STORE);
 // Schedule writes synchronously in request success to keep the IndexedDB transaction active in Safari.
 let next:Snapshot|undefined;
 const read=store.get(owner);
 read.onsuccess=()=>{try{next=apply(read.result);store.put(next,owner);if(active)store.put(owner,ACTIVE)}catch{t.abort()}};
 await fin;
 if(!next)throw new Error("Could not save to device.");
 return next;
}
export const replaceServer=(owner:string,rows:Tx[],username?:string)=>modify(owner,prior=>makeSnapshot(owner,rows,prior,username),true);
export const enqueue=(owner:string,op:Change)=>modify(owner,old=>{if(!old)throw new Error("Connect once to prepare offline storage.");return appendChange(old,op)});
export const ack=(owner:string,id:string,tx?:Tx)=>modify(owner,old=>{if(!old)throw new Error("Offline data missing.");return acknowledge(old,id,tx)});
export const storePlan=(owner:string,plan:PlanPayload)=>modify(owner,old=>{if(!old)throw new Error("Offline data missing.");return {...old,plan}});
