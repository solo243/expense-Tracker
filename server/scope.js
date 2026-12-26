// Legacy storage is reserved for the authenticated V1 owner. New accounts share
// separate collections, but every operation is scoped to a server-derived account ID.
import {hash} from "./auth-core.js";
export const LEGACY_OWNER=hash("ledger-owner-v1:ledger-solo-finance-vercel");
export function identity(id){
 if(typeof id!=="string"||!/^[a-f0-9]{64}$/.test(id))throw Error("Invalid authenticated owner");
 return id;
}
export function scopeFilter(owner,filter={}){
 identity(owner);
 if(owner===LEGACY_OWNER)return filter;
 const result={"_id.owner":owner};
 for(const [key,value] of Object.entries(filter)){
  if(key==="_id"){
   if(typeof value==="string")return {_id:{owner,key:value}};
   else if(value&&typeof value.$regex==="string")result["_id.key"]={$regex:value.$regex};
   else throw Error("Unsupported scoped key");
  }else throw Error("Unsupported scoped filter");
 }
 return result;
}
export function scopeUpdate(owner,filter,update,options={}){
 if(owner===LEGACY_OWNER||!options.upsert)return update;
 identity(owner);
 if(typeof filter._id!=="string")throw Error("Scoped upsert requires a record key");
 // Full composite _id equality creates the correct scoped record on upsert.
 return update;
}
export function scopeCollection(collection,owner){
 const f=filter=>scopeFilter(owner,filter);
 return {
  find:(filter={})=>collection.find(f(filter)),
  findOne:(filter,opts)=>collection.findOne(f(filter),opts),
  deleteOne:filter=>collection.deleteOne(f(filter)),
  updateOne:(filter,update,opts)=>collection.updateOne(f(filter),scopeUpdate(owner,filter,update,opts),opts),
  findOneAndUpdate:(filter,update,opts)=>collection.findOneAndUpdate(f(filter),scopeUpdate(owner,filter,update,opts),opts)
 };
}
