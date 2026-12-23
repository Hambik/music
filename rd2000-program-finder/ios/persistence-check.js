const checks=[];
const check=(name,condition)=>{checks.push({name,passed:!!condition});if(!condition)throw Error('Failed: '+name)};
try {
 await new Promise(r=>setTimeout(r,400));
 check('Previous test process persisted its marker',localStorage.getItem('rd2000_ios_test_ready')==='true');
 const program=window.RD2000ProgramsAPI.list()[0];
 check('Program metadata survives app termination',program.name==='Simulator Blues'&&program.memo==='Smoke test memo'&&program.favorite);
 const composition=JSON.parse(localStorage.getItem('rd2000_composer_v1'))?.composition;
 check('Composition survives app termination',composition?.bpm===110&&composition.tracks.length>0);
 const backup=JSON.parse(localStorage.getItem('rd2000_ios_test_backup_v1'));
 check('Original library backup exists',backup&&typeof backup==='object');
 localStorage.clear();for(const [key,value] of Object.entries(backup))localStorage.setItem(key,value);
 window.RD2000ProgramsAPI.refresh();
 check('Test fixtures cleaned up',localStorage.getItem('rd2000_ios_test_ready')===null);
 return {checks};
} catch(error) { return {checks,error:String(error)}; }
