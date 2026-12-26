import {json,body,validMutation,login,enroll,register,setupRequired,hasAccess,authenticate,ownerMatches,rateLimit,revokeSession} from "../server/auth.js";
export default async function handler(req,res){
 try{
  if(req.method==="GET"){
   const setup=await setupRequired(),authenticated=await hasAccess(req);
   return json(res,200,{authenticated,setupRequired:setup});
  }
  if(req.method!=="POST")return json(res,405,{error:"Method not allowed"});
  if(!validMutation(req))return json(res,403,{error:"Invalid request"});
  const p=body(req);
  if(!p||typeof p!=="object")return json(res,400,{error:"Invalid request"});
  if(p.action==="logout"){const current=await authenticate(req);if(current&&!ownerMatches(req,current.owner))return json(res,409,{error:"This session belongs to another ledger."});res.setHeader("Set-Cookie",await revokeSession(req));return json(res,200,{ok:true})}
  if(!["enroll","login","register"].includes(p.action))return json(res,400,{error:"Update Ledger and use your username and password."});
  if(!await rateLimit(req,p.action,p.username)){res.setHeader("Retry-After","300");return json(res,429,{error:"Too many sign-in attempts. Please wait a few minutes and try again."})}
  const result=p.action==="enroll"?await enroll(p):p.action==="register"?await register(p):await login(p);
  if(result.cookie)res.setHeader("Set-Cookie",result.cookie);
  return json(res,result.status,result.status===200?{ok:true}:{error:result.error});
 }catch(e){console.error("Ledger authentication operation failed",e?.name);return json(res,503,{error:"Could not connect to your account. Try again shortly."})}
}
