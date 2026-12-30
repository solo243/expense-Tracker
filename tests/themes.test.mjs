import test from "node:test";
import assert from "node:assert/strict";
import {themes,getTheme,readTheme,applyTheme,contrast,THEME_KEY} from "../src/themes.ts";
test("all five palettes have distinct IDs, readable text, and legible primary action colors",()=>{
 assert.equal(themes.length,5);assert.equal(new Set(themes.map(t=>t.id)).size,5);
 for(const t of themes){
  for(const surface of [t.bg,t.card,t.raised,t.tint]){
   for(const color of [t.ink,t.sub,t.muted,t.accent,t.income,t.expense]){
    assert.ok(contrast(surface,color)>=4.5,t.name+" "+surface+" and "+color+" contrast "+contrast(surface,color));
   }
  }
  assert.ok(contrast(t.accent,t.accentDark)>=4.5,t.name+" primary button");
 }
});
test("appearance persists locally, updates meta color and restores original OLED styles",()=>{
 const values=new Map(),css=new Map(),root={dataset:{},style:{setProperty:(k,v)=>css.set(k,v),removeProperty:k=>css.delete(k)}};let meta="";
 globalThis.localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 globalThis.document={documentElement:root,querySelector:()=>({setAttribute:(k,v)=>meta=v})};
 try{
  assert.equal(readTheme(),"oled");assert.equal(getTheme("unknown").id,"oled");
  applyTheme("mocha",true);assert.equal(root.dataset.theme,"mocha");assert.equal(css.get("--bg"),getTheme("mocha").bg);assert.equal(meta,getTheme("mocha").bg);assert.equal(readTheme(),"mocha");
  applyTheme("oled",true);assert.equal(css.size,0);assert.equal(values.get(THEME_KEY),"oled");assert.equal(meta,"#000000");
  values.set(THEME_KEY,"invalid");assert.equal(readTheme(),"oled");
 }finally{delete globalThis.localStorage;delete globalThis.document}
});
import {readFileSync} from "node:fs";
test("income stays green and expenses red across all themes and OLED fallback",()=>{
 const css=readFileSync(new URL("../src/globals.css",import.meta.url),"utf8");
 for(const t of themes){
  for(const [color,key,channel] of [[t.income,"--green",1],[t.expense,"--red",0]]){
   const rgb=color.slice(1).match(/../g).map(c=>parseInt(c,16));
   assert.ok(rgb.every((v,i)=>i===channel||v+30<=rgb[channel]),t.name+" "+key);
   if(t.id==="oled")assert.ok(css.includes(key+":"+color));
  }
 }
});
