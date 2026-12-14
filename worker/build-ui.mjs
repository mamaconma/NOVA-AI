import {readFile,writeFile} from 'node:fs/promises';
const names=["index.html","guest.html","guest.js","billing-admin.html","billing-admin.js","qrcode.js","style.css","manifest.json","icon.svg","sw.js","robots.txt","app.js","context.js","artifact.js","storage.js","workspace.js","render.js","formats.js","studio.js","studio-preview.html"];
const entries=await Promise.all(names.map(async name=>['/'+name,await readFile(new URL('../docs/'+name,import.meta.url),'utf8')]));
await writeFile(new URL('./ui.mjs',import.meta.url),'/* Generated from allowlisted UI files. */\nexport const ui='+JSON.stringify(Object.fromEntries(entries))+';\n');
