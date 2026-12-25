import type {Tx,BalanceSettings} from "./ledger-types";
export function accountBalances(settings:BalanceSettings,rows:Tx[]){
 let bank=settings.bankOpening,debt=settings.cardOpeningDebt;
 for(const t of rows){
  if(t.type==="transfer"&&t.balanceAccount==="bank"){bank-=t.amount;debt-=t.amount;continue}
  const delta=t.type==="income"?t.amount:t.type==="expense"?-t.amount:0;
  if(t.balanceAccount==="bank")bank+=delta;
  if(t.balanceAccount==="card")debt-=delta;
 }
 return {bank,debt,available:settings.cardLimit-debt,net:bank-debt};
}
export function paymentAccount(method:string):"bank"|"card"|"none"{
 return method==="UPI"||method==="Bank"?"bank":method==="Card"?"card":"none";
}
