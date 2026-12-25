// Shortcut URLs use a fragment so prefilled values are not sent to the web server.
export const categories = {
 transfer:["Credit card repayment"],
 income:["Salary","Business","Freelance","Investment","Gift","Refund","Other income"],
 expense:["Food & drinks","Groceries","Transport","Shopping","Bills & utilities","Health","Rent","Entertainment","Education","Travel","Family","Other expense"]
};
export const paymentMethods=["UPI","Cash","Bank","Card","Other"];
export type QuickEntry={type:"expense"|"income",amount?:string,title?:string,category?:string,account?:string,note?:string};
export function parseQuickEntry(search:string,hash:string):QuickEntry|null{
 const fragment=new URLSearchParams(hash.replace(/^#/,"")),query=new URLSearchParams(search);
 const fromFragment=fragment.has("quick"),params=fromFragment?fragment:query,kind=params.get("quick");
 if(kind!=="expense"&&kind!=="income")return null;
 const result:QuickEntry={type:kind};
 // Legacy query links launch an empty form. Private transaction values belong only in #fragment.
 if(!fromFragment)return result;
 const amount=(params.get("amount")||"").trim();
 if(/^\d{1,9}(\.\d{1,2})?$/.test(amount)&&Number(amount)>0)result.amount=amount;
 const clean=(key:string,max:number)=>{const v=(params.get(key)||"").replace(/[\u0000-\u001f\u007f]/g," ").trim();return v.slice(0,max)};
 const title=clean("title",80),note=clean("note",400),category=clean("category",40),account=clean("account",20);
 if(title)result.title=title;
 if(note)result.note=note;
 if(categories[kind].includes(category))result.category=category;
 if(paymentMethods.includes(account))result.account=account;
 return result;
}
export const quickURL=(origin:string,type:"expense"|"income")=>origin+"/#quick="+type;
