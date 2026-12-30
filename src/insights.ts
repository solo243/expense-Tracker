import type {Tx} from "./ledger-types";
type Row=Pick<Tx,"date"|"amount"|"type"|"category">;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
export function monthlyReport(rows:Row[],month:string,today:string,card?:{debt:number,limit:number}){
 const [year,m]=month.split("-").map(Number);
 const days=new Date(year,m,0).getDate(),previousDays=new Date(year,m-1,0).getDate();
 const previous=(m===1?year-1:year)+"-"+String(m===1?12:m-1).padStart(2,"0");
 const current=today.slice(0,7),elapsed=month>current?0:month===current?+today.slice(-2):days;
 const compareDays=month<current?days:Math.min(elapsed,previousDays);
 const daily=Array(days).fill(0) as number[];
 const categories=new Map<string,{now:number,before:number}>();
 let income=0,expense=0,before=0,comparable=0;
 for(const t of rows){
  const period=t.date.slice(0,7),day=+t.date.slice(-2);
  if(t.date>today||t.type==="transfer"||(period!==month&&period!==previous)||!elapsed)continue;
  if(t.type==="income"){if(period===month)income+=t.amount;continue}
  if(period===month){daily[day-1]+=t.amount;expense+=t.amount}
  if(month===current&&day>compareDays)continue;
  const c=categories.get(t.category)??{now:0,before:0};
  if(period===month){c.now+=t.amount;comparable+=t.amount}
  else{c.before+=t.amount;before+=t.amount}
  categories.set(t.category,c);
 }
 const spikes=Array.from(categories,([category,c])=>({category,...c,difference:c.now-c.before}))
  .filter(c=>c.before>0&&c.difference>=10000&&c.now>=c.before*1.25)
  .sort((a,b)=>b.difference-a.difference);
 const net=income-expense;
 const withCard=month===current&&card&&card.limit>0;
 const coverage=income?Math.round(50*clamp(income/Math.max(expense,1))):0;
 const savings=income?Math.round((withCard?30:50)*clamp(net/(income*.2))):0;
 const credit=withCard?Math.round(20*clamp(1-card.debt/card.limit)):null;
 const score=income?coverage+savings+(credit??0):null;
 return {days,elapsed,previous,compareDays,daily,expense,income,net,comparable,before,spikes,score,coverage,savings,credit};
}
export function purchasePreview(net:number,expense:number,budget:number|undefined,raw:string){
 if(!/^\d{1,9}(\.\d{1,2})?$/.test(raw))return null;
 const amount=Math.round(Number(raw)*100);
 if(!amount)return null;
 return {net:net-amount,remaining:budget===undefined?null:budget-expense-amount};
}
