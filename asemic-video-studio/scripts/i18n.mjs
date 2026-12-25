import fs from 'node:fs';
import {settings} from './runtime.mjs';

export const strings=JSON.parse(fs.readFileSync(new URL('../assets/strings.en.json',import.meta.url),'utf8'));
export const language=process.env.AVS_LANG||settings().language||'auto';
if(!['auto','en','ru'].includes(language))throw Error('Use AVS_LANG=en, ru or auto');
export const english=language==='auto'?!Intl.DateTimeFormat().resolvedOptions().locale.startsWith('ru'):language==='en';
export const tr=key=>english&&Object.hasOwn(strings,key)?strings[key]:key;
