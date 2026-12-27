/* Only injected into bundled, trusted app pages by NativeController. */
(() => {
'use strict';
const call=(command,args={})=>window.webkit.messageHandlers.rd2000.postMessage({command,...args});
const devices=new Map();
class Characteristic extends EventTarget {
 constructor(device){super();this.device=device;this.properties={notify:true,write:true,writeWithoutResponse:false};}
 async startNotifications(){return this;}
 async writeValueWithResponse(value){return call('write',{bytes:Array.from(new Uint8Array(value.buffer||value,value.byteOffset||0,value.byteLength))});}
 async writeValue(value){return this.writeValueWithResponse(value);}
}
class Device extends EventTarget {
 constructor(info){super();this.id=info.id;this.name=info.name;this.characteristic=new Characteristic(this);this.gatt={
  connected:!!info.connected,
  connect:async()=>{const info=await call('connect',{id:this.id});this.characteristic.properties=info.properties;this.gatt.connected=true;return this.gatt;},
  disconnect:()=>{call('disconnect').catch(()=>{});this.gatt.connected=false;},
  getPrimaryService:async()=>({getCharacteristic:async()=>this.characteristic})
 };}
}
function getDevice(info){if(!devices.has(info.id))devices.set(info.id,new Device(info));return devices.get(info.id);}
Object.defineProperty(navigator,'bluetooth',{value:{
 requestDevice:async()=>getDevice(await call('pickAdapter')),
 getDevices:async()=>(await call('devices')).map(getDevice)
}});
window.RDNative={call,receive(event){
 if(event.type==='midi'){
  const d=devices.get(event.id);if(!d)return;
  d.characteristic.value=new DataView(Uint8Array.from(event.bytes).buffer);
  d.characteristic.dispatchEvent(new Event('characteristicvaluechanged'));
 }else if(event.type==='disconnect'){
  const d=devices.get(event.id);if(d){d.gatt.connected=false;d.dispatchEvent(new Event('gattserverdisconnected'));}
 }else if(event.type==='inactive'){
  window.RD2000ComposerAPI?.deactivate?.();window.RD2000RhythmsAPI?.deactivate?.();
 }
}};
// Blob downloads become a native share sheet, including JSON and MIDI files.
const objectURLs=new Map();
const createObjectURL=URL.createObjectURL.bind(URL),revokeObjectURL=URL.revokeObjectURL.bind(URL);
URL.createObjectURL=function(blob){const url=createObjectURL(blob);objectURLs.set(url,blob);return url};
URL.revokeObjectURL=function(url){objectURLs.delete(String(url));return revokeObjectURL(url)};
const click=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){
 if(this.download&&this.href.startsWith('blob:')){
  const name=this.download;
  const blob=objectURLs.get(this.href);
  if(!blob){alert('Export failed: this file is no longer available. Try exporting again.');return}
  new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);
  }).then(base64=>call('share',{name,base64})).catch(e=>alert('Export failed: '+e.message));
 }else click.call(this);
};
document.addEventListener('DOMContentLoaded',()=>{
 const css=document.createElement('link');css.rel='stylesheet';css.href='./native.css';document.head.appendChild(css);
 document.title='RD-2000++';
 if(location.pathname==='/sync.html'){
  document.body.classList.add('native-sync');
  const back=document.createElement('a');back.href='./phone.html';back.className='native-back';back.textContent='‹ Sounds';
  document.querySelector('main').prepend(back);
  document.querySelector('h1').textContent='Sync Program names';
  const walker=document.createTreeWalker(document.querySelector('main'),NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
   const node=walker.currentNode;
   if(node.parentElement?.tagName!=='SCRIPT')node.textContent=node.textContent.replaceAll('Bluefy','RD-2000++').replaceAll('iPhone browser storage','this iPhone');
  }
 }
 const heading=document.querySelector('header h1');if(heading)heading.textContent='RD-2000++';
 if(heading){
  const help=document.createElement('button');help.id='native-help';help.textContent='Help, privacy and licenses';
  help.setAttribute('aria-label','Help, privacy and licenses');
  document.getElementById('settings-actions').append(help);
  const description=document.querySelector('#soundsPane > p.sub');
  if(description)description.textContent=description.textContent.replace('this browser','this iPhone');
  const footer=document.querySelector('main > footer.sub');
  if(footer)footer.textContent='RD-2000++ · Independent MIDI controller';
  const dialog=document.createElement('dialog');dialog.id='guide';dialog.setAttribute('aria-label','Help and privacy');
  const bar=document.createElement('div'),back=document.createElement('button'),done=document.createElement('button');
  back.textContent='‹ Help';done.textContent='Done';done.onclick=()=>dialog.close();
  bar.append(back,done);
  const article=document.createElement('article');article.tabIndex=-1;
  dialog.append(bar,article);document.body.append(dialog);
  const pages=[['User guide & support','Support.md'],['Privacy policy','Privacy.md'],['Terms & notices','Notices.md'],['GNU GPL v3','GPL.txt']];
  let generation=0;
  function show(title){
   generation++;article.replaceChildren();dialog.scrollTop=0;
   const h=document.createElement('h2');h.textContent=title;article.append(h);article.focus();
  }
  async function read(title,file){
   show(title);back.hidden=false;
   const request=generation;
   try{
    const response=await fetch('./'+file),text=await response.text();
    if(request!==generation)return;
    if(!text)throw Error();
    if(file.endsWith('.txt')){
     const pre=document.createElement('pre');pre.textContent=text;article.append(pre);return;
    }
    for(const block of text.trim().split(/\n\n+/)){
     if(block.startsWith('# '))continue;
     const item=document.createElement(block.startsWith('## ')?'h3':'p');
     const line=block.replace(/^## /,'');let offset=0;
     for(const match of line.matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g)){
      const link=document.createElement('a');link.href=match[2];link.textContent=match[1];
      item.append(line.slice(offset,match.index),link);offset=match.index+match[0].length;
     }
     item.append(line.slice(offset));article.append(item);
    }
   }catch{if(request===generation)article.append('Unable to open this document.');}
  }
  function menu(){
   show('RD-2000++');back.hidden=true;
   for(const [title,file] of pages){
    const row=document.createElement('button');row.textContent=title;row.dataset.file=file;
    row.onclick=()=>read(title,file);article.append(row);
   }
  }
  back.onclick=menu;help.onclick=()=>{dialog.showModal();menu();};
 }
 const connect=document.getElementById('connection');if(connect)connect.textContent='Connect your MIDI adapter to control the RD-2000. Your library is available offline.';
 const pair=document.getElementById('pair');if(pair)pair.textContent='Connect MIDI';
 const settings=document.getElementById('co-settings');
 if(settings){
  settings.querySelector('summary').textContent='MIDI channels & sound setup';
  for(const p of settings.querySelectorAll(':scope > p'))if(p.textContent.includes('Bluefy')||p.textContent.includes('Without an OpenAI endpoint'))p.hidden=true;
  document.getElementById('co-retrySpeech').hidden=true;
 }
 const pane=document.getElementById('composePane');
 if(pane){
  const row=document.createElement('div');row.className='native-settings';
  const label=document.createElement('small');label.textContent='AI connection & voice';
  const button=document.createElement('button');button.textContent='AI settings';button.onclick=()=>call('aiSettings').catch(e=>alert(e.message));
  row.append(label,button);pane.prepend(row);
  const shortcut=button.cloneNode(true);
  shortcut.onclick=button.onclick;
  document.getElementById('settings-actions').prepend(shortcut);
 }
});
})();
