export function equalShares(amount,names){
 if(!names.length)return [];
 return names.map((name,i)=>({name,amount:Math.floor(amount/names.length)+(i<amount%names.length?1:0)}));
}
export function validShares(amount,shares,members){
 return shares.length>0&&new Set(shares.map(s=>s.name)).size===shares.length&&shares.every(s=>members.includes(s.name)&&Number.isSafeInteger(s.amount)&&s.amount>=0)&&shares.reduce((n,s)=>n+s.amount,0)===amount;
}
export function breakdown(group){
 const stats=group.members.map(name=>({name,paid:0,share:0,net:0}));
 const find=name=>stats.find(s=>s.name===name);
 const pairs=new Map();
 function owe(from,to,amount){
  if(from===to||!amount)return;
  const [a,b]=[from,to].sort(),key=JSON.stringify([a,b]);
  const p=pairs.get(key)||{a,b,value:0};
  p.value+=from===a?amount:-amount;pairs.set(key,p);
 }
 let total=0;
 for(const e of group.entries){
  if(e.to){owe(e.to,e.payer,e.amount);continue}
  total+=e.amount;find(e.payer).paid+=e.amount;
  for(const s of e.shares){find(s.name).share+=s.amount;owe(s.name,e.payer,s.amount)}
 }
 const debts=[];
 for(const {a,b,value} of pairs.values()){
  if(!value)continue;
  const from=value>0?a:b,to=value>0?b:a,amount=Math.abs(value);
  find(from).net-=amount;find(to).net+=amount;debts.push({from,to,amount});
 }
 return {total,stats,debts};
}
