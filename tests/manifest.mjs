import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const dir=join(import.meta.dirname,'../asemic-video-studio');
const f=join(import.meta.dirname,'../skill-files.json');
const manifest={};
for(const name of fs.readdirSync(dir,{recursive:true}).sort()){
  const file=join(dir,name);
  if(fs.lstatSync(file).isFile())manifest[name.replaceAll('\\','/')]=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
fs.writeFileSync(f,JSON.stringify(manifest,null,2)+'\n');
