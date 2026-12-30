export function equalShares(amount,names){
 if(!names.length)return [];
 return names.map((name,i)=>({name,amount:Math.floor(amount/names.length)+(i<amount%names.length?1:0)}));
}
export function validShares(amount,shares,members){
 return shares.length>0&&new Set(shares.map(s=>s.name)).size===shares.length&&shares.every(s=>members.includes(s.name)&&Number.isSafeInteger(s.amount)&&s.amount>=0)&&shares.reduce((n,s)=>n+s.amount,0)===amount;
}
export function breakdown(group){
 // Past participants remain in the calculations, never in the access list.
 const names=new Set(group.members);
 for(const e of group.entries){
  names.add(e.payer);
  if(e.to)names.add(e.to);
  else for(const share of e.shares)names.add(share.name);
 }
 const stats=[...names].map(name=>({name,paid:0,share:0,net:0}));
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

// Keep both directions visible even when the user's net is zero.
export function personalBalances(debts,me){
 const incoming=debts.filter(d=>d.to===me).sort((a,b)=>b.amount-a.amount);
 const outgoing=debts.filter(d=>d.from===me).sort((a,b)=>b.amount-a.amount);
 const sum=rows=>rows.reduce((n,d)=>n+d.amount,0);
 return {incoming,outgoing,receive:sum(incoming),pay:sum(outgoing)};
}

export function pairHistory(entries,me,friend){
 const rows=[];
 for(const e of entries){
  if(e.payer!==me&&e.payer!==friend)continue;
  const other=e.payer===me?friend:me;
  if(e.to&&e.to!==other)continue;
  const amount=e.to?e.amount:e.shares.find(s=>s.name===other)?.amount;
  if(amount)rows.push({entry:e,delta:e.payer===me?amount:-amount});
 }
 return rows.reverse();
}
