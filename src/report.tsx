import React,{useState} from "react";
import {Calculator,ChevronDown,ChevronRight,TrendingUp} from "lucide-react";
import {purchasePreview,type monthlyReport} from "./insights";

type Props={report:ReturnType<typeof monthlyReport>,month:string,hidden:boolean,display:(v:number)=>string,budget?:number,review:(category:string)=>void};
export default function Report({report:r,month,hidden,display,budget,review}:Props){
 const [day,select]=useState<number|null>(null),[raw,setRaw]=useState("");
 const peak=Math.max(...r.daily),offset=(new Date(month+"-01T12:00:00").getDay()+6)%7;
 const chosen=day??(peak?r.daily.indexOf(peak)+1:null);
 const preview=purchasePreview(r.net,r.expense,budget,raw);
 const fmt=(m:string)=>new Date(m+"-01T12:00:00").toLocaleDateString("en-IN",{month:"short"});
 const period=r.elapsed===r.days&&r.compareDays===r.days?"vs "+fmt(r.previous):"vs "+fmt(r.previous)+" · days 1–"+r.compareDays;
 const delta=r.comparable-r.before;
 const tone=(n:number)=>n>0?"green":n<0?"red":"";
 if(hidden)return <div className="empty"><strong>Monthly report hidden</strong><p>Tap the eye in the header to reveal spending patterns and estimates.</p></div>;
 if(!r.elapsed)return <div className="empty"><strong>Upcoming month</strong><p>Your report starts when this month begins.</p></div>;
 return <section className="report" aria-label="Monthly financial report">
  <div className="report-calendar">
   <div className="report-summary">
    <div><span>Monthly spending</span><strong>{display(r.expense)}</strong>
    <small>{r.before?(delta===0?"Unchanged":Math.abs(delta/r.before*100)<1?"<1% "+(delta>0?"higher":"lower"):Math.abs(Math.round(delta/r.before*100))+"% "+(delta>0?"higher":"lower"))+" "+period:"No prior spending to compare"}</small></div>
    <details className="score">
     <summary aria-label="Financial health score and calculation">
      <svg width="74" height="74" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34"/><circle key={r.score} cx="40" cy="40" r="34" pathLength="100" strokeDasharray={(r.score??0)+" 100"}/></svg>
      <b>{r.score??"—"}</b><span>Health <ChevronDown size={13}/></span>
     </summary>
     <div className="score-help"><strong>Financial health · out of 100</strong>
     {r.score===null?<p>Record income to calculate your score.</p>:<>
      <p>{r.coverage}/50 for the share of expenses covered by income.</p>
      <p>{r.savings}/{r.credit===null?50:30} for savings. Keeping 20% of income earns full points.</p>
      {r.credit!==null&&<p>{r.credit}/20 for the unused portion of your current credit limit.</p>}
     </>}
     <small>Ledger’s estimate uses recorded figures. It is separate from your credit score.</small></div>
    </details>
   </div>
   <div className="day-grid" aria-label="Daily expense heatmap">
    {["M","T","W","T","F","S","S"].map((s,i)=><span key={i}>{s}</span>)}
    {r.daily.map((v,i)=><button key={i} disabled={i>=r.elapsed} aria-label={fmt(month)+" "+(i+1)+", "+display(v)} aria-pressed={chosen===i+1}
     style={{gridColumnStart:i===0?offset+1:undefined,"--heat":v?Math.ceil(8+Math.sqrt(v/peak)*30)+"%":"0%"} as React.CSSProperties}
     onClick={()=>select(day===i+1?null:i+1)}>{i+1}</button>)}
   </div>
   <div className="day-description" aria-live="polite"><span>{chosen?(day?"Selected":"Highest spend")+" · "+chosen+" "+fmt(month):"No spending recorded"}</span><strong>{chosen?display(r.daily[chosen-1]):""}</strong></div>
   <small>Deeper red means higher spending. Tap a date for its total.</small>
  </div>
  <div className="report-tools">
   <details open={r.spikes.length>0}>
    <summary><TrendingUp size={19}/><span>Spending alerts<small>{r.spikes.length?r.spikes.length+" category increase"+(r.spikes.length>1?"s":"")+" "+period:r.before?"No unusual increases":"Waiting for comparison data"}</small></span><ChevronDown size={17}/></summary>
    {r.spikes.map(c=><button key={c.category} onClick={()=>review(c.category)}><span>{c.category}<small>{display(c.before)} → {display(c.now)}</small></span><b className="red">+{display(c.difference)}</b><ChevronRight size={16}/></button>)}
    <p>Alerts flag categories up at least 25% and ₹100 over the previous period. New categories are excluded.</p>
   </details>
   <details><summary><Calculator size={19}/><span>What if I spend…<small>Preview a purchase without saving it</small></span><ChevronDown size={17}/></summary>
    <label className="field-label">Purchase amount (₹)<input type="text" inputMode="decimal" maxLength={12} placeholder="0.00" value={raw} onChange={e=>setRaw(e.target.value)}/></label>
    <div aria-live="polite">{preview?<><div className="day-description">Monthly net after purchase<strong className={tone(preview.net)}>{display(preview.net)}</strong></div>
     {preview.remaining!==null&&<div className="day-description">Budget left<strong className={tone(preview.remaining)}>{display(preview.remaining)}</strong></div>}
     <p>Recorded income minus expenses and this purchase. Your bank balance stays unchanged.</p></>:raw&&<p>Enter a positive amount with up to two decimal places.</p>}</div>
   </details>
  </div>
 </section>
}
