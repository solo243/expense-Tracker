export type Kind="income"|"expense"|"transfer";
export type Tx={id:string,type:Kind,amount:number,category:string,title:string,account:string,date:string,note:string,balanceAccount?:"bank"|"card"|"none"|"untracked",createdAt?:number,updatedAt?:number};
export type Budget={month:string,category:string,amount:number};
export type Goal={id:string,name:string,target:number,saved:number,deadline:string,createdAt?:number};
export type BalanceSettings={bankOpening:number,cardLimit:number,cardOpeningDebt:number};
export type PlanPayload={budgets:Budget[],goals:Goal[],balances?:BalanceSettings|null};
export type Change={opId:string,method:"POST"|"PATCH",transaction:Tx}|{opId:string,method:"DELETE",id:string};
export type Snapshot={owner:string,server:Tx[],queue:Change[],plan:PlanPayload,updatedAt:number};
