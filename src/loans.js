export function remaining(row){
 return row.amount-row.payments.reduce((sum,p)=>sum+p.amount,0);
}
export function loanSummary(rows,today){
 const active=[],closed=[];
 let collect=0,repay=0,overdue=0,due=0;
 for(const row of rows){
  const left=remaining(row);
  if(!left){closed.push(row);continue}
  active.push(row);
  if(row.kind==="lent")collect+=left;else repay+=left;
  if(row.due&&row.due<today)overdue++;
  if(row.due===today)due++;
 }
 active.sort((a,b)=>(a.due||"z").localeCompare(b.due||"z")||b.date.localeCompare(a.date));
 return {active,closed,collect,repay,overdue,due};
}
export function paise(raw){
 return /^\d{1,9}(\.\d{1,2})?$/.test(raw.trim())?Math.round(Number(raw)*100):0;
}
