/* Roland RD-2000 factory Rhythm Pattern List (201 entries: 000–200).
 * Source: Roland RD-2000 Sound List (eng02), printed pages 18–19.
 * https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf
 * Names and drum-set assignments are factory metadata, not user-editable copies.
 */
(function(root){
  "use strict";
  const rows=[];
  function add(name){rows.push({number:rows.length,name,kit:""})}
  function series(prefix,first,last,separator=" "){
    for(let i=first;i<=last;i++)add(prefix+separator+i);
  }
  [
    "Metronome","8-Beat Pop1","8-Beat Pop2","8-Beat Pop3","8-Beat Pop4","8-Beat Pop5",
    "16-Beat Pop1","16-Beat Pop2","16-Beat Pop3","16-Beat Funk",
    "16-Bt Fusion1","16-Bt Fusion2","8-Beat Rock1","8-Beat Rock2",
    "16Beat Rock1","16Beat Rock2","Pop Ballad","Ballad 1","Ballad 2","Ballad 3",
    "Piano R&B 1","Piano R&B 2"
  ].forEach(add);
  series("Pop 1-",1,4,"");series("Pop 2-",1,5,"");
  series("Pop 3-",1,4,"");series("Pop 4-",1,2,"");
  series("Pop 5-",1,5,"");series("Pop 6-",1,2,"");
  series("Pop 7-",1,4,"");
  add("West Coast");series("Big Beat",1,3," ");
  series("Funk",1,3," ");series("Pop Funk",1,3," ");
  series("R&B",1,18," ");series("R&B Pop",1,6," ");
  add("Rockaballad");series("Shuffle",1,2," ");
  series("ShufflePop",1,5,"");add("Slow Beat");add("StraightRock");
  series("Back Beat",1,10," ");
  series("Jazz",1,5," ");series("Swing",1,4," ");
  ["Combo","Free Jazz","Acid Jazz","Motown","Gospel 1","Gospel 2",
   "Blues 1","Blues 2","Power Fusion","PowerfulRock","Progressive"].forEach(add);
  series("Rock",1,29," ");
  add("Latin Dance");series("Latin Pop",1,6," ");series("Salsa",1,2," ");
  ["Samba","Reggae","Fast Bossa","BossaNova 1","BossaNova 2","Mambo"].forEach(add);
  series("ElecDance",1,8," ");add("Dance");series("Rap",1,2," ");
  series("Hip Hop",1,5," ");add("Techno");series("Polka",1,2," ");
  add("Simple Waltz");series("Pop Waltz",1,4," ");
  ["2/4","3/4","4/4","5/4","6/4","7/4","5/8","6/8","7/8","9/8","12/8"]
    .forEach(sig=>add("Metro ("+sig+")"));
  if(rows.length!==201)throw Error("RD-2000 rhythm catalog must contain exactly 201 patterns; found "+rows.length);
  function kitAt(i){
    if(i===2||i===20||i===92||(i>=102&&i<=112)||(i>=185&&i<=189))return "Jazz Kit";
    if(i>=17&&i<=19)return "Machine Kit";
    if(i===21)return "Standard 3";
    if((i>=6&&i<=16)||(i>=48&&i<=51)||(i>=76&&i<=81)||(i>=85&&i<=90)||i===161||i===163||i===164)return "Standard 2";
    if((i>=52&&i<=57)||i===82||i===83||i===84||(i>=114&&i<=116)||(i>=152&&i<=160)||i===162||i===165||(i>=183&&i<=184))return "Standard 3";
    if((i>=58&&i<=75)||(i>=93&&i<=101))return "R&B Mini Kit";
    if(i===113)return "R&B Kit";
    if((i>=166&&i<=167)||(i>=170&&i<=173)||(i>=177&&i<=182))return "Machine Kit";
    if(i>=168&&i<=169)return "Dance Kit 1";
    if(i===174)return "HipHop Kit";
    if(i===175||i===176)return "Dance Kit 3";
    return "Standard 1";
  }
  function groupAt(i){
    if(i===0||i>=190)return "Metronome";
    // Patterns outside their main style blocks.
    if(i===9)return "Funk";
    if((i>=10&&i<=15)||i===91)return "Rock & Fusion";
    if(i===20||i===21)return "R&B";
    if(i===82)return "Pop & Ballad";
    if(i>=183)return "Waltz & Polka";
    if(i>=166)return "Electronic & Hip-Hop";
    if(i>=151)return "Latin & Reggae";
    if(i>=119)return "Rock & Fusion";
    if(i>=102)return "Jazz & Blues";
    if(i>=82&&i<=101)return "Shuffle & Backbeat";
    if(i>=58)return "R&B";
    if(i>=52)return "Funk";
    return "Pop & Ballad";
  }
  rows.forEach((r,i)=>{r.kit=kitAt(i);r.group=groupAt(i);});
  const checks={0:"Metronome",6:"16-Beat Pop1",20:"Piano R&B 1",52:"Funk 1",
    58:"R&B 1",75:"R&B 18",82:"Rockaballad",91:"StraightRock",
    102:"Jazz 1",107:"Swing 1",117:"Blues 1",122:"Rock 1",
    150:"Rock 29",158:"Salsa 1",163:"BossaNova 1",174:"Dance",
    190:"Metro (2/4)",197:"Metro (6/8)",200:"Metro (12/8)"};
  for(const [i,expected] of Object.entries(checks)){
    if(rows[+i].name!==expected)throw Error("Catalog mismatch at "+i+": "+rows[+i].name+" != "+expected);
  }
  // Match only published metadata. Numbered variants have no documented feel.
  function words(text){
    return String(text).toLowerCase().replace(/r\s*(?:&|and|n)\s*b\b/g,"rnb")
      .replace(/bossa\s*nova/g,"bossa").replace(/hip[\s-]*hop/g,"hiphop")
      .replace(/(\d+)[ -]?b(?:ea)?t/g,"$1beat").replace(/elecdance/g,"electronic dance")
      .replace(/shufflepop/g,"shuffle pop").replace(/straightrock/g,"straight rock")
      .replace(/([a-z])(\d)/g,"$1 $2").replace(/[^a-z0-9]+/g," ").trim();
  }
  const index=rows.filter(r=>r.group!=="Metronome").map(r=>({r,name:words(r.name)}));
  root.RD2000MatchRhythms=function(prompt,bpm,meter,stars=[]){
    const q=" "+words(prompt)+" ";
    const fast=/\b(fast|upbeat|uptempo|brisk)\b/.test(q)||bpm>=145&&!/\b(slow|gentle|relaxed)\b/.test(q);
    const triple=meter[0]===3&&meter[1]===4;
    if(!triple&&!(meter[0]===4&&meter[1]===4||meter[0]===2&&meter[1]===4))return [];
    const result=[];
    for(const {r,name} of index){
      if(triple!==name.includes("waltz"))continue;
      if(name.includes("polka")&&meter[0]!==2)continue;
      const tags=name.split(" ").filter(w=>!/^\d+$/.test(w)&&!["fast","slow","beat","free","simple","straight","piano","big","back","west","coast"].includes(w));
      const base=name.replace(/ \d+( \d+)?$/,"");
      const full=q.includes(" "+name+" "),phrase=q.includes(" "+base+" ");
      const hits=tags.filter(w=>q.includes(" "+w+" ")).length;
      if(!full&&!phrase&&!hits)continue;
      const variant=full&&name!==base?150:0;
      const speed=name==="fast bossa"?(fast?80:-60):0;
      const score=variant+(phrase?30:0)+hits*20+speed+(stars.includes(r.number)?15:0)-tags.length;
      result.push({r,score});
    }
    return result.sort((a,b)=>b.score-a.score||a.r.number-b.r.number).map(x=>x.r);
  };
  root.RD2000_RHYTHMS=Object.freeze(rows.map(x=>Object.freeze(x)));
})(typeof window!=="undefined"?window:this);
