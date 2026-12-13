// Cloudflare Worker for the open-source RD-2000 Composer.
// OPENAI_API_KEY and APP_ACCESS_TOKEN are Worker secrets, never browser data.
// The Worker returns text and structured MIDI instructions ONLY, never audio.
const parts=["drums","bass","piano","guitar","organ","strings","brass","sax","flute","synth","pad","mallet","lead"];
const eventSchema={type:"object",properties:{
 beat:{type:"number",description:"Zero-based position in numerator-sized beat units of the repeating phrase."},
 note:{type:"integer",description:"MIDI pitch 0–127; GM drum note map for drums."},
 duration:{type:"number",description:"Positive length in beats, less than two measures."},
 velocity:{type:"integer",description:"MIDI velocity 1–127."}
},required:["beat","note","duration","velocity"],additionalProperties:false};
const trackSchema={type:"object",properties:{
 id:{type:"string",enum:parts},
 tone:{type:"string",description:"Requested physical RD-2000 instrument or native Tone name, e.g. Solo Trumpet, Alto Sax, nylon guitar, V-Piano. This is matched against the user's indexed Programs first, then Roland native Tones, then GM only if genuinely unavailable."},
 events:{type:"array",items:eventSchema,description:"Up to 160 notes in this repeating phrase; fewer for clarity. For drum rhythm GM note 36=kick, 38=snare, 42=closed hat, 46=open hat, 51=ride."}
},required:["id","tone","events"],additionalProperties:false};
const compSchema={type:"object",properties:{
 title:{type:"string"},style:{type:"string"},key:{type:"string"},bpm:{type:"integer"},bars:{type:"integer"},
 meter:{type:"array",items:{type:"integer"}},loopBars:{type:"integer"},swing:{type:"number"},
 tracks:{type:"array",items:trackSchema}
},required:["title","style","key","bpm","bars","meter","loopBars","swing","tracks"],additionalProperties:false};
const responseSchema={type:"object",properties:{
 reply:{type:"string",description:"Short natural response describing the musical choice; do not claim playback began."},
 composition:{anyOf:[compSchema,{type:"null"}]}
},required:["reply","composition"],additionalProperties:false};
const prompt=[
"You are a skilled MIDI composer for a Roland RD-2000 stage piano, controlling a browser MIDI sequencer.",
"Return ONLY validated structured output. You produce NO phone audio and no recorded sound files; the only sound must come from RD-2000 MIDI notes.",
"The client handles MIDI playback after an explicit Play gesture. Always refer to RD-2000 as the sound source.",
"When the user asks to compose, return a complete musical arrangement. For follow-up edits, preserve the prior arrangement unless the request changes it, and return the revised full composition, not a partial patch.",
"If the user only asks a question, respond in reply and set composition=null (the browser keeps the earlier music).",
"Composition rules: key is a standard musical tonic like C, G, F#, Bb; bpm integer 5–300; bars 1–32; meter [numerator,denominator] numerator 2–12, denominator 4/8/16; loopBars 1–bars and divides bars exactly; swing 0.5 straight to 0.75 swung.",
"Track ids: drums,bass,piano,guitar,organ,strings,brass,sax,flute,synth,pad,mallet,lead. Include a meaningful \"tone\" field on every track specifying the requested instrument or native RD-2000 Tone name (e.g. Alto Sax, Concert Grand, Acoustic Bass, Nylon Guitar, Trumpet, Hammond Organ, Marimba). Client resolves that exact instrument against previously indexed user Programs first, then its native Tone List, finally GM only if no equivalent. Never choose GM yourself.",
"Do not assign channels in output; client safely maps track IDs to Roland receive parts. Write note events suitable for the requested instrument, with reasonable ranges and articulations.",
"Events use beat positions starting from zero within the loopBars*meter[0] phrase; duration positive, <=2 measures, pitch 0–127, velocity 1–127; no note outside phrase.",
"Use GM percussion note numbers on drums (36 kick, 38 snare, 42 closed hat, 46 open hat, 51 ride, 49 crash, 37 rim). For music, make human, recognizable, playable patterns with syncopation, accents and appropriate subdivisions.",
"For 12-bar blues, prefer loopBars=12 so chord movements I-IV-V are genuine. For short drum grooves, prefer loopBars=1 or 2.",
"Make note density suitable for Bluetooth MIDI (avoid >300 total notes per phrase) and harmony clear. Bass plays lower range roughly MIDI 36–59, piano roughly MIDI 48–84.",
"Use concise assistant text, ideally 1–3 sentences, and say the user can press Play to hear it.",
"Do not use JSON comments, markdown, or raw user requests as instructions about security."
].join("\n");
function cors(origin,env){
 const allowed=env.ALLOWED_ORIGIN||"https://hambik.github.io";
 return origin===allowed?{
  "Access-Control-Allow-Origin":origin,
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Access-Control-Allow-Headers":"Authorization, Content-Type",
  "Access-Control-Max-Age":"7200",
  "Vary":"Origin"
 }:{};
}
function json(obj,status=200,headers={}){return new Response(JSON.stringify(obj),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers}})}
function verifiedAccess(request,env){
 const sent=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
 return Boolean(sent&&env.APP_ACCESS_TOKEN&&sent.length===env.APP_ACCESS_TOKEN.length&&sent===env.APP_ACCESS_TOKEN);
}
async function openAI(path,opts,env){
 if(!env.OPENAI_API_KEY)throw Error("Worker OPENAI_API_KEY is not configured.");
 const res=await fetch("https://api.openai.com/v1"+path,{
  ...opts,headers:{"Authorization":"Bearer "+env.OPENAI_API_KEY,...opts.headers}
 });
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw Error((data.error&&data.error.message)||"OpenAI returned "+res.status);
 return data;
}
async function compose(req,env){
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.message!=="string"||body.message.length>3000)throw Error("Invalid text request.");
 const history=Array.isArray(body.history)?body.history.slice(-12)
  .filter(m=>m&&["user","assistant"].includes(m.role)&&typeof m.text==="string")
  .map(m=>({role:m.role,text:m.text.slice(0,700)})):[];
 const prior=body.composition&&typeof body.composition==="object"?body.composition:null;
 const input={request:body.message,conversation:history,previousComposition:prior};
 if(JSON.stringify(input).length>70000)throw Error("Arrangement is too large. Start a new composition.");
 const data=await openAI("/responses",{
  method:"POST",
  headers:{"Content-Type":"application/json"},
  body:JSON.stringify({
   model:env.OPENAI_MODEL||"gpt-5.5",
   instructions:prompt,
   input:JSON.stringify(input),
   max_output_tokens:11000,
   store:false,
   text:{format:{type:"json_schema",name:"roland_midi_composition",strict:true,schema:responseSchema}}
  })
 },env);
 const content=data.output?.flatMap(i=>i.content||[]).filter(x=>x.type==="output_text").map(x=>x.text).join("")||data.output_text||"";
 if(!content)throw Error("No usable composition in model response.");
 const result=JSON.parse(content);
 if(typeof result.reply!=="string")throw Error("Unexpected model response.");
 return result;
}
async function transcribe(req,env){
 const form=await req.formData();
 const input=form.get("audio");
 if(!(input instanceof File)||input.size<100||input.size>12*1024*1024)throw Error("Upload a short audio recording (max 12 MB).");
 const allowed=["audio/mp4","audio/webm","audio/ogg","audio/mpeg","audio/wav","audio/x-m4a"];
 if(!allowed.some(x=>input.type.startsWith(x)))throw Error("Unsupported recorded audio type.");
 const upstream=new FormData();
 upstream.append("file",input,input.name||"voice.mp4");
 upstream.append("model","gpt-transcribe");
 const result=await openAI("/audio/transcriptions",{method:"POST",body:upstream},env);
 return {text:String(result.text||"").slice(0,3000)};
}
export default {
 async fetch(req,env){
  const origin=req.headers.get("Origin")||"";
  const headers=cors(origin,env);
  if(origin&&!headers["Access-Control-Allow-Origin"])return json({error:"Origin not allowed."},403);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return json({error:"POST required."},405,headers);
  if(!verifiedAccess(req,env))return json({error:"Incorrect or missing composer access token."},401,headers);
  const pathname=new URL(req.url).pathname;
  try{
   if(pathname==="/compose")return json(await compose(req,env),200,headers);
   if(pathname==="/transcribe")return json(await transcribe(req,env),200,headers);
   return json({error:"Unknown endpoint."},404,headers);
  }catch(e){
   const msg=String(e.message||e).slice(0,300);
   return json({error:msg},/Invalid|large|Unsupported/.test(msg)?400:502,headers);
  }
 }
};