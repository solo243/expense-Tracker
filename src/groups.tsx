import React,{useState,useEffect,useRef} from "react";
import {ArrowLeft,Users,Plus,RefreshCw,ChevronRight,Share2} from "lucide-react";
import {Avatar} from "./profile";
import {equalShares,breakdown,personalBalances,pairHistory} from "./split";
const parse=(s:string)=>/^\d{1,9}(\.\d{1,2})?$/.test(s)?Math.round(Number(s)*100):0;
const inviteKey=()=>location.hash.match(/^#trip=([\w-]{32})$/)?.[1]||"";
function useGroupRefresh(enabled:boolean,refresh:()=>void){
 const [pull,setPull]=useState(0);
 const latest=useRef(refresh);
 latest.current=refresh;
 useEffect(()=>{
  if(!enabled)return;
  const shell=document.querySelector<HTMLElement>(".app-shell");
  if(!shell)return;
  let origin:Touch|null=null,distance=0;
  function reset(){origin=null;distance=0;setPull(0)}
  function begin(e:TouchEvent){
   reset();
   if(e.touches.length===1&&window.scrollY<=0&&!(e.target as Element).closest("input,select,textarea,.bottom-nav,.modal-backdrop"))
    origin=e.touches[0];
  }
  function move(e:TouchEvent){
   if(!origin)return;
   if(e.touches.length!==1||window.scrollY>0)return reset();
   const dy=e.touches[0].clientY-origin.clientY,dx=e.touches[0].clientX-origin.clientX;
   if(dy<=0||Math.abs(dx)>dy)return reset();
   if(e.cancelable)e.preventDefault();
   distance=Math.min(120,dy);
   setPull(distance);
  }
  function finish(){const ready=distance>=80;reset();if(ready)latest.current()}
  document.documentElement.classList.add("group-pull");
  shell.addEventListener("touchstart",begin,{passive:true});
  shell.addEventListener("touchmove",move,{passive:false});
  shell.addEventListener("touchend",finish);
  shell.addEventListener("touchcancel",reset);
  return ()=>{
   document.documentElement.classList.remove("group-pull");
   shell.removeEventListener("touchstart",begin);
   shell.removeEventListener("touchmove",move);
   shell.removeEventListener("touchend",finish);
   shell.removeEventListener("touchcancel",reset);
   reset();
  };
 },[enabled]);
 return pull;
}
export default function Groups({me,today,display,back}){
 const [list,L]=useState<any[]>([]),[g,G]=useState<any>(null),[busy,B]=useState(false),[error,E]=useState(""),[mode,M]=useState(inviteKey()?"join":"list");
 const [title,T]=useState(""),[raw,R]=useState(""),[payer,P]=useState(me),[date,D]=useState(today),[people,S]=useState<string[]>([]),[custom,C]=useState(false),[values,V]=useState(Object.create(null)),[pay,Y]=useState<any>(null),[code,K]=useState(inviteKey),[link,H]=useState(""),[note,N]=useState("");
 const lock=useRef(false),createId=useRef(crypto.randomUUID());
 const money=display;
 const profile=(n:string)=>g?.profiles&&Object.hasOwn(g.profiles,n)?g.profiles[n]:undefined;
 const person=(n:string)=>profile(n)?.name?profile(n).name+" (@"+n+")":n;
 const label=(n:string)=>n===me?"You":person(n);
 const portrait=(n:string,size=32)=><Avatar name={profile(n)?.name||n} photo={profile(n)?.photo} size={size}/>;
 const report=g?breakdown(g):null,mine=report?.stats.find(s=>s.name===me);
 const [tab,setTab]=useState("Balances");
 const balances=report?personalBalances(report.debts,me):null;
 const [confirmation,setConfirmation]=useState(""),[ack,setAck]=useState(false);
 const organizer=g?.members[0]===me;
 const hasTabs=g&&(g.members.length>1||g.entries.length>0);
 const involved=(member:string)=>report.debts.some(d=>d.from===member||d.to===member);
 const refreshable=["list","detail"].includes(mode);
 const pull=useGroupRefresh(refreshable&&!busy,()=>load(undefined,g?.id));
 const amount=parse(raw),shares=custom?people.map(name=>({name,amount:parse(values[name]||"")})):equalShares(amount,people);
 const left=amount-shares.reduce((a,b)=>a+b.amount,0);
 async function load(data?:any,id?:string){
  if(lock.current)return;
  lock.current=true;B(true);E("");N("");
  try{
   const r=await fetch("/api/groups"+(id?"?id="+id:""),{cache:"no-store",headers:{"Content-Type":"application/json","X-Ledger-User":me},method:data?"POST":"GET",body:data?JSON.stringify(data):undefined});
   const result=await r.json();
   if(!r.ok){
    if(r.status===404&&g&&data?.action!=="join"){G(null);H("");L(list.filter(i=>i.id!==g.id));M("list")}
    if(r.status===409&&g){const fresh=await fetch("/api/groups?id="+g.id,{cache:"no-store",headers:{"X-Ledger-User":me}});if(fresh.ok){
     const latest=await fresh.json();G(latest);H("");setAck(false);setConfirmation("");
     if(latest.archived||mode==="deleteGroup"||mode==="settle"||latest.members.join()!==g.members.join())M("detail");
    }}throw Error(result.error)}
   if(Array.isArray(result)){L(result);G(null);M("list");H("")}
   else{
    if(result.id!==g?.id||data?.action==="expense"||data?.action==="settle")setTab("Balances");
    G(result);M("detail");
    if(data?.action==="join"){history.replaceState(null,"",location.pathname);K("")}
    if(data?.action==="create")createId.current=crypto.randomUUID();
    if(result.token)H(location.origin+"/#trip="+result.token);
    else if(!result.inviteActive||result.id!==g?.id)H("");
   }
   window.scrollTo(0,0);
  }catch(e){window.scrollTo(0,0);E(e instanceof TypeError?"Connect to the internet to use shared groups.":e.message)}
  finally{B(false);lock.current=false}
 }
 useEffect(()=>{if(!inviteKey())void load();const change=()=>{if(inviteKey()){K(inviteKey());M("join");E("")}};window.addEventListener("hashchange",change);return()=>window.removeEventListener("hashchange",change)},[]);
 const write=(action:string,data={})=>load({action,group:g.id,rev:g.rev,...data});
 function open(kind:string){M(kind);E("");N("");window.scrollTo(0,0)}
 function goBack(){if(busy)return;if(mode==="list")back();else if(mode==="join"){history.replaceState(null,"",location.pathname);K("");void load()}else if(mode==="detail")void load();else open(g?"detail":"list")}
 function start(d?:any){T("");R(d?String(d.amount/100):"");P(d?.from||me);D(today);S([...g.members]);C(false);V(Object.create(null));Y(d);open(d?"settle":"expense")}
 async function share(){try{if(navigator.share)await navigator.share({title:g.title,text:"Join our Ledger group",url:link});else{await navigator.clipboard.writeText(link);N("Invite copied")}}catch{N("Copy the invitation from the field below.")}}
 const groupLink=(i:any)=><button key={i.id} className="trip-link" disabled={busy} onClick={()=>load(undefined,i.id)}><Users size={20}/><span><strong>{i.title}</strong><small>{i.count} {i.count===1?"member":"members"}</small></span><ChevronRight size={16}/></button>;
 const field=<label className="field-label">Amount (₹)<input inputMode="decimal" placeholder="0.00" required value={raw} onChange={e=>R(e.target.value)}/></label>;
 const when=<label className="field-label">Date<input required type="date" value={date} max={today} onChange={e=>D(e.target.value)}/></label>;
 return <div className="trips">
 {pull>0&&<div className="pull-hint" role="status" style={{height:pull*.55}}>{pull>=80?"Release to refresh":"Pull to refresh"}</div>}
 <div className="page-heading"><button className="icon-button" aria-label="Back" disabled={busy} onClick={goBack}><ArrowLeft size={20}/></button><h1>{{list:"Group split",create:"New group",join:"Join group",detail:g?.title,expense:"Add expense",settle:"Settle up",deleteGroup:"Delete group"}[mode]}</h1>{refreshable&&<button className="icon-button" disabled={busy} aria-label="Refresh groups" onClick={()=>load(undefined,g?.id)}><RefreshCw className={busy?"split-spin":""} size={18}/></button>}</div>
 {busy&&<div className="pull-hint" role="status">Updating…</div>}{error&&<p className="form-error" role="alert">{error}</p>}
 {mode==="list"&&<><div className="quick-actions"><button className="primary-button" disabled={busy} onClick={()=>{T("");open("create")}}><Plus size={18}/> New group</button><button className="secondary-button" disabled={busy} onClick={()=>open("join")}>Join group</button></div>
 {list.filter(i=>!i.archived).map(groupLink)}
 {list.some(i=>i.archived)&&<details open={list.every(i=>i.archived)}><summary>Archived groups ({list.filter(i=>i.archived).length})</summary>{list.filter(i=>i.archived).map(groupLink)}</details>}
 {!list.length&&!busy&&<p>Start a trip and invite friends, or join with an invitation link.</p>}<p>Shared entries stay separate from personal balances. Groups require an internet connection.</p></>}
 {mode==="create"&&<form onSubmit={e=>{e.preventDefault();void load({action:"create",title,id:createId.current})}}><label className="field-label">Group name<input required maxLength={60} placeholder="Goa trip" value={title} onChange={e=>T(e.target.value)}/></label><p>Invite friends after creating your group. Members see each other’s names, photos, usernames and the full group history.</p><button className="primary-button" disabled={!title.trim()||busy}>Create group</button></form>}
 {mode==="join"&&<form onSubmit={e=>{e.preventDefault();void load({action:"join",token:code.trim().split("#trip=").pop()})}}><label className="field-label">Invitation link or code<input autoCapitalize="none" autoCorrect="off" required value={code} onChange={e=>K(e.target.value)}/></label><p>Joining shares your name, photo, username ({me}) and group entries with the members. Only use invitations from people you trust.</p><button className="primary-button" disabled={busy||!code.trim()}>Join group</button></form>}
 {mode==="detail"&&g&&<>
 {g.archived&&<p role="status">Archived · Read only. {organizer?"Restore this group to make changes.":"Only the organizer can restore this group."}</p>}
 {hasTabs&&<>
 <section className="my-split" aria-label="Your balances">
 {balances.receive||balances.pay?<>
 <div><span>You're owed</span><strong className={balances.receive?"green":""}>{money(balances.receive)}</strong></div>
 <div><span>You owe</span><strong className={balances.pay?"red":""}>{money(balances.pay)}</strong></div>
 </>:<div><strong>{g.entries.length?"You’re all settled":"No expenses yet"}</strong><span>{g.entries.length?"You have no payments due or pending.":"Add the first bill to split it with friends."}</span></div>}
 </section>
 {!g.archived&&g.members.length>1&&<button className="primary-button" disabled={busy} onClick={()=>start()}><Plus size={18}/>Add expense</button>}
 <div className="split-tabs">{["Balances","Activity","Members"].map(name=><button key={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>{name}</button>)}</div>
 {tab==="Balances"&&<>
 {[balances.incoming,balances.outgoing].map((rows,i)=>rows.length>0&&<section key={i}>
 <h2>{i?"People you owe":"Who owes you"}</h2>
 {rows.map(d=>{
  const friend=i?d.to:d.from;
  return <div className="friend-row" key={friend}>
  <details className="friend-info">
   <summary>{portrait(friend,36)}
   <span>{profile(friend)?.name||friend}{profile(friend)?.name&&<small>@{friend}</small>}<strong className={i?"red":"green"}>{money(d.amount)}</strong></span><ChevronRight size={16}/></summary>
   <small>How this adds up</small>
   {pairHistory(g.entries,me,friend).map(({entry:e,delta})=><div className="trip-row" key={e.id}>
    <span>{e.to?"Repayment":e.title}<small>{e.date} · {e.to?(e.payer===me?"You paid "+person(friend):person(friend)+" paid you"):e.payer===me?person(friend)+"’s share":"Your share"}</small></span>
    <span>{(i?-delta:delta)>0?"+":"−"}{money(Math.abs(delta))}</span></div>)}
   <div className="trip-row"><span>{i?"You owe "+person(friend):person(friend)+" owes you"}</span>{money(d.amount)}</div>
  </details>
  {!g.archived&&<button className="mini-button" aria-label={"Settle up with "+person(friend)} disabled={busy} onClick={()=>start(d)}>Settle up</button>}
  </div>
 })}
 </section>)}
 {Boolean(balances.receive||balances.pay)&&<small className="split-tip">Tap a name to see the breakdown.</small>}
 <div className="trip-row">Group spending<span>{money(report.total)}</span></div>
 <div className="trip-row">Your share<span>{money(mine.share)}</span></div>
 </>}
 </>}
 {(tab==="Members"||!hasTabs)&&<>
 {!g.archived&&g.members.length===1&&<p>Invite a friend to start splitting. Pull down to refresh after they join.</p>}
  {organizer&&!g.archived&&<details open={g.members.length===1||!!link}><summary>Invite friends</summary><p>Anyone with the link can join for 7 days and see the group history. Creating a new link disables the previous one.</p>
 {link&&<><button className="secondary-button" onClick={share}><Share2 size={17}/> Share invite</button><label className="field-label">Copy link<input readOnly value={link} onFocus={e=>e.target.select()}/></label>{note&&<p>{note}</p>}</>}
 <button disabled={busy} className="text-button" onClick={()=>write("invite")}>{g.inviteActive?"Replace invite link":"Create invite link"}</button>{g.inviteActive&&<button className="text-button" disabled={busy} onClick={()=>write("close")}>Disable link</button>}</details>}
 <h2>Members · {g.members.length}</h2>
 {report.stats.filter(s=>g.members.includes(s.name)).map(s=><div className="trip-row" key={s.name}>
 <span className="profile-person">{portrait(s.name,38)}<span>{profile(s.name)?.name||s.name}{s.name===me?" (you)":""}{s.name===g.members[0]?" · Organizer":""}{profile(s.name)?.name&&<small>@{s.name}</small>}<small>Paid {money(s.paid)} · Share {money(s.share)}</small></span></span>
 {organizer&&!g.archived&&s.name!==me&&<button className="mini-button" disabled={busy} aria-label={"Remove "+person(s.name)} onClick={()=>{
   if(involved(s.name))return alert("Settle all balances involving "+person(s.name)+" before removing them.");
   if(confirm("Remove "+person(s.name)+"? They will lose access. Past entries stay and the invite link will stop working."))void write("remove",{member:s.name});
 }}>Remove</button>}
 </div>)}
 {report.debts.some(d=>d.from!==me&&d.to!==me)&&<details><summary>Between other members</summary>
 {report.debts.filter(d=>d.from!==me&&d.to!==me).map(d=><div key={d.from+":"+d.to} className="trip-row"><span>{person(d.from)} owes {person(d.to)}</span>{money(d.amount)}</div>)}</details>}
 <h2>Group settings</h2>
 {organizer?<>{g.archived?<button className="secondary-button" disabled={busy} onClick={()=>write("restore")}>Restore group</button>:
 <button className="secondary-button" disabled={busy} onClick={()=>{
  if(confirm("Archive this group for everyone? History stays available, the invite link closes and payments pause until you restore it."))void write("archive")
 }}>Archive group</button>}
 <button className="delete-button wide" disabled={busy} onClick={()=>{setConfirmation("");setAck(false);open("deleteGroup")}}>Delete group</button></>:
 <>{involved(me)&&<p>Settle all your balances before leaving.</p>}
 <button className="delete-button wide" disabled={busy||involved(me)} onClick={()=>{
  if(confirm("Leave this group? Your entries will stay visible to members. You’ll need a new invitation to return."))void write("leave")
 }}>Leave group</button></>}
 </>}
 {tab==="Activity"&&<>
  {!g.entries.length&&<p>No shared expenses yet.</p>}
 {[...g.entries].reverse().map(e=><details key={e.id}><summary>{portrait(e.payer,26)}{e.to?"Repayment":e.title} · {money(e.amount)}<small>{e.date} · {label(e.payer)} paid {e.to?(e.to===me?"you":person(e.to)):""}</small></summary>{e.shares?.map(s=><div className="trip-row" key={s.name}><span className="profile-person">{portrait(s.name,26)}{label(s.name)}</span><span>{money(s.amount)}</span></div>)}<p>Added by {e.author===me?"you":person(e.author)}</p>{!g.archived&&e.author===me&&<button className="text-button red" disabled={busy} onClick={()=>{if(confirm("Remove this entry for everyone and recalculate balances?"))void write("delete",{id:e.id})}}>Remove entry</button>}</details>)}
 </>}
 </>}
 {mode==="deleteGroup"&&g&&organizer&&<form onSubmit={e=>{
  e.preventDefault();
  if(confirmation==="DELETE"&&(!report.debts.length||ack))void write("deleteGroup",{confirm:confirmation,acknowledge:ack})
 }}>
 <h2 style={{overflowWrap:"anywhere"}}>{g.title}</h2>
 <p>This permanently deletes all {g.entries.length} entries for everyone. Personal ledgers stay unchanged. This cannot be undone.</p>
 {report.debts.length>0&&<>
 <p className="red" role="alert">Unsettled balances · {money(report.debts.reduce((sum,d)=>sum+d.amount,0))}</p>
 {report.debts.map(d=><div className="trip-row" key={d.from+":"+d.to}><span>{label(d.from)} {d.from===me?"owe":"owes"} {d.to===me?"you":person(d.to)}</span>{money(d.amount)}</div>)}
 <div className="trip-row"><label><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>I understand that deleting these records won’t settle any payments.</label></div>
 </>}
 <label className="field-label">Type DELETE to confirm<input autoComplete="off" autoCorrect="off" autoCapitalize="characters" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>
 <button className="danger-button save-button" disabled={busy||confirmation!=="DELETE"||report.debts.length>0&&!ack}>Permanently delete group</button>
 <button className="secondary-button" type="button" disabled={busy} onClick={goBack}>Cancel</button>
 </form>}
  {mode==="expense"&&<form onSubmit={e=>{e.preventDefault();void write("expense",{title,id:crypto.randomUUID(),payer,amount,date,shares})}}>
 <label className="field-label">Expense name<input required maxLength={80} value={title} onChange={e=>T(e.target.value)} placeholder="Dinner, taxi, hotel…"/></label>{field}
 <label className="field-label">Paid by<select value={payer} onChange={e=>P(e.target.value)}>{g.members.map(n=><option key={n} value={n}>{label(n)}</option>)}</select></label>{when}
 <h2>Split between</h2><div className="type-selector">{["Equally","Exact amounts"].map((s,i)=><button key={s} type="button" className={custom===!!i?"picked":""} onClick={()=>C(!!i)}>{s}</button>)}</div>
 {g.members.map(n=><div className="trip-row" key={n}><label><input type="checkbox" checked={people.includes(n)} onChange={e=>S(e.target.checked?[...people,n]:people.filter(a=>a!==n))}/>{portrait(n,28)}<span>{n===me?"You":profile(n)?.name||n}{profile(n)?.name&&<small>@{n}</small>}</span></label>{people.includes(n)&&(custom?<input className="trip-value" aria-label={n+" share in rupees"} inputMode="decimal" placeholder="₹0" value={Object.hasOwn(values,n)?values[n]:""} onChange={e=>V({...values,[n]:e.target.value})}/>:money(shares.find(s=>s.name===n)?.amount||0))}</div>)}
 {custom&&<p>{left<0?"Over by ":"Left to split "}{money(Math.abs(left))}</p>}<button className="primary-button" disabled={busy||!people.length||!amount||!!left||!title.trim()||custom&&people.some(n=>!parse(Object.hasOwn(values,n)?values[n]:""))}>Save shared expense</button></form>}
 {mode==="settle"&&<form onSubmit={e=>{e.preventDefault();void write("settle",{id:crypto.randomUUID(),payer:pay.from,to:pay.to,date,amount})}}><p>{pay.from===me?"You owe "+person(pay.to):person(pay.from)+" owes you"} <strong>{money(pay.amount)}</strong></p>{field}{when}<p>{pay.from===me?"Enter what you already paid "+person(pay.to):"Enter what you received from "+person(pay.from)}. Ledger does not send money.</p><p role="status">{amount>pay.amount?"Amount exceeds the balance":amount===pay.amount?"This clears the balance.":"Remaining after payment · "+money(pay.amount-amount)}</p><button className="primary-button" disabled={busy||!amount||amount>pay.amount}>{pay.from===me?"Record payment":"Record money received"}</button></form>}
 </div>
}
