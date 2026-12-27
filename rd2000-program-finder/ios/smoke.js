// Executed only by Debug builds launched with --smoke-test; no hardware writes.
const checks=[];
const check=(name,condition)=>{checks.push({name,passed:!!condition});if(!condition)throw Error('Failed: '+name);};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try {
await wait(800);
check('Native bridge loaded',!!window.RDNative);
check('App title',document.querySelector('header h1')?.textContent==='RD-2000++');
const settingsDialog=document.getElementById('app-settings');
const settingsOpen=document.getElementById('settings-open');
const settingsDone=document.getElementById('settings-done');
check('Backup lives outside Sounds',!document.querySelector('#soundsPane #library-panel')&&!!settingsDialog.querySelector('#library-panel'));
settingsOpen.click();
check('Global settings opens from Sounds',settingsDialog.open);
const bt=document.getElementById('bluetoothPanel');
check('Bluetooth lives in Settings',bt.closest('dialog')===settingsDialog&&bt.offsetHeight>0);
document.getElementById('native-help').click();
const guide=document.getElementById('guide');
for(const [file,phrase] of [['Support.md','Connect the piano'],['Privacy.md','Your choices'],['Notices.md','Software licenses'],['GPL.txt','GNU GENERAL PUBLIC LICENSE']]){
 guide.querySelector('[data-file="'+file+'"]').click();
 for(let i=0;i<20&&!guide.querySelector('article p,pre');i++)await wait(50);
 check('Offline document '+file,guide.open&&guide.textContent.includes(phrase)&&guide.scrollWidth<=guide.clientWidth+1);
 guide.querySelector('button').click();
}
guide.querySelector('div button:last-child').click();
settingsDone.click();
check('Help closes without leaving Sounds',!guide.open&&!document.getElementById('soundsPane').hidden);
check('Bundled Sounds module',!!window.RD2000SoundsAPI);
check('Bundled Rhythms module',!!window.RD2000RhythmsAPI);
check('Bundled Composer module',!!window.RD2000ComposerAPI);
const aiState=await window.RDNative.call('aiStatus');
check('Native RPC responds',typeof aiState.configured==='boolean');
check('Smoke profile has no live AI credentials',aiState.configured===false);
// Preserve the full library around multi-launch fixture checks.
const backupKey='rd2000_ios_test_backup_v1';
if(!localStorage.getItem(backupKey)){
 const original={};for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);original[key]=localStorage.getItem(key)}
 localStorage.setItem(backupKey,JSON.stringify(original));
}
const fixture={version:1,programs:[{index:0,name:'Simulator Blues',memo:'Smoke test memo',tags:'test piano',favorite:true}]};
const transfer=new DataTransfer();transfer.items.add(new File([JSON.stringify(fixture)],'fixture.json',{type:'application/json'}));
const input=document.getElementById('file');input.files=transfer.files;input.dispatchEvent(new Event('change'));await wait(200);
const imported=window.RD2000ProgramsAPI.list()[0];
check('Catalog import preserves notes and favorites',imported.name==='Simulator Blues'&&imported.memo==='Smoke test memo'&&imported.favorite);
check('Imported names remain unverified',imported.nameVerifiedAt===0&&imported.nameSource==='backup');
window.RD2000SoundsAPI.refresh();

