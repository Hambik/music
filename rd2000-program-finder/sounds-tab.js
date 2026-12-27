/* Shared RD-2000 Sounds index.
   Existing Program cache, factory Tone catalog, and Tone favorites are
   preserved. Unified search metadata is persisted locally on the phone.
   Program rename and WRITE verification stay in the existing Program editor. */
(function(){
"use strict";
const $=id=>document.getElementById("so-"+id);
const programAPI=()=>window.RD2000ProgramsAPI;
const toneAPI=()=>window.RD2000TonesAPI;
const tones=()=>window.RD2000NativeSounds?.all()||[];
const META_KEY="rd2000_sounds_metadata_v1",INDEX_KEY="rd2000_sounds_index_v1";
const CATS=["Acoustic Piano","Electric Piano","Organ","Bass","Guitar","Strings","Brass","Saxophone","Woodwinds","Synth","Pads & Choir","Mallets","Drums & Percussion","Other"];
const familyCategories={piano:"Acoustic Piano",organ:"Organ",bass:"Bass",guitar:"Guitar",
 strings:"Strings",brass:"Brass",sax:"Saxophone",flute:"Woodwinds",synth:"Synth",
 pad:"Pads & Choir",mallet:"Mallets",drums:"Drums & Percussion",percussion:"Drums & Percussion",other:"Other"};
const norm=v=>String(v||"").toLocaleLowerCase().replace(/[^a-z0-9#-]+/g," ").trim();
const keyTone=t=>"t:"+[t.msb,t.lsb,t.pc].join(":");
const keyProgram=i=>"p:"+i;
let meta={},index=[],scope="both",category="",query="",favoritesOnly=false;
let pageProgram=36,pageTone=36,editingTone=null,rebuilding=false;
function catGuess(name,tags="",family=""){
 const combined=norm(name+" "+tags),f=familyCategories[family];
 if(f&&f!=="Other"){
  if(f==="Acoustic Piano"&&/\b(ep|e piano|rhodes|wurlitzer|wurly|tine|reed|fm piano|electric piano|clav)\b/.test(combined))
   return "Electric Piano";
  return f;
 }
 if(/\b(electric piano|rhodes|wurlitzer|wurly|tine|reed ep|e piano|e pno|epiano|clav)\b/.test(combined))return "Electric Piano";
 if(/\b(piano|grand|upright|concert|pno|pf|pianoforte)\b/.test(combined))return "Acoustic Piano";
 if(/\b(organ|hammond|b3|church|tonewheel|accordion)\b/.test(combined))return "Organ";
 if(/\b(bass|fretless|contrabass)\b/.test(combined))return "Bass";
 if(/\b(guitar|gtr|nylon|steel string|ukulele|banjo)\b/.test(combined))return "Guitar";
 if(/\b(violin|cello|viola|strings|orchestra|orchestral)\b/.test(combined))return "Strings";
 if(/\b(brass|trumpet|horn|trombone|tuba)\b/.test(combined))return "Brass";
 if(/\b(sax|saxophone)\b/.test(combined))return "Saxophone";
 if(/\b(flute|recorder|clarinet|oboe|bassoon|woodwind|piccolo)\b/.test(combined))return "Woodwinds";
 if(/\b(vibra|vibe|marimba|mallet|glock|xylophone)\b/.test(combined))return "Mallets";
 if(/\b(pad|choir|vox|ambient|atmosphere)\b/.test(combined))return "Pads & Choir";
 if(/\b(drum|percussion|rhythm|kit|snare|cymbal)\b/.test(combined))return "Drums & Percussion";
 if(/\b(synth|lead|arp|analog|moog|saw|square)\b/.test(combined))return "Synth";
 return "Other";
}
const DEFAULTS_KEY="rd2000_program_categories_v1";
let defaults={};
function validDefaults(map){
 return map && typeof map==="object" && !Array.isArray(map) &&
  Object.entries(map).every(([slot,category])=>/^[A-O]-(0[1-9]|1[0-9]|20)$/.test(slot)&&CATS.includes(category));
}
async function loadProgramDefaults(){
 try{
  const cached=JSON.parse(localStorage.getItem(DEFAULTS_KEY));
  if(validDefaults(cached))defaults=cached;
 }catch{}
 try{
  const response=await fetch("./data/program-categories.json",{cache:"no-cache"});
  if(!response.ok)throw Error("HTTP "+response.status);
  const map=await response.json();
  if(!validDefaults(map))throw Error("Invalid Program category map");
  if(JSON.stringify(map)===JSON.stringify(defaults))return;
  defaults=map;
  refresh();
  try{localStorage.setItem(DEFAULTS_KEY,JSON.stringify(map))}catch{}
 }catch(error){console.warn("Using cached or inferred Program categories",error)}
}
function programCategory(program){
 const assigned=program && defaults[programAPI().slot(program.index)];
 if(assigned)return assigned;
 const category=catGuess(program?.name,program?.tags);
 return category==="Other"&&/\bEP\b/.test(program?.name||"")?"Electric Piano":category;
}
function storageLoad(){
 try{
  const stored=JSON.parse(localStorage.getItem(META_KEY)||"{}");
  if(stored&&typeof stored==="object"&&!Array.isArray(stored))meta=stored;
 }catch(e){meta={}}
}
function saveMetadata(){
 try{localStorage.setItem(META_KEY,JSON.stringify(meta))}
 catch(e){status("Phone storage could not save Sound metadata. Check available browser storage.",true)}
}
function getCategory(kind,id){
 const key=kind==="program"?keyProgram(Number(id)):"t:"+id;
 if(meta[key]?.category&&CATS.includes(meta[key].category))return meta[key].category;
 if(kind==="program"){
  const p=programAPI()?.list().find(p=>p.index===Number(id));
  return programCategory(p);
 }
 const tone=tones().find(t=>[t.msb,t.lsb,t.pc].join(":")===id);
 return tone?catGuess(tone.name,meta[key]?.tags,tone.family):"Other";
}
function setCategory(kind,id,value){
 const key=kind==="program"?keyProgram(Number(id)):"t:"+id;
 meta[key]??={};
 if(!value||!CATS.includes(value))delete meta[key].category;
 else meta[key].category=value;
 saveMetadata();
 refresh();
}
function indexPrograms(){
 const p=programAPI()?.list()||[];
 return p.map(program=>{
  const k=keyProgram(program.index),cat=meta[k]?.category||programCategory(program);
  const slot=programAPI().slot(program.index);
  return {kind:"program",key:k,index:program.index,number:slot,
   name:program.name?.trim()||"Program "+slot,
   cachedName:!!program.name?.trim(),tags:String(program.tags||""),
   memo:String(program.memo||""),category:cat,
   favorite:!!program.favorite,verified:!!program.nameVerifiedAt,
   search:norm([slot,program.name,program.memo,program.tags,cat,"program"].join(" "))};
 });
}
function indexTones(){
 const favorites=toneAPI()?.favorites?.()||new Set();
 return tones().map(t=>{
  const k=keyTone(t),metadata=meta[k]||{},cat=metadata.category||catGuess(t.name,metadata.tags,t.family);
  const number=t.code||[t.msb,t.lsb,t.pc].join("/");
  return {kind:"tone",key:k,msb:t.msb,lsb:t.lsb,pc:t.pc,number,
   name:t.name,tags:String(metadata.tags||""),memo:String(metadata.memo||""),
   category:cat,favorite:favorites.has([t.msb,t.lsb,t.pc].join(":")),source:t.source||"seed",
   search:norm([t.name,t.code,t.msb,t.lsb,t.pc,cat,metadata.tags,metadata.memo,"tone"].join(" "))};
 });
}
function rebuild(){
 if(rebuilding)return;
 rebuilding=true;
 try{
  index=indexPrograms().concat(indexTones());
  localStorage.setItem(INDEX_KEY,JSON.stringify({
   version:1,updatedAt:Date.now(),count:index.length,items:index
  }));
 }catch(e){
  // Search remains functional in-memory even when browser storage is full.
  status("Sound search works, but the combined index could not be cached on the phone.",true);
 }finally{rebuilding=false}
}
function status(msg,error=false){
 const el=$("status");if(!el)return;
 el.textContent=msg||"";el.hidden=!msg;el.className=error?"inline-error":"sub";
}
function categories(select,choose=""){
 select.textContent="";
 const all=document.createElement("option");all.value="";all.textContent="All categories";
 select.appendChild(all);
 for(const c of CATS){
  const o=document.createElement("option");o.value=c;o.textContent=c;
  select.appendChild(o);
 }
 select.value=CATS.includes(choose)?choose:"";
}
function scopeSet(next){
 if(!["both","program","tone"].includes(next))return;
 scope=next;pageProgram=36;pageTone=36;
 $("scope").value=scope;
 const hasPrograms=scope!=="tone",hasTones=scope!=="program";
 $("programTools").hidden=!hasPrograms;
 $("toneTools").hidden=!hasTones;
 $("toneChannelHolder").hidden=!hasTones;
 $("toneQuickActions").hidden=!hasTones;
 const t=$("toneCoverage");
 if(t)t.hidden=!hasTones;
 render();
}
function filterResults(){
 const words=norm(query).split(/\s+/).filter(Boolean);
 return index.filter(item=>
  (scope==="both"||scope===item.kind)&&(!category||item.category===category)&&
  (!favoritesOnly||item.favorite)&&words.every(w=>item.search.includes(w))
 );
}
function el(tag,cls,text){
 const e=document.createElement(tag);if(cls)e.className=cls;
 if(text!==undefined)e.textContent=String(text);return e;
}
function icon(item){
 const symbol=item.kind==="program"?"▣":"♫";
 const e=el("span","so-kind "+item.kind,symbol);
 e.setAttribute("aria-label",item.kind==="program"?"Program":"Tone");
 e.title=item.kind==="program"?"Saved Program":"Native Roland Tone";
 return e;
}
function toggleFavorite(item){
 if(item.kind==="program"){
  programAPI()?.favorite(item.index);
 }else{
  toneAPI()?.toggleFavorite({msb:item.msb,lsb:item.lsb,pc:item.pc});
 }
 refresh();
}
function edit(item){
 if(item.kind==="program"){programAPI()?.edit(item.index);return}
 editingTone=item;
 $("factoryName").textContent=item.name;
 $("factoryBank").textContent="Roland Tone · "+item.number+" · MSB "+item.msb+" / LSB "+item.lsb+" / PC "+item.pc;
 $("toneTags").value=item.tags;
 $("toneMemo").value=item.memo;
 $("toneCategory").value=meta[item.key]?.category||item.category;
 $("toneFavorite").checked=item.favorite;
 $("toneEditor").classList.add("open");
 $("toneTags").focus();
}
function closeEditor(){
 $("toneEditor").classList.remove("open");
 editingTone=null;
}
function saveTone(){
 if(!editingTone)return;
 const k=editingTone.key,old=meta[k]||{};
 const tags=$("toneTags").value.trim().slice(0,500);
 const memo=$("toneMemo").value.trim().slice(0,3000);
 const cat=$("toneCategory").value;
 const update={...old,tags,memo};
 if(CATS.includes(cat))update.category=cat;else delete update.category;
 meta[k]=update;
 saveMetadata();
 if($("toneFavorite").checked!==editingTone.favorite)
  toneAPI()?.toggleFavorite({msb:editingTone.msb,lsb:editingTone.lsb,pc:editingTone.pc});
 closeEditor();refresh();
 status("Saved Tone tags, notes and category on this phone. The Roland's factory Tone name and memory were not changed.");
}
function selectSound(item){
 status("");
 if(!window.RD2000Bridge?.connected()){
  status("Open Settings → Bluetooth MIDI to connect the RD-2000.",true);return;
 }
 if(item.kind==="program"){
  programAPI()?.select(item.index);return;
 }
 toneAPI()?.select({name:item.name,msb:item.msb,lsb:item.lsb,pc:item.pc,code:item.number});
}
let syncingIndex=null,noticeTimer;
function syncNotice(message,error){
 const notice=$("syncNotice");
 clearTimeout(noticeTimer);
 notice.textContent=message;
 notice.className=error?"err":"";
 notice.hidden=false;
 noticeTimer=setTimeout(()=>{notice.hidden=true},error?5500:3000);
}
function updateSyncButtons(){
 for(const button of document.querySelectorAll("#soundsPane .so-sync")){
  button.disabled=syncingIndex!==null;
  button.textContent=Number(button.dataset.index)===syncingIndex?"…":"Sync";
 }
}
async function syncOne(index){
 if(syncingIndex!==null)return;
 syncingIndex=index;
 updateSyncButtons();
 try{await programAPI().syncName(index,syncNotice)}
 finally{syncingIndex=null;updateSyncButtons()}
}
function card(item){
 const card=el("div","so-item");
 const row=el("div","so-main");
 const trigger=el("button","so-pick");trigger.type="button";
 trigger.setAttribute("aria-label",(item.kind==="program"?"Select Program ":"Select Tone ")+item.name);
 trigger.appendChild(icon(item));
 const desc=el("span","so-description");
 const first=el("span","so-name",item.name);
 const second=el("span","so-meta",
  (item.kind==="program"?item.number+" · "+(item.verified?"Keyboard name cached":"Program name not verified"):
   (item.number+" · Roland "+item.msb+"/"+item.lsb+"/"+item.pc))+
    " · "+item.category);
 desc.appendChild(first);desc.appendChild(second);
 if(item.tags){
  const tags=el("span","so-tags","Tags: "+item.tags);
  desc.appendChild(tags);
 }
 if(item.memo){
  const memo=el("span","so-memo",item.memo);
  desc.appendChild(memo);
 }
 trigger.appendChild(desc);
 if(item.kind==="tone")trigger.appendChild(el("span","so-arrow","›"));
 trigger.onclick=()=>selectSound(item);
 row.appendChild(trigger);
 if(item.kind==="program"){
  const sync=el("button","so-sync",syncingIndex===item.index?"…":"Sync");
  sync.type="button";sync.dataset.index=item.index;
  sync.disabled=syncingIndex!==null;
  sync.setAttribute("aria-label","Sync saved name of "+item.number+" from RD-2000");
  sync.onclick=()=>syncOne(item.index);
  row.appendChild(sync);
 }
 const actions=el("div","so-actions");
 const favorite=el("button","so-star",item.favorite?"★":"☆");
 favorite.setAttribute("aria-label",(item.favorite?"Unfavorite ":"Favorite ")+item.name);
 favorite.onclick=()=>toggleFavorite(item);
 const pencil=el("button","so-edit","✎");
 pencil.setAttribute("aria-label",(item.kind==="program"?"Edit Program ":"Edit Tone tags for ")+item.name);
 pencil.onclick=()=>edit(item);
 actions.appendChild(favorite);actions.appendChild(pencil);
 row.appendChild(actions);card.appendChild(row);
 if(item.kind==="tone"){
  const extra=el("button","so-use","Use in Compose");
  extra.onclick=()=>{
   const api=window.RD2000ComposerAPI;
   api?.chooseTone?.({name:item.name,msb:item.msb,lsb:item.lsb,pc:item.pc,
    family:({Woodwinds:"flute",Saxophone:"sax",Brass:"brass",Strings:"strings",
      Bass:"bass",Guitar:"guitar",Organ:"organ","Electric Piano":"piano",
      "Acoustic Piano":"piano",Synth:"synth","Pads & Choir":"pad",
      Mallets:"mallet","Drums & Percussion":"drums"})[item.category]||"piano"});
   window.RD2000SelectTab?.("compose");
  };
  card.appendChild(extra);
 }
 return card;
}
function fillList(kind,items,limit,root,more){
 root.textContent="";
 const ordered=items.slice().sort((a,b)=>Number(b.favorite)-Number(a.favorite)||
  (kind==="program"?a.index-b.index: 
   String(a.number).localeCompare(String(b.number),undefined,{numeric:true})||
   a.name.localeCompare(b.name)));
 const frag=document.createDocumentFragment();
 for(const item of ordered.slice(0,limit))frag.appendChild(card(item));
 root.appendChild(frag);
 more.hidden=items.length<=limit;
 more.textContent="Show more "+(kind==="program"?"Programs":"Tones")+" ("+Math.min(limit,items.length)+"/"+items.length+")";
}
function renderSection(kind,items,limit){
 const group=$(kind+"Section");
 group.hidden=!items.length;
 $(kind+"Count").textContent=items.length;
 fillList(kind,items,limit,$(kind+"List"),$(kind+"More"));
}
// Keep disclosure and paging state through searches and catalog refreshes.
const expanded=new Set(),limits=new Map();
function renderBrowse(items){
 const root=$("browse");
 root.textContent="";
 if(query.trim())return;
 for(const name of CATS){
  const matches=items.filter(item=>item.category===name);
  if(!matches.length)continue;
  const group=el("details","so-category"),title=el("summary","",name);
  title.appendChild(el("span","",matches.length));
  group.appendChild(title);
  function populate(){
   if(group.childElementCount>1)return;
   for(const kind of ["program","tone"]){
    const subset=matches.filter(item=>item.kind===kind);
    if(!subset.length)continue;
    const list=el("div","so-list"),more=el("button","so-more");
    const key=name+kind;
    const draw=()=>fillList(kind,subset,limits.get(key)||36,list,more);
    more.type="button";
    more.onclick=()=>{limits.set(key,(limits.get(key)||36)+60);draw()};
    group.append(list,more);
    draw();
   }
  }
  group.open=expanded.has(name);
  if(group.open)populate();
  group.ontoggle=()=>{
   if(!group.isConnected)return;
   if(group.open){expanded.add(name);populate()}
   else expanded.delete(name);
  };
  root.appendChild(group);
 }
}
function render(){
 if(!$("programList"))return;
 const filtered=filterResults();
 const p=filtered.filter(x=>x.kind==="program"),t=filtered.filter(x=>x.kind==="tone");
 $("count").textContent=filtered.length+" matching sounds · "+p.length+" Programs · "+t.length+" Tones";
 $("toneCoverage").textContent=tones().length>=1000?
  "Native Roland Tone catalog indexed and available offline.":"Native Tone index: "+tones().length+
   " sounds. Index Roland's full factory Sound List for comprehensive search.";
 $("toneQuickActions").hidden=scope==="program"||tones().length>=1000;
 $("empty").hidden=filtered.length>0;
 renderBrowse(filtered);
 renderSection("program",query.trim()?p:[],pageProgram);
 renderSection("tone",query.trim()?t:[],pageTone);
}
function refresh(){rebuild();render()}
function toneToolsSetup(){
 const t=$("toneAdvanced"),channel=$("toneChannelHolder");
 const index=document.getElementById("to-indexBar");
 const status=document.getElementById("to-status");
 const error=document.getElementById("to-error");
 const coverage=document.getElementById("to-coverage");
 const midi=document.querySelector("#tonePane .to-channel");
 const info=document.getElementById("to-applyInfo");
 if(index)t.appendChild(index);
 if(status)$("toneFeedback").appendChild(status);
 if(error)$("toneFeedback").appendChild(error);
 if(midi)document.getElementById("co-settings").appendChild(midi);
 if(info)channel.appendChild(info);
 if(coverage)coverage.hidden=true;
}
function programToolsSetup(){
 const root=$("programAdvanced");
 const channel=document.getElementById("programChannelRow");
 const pending=document.getElementById("pendingBox");
 if(pending)$("pendingHolder").appendChild(pending);
 if(channel)document.getElementById("co-settings").appendChild(channel);
 for(const [id,origin] of [["export","export"],["import","import"],["reset","reset"]]){
  $(id).onclick=()=>document.getElementById(origin)?.click();
 }
}
function init(){
 storageLoad();
 loadProgramDefaults();
 categories($("category"));
 categories($("toneCategory"));
 categories(document.getElementById("editSoundCategory"));
 programToolsSetup();toneToolsSetup();
 refresh();
 $("query").oninput=()=>{query=$("query").value;pageProgram=36;pageTone=36;render()};
 $("clear").onclick=()=>{$("query").value="";query="";pageProgram=36;pageTone=36;render();$("query").focus()};
 $("category").onchange=()=>{
  category=$("category").value;
  if(category)expanded.add(category);
  pageProgram=36;pageTone=36;render();
 };
 $("favoritesOnly").onclick=()=>{
  favoritesOnly=!favoritesOnly;
  $("favoritesOnly").setAttribute("aria-pressed",String(favoritesOnly));
  $("favoritesOnly").textContent=favoritesOnly?"★":"☆";
  render();
 };
 $("scope").onchange=()=>scopeSet($("scope").value);
 $("programMore").onclick=()=>{pageProgram+=60;render()};
 $("toneMore").onclick=()=>{pageTone+=60;render()};
 $("toneSave").onclick=saveTone;
 $("toneClose").onclick=closeEditor;
 $("toneEditor").onclick=e=>{if(e.target===$("toneEditor"))closeEditor()};
 $("toneFavorite").onchange=()=>{};
 $("refresh").onclick=()=>{
  programAPI()?.refresh();toneAPI()?.refresh();refresh();
  status("Sounds index refreshed from the Program cache and Roland Tone catalog.");
 };
 $("indexAll").onclick=()=>document.getElementById("to-autoIndex")?.click();
 $("importAll").onclick=()=>document.getElementById("to-importBtn")?.click();
 // The old program-name cache and tone favorites remain the authority; the
 // unified index mirrors them and stores only user categorization separately.
 window.addEventListener("storage",e=>{
  if(["rd2000_catalog_v1","rd2000_native_tone_index_v1",
      "rd2000_tone_favorites_v1",META_KEY].includes(e.key)){
   storageLoad();refresh();
  }
 });
 scopeSet("both");
}
window.RD2000SoundsAPI=Object.freeze({refresh,getCategory,setCategory,
 list:()=>index.slice(),filter:()=>scope,selectScope:scopeSet});
init();
})();