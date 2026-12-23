const checks=[];
const check=(name,condition)=>{checks.push({name,passed:!!condition});if(!condition)throw Error('Failed: '+name)};
try {
 await new Promise(r=>setTimeout(r,400));
 check('Sync page loaded from app bundle',location.pathname==='/sync.html');
 check('Sync page has native Bluetooth transport',!!window.RDNative&&!!navigator.bluetooth);
 check('Sync shares controller catalog',document.getElementById('catalogCount').textContent.startsWith('1 / 300'));
 check('Read and scan require MIDI connection',document.getElementById('readCurrent').disabled&&document.getElementById('scan').disabled);
 check('RDS backup import available',document.getElementById('backup').accept.includes('.rds'));
 check('Return link stays inside app',document.querySelector('a[href="./phone.html"]')!==null);
 check('Sync page has no horizontal overflow',document.documentElement.scrollWidth<=innerWidth+1);
 return {checks};
} catch(error) {return {checks,error:String(error)}};
