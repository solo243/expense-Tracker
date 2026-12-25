import React,{useEffect,useRef} from "react";
import {Check,X} from "lucide-react";
import {themes,type ThemeId} from "./themes";
export default function Appearance({selected,choose,close}:{selected:ThemeId,choose:(id:ThemeId)=>void,close:()=>void}){
 const dialog=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const focused=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
  document.body.style.overflow="hidden";dialog.current?.focus();
  const handle=(e:KeyboardEvent)=>{
   if(e.key==="Escape"){e.preventDefault();close()}
   if(e.key==="Tab"){
    const elements=Array.from(dialog.current?.querySelectorAll<HTMLElement>("button:not([disabled])")??[]);
    if(!elements.length)return;
    const index=elements.indexOf(document.activeElement as HTMLElement);
    if(e.shiftKey&&(index<=0)){e.preventDefault();elements.at(-1)?.focus()}
    else if(!e.shiftKey&&(index===-1||index===elements.length-1)){e.preventDefault();elements[0].focus()}
   }
  };
  document.addEventListener("keydown",handle);
  return()=>{document.removeEventListener("keydown",handle);document.body.style.overflow=overflow;focused?.focus()};
 },[close]);
 return <div className="modal-backdrop appearance-backdrop" onClick={close}><div ref={dialog} tabIndex={-1} className="sheet appearance-sheet" role="dialog" aria-modal="true" aria-labelledby="appearance-title" onClick={e=>e.stopPropagation()}>
 <div className="sheet-handle"/><div className="sheet-header"><h2 id="appearance-title">Appearance</h2><button className="icon-button sheet-close" type="button" aria-label="Close appearance" onClick={close}><X size={22}/></button></div>
 <p className="sheet-description">Choose a palette that feels comfortable. All themes keep Ledger dark and easy to read.</p>
 <div className="appearance-options">{themes.map(t=><button type="button" key={t.id} className={"appearance-option "+(selected===t.id?"appearance-selected":"")} aria-pressed={selected===t.id} onClick={()=>choose(t.id)}>
 <span className="appearance-preview" aria-hidden="true" style={{background:t.bg,borderColor:t.line}}><span className="appearance-preview-bar" style={{background:t.accent}}/><span className="appearance-preview-card" style={{background:t.card,borderColor:t.line}}><i style={{background:t.muted}}/><b style={{background:t.ink}}/><span style={{background:t.accent}}/></span><span className="appearance-preview-dots"><i style={{background:t.raised}}/><i style={{background:t.accent}}/><i style={{background:t.expense}}/></span></span>
 <span className="appearance-name"><strong>{t.name}</strong><small>{t.description}</small></span><span className="appearance-radio">{selected===t.id&&<Check size={15} strokeWidth={2.5}/>}</span>
 </button>)}</div>
 <button type="button" className="primary-button appearance-done" onClick={close}>Done</button>
 </div></div>
}
