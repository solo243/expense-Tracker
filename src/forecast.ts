import type {BalanceSettings,CardStatement,ForecastItem,ForecastSettings,Tx} from "./ledger-types";
import {accountBalances} from "./balances.ts";
import {statementStatus,dayDelta} from "./card-finance.ts";
export function monthEnd(today:string){
 const [y,m]=today.split("-").map(Number);
 return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
}
/** Only bank and card entries affect tracked cash. Planned items are unrecorded bank movements. */
export function forecast(balances:BalanceSettings,rows:Tx[],statement:CardStatement|null|undefined,items:ForecastItem[],settings:ForecastSettings,today:string){
 const end=monthEnd(today),days=dayDelta(today,end)+1;
 const actual=rows.filter(t=>t.date<=today),future=rows.filter(t=>t.date>today&&t.date<=end);
 const current=accountBalances(balances,actual);
 const projected=accountBalances(balances,[...actual,...future]);
 const conservativeRows=[...actual,...future.filter(t=>t.type!=="income")];
 const conservative=accountBalances(balances,conservativeRows);
 const planned=items.filter(i=>i.date<=end);
 const upcomingExpenses=planned.filter(i=>i.direction==="expense").reduce((n,i)=>n+i.amount,0);
 const expectedIncome=planned.filter(i=>i.direction==="income").reduce((n,i)=>n+i.amount,0);
 const bookedBankIncome=future.filter(t=>t.type==="income"&&t.balanceAccount==="bank").reduce((n,t)=>n+t.amount,0);
 const bookBankExpenses=future.filter(t=>t.type==="expense"&&t.balanceAccount==="bank").reduce((n,t)=>n+t.amount,0);
 const bookRepayments=future.filter(t=>t.type==="transfer"&&t.balanceAccount==="bank").reduce((n,t)=>n+t.amount,0);
 const billNow=statement?statementStatus(statement,actual,today).remaining:0;
 const billEnd=statement?statementStatus(statement,[...actual,...future],end).remaining:0;
 const cardReserve=Math.max(0,conservative.debt,billEnd);
 // A future repayment already reduces bank cash and card debt: reserve only remaining debt.
 const available=conservative.bank-upcomingExpenses-cardReserve-settings.reserve;
 const billPayment=statement&&statement.dueDate<=end?billEnd:0;
 const monthEndBank=projected.bank+expectedIncome-upcomingExpenses-billPayment;
 const monthEndCardReserve=Math.max(0,projected.debt-billPayment,billEnd-billPayment);
 return {end,days,bank:current.bank,debt:current.debt,billNow,billPayment,cardReserve,expectedIncome,upcomingExpenses,bookedBankIncome,bookBankExpenses,bookRepayments,reserve:settings.reserve,available,safe:Math.max(0,available),daily:Math.floor(Math.max(0,available)/days),shortfall:Math.max(0,-available),monthEndBank,monthEndFree:monthEndBank-monthEndCardReserve-settings.reserve,unpaid:planned.filter(i=>i.date<today).length};
}
