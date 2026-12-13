import {account,PLANS,planLimits,weekStart,WEEK} from './billing.mjs';
import {GuardError} from './security.mjs';
const D=86400000,O=25200000,enc=new TextEncoder();
export const TOKENS={free:200000,plus:5000000,pro:7500000};
export const dayStart=(now=Date.now())=>Math.floor((now+O)/D)*D-O;
export const outputMax=mode=>({low:512,normal:1200,high:2400,ultra:2400}[mode]||512);
export const modeOf=v=>['low','normal','high','ultra'].includes(v)?v:'low';
const p=(d,s,...v)=>d.prepare(s).bind(...v);
export async function energyStatus(env,id,now=Date.now()){const a=await account(env,id.email,now),d=env.NOVA_BILLING,day=dayStart(now);const row=await p(d,'SELECT used,bonus FROM nova_daily WHERE email=? AND day=?',id.email,day).first();const wk=await p(d,'SELECT bonus FROM nova_week_bonus WHERE email=? AND week=?',id.email,a.week).first();const spec=planLimits(a),base=TOKENS[a.plan]*spec.multiplier,bonus=row?.bonus||0,used=row?.used||0,fileBonus=wk?.bonus||0;return {tokenLimit:base+bonus,tokenBase:base,tokenBonus:bonus,tokenUsed:used,tokenRemaining:Math.max(0,base+bonus-used),tokenResetAt:day+D,fileBonus,charLimit:spec.chars,multiplier:spec.multiplier,fileLimit:spec.bytes+fileBonus,fileRemaining:Math.max(0,spec.bytes+fileBonus-a.used)};}
export function reserveSize(messages,mode){return enc.encode(JSON.stringify(messages)).length+outputMax(mode)+1024;}
export function measuredUsage(usage,reserve){const n=usage?.total_tokens;return Number.isSafeInteger(n)&&n>0&&n<100000000?n:reserve;}
export function validateGuestMessages(b,a){const limit=planLimits(a).chars;if(!Array.isArray(b.messages)||!b.messages.length||b.messages.length>30||b.messages.some(m=>!m||typeof m.content!=='string'||!['user','assistant'].includes(m.role))||b.messages.at(-1).role!=='user')throw new GuardError('Tin nhắn không hợp lệ',400);if(b.messages.reduce((n,m)=>n+m.content.length,0)>limit)throw new GuardError('Vượt '+limit.toLocaleString('vi-VN')+' ký tự cho một lượt gửi gồm ngữ cảnh và file',413);return limit;}
export async function meteredChat(env,id,b,call,now=Date.now()){const mode=modeOf(b.mode),d=env.NOVA_BILLING,a=await account(env,id.email,now),day=dayStart(now);validateGuestMessages(b,a);if(mode==='low')return call({...b,mode:'low'});if(mode==='ultra'&&!PLANS[a.plan].ultra)throw new GuardError('Ultra yêu cầu Plus hoặc Pro',403);const reserve=reserveSize(b.messages,mode);await p(d,'INSERT OR IGNORE INTO nova_daily(email,day) VALUES(?,?)',id.email,day).run();
 const r=await p(d,"UPDATE nova_daily SET used=used+? WHERE email=? AND day=? AND used+?<=bonus+? AND EXISTS(SELECT 1 FROM nova_accounts WHERE email=? AND rev=? AND (plan='free' OR expires>?))",reserve,id.email,day,reserve,TOKENS[a.plan]*planLimits(a).multiplier,id.email,a.rev,now).run();if(!r.meta.changes)throw new GuardError('Không đủ token cho lượt này. Chọn Low hoặc nạp thêm token.',429);
 // Hold reservation if a network failure leaves actual provider usage unknown.
 const result=await call({...b,mode});const actual=measuredUsage(result.usage,reserve);await p(d,'UPDATE nova_daily SET used=MAX(0,used+?) WHERE email=? AND day=?',actual-reserve,id.email,day).run();return {...result,chargedTokens:actual,energy:await energyStatus(env,id)};
}
