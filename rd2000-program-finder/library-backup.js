// Only portable library records belong here. Never enumerate device or account storage.
(function(){
"use strict";
const keys={
 programs:"rd2000_catalog_v1",tones:"rd2000_native_tone_index_v1",
 labels:"rd2000_sounds_metadata_v1",toneStars:"rd2000_tone_favorites_v1",
 rhythmStars:"rd2000_rhythm_favorites_v1",composer:"rd2000_composer_v1",
 programChannel:"rd2000_phone_channel_v1",toneChannel:"rd2000_tone_channel_v1",
 channels:"rd2000_compose_channels_v1"
};
const fields=Object.keys(keys),format="RD-2000++ library",maxBytes=16*1024*1024;
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const integer=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi;
const address=t=>[t.msb,t.lsb,t.pc].join(":");
function validAddress(s){
 if(typeof s!=="string"||!/^\d{1,3}:\d{1,3}:\d{1,3}$/.test(s))return false;
 const [a,b,c]=s.split(":").map(Number);
 return a<=127&&b<=127&&c>=1&&c<=128;
}
function check(ok,section){
 if(!ok)throw Error("Invalid "+section+". Choose an unmodified Full Backup file.");
}
function validate(d,composerAPI){
 check(object(d)&&Object.keys(d).length===fields.length&&fields.every(k=>Object.hasOwn(d,k)),"library");
 if(d.programs!==null){
  const p=d.programs.programs;
  check(d.programs.version===1&&Array.isArray(p)&&p.length<=300&&p.every(x=>object(x)&&
   integer(x.index,0,299)&&["name","tags","memo"].every(k=>x[k]===undefined||typeof x[k]==="string")&&
   (x.favorite===undefined||typeof x.favorite==="boolean"))&&new Set(p.map(x=>x.index)).size===p.length,"programs");
 }
 if(d.tones!==null){
  const t=d.tones.tones;
  check(d.tones.version===1&&Array.isArray(t)&&t.every(x=>object(x)&&
   typeof x.name==="string"&&x.name.length>0&&x.name.length<70&&integer(x.msb,0,127)&&
   integer(x.lsb,0,127)&&integer(x.pc,1,128)&&["family","source","code"].every(k=>x[k]===undefined||typeof x[k]==="string"))&&
   new Set(t.map(address)).size===t.length,"tone index");
 }
 if(d.labels!==null)check(object(d.labels)&&Object.entries(d.labels).every(([k,v])=>
  (/^p:\d{1,3}$/.test(k)&&Number(k.slice(2))<300||k.startsWith("t:")&&validAddress(k.slice(2)))&&
  object(v)&&Object.entries(v).every(([key,value])=>["category","memo","tags"].includes(key)&&typeof value==="string")),"sound labels");
 if(d.toneStars!==null)check(Array.isArray(d.toneStars)&&d.toneStars.every(validAddress),"tone favorites");
 if(d.rhythmStars!==null)check(Array.isArray(d.rhythmStars)&&d.rhythmStars.every(n=>integer(n,0,200)),"rhythm favorites");
 if(d.programChannel!==null)check(integer(d.programChannel,1,16),"program channel");
 if(d.toneChannel!==null)check(integer(d.toneChannel,1,15),"tone channel");
 if(d.channels!==null)check(object(d.channels)&&Object.entries(d.channels).every(([part,n])=>
  composerAPI.parts.includes(part)&&integer(n,1,15)),"part channels");
 if(d.composer!==null){
  const saved=d.composer.pieces??[];
  check(Array.isArray(saved)&&saved.every(x=>object(x)&&Number.isFinite(x.savedAt)&&!Object.hasOwn(x,"pieces")),"saved pieces");
  for(const c of [d.composer,...saved]){
   check((c.stylePrompt==null||typeof c.stylePrompt==="string")&&
   (c.patternChoice==null||c.patternChoice==="midi"||integer(c.patternChoice,1,189))&&
   (c.toneOverrides==null||object(c.toneOverrides)&&Object.entries(c.toneOverrides).every(([k,v])=>composerAPI.parts.includes(k)&&typeof v==="string")),"piece controls");
  check(object(c)&&Array.isArray(c.chat)&&c.chat.length<=24&&c.chat.every(m=>object(m)&&
   ["user","assistant"].includes(m.role)&&typeof m.text==="string"),"Compose history");
  if(c.composition!==null)composerAPI.validateArrangement(c.composition);
  }
 }
 return d;
}
function read(storage,api){
 const d={};
 for(const k of fields)d[k]=JSON.parse(storage.getItem(keys[k]));
 return validate(d,api);
}
function encode(storage,api){
 const data=read(storage,api);
 const text=JSON.stringify({format,version:1,created:new Date().toISOString(),data});
 check(new Blob([text]).size<=maxBytes,"backup size");
 return text;
}
function decode(text,api){
 check(new Blob([text]).size<=maxBytes,"file size");
 let b;
 try{b=JSON.parse(text)}catch{throw Error("Cannot read this JSON file. Choose a Full Backup.")}
 if(b?.version===1&&Array.isArray(b.programs))throw Error("Program-only file. Use Program tools → Import Program JSON.");
 check(b?.format===format&&b.version===1&&typeof b.created==="string"&&Number.isFinite(Date.parse(b.created)),"backup format or version");
 validate(b.data,api);
 return b;
}
function combine(local,incoming){
 const out={};
 for(const k of fields)out[k]=local[k]??incoming[k];
 if(local.programs&&incoming.programs){
  const map=new Map(incoming.programs.programs.map(p=>[p.index,p]));
  for(const p of local.programs.programs){
   const other=map.get(p.index);
   if(!other){map.set(p.index,p);continue}
   map.set(p.index,{...p,name:p.name||other.name||"",tags:p.tags||other.tags||"",
    memo:p.memo||other.memo||"",favorite:!!(p.favorite||other.favorite)});
  }
  out.programs={version:1,programs:[...map.values()].sort((a,b)=>a.index-b.index)};
 }
 if(local.tones&&incoming.tones){
  const map=new Map(incoming.tones.tones.map(t=>[address(t),t]));
  for(const t of local.tones.tones)if(t.source!=="seed"||!map.has(address(t)))map.set(address(t),t);
  out.tones={version:1,tones:[...map.values()]};
 }
 for(const k of ["toneStars","rhythmStars"])if(local[k]&&incoming[k])out[k]=[...new Set([...local[k],...incoming[k]])];
 if(local.composer&&incoming.composer){
  const existing=local.composer,imported=incoming.composer;
  const {pieces:library=[],...active}=existing;
  const {pieces:additional=[],...other}=imported;
  const work=x=>!!x.composition||x.chat.some(m=>m.role==="user");
  const current=work(active)?active:other;
  const items=[...library,...additional];
  if(work(active)&&work(other))items.push({...other,savedAt:Date.now()});
  const signature=({savedAt,...x})=>JSON.stringify(x);
  const seen=new Set([signature(current)]);
  const pieces=items.filter(x=>{
   const key=signature(x);if(seen.has(key))return false;
   seen.add(key);return true;
  });
  out.composer={...current,pieces};
 }
 if(local.channels&&incoming.channels)out.channels={...incoming.channels,...local.channels};
 if(local.labels&&incoming.labels){
  out.labels={...incoming.labels};
  for(const [id,label] of Object.entries(local.labels)){
   const merged={...out.labels[id]};
   for(const [k,v] of Object.entries(label))if(v||!merged[k])merged[k]=v;
   out.labels[id]=merged;
  }
 }
 return out;
}
function restore(storage,backup,mode,api){
 check(mode==="merge"||mode==="replace","restore mode");
 const input=validate(backup.data,api);
 const d=mode==="merge"?combine(read(storage,api),input):{...input};
 // A portable snapshot cannot establish what the connected instrument holds.
 if(d.programs)d.programs={version:1,programs:d.programs.programs.map(p=>({...p,nameVerifiedAt:0,nameSource:"backup"}))};
 validate(d,api);
 const rows=fields.map(k=>[keys[k],storage.getItem(keys[k]),d[k]===null?null:JSON.stringify(d[k])])
  .filter(([,a,b])=>a!==b);
 // Drop only the derived search cache. Free space before growing any record.
 storage.removeItem("rd2000_sounds_index_v1");
 const growth=([,old,next])=>(next?.length||0)-(old?.length||0);
 rows.sort((a,b)=>growth(a)-growth(b));
 const write=(key,value)=>value===null?storage.removeItem(key):storage.setItem(key,value);
 const done=[];
 try{
  for(const row of rows){write(row[0],row[2]);done.push(row)}
 }catch{
  try{for(const [key,old] of done.reverse())write(key,old)}
  catch{throw Error("Storage recovery failed. Keep your backup and retry before editing.")}
  throw Error("Restore cancelled. Your library was preserved. Check available storage.");
 }
 return d;
}
function summary(d){
 const p=d.programs?.programs||[];
 return [p.filter(x=>x.name).length+" named Programs",p.filter(x=>x.tags||x.memo||x.favorite).length+" annotated or starred Programs",
  (d.tones?.tones.length||0)+" indexed Tones",Object.keys(d.labels||{}).length+" sound labels",
  (d.toneStars?.length||0)+" Tone favorites",(d.rhythmStars?.length||0)+" rhythm favorites",
  (d.composer?.pieces?.length||0)+" saved pieces",d.composer?.composition?"1 arrangement":"No arrangement",(d.composer?.chat.length||0)+" messages",
  ((d.programChannel?1:0)+(d.toneChannel?1:0)+Object.keys(d.channels||{}).length)+" channel settings"].join(" · ");
}
if(typeof module!=="undefined"&&module.exports){module.exports={keys,read,encode,decode,restore,combine};return}
const $=id=>document.getElementById("library-"+id);
const api=window.RD2000ComposerAPI;
const settings=document.getElementById("app-settings");
document.getElementById("settings-open").onclick=()=>settings.showModal();
document.getElementById("settings-done").onclick=()=>settings.close();
settings.addEventListener("close",()=>{
 cancel();message("");$("panel").open=false;
});
let pending=null;
function message(text){$("status").textContent=text}
function cancel(){pending=null;$("preview").hidden=true;$("file").value="";$("mode").value="merge"}
function ensureIdle(){
 if(window.RD2000ProgramsAPI.getPending())throw Error("Finish or dismiss the pending keyboard rename first.");
 if(window.RD2000TonesAPI?.isBusy?.())throw Error("Wait for Tone indexing to finish first.");
 if(api.isBusy()||window.RD2000ProgramsAPI.isBusy())throw Error("Wait for playback, recording or edits to finish first.");
}
$("save").onclick=async()=>{
 try{
  ensureIdle();
  const text=encode(localStorage,api);
  const name="RD2000-Full-"+new Date().toISOString().replace(/[:.]/g,"-")+".backup.json";
  const file=new File([text],name,{type:"application/json"});
  message("Choose Save to Files. "+summary(JSON.parse(text).data));
  if(!window.RDNative&&navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file]});return}
   catch(e){if(e.name==="AbortError"){message("Sharing cancelled.");return}}
  }
  const link=document.createElement("a");
  link.href=URL.createObjectURL(file);link.download=name;document.body.appendChild(link);
  link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 }catch(e){message("Backup failed. "+e.message)}
};
$("open").onclick=()=>{cancel();message("");$("file").click()};
$("file").onchange=async()=>{
 const file=$("file").files[0];
 if(!file)return;
 try{
  check(file.size<=maxBytes,"file size");
  pending=decode(await file.text(),api);
  $("incoming").textContent=new Date(pending.created).toLocaleString()+" · "+summary(pending.data);
  $("current").textContent=summary(read(localStorage,api));
  $("preview").hidden=false;
  $("preview").scrollIntoView({block:"nearest"});
 }catch(e){cancel();message(e.message)}
};
$("cancel").onclick=()=>{cancel();message("Restore cancelled.")};
$("apply").onclick=()=>{
 if(!pending)return;
 try{
  ensureIdle();
  const mode=$("mode").value;
  if(mode==="replace"&&!confirm("Replace this library, including Compose and channel settings? Items absent from the file will be removed. Save a Full Backup first."))return;
  restore(localStorage,pending,mode,api);
  cancel();message("Library restored. Reloading…");
  try{sessionStorage.setItem("rd2000_active_tab","sounds");sessionStorage.setItem("rd2000_restored","yes")}catch{}
  location.reload();
 }catch(e){message(e.message)}
};
try{
 if(sessionStorage.getItem("rd2000_restored")==="yes"){
  sessionStorage.removeItem("rd2000_restored");$("panel").open=true;settings.showModal();
  message("Library restored. "+summary(read(localStorage,api))+". Sync names to verify against your keyboard.");
 }
}catch{}
})();
