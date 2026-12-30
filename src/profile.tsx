import React,{useEffect,useRef,useState} from "react";
import {Camera,ChevronRight,X} from "lucide-react";

type Profile={name:string,photo:string};
export function Avatar({name,photo,size=36}:{name:string,photo?:string,size?:number}){
 const initials=name.trim().split(/\s+/).slice(0,2).map(n=>Array.from(n)[0]).join("").toUpperCase();
 const style={width:size,height:size,fontSize:size*.37};
 return photo?<img className="portrait" alt="" src={photo} style={style}/>:<span aria-hidden="true" className="portrait" style={style}>{initials}</span>
}
async function square(file:File){
 if(file.size>20*1024*1024)throw Error("Choose a photo smaller than 20 MB.");
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  const canvas=document.createElement("canvas");canvas.width=canvas.height=200;
  const side=Math.min(image.naturalWidth,image.naturalHeight);
  const ctx=canvas.getContext("2d");if(!ctx||!side)throw Error();
  ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,200,200);
  return canvas.toDataURL("image/jpeg",.88);
 }catch{throw Error("Try another photo, such as a JPEG or PNG.")}
 finally{URL.revokeObjectURL(url)}
}
export default function WalletProfile({username,notify}:{username:string,notify:(message:string)=>void}){
 const dialog=useRef<HTMLDialogElement>(null),file=useRef<HTMLInputElement>(null);
 const [saved,setSaved]=useState<Profile|null>(null),[draft,setDraft]=useState<Profile>({name:"",photo:""});
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[deleting,setDeleting]=useState(false);
 async function request(data?:object):Promise<Profile>{
  const r=await fetch("/api/profile",{method:data?"POST":"GET",cache:"no-store",headers:{"X-Ledger-User":username,"Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});
  const result=await r.json();
  if(!r.ok)throw Error(result.error);
  return result;
 }
 useEffect(()=>{
  let active=true;
  const read=()=>{if(!dialog.current?.open)request().then(p=>{if(active&&!dialog.current?.open)setSaved(p)}).catch(()=>{})};
  read();window.addEventListener("online",read);
  return ()=>{active=false;window.removeEventListener("online",read)};
 },[username]);
 async function open(){
  setDeleting(false);setError("");setBusy(true);dialog.current?.showModal();
  try{const profile=await request();setSaved(profile);setDraft(profile)}
  catch{setSaved(null);setError("Connect to the internet to edit your profile.")}
  finally{setBusy(false)}
 }
 async function save(){
  setBusy(true);setError("");
  try{
   const profile=await request(deleting?{action:"delete",confirm:"DELETE"}:{action:"save",...draft});
   setSaved(profile);setDraft(profile);dialog.current?.close();notify(deleting?"Profile deleted":"Profile saved");
  }catch(e){setError(e instanceof TypeError?"Connect to the internet and try again.":e.message)}
  finally{setBusy(false)}
 }
 async function choose(image?:File){
  if(!image)return;
  setBusy(true);setError("");
  try{const photo=await square(image);setDraft(d=>({...d,photo}))}
  catch(e){setError(e.message)}
  finally{setBusy(false)}
 }
 return <>
 <button className="wallet-profile" onClick={open} aria-label="Edit your wallet profile">
  <Avatar name={saved?.name||username} photo={saved?.photo} size={42}/>
  <span><strong>{saved?.name||username}</strong><small>{saved?.name||saved?.photo?"View profile":"Set up profile"}</small></span><ChevronRight size={17}/>
 </button>
 <dialog ref={dialog} className="sheet profile-sheet" aria-labelledby="profile-title" onCancel={e=>{if(busy)e.preventDefault()}}>
  <div className="sheet-header"><h2 id="profile-title">{deleting?"Delete profile?":"Your profile"}</h2>
  <button className="icon-button sheet-close" aria-label="Close profile" disabled={busy} onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
  {error&&<p className="form-error" role="alert">{error}</p>}
  {busy&&<p className="muted" role="status">Please wait…</p>}
  {!saved&&!busy&&<button className="secondary-button save-button" onClick={open}>Retry</button>}
  {saved&&(deleting?<>
   <p className="sheet-description">Remove your display name and photo from your wallet and groups? Members will see @{username} again. Your account, transactions and shared balances will stay.</p>
   <button className="danger-button save-button" disabled={busy} onClick={save}>Delete profile</button>
   <button className="secondary-button save-button" disabled={busy} onClick={()=>setDeleting(false)}>Cancel</button>
  </>:<form onSubmit={e=>{e.preventDefault();void save()}}>
   <div className="portrait-editor">
    <Avatar name={draft.name.trim()||username} photo={draft.photo} size={86}/>
    <div><button type="button" className="secondary-button" disabled={busy} onClick={()=>file.current?.click()}><Camera size={17}/>{draft.photo?"Change photo":"Add photo"}</button>
    {draft.photo&&<button type="button" className="text-button" disabled={busy} onClick={()=>{if(!draft.name.trim()&&saved.photo&&!saved.name)setDeleting(true);else setDraft({...draft,photo:""})}}>Remove photo</button>}</div>
   </div>
   <input hidden ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={e=>{void choose(e.target.files?.[0]);e.target.value=""}}/>
   <label className="field-label">Display name<input maxLength={40} placeholder={username} value={draft.name} disabled={busy} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
   <p className="sheet-description">Your group members can see this name, photo and your sign-in ID <bdi>@{username}</bdi>.</p>
   <button className="primary-button save-button" disabled={busy||(!draft.name.trim()&&!draft.photo)}>Save profile</button>
   {(saved.name||saved.photo)&&<button type="button" className="delete-button wide" disabled={busy} onClick={()=>{setError("");setDeleting(true)}}>Delete profile</button>}
  </form>)}
 </dialog>
 </>
}
