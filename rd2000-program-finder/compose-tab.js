(function(){
"use strict";
const bridge=window.RD2000Bridge;
const $=id=>document.getElementById("co-"+id);
const STORE="rd2000_composer_v1", URL_KEY="rd2000_composer_endpoint_v1";
const PARTS=["drums","bass","piano","guitar","organ","strings","brass","sax","flute","synth","pad","mallet","lead"];
const channelsDefault={drums:10,bass:2,piano:1,guitar:3,organ:4,strings:5,brass:6,sax:7,flute:8,synth:9,pad:11,mallet:12,lead:13};
const gmPrograms={piano:0,bass:32,guitar:25,organ:19,strings:48,drums:0,brass:56,sax:65,flute:73,synth:80,pad:88,mallet:11,lead:80};
const native=window.RD2000NativeSounds;let toneOverrides={},confirmedPatchSetup="",stagedTone=null;
let composition=null,chat=[],requesting=false,running=null,stopPromise=null,io=Promise.resolve();
let speech=null,micStream=null,recorder=null,chunks=[],listening=false,endpoint="",secret="",browserSpeechBlocked=false,recordingBlocked=false,dictationHint="";
let scroller=null,nativeAIConfigured=false,nativeAILabel="AI";
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function line(role,text){const s=String(text||"");chat.push({role,text:s});if(chat.length>36)chat=chat.slice(-36);displayMessage(role,s);persist()}
function displayMessage(role,s){
 const el=document.createElement("div");el.className="co-bubble "+(role==="user"?"co-user":"co-assistant");
 el.textContent=s;el.setAttribute("role","article");$("messages").appendChild(el);
 $("messages").scrollTop=$("messages").scrollHeight;
}
let pieces=[],patternChoice=null,stylePrompt="",prepared="",preparing=false;
function snapshot(){
 return {chat:chat.slice(-24),composition,toneOverrides:{...toneOverrides},patternChoice,stylePrompt};
}
function saveState(state,others){
 try{localStorage.setItem(STORE,JSON.stringify({...state,pieces:others}));return true}
 catch{showError("Storage is full. Export a backup or remove a saved piece before switching.");return false}
}
function persist(){return saveState(snapshot(),pieces)}
function hasWork(){return !!composition||chat.some(m=>m.role==="user")}
function loadPiece(state){
 composition=state?.composition?normalize(state.composition):null;
 chat=(state?.chat||[]).filter(m=>["user","assistant"].includes(m.role)&&typeof m.text==="string").slice(-24);
 toneOverrides={...state?.toneOverrides};patternChoice=state?.patternChoice??null;
 stylePrompt=state?.stylePrompt||chat.find(m=>m.role==="user")?.text||"";
 stagedTone=null;confirmedPatchSetup="";prepared="";
 $("input").value="";$("messages").replaceChildren();$("loop").checked=false;
 $("voiceList").replaceChildren();$("voicePlan").open=false;$("examples").open=false;
 $("title").textContent="";$("description").textContent="";
 if(!chat.length)displayMessage("assistant","New piece. Describe the style, instruments and tempo, or tap Speak.");
 chat.forEach(m=>displayMessage(m.role,m.text));
 displayComposition();playingUI();showError("");
}
function pieceName(piece){
 return piece.composition?.title||piece.chat.find(m=>m.role==="user")?.text.slice(0,55)||"Untitled piece";
}
async function switchPiece(index=-1){
 if(requesting||listening||finishing||preparing)return false;
 if($("input").value.trim()&&!confirm("Discard the unsent draft and switch pieces?"))return false;
 if(index<0&&hasWork()&&!confirm("Save this session in My pieces and start a new piece?"))return false;
 await stopPlayback();
 const next=pieces[index]||{composition:null,chat:[]};
 const others=pieces.filter((_,i)=>i!==index);
 if(hasWork())others.unshift({...snapshot(),savedAt:Date.now()});
 if(!saveState(next,others))return false;
 pieces=others;loadPiece(next);$("library").close();$("input").focus();
 return true;
}
function showPieces(){
 const list=$("saved");list.replaceChildren();
 const current=document.createElement("p");
 current.textContent="Current · "+(hasWork()?pieceName(snapshot()):"New piece");
 list.append(current);
 if(!pieces.length)list.append("Start a new piece to keep this one here.");
 pieces.forEach((piece,index)=>{
  const row=document.createElement("div"),open=document.createElement("button"),del=document.createElement("button");
  open.textContent=pieceName(piece);
  const note=document.createElement("small");
  note.textContent=[piece.composition?.bpm?piece.composition.bpm+" BPM":"Chat",new Date(piece.savedAt).toLocaleString()].join(" · ");
  open.append(note);open.onclick=()=>switchPiece(index);
  del.textContent="Delete";del.setAttribute("aria-label","Delete "+pieceName(piece));
  del.onclick=()=>{
   if(!confirm("Delete “"+pieceName(piece)+"” and its messages?"))return;
   const next=pieces.filter((_,i)=>i!==index);
   if(!saveState(snapshot(),next)){$("library").close();return}
   pieces=next;showPieces();
  };
  row.append(open,del);list.append(row);
 });
 if(!$("library").open)$("library").showModal();
}
function showError(message){
 const el=$("error");el.textContent=message||"";el.hidden=!message;
}
async function refreshNativeAI(){
 if(!window.RDNative)return;
 try{const state=await window.RDNative.call('aiStatus');nativeAIConfigured=!!state.configured;nativeAILabel=state.label||'AI';showComposerMode()}catch(e){showError(e.message)}
}
function showComposerMode(){
 if(window.RDNative){
  $("aiMode").textContent=nativeAIConfigured?nativeAILabel+" configured":"Offline composer";
  $("aiSetupHint").textContent="Use AI settings to connect your OpenAI account. Speak a prompt, review it, then tap Send.";
  return;
 }
 const b=$("aiMode");b.textContent=endpoint&&secret?"AI backend configured · verify on first request":"Offline composer · AI setup available";
 $("aiSetupHint").textContent=endpoint? (secret?"Backend details saved. Send a request to test connectivity; your OpenAI key stays on the server.":"Enter your access token to enable OpenAI chat and voice transcription."):
 "Runs local musical templates until a secure OpenAI backend is connected.";
}
function selectedChannels(){
 const out={};
 for(const part of PARTS){
  const field=$("channel-"+part);
  if(!field){out[part]=channelsDefault[part];continue}
  const val=Number(field.value);
  out[part]=Number.isInteger(val)&&val>=1&&val<=15?val:channelsDefault[part];
 }
 return out;
}
function safeNote(n){return Number.isInteger(n)&&n>=0&&n<=127}
function normalize(raw){
 if(!raw||typeof raw!=="object")throw Error("Composer returned no MIDI arrangement.");
 const bpm=Number(raw.bpm),bars=Number(raw.bars);
 if(!Number.isInteger(bpm)||bpm<5||bpm>300)throw Error("Tempo must be 5–300 BPM.");
 if(!Number.isInteger(bars)||bars<1||bars>32)throw Error("Arrangement must be 1–32 bars.");
 const meter=raw.meter;
 if(!Array.isArray(meter)||meter.length!==2||!Number.isInteger(meter[0])||meter[0]<2||meter[0]>12||![4,8,16].includes(meter[1]))throw Error("Unsupported time signature.");
 const loopBars=Number(raw.loopBars||bars);
 if(!Number.isInteger(loopBars)||loopBars<1||loopBars>bars||bars%loopBars!==0)throw Error("The repeating phrase must divide the total bars.");
 if(!Array.isArray(raw.tracks)||raw.tracks.length===0||raw.tracks.length>8)throw Error("Composition needs 1–8 instrument tracks.");
 const seen=new Set(),channels=selectedChannels(),end=loopBars*meter[0];
 const tracks=raw.tracks.map(tr=>{
  if(!tr||!PARTS.includes(tr.id)||seen.has(tr.id))throw Error("Unknown or duplicate MIDI part.");
  seen.add(tr.id);
  if(!Array.isArray(tr.events)||tr.events.length>800)throw Error("Track exceeds 800 events.");
  const events=tr.events.map(note=>{
   const beat=Number(note.beat),duration=Number(note.duration),pitch=Number(note.note),velocity=Number(note.velocity);
   if(!Number.isFinite(beat)||beat<0||beat>=end||!Number.isFinite(duration)||duration<=0||duration>meter[0]*2||
      !safeNote(pitch)||!Number.isInteger(velocity)||velocity<1||velocity>127)
    throw Error("Invalid MIDI note, duration, or velocity.");
   return {beat:Math.round(beat*960)/960,duration:Math.round(Math.min(duration,end-beat)*960)/960,note:pitch,velocity};
  });
  return {id:tr.id,tone:String(tr.tone||tr.instrument||tr.id).slice(0,60),channel:channels[tr.id],program:gmPrograms[tr.id],events};
 });
 if(tracks.reduce((n,t)=>n+t.events.length,0)*bars/loopBars>6000)throw Error("Arrangement is too large to send safely over Bluetooth.");
 return {title:String(raw.title||"New composition").slice(0,75),bpm,bars,meter,loopBars,
  style:String(raw.style||"custom").slice(0,40),key:String(raw.key||"C").slice(0,2),swing:clamp(Number(raw.swing)||0.5,0.5,0.75),tracks};
}
function displayComposition(){
 const c=composition;
 $("preview").hidden=!c;
 if(!c)return;
 $("title").textContent=c.title;
 $("description").textContent=c.bars+" bars · "+c.meter.join("/")+" · "+c.bpm+" BPM · "+c.style+
  " · "+c.tracks.map(t=>t.tone||t.id).join(", ");
 renderPattern();renderVoicePlan();
 playingUI();
 $("exportMidi").disabled=false;
 $("loop").disabled=false;
}
function meterFrom(text,old){
 let m=text.match(/(?:^|\s)(\d{1,2})\s*\/\s*(4|8|16)(?:\s|$)/);
 if(m)return [Number(m[1]),Number(m[2])];
 if(/(?:four.by.four|4\s*by\s*4|four four)/i.test(text))return [4,4];
 if(/\b(waltz|three four)\b/i.test(text))return [3,4];
 if(/(?:six.eight|six by eight)/i.test(text))return [6,8];
 return old||[4,4];
}
function determineKey(t,old){
 const m=t.match(/\b(?:key of|in key of|in)\s+([a-g])(#|b)?\s*(?:major|minor)?\b/i);
 return m?(m[1]+(m[2]||"")).toUpperCase():old||"C";
}
function parseLocal(text){
 const t=text.toLowerCase();
 // A fresh composition request starts with its own instruments and defaults;
 // follow-up edits ("add bass", "make it slower") retain the previous score.
 const fresh=freshRequest(text);
 const old=fresh?null:composition,meter=meterFrom(t,old?.meter);
 const bpmMatch=t.match(/\b(\d{2,3})\s*(?:bpm|beats per minute)\b/)||t.match(/\b(?:tempo|at)\s+(\d{2,3})\b/);
 let bpm=bpmMatch?Number(bpmMatch[1]):old?.bpm||95;
 if(/\bslower\b/.test(t)&&!bpmMatch)bpm-=10;
 if(/\bfaster\b/.test(t)&&!bpmMatch)bpm+=10;
 bpm=clamp(bpm,5,300);
 let barMatch=t.match(/\b(\d{1,2})\s*[- ]?\s*bars?\b/);
 let bars=barMatch?clamp(Number(barMatch[1]),1,32):old?.bars||(/blues/.test(t)?12:4);
 let style=(t.match(/\b(bossa(?: ?nova)?|salsa|samba|mambo|blues|shuffle|swing|jazz|funk|rock|latin|reggae|hip.?hop|pop|waltz)\b/)||[])[1]||old?.style||"blues";
 if(style==="shuffle")style="blues";
 let key=determineKey(t,old?.key);
 let swing=/straight|no swing/.test(t)?0.5:/shuffle|swing|swung/.test(t)?0.65:old?.swing??(style==="blues"||style==="jazz"?0.60:0.5);
 let ids;
 if(old&&/\b(add|remove|mute|unmute)\b/.test(t)){
  ids=old.tracks.map(x=>x.id);
  for(const part of PARTS){
   if(new RegExp("\\b(?:remove|mute|without|no)\\s+(?:the\\s+)?"+part+"\\b").test(t))ids=ids.filter(x=>x!==part);
   if(new RegExp("\\b(?:add|unmute|include)\\s+(?:the\\s+)?"+part+"\\b").test(t)&&!ids.includes(part))ids.push(part);
  }
 }else if(/(?:only drums|drums only|just drums|drum(?:s)? (?:groove|beat|rhythm) only)/.test(t))ids=["drums"];
 else if(/(?:full band|whole band|with piano|piano and bass)/.test(t))ids=["drums","bass","piano"];
 else if(/\bdrums\b/.test(t)&&!/\bbass\b|\bpiano\b/.test(t))ids=["drums"];
 else if(/\bbass\b/.test(t)&&!/\bdrum|\bpiano\b/.test(t))ids=["bass"];
 else if(/\bpiano\b/.test(t)&&!/\bdrum|\bbass\b/.test(t))ids=["piano"];
 else if(/\b(?:guitar|nylon str|steel string|classical guitar)\b/.test(t)&&
  !/\b(?:drums|bass|piano)\b/.test(t))ids=["guitar"];
 else if(/\borgan\b/.test(t)&&!/\b(?:drums|bass|piano|guitar)\b/.test(t))ids=["organ"];
 else if(/\b(?:strings|violin|viola|cello)\b/.test(t)&&!/\b(?:drums|bass|piano|guitar)\b/.test(t))ids=["strings"];
 else ids=old?old.tracks.map(x=>x.id):["drums","bass","piano"];
 const specific=[["brass",/\b(trumpet|trombone|tuba|brass|french horn)\b/],["sax",/\b(sax|saxophone)\b/],["flute",/\b(flute|recorder)\b/],["synth",/\b(synth|synthesizer)\b/],["pad",/\b(pad|choir)\b/],["mallet",/\b(marimba|vibraphone|xylophone|glockenspiel|mallet)\b/]];
 const wanted=specific.filter(x=>x[1].test(t)).map(x=>x[0]);
 if(wanted.length){
  if(/\bsolo\b/.test(t))ids=wanted.slice();
  else{
   if(!/\b(drums|bass|piano|guitar|organ|strings)\b/.test(t))ids=[];
   ids=[...new Set(ids.concat(wanted))].slice(0,8);
  }
 }
 if(/\b(?:no|without|remove|mute)\s+(?:the\s+)?drums?\b/.test(t))ids=ids.filter(id=>id!=="drums");
 if(!ids.length)ids=["drums"];
 return {bpm,bars,meter,style,swing,ids,key};
}
const keys={C:0,"C#":1,DB:1,D:2,"D#":3,EB:3,E:4,F:5,"F#":6,GB:6,G:7,"G#":8,AB:8,A:9,"A#":10,BB:10,B:11};
function offlineBuild(text){
 const requestedText=text.toLowerCase();
 const opt=parseLocal(text),{bpm,bars,meter,style,swing,ids,key}=opt;
 const stepPerBar=meter[0],root=48+(keys[key]??0);
 const is6=meter[1]===8&&meter[0]===6;
 let snare=[1,3],kick=[0,2],hats=0.5;
 if(is6){snare=[3];kick=[0,4.5];hats=1}
 if(style==="funk")kick=is6?[0,3]:[0,1.5,2.75];
 if(style==="rock")kick=is6?[0,3]:[0,2];
 if(style==="jazz")kick=is6?[0,3]:[0,2.5];
 if(/snare (?:on )?(?:beat )?(?:four|4|fourth)(?:\s|$)/.test(text.toLowerCase()))snare=[3];
 if(/snare (?:on )?(?:beat )?(?:two|2)(?: and | & )(?:four|4)/.test(text.toLowerCase()))snare=[1,3];
 if(/(?:kick (?:on )?every beat|four on the floor)/.test(text.toLowerCase()))kick=Array.from({length:stepPerBar},(_,i)=>i);
 const notesFor=Object.fromEntries(PARTS.map(p=>[p,[]]));
 const add=(part,beat,note,duration,velocity)=>{
  if(beat>=0&&beat<bars*stepPerBar)notesFor[part].push({beat,note,duration,velocity});
 };
 const roots=bars===12&&meter[0]===4?[0,0,0,0,5,5,0,0,7,5,0,7]:null;
 for(let bar=0;bar<bars;bar++){
  const b=bar*stepPerBar,off=roots?roots[bar]:([0,0,5,0][bar%4]);
  for(const x of kick)add("drums",b+x,36,0.18,bar%4===0?105:96);
  for(const x of snare)if(x<stepPerBar)add("drums",b+x,38,0.18,100);
  for(let x=0;x<stepPerBar;x+=hats)add("drums",b+x,style==="jazz"?51:42,0.11,x%1===0?73:53);
  for(let x=0;x<stepPerBar;x+=(is6?1:1)){
   const v=(x%4===0?0:x%4===1?4:x%4===2?7:10);
   add("bass",b+x,root+off+v,Math.min(is6?.75:.85,stepPerBar-x),x===0?96:77);
  }
  const chord=[root+off+12,root+off+16,root+off+19,root+off+22];
  for(const x of (is6?[0,3]:[0,2.5])){
   for(let n=0;n<chord.length;n++){
    add("piano",b+x,chord[n],x===0?0.8:0.55,60+(n%2)*7);
    add("guitar",b+x,chord[n]-12,0.22,68);
    add("organ",b+x,chord[n]-12,1.5,54);
    add("strings",b+x,chord[n]-12,1.75,46);
   }
  }
  for(const part of ["brass","sax","flute","synth","pad","mallet","lead"]){
   for(const x of (is6?[0,3]:[0,2])){
    add(part,b+x,root+off+12+(bar%2?7:0),Math.min(is6?1.3:1.5,stepPerBar-x),78);
   }
  }
 }
 const tracks=ids.map(id=>{
  const explicit={brass:/(trombone|trumpet|french horn|tuba)/,sax:/(soprano sax|alto sax|tenor sax|baritone sax|saxophone)/,
   flute:/(piccolo|flute|recorder)/,guitar:/(nylon guitar|classical guitar|electric guitar|acoustic guitar|steel guitar)/,
   bass:/(upright bass|acoustic bass|fretless bass|electric bass|synth bass)/,
   piano:/(concert grand|upright piano|grand piano|electric piano)/,
   organ:/(hammond|tonewheel|church organ|pipe organ)/,
   strings:/(violin|viola|cello|string orchestra)/,
   mallet:/(marimba|vibraphone|glockenspiel|xylophone)/,
   synth:/(analog synth|synth lead)/,pad:/(string pad|choir pad)/};
  const tone=explicit[id]?.exec(requestedText)?.[0]||id;
  return {id,tone,events:notesFor[id],channel:channelsDefault[id],program:gmPrograms[id]};
 });
 const title=(style==="blues"?bars+"-Bar Blues":style[0].toUpperCase()+style.slice(1)+" Groove")+" · "+bpm+" BPM";
 return normalize({title,bpm,meter,bars,loopBars:bars,style,key,swing,tracks});
}
function beatsInBar(c){return c.meter[0]}
function beatMs(c){return (60000/c.bpm)*(4/c.meter[1])}
function timeline(c){
 const events=[],barBeats=beatsInBar(c),loop=c.loopBars*barBeats;
 const repeats=c.bars/c.loopBars;
 const shift=b=>{
  const frac=b-Math.floor(b);
  return Math.abs(frac-0.5)<0.015?(c.swing-0.5)*0.66:b*0; // numeric beat offset
 };
 for(let j=0;j<repeats;j++)for(const tr of c.tracks)for(const e of tr.events){
  const beat=e.beat+j*loop;
  const warped=beat+shift(beat);
  const start=warped*beatMs(c),end=(warped+e.duration)*beatMs(c);
  events.push({at:start,channel:tr.channel,note:e.note,velocity:e.velocity,on:true});
  events.push({at:end,channel:tr.channel,note:e.note,velocity:0,on:false});
 }
 events.sort((a,b)=>a.at-b.at||Number(a.on)-Number(b.on));
 return {events,end:c.bars*barBeats*beatMs(c)};
}
function shortBytes(data){
 const ms=Math.floor(performance.now())%8192;
 return Uint8Array.from([0x80|((ms>>7)&0x3f),0x80|(ms&0x7f),...data]);
}
function sendShort(data){
 if(data.length>3||data.some(v=>v<0||v>255))throw Error("Invalid short MIDI message");
 io=io.catch(()=>{}).then(()=>bridge.write(shortBytes(data)));
 return io;
}
function sendEvent(e){
 const status=(e.on?0x90:0x80)+e.channel-1;
 return sendShort([status,e.note,e.on?e.velocity:0]);
}

function drumKit(style){
 const jazz=/jazz|swing|blues|shuffle/.test(style);
 const funk=/funk|electro|hip.?hop|analog/.test(style);
 return jazz?{name:"Roland GM2 Jazz Kit",msb:84,lsb:8,pc:87}:
  funk?{name:"Roland GM2 Analog Kit",msb:84,lsb:8,pc:86}:
  {name:"Roland GM2 Standard Kit",msb:84,lsb:8,pc:82};
}
function hardwarePattern(){
 if(!composition||$("rhythm").hidden)return null;
 return window.RD2000_RHYTHMS[Number($("pattern").value)]||null;
}
function renderPattern(){
 const c=composition,field=$("pattern");
 const drums=c.tracks.some(t=>t.id==="drums");
 let stars=[];
 try{stars=JSON.parse(localStorage.getItem("rd2000_rhythm_favorites_v1")||"[]")}catch{}
 const match=text=>window.RD2000MatchRhythms(text,c.bpm,c.meter,Array.isArray(stars)?stars:[]);
 let matches=match(stylePrompt);
 if(!matches.length&&drums&&(!stylePrompt||c.style!=="blues"))matches=match(c.style);
 if(!drums&&!/\b(groove|beat|rhythm|percussion|drums|accompaniment|backing|bossa|bossanova)\b/i.test(stylePrompt))matches=[];
 if(/\b(no|without|remove|mute)\s+(the\s+)?(drums?|rhythm|beat)\b/i.test(stylePrompt))matches=[];
 field.replaceChildren();
 for(const r of matches)field.add(new Option("RD-2000 · "+r.number+" "+r.name,String(r.number)));
 field.add(new Option(drums?"Composed MIDI drums":"No rhythm","midi"));
 if(patternChoice!==null&&[...field.options].some(o=>o.value===String(patternChoice)))field.value=String(patternChoice);
 $("rhythm").hidden=!matches.length;
 const r=hardwarePattern();
 $("prepare").hidden=!r;
 $("patternHint").textContent=r?r.kit+" · "+c.bpm+" BPM. Start and stop the rhythm on the piano. App playback skips MIDI drums. MIDI export includes the composed track.":"Use the arrangement as written.";
}
async function prepareRhythm(){
 const r=hardwarePattern();
 if(!r||running||preparing||requesting||listening||finishing)return;
 if(!bridge.connected()){showError("Connect the piano in Settings → Bluetooth MIDI.");return}
 if(!confirm("Set "+r.name+" at "+composition.bpm+" BPM on the RD-2000? This changes temporary settings. Stop any playing rhythm first."))return;
 preparing=true;prepared="";playingUI();micUI();showError("");
 try{
  if(!await window.RD2000RhythmsAPI.preparePattern(r.number,composition.bpm))throw Error("Setup was cancelled or not verified. Check pattern and tempo on the RD-2000 before playing.");
  prepared=r.number+":"+composition.bpm;
  $("patternHint").textContent=r.name+" verified at "+composition.bpm+" BPM. For sync, tap Follow piano before starting the rhythm. Stop the rhythm on the piano.";
 }catch(e){showError(e.message)}
 finally{preparing=false;playingUI();micUI()}
}
function choicesFor(t,c){
 // A Program changes every zone, so never recall multiple Programs or reset
 // an already prepared rhythm under the user's hands.
 const allowProgram=t.id!=="drums"&&c.tracks.filter(x=>x.id!=="drums").length===1&&!hardwarePattern();
 const matches=native?.voiceMatches(t.tone||t.id,t.id,allowProgram)||[];
 const choices=[];
 for(const {item,program,favorite} of matches){
  const id=program?"program:"+item.index:"native:"+[item.msb,item.lsb,item.pc].join(":");
  if(choices.length>=16&&id!==toneOverrides[t.id])continue;
  const name=(favorite?"★ ":"")+(program?"Program "+window.RD2000ProgramsAPI.slot(item.index):"Tone")+" · "+item.name;
  choices.push(program?{id,name,kind:"program",program:item}:{id,name,kind:"roland",tone:item});
 }
 if(t.id==="drums"){
  const kit=drumKit(c.style);
  const id="native:"+[kit.msb,kit.lsb,kit.pc].join(":");
  if(!choices.some(x=>x.id===id))choices.push({id,name:kit.name,kind:"roland",tone:kit});
 }
 choices.push({id:"current",name:"Keep the current RD-2000 voice",kind:"current"});
 choices.push({id:"gm",name:"General MIDI fallback",kind:"gm"});
 return choices;
}
function planVoices(c){
 const mode=$("patchMode").value||"native";
 return c.tracks.map(t=>{
  const opts=choicesFor(t,c);
  const choice=opts.find(o=>o.id===toneOverrides[t.id])||
   (mode==="native"?opts.find(o=>o.kind==="program"||o.kind==="roland"):opts.find(o=>o.id===mode))||
   opts.find(o=>o.kind==="gm");
  return {track:t,choices:opts,choice};
 });
}
function renderVoicePlan(){
 const root=$("voiceList");if(!root)return;
 root.textContent="";
 if(!composition)return;
 const plan=planVoices(composition);
 $("voicePlan").hidden=!!hardwarePattern()&&plan.every(v=>v.track.id==="drums");
 for(const v of plan){
  if(v.track.id==="drums"&&hardwarePattern())continue;
  const box=document.createElement("div");box.className="co-voice";
  const title=document.createElement("strong");title.textContent=
    v.track.id.toUpperCase()+" · "+v.track.tone+" · MIDI ch "+v.track.channel;
  const subtitle=document.createElement("small");
  subtitle.textContent=v.choice?.kind==="program"?"Uses your indexed Program. It recalls the whole keyboard setup.":
   v.choice?.kind==="roland"?"Native Roland bank MSB / LSB / PC: "+
     [v.choice.tone.msb,v.choice.tone.lsb,v.choice.tone.pc].join("/")+".":
   v.choice?.kind==="gm"?"GM fallback requested; keyboard still creates the sound.":
   "Existing Roland part sound; no change sent.";
  const select=document.createElement("select");
  select.setAttribute("aria-label","Sound choice for "+v.track.id);
  for(const choice of v.choices){
   const option=document.createElement("option");
   option.value=choice.id;option.textContent=choice.name;option.selected=choice.id===v.choice.id;
   select.appendChild(option);
  }
  select.value=v.choice.id;
  select.onchange=()=>{
   toneOverrides[v.track.id]=select.value;persist();
   renderVoicePlan();
  };
  box.appendChild(title);box.appendChild(subtitle);box.appendChild(select);
  root.appendChild(box);
 }
}
function findTones(){
 const el=$("toneCount");if(!el)return;
 const n=native?.count()||0;
 el.textContent=n+" native Roland Tones indexed"+(n<1000?" · import the official Sound List to cover the full library":" · full index available");
 const root=$("toneResults");root.textContent="";
 const q=$("toneSearch").value.trim();
 if(!q||!native)return;
 const matches=native.query(q,{kind:"tone",limit:25});
 for(const tone of matches){
  const b=document.createElement("button");b.className="co-toneResult";
  b.textContent=tone.name+" · MSB "+tone.msb+" / LSB "+tone.lsb+" / PC "+tone.pc;
  b.onclick=()=>{
   if(!composition){
    document.getElementById("app-settings").close();window.RD2000SelectTab("compose");
    $("input").value="Compose a "+tone.name+" melody";$("input").focus();return;
   }
   const t=composition.tracks.find(t=>t.id!=="drums");
   if(!t){showError("Compose a melodic instrument part first.");return}
   toneOverrides[t.id]="native:"+tone.msb+":"+tone.lsb+":"+tone.pc;
   persist();renderVoicePlan();$("toneSearch").value="";
   findTones();showError("");
  };
  root.appendChild(b);
 }
}
async function importToneIndex(){
 const file=$("toneFile").files?.[0];if(!file||!native)return;
 try{
  $("toneCount").textContent="Indexing Roland factory tones…";
  const n=await native.importFile(file);
  $("toneSearch").value="";
  findTones();renderVoicePlan();
  line("assistant",n+" Roland native sounds are indexed locally. I’ll search these before any GM fallback.");
 }catch(e){showError("Tone indexing failed: "+e.message);findTones()}
 finally{$("toneFile").value=""}
}
async function sendNativeBank(channel,bank){
 if(channel<1||channel>15)throw Error("Composer MIDI channel must be 1–15.");
 if(!Number.isInteger(bank.msb)||!Number.isInteger(bank.lsb)||!Number.isInteger(bank.pc)||
    bank.pc<1||bank.pc>128)throw Error("Invalid Roland sound bank.");
 const ch=channel-1;
 await sendShort([0xb0|ch,0,bank.msb]);
 await sendShort([0xb0|ch,32,bank.lsb]);
 await sendShort([0xc0|ch,bank.pc-1]);
}
async function sendPatches(c){
 const plan=planVoices(c);
 const requested=plan.filter(x=>x.choice.kind!=="current");
 if(!requested.length)return;
 const signature=JSON.stringify(requested.map(x=>[x.track.id,x.choice.id,x.track.channel]));
 if(confirmedPatchSetup!==signature){
  if(!confirm("Set up "+requested.length+" instrument sound(s) on the RD-2000?"+
   "\n\nYour existing unsaved temporary Program tone settings may change. Your saved Programs will NOT be overwritten. Save keyboard edits before continuing."+
   "\n\nDrum parts require a receiving drum part (typically MIDI channel 10). Press Cancel to keep current sounds.")){
   throw Error("Sound setup canceled; no MIDI playback started.");
  }
  confirmedPatchSetup=signature;
 }
 // One saved Program can be recalled as the base when there is only one
 // melodic instrument, never one Program recall per independent MIDI track.
 const program=plan.find(x=>x.choice.kind==="program");
 if(program){
  const i=program.choice.program.index;
  const ch=Number(document.getElementById("channel")?.value)||16;
  if(ch<1||ch>16)throw Error("Invalid Program Control Channel.");
  const msb=84,lsb=64+Math.floor(i/128),pc=i%128;
  await sendShort([0xb0|ch-1,0,msb]);
  await sendShort([0xb0|ch-1,32,lsb]);
  await sendShort([0xc0|ch-1,pc]);
  await sleep(300);
 }
 for(const entry of plan){
  const {choice,track}=entry;
  if(choice.kind==="current"||choice.kind==="program")continue;
  if(choice.kind==="roland")await sendNativeBank(track.channel,choice.tone);
  else if(choice.kind==="gm"){
   if(track.id==="drums"){
    await sendNativeBank(track.channel,{msb:84,lsb:8,pc:82});
   }else{
    const ch=track.channel-1;
    await sendShort([0xb0|ch,0,121]);await sendShort([0xb0|ch,32,0]);
    await sendShort([0xc0|ch,gmPrograms[track.id]??0]);
   }
  }
 }
}
function playingUI(){
 const active=!!running;
 const pattern=hardwarePattern();
 const onlyPattern=pattern&&composition.tracks.every(t=>t.id==="drums");
 $("prepare").disabled=preparing||active||requesting||listening||finishing;
 $("pattern").disabled=preparing||active;
 $("play").disabled=active||preparing||!composition||!bridge.connected()||!!onlyPattern;
 $("follow").hidden=!pattern||!!onlyPattern||prepared!==pattern.number+":"+composition.bpm;
 $("follow").disabled=$("play").disabled||requesting||listening||finishing;
 $("patchMode").disabled=preparing||active;
 $("stop").disabled=!active;
 $("play").textContent=running?.waiting?"Waiting…":active?"Playing on RD-2000…":"▶ Play on RD-2000";
 $("playStatus").textContent=running?.waiting?"Ready. Start the rhythm on the piano with Clock Out enabled.":running?.follower?"Following piano · Stop on the piano to end both.":active?"Playing MIDI on RD-2000":onlyPattern?"Use the piano’s rhythm transport.":pattern?"Play runs independently. Stop the rhythm on the piano.":!bridge.connected()?"Connect in Settings to play on the piano.":"";
}
async function stopPlayback(){
 if(stopPromise)return stopPromise;
 const s=running;
 if(!s){playingUI();return}
 s.canceled=true;
 s.follower?.cancel();
 if(s.timer!==null)clearTimeout(s.timer);
 running=null;playingUI();
 stopPromise=(async()=>{
  try{
   await io.catch(()=>{});
   if(bridge.connected())for(const k of [...s.active]){
    const [ch,n]=k.split(":").map(Number);
    await sendShort([0x80|((ch-1)&15),n,0]);
   }
   await io.catch(()=>{});
  }catch(e){showError("Unable to release some notes: "+e.message+". Use the keyboard's All Notes Off if needed.")}
  finally{if(window.RDNative)await window.RDNative.call('silencePlayback').catch(()=>{});bridge.release();stopPromise=null;playingUI()}
 })();
 return stopPromise;
}
async function playPlayback(follow=false){
 if(running||preparing||!composition)return;
 if(!bridge.connected()){
  showError("Connect the piano in Settings → Bluetooth MIDI.");return;
 }
 const pattern=hardwarePattern();
 if(pattern&&prepared!==pattern.number+":"+composition.bpm){
  showError("Set the keyboard pattern and tempo first, or select Composed MIDI drums.");return;
 }
 const playable=pattern?{...composition,tracks:composition.tracks.filter(t=>t.id!=="drums")}:composition;
 if(!playable.tracks.length){showError("Use the rhythm start and stop buttons on the piano.");return}
 if(stopPromise)await stopPromise;
 if(!bridge.acquire(false)){
  showError("Bluetooth is busy or a Program rename is pending. Finish that operation before playback.");return;
 }
 showError("");
 const s={canceled:false,timer:null,active:new Set(),position:0,start:0,pass:0};
 running=s;playingUI();
 try{if(window.RDNative)await window.RDNative.call('beginPlayback');await sendPatches(playable)}
 catch(e){showError("Could not select RD-2000 tones: "+e.message);await stopPlayback();return}
 if(s.canceled)return;
 const seq=timeline(playable);s.start=performance.now()+80;
 if(follow&&pattern){
  s.waiting=true;
  let pending=0;
  s.follower=window.RDClock.follow({
   seq,bpm:playable.bpm,loop:()=>$("loop").checked,
   started(){s.waiting=false;playingUI()},
   finish(message){if(message)showError(message);stopPlayback()},
   send(ev){
    if(s.canceled)return;
    if(pending>=32){showError("Bluetooth fell behind. Playback stopped.");stopPlayback();return}
    pending++;
    io=io.then(async()=>{
     if(s.canceled)return;
     const key=ev.channel+":"+ev.note;
     if(ev.on)s.active.add(key);
     await bridge.write(shortBytes([(ev.on?144:128)+ev.channel-1,ev.note,ev.on?ev.velocity:0]));
     if(!ev.on)s.active.delete(key);
    }).catch(e=>{if(!s.canceled){showError("MIDI write failed. "+e.message);stopPlayback()}})
      .finally(()=>{pending--});
   }
  });
  playingUI();return;
 }
 async function tick(){
  if(s.canceled||running!==s)return;
  if(!bridge.connected()){showError("Bluetooth disconnected; playback stopped.");await stopPlayback();return}
  const now=performance.now(),delay=now-s.start;
  if(delay>seq.end+250){
   if($("loop").checked){
    s.pass++;s.position=0;s.start=performance.now()+70;
   }else{await stopPlayback();return}
  }
  if(s.position<seq.events.length){
   const ev=seq.events[s.position],at=s.start+ev.at;
   const ahead=at-performance.now();
   if(ahead>4){
    s.timer=setTimeout(tick,Math.max(1,Math.min(ahead,160)));return;
   }
   if(-ahead>850){
    showError("Bluetooth or browser timing stalled; playback stopped to avoid losing the groove.");
    await stopPlayback();return;
   }
   const k=ev.channel+":"+ev.note;
   try{
    await sendEvent(ev);
    if(ev.on)s.active.add(k);else s.active.delete(k);
    s.position++;
    s.timer=setTimeout(tick,0);
   }catch(e){showError("MIDI write failed: "+e.message);await stopPlayback()}
  }else{
   s.timer=setTimeout(tick,Math.max(10,Math.min(seq.end-(performance.now()-s.start)+10,200)));
  }
 }
 s.timer=setTimeout(tick,80);
}
function midiVariable(n){
 let b=n&127,arr=[];
 while((n>>=7)>0){b<<=8;b|=(n&127)|128}
 while(true){arr.push(b&255);if(b&128)b>>=8;else break}
 return arr;
}
function chunk(bytes){
 const n=bytes.length;return [77,84,114,107,(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255,...bytes];
}
function makeMidi(c){
 const division=480,bpb=division*4/c.meter[1],meta=[];
 const micros=Math.round(60000000/c.bpm);
 meta.push(0,255,81,3,(micros>>>16)&255,(micros>>>8)&255,micros&255);
 const denPow=Math.round(Math.log2(c.meter[1]));
 meta.push(0,255,88,4,c.meter[0],denPow,24,8,0,255,47,0);
 const chunks=[chunk(meta)];
 for(const {track:t,choice} of planVoices(c)){
  const seq=[];
  for(let j=0;j<c.bars/c.loopBars;j++)for(const e of t.events){
   const beat=e.beat+j*c.loopBars*c.meter[0];
   const off=Math.abs(beat-Math.floor(beat)-0.5)<0.01?(c.swing-0.5)*0.66:0;
   const at=Math.round((beat+off)*bpb);
   seq.push({at,bytes:[0x90+t.channel-1,e.note,e.velocity]});
   seq.push({at:Math.round((beat+off+e.duration)*bpb),bytes:[0x80+t.channel-1,e.note,0]});
  }
  seq.sort((a,b)=>a.at-b.at||a.bytes[0]-b.bytes[0]);
  const body=[0,255,3,t.id.length,...Array.from(t.id).map(ch=>ch.charCodeAt(0))];
  // Instrument patch metadata is for DAW importing; it is never played through the phone.
  if(choice.kind==="roland"){
   const ch=t.channel-1;
   body.push(0,0xb0|ch,0,choice.tone.msb,0,0xb0|ch,32,choice.tone.lsb,0,0xc0|ch,choice.tone.pc-1);
  }else if(choice.kind==="gm"&&t.id!=="drums")body.push(0,0xc0+t.channel-1,gmPrograms[t.id]);
  // Do not encode a whole-keyboard Program recall in an exported part.
  let last=0;
  for(const e of seq){body.push(...midiVariable(e.at-last),...e.bytes);last=e.at}
  body.push(...midiVariable(Math.round(c.bars*c.meter[0]*bpb)-last),255,47,0);
  chunks.push(chunk(body));
 }
 const count=chunks.length;
 return Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,count,1,224,...chunks.flat()]);
}
function exportMidi(){
 if(!composition)return;
 if(hardwarePattern()&&composition.tracks.some(t=>t.id==="drums")&&!confirm("The factory rhythm stays on the RD-2000. Export the alternative composed MIDI drum track with this arrangement?"))return;
 const bytes=makeMidi(composition);
 const url=URL.createObjectURL(new Blob([bytes],{type:"audio/midi"}));
 const a=document.createElement("a");a.href=url;
 a.download=(composition.title.replace(/[^a-z0-9-_ ]/gi,"").trim()||"RD2000-composition").replace(/\s+/g,"-")+".mid";
 document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),12000);
}
function install(raw,prompt){
 const old=composition;
 composition=normalize(raw);
 if(!old||freshRequest(prompt))toneOverrides={};
 else for(const tr of composition.tracks)if(old.tracks.find(x=>x.id===tr.id)?.tone!==tr.tone)delete toneOverrides[tr.id];
 confirmedPatchSetup="";prepared="";
 if(!old||freshRequest(prompt)||/\b(no|without|remove|mute)\s+(the\s+)?drums?\b/i.test(prompt)||window.RD2000MatchRhythms(prompt,composition.bpm,composition.meter).length){
  stylePrompt=prompt;patternChoice=null;
 }
 // A factory pattern cannot express a requested edit to individual drum notes.
 if(/\b(snare|kick|hi[- ]?hat|ride cymbal|custom drums?|midi drums?)\b/i.test(prompt))patternChoice="midi";
 if(stagedTone){
  const target=composition.tracks.find(t=>t.id===stagedTone.family);
  if(target){
   target.tone=stagedTone.tone.name;
   toneOverrides[target.id]="native:"+[stagedTone.tone.msb,stagedTone.tone.lsb,stagedTone.tone.pc].join(":");
   stagedTone=null;
  }
 }
 persist();displayComposition();
}
// Offline edits are intentionally explicit: never tell the user a revision was
// applied when our rule-based composer cannot understand the instruction.
function offlineRevise(command){
 if(!composition)return null;
 const t=command.toLowerCase().trim(),c=JSON.parse(JSON.stringify(composition));
 let changed=false;const updates=[];
 const styles=window.RD2000MatchRhythms(t,c.bpm,c.meter);
 if(styles.length&&/\b(switch|change|use|make|try|play|style|rhythm|groove)\b/.test(t)){
  c.style=styles[0].name;updates.push("rhythm suggestion to "+c.style);changed=true;
 }
 const beatWord=s=>({one:1,first:1,two:2,second:2,three:3,third:3,four:4,fourth:4,five:5,six:6}[s]||Number(s));
 const bpm=t.match(/\b(\d{2,3})\s*(?:bpm|beats per minute)\b/)||
    t.match(/\b(?:tempo\s*(?:to|at|is)?|set (?:the )?tempo to)\s+(\d{2,3})\b/);
 if(bpm&&/\b(?:bpm|tempo|speed|slow|fast|at)\b/.test(t)){
  const next=clamp(Number(bpm[1]),5,300);
  if(next!==c.bpm){c.bpm=next;updates.push("tempo to "+next+" BPM");changed=true}
 }else if(/\b(slower|slow it down|slow down|faster|speed up|speed it up)\b/.test(t)){
  const m=t.match(/(?:by\s+)(\d{1,3})\s*(?:bpm)?/);
  const delta=m?clamp(Number(m[1]),1,100):10;
  const next=clamp(c.bpm+(/slower|slow/.test(t)?-delta:delta),5,300);
  if(next!==c.bpm){c.bpm=next;updates.push("tempo to "+next+" BPM");changed=true}
 }
 if(/\b(more swing|more swingy|more shuffle|swingier|swingy|swing it|make it swing|less swing|less swung|straighten|straight rhythm|straight beat|no swing)\b/.test(t)){
  const next=/less swing|straight|no swing/.test(t)?0.5:0.67;
  if(c.swing!==next){c.swing=next;updates.push(next===0.5?"straight timing":"a stronger swing feel");changed=true}
 }
 const keyMatch=t.match(/\b(?:key\s*(?:to|of|in)?|transpose\s+to|move to key)\s+([a-g])(#|b)?\b/);
 if(keyMatch){
  const newKey=(keyMatch[1]+(keyMatch[2]||"")).toUpperCase();
  const oldSemitone=keys[c.key]??0,nextSemitone=keys[newKey]??oldSemitone;
  const delta=((nextSemitone-oldSemitone+18)%12)-6;
  for(const tr of c.tracks)if(tr.id!=="drums")for(const event of tr.events)
   event.note=clamp(event.note+delta,0,127);
  c.key=newKey;updates.push("key to "+newKey);changed=true;
 }
 const removing=/\b(remove|mute|without|drop|delete|no)\s+(?:the\s+)?(drums?|bass|piano|guitar|organ|strings?|sax(?:ophone)?|trumpet|flute|synth|pad)\b/g;
 let match;
 const family={drum:"drums",drums:"drums",string:"strings",saxophone:"sax",trumpet:"brass"};
 while((match=removing.exec(t))){
  const id=family[match[2]]||match[2];const idx=c.tracks.findIndex(tr=>tr.id===id);
  if(idx>=0&&c.tracks.length>1){c.tracks.splice(idx,1);updates.push("removed "+id);changed=true}
 }
 const adding=/\b(add|include|bring in|unmute)\s+(?:a\s+|an\s+|the\s+)?(drums?|bass|piano|guitar|organ|strings?|sax(?:ophone)?|trumpet|flute|synth|pad)\b/g;
 while((match=adding.exec(t))){
  const id=family[match[2]]||match[2];if(!PARTS.includes(id)||c.tracks.some(tr=>tr.id===id))continue;
  if(c.tracks.length>=8)continue;
  const donor=offlineBuild("make a "+c.bars+" bar "+c.meter.join("/")+" "+c.style+
    " at "+c.bpm+" bpm with "+id);
  const source=donor.tracks.find(tr=>tr.id===id);
  if(source){
   source.events=source.events.filter(x=>x.beat<c.loopBars*c.meter[0]);
   source.channel=channelsDefault[id];c.tracks.push(source);
   updates.push("added "+id);changed=true;
  }
 }
 const drums=c.tracks.find(tr=>tr.id==="drums");
 if(drums){
  const snareBeat=t.match(/\b(?:snare|rimshot|rim)\s+(?:on\s+)?(?:beat\s+)?(one|two|three|four|first|second|third|fourth|[1-9])\b/);
  if(snareBeat){
   const beat=beatWord(snareBeat[1])-1;
   if(beat>=0&&beat<c.meter[0]){
    const existing=drums.events.filter(ev=>ev.note===38||ev.note===37);
    const isRim=/rim/.test(t),note=isRim?37:38;
    const bars=c.loopBars;
    drums.events=drums.events.filter(ev=>ev.note!==38&&ev.note!==37);
    for(let i=0;i<bars;i++)drums.events.push({beat:i*c.meter[0]+beat,note,duration:0.16,velocity:100});
    updates.push((isRim?"rim":"snare")+" on beat "+(beat+1));
    changed=true;
   }
  }
  if(/\b(?:four on the floor|kick on every beat|kick every beat)\b/.test(t)){
   drums.events=drums.events.filter(e=>e.note!==36);
   for(let i=0;i<c.loopBars*c.meter[0];i++)drums.events.push({beat:i,note:36,duration:0.14,velocity:102});
   updates.push("kick on every beat");changed=true;
  }
  const stronger=t.match(/\b(?:make (?:the )?|more |louder |stronger |boost (?:the )?)(snare|kick|hats?|hi.hat|ride)\b|\b(snare|kick|hats?|hi.hat|ride)\s+(?:louder|stronger|harder|more prominent)\b/);
  const softer=t.match(/\b(?:softer|quieter|reduce|less loud)\s+(?:the )?(snare|kick|hats?|hi.hat|ride)\b|\b(snare|kick|hats?|hi.hat|ride)\s+(?:softer|quieter)\b/);
  if(stronger||softer){
   const instrument=(stronger||softer)[1]||(stronger||softer)[2];
   const target=instrument==="snare"?[38,37]:instrument==="kick"?[36]:
     /ride/.test(instrument)?[51,59]:[42,44,46];
   const delta=stronger?18:-18;
   for(const note of drums.events)if(target.includes(note.note))note.velocity=clamp(note.velocity+delta,1,127);
   updates.push(instrument+" "+(stronger?"louder":"softer"));changed=true;
  }
  if(/\b(?:different|new|change|vary|variation|alternate|busier|more active)\s+(?:the\s+)?(?:drum|beat|rhythm|kick|groove)|\b(?:more active|busier)\s+(?:drums|kick|rhythm|groove)\b/.test(t)){
   let count=0;
   for(let bar=0;bar<c.loopBars;bar++){
    const start=bar*c.meter[0],extra=start+(bar%2===0?1.5:2.5);
    if(extra<start+c.meter[0]&&!drums.events.some(e=>e.note===36&&Math.abs(e.beat-extra)<0.01)){
     drums.events.push({beat:extra,note:36,duration:0.14,velocity:82});count++;
    }
   }
   if(count){updates.push("a syncopated kick variation");changed=true}
  }
 }
 if(/\b(?:stronger|louder|softer|quieter)\s+(?:the\s+)?(?:whole|overall|everything|all instruments|entire)\b/.test(t)){
  const delta=/softer|quieter/.test(t)?-12:12;
  for(const tr of c.tracks)for(const e of tr.events)e.velocity=clamp(e.velocity+delta,1,127);
  updates.push("overall MIDI velocities "+(delta>0?"raised":"lowered"));changed=true;
 }
 if(!changed)return null;
 c.title=(c.title||"Arrangement").replace(/\s*·\s*\d+\s*BPM.*$/,"")+" · "+c.bpm+" BPM";
 return {composition:normalize(c),reply:"Updated the current MIDI arrangement: "+updates.join(", ")+". Press Play to hear the changes on your RD-2000."};
}
const START_OVER=/^(?:start (?:over|again|from scratch|anew)|recreate from scratch|redo from scratch|new (?:piece|song|composition|arrangement)|clear (?:the )?(?:song|composition|arrangement)|reset (?:the )?(?:composer|song)|forget (?:that|the last))\s*[.!?]?$/i;
function freshRequest(text){
 return /\b(from scratch|start (?:from scratch|over)|completely new|brand.new|new (?:piece|composition|song|arrangement)|different (?:piece|song|composition))\b/i.test(text)||
  /^(?:make|create|compose|generate|write|build|give me)\s+(?:a|an|some)\s+/i.test(text)&&
    !/\b(it|this|that|previous|same|existing)\b/i.test(text);
}

async function handleCommand(text){
 const trimmed=text.trim();
 if(!trimmed||requesting||listening||finishing||preparing)return;
 if(START_OVER.test(trimmed)){
  const draft=$("input").value;$("input").value="";
  if(!await switchPiece())$("input").value=draft;
  return;
 }
 $("input").value="";$("examples").open=false;showError("");
 line("user",trimmed);
 if(/^(?:stop|pause|silence|halt)(?:\s|$)/i.test(trimmed)){
  await stopPlayback();line("assistant","Stopped MIDI playback on the RD-2000.");return;
 }
 if(/^(?:play|start|perform|audition)(?:\s|$)/i.test(trimmed)&&composition){
  if(running)line("assistant","Already playing; tap Stop before starting again.");
  else{await playPlayback();line("assistant",running?"Playing on the RD-2000 now.":"Playback couldn't start; see the message above.");}
  return;
 }
 if(running)await stopPlayback();
 requesting=true;micUI();
 try{
  let result;
  if(window.RDNative&&nativeAIConfigured){
   result=await window.RDNative.call('compose',{request:{message:trimmed,history:chat.slice(-12),composition}});
  }else if(!window.RDNative&&endpoint&&secret){
   const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),45000);
   try{
    const response=await fetch(endpoint.replace(/\/+$/,"")+"/compose",{
     method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+secret},
     body:JSON.stringify({message:trimmed,history:chat.slice(-12),composition}),
     signal:controller.signal
    });
    const raw=await response.json();
    if(!response.ok)throw Error(raw.error||"HTTP "+response.status);
    result=raw;
   }finally{clearTimeout(timeout)}
  }else{
   if(composition&&!freshRequest(trimmed)){
    result=offlineRevise(trimmed);
    if(!result){
     result={composition:null,reply:"I couldn't identify a supported offline change, so I kept your existing MIDI unchanged. Try commands such as “snare on beat four”, “make the kick stronger”, “add bass”, “remove guitar”, “change tempo to 110 BPM”, or start a new piece. More complex musical revisions require connecting the AI backend."};
    }
   }else{
    result={composition:offlineBuild(trimmed),reply:"Created a fresh offline MIDI composition. Press Play to hear your RD-2000. You can revise tempo, swing, drum accents, instruments and key in follow-up messages; free-form AI composition requires the secure backend."};
   }
  }
  if(result.composition)install(result.composition,trimmed);
  line("assistant",result.reply||"Ready. Use Play to audition it through the RD-2000.");
  if(result.composition&&/\b(play it|play now|and play|then play|start playing)\b/i.test(trimmed))await playPlayback();
 }catch(e){
  const msg="Could not compose: "+e.message+". The keyboard was not changed.";
  showError(msg);line("assistant",msg);
 }finally{requesting=false;micUI()}
}
// WebKit exposes webkitSpeechRecognition inside some iOS embedded browsers
// even when the recognition service is forbidden (service-not-allowed).
// Do not retry the same failing service repeatedly. A configured secure AI
// backend uses getUserMedia/MediaRecorder instead; no phone music is played.
function hasBackendVoice(){return Boolean(endpoint&&secret)}
function hasBrowserSpeech(){
 return Boolean(window.SpeechRecognition||window.webkitSpeechRecognition)&&!browserSpeechBlocked;
}
function keyboardDictation(reason){
 const activeSpeech=speech;speech=null;
 if(activeSpeech){try{activeSpeech.abort()}catch(e){}}
 listening=false;
 browserSpeechBlocked=true;
 try{sessionStorage.setItem("rd2000_speech_service_blocked_v1","true")}catch(e){}
 resetMicUI();
 dictationHint=(reason||"Bluefy cannot access the browser's speech-recognition service.")+
  " Tap the Dictate button, use the microphone on your iPhone keyboard, then press Send.";
 showError("");
 micUI();
 // Focus may not open the iOS keyboard after an asynchronous recognition
 // error. The next tap on Dictate invokes focus in a direct click gesture.
 $("input").focus();
}
function voiceUnavailable(){
 keyboardDictation("Direct microphone transcription is unavailable in this browser.");
}
let voiceSession="",voicePrefix="",finishing=false,ready=false;
function updateVoice(text){
 if(!text)return;
 $("input").value=(voicePrefix?voicePrefix+" ":"")+text.trim();
 $("input").scrollTop=$("input").scrollHeight;
}
async function startMic(){
 if(finishing||requesting||preparing)return;
 if(!listening){voicePrefix=$("input").value.trim();ready=false;voiceSession=String(Date.now())}
 if(window.RDNative){
  if(listening){
   finishing=true;micUI();
   try{await window.RDNative.call('speechStop')}catch(e){showError(String(e))}
   return;
  }
  listening=true;showError("");micUI();
  try{const text=await window.RDNative.call('speechStart',{session:voiceSession});updateVoice(text)}
  catch(e){showError(e.message||String(e))}
  finally{listening=false;finishing=false;micUI()}
  return;
 }
 if(listening)return stopMic();
 showError("");
 if(recordingBlocked){
  $("input").focus();
  return;
 }
 if(!hasBackendVoice()){
  if(!hasBrowserSpeech()){
   if(!dictationHint)dictationHint="Use the microphone on the iPhone keyboard, then press Send.";
   micUI();$("input").focus();
   return;
  }
  const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  let rec;
  try{
   rec=new SpeechRecognition();
   speech=rec;
   rec.lang=navigator.language||"en-US";rec.continuous=false;rec.interimResults=true;
   rec.onresult=e=>{
    if(speech!==rec)return;
    const transcript=Array.from(e.results||[]).map(r=>r[0]?.transcript||"").join(" ").trim();
    updateVoice(transcript);
   };
   rec.onerror=e=>{
    if(speech!==rec)return;
    const kind=e?.error||"unknown";
    if(["service-not-allowed","not-allowed","language-not-supported","language-unavailable"].includes(kind)){
     keyboardDictation(kind==="service-not-allowed"?
      "Bluefy's embedded WebKit blocks its speech-recognition service.":
      "Browser speech recognition isn't permitted ("+kind+").");
     return;
    }
    resetMicUI();
    if(kind!=="aborted")showError("Voice recognition: "+kind+". You can use iPhone keyboard dictation.");
   };
   rec.onend=()=>{if(speech===rec)resetMicUI()};
   rec.start();
   dictationHint="";listening=true;micUI();
  }catch(e){
   keyboardDictation("Browser speech recognition couldn't start ("+String(e.message||"unavailable")+").");
  }
  return;
 }
 // With a securely configured backend, don't use Web Speech. Capture only
 // the user's microphone command, transcribe it server-side, and send text
 // to the MIDI score composer; no audio is synthesized on the phone.
 if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){
  recordingBlocked=true;voiceUnavailable();return;
 }
 try{
  micStream=await navigator.mediaDevices.getUserMedia({audio:true});
  const types=["audio/mp4","audio/webm;codecs=opus","audio/webm","audio/ogg"];
  const type=types.find(t=>MediaRecorder.isTypeSupported(t))||"";
  recorder=new MediaRecorder(micStream,type?{mimeType:type}:undefined);
  chunks=[];
  recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
  recorder.onstop=transcribeMic;
  recorder.start();listening=true;micUI();
 }catch(e){
  resetMicUI();
  recordingBlocked=true;
  dictationHint="Bluefy couldn't record microphone audio ("+e.message+
   "). Tap Dictate and use the iPhone keyboard microphone, then Send. You may need to allow microphone access in iOS Settings.";
  micUI();$("input").focus();
 }
}
function micUI(){
 $("prepare").disabled=preparing||!!running||requesting||listening||finishing;
 $("send").disabled=listening||finishing||requesting||preparing;
 $("input").readOnly=listening||finishing;
 $("mic").disabled=finishing||requesting||preparing;
 $("newPiece").disabled=$("pieces").disabled=listening||finishing||requesting||preparing;
 if(finishing){$("micHint").textContent="Finishing transcript…";return}
 if(window.RDNative){
  $("mic").textContent=listening?"Stop recording":"Speak";
  $("mic").setAttribute("aria-pressed",String(listening));
  $("micHint").textContent=listening?(ready?"Listening… Tap Stop when finished.":"Starting microphone…"):"Review your words, then tap Send.";
  return;
 }
 const backend=hasBackendVoice()&&!recordingBlocked,native=hasBrowserSpeech()&&!recordingBlocked;
 $("mic").textContent=listening?"■ Stop recording":backend?"🎙 Record voice":native?"🎙 Speak":"⌨ Dictate";
 $("mic").setAttribute("aria-pressed",String(listening));
 $("micHint").textContent=listening?"Listening… Tap Stop when finished.":
  backend?"Record a command, tap Stop, then it is transcribed by your AI backend.":
  native?"Speak your MIDI instruction. If Bluefy blocks recognition, use iPhone keyboard dictation.":
  dictationHint||"Tap Dictate, use the iPhone keyboard microphone, then Send.";
}
function resetMicUI(){
 finishing=false;listening=false;
 if(micStream){micStream.getTracks().forEach(track=>track.stop());micStream=null}
 recorder=null;speech=null;micUI();
}
function stopMic(){
 if(recorder&&recorder.state!=="inactive"){finishing=true;recorder.stop();listening=false;micUI();return}
 if(speech){finishing=true;micUI();speech.stop()}
}
async function transcribeMic(){
 const parts=chunks;chunks=[];const mime=parts[0]?.type||"audio/mp4";resetMicUI();
 if(!parts.length){showError("No audio captured.");return}
 if(!endpoint||!secret){voiceUnavailable();return}
 try{
  finishing=true;micUI();$("micHint").textContent="Transcribing your command…";
  const blob=new Blob(parts,{type:mime});
  if(blob.size>12*1024*1024)throw Error("Recording too large; use a shorter command.");
  const form=new FormData();form.append("audio",blob,"command."+(mime.includes("webm")?"webm":mime.includes("ogg")?"ogg":"mp4"));
  const response=await fetch(endpoint.replace(/\/+$/,"")+"/transcribe",{method:"POST",
   headers:{"Authorization":"Bearer "+secret},body:form});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||"Transcription failed");
  const transcript=String(result.text||"").trim();
  if(!transcript)throw Error("No speech recognized");
  updateVoice(transcript);
 }catch(e){showError("Speech transcription failed: "+e.message)}
 finally{finishing=false;micUI()}
}
function init(){
 scroller=$("messages");
 let savedChannels={};
 try{savedChannels=JSON.parse(localStorage.getItem("rd2000_compose_channels_v1")||"{}")||{}}catch(e){}
 for(const part of PARTS){
  if(!$("channel-"+part)){
   const container=document.querySelector("#co-settings .co-channels");
   if(container){
    const label=document.createElement("label");label.textContent=part[0].toUpperCase()+part.slice(1);
    const select=document.createElement("select");select.id="co-channel-"+part;
    label.appendChild(select);container.appendChild(label);
   }
  }
  const field=$("channel-"+part);
  if(!field)continue;
  field.textContent="";
  for(let channel=1;channel<=15;channel++){
   const option=document.createElement("option");
   option.value=String(channel);option.textContent="Ch "+channel;
   field.appendChild(option);
  }
  const chosen=Number(savedChannels[part]);
  field.value=String(Number.isInteger(chosen)&&chosen>=1&&chosen<=15?chosen:channelsDefault[part]);
  field.addEventListener("change",()=>{
   try{localStorage.setItem("rd2000_compose_channels_v1",JSON.stringify(selectedChannels()))}catch(e){}
   if(composition){
    try{composition=normalize({...composition,tracks:composition.tracks});displayComposition();persist()}
    catch(e){showError(e.message)}
   }
  });
 }

 try{
  const state=JSON.parse(localStorage.getItem(STORE)||"null");
  pieces=Array.isArray(state?.pieces)?state.pieces:[];
  loadPiece(state);
 }catch(e){showError("Couldn't open saved piece. "+e.message)}
 try{endpoint=localStorage.getItem(URL_KEY)||"";secret=sessionStorage.getItem("rd2000_compose_session_token")||"";browserSpeechBlocked=sessionStorage.getItem("rd2000_speech_service_blocked_v1")==="true"}catch(e){}
 $("endpoint").value=endpoint;
 $("accessToken").value=secret;
 showComposerMode();micUI();displayComposition();playingUI();
 $("pattern").onchange=()=>{
  patternChoice=$("pattern").value==="midi"?"midi":Number($("pattern").value);
  prepared="";persist();displayComposition();playingUI();showError("");
 };
 $("prepare").onclick=prepareRhythm;
 $("patchMode").onchange=()=>{confirmedPatchSetup="";toneOverrides={};persist();renderVoicePlan()};
 $("send").onclick=()=>handleCommand($("input").value);
 $("newPiece").onclick=()=>switchPiece();
 $("pieces").onclick=showPieces;
 $("done").onclick=()=>$("library").close();
 $("editTempo").onclick=()=>handleCommand("make it 110 BPM");
 $("editSnare").onclick=()=>handleCommand("snare on beat four");
 $("input").onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();handleCommand($("input").value)}};
 let counts={},refresh=null;
 function displayCounts(){
  refresh=null;
  $("counts").textContent="Start "+counts[250]+" · Stop "+counts[252]+" · Continue "+counts[251]+" · Clocks "+counts[248];
 }
 function resetCounts(){counts={248:0,250:0,251:0,252:0};clearTimeout(refresh);displayCounts()}
 resetCounts();
 $("resetCounts").onclick=resetCounts;
 $("monitor").ontoggle=()=>{clearTimeout(refresh);displayCounts()};
 if(bridge){
  let connected=bridge.connected();
  bridge.subscribeConnection(on=>{if(on&&!connected)resetCounts();connected=on});
  bridge.subscribe(event=>window.RDClock.read(event.target.value,status=>{
   counts[status]++;
   running?.follower?.receive(status);
   if($("monitor").open&&!refresh)refresh=setTimeout(displayCounts,200);
  }));
 }
 $("follow").onclick=()=>playPlayback(true);
 $("play").onclick=()=>playPlayback();$("stop").onclick=stopPlayback;
 $("exportMidi").onclick=exportMidi;
 $("mic").onclick=startMic;
 $("retrySpeech").onclick=()=>{
  browserSpeechBlocked=false;dictationHint="";
  try{sessionStorage.removeItem("rd2000_speech_service_blocked_v1")}catch(e){}
  showError("");micUI();
 };
 $("toneSearch").oninput=findTones;
 $("toneFile").onchange=importToneIndex;

 findTones();
 $("saveEndpoint").onclick=()=>{
  const candidate=$("endpoint").value.trim().replace(/\/+$/,"");
  if(candidate&&(!/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[a-z0-9\/_.-]*)?$/i.test(candidate)||candidate.includes("@"))){
   showError("Use a secure HTTPS URL for your AI backend.");return;
  }
  endpoint=candidate;secret=$("accessToken").value.trim();recordingBlocked=false;
  try{localStorage.setItem(URL_KEY,endpoint);sessionStorage.setItem("rd2000_compose_session_token",secret)}catch(e){}
  showError("");showComposerMode();micUI();
  $("settings").open=false;
 };
 for(const [id,txt] of [["example1","Make a 12-bar blues in 4/4 at 95 BPM"],["example2","Create a shuffle drum beat at 105 BPM"],["example3","Add piano and bass to the groove"]]){
  $(id).onclick=()=>handleCommand(txt);
 }
 if(bridge)bridge.subscribeConnection(on=>{
  if(!on){prepared="";if(running)stopPlayback()}
  playingUI();
 });
 if(!bridge)showError("MIDI bridge unavailable. Reload the controller.");
}
window.RD2000ComposerAPI=Object.freeze({
 speechUpdate(event){
  if(!listening||event.session!==voiceSession)return;
  ready=true;updateVoice(event.text);micUI();
 },
 parts:Object.freeze([...PARTS]),
 validateArrangement:normalize,
 isBusy:()=>!!(running||requesting||listening||finishing||preparing||stopPromise),
 chooseTone(tone){
  if(!tone||!Number.isInteger(tone.msb)||!Number.isInteger(tone.lsb)||!Number.isInteger(tone.pc))return false;
  const family=tone.family&&PARTS.includes(tone.family)?tone.family:"piano",requested=tone.name||family;
  if(!composition){
   stagedTone={tone,family};
   $("input").value="Create a 4 bar melody with "+family+" using "+requested;
   line("assistant","Selected native Roland Tone "+requested+". The new-piece prompt is ready; tap Send to compose its part.");
   return true;
  }
  const target=composition.tracks.find(t=>t.id===family);
  if(!target){
   stagedTone={tone,family};
   $("input").value="Add "+family+" to this piece";
   line("assistant","To use "+requested+", add a "+family+" part. The revision prompt is ready; tap Send.");
   return true;
  }
  target.tone=requested;
  toneOverrides[target.id]="native:"+tone.msb+":"+tone.lsb+":"+tone.pc;
  confirmedPatchSetup="";
  persist();displayComposition();
  line("assistant","Selected Roland Tone "+requested+" for the "+target.id+" MIDI part. Press Play to send its native bank; the RD-2000 makes the sound.");
  return true;
 },
 activate(){displayComposition();playingUI()},
 async deactivate(){
  if(window.RDNative&&listening&&!finishing){finishing=true;micUI();await window.RDNative.call('speechStop')}
  // Leaving Compose must never submit an unfinished voice recording.
  if(recorder&&recorder.state!=="inactive"){
   recorder.onstop=null;recorder.stop();resetMicUI();
  }else if(speech){speech.abort();resetMicUI()}
  await stopPlayback();
 },
 stop:stopPlayback
});
init();
if(window.RDNative){
 $("endpoint").closest('.field').hidden=true;$("accessToken").closest('.field').hidden=true;$("saveEndpoint").hidden=true;
 window.addEventListener('rdnativeaichange',refreshNativeAI);refreshNativeAI();
}
})();