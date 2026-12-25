import {tr} from './i18n.mjs';
import {cli,check,read,local} from './lib.mjs';
export const kling='fal-ai/kling-video/v3/pro/image-to-video';
export function guard(id,input){
  const issues=[];
  if(id===kling){
    if(!input.start_image_url)issues.push(tr('Нужен стартовый кадр'));
    if(!!input.prompt===!!input.multi_prompt)issues.push(tr('Укажи либо prompt, либо multi_prompt'));
    if(input.multi_prompt&&input.end_image_url)issues.push(tr('Конечный кадр несовместим с multi_prompt'));
    if(Array.isArray(input.multi_prompt)&&input.multi_prompt.reduce((sum,x)=>sum+Number(x.duration),0)!==Number(input.duration))issues.push(tr('Сумма длительностей планов отличается от duration'));
    if(input.multi_prompt&&((input.shot_type??'customize')!=='customize'||!Array.isArray(input.multi_prompt)||!input.multi_prompt.length||
      input.multi_prompt.some(x=>!x.prompt||x.prompt.length>512||!(+x.duration>0))||input.multi_prompt.reduce((n,x)=>n+Number(x.duration),0)>15))issues.push(tr('Проверь многоплановую сцену и общую длину до 15 с'));
    if(typeof input.generate_audio!=='boolean')issues.push(tr('Задай generate_audio явно'));
    if(!Number.isInteger(+input.duration)||+input.duration<3||+input.duration>15)issues.push(tr('Задай длительность 3–15 с'));
  }
  return issues;
}
export function compare({need,models}){
  check(need&&Number.isFinite(need.duration)&&need.duration>0&&Array.isArray(models)&&models.length,tr('Нужны need.duration и models'));
  const results=models.map(m=>{
    const issues=[];
    check(typeof m.id==='string'&&m.id.trim(),tr('Не задан endpoint'));
    if(!m.source||!m.checked)issues.push(tr('Сверить схему и дату'));
    if(!Number.isFinite(m.maxDuration)||m.maxDuration<need.duration||m.minDuration>need.duration)issues.push(tr('Длина'));
    if(m.durations&&!m.durations.includes(need.duration))issues.push(tr('Недоступная длительность'));
    for(const k of ['first','last','multi','motion','audio','identity','product','camera'])
      if(need[k]&&m[k]!==true)issues.push(tr('Нет подтверждения ')+k);
    if(need.refs&&!(m.refs>=need.refs))issues.push(tr('Число референсов'));
    for(const k of ['resolution','ratio'])if(need[k]&&!m[k]?.includes(need[k]))issues.push(k);
    if(need.language&&(!m.languages?.includes(need.language)||m.audio!==true))issues.push(tr('Язык речи или звук'));
    if(m.id===kling){
      if(need.multi&&need.last)issues.push(tr('Несовместимы multi и last'));
      if(need.language&&!['zh','en'].includes(need.language))issues.push(tr('Речь будет переведена. Подготовь отдельную дорожку'));
    }
    const usd=Number.isFinite(m.usd)&&m.usd>=0?m.usd:null;
    if(need.limit!==undefined&&(usd===null||usd>need.limit))issues.push(tr('Не подтверждён предел'));
    return {id:m.id,source:m.source,checked:m.checked,usd,issues};
  });
  return {candidates:results.filter(x=>!x.issues.length).sort((a,b)=>(a.usd??Infinity)-(b.usd??Infinity)),excluded:results.filter(x=>x.issues.length),notice:tr('Сравнение по предоставленным данным. Перед сметой сверь актуальную схему и тариф. Разрешения на запуск нет.')};
}
if(import.meta.main)cli(file=>compare(read(local(file))));
