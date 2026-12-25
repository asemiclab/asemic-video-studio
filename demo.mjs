import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const dir=process.argv[2]&&resolve(process.argv[2]);
const lang=process.argv[3]??'ru';
if(!dir||process.argv.length>4||!['ru','en'].includes(lang)||fs.existsSync(dir)){
  console.error('Use node demo.mjs NEW_DIRECTORY [en|ru] / Укажи новую папку');process.exit(1);
}
const src=join(import.meta.dirname,lang==='en'?'demo-en':'demo');
const names=['project.json','report.json','light.html','normal.json','focus.json','01.jpg','02.jpg','03.jpg','master.mp4','take-a.mp4','take-b.mp4'];
fs.mkdirSync(dir);
for(const f of names)fs.copyFileSync(join(src,f),join(dir,f),fs.constants.COPYFILE_EXCL);
const p=spawnSync(process.execPath,[join(import.meta.dirname,'asemic-video-studio/scripts/studio.mjs'),'review',join(dir,'project.json'),join(dir,'studio.html'),lang],{stdio:'inherit'});
if(p.error)throw p.error;
process.exitCode=p.status??1;
