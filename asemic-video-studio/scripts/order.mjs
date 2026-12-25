import {tr} from './i18n.mjs';
import {guard} from './models.mjs';
import {readFileSync, mkdirSync, writeFileSync, realpathSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {createHash, randomUUID} from 'node:crypto';

const check = (v, msg) => { if (!v) throw Error(msg); };
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const keys = (v, fields) => check(plain(v) && Object.keys(v).sort().join() === fields.split(' ').sort().join(), tr('Проверь поля заказа'));
function usd(s) {
  check(typeof s === 'string' && /^(0|[1-9]\d{0,8})(\.\d{1,6})?$/.test(s), tr('Некорректная сумма USD'));
  const [whole, fraction=''] = s.split('.');
  const units = BigInt(whole + fraction.padEnd(6,'0'));
  check(units > 0n, tr('Требуется положительная сумма'));
  return units;
}
const fmt = v => (v/1000000n).toString()+'.'+(v%1000000n).toString().padStart(6,'0').replace(/0{1,4}$/,'');
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const valid = s => typeof s === 'string' && s.trim() !== '';
try {
  const [action,file,code,limit] = process.argv.slice(2);
  check((action==='quote' && process.argv.length===4) || (action==='reserve' && process.argv.length===6), 'quote FILE | reserve FILE APPROVED_ID LIMIT_USD');
  const path = realpathSync(file);
  const order = JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
  keys(order,'project provider payer batch items');
  const {project,provider,payer,batch,items} = order;
  check([project,provider,payer,batch].every(valid) && Array.isArray(items) && items.length>0 && items.length<=16, tr('Нет реквизитов или неверное число позиций'));
  const ids = new Set();
  let total=0n;
  const lines=items.map((item,index)=>{
    keys(item,'id endpoint_id input usd');
    const {id,endpoint_id,input}=item;
    check(valid(id) && !ids.has(id) && valid(endpoint_id) && plain(input) && Object.keys(input).length, tr('Некорректная или повторная позиция'));
    const issues=guard(endpoint_id,input);
    check(!issues.length,issues.join('. '));
    ids.add(id);
    total+=usd(item.usd);
    return {index,id,endpoint_id,usd:item.usd};
  });
  const quote=digest(order).slice(0,20);
  const result={quote,project,provider,batch,items:lines,total_usd:fmt(total),status:'AWAIT_USER'};
  if(action==='reserve'){
    check(code===quote,tr('Заказ отличается от согласованной сметы'));
    check(total<=usd(limit),tr('Сумма превышает согласованный предел'));
    const dir=join(dirname(path),'.avs-orders');
    mkdirSync(dir,{recursive:true,mode:0o700});
    result.status='RESERVED_LOCALLY';
    result.reserved_at=new Date().toISOString();
    result.limit_usd=limit;
    for(const entry of lines) entry.submission_key=randomUUID();
    writeFileSync(join(dir,digest([project,batch])+'.json'),JSON.stringify(result,null,2),{flag:'wx',mode:0o600});
  }
  console.log(JSON.stringify(result,null,2));
} catch(e) {
  console.error('STOP:',e.code==='EEXIST'?tr('Заказ уже отмечен. Проверь статус исходных заданий.'):e instanceof SyntaxError?tr('Ошибка JSON'):e.message);
  process.exitCode=1;
}
