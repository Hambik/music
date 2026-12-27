/* Native Roland RD-2000 sound resolver.
   No soundfonts or phone audio. All values are Roland MIDI bank facts.
   The full factory catalog can be locally indexed from the owner's Roland
   Sound List PDF, without republishing the entire manufacturer's document. */
(function(){
"use strict";
const TONE_KEY="rd2000_native_tone_index_v1",PROGRAM_KEY="rd2000_catalog_v1";
const $=id=>document.getElementById(id);
const seedData=[
["Stage Grand",84,16,1,"piano"],["Deep Concert",84,16,2,"piano"],
["Concert Grand",84,0,1,"piano"],["Bright Concert",84,0,2,"piano"],
["Upright Piano",84,0,28,"piano"],["Studio Grand",84,0,34,"piano"],
["Honky-tonk Pno 1",84,0,42,"piano"],["SA Piano",84,0,49,"piano"],
["1975 Tine EP.",84,8,90,"piano"],["1979 Tine EP.",84,8,91,"piano"],
["TW-Organ 1",84,1,127,"organ"],["Rock Organ 1",84,2,9,"organ"],
["RotaryOrgan1",84,2,14,"organ"],["Perc. Organ",84,2,16,"organ"],
["Church Org 1",84,2,72,"organ"],["Accordion Fr",84,2,76,"organ"],
["Harmonica",84,2,82,"organ"],
["Slow FullStrings",84,2,84,"strings"],["Full Strings",84,2,85,"strings"],
["Slow Strings",84,2,88,"strings"],["PizzicatoStr",84,2,111,"strings"],
["Violin",84,2,114,"strings"],["Viola",84,2,118,"strings"],["Cello",84,2,119,"strings"],
["Full Orc",84,2,128,"strings"],["Wide Soft Pad",84,3,1,"pad"],
["Soft Pad 1",84,3,5,"pad"],["Dreamheaven",84,3,15,"pad"],
["Airy Pad",84,3,37,"pad"],["Acoustic Bs",84,4,10,"bass"],
["Fingered Bs",84,4,14,"bass"],["Pick Bass",84,4,18,"bass"],
["Fretless Bs",84,4,20,"bass"],["Slap Bass 1",84,4,25,"bass"],
["MG Bass 1",84,4,28,"bass"],["Synth Bass 1",84,4,40,"bass"],
["Nylon Gtr 1",84,4,115,"guitar"],["Folk Gtr 1",84,4,122,"guitar"],
["Steel-str.Gt",84,5,1,"guitar"],["Clean Gtr 1",84,5,5,"guitar"],
["Jazz Guitar",84,5,8,"guitar"],["Funk Guitar",84,5,11,"guitar"],
["Overdrive Gt",84,5,23,"guitar"],["Dist Gtr 1",84,5,26,"guitar"],
["Harp",84,5,35,"strings"],["Brass 1",84,5,52,"brass"],
["Flute",84,5,78,"flute"],["Flute 2",84,5,79,"flute"],
["Soprano Sax",84,5,90,"sax"],["Alto Sax",84,5,92,"sax"],
["Tenor Sax",84,5,93,"sax"],["Baritone Sax",84,5,96,"sax"],
["Classic Lead",84,5,114,"synth"],["Syn Lead 1",84,5,118,"synth"],
["Space Solo",84,6,22,"synth"],["Soft Lead 1",84,6,39,"synth"]
].map(([name,msb,lsb,pc,family])=>({name,msb,lsb,pc,family,source:"seed"}));
const synonyms={
 piano:["piano","grand","acoustic piano","concert piano","upright","keys","keyboard"],
 bass:["bass","bass guitar","walking bass","acoustic bass","upright bass","electric bass"],
 guitar:["guitar","nylon","classical guitar","steel guitar","acoustic guitar","electric guitar"],
 organ:["organ","hammond","tonewheel","church organ","pipe organ","accordion","harmonica"],
 strings:["strings","string orchestra","violin","viola","cello","fiddle","orchestra"],
 pad:["pad","ambient","texture","atmospheric","choir","synth pad"],
 synth:["synth","synthesizer","lead","analog","electronic","arpeggiator"],
 brass:["brass","trumpet","trombone","horn","tuba","flugelhorn"],
 sax:["sax","saxophone","tenor sax","alto sax","soprano sax"],
 flute:["flute","pan flute","recorder","woodwind"],
 mallet:["mallet","vibes","vibraphone","marimba","glockenspiel","xylophone"],
 drums:["drums","drumkit","drum set","percussion","rhythm kit"],
 percussion:["percussion","conga","bongo","timbales","drums"]
};
function norm(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
function familyOf(name){
 const x=norm(name);
 if(/drum|percussion/.test(x))return "drums";
 if(/upright bass/.test(x))return "bass";
 if(/piano|grand|upright|rhodes|tine|e pno|electric p|clav|pno|epiano/.test(x))return "piano";
 if(/sax/.test(x))return "sax";
 if(/flute|recorder|shakuhachi|woodwind/.test(x))return "flute";
 if(/organ|harmonica|accordion|musette/.test(x))return "organ";
 if(/bass|contrabass|(?:^|\s)bs(?:\d+)?\b/.test(x))return "bass";
 if(/guitar|gtr|str gt|ukulele|sitar|banjo/.test(x))return "guitar";
 if(/violin|viola|cello|fiddle|strings|orchestra/.test(x))return "strings";
 if(/brass|trumpet|horn|trombone|tuba/.test(x))return "brass";
 if(/mallet|marimba|vibe|glock|xylophone/.test(x))return "mallet";
 if(/pad|choir|vox|voice|ambient/.test(x))return "pad";
 if(/lead|saw|sqr|synth/.test(x))return "synth";
 return "other";
}
// GM2 kit names lack the "Kit" keyword. Older imports may only have MIDI addresses.
function classifyKit(t){
 const n=Number(t.code);
 const kit=Number.isInteger(n)&&n>=1106&&n<=1113;
 const addressOnly=!t.code&&t.msb===84&&t.lsb===8&&t.pc>=82&&t.pc<=89;
 return kit||addressOnly?{...t,family:"drums"}:t;
}
function load(){
 try{
  const v=JSON.parse(localStorage.getItem(TONE_KEY)||"null");
  if(v?.version===1&&Array.isArray(v.tones)){
   const arr=v.tones.filter(validTone);
   if(arr.length)return arr.map(classifyKit);
  }
 }catch(e){}
 return seedData.slice();
}
function validTone(t){return t&&typeof t.name==="string"&&t.name.length>0&&t.name.length<70&&
  [t.msb,t.lsb,t.pc].every(n=>Number.isInteger(n)&&n>=0&&n<=128)&&t.pc>=1&&t.msb<=127&&t.lsb<=127}
let tones=load();
function all(){return tones.slice()}
function count(){return tones.length}
function safeSet(arr){
 const byCode=new Map(seedData.map(t=>[[t.msb,t.lsb,t.pc].join(":"),t]));
 for(const t of arr){
  if(!validTone(t))continue;
  byCode.set([t.msb,t.lsb,t.pc].join(":"),{
   name:t.name.trim(),msb:t.msb,lsb:t.lsb,pc:t.pc,
   family:t.family&&t.family!=="other"?t.family:(byCode.get([t.msb,t.lsb,t.pc].join(":"))?.family||familyOf(t.name)),
   code:String(t.code||byCode.get([t.msb,t.lsb,t.pc].join(":"))?.code||""),source:"roland-list"
  });
 }
 tones=[...byCode.values()].map(classifyKit);
 try{localStorage.setItem(TONE_KEY,JSON.stringify({version:1,tones}))}
 catch(e){throw Error("Bluefy storage is full. Export other data or free browser storage.")}
 return tones.length;
}
function programIndex(){
 try{
  const v=JSON.parse(localStorage.getItem(PROGRAM_KEY)||"null");
  return v?.version===1&&Array.isArray(v.programs)?
   v.programs.filter(p=>Number.isInteger(p.index)&&p.index>=0&&p.index<300&&
     typeof p.name==="string"&&p.name.trim()&&!/^initial program/i.test(p.name.trim())):[];
 }catch(e){return []}
}
function score(name,q,family){
 const a=norm(name),b=norm(q);
 if(!a||!b)return -1;
 if(a===b)return 140;
 if(a.startsWith(b))return 110;
 if(a.includes(b))return 90;
 const qparts=b.split(" ").filter(Boolean),hits=qparts.filter(x=>a.includes(x));
 let n=hits.length*18-(qparts.length-hits.length)*10;
 const fa=family||familyOf(name);
 if(synonyms[fa]?.some(x=>norm(x)===b))n+=25;
 if(a.includes(norm(fa)))n+=5;
 return n;
}
function query(q,{kind="tone",limit=18}={}){
 const src=kind==="program"?programIndex().map(p=>({...p,source:"program"})):tones;
 let metadata={};
 try{metadata=JSON.parse(localStorage.getItem("rd2000_sounds_metadata_v1")||"{}")||{}}catch(e){}
 return src.map(t=>{
  const key=kind==="program"?"p:"+t.index:"t:"+[t.msb,t.lsb,t.pc].join(":");
  const m=metadata[key]||{};
  // Shared Sounds tags and notes are searchable from the composer too.
  const nameScore=score(t.name,q,t.family);
  const extra=norm([t.tags,t.memo,m.tags,m.memo,m.category].filter(Boolean).join(" "));
  const qNorm=norm(q);
  const tagScore=qNorm&&extra.includes(qNorm)?100:extra.split(" ").some(x=>x===qNorm)?65:-1;
  return {...t,score:Math.max(nameScore,tagScore)};
 }).filter(t=>t.score>=20).sort((a,b)=>b.score-a.score||String(a.name).localeCompare(String(b.name)))
  .slice(0,limit);
}
// Rank the whole library before truncation so a favorite is never hidden by paging.
function voiceMatches(request,part,allowProgram){
 const family=part==="lead"?"synth":part;
 const q=norm(request||part);
 let meta={},categories={},favorites=new Set();
 try{
  meta=JSON.parse(localStorage.getItem("rd2000_sounds_metadata_v1")||"{}")||{};
  categories=JSON.parse(localStorage.getItem("rd2000_program_categories_v1")||"{}")||{};
  favorites=new Set(JSON.parse(localStorage.getItem("rd2000_tone_favorites_v1")||"[]"));
 }catch{}
 const result=[];
 function add(item,program){
  const address=[item.msb,item.lsb,item.pc].join(":");
  const m=meta[program?"p:"+item.index:"t:"+address]||{};
  const category=m.category||(program?categories[window.RD2000ProgramsAPI?.slot(item.index)]:"");
  const labels=norm([item.tags,m.tags,category].join(" "));
  const name=norm(item.name);
  const exact=name===q||(" "+labels+" ").includes(" "+q+" ");
  const assigned=familyOf(category);
  const detected=assigned!=="other"?assigned:program?familyOf(item.name):item.family;
  const related=detected===family||familyOf(labels)===family||
    (synonyms[family]||[]).some(tag=>(" "+labels+" ").includes(" "+tag+" "));
  if(!related&&!exact)return;
  if(family==="drums"&&!program&&item.family!=="drums")return;
  const favorite=program?!!item.favorite:favorites.has(address);
  const detail=norm([name,labels,item.memo,m.memo].join(" "));
  const hits=q.split(" ").filter(w=>w.length>1&&detail.includes(w)).length;
  const rank=(exact?500:0)+hits*20+(name.includes(q)?60:0)+(related?5:0);
  result.push({item,program,favorite,rank});
 }
 if(allowProgram)programIndex().forEach(p=>add(p,true));
 tones.forEach(t=>add(t,false));
 return result.sort((a,b)=>Number(b.favorite)-Number(a.favorite)||
  (!a.favorite?Number(b.program)-Number(a.program):0)||b.rank-a.rank);
}
function resolve(queryText,family){
 const q=(queryText||family||"").trim(),fam=family||familyOf(q);
 const programs=query(q,{kind:"program",limit:3});
 // Program-name similarity is only a recommendation: Programs recall entire
 // zone/effect layouts. They are never auto-recalled for each part.
 const ts=query(q,{kind:"tone",limit:12});
 const eligible=ts.filter(t=>t.family===fam);
 const selected=eligible[0]||ts[0]||null;
 return {requested:q,family:fam,programs,tonelist:ts,tone:selected,source:programs.length?"program":selected?"roland":"gm"};
}
function parseLines(text){
 const result=[];
 for(const line of String(text||"").split(/\r?\n/)){
  const m=line.trim().match(/(?:^|\s)(S\d{2}|\d{4})\s+(.+?)\s+(\d{2,3})\s+(\d{1,2})\s+(\d{1,3})$/);
  if(!m)continue;
  const [,code,raw,ms,ls,pc]=m,msb=+ms,lsb=+ls,p=+pc;
  if(msb!==84||p<1||p>128||lsb>127)continue;
  const name=raw.replace(/\s*\(\*\d+\)\s*/g," ").trim();
  if(!name||name.length>60)continue;
  const n=Number(code);
  const byRange=Number.isInteger(n)&&n>0&&n<1200?
    (n<=254?"piano":n<=339?"organ":n<=384?"strings":n<=521?"pad":n<=626?"bass":
      n<=673?"guitar":n<=691?"strings":n<=717?"brass":n<=729?"flute":
      n<=736?"sax":n<=739?"flute":n<=1100?"synth":"other"):null;
  result.push({name,msb,lsb,pc:p,family:familyOf(name)==="other"?(byRange||"other"):familyOf(name),
    source:"roland-list",code});
 }
 return result.map(classifyKit);
}
async function ensurePdfJs(){
 if(window.pdfjsLib)return window.pdfjsLib;
 const versions=[
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js"
 ];
 for(const url of versions){
  try{
   await new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src=url;script.async=true;script.onload=resolve;script.onerror=()=>reject(Error("PDF reader couldn't load"));
    document.head.appendChild(script);
   });
   if(window.pdfjsLib){
    window.pdfjsLib.GlobalWorkerOptions.workerSrc=url.replace("pdf.min.js","pdf.worker.min.js");
    return window.pdfjsLib;
   }
  }catch(e){}
 }
 throw Error("PDF reader isn't available in Bluefy. You may import a locally extracted .txt or .json table instead.");
}
async function nativePdfRows(file){
 const base64=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result.split(",")[1]);
  reader.onerror=()=>reject(reader.error);
  reader.onabort=()=>reject(Error("PDF import cancelled."));
  reader.readAsDataURL(file);
 });
 const text=await window.RDNative.call("tonePDF",{base64});
 // PDFKit sometimes returns the bank and program columns first. Adjacent
 // selection bands may see the same code twice, so count distinct tones.
 const rows=text.replace(/^(?:.*? )?(84 \d+ \d+) ((?:S\d\d|\d{4}) .+)$/gm,"$2 $1");
 return [...new Map(parseLines(rows).map(t=>[t.code,t])).values()];
}
async function browserPdfRows(file){
 const lib=await ensurePdfJs(),bytes=new Uint8Array(await file.arrayBuffer());
 const documentRef=await lib.getDocument({data:bytes,isEvalSupported:false}).promise;
 const found=[];
 for(let p=3;p<=Math.min(documentRef.numPages,13);p++){
  const page=await documentRef.getPage(p),width=page.view[2],items=(await page.getTextContent()).items;
  // Read columns separately: otherwise text on opposite sides of the two-
  // column Roland table would be mistakenly interleaved on the same row.
  for(const half of [0,1]){
   const column=items.filter(x=>((x.transform[4]<width/2)?0:1)===half&&x.str?.trim());
   const byY=new Map();
   for(const item of column){
    const y=Math.round(item.transform[5]*2)/2;
    const entry=[...byY.keys()].find(k=>Math.abs(k-y)<2);
    const k=entry===undefined?y:entry;
    if(!byY.has(k))byY.set(k,[]);
    byY.get(k).push(item);
   }
   for(const row of byY.values()){
    const assembled=row.sort((a,b)=>a.transform[4]-b.transform[4])
      .map(x=>x.str.trim()).filter(Boolean).join(" ");
    found.push(...parseLines(assembled));
   }
  }
 }
 return found;
}
async function indexPdf(file){
 const found=await (window.RDNative?nativePdfRows(file):browserPdfRows(file));
 if(found.length<750)throw Error("Only "+found.length+" Tones could be parsed. This does not look like a complete original RD-2000 Sound List. Try downloading the official PDF again or use extracted .txt/.json.");
 return safeSet(found);
}
async function importFile(file){
 if(!file)throw Error("No tone list supplied.");
 if(file.size>20*1024*1024)throw Error("Tone list exceeds 20 MB.");
 if(/\.pdf$/i.test(file.name)||file.type==="application/pdf")return indexPdf(file);
 const data=await file.text();
 if(/\.json$/i.test(file.name)){
  const j=JSON.parse(data),arr=Array.isArray(j)?j:j.tones;
  if(!Array.isArray(arr)||arr.length<10)throw Error("Expected at least 10 valid tones.");
  return safeSet(arr);
 }
 const arr=parseLines(data);
 if(arr.length<10)throw Error("Tone text needs columns Number / Name / MSB / LSB / PC (at least 10 rows).");
 return safeSet(arr);
}
window.RD2000NativeSounds=Object.freeze({all,count,query,resolve,voiceMatches,programIndex,importFile,parseLines,seedCount:seedData.length});
})();