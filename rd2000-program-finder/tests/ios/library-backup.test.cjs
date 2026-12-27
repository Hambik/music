const test=require('node:test');
const assert=require('node:assert/strict');
const {keys,read,encode,decode,restore}=require('../../library-backup.js');
const api={parts:['piano'],validateArrangement(c){assert.equal(c.bpm,110)}};
class Storage extends Map{
 getItem(k){return this.get(k)??null}
 setItem(k,v){this.set(k,v)}
 removeItem(k){this.delete(k)}
}
function fixture(){
 const s=new Storage();
 const data={
  programs:{version:1,programs:Array.from({length:300},(_,index)=>({index,name:'Program '+index,tags:'jazz',memo:'Համերգ 🎹',favorite:index===299,nameVerifiedAt:12,nameSource:'keyboard'}))},
  tones:{version:1,tones:Array.from({length:1155},(_,i)=>({name:'Tone '+i,pc:i%128+1,msb:84,lsb:Math.floor(i/128),source:'roland-list'}))},
  labels:{'p:299':{category:'Organ'},'t:84:0:1':{tags:'warm',memo:'lead',category:'Other'}},
  toneStars:['84:0:1'],rhythmStars:[0,200],programChannel:16,toneChannel:5,channels:{piano:3},
  composer:{composition:{bpm:110},chat:[{role:'user',text:'My idea'}]}
 };
 for(const [k,value] of Object.entries(data))s.setItem(keys[k],JSON.stringify(value));
 return s;
}
const snapshot=()=>decode(encode(fixture(),api),api);
test('full catalog migration excludes device secrets and resets verification',()=>{
 const s=fixture(),target=new Storage();
 for(const k of ['rd2000_bt_device_v1','rd2000_pending_rename_v2','rd2000_composer_endpoint_v1','rd2000_compose_session_token','rd2000_sounds_index_v1'])s.setItem(k,'PRIVATE');
 const file=encode(s,api);
 assert.ok(!file.includes('PRIVATE'));
 target.setItem('rd2000_bt_device_v1','mine');
 restore(target,decode(file,api),'merge',api);
 const expected=read(s,api);
 for(const p of expected.programs.programs){p.nameSource='backup';p.nameVerifiedAt=0}
 assert.deepEqual(read(target,api),expected);
 assert.equal(target.getItem('rd2000_bt_device_v1'),'mine');
});
test('merge fills gaps, unions stars and keeps conflicting local fields and Compose session',()=>{
 const s=fixture(),b=snapshot();
 const p=b.data.programs.programs[0];p.name='other';p.favorite=true;
 b.data.labels['t:84:0:1'].tags='other';
 b.data.labels['p:10']={category:'Bass'};
 b.data.toneStars=['84:0:2'];b.data.rhythmStars=[200,33];
 b.data.tones.tones.push({name:'New',msb:85,lsb:1,pc:1});
 b.data.composer.chat[0].text='other';b.data.programChannel=5;
 const d=restore(s,b,'merge',api);
 assert.equal(d.programs.programs[0].name,'Program 0');
 assert.equal(d.programs.programs[0].favorite,true);
 assert.equal(d.labels['t:84:0:1'].tags,'warm');
 assert.equal(d.labels['p:10'].category,'Bass');
 assert.deepEqual(d.toneStars,['84:0:1','84:0:2']);
 assert.deepEqual(d.rhythmStars,[0,200,33]);
 assert.equal(d.tones.tones.length,1156);
 assert.equal(d.composer.chat[0].text,'My idea');
 assert.equal(d.programChannel,16);
});
test('replace removes missing data, retains unrelated keys and invalidates derived search cache',()=>{
 const s=fixture(),b=snapshot();
 s.setItem('other','keep');s.setItem('rd2000_sounds_index_v1','old');
 b.data.composer=null;b.data.labels=null;b.data.programChannel=3;
 restore(s,b,'replace',api);
 assert.equal(s.getItem(keys.composer),null);
 assert.equal(s.getItem(keys.labels),null);
 assert.equal(s.getItem(keys.programChannel),'3');
 assert.equal(s.getItem('other'),'keep');
 assert.equal(s.getItem('rd2000_sounds_index_v1'),null);
});
test('invalid backups cannot partially overwrite library',()=>{
 const s=fixture(),before=encode(s,api);
 for(const change of [b=>b.version++,b=>delete b.data.labels,b=>b.data.tones.tones[0].pc=129,
  b=>b.data.programs.programs[1].index=0,b=>b.data.rhythmStars=[201],b=>b.data.extra='secret',
  b=>b.data.composer.chat[0].role='system',b=>b.data.composer.composition.bpm=0]){
  const b=JSON.parse(before);change(b);
  assert.throws(()=>restore(s,decode(JSON.stringify(b),api),'replace',api));
 }
 assert.throws(()=>decode('{"version":1,"programs":[]}',api),/Program-only/);
 assert.deepEqual(read(s,api),JSON.parse(before).data);
});
test('quota failure rolls back prior deletions and writes',()=>{
 const s=fixture(),old=read(s,api),b=snapshot();
 b.data.composer=null;b.data.toneStars=['84:0:1','84:0:2'];
 s.setItem=function(k,v){if(k===keys.toneStars)throw Error('quota');this.set(k,v)};
 assert.throws(()=>restore(s,b,'replace',api),/preserved/);
 assert.deepEqual(read(s,api),old);
});
test('piece history survives repeated merges and invalid saved pieces are rejected',()=>{
 const s=fixture(),b=snapshot();
 b.data.composer.chat[0].text='Imported';
 b.data.composer.pieces=[{composition:{bpm:110},chat:[],savedAt:123,patternChoice:163,toneOverrides:{piano:'native:84:16:1'}}];
 restore(s,b,'merge',api);
 const c=restore(s,b,'merge',api).composer;
 assert.equal(c.pieces.length,2);
 assert.equal(c.pieces[0].patternChoice,163);
 assert.equal(c.pieces[1].chat[0].text,'Imported');
 assert.deepEqual(decode(encode(s,api),api).data.composer,c);
 b.data.composer.pieces[0].composition.bpm=-1;
 assert.throws(()=>decode(JSON.stringify(b),api));
});
