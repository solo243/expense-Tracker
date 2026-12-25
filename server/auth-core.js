import {createHash,randomBytes,timingSafeEqual,scrypt as scryptCallback} from "node:crypto";
import {promisify} from "node:util";
const scrypt=promisify(scryptCallback);
const SCRYPT={N:32768,r:8,p:3,maxmem:64*1024*1024};
export const hash=x=>createHash("sha256").update(x).digest("hex");
export function equal(a,b){
 if(typeof a!=="string"||typeof b!=="string")return false;
 const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);
}
export function normalizeUsername(v){
 const s=typeof v==="string"?v.trim().toLowerCase():"";
 return /^[a-z0-9][a-z0-9._@+\-]{2,63}$/.test(s)?s:null;
}
export function validPassword(v){return typeof v==="string"&&v.length>=12&&v.length<=128&&Buffer.byteLength(v,"utf8")<=256}
export async function passwordHash(password){
 if(!validPassword(password))throw Error("Invalid password");
 const salt=randomBytes(32).toString("hex");
 const digest=(await scrypt(password,salt,32,SCRYPT)).toString("hex");
 return {salt,digest,algorithm:"scrypt-v1"};
}
export async function verifyPassword(password,record){
 // A synthetic salt and digest keep incorrect usernames from bypassing the expensive verification step.
 if(typeof password!=="string"||password.length>128||Buffer.byteLength(password,"utf8")>256)return false;
 const format=record?.algorithm==="scrypt-v1"&&/^[a-f0-9]{64}$/.test(record.salt)&&/^[a-f0-9]{64}$/.test(record.digest);
 const salt=format?record.salt:"0".repeat(64),expected=format?record.digest:"0".repeat(64);
 const actual=(await scrypt(password,salt,32,SCRYPT)).toString("hex");
 return Boolean(format&&equal(actual,expected));
}
export function keyMatches(key,expected=process.env.LEDGER_ACCESS_HASH){
 return Boolean(expected&&typeof key==="string"&&key.length<=160&&equal(hash(key),expected));
}
