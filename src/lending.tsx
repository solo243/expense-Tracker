import React,{useEffect,useState,useRef} from "react";
import {ArrowLeft,ChevronRight,HandCoins,Plus,RefreshCw} from "lucide-react";
import {loanSummary,paise,remaining} from "./loans";
type Payment={date:string,amount:number,method:string};
type Loan=Payment&{name:string,id:string,rev:number,kind:string,due:string,note:string,payments:Payment[]};
const dateLabel=(date:string)=>new Date(date+"T12:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
export default function Lending({me,compact,open,back,display,hidden}){
 const [rows,setRows]=useState<Loan[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState("");
 const [mode,setMode]=useState("list"),[item,setItem]=useState<Loan|null>(null),[raw,setRaw]=useState(""),[method,setMethod]=useState("Cash"),[date,setDate]=useState(today),[day,setDay]=useState(today);
 const lock=useRef(false),form=mode==="edit",pay=mode==="pay";
 const view=useRef(mode);view.current=mode;
 const {active,closed,collect,repay,due,overdue}=loanSummary(rows,day);
 const dueText=[overdue?overdue+" overdue":"",due?due+" due today":""].filter(Boolean).join(" · ");
 function screen(next:string,row:Loan|null=null){
  setItem(row);setMode(next);setError("");window.scrollTo(0,0);
  if(row){setRaw(row.rev?String((next==="pay"?remaining(row):row.amount)/100):"");setDate(today());setMethod(row.method)}
 }
 async function load(data?:object){
  if(lock.current)return;
  lock.current=true;setBusy(true);setError("");setDay(today());
  try{
   const res=await fetch("/api/loans",{cache:"no-store",method:data?"POST":"GET",headers:{"X-Ledger-User":me,"Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});
   const result=await res.json();
   if(!res.ok){
    if(res.status===409){screen("list");setRows([]);const fresh=await fetch("/api/loans",{cache:"no-store",headers:{"X-Ledger-User":me}});if(fresh.ok)setRows(await fresh.json())}
    throw Error(result.error);
   }
   if(!data)setRows(result);
   else{
    setRows(old=>[...(result.deleted?[]:[result]),...old.filter(r=>r.id!==result.id)]);
    screen("list");
   }
  }catch(e){setError(e instanceof TypeError?"Connect to the internet to check reminders.":e.message);if(!compact)window.scrollTo(0,0)}
  finally{setBusy(false);lock.current=false}
 }
 useEffect(()=>{
  void load();
  const update=()=>{setDay(today());if(document.visibilityState==="visible"&&view.current==="list")void load()};
  const timer=setInterval(()=>setDay(today()),60000);
  document.addEventListener("visibilitychange",update);window.addEventListener("online",update);
  return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",update);window.removeEventListener("online",update)};
 },[compact]);
 const dueLabel=(r:Loan)=>!r.due?"No due date":r.due===day?"Due today":(r.due<day?"Overdue · ":"Due ")+dateLabel(r.due);
 if(compact)return <button className="trip-link" onClick={open}><HandCoins size={20}/><span><strong>Lending & borrowing</strong>
 <small className={!hidden&&overdue?"red":""}>{error?"Tap to check reminders":hidden||!active.length?"Private reminders · Separate from wallet":dueText||(active[0].due?dueLabel(active[0])+" · "+active[0].name:active.length+" open reminders")}</small></span><ChevronRight size={16}/></button>;
 const goBack=()=>mode==="list"?back():screen("list");
 const action=(r:Loan,act:string)=>load({id:r.id,rev:r.rev,action:act});
 const row=(r:Loan)=>{
  const left=remaining(r),lent=r.kind==="lent";
  return <details key={r.id} className="loan">
   <summary><span>{r.name}<small>{lent?"You lent":"You borrowed"} · {r.method}</small>{left>0&&<small className={r.due&&r.due<=day?"red":""}>{dueLabel(r)}</small>}</span>
    <strong className={!left?"":lent?"green":"red"}>{display(left||r.amount)}<small>{left?(lent?"To collect":"To repay"):"Settled"}</small></strong><ChevronRight size={16}/></summary>

   <div className="trip-row"><span>{dateLabel(r.date)} · Original</span>{display(r.amount)}</div>
   {r.note&&<p>{r.note}</p>}
   {r.payments.map((p,i)=><div key={i} className="trip-row"><span>{lent?"Received":"Repaid"} · {p.method}<small>{dateLabel(p.date)}</small></span>{display(p.amount)}</div>)}
   {left>0&&<button className="primary-button" disabled={busy||hidden} onClick={()=>screen("pay",r)}>{lent?"Record money received":"Record repayment"}</button>}
   {hidden&&<small>Show amounts to edit or record payments.</small>}
   <div className="loan-actions"><button disabled={busy||hidden} onClick={()=>screen("edit",r)}>Edit</button>
   {!!r.payments.length&&<button disabled={busy||hidden} onClick={()=>{if(confirm("Undo the last recorded payment?"))void action(r,"undo")}}>Undo last</button>}
   <button className="red" disabled={busy} onClick={()=>{if(confirm("Delete this reminder and its payment history? Your wallet stays unchanged."))void action(r,"delete")}}>Delete</button></div>
  </details>
 };
 function submit(e:React.FormEvent){
  e.preventDefault();if(!item)return;
  const {id,rev,name,kind,due,note}=item;
  void load(pay?{action:"pay",id,rev,amount:paise(raw),date,method}:{action:"save",id,rev,name,kind,due,note,amount:paise(raw),date:item.date,method});
 }
 return <div className="trips loans">
 <div className="page-heading"><button className="icon-button" disabled={busy} onClick={goBack} aria-label="Back"><ArrowLeft size={20}/></button>
 <h1>{pay?"Record payment":form?item?.rev?"Edit reminder":"New reminder":"Lending & borrowing"}</h1>
 {mode==="list"&&<button className="icon-button" disabled={busy} onClick={()=>load()} aria-label="Refresh reminders"><RefreshCw size={18}/></button>}</div>
 {busy&&<small role="status">Updating…</small>}{error&&<p className="form-error" role="alert">{error}</p>}
 {mode==="list"?<>
 {!error&&<section className="my-split"><div><span>To collect</span><strong className="green">{display(collect)}</strong></div><div><span>To repay</span><strong className="red">{display(repay)}</strong></div></section>}
 <button className="primary-button" disabled={busy} onClick={()=>screen("edit",{name:"",amount:0,id:crypto.randomUUID(),rev:0,kind:"lent",method:"Cash",date:today(),due:"",note:"",payments:[]})}><Plus size={18}/>New reminder</button>
 <p>Private reminders only. Your wallet, budgets and group balances stay unchanged.</p>
 {dueText&&<strong className="red">{dueText}</strong>}
 {active.map(row)}
 {!active.length&&!busy&&!error&&<div className="empty"><strong>{closed.length?"All settled":"No reminders yet"}</strong><small>Add a person and an optional due date to see reminders here and on Home.</small></div>}
 {!!closed.length&&<details><summary>Settled ({closed.length})</summary>{closed.map(row)}</details>}
 </>:item&&<form onSubmit={submit}>
 {form?<><div className="type-selector">{["lent","borrowed"].map(k=><button key={k} type="button" disabled={busy||!!item.payments.length} className={item.kind===k?"picked":""} onClick={()=>setItem({...item,kind:k})}>{k==="lent"?"I lent":"I borrowed"}</button>)}</div>
 <label className="field-label">Person<input required maxLength={64} placeholder="Name" value={item.name} onChange={e=>setItem({...item,name:e.target.value})}/></label></>:<p>{item.kind==="lent"?"To collect from ":"To repay to "}{item.name} · {display(remaining(item))}</p>}
 <label className="field-label">{pay?item.kind==="lent"?"Received":"Repaid":"Original amount"} (₹)<input required inputMode="decimal" maxLength={12} placeholder="0.00" value={raw} onChange={e=>setRaw(e.target.value)}/></label>
 <label className="field-label">Method<select value={method} onChange={e=>setMethod(e.target.value)}>{["Cash","UPI","Bank","Other"].map(m=><option key={m}>{m}</option>)}</select></label>
 <label className="field-label">{pay?"Payment date":item.kind==="lent"?"Date lent":"Date borrowed"}<input required type="date" min={pay?item.date:"1900-01-01"} max={day} value={pay?date:item.date} onChange={e=>pay?setDate(e.target.value):setItem({...item,date:e.target.value})}/></label>
 {form?<><label className="field-label">Due date (optional)<input type="date" min={item.date} value={item.due} onChange={e=>setItem({...item,due:e.target.value})}/></label>
 <label className="field-label">Note (optional)<input maxLength={200} value={item.note} placeholder="What was this for?" onChange={e=>setItem({...item,note:e.target.value})}/></label></>:<p>{paise(raw)>remaining(item)?"Amount exceeds the balance":paise(raw)===remaining(item)?"This settles the reminder in full.":"Remaining · "+display(remaining(item)-paise(raw))}</p>}
 <button className="primary-button" disabled={busy||!paise(raw)||!item.name.trim()||pay&&paise(raw)>remaining(item)}>{form?"Save reminder":"Save payment"}</button>
 <small>Only updates this reminder. No money is transferred.</small></form>}
 </div>
}
