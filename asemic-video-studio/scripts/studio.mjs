import {strings,language,tr} from './i18n.mjs';
import fs from 'node:fs';
import {dirname,resolve,relative,extname,sep,join,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {check,cli,local,rate,read,write,target} from './lib.mjs';
import {render} from './edit.mjs';
const modes={
  brand:['Образ бренда','Что человек запомнит по последнему кадру?','Визуальный мотив из первого плана возвращается в финале'],
  product:['Продукт','Какая деталь отличает изделие?','Показать механизм и наблюдаемый результат в одной причинной цепочке'],
  ad:['Реклама','Что заинтересует покупателя с первого действия?','Показать товар в работе, подтвердить обещание и оставить время для призыва'],
  corporate:['Компания','Кто отвечает за результат?','Связать героя, процесс и проверяемый результат'],
  greeting:['Поздравление','Кто поздравляет и кто получает подарок?','Проверить адресата и сделать паузу после пожелания'],
  demo:['Демонстрация','Какое действие можно повторить?','Исходное состояние, одно действие, читаемый результат реальной сборки'],
  film:['Короткий фильм','Чего хочет герой и что ему мешает?','Поворот меняет действие героя и смысл финала']
};
const repairs={
  tempo:'Переставить склейку и проверить длину реплики на аниматике',
  logo:'Сверить оригинал, трек и маску, заменить локально',
  voice:'Проверить произношение и заменить только реплику, затем проверить губы',
  camera:'Упростить траекторию. Оставить один главный вектор движения',
  identity:'Сравнить с утверждённым ракурсом. Выделить диапазон смены лица',
  geometry:'Проверить прототип, сменить ракурс или использовать съёмку либо CAD',
  continuity:'Сопоставить стык, поменять точку склейки или поставить перебивку',
  sound:'Сверить исходный микс и смещение дорожек',flash:'Проверить соседние кадры и экспозицию',
  text:'Наложить точную надпись локально и проверить на телефоне'
};
const hash=obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex');
const valid=s=>typeof s==='string'&&s.trim().length>0;
const unique=(arr,label)=>check(Array.isArray(arr)&&arr.every(x=>valid(x.id))&&new Set(arr.map(x=>x.id)).size===arr.length,tr('Проверь ID ')+label);
export function inspect(p){
  check(Object.hasOwn(modes,p.mode)&&valid(p.title)&&valid(p.project),tr('Нужны project, title и mode'));
  const hz=rate(p.fps);
  unique(p.passports,tr('паспортов'));unique(p.shots,tr('планов'));
  check(p.shots.length,tr('Нет планов'));
  const gaps=['audience','goal','ending'].filter(k=>!valid(p[k]));
  if(p.mode==='ad')for(const k of ['hook','proof','cta'])if(!valid(p[k]))gaps.push(k);
  const assets=new Map(p.passports.map(a=>[a.id,a]));
  for(const a of p.passports){
    check(['person','product','place','environment','prop','camera'].includes(a.type),tr('Тип паспорта ')+a.id);
    if(!a.fixed||!Object.keys(a.fixed).length||!a.source)gaps.push(a.id+' — свойства или источник');
  }
  let elapsed=0,frames=0;
  const shots=p.shots.map((s,i)=>{
    const risks=[],joins=[],before=frames;
    check(Number.isFinite(s.duration)&&s.duration>0,tr('Длина ')+s.id);
    elapsed+=s.duration;frames=Math.round(elapsed*hz);
    check(frames>before,tr('План короче кадра ')+s.id);
    unique(s.takes??[],s.id);
    for(const t of s.takes??[]){
      check(valid(t.file)&&!['Фильм','Эталон'].includes(t.id),tr('Проверь файл и ID дубля ')+s.id);
      check(t.start===undefined||Number.isFinite(t.start)&&t.start>=0,tr('Начало дубля ')+t.id);
      check(t.mute===undefined||typeof t.mute==='boolean',tr('Проверь mute ')+t.id);
      for(const field of ['billedUSD','estimateUSD'])check(t[field]==null||Number.isFinite(t[field])&&t[field]>=0,tr('Проверь ')+field+' '+t.id);
    }
    if(s.selected)check(s.takes?.some(t=>t.id===s.selected),tr('Нет выбранного дубля ')+s.id);
    for(const k of ['action','purpose','emotion','camera','physics','method'])if(!valid(s[k]))risks.push('Уточнить '+k);
    for(const id of s.refs??[])check(assets.has(id),tr('Нет паспорта ')+id);
    if(s.complex&&(!s.first||!s.last))risks.push('Нужны оба состояния действия');
    if(s.lineSeconds>s.duration)risks.push('Реплика длиннее плана');
    if(s.equipment&&!s.technicalReview)risks.push('Проверить оборудование по прототипу');
    if(s.motions>1&&s.precise)risks.push('Сложное движение с точной деталью. Рассмотреть отдельный крупный план');
    if(s.risks?.length&&!s.fallback)risks.push('Подготовить запасной способ съёмки');
    const prev=p.shots[i-1];
    if(prev&&!s.transitionReason){
      for(const [key,val] of Object.entries(prev.exit??{}))
        if(JSON.stringify(s.entry?.[key])!==JSON.stringify(val))joins.push(key+' — '+JSON.stringify(val)+' → '+JSON.stringify(s.entry?.[key]??'не задано'));
    }
    const fixes=(s.defects??[]).map(d=>({defect:d,action: Object.hasOwn(repairs,d)?repairs[d]:'Локализовать по кадрам и проверить вручную'}));
    return {id:s.id,from:before,to:frames,risks:[...risks,...(s.risks??[])],joins,fixes};
  });
  return {direction:modes[p.mode],gaps,frames,seconds:frames/hz,shots};
}
function example(mode){
  check(Object.hasOwn(modes,mode),tr('Режимы ')+Object.keys(modes).join(', '));
  return {project:'study-01',title:tr('Проба света'),mode,width:1280,height:720,fps:24,audience:tr('Посетители выставки'),goal:tr('Показать управление светом'),ending:tr('Освещённый стол'),
    hook:tr('В темноте слышен щелчок'),proof:tr('Свет падает на стол'),cta:tr('Попробовать на стенде'),
    passports:[{id:'P1',type:'product',source:'frame.png',fixed:{material:tr('матовый металл'),color:tr('графит')}}],
    shots:[{id:'S01',duration:3,action:tr('Включается лампа'),purpose:tr('Показать изменение света'),emotion:tr('Ожидание'),camera:tr('Неподвижный средний план'),physics:tr('Тень направлена от лампы'),method:tr('Съёмка'),refs:['P1'],first:'frame.png',exit:{light:'on'},takes:[]}]};
}
function studio(action,file,out,arg){
  if(action==='new'){write(out,example(file));return {created:out}}
  const src=local(file),base=dirname(src),p=read(src),report=inspect(p);
  if(action==='inspect'){
    report.direction=report.direction.map(tr);
    report.gaps=report.gaps.map(g=>g.replace(/ — свойства или источник$/,tr(' — свойства или источник')));
    for(const [i,s] of report.shots.entries()){
      const generated=s.risks.length-(p.shots[i].risks?.length??0);
      s.risks=s.risks.map((v,j)=>j>=generated?v:tr(v).replace(/^Уточнить /,tr('Уточнить ')));
      s.joins=s.joins.map(v=>v.replace(/"не задано"$/,()=>JSON.stringify(tr('не задано'))));
      s.fixes.forEach(f=>f.action=tr(f.action));
    }
    return report;
  }
  if(action==='animatic'||action==='cut'){
    const clips=p.shots.map(s=>{
      if(action==='animatic')return {mode:'still',file:s.first,duration:s.duration};
      const t=s.takes?.find(t=>t.id===s.selected);
      check(t,tr('Выбери дубль ')+s.id);
      return {file:t.file,start:t.start??0,end:(t.start??0)+s.duration,mute:t.mute??false};
    });
    check(out,tr('Нужен путь для MP4'));
    return render({width:p.width,height:p.height,fps:p.fps,clips,narration:p.narration},base,out);
  }
  if(action==='choose'){
    const decisions=read(local(arg)),snapshot=reviewData(p,base,report);
    check(decisions.version===snapshot.version&&decisions.project===p.project,tr('Состав проекта изменился, открой актуальную версию'));
    const history=p.history??=[],before=history.length;
    check(Array.isArray(decisions.picks)&&Array.isArray(decisions.notes),tr('Проверь формат решений'));
    const ids=new Set();
    for(const choice of decisions.picks){
      check(!ids.has(choice.shot)&&p.shots.find(x=>x.id===choice.shot)?.takes?.some(t=>t.id===choice.take),tr('Неизвестный или повторный выбор'));
      ids.add(choice.shot);
    }
    for(const n of decisions.notes){
      const s=snapshot.shots.find(x=>x.id===n.shot);
      check(s&&valid(n.text)&&n.text.length<=800&&Number.isInteger(n.frame)&&n.frame>=0,tr('Проверь комментарий'));
      check(n.take==='Фильм'?snapshot.master&&n.frame>=s.from&&n.frame<s.to:
        (n.take==='Эталон'||s.takes.some(t=>t.id===n.take))&&n.frame<s.to-s.from,tr('Кадр или дубль не относится к плану'));
    }
    for(const s of p.shots){
      const choice=decisions.picks?.find(x=>x.shot===s.id);
      if(!choice)continue;
      check(s.takes?.some(t=>t.id===choice.take),tr('Неизвестный дубль'));
      if(choice.take!==s.selected){
        history.push({shot:s.id,previous:s.selected??null,take:choice.take,time:new Date().toISOString(),version:snapshot.version});
        s.selected=choice.take;
      }
    }
    p.history=history; p.comments=[...(p.comments??[]),...(decisions.notes??[]).map(n=>({...n,version:snapshot.version}))];
    if(history.length!==before&&p.master){p.previousMaster=p.master;delete p.master;delete p.qc}
    check(dirname(resolve(out))===base,tr('Сохрани проект рядом с исходной версией'));
    write(out,p);return {history,comments:p.comments.length};
  }
  if(action==='review'){
    const html=target(out,'.html');
    check(dirname(html)===base,tr('HTML должен лежать рядом с проектом'));
    const data=reviewData(p,base,report);
    const preferred=arg??language;
    check(['auto','ru','en'].includes(preferred),'review PROJECT NEW.html [en|ru|auto]');
    const template=reviewTemplate(preferred);
    write(html,template.replace('/*DATA*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')));
    return {html,version:data.version};
  }
  throw Error('new MODE OUT.json | inspect PROJECT | animatic / cut PROJECT NEW.mp4 | review PROJECT NEW.html [en|ru|auto] | choose PROJECT NEW.json DECISIONS.json');
}
function reviewTemplate(preferred){
  const dir=join(import.meta.dirname,'../assets');
  const asset=name=>fs.readFileSync(join(dir,'brand',name));
  const licenses=['Inter','Manrope','JetBrainsMono'].map(name=>
    asset(name+'-OFL.txt').toString('utf8').replaceAll('--','- -')).join('\n');
  return fs.readFileSync(join(dir,'review.html'),'utf8')
    .replace('/*LANG*/"auto"',()=>JSON.stringify(preferred))
    .replace('/*STRINGS*/{}',()=>JSON.stringify(strings).replaceAll('<','\\u003c'))
    .replace('<!--FONT_LICENSES-->',()=>'<!--\n'+licenses+'\n-->')
    .replace(/brand\/([a-zA-Z0-9-]+\.(svg|woff2))/g,(_,name,format)=>{
      const mime=format==='svg'?'image/svg+xml':'font/woff2';
      return 'data:'+mime+';base64,'+asset(name).toString('base64');
    });
}
function reviewData(p,base,report){
  const media=file=>{
    if(!file)return null;
    const path=local(file,base),rel=relative(base,path);
    check(!rel.startsWith('..')&&!/[:]/.test(rel)&&/^\.(mp4|webm|mov|png|jpe?g|webp)$/i.test(extname(path)),tr('Медиа проекта вне папки или неизвестный формат'));
    const stat=fs.statSync(path);
    return {url:rel.split(sep).map(encodeURIComponent).join('/'),size:stat.size,modified:stat.mtimeMs};
  };
  const data={project:p.project,title:p.title,goal:p.goal,fps:rate(p.fps),report,master:media(p.master),
    history:p.history??[],comments:p.comments??[],budget:p.budgetUSD,passports:p.passports.map(({id,type,fixed})=>({id,type,fixed})),
    shots:p.shots.map((s,i)=>({id:s.id,action:s.action,purpose:s.purpose,camera:s.camera,duration:s.duration,first:media(s.first),last:media(s.last),selected:s.selected,...report.shots[i],
      takes:(s.takes??[]).map(t=>({id:t.id,model:t.model,start:t.start??0,mute:!!t.mute,media:media(t.file),billed:t.billedUSD,estimate:t.estimateUSD,issue:t.issue}))}))};
  if(p.qc&&p.master){
    const qc=read(local(p.qc,base));
    check(qc.meta?.video&&Array.isArray(qc.review)&&Array.isArray(qc.errors),tr('Нужен отчёт qc.mjs'));
    check(Math.abs(report.seconds-qc.meta.duration)<1/data.fps,tr('Проверь длину отчёта и мастера'));
    data.qc={errors:qc.errors,review:qc.review,peak:qc.peak,loudness:qc.loudness};
  }
  const voice=p.narration?fs.statSync(local(p.narration,base)):null;
  data.version=hash([p,data,voice?.mtimeMs,voice?.size]).slice(0,20);return data;
}
if(import.meta.main)cli(studio);
