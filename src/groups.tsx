import React,{useState,useEffect,useRef} from "react";
import {ArrowLeft,Users,Plus,RefreshCw,ChevronRight,Share2} from "lucide-react";
import {equalShares,breakdown} from "./split";
const parse=(s:string)=>/^\d{1,9}(\.\d{1,2})?$/.test(s)?Math.round(Number(s)*100):0;
const inviteKey=()=>location.hash.match(/^#trip=([\w-]{32})$/)?.[1]||"";
export default function Groups({me,today,display,back}){
 const [list,L]=useState<any[]>([]),[g,G]=useState<any>(null),[busy,B]=useState(false),[error,E]=useState(""),[mode,M]=useState(inviteKey()?"join":"list");
 const [title,T]=useState(""),[raw,R]=useState(""),[payer,P]=useState(me),[date,D]=useState(today),[people,S]=useState<string[]>([]),[custom,C]=useState(false),[values,V]=useState(Object.create(null)),[pay,Y]=useState<any>(null),[code,K]=useState(inviteKey),[link,H]=useState(""),[note,N]=useState("");
 const lock=useRef(false),createId=useRef(crypto.randomUUID());
 const money=display,label=(n:string)=>n===me?"You":n;
 const report=g?breakdown(g):null,mine=report?.stats.find(s=>s.name===me);
 const amount=parse(raw),shares=custom?people.map(name=>({name,amount:parse(values[name]||"")})):equalShares(amount,people);
 const left=amount-shares.reduce((a,b)=>a+b.amount,0);
 async function load(data?:any,id?:string){
  if(lock.current)return;
  lock.current=true;B(true);E("");N("");
  try{
   const r=await fetch("/api/groups"+(id?"?id="+id:""),{cache:"no-store",headers:{"Content-Type":"application/json","X-Ledger-User":me},method:data?"POST":"GET",body:data?JSON.stringify(data):undefined});
   const result=await r.json();
   if(!r.ok){if(r.status===409&&g){const fresh=await fetch("/api/groups?id="+g.id,{cache:"no-store",headers:{"X-Ledger-User":me}});if(fresh.ok)G(await fresh.json())}throw Error(result.error)}
   if(Array.isArray(result)){L(result);G(null);M("list");H("")}
   else{
    G(result);M("detail");
    if(data?.action==="join"){history.replaceState(null,"",location.pathname);K("")}
    if(data?.action==="create")createId.current=crypto.randomUUID();
    if(result.token)H(location.origin+"/#trip="+result.token);
    else if(!result.inviteActive||result.id!==g?.id)H("");
   }
   window.scrollTo(0,0);
  }catch(e){E(e instanceof TypeError?"Connect to the internet to use shared groups.":e.message)}
  finally{B(false);lock.current=false}
 }
 useEffect(()=>{if(!inviteKey())void load();const change=()=>{if(inviteKey()){K(inviteKey());M("join");E("")}};window.addEventListener("hashchange",change);return()=>window.removeEventListener("hashchange",change)},[]);
 const write=(action:string,data={})=>load({action,group:g.id,rev:g.rev,...data});
 function open(kind:string){M(kind);E("");N("");window.scrollTo(0,0)}
 function goBack(){if(busy)return;if(mode==="list")back();else if(mode==="join"){history.replaceState(null,"",location.pathname);K("");void load()}else if(mode==="detail")void load();else open(g?"detail":"list")}
 function start(d?:any){T("");R(d?String(d.amount/100):"");P(d?.from||me);D(today);S([...g.members]);C(false);V(Object.create(null));Y(d);open(d?"settle":"expense")}
 async function share(){try{if(navigator.share)await navigator.share({title:g.title,text:"Join our Ledger group",url:link});else{await navigator.clipboard.writeText(link);N("Invite copied")}}catch{N("Copy the invitation from the field below.")}}
 const field=<label className="field-label">Amount (₹)<input inputMode="decimal" placeholder="0.00" required value={raw} onChange={e=>R(e.target.value)}/></label>;
 const when=<label className="field-label">Date<input required type="date" value={date} max={today} onChange={e=>D(e.target.value)}/></label>;
 return <div className="trips">
 <div className="page-heading"><button className="icon-button" aria-label="Back" disabled={busy} onClick={goBack}><ArrowLeft size={20}/></button><h1>{{list:"Group split",create:"New group",join:"Join group",detail:g?.title,expense:"Add expense",settle:"Settle up"}[mode]}</h1>{["list","detail"].includes(mode)&&<button className="icon-button" disabled={busy} aria-label="Refresh groups" onClick={()=>load(undefined,g?.id)}><RefreshCw size={18}/></button>}</div>
 {busy&&<p role="status">Updating…</p>}{error&&<p className="form-error" role="alert">{error}</p>}
 {mode==="list"&&<><div className="quick-actions"><button className="primary-button" disabled={busy} onClick={()=>{T("");open("create")}}><Plus size={18}/> New group</button><button className="secondary-button" disabled={busy} onClick={()=>open("join")}>Join group</button></div>
 {list.map(i=><button key={i.id} className="trip-link" disabled={busy} onClick={()=>load(undefined,i.id)}><Users size={20}/><span><strong>{i.title}</strong><small>{i.count} members</small></span><ChevronRight size={16}/></button>)}
 {!list.length&&!busy&&<p>Start a trip and invite friends, or join with an invitation link.</p>}<p>Shared entries stay separate from personal balances. Groups require an internet connection.</p></>}
 {mode==="create"&&<form onSubmit={e=>{e.preventDefault();void load({action:"create",title,id:createId.current})}}><label className="field-label">Group name<input required maxLength={60} placeholder="Goa trip" value={title} onChange={e=>T(e.target.value)}/></label><p>Invite friends after creating your group. Members see each other’s usernames and the full group history.</p><button className="primary-button" disabled={!title.trim()||busy}>Create group</button></form>}
 {mode==="join"&&<form onSubmit={e=>{e.preventDefault();void load({action:"join",token:code.trim().split("#trip=").pop()})}}><label className="field-label">Invitation link or code<input autoCapitalize="none" autoCorrect="off" required value={code} onChange={e=>K(e.target.value)}/></label><p>Joining shares your username ({me}) and group entries with the members. Only use invitations from people you trust.</p><button className="primary-button" disabled={busy||!code.trim()}>Join group</button></form>}
 {mode==="detail"&&g&&<>
 <section className="trip-hero"><small>Group expenses</small><strong>{money(report.total)}</strong><div className="trip-stats">{[["You paid",mine.paid],["Your share",mine.share],["Your net",mine.net]].map(([k,v])=><span key={k}><small>{k}</small>{money(v)}</span>)}</div></section>
 <button className="primary-button" disabled={busy||g.members.length<2} onClick={()=>start()}><Plus size={18}/> Add shared expense</button>
 {g.members.length<2&&<p>Invite a friend, then refresh once they join.</p>}
 {g.members[0]===me&&<details open={g.members.length===1||!!link}><summary>Invite friends</summary><p>Anyone with the link can join for 7 days and see the group history. Creating a new link disables the previous one.</p>
 {link&&<><button className="secondary-button" onClick={share}><Share2 size={17}/> Share invite</button><label className="field-label">Copy link<input readOnly value={link} onFocus={e=>e.target.select()}/></label>{note&&<p>{note}</p>}</>}
 <button disabled={busy} className="text-button" onClick={()=>write("invite")}>{g.inviteActive?"Replace invite link":"Create invite link"}</button>{g.inviteActive&&<button className="text-button" disabled={busy} onClick={()=>write("close")}>Disable link</button>}</details>}
 <h2>Who owes whom</h2>
 {report.debts.length===0&&<p>All settled</p>}
 {[...report.debts].sort((a,b)=>Number([b.from,b.to].includes(me))-Number([a.from,a.to].includes(me))).map(d=><div className="trip-row" key={d.from+":"+d.to}><span>{label(d.from)} {d.from===me?"owe":"owes"} {d.to===me?"you":d.to}<strong className={d.to===me?"green":d.from===me?"red":""}>{money(d.amount)}</strong></span>{[d.from,d.to].includes(me)&&<button className="mini-button" disabled={busy} onClick={()=>start(d)}>Settle up</button>}</div>)}
 <h2>Members · {g.members.length}</h2>
 {report.stats.map(s=><div className="trip-row" key={s.name}><span>{label(s.name)}<small>Paid {money(s.paid)} · Share {money(s.share)}</small></span><span>{s.net>0?"+":""}{money(s.net)}</span></div>)}
 <h2>History</h2>
 {!g.entries.length&&<p>No shared expenses yet.</p>}
 {[...g.entries].reverse().map(e=><details key={e.id}><summary>{e.to?"Repayment":e.title} · {money(e.amount)}<small>{e.date} · {label(e.payer)} paid {e.to?label(e.to):""}</small></summary>{e.shares?.map(s=><div className="trip-row" key={s.name}>{label(s.name)}<span>{money(s.amount)}</span></div>)}<p>Added by {label(e.author)}</p>{e.author===me&&<button className="text-button red" disabled={busy} onClick={()=>{if(confirm("Remove this entry for everyone and recalculate balances?"))void write("delete",{id:e.id})}}>Remove entry</button>}</details>)}
 </>}
 {mode==="expense"&&<form onSubmit={e=>{e.preventDefault();void write("expense",{title,id:crypto.randomUUID(),payer,amount,date,shares})}}>
 <label className="field-label">Expense name<input required maxLength={80} value={title} onChange={e=>T(e.target.value)} placeholder="Dinner, taxi, hotel…"/></label>{field}
 <label className="field-label">Paid by<select value={payer} onChange={e=>P(e.target.value)}>{g.members.map(n=><option key={n} value={n}>{label(n)}</option>)}</select></label>{when}
 <h2>Split between</h2><div className="type-selector">{["Equally","Exact amounts"].map((s,i)=><button key={s} type="button" className={custom===!!i?"picked":""} onClick={()=>C(!!i)}>{s}</button>)}</div>
 {g.members.map(n=><div className="trip-row" key={n}><label><input type="checkbox" checked={people.includes(n)} onChange={e=>S(e.target.checked?[...people,n]:people.filter(a=>a!==n))}/>{label(n)}</label>{people.includes(n)&&(custom?<input className="trip-value" aria-label={n+" share in rupees"} inputMode="decimal" placeholder="₹0" value={Object.hasOwn(values,n)?values[n]:""} onChange={e=>V({...values,[n]:e.target.value})}/>:money(shares.find(s=>s.name===n)?.amount||0))}</div>)}
 {custom&&<p>{left<0?"Over by ":"Left to split "}{money(Math.abs(left))}</p>}<button className="primary-button" disabled={busy||!people.length||!amount||!!left||!title.trim()||custom&&people.some(n=>!parse(Object.hasOwn(values,n)?values[n]:""))}>Save shared expense</button></form>}
 {mode==="settle"&&<form onSubmit={e=>{e.preventDefault();void write("settle",{id:crypto.randomUUID(),payer:pay.from,to:pay.to,date,amount})}}><p>{label(pay.from)} → {label(pay.to)} · {money(pay.amount)} outstanding</p>{field}{when}<p>Record only money already paid. Ledger does not send money.</p><button className="primary-button" disabled={busy||!amount||amount>pay.amount}>Record repayment</button></form>}
 </div>
}
