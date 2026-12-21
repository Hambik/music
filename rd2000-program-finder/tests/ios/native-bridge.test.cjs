const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
function harness(){
 const calls=[];
 class Anchor {click(){}}
 const context={EventTarget,Event,DataView,Uint8Array,Map,Array,Promise,console,URL:class extends URL {},
 navigator:{},HTMLAnchorElement:Anchor,document:{addEventListener(){}},window:{webkit:{messageHandlers:{rd2000:{postMessage:async body=>{
  calls.push(body);
  if(body.command==='pickAdapter')return {id:'adapter',name:'MD-BT01',connected:false};
  if(body.command==='devices')return [{id:'adapter',name:'MD-BT01',connected:false}];
  if(body.command==='connect')return {properties:{notify:true,write:true,writeWithoutResponse:false}};
  if(body.command==='write')return true;
 }}}}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../ios/native-bridge.js'),'utf8'),context);
 return {context,calls};
}
test('BLE bridge reuses devices, connects, and preserves typed-array boundaries',async()=>{
 const {context,calls}=harness();
 const device=await context.navigator.bluetooth.requestDevice();
 assert.equal((await context.navigator.bluetooth.getDevices())[0],device);
 await device.gatt.connect();assert.equal(device.gatt.connected,true);
 const service=await device.gatt.getPrimaryService();const characteristic=await service.getCharacteristic();
 const buffer=new Uint8Array([255,128,128,191,0,84,255]);
 await characteristic.writeValueWithResponse(buffer.subarray(1,6));
 assert.deepEqual(Array.from(calls.at(-1).bytes),[128,128,191,0,84]);
 assert.equal(characteristic.properties.writeWithoutResponse,false);
});
test('BLE notifications and disconnection reach the browser MIDI parser',async()=>{
 const {context}=harness();const device=await context.navigator.bluetooth.requestDevice();
 await device.gatt.connect();const characteristic=await(await device.gatt.getPrimaryService()).getCharacteristic();
 let bytes,disconnected=false;
 characteristic.addEventListener('characteristicvaluechanged',event=>{bytes=Array.from(new Uint8Array(event.target.value.buffer));});
 device.addEventListener('gattserverdisconnected',()=>{disconnected=true;});
 context.window.RDNative.receive({type:'midi',id:'adapter',bytes:[128,128,240,65,247]});
 assert.deepEqual(bytes,[128,128,240,65,247]);
 context.window.RDNative.receive({type:'disconnect',id:'adapter'});
 assert.equal(disconnected,true);assert.equal(device.gatt.connected,false);
});
test('Interruption stops composition and rhythm activity',()=>{
 const {context}=harness();let composer=0,rhythm=0;
 context.window.RD2000ComposerAPI={deactivate(){composer++}};
 context.window.RD2000RhythmsAPI={deactivate(){rhythm++}};
 context.window.RDNative.receive({type:'inactive'});
 assert.equal(composer,1);assert.equal(rhythm,1);
});
