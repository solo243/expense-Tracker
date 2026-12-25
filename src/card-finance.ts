import type {CardStatement,CardEmi,Tx} from "./ledger-types";
export const isRepayment=(t:Tx)=>t.type==="transfer"&&t.balanceAccount==="bank"&&t.category==="Credit card repayment";
export function dayDelta(from:string,to:string){return Math.round((Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/86400000)}
export function statementStatus(s:CardStatement,rows:Tx[],today:string){
 const linked=rows.filter(t=>isRepayment(t)&&t.statementId===s.id&&t.date>=s.statementDate&&t.date<=today);
 const logged=linked.reduce((n,t)=>n+t.amount,0),paid=s.paidBefore+logged;
 const remaining=Math.max(0,s.amount-paid),minimumRemaining=Math.max(0,s.minimumDue-paid),days=dayDelta(today,s.dueDate);
 return {logged,paid,remaining,minimumRemaining,days,status:remaining===0?"paid":days<0?"overdue":days===0?"today":days<=7?"soon":"upcoming",linked};
}
export const utilization=(debt:number,limit:number)=>limit>0?Math.max(0,debt)/limit*100:null;
export function emiProgress(e:CardEmi){return {remaining:Math.max(0,e.total-e.completed),scheduled:Math.max(0,e.total-e.completed)*e.amount}}
export function nextMonth(date:string){const [year,month,day]=date.split("-").map(Number);const d=new Date(Date.UTC(year,month,1));const y=d.getUTCFullYear(),m=d.getUTCMonth();const last=new Date(Date.UTC(y,m+1,0)).getUTCDate();return [y,String(m+1).padStart(2,"0"),String(Math.min(day,last)).padStart(2,"0")].join("-")}
export function calendarEvent(id:string,due:string,now=new Date()){
 const date=due.replaceAll("-",""),stamp=now.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
 return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Ledger//Credit Card Reminder//EN","CALSCALE:GREGORIAN","BEGIN:VEVENT","UID:"+id+"@ledger-solo-finance.vercel.app","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+date,"SUMMARY:Ledger credit card payment due","DESCRIPTION:Review your card statement in Ledger and verify the issuer's amount.","BEGIN:VALARM","TRIGGER:-P2D","ACTION:DISPLAY","DESCRIPTION:Credit card payment due in 2 days","END:VALARM","END:VEVENT","END:VCALENDAR",""].join("\r\n");
}
