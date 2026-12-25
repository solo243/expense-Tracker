export const themes=[
 {id:"oled",name:"Original OLED",description:"Pure black · Ice blue",bg:"#000000",card:"#101010",raised:"#1a1a1a",line:"#252525",ink:"#f5f6f8",sub:"#bec2cb",muted:"#969ca8",accent:"#a9c7ff",accentDark:"#081321",income:"#a9c7ff",expense:"#f0a398",tint:"#19243a",edge:"#405b8a"},
 {id:"slate",name:"Soft Slate",description:"Muted blue-grey · Soft sky",bg:"#111721",card:"#1a2431",raised:"#243140",line:"#374759",ink:"#e6edf5",sub:"#c5d0dd",muted:"#a7b4c5",accent:"#a4c7ed",accentDark:"#102235",income:"#a5d7c2",expense:"#f0b0a7",tint:"#28394c",edge:"#48617c"},
 {id:"mocha",name:"Warm Mocha",description:"Warm charcoal · Champagne",bg:"#191714",card:"#24211e",raised:"#302a24",line:"#493f35",ink:"#f1e7da",sub:"#d7c8b5",muted:"#bdad99",accent:"#e1c5a3",accentDark:"#292014",income:"#b6d4b2",expense:"#efb1a1",tint:"#3c3025",edge:"#7a6047"},
 {id:"plum",name:"Midnight Plum",description:"Deep violet · Dusty lavender",bg:"#17131f",card:"#211b2b",raised:"#2d2539",line:"#443751",ink:"#eee8f5",sub:"#d0c7df",muted:"#b7aac7",accent:"#cfb9ed",accentDark:"#241632",income:"#aed9bd",expense:"#efb0c0",tint:"#372944",edge:"#6a5386"},
 {id:"ocean",name:"Quiet Ocean",description:"Deep petrol · Muted aqua",bg:"#0e1c20",card:"#17282e",raised:"#23363b",line:"#385057",ink:"#e2eeef",sub:"#c2d5d7",muted:"#a0bcc0",accent:"#9dd9dc",accentDark:"#102a2d",income:"#b0d9bb",expense:"#f0b0a2",tint:"#254044",edge:"#477178"},
] as const;
export type ThemeId=typeof themes[number]["id"];
export const THEME_KEY="ledger-appearance-v1";
export function getTheme(id:unknown){return themes.find(t=>t.id===id)??themes[0]}
export function readTheme(){try{return getTheme(localStorage.getItem(THEME_KEY)).id}catch{return "oled" as ThemeId}}
export function applyTheme(id:unknown,persist=false){
 const t=getTheme(id),root=document.documentElement;
 root.dataset.theme=t.id;
 // Default theme uses the original stylesheet, unchanged.
 const vars={"--bg":t.bg,"--card":t.card,"--raised":t.raised,"--line":t.line,"--ink":t.ink,"--sub":t.sub,"--muted":t.muted,"--accent":t.accent,"--accent-dark":t.accentDark,"--green":t.income,"--red":t.expense,"--theme-tint":t.tint,"--theme-edge":t.edge};
 for(const [key,value] of Object.entries(vars)){if(t.id==="oled")root.style.removeProperty(key);else root.style.setProperty(key,value)}
 document.querySelector('meta[name="theme-color"]')?.setAttribute("content",t.bg);
 if(persist){try{localStorage.setItem(THEME_KEY,t.id)}catch{/* Selection still applies for this session. */}}
}
export function contrast(a:string,b:string){
 const luminance=(hex:string)=>{const vals=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return vals[0]*.2126+vals[1]*.7152+vals[2]*.0722};
 const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)
}
