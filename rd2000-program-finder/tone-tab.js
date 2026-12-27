/* RD-2000 Tones tab: a native sound browser sharing the main Bluetooth bridge.
   Browsing, searching, favoriting, and PDF indexing never send MIDI.
   Explicit Select sends Roland Tone Bank Select to the chosen receive channel. */
(function(){
"use strict";
const n=window.RD2000NativeSounds,bridge=window.RD2000Bridge,$=id=>document.getElementById("to-"+id);
const FAV="rd2000_tone_favorites_v1",CHANNEL="rd2000_tone_channel_v1";
const SOURCE_URL="https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf";
let favorite=new Set(),toneSelection=null,shown=0,lastList=[],loading=false,allowTemporaryChanges=false,active=false,autoAttempted=false;
const normalize=val=>String(val||"").trim().toLowerCase().replace(/[^a-z0-9]+/g," ");
const toneKey=t=>[t.msb,t.lsb,t.pc].join(":");
function loadState(){
 const selector=$("channel");
 if(selector&&!selector.children.length){
  for(let channel=1;channel<=15;channel++){
   const option=document.createElement("option");option.value=String(channel);option.textContent="Ch "+channel;
   selector.appendChild(option);
  }
  selector.value="1";
 }
 try{
  favorite=new Set(JSON.parse(localStorage.getItem(FAV)||"[]"));
  const channel=Number(localStorage.getItem(CHANNEL));
  if(Number.isInteger(channel)&&channel>=1&&channel<=15)$("channel").value=String(channel);
 }catch(e){}
}
function persistFavorites(){
 try{localStorage.setItem(FAV,JSON.stringify([...favorite]))}catch(e){error("Couldn't save favorites in browser storage.")}
 window.RD2000SoundsAPI?.refresh?.();
}
function error(message){
 $("error").textContent=message||"";$("error").hidden=!message;
}
function status(message){
 $("status").textContent=message||"";$("status").hidden=!message;
}
function sources(){
 const tones=n?.all()||[];
 const isComplete=tones.length>=1000;
 $("count").textContent=tones.length+" Roland Tones indexed";
 $("coverage").textContent=isComplete?
  "Full original RD-2000 factory Tone catalog indexed locally.":
  "Starter catalog only ("+tones.length+" entries). Index Roland's official PDF to browse the complete factory catalog.";
 $("indexBar").hidden=isComplete;
 return tones;
}
function render(fresh=true){
 if(!n){error("Roland Tone index is unavailable. Reload this page.");return}
 const tones=sources(),q=normalize($("search").value),fam=$("family").value,onlyFavorite=$("favoritesOnly").checked;
 const sort=$("sort").value;
 const matches=tones.filter(t=>{
  if(fam&&String(t.family||"other")!==fam)return false;
  if(onlyFavorite&&!favorite.has(toneKey(t)))return false;
  if(!q)return true;
  const indexLabel=(t.code||"")+" "+(t.msb+" "+t.lsb+" "+t.pc);
  const matchText=normalize(t.name+" "+t.family+" "+indexLabel);
  return q.split(/\s+/).every(part=>matchText.includes(part));
 });
 if(sort==="name")matches.sort((a,b)=>a.name.localeCompare(b.name));
 else if(sort==="category")matches.sort((a,b)=>(a.family||"other").localeCompare(b.family||"other")||
  (a.code||"").localeCompare(b.code||"")||a.name.localeCompare(b.name));
 else matches.sort((a,b)=>(a.code||"99999").localeCompare(b.code||"99999")||
  a.msb-b.msb||a.lsb-b.lsb||a.pc-b.pc);
 lastList=matches;
 $("resultCount").textContent=matches.length+" matching sounds";
 if(fresh){shown=0;$("results").textContent=""}
 const page=matches.slice(shown,shown+60),fragment=document.createDocumentFragment();
 for(const tone of page){
  const id=toneKey(tone),selected=toneSelection===id;
  const card=document.createElement("div");card.className="to-card"+(selected?" selected":"");
  const main=document.createElement("div");main.className="to-row";
  const desc=document.createElement("div");desc.className="to-desc";
  const heading=document.createElement("strong");heading.textContent=tone.name;
  const sub=document.createElement("small");
  sub.textContent=(tone.code?tone.code+" · ":"")+String(tone.family||"other")+" · MIDI "+tone.msb+"/"+tone.lsb+"/"+tone.pc;
  desc.appendChild(heading);desc.appendChild(sub);
  const star=document.createElement("button");star.type="button";star.className="to-star";
  star.textContent=favorite.has(id)?"★":"☆";star.setAttribute("aria-label",(favorite.has(id)?"Remove favorite ":"Favorite ")+tone.name);
  star.onclick=()=>{if(favorite.has(id))favorite.delete(id);else favorite.add(id);persistFavorites();render()};
  main.appendChild(desc);main.appendChild(star);card.appendChild(main);
  const actions=document.createElement("div");actions.className="to-actions";
  const select=document.createElement("button");select.type="button";
  select.textContent=selected?"✓ Selected":"Select on RD-2000";
  select.onclick=()=>selectTone(tone);
  const compose=document.createElement("button");compose.type="button";
  compose.textContent="Use in Compose";compose.onclick=()=>{
   const api=window.RD2000ComposerAPI;
   const response=api?.chooseTone?.(tone);
   if(response===false){status("Open Compose with AI and create a melodic part to assign this Tone.");return}
   if(typeof window.RD2000SelectTab==="function")window.RD2000SelectTab("compose");
  };
  actions.appendChild(select);actions.appendChild(compose);card.appendChild(actions);fragment.appendChild(card);
 }
 $("results").appendChild(fragment);
 shown+=page.length;
 $("more").hidden=shown>=matches.length;
 $("more").textContent="Show 60 more ("+shown+" of "+matches.length+")";
}
function categories(){
 const old=$("family").value;
 const families=[...new Set((n?.all()||[]).map(t=>t.family||"other"))].sort();
 const select=$("family");select.textContent="";
 const all=document.createElement("option");all.value="";all.textContent="All tone families";
 select.appendChild(all);
 for(const family of families){
  const opt=document.createElement("option");opt.value=family;
  opt.textContent=family[0].toUpperCase()+family.slice(1);
  select.appendChild(opt);
 }
 select.value=families.includes(old)?old:"";
}
function shortMidi(bytes){
 const ms=Math.floor(performance.now())%8192;
 return Uint8Array.from([0x80|((ms>>7)&63),0x80|(ms&127),...bytes]);
}
async function writeMessage(bytes){
 await bridge.write(shortMidi(bytes));
}
async function selectTone(tone,preview=false){
 error("");
 if(loading)return;
 if(!bridge?.connected()){error("Connect the MD-BT01 at the top of the Controller first.");return}
 const chan=Number($("channel").value);
 if(chan<1||chan>15){error("Choose a MIDI receive channel from 1–15.");return}
 if(!allowTemporaryChanges){
  const ok=confirm("Select "+tone.name+" on RD-2000 MIDI channel "+chan+"?"+
    "\n\nThis sends Roland native bank and Program Change messages to the selected receive part. It can change unsaved temporary Tone settings. It does not WRITE or overwrite saved Programs."+
    "\n\nEnsure that the Roland PART SW/receive channel is enabled. Save any unsaved keyboard changes first.");
  if(!ok)return;
  allowTemporaryChanges=true;
 }
 if(!bridge.acquire(false)){error("MIDI is busy or a Program rename needs verification. Try again.");return}
 loading=true;$("applyInfo").textContent="";
 try{
  await writeMessage([0xb0+chan-1,0,tone.msb]);
  await writeMessage([0xb0+chan-1,32,tone.lsb]);
  await writeMessage([0xc0+chan-1,tone.pc-1]);
  toneSelection=toneKey(tone);
  $("applyInfo").textContent="Selected "+tone.name+" for channel "+chan+
    ". Play the keyboard on that MIDI part to hear it; actual sound depends on the RD-2000's zone/receive setup.";
  status("");
 }catch(e){error("Could not select "+tone.name+": "+e.message)}
 finally{loading=false;bridge.release();render()}
}
function drawImportStatus(m){
 status(m);sources();categories();render();
}
async function importFile(file){
 if(!file||loading)return;
 loading=true;error("");status("Indexing Roland's factory Tone list locally…");
 $("importBtn").disabled=true;$("autoIndex").disabled=true;
 try{
  const count=await n.importFile(file);
  categories();render();window.RD2000SoundsAPI?.refresh?.();status("Indexed "+count+" native Roland Tones locally. Search by name or category.");
 }catch(e){error("Tone indexing failed: "+e.message);status("")}
 finally{loading=false;$("importBtn").disabled=false;$("autoIndex").disabled=false;$("file").value=""}
}
async function tryAutoIndex(){
 if(loading)return;
 if(navigator.onLine===false){error("Open Bluefy with internet to index the official Roland PDF, or select an already-downloaded copy.");return}
 loading=true;error("");status("Fetching Roland's official Sound List…");
 $("autoIndex").disabled=true;$("importBtn").disabled=true;
 try{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  let response;
  try{response=await fetch(SOURCE_URL,{signal:controller.signal,mode:"cors"})}finally{clearTimeout(timer)}
  if(!response.ok)throw Error("Roland server returned "+response.status);
  const blob=await response.blob();
  const file=new File([blob],"RD-2000_Sound_List.pdf",{type:"application/pdf"});
  const count=await n.importFile(file);
  categories();render();window.RD2000SoundsAPI?.refresh?.();status("Indexed "+count+" native Roland Tones from the official list.");
 }catch(e){
  error("Automatic download unavailable ("+e.message+"). Download Roland's PDF using the link above, then tap Import PDF. Your existing Tone favorites are safe.");
  status("");
 }finally{loading=false;$("autoIndex").disabled=false;$("importBtn").disabled=false}
}
function init(){
 if(!n){error("The native sound catalog failed to load.");return}
 loadState();categories();render();
 $("search").oninput=()=>render();
 $("clear").onclick=()=>{$("search").value="";render();$("search").focus()};
 $("family").onchange=()=>render();
 $("favoritesOnly").onchange=()=>render();
 $("sort").onchange=()=>render();
 $("more").onclick=()=>render(false);
 $("importBtn").onclick=()=>$("file").click();
 $("file").onchange=()=>importFile($("file").files?.[0]);
 $("autoIndex").onclick=tryAutoIndex;
 $("channel").onchange=()=>{
  try{localStorage.setItem(CHANNEL,$("channel").value)}catch(e){}
  toneSelection=null;render();
 };
 $("refresh").onclick=()=>{categories();render();status("Tone index refreshed.")};
 if(bridge)bridge.subscribeConnection(()=>{if(active&&toneSelection)render()});
}
window.RD2000TonesAPI=Object.freeze({
 isBusy:()=>loading,
 activate(){
  active=true;categories();render();
  // On first opening Tones, attempt to index Roland's complete factory list.
  // If CORS blocks remote fetching, user can import the same official PDF.
  if(!window.RDNative&&!autoAttempted&&n?.count()<1000){
   autoAttempted=true;
   tryAutoIndex();
  }
 },
 deactivate(){active=false},
 refresh(){categories();render();window.RD2000SoundsAPI?.refresh?.()},
 select:tone=>selectTone(tone),
 favorites:()=>new Set(favorite),
 toggleFavorite:tone=>{
  const key=toneKey(tone);
  if(favorite.has(key))favorite.delete(key);else favorite.add(key);
  persistFavorites();render();
 },
 getSelectedTone(){return toneSelection}
});
init();
})();