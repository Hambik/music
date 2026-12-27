const test=require('node:test');
const assert=require('node:assert/strict');
const db=new Map();
global.window={};
global.localStorage={getItem:key=>db.get(key)??null};
require('../../native-sounds.js');
require('../../rhythm-catalog.js');
const match=window.RD2000MatchRhythms;
const voices=window.RD2000NativeSounds.voiceMatches;
test('compatible favorite Tone and Program precede ordinary Programs, then Tones',()=>{
 db.set('rd2000_catalog_v1',JSON.stringify({version:1,programs:[
  {index:0,name:'Bright piano'},
  {index:1,name:'My stage',tags:'piano',favorite:true},
  {index:2,name:'Jazz bass',favorite:true}
 ]}));
 db.set('rd2000_tone_favorites_v1',JSON.stringify(['84:16:1','84:4:10']));
 const list=voices('Stage Grand','piano',true);
 assert.deepEqual(list.slice(0,3).map(x=>x.item.name),['Stage Grand','My stage','Bright piano']);
 assert.equal(list[3].program,false);
 assert.ok(!list.some(x=>x.item.name==='Jazz bass'));
 assert.ok(voices('piano','piano',false).every(x=>!x.program));
});
test('favorite outside first page of matching voices is ranked before truncation',()=>{
 db.set('rd2000_tone_favorites_v1',JSON.stringify(['84:0:49']));
 assert.equal(voices('grand piano','piano',false)[0].item.name,'SA Piano');
});
test('named variants, tempo and stars resolve Bossa Nova without inventing pattern attributes',()=>{
 const style=(q,bpm,stars)=>match(q,bpm,[4,4],stars)[0].number;
 assert.equal(style('Fast bossa nova',105),162);
 assert.equal(style('Bossa nova',160),162);
 assert.equal(style('Bossa nova',95,[164]),164);
 assert.equal(style('BossaNova 1',95,[164]),163);
 assert.equal(style('Bossa nova 2',95),164);
 assert.equal(style('8 beat rock',96),12);
 assert.equal(style('salsa',110),158);
});
test('unknown and incompatible rhythms fall back, never choose a metronome',()=>{
 assert.deepEqual(match('play drums',100,[4,4]),[]);
 assert.deepEqual(match('Salsa',90,[7,8]),[]);
 assert.deepEqual(match('Jazz',90,[3,4]),[]);
 assert.equal(match('simple waltz',90,[3,4])[0].name,'Simple Waltz');
 assert.deepEqual(match('4/4',120,[4,4]),[]);
});

test('piano pattern setup reads first, respects cancellation and verifies each write',async()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 let receive,approved=false,ignore=false;
 const writes=[],values={0:[0],1:[80],2:[0,3],32:[0,6,0]};
 const bridge={
  connected:()=>true,acquire:()=>true,release(){},subscribe(fn){receive=fn},subscribeConnection(){},
  async write(packet){
   const address=Array.from(packet.slice(9,13)),key=address[3];
   if(packet[8]===0x12){
    writes.push(key);
    if(!ignore)values[key]=Array.from(packet.slice(13,-3));
   }else{
    const body=[...address,...values[key]];
    const check=(128-body.reduce((a,b)=>a+b,0)%128)%128;
    const bytes=Uint8Array.from([128,128,240,65,16,0,0,0x75,0x12,...body,check,247]);
    receive({target:{value:new DataView(bytes.buffer)}});
   }
  }
 };
 function element(){return {value:'',style:{},add(){},appendChild(){},addEventListener(){},getAttribute(){return null},setAttribute(){},replaceChildren(){},append(){}}}
 const elements=new Map();
 const document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id)},
  querySelectorAll:()=>[],createElement:element,addEventListener(){}};
 const mock={RD2000Bridge:bridge,RD2000_RHYTHMS:window.RD2000_RHYTHMS,addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../../rhythm-tab.js'),'utf8'),
  {document,window:mock,localStorage,performance,Option:element,confirm:()=>approved,console:{debug(){}},setTimeout,clearTimeout});
 const prepare=mock.RD2000RhythmsAPI.preparePattern;
 assert.equal(await prepare(162,150),false);
 assert.deepEqual(writes,[]);
 approved=true;
 assert.equal(await prepare(162,150),true);
 assert.deepEqual(writes,[0,2,32]);
 assert.deepEqual(values[2],[10,2]);
 assert.deepEqual(values[32],[0,9,6]);
 ignore=true;
 assert.equal(await prepare(164,140),false);
 assert.equal(writes.at(-1),2);
});
