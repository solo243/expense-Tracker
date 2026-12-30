import sharp from "sharp";
import {z} from "zod";
import {authenticate,validMutation,json,body,owner as legacy} from "../server/auth.js";
import {collections} from "../server/store.js";

const save=z.object({
 action:z.literal("save"),
 name:z.string().trim().max(40).refine(n=>!/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(n)),
 photo:z.string().max(120000)
}).strict();
const jpeg="data:image/jpeg;base64,";
async function thumbnail(photo){
 if(!photo)return "";
 if(!photo.startsWith(jpeg+"/9j/"))throw Error();
 const bytes=Buffer.from(photo.slice(jpeg.length),"base64");
 const image=sharp(bytes,{limitInputPixels:512*512,failOn:"warning"});
 const meta=await image.metadata();
 if(meta.format!=="jpeg"||meta.width!==meta.height)throw Error();
 const out=await image.resize(160,160).jpeg({quality:82}).toBuffer();
 if(out.length>24000)throw Error();
 return jpeg+out.toString("base64");
}

export default async function handler(req,res){
 const send=(status,value)=>json(res,status,value);
 try{
  const account=await authenticate(req);
  if(!account)return send(401,{error:"Sign in again."});
  if(req.headers["x-ledger-user"]!==account.username)return send(409,{error:"Account changed. Reopen Ledger."});
  const c=await collections(),original=account.owner===legacy;
  const db=original?c.accounts:c.users;
  const key=original?{_id:"owner",username:account.username}:{_id:account.username,owner:account.owner};
  const row=await db.findOne(key,{projection:{profile:1}});
  if(!row)return send(401,{error:"Sign in again."});
  const empty={name:"",photo:""};
  if(req.method==="GET")return send(200,row.profile||empty);
  if(req.method!=="POST"||!validMutation(req))return send(403,{error:"Invalid request."});
  const data=body(req);
  if(data?.action==="delete"&&data.confirm==="DELETE"){
   await db.updateOne(key,{$unset:{profile:""}});
   return send(200,empty);
  }
  const parsed=save.safeParse(data);
  if(!parsed.success||(!parsed.data.name&&!parsed.data.photo))return send(400,{error:"Add a photo or a display name of up to 40 characters."});
  let photo=parsed.data.photo;
  if(photo!==row.profile?.photo){
   try{photo=await thumbnail(photo)}catch{return send(400,{error:"Choose a different photo."})}
  }
  const profile={name:parsed.data.name,photo};
  await db.updateOne(key,{$set:{profile}});
  return send(200,profile);
 }catch{return send(503,{error:"Could not access your profile. Try again."})}
}
