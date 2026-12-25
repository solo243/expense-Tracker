import {randomBytes} from "node:crypto";
import {collections} from "./store.js";
import {equal,hash,keyMatches,normalizeUsername,passwordHash,validPassword,verifyPassword} from "./auth-core.js";
const COOKIE="ledger_session",MAX_AGE=60*60*24*365;
export const owner=hash("ledger-owner-v1:ledger-solo-finance-vercel");
export const json=(res,status,value)=>{res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");return res.status(status).json(value)};
function token(req){
 const raw=String(req.headers.cookie||"").split(/;\s*/).find(x=>x.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
 return typeof raw==="string"&&/^v2\.[A-Za-z0-9_-]{43}$/.test(raw)?raw:null;
}
export async function hasAccess(req){
 const raw=token(req);if(!raw)return false;
 const {sessions}=await collections();
 return Boolean(await sessions.findOne({_id:hash(raw),expiresAt:{$gt:new Date()}},{projection:{_id:1}}));
}
async function createSession(){
 const raw="v2."+randomBytes(32).toString("base64url");
 const {sessions}=await collections(),now=new Date(),expiry=new Date(now.getTime()+MAX_AGE*1000);
 await sessions.insertOne({_id:hash(raw),createdAt:now,expiresAt:expiry});
 return COOKIE+"="+raw+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+MAX_AGE;
}
export async function revokeSession(req){
 const raw=token(req);
 if(raw){const {sessions}=await collections();await sessions.deleteOne({_id:hash(raw)})}
 return COOKIE+"=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0";
}
export async function setupRequired(){
 const {accounts}=await collections();return !(await accounts.findOne({_id:"owner"},{projection:{_id:1}}));
}
export async function rateLimit(req){
 const {attempts}=await collections();
 // Vercel supplies the connecting client's IP. A hashed IP is sufficient for the short-lived throttle.
 const ip=String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||req.socket?.remoteAddress||"unknown").split(",")[0].trim().slice(0,100);
 const bucket=Math.floor(Date.now()/300000),key=hash("ledger-auth-v2:"+ip+":"+bucket),expiry=new Date((bucket+2)*300000);
 const filter={_id:key},update={$inc:{count:1},$setOnInsert:{expiresAt:expiry}};
 let result;try{result=await attempts.findOneAndUpdate(filter,update,{upsert:true,returnDocument:"after",includeResultMetadata:false})}
 catch(e){if(e?.code!==11000)throw e;result=await attempts.findOneAndUpdate(filter,update,{returnDocument:"after",includeResultMetadata:false})}
 return result&&result.count<=8;
}
export async function enroll({username,password,key}){
 const name=normalizeUsername(username);
 if(!name||!validPassword(password))return {status:400,error:"Choose a 3–64 character username and a password of at least 12 characters."};
 const {accounts}=await collections();
 if(await accounts.findOne({_id:"owner"},{projection:{_id:1}}))return {status:409,error:"Account setup is already complete. Sign in instead."};
 if(!keyMatches(typeof key==="string"?key.trim():key))return {status:401,error:"The existing access key is incorrect."};
 if(key?.trim()===password)return {status:400,error:"Choose a password different from the old access key."};
 const verifier=await passwordHash(password);
 try{await accounts.insertOne({_id:"owner",username:name,...verifier,createdAt:new Date()})}
 catch(e){if(e?.code===11000)return {status:409,error:"Account setup is already complete. Sign in instead."};throw e}
 return {status:200,cookie:await createSession()};
}
export async function login({username,password}){
 const name=normalizeUsername(username);
 const {accounts}=await collections();
 const record=await accounts.findOne({_id:"owner"});
 const valid=await verifyPassword(password,record);
 if(!name||!record||!equal(name,record.username)||!valid)return {status:401,error:"Username or password is incorrect."};
 return {status:200,cookie:await createSession()};
}
export function validMutation(req){
 if(!String(req.headers["content-type"]||"").toLowerCase().startsWith("application/json"))return false;
 const origin=req.headers.origin,host=req.headers.host;
 if(origin&&origin!=="https://"+host&&origin!=="http://"+host)return false;
 return req.headers["sec-fetch-site"]!=="cross-site";
}
export function body(req){if(typeof req.body==="string"){try{return JSON.parse(req.body)}catch{return null}}return req.body||null}
export function ownerMatches(req){return !req.headers["x-ledger-owner"]||req.headers["x-ledger-owner"]===owner}
