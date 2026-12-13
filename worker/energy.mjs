import {account,PLANS,weekStart,WEEK} from './billing.mjs';
import {GuardError} from './security.mjs';
const D=86400000,O=25200000,enc=new TextEncoder();
export const TOKENS={free:100000,plus:1000000,pro:5000000};
export const dayStart=(now=Date.now())=>Math.floor((now+O)/D)*D-O;
export const outputMax=mode=>({low:512,normal:1200,high:2400,ultra:2400}[mode]||512);
export const modeOf=v=>['low','normal','high','ultra'].includes(v)?v:'low';
const p=(d,s,...v)=>d.prepare(s).bind(...v);
export async function energyStatus(env,id,now=Date.now()){const a=await account(env,id.email,now),d=env.NOVA_BILLING,day=dayStart(now);const row=await p(d,'SELECT used,bonus FROM nova_daily WHERE email=? AND day=?',id.email,day).first();const wk=await p(d,'SELECT bonus FROM nova_week_bonus WHERE email=? AND week=?',id.email,a.week).first();const base=TOKENS[a.plan],bonus=row?.bonus||0,used=row?.used||0,fileBonus=wk?.bonus||0;return {tokenLimit:base+bonus,tokenBase:base,tokenBonus:bonus,tokenUsed:used,tokenRemaining:Math.max(0,base+bonus-used),tokenResetAt:day+D,fileBonus,fileLimit:PLANS[a.plan].bytes+fileBonus,fileRemaining:Math.max(0,PLANS[a.plan].bytes+fileBonus-a.used)};}
export function reserveSize(messages,mode){return enc.encode(JSON.stringify(messages)).length+outputMax(mode)+1024;}
export function measuredUsage(usage,reserve){const n=usage?.total_tokens;return Number.isSafeInteger(n)&&n>0&&n<100000000?n:reserve;}
export async function meteredChat(env,id,b,call,now=Date.now()){const mode=modeOf(b.mode);if(mode==='low')return call({...b,mode:'low'});if(!Array.isArray(b.messages)||!b.messages.length||b.messages.length>30||b.messages.some(m=>!m||typeof m.content!=='string'||m.content.length>12000||!['user','assistant'].includes(m.role))||JSON.stringify(b.messages).length>48000)throw new GuardError('Tin nhắn không hợp lệ',400);
 const d=env.NOVA_BILLING,a=await account(env,id.email,now),day=dayStart(now);if(mode==='ultra'&&!PLANS[a.plan].ultra)throw new GuardError('Ultra yêu cầu Plus hoặc Pro',403);const reserve=reserveSize(b.messages,mode);await p(d,'INSERT OR IGNORE INTO nova_daily(email,day) VALUES(?,?)',id.email,day).run();
 const r=await p(d,"UPDATE nova_daily SET used=used+? WHERE email=? AND day=? AND used+?<=bonus+? AND EXISTS(SELECT 1 FROM nova_accounts WHERE email=? AND rev=? AND (plan='free' OR expires>?))",reserve,id.email,day,reserve,TOKENS[a.plan],id.email,a.rev,now).run();if(!r.meta.changes)throw new GuardError('Không đủ token cho lượt này. Chọn Low hoặc nạp thêm token.',429);
 // Hold reservation if a network failure leaves actual provider usage unknown.
 const result=await call({...b,mode});const actual=measuredUsage(result.usage,reserve);await p(d,'UPDATE nova_daily SET used=MAX(0,used+?) WHERE email=? AND day=?',actual-reserve,id.email,day).run();return {...result,chargedTokens:actual,energy:await energyStatus(env,id)};
}
