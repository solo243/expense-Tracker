"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import type {Tx,Budget,Goal,Snapshot,Change,PlanPayload,BalanceSettings,CardStatement,CardEmi,ForecastItem,ForecastSettings} from "./ledger-types";
import {getActive,getSnapshot,replaceServer,enqueue,ack,storePlan,deactivate,visibleRows,makeSnapshot,applyChange} from "./offline-store";
type SyncState="loading"|"synced"|"syncing"|"offline"|"pending"|"blocked";
class LedgerError extends Error{constructor(message:string,public code:number){super(message)}}
async function api<T>(path:string,options:RequestInit={}):Promise<T>{
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),12000);
 try{
  const response=await fetch(path,{cache:"no-store",credentials:"same-origin",redirect:"manual",...options,signal:controller.signal});
  if(response.type==="opaqueredirect"||response.status===401||response.status===302)throw new LedgerError("Sign in again to sync your ledger.",401);
  if(!(response.headers.get("content-type")||"").includes("application/json"))throw new LedgerError("Ledger could not reach your account.",response.status===200?401:response.status);
  const data=await response.json() as T&{error?:string};
  if(!response.ok)throw new LedgerError(data.error||"Unable to sync your ledger.",response.status);
  return data;
 }finally{clearTimeout(timer)}
}
function authError(e:unknown){return e instanceof LedgerError&&e.code===401}
function message(e:unknown){return e instanceof Error&&(e.name!=="AbortError"&&e.name!=="TypeError")?e.message:"Connection interrupted. Your local changes are safe."}
function offlineOwner(){try{return localStorage.getItem("ledger-offline-owner")}catch{return null}}
function setOfflineOwner(owner:string){try{localStorage.setItem("ledger-offline-owner",owner)}catch{}}
function networkDown(){return typeof navigator!=="undefined"&&!navigator.onLine}
async function send(owner:string,change:Change):Promise<Tx|undefined>{
 const payload=change.method==="DELETE"?{id:change.id}:change.transaction;
 const data=await api<{transaction?:Tx}>("/api/transactions",{method:change.method,headers:{"Content-Type":"application/json","X-Ledger-Owner":owner},body:JSON.stringify(payload)});
 if(change.method!=="DELETE"&&!data.transaction)throw new Error("Server did not confirm the transaction.");
 return data.transaction;
}
export function useLedger(){
 const [tx,setTx]=useState<Tx[]>([]);const [username,setUsername]=useState("");const [cardStatement,setCardStatement]=useState<CardStatement|null|undefined>(undefined);const [cardEmis,setCardEmis]=useState<CardEmi[]>([]);const [balances,setBalances]=useState<BalanceSettings|null|undefined>(undefined);
 const [forecastItems,setForecastItems]=useState<ForecastItem[]>([]),[forecastSettings,setForecastSettings]=useState<ForecastSettings|undefined>(undefined);
 const [budgets,setBudgets]=useState<Budget[]>([]);const [goals,setGoals]=useState<Goal[]>([]);
 const [loading,setLoading]=useState(true),[error,setError]=useState(""),[unauth,setUnauth]=useState(false),[planError,setPlanError]=useState("");
 const [syncState,setSyncState]=useState<SyncState>("loading"),[syncMessage,setSyncMessage]=useState(""),[connected,setConnected]=useState(false),[deviceReady,setDeviceReady]=useState(false),[pending,setPending]=useState<Change[]>([]);
 const snapshot=useRef<Snapshot|null>(null),readyRef=useRef(false),runRef=useRef<Promise<void>|null>(null),refreshAgain=useRef(false);
 const present=useCallback((s:Snapshot)=>{snapshot.current=s;setUsername(s.username??"");setTx(visibleRows(s));setPending(s.queue);setBudgets(s.plan.budgets);setGoals(s.plan.goals);setBalances(s.plan.balances);setCardStatement(s.plan.cardStatement);setCardEmis(s.plan.cardEmis??[]);setForecastItems(s.plan.forecastItems??[]);setForecastSettings(s.plan.forecastSettings);setError("");setUnauth(false);setLoading(false)},[]);
 const setDevice=(v:boolean)=>{readyRef.current=v;setDeviceReady(v)};
 const authLost=useCallback(async(purge=false)=>{const current=snapshot.current?.owner;if(!offlineOwner()||offlineOwner()===current||purge)setOfflineOwner("locked");try{await deactivate(current,purge)}catch{}snapshot.current=null;setUsername("");setTx([]);setBudgets([]);setGoals([]);setBalances(undefined);setCardStatement(undefined);setCardEmis([]);setForecastItems([]);setForecastSettings(undefined);setPending([]);setLoading(false);setUnauth(true);setConnected(false);setSyncState("blocked");setSyncMessage("Sign in to sync changes saved on this device.")},[]);
 const refreshPlan=useCallback(async()=>{
  const owner=snapshot.current?.owner;if(!owner||networkDown())return false;
  try{
   const data=await api<PlanPayload>("/api/plan",{headers:{"X-Ledger-Owner":owner}});
   if(snapshot.current?.owner!==owner)return false;
   const plan={budgets:data.budgets||[],goals:data.goals||[],balances:data.balances??null,cardStatement:data.cardStatement??null,cardEmis:data.cardEmis??[],forecastItems:data.forecastItems??[],forecastSettings:data.forecastSettings??{reserve:0}};
   if(readyRef.current){const s=await storePlan(owner,plan);if(snapshot.current?.owner===owner)present(s)}
   else if(snapshot.current){present({...snapshot.current,plan})}
   setPlanError("");return true;
  }catch(e){if(authError(e)){await authLost();return false}setPlanError(message(e));return false}
 },[present,authLost]);
 const syncOnce=useCallback(async()=>{
  setSyncMessage("");
  let cached:Snapshot|undefined,verifiedOwner:string|undefined;
  try{cached=await getActive();const permitted=offlineOwner();if(permitted&&cached?.owner!==permitted)cached=undefined;setDevice(true)}catch{setDevice(false)}
  if(networkDown()){
   setConnected(false);setSyncState("offline");
   if(cached){present(cached);setPlanError("");setUnauth(false)}
   else if(snapshot.current){setLoading(false)}
   else {setLoading(false);setError("Open Ledger online once so it can prepare offline storage.")}
   return;
  }
  setSyncState("syncing");
  try{
   const remote=await api<{owner:string,username?:string,transactions:Tx[]}>("/api/transactions");
   if(!/^[0-9a-f]{64}$/.test(remote.owner)||!Array.isArray(remote.transactions))throw new Error("Ledger account verification failed.");
   verifiedOwner=remote.owner;
   setConnected(true);
   if(snapshot.current&&snapshot.current.owner!==remote.owner){snapshot.current=null;setTx([]);setUsername("");setBalances(undefined);setCardStatement(undefined);setCardEmis([]);setForecastItems([]);setForecastSettings(undefined);setBudgets([]);setGoals([]);setPending([])}
   let next:Snapshot;
   try{next=await replaceServer(remote.owner,remote.transactions,remote.username);setOfflineOwner(remote.owner);setDevice(true)}
   catch{
    setDevice(false);
    if(cached?.owner===remote.owner&&cached.queue.length){present(cached);setSyncState("blocked");setSyncMessage("Device storage could not be opened. Pending changes remain on this device; try again.");return}
    next=makeSnapshot(remote.owner,remote.transactions,undefined,remote.username);
   }
   present(next);
   if(readyRef.current){
    while(true){
     const latest=await getSnapshot(remote.owner);
     if(!latest)throw new Error("Device storage could not be read.");
     if(!latest.queue.length){present(latest);break}
     const change=latest.queue[0];
     const saved=await send(remote.owner,change);
     const updated=await ack(remote.owner,change.opId,saved);
     if(snapshot.current?.owner===remote.owner)present(updated);
    }
   }
   setSyncState("synced");setSyncMessage(readyRef.current?"":"Device storage is unavailable; online use only.");
   await refreshPlan();
  }catch(e){
   if(authError(e)){await authLost();return}
   const candidate=snapshot.current||cached;const fallback=verifiedOwner&&candidate?.owner!==verifiedOwner?undefined:candidate;
   if(fallback)present(fallback);
   else{setLoading(false);setError(message(e))}
   const isOffline=networkDown()||!(e instanceof LedgerError);
   setConnected(!isOffline);setSyncState(isOffline?"offline":"blocked");setSyncMessage(message(e));
  }finally{setLoading(false)}
 },[present,refreshPlan,authLost]);
 const refresh=useCallback(()=>{
  if(runRef.current){refreshAgain.current=true;return runRef.current}
  const run=async()=>{
   // Web Locks serialize foreground sync across multiple tabs when available.
   if(typeof navigator!=="undefined"&&navigator.locks?.request)await navigator.locks.request("ledger-account-sync",syncOnce);
   else await syncOnce();
  };
  const p=run().catch(e=>{setSyncState("blocked");setSyncMessage(message(e));setLoading(false)}).finally(()=>{runRef.current=null;if(refreshAgain.current){refreshAgain.current=false;void refresh()}});
  runRef.current=p;return p;
 },[syncOnce]);
 useEffect(()=>{
  void refresh();
  const onOnline=()=>{void refresh()},onOffline=()=>{setConnected(false);setSyncState("offline")};
  const onVisible=()=>{if(document.visibilityState==="visible")void refresh()};
  window.addEventListener("online",onOnline);window.addEventListener("offline",onOffline);window.addEventListener("focus",onVisible);document.addEventListener("visibilitychange",onVisible);
  const interval=setInterval(()=>{if(document.visibilityState==="visible"&&!networkDown()&&snapshot.current?.queue.length)void refresh()},30000);
  return()=>{clearInterval(interval);window.removeEventListener("online",onOnline);window.removeEventListener("offline",onOffline);window.removeEventListener("focus",onVisible);document.removeEventListener("visibilitychange",onVisible)}
 },[refresh]);
 const change=useCallback(async(op:Change)=>{
  const s=snapshot.current;if(!s)throw new Error("Open Ledger online before recording transactions.");
  if(readyRef.current){
   // The queue write completes before acknowledging the save or updating the UI.
   const saved=await enqueue(s.owner,op);if(snapshot.current?.owner===s.owner)present(saved);setSyncState(networkDown()?"offline":"pending");
   if(!networkDown())void refresh();
   return {queued:true};
  }
  if(networkDown())throw new Error("Device storage is unavailable. Connect to the internet before saving.");
  const canonical=await send(s.owner,op);
  if(snapshot.current?.owner===s.owner)present({...s,server:applyChange(s.server,op,canonical)});
  return {queued:false};
 },[present,refresh]);
 const planWrite=useCallback(async(body:Record<string,unknown>)=>{
  if(networkDown()||!snapshot.current)throw new Error("Connect to the internet to edit your plan.");
  const owner=snapshot.current.owner;
  await api("/api/plan",{method:"POST",headers:{"Content-Type":"application/json","X-Ledger-Owner":owner},body:JSON.stringify(body)});
  if(!await refreshPlan())throw Error("Saved to server, but refresh failed. Sync again to see the changes.");
 },[refreshPlan]);
 const signOut=useCallback(async()=>{
  if(networkDown())throw Error("Connect to the internet before signing out.");
  if(runRef.current)await runRef.current;
  if(snapshot.current?.queue.length)throw Error("Sync pending changes before signing out.");
  await api("/api/session",{method:"POST",headers:{"Content-Type":"application/json",...(snapshot.current?.owner?{"X-Ledger-Owner":snapshot.current.owner}:{})},body:JSON.stringify({action:"logout"})});
  await authLost(true);try{localStorage.setItem("ledger-account-event",crypto.randomUUID())}catch{}
 },[authLost]);
 return {tx,username,balances,cardStatement,cardEmis,forecastItems,forecastSettings,budgets,goals,setBudgets,setGoals,loading,error,unauth,planError,syncState,syncMessage,connected,deviceReady,pending,refresh,refreshPlan,change,planWrite,signOut};
}
