// Generate the iOS copy from the existing Worker's source of truth.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'ai-backend/index.js'),'utf8').split('function cors(')[0];
const contract=vm.runInNewContext(source+'\nJSON.stringify({instructions:prompt,schema:responseSchema})');
const formatted=JSON.stringify(JSON.parse(contract),null,2)+'\n';
const file=path.join(root,'ios/compose-contract.json');
if(process.argv.includes('--check')){
 if(fs.readFileSync(file,'utf8')!==formatted)throw Error('Run node scripts/update-compose-contract.cjs after changing the Worker contract.');
 console.log('PASS: iOS and Worker composition contracts match.');
}else fs.writeFileSync(file,formatted);