let rejected=false;try{await window.RDNative.call('write',{bytes:[256]})}catch(e){rejected=true}
check('Native rejects invalid MIDI bytes',rejected);
const scope=document.getElementById('so-scope');scope.value='tone';scope.dispatchEvent(new Event('change'));
const search=document.getElementById('so-query');
check('Sounds search exists',!!search);
search.value='piano';search.dispatchEvent(new Event('input'));await wait(250);
check('Tone search results',document.getElementById('so-toneList').textContent.toLowerCase().includes('piano'));
search.value='';search.dispatchEvent(new Event('input'));scope.value='both';scope.dispatchEvent(new Event('change'));
document.getElementById('tabRhythms').click();await wait(100);
document.getElementById('connectionCheck').click();
check('Rhythms status opens Bluetooth settings',settingsDialog.open&&bt.offsetHeight>0);
settingsDone.click();
check('Rhythms tab opens',!document.getElementById('rhythmPane').hidden);
check('Rhythm results rendered',document.getElementById('rt-results').textContent.length>100);
document.getElementById('tabCompose').click();await wait(100);
check('Compose tab opens',!document.getElementById('composePane').hidden);
settingsOpen.click();
check('Compose settings include MIDI channels and Bluetooth',bt.offsetHeight>0&&settingsDialog.contains(document.getElementById('co-settings')));
settingsDone.click();
const mic=document.getElementById('co-mic'),promptField=document.getElementById('co-input');
const originalCall=window.RDNative.call;
let finishSpeech;
window.RDNative.call=(command,args)=>{
 if(command!=='speechStart')return originalCall(command,args);
 window.RDNative.receive({type:'speech',session:args.session,text:'piano'});
 return new Promise(resolve=>{finishSpeech=resolve});
};
try{
 promptField.value='add';
 mic.click();
 check('Partial speech appears immediately',promptField.value==='add piano'&&document.getElementById('co-send').disabled);
 finishSpeech('piano and bass');await wait(40);
 check('Dictation waits for review',promptField.value==='add piano and bass'&&!document.getElementById('co-send').disabled);
}finally{window.RDNative.call=originalCall}
check('Native voice control',document.getElementById('co-mic').textContent==='Speak');
check('Web credentials hidden',document.getElementById('co-accessToken').closest('.field').hidden);
// Local starter composition, then a follow-up edit must retain the arrangement.
document.getElementById('co-input').value='Make a 12-bar blues in 4/4 at 95 BPM';
document.getElementById('co-send').click();await wait(250);
let saved=JSON.parse(localStorage.getItem('rd2000_composer_v1'));
check('Offline composition created',saved?.composition?.bpm===95&&saved.composition.tracks.length>0);
const parts=saved.composition.tracks.map(t=>t.id).sort().join(',');
document.getElementById('co-input').value='change tempo to 110 BPM';document.getElementById('co-send').click();await wait(250);
saved=JSON.parse(localStorage.getItem('rd2000_composer_v1'));
check('Follow-up tempo edit persists',saved?.composition?.bpm===110);
check('Follow-up preserves parts',saved.composition.tracks.map(t=>t.id).sort().join(',')===parts);
const co=id=>document.getElementById('co-'+id);
check('Blues chooses an RD pattern first',co('pattern').selectedOptions[0].textContent.includes('Blues'));
const oldConfirm=window.confirm;
try{
 window.confirm=()=>false;
 await co('newPiece').onclick();
 check('New piece cancellation retains music',!co('preview').hidden);
 window.confirm=()=>true;
 await co('newPiece').onclick();
 check('New piece clears active arrangement and chat',co('preview').hidden&&!co('messages').textContent.includes('110 BPM'));
 co('input').value='Create a fast bossa nova groove at 150 bpm';co('send').click();await wait(100);
 check('Fast bossa uses factory pattern 162',co('pattern').value==='162');
 co('pieces').click();
 await co('saved').querySelector('button').onclick();
 const recalled=JSON.parse(localStorage.getItem('rd2000_composer_v1'));
 check('Recall restores previous chat and arrangement',recalled.composition.bpm===110&&co('messages').textContent.includes('110 BPM'));
 check('Switching pieces preserves other work',recalled.pieces.some(p=>p.composition?.bpm===150));
 co('pieces').click();
 co('saved').querySelector('div button:last-child').click();
 check('Delete removes only saved entry',!JSON.parse(localStorage.getItem('rd2000_composer_v1')).pieces.some(p=>p.composition?.bpm===150));
 co('done').click();
}finally{window.confirm=oldConfirm}
document.getElementById('export').click();
co('pattern').value='midi';co('pattern').dispatchEvent(new Event('change'));
check('Manual MIDI drums remain selectable',co('prepare').hidden&&co('pattern').value==='midi');
document.getElementById('co-exportMidi').click();
for(let i=0;i<30;i++){if((await window.RDNative.call('testExports')).length===2)break;await wait(100)}
const exports=await window.RDNative.call('testExports');
const jsonExport=exports.find(x=>x.name.endsWith('.json'));
check('JSON export reaches native file preparation',!!jsonExport);
const exportedCatalog=JSON.parse(atob(jsonExport.base64));
check('Exported catalog retains imported content',exportedCatalog.version===1&&exportedCatalog.programs.length===300&&exportedCatalog.programs[0].name==='Simulator Blues');
const midiExport=exports.find(x=>x.name.endsWith('.mid'));
check('MIDI export reaches native file preparation',!!midiExport&&atob(midiExport.base64).startsWith('MThd'));
settingsOpen.click();
document.querySelector('#library-panel summary').click();
check('Backup accessible from Compose',settingsDialog.open&&document.getElementById('library-save').offsetWidth>0);
document.getElementById('library-save').click();
let full;
for(let i=0;i<30&&!full;i++){
 await wait(100);
 full=(await window.RDNative.call('testExports')).find(x=>x.name.startsWith('RD2000-Full-'));
}
check('Full backup reaches the native share sheet',!!full);
const fullText=new TextDecoder().decode(Uint8Array.from(atob(full.base64),c=>c.charCodeAt(0)));
const library=JSON.parse(fullText).data;
check('Full backup includes Program metadata and current composition',library.programs.programs[0].tags==='test piano'&&library.composer.composition.bpm===110);
const picker=document.getElementById('library-file');
const backupTransfer=new DataTransfer();
backupTransfer.items.add(new File([fullText],'backup.json',{type:'application/json'}));
picker.files=backupTransfer.files;
await picker.onchange();
check('Restore previews without applying',!document.getElementById('library-preview').hidden&&document.getElementById('library-incoming').textContent.includes('1 arrangement'));
check('Preview fits Settings',settingsDialog.scrollWidth<=settingsDialog.clientWidth+1);
document.getElementById('library-cancel').click();
settingsDone.click();
check('Done returns to Compose',!settingsDialog.open&&!document.getElementById('composePane').hidden);
localStorage.setItem('rd2000_ios_test_ready','true');
document.activeElement?.blur();
check('No horizontal overflow',document.documentElement.scrollWidth<=innerWidth+1);
// A synthetic local three-page PDF exercises Apple PDFKit without any remote script.
const objects=[
 '<< /Type /Catalog /Pages 2 0 R >>',
 '<< /Type /Pages /Kids [3 0 R 6 0 R 7 0 R] /Count 3 >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
 '',
 '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>'
];
const stream='BT /F1 10 Tf 40 500 Td (0001 Concert Piano 84 0 1) Tj 300 0 Td (84 0 2 0002 Bright Piano) Tj ET';
objects[3]='<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream';
let pdf='%PDF-1.4\n',offsets=[0];
objects.forEach((object,index)=>{offsets.push(pdf.length);pdf+=(index+1)+' 0 obj\n'+object+'\nendobj\n'});
const xref=pdf.length;pdf+='xref\n0 8\n0000000000 65535 f \n';
for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,'0')+' 00000 n \n';
pdf+='trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
let pdfResult='';
try{await window.RD2000NativeSounds.importFile(new File([pdf],'fixture.pdf',{type:'application/pdf'}))}catch(error){pdfResult=error.message}
check('PDFKit rejects incomplete catalog after parsing',pdfResult.startsWith('Only 2 Tones'));

return {checks,page:location.href,viewport:{width:innerWidth,height:innerHeight}};

} catch(error) { return {checks,error:String(error),stack:error.stack}; }
