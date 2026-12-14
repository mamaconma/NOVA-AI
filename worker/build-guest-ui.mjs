import {readFile,writeFile} from 'node:fs/promises';
const names=['guest.html','guest.js','style.css','icon.svg','robots.txt','guest.webmanifest'];const entries=await Promise.all(names.map(async p=>['/'+p,await readFile(new URL('../docs/'+p,import.meta.url),'utf8')]));await writeFile(new URL('./guest-ui.mjs',import.meta.url),'export const ui='+JSON.stringify(Object.fromEntries(entries))+';\n');
