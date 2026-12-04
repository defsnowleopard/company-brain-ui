// Run locally; never paste the generated passwords into chat or commit .env.local.
const {randomBytes,createHmac}=require('node:crypto');
const fs=require('node:fs');
const path='.env.local';
let content=fs.existsSync(path)?fs.readFileSync(path,'utf8'):'';
const matches=content.match(/^CB_WORKSPACE_DEMO_SECRET=.*$/gm)||[];
if(matches.length>1)throw Error('Duplicate demo secret; resolve locally');
let secret=matches[0]?.split('=')[1]?.trim();
if(!secret){secret=randomBytes(32).toString('hex');fs.appendFileSync(path,`\nCB_WORKSPACE_DEMO_SECRET=${secret}\n`,{mode:0o600});}
if(!/^[a-f0-9]{64}$/.test(secret))throw Error('Invalid existing demo secret');
for(const account of ['owner','manager','employee','contractor','client-a','client-b'])console.log(`${account}: ${createHmac('sha256',secret).update('login:'+account).digest('hex').slice(0,32)}`);
console.log('Local synthetic accounts only. Keep passwords private. Restart the development server after setup.');
