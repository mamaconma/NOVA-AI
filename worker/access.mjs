import {GuardError,checkSecrets} from './security.mjs';
const enc=new TextEncoder(),dec=new TextDecoder(),cache=new Map();
function decode(s){if(typeof s!=='string'||! /^[A-Za-z0-9_-]+$/.test(s))throw Error('jwt');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),x=>x.charCodeAt(0));}
const parse=s=>JSON.parse(dec.decode(decode(s)));
// V7.2: independently validate signed Access application tokens from the header
// or, if the header is absent, the application cookie. Never trust an email header.
export async function accessIdentity(req,env,fetcher=fetch,onFailure=()=>{}){
 const fail=code=>{try{onFailure(code);}catch{}return null;};
 try{
  const issuer=String(env.ACCESS_TEAM_URL||'').trim().replace(/\/$/,''),aud=String(env.ACCESS_AUD||'').trim();
  if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||!aud)return fail('configuration');
  const header=req.headers.get('Cf-Access-Jwt-Assertion');
  const cookie=(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('CF_Authorization='))?.slice('CF_Authorization='.length);
  const token=header||cookie;
  if(!token||token.length>16000)return fail('missing-session');
  const p=token.split('.');if(p.length!==3)return fail('invalid-session');
  const h=parse(p[0]),v=parse(p[1]),now=Date.now()/1000;
  if(h.alg!=='RS256'||typeof h.kid!=='string'||!h.kid||h.kid.length>256)return fail('invalid-session');
  if(typeof v.iss!=='string'||v.iss.replace(/\/$/,'')!==issuer||!(Array.isArray(v.aud)?v.aud:[v.aud]).includes(aud)||v.type!=='app')return fail('session-scope');
  if(!Number.isFinite(v.exp)||v.exp<=now||!Number.isFinite(v.iat)||v.iat>now+60||(v.nbf!==undefined&&(!Number.isFinite(v.nbf)||v.nbf>now+30)))return fail('session-time');
  if(typeof v.email!=='string'||!v.email.includes('@')||v.email.length>254||typeof v.sub!=='string'||!v.sub)return fail('session-identity');
  let c=cache.get(issuer);
  const unknown=c&&!c.keys.some(k=>k.kid===h.kid&&k.kty==='RSA');
  if(!c||c.until<Date.now()||(unknown&&Date.now()-c.fetched>30000)){
   let r,j;
   try{r=await fetcher(issuer+'/cdn-cgi/access/certs',{redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)return fail('key-service');j=await r.json();}catch{return fail('key-service');}
   if(!Array.isArray(j.keys)||!j.keys.length)return fail('key-service');
   c={keys:j.keys,until:Date.now()+300000,fetched:Date.now()};if(cache.size>=8)cache.clear();cache.set(issuer,c);
  }
  const jwk=c.keys.find(k=>k.kid===h.kid&&k.kty==='RSA');if(!jwk)return fail('signing-key');
  let verified=false;
  try{const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);verified=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(p[2]),enc.encode(p[0]+'.'+p[1]));}catch{return fail('signature');}
  if(!verified)return fail('signature');
  return {email:v.email.trim().toLowerCase(),sub:v.sub};
 }catch{return fail('invalid-session');}
}
export function ownerIdentity(id,env){return !!id&&typeof env.OWNER_EMAIL==='string'&&id.email===env.OWNER_EMAIL.trim().toLowerCase();}
export async function guestChat(env,b,fetcher=fetch){if(env.GUEST_ENABLED!=='true')throw new GuardError('Chế độ khách chưa bật',403);const key=b.key,provider=b.provider||'openrouter',endpoints={openrouter:'https://openrouter.ai/api/v1/chat/completions',openai:'https://api.openai.com/v1/chat/completions',gemini:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',groq:'https://api.groq.com/openai/v1/chat/completions',mistral:'https://api.mistral.ai/v1/chat/completions',cerebras:'https://api.cerebras.ai/v1/chat/completions',deepseek:'https://api.deepseek.com/chat/completions',nvidia:'https://integrate.api.nvidia.com/v1/chat/completions',zai:'https://api.z.ai/api/paas/v4/chat/completions'};if(provider==='cloudflare'&&/^[a-f0-9]{32}$/i.test(b.accountId||''))endpoints.cloudflare='https://api.cloudflare.com/client/v4/accounts/'+b.accountId+'/ai/v1/chat/completions';if(!Object.hasOwn(endpoints,provider)||typeof key!=='string'||key.length<20||key.length>512||/\s/.test(key)||(provider==='openrouter'&&!key.startsWith('sk-or-v1-'))||(provider==='openai'&&!key.startsWith('sk-')))throw new GuardError('Nhập API Key cá nhân hợp lệ',400);checkSecrets({key},env);const model=String(b.model||(provider==='openrouter'?'openrouter/free':''));if(!(provider==='cloudflare'?/^@cf\/[a-zA-Z0-9_./:-]{1,145}$/.test(model):/^[a-zA-Z0-9_./:-]{1,150}$/.test(model)))throw new GuardError('Nhập model hợp lệ của nhà cung cấp',400);if(!Array.isArray(b.messages)||!b.messages.length||b.messages.length>30||b.messages.some(m=>!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||m.content.length>240000)||b.messages.reduce((n,m)=>n+m.content.length,0)>240000)throw new GuardError('Tin nhắn không hợp lệ',400);const messages=b.messages.map(m=>({role:m.role,content:m.content}));checkSecrets(messages,env);if(messages.some(m=>m.content.includes(key)))throw new GuardError('Không đưa API Key vào nội dung chat',400);const paid=b.paid===true;if(!paid&&(provider!=='openrouter'||(model!=='openrouter/free'&&!model.endsWith(':free'))))throw new GuardError('Đồng ý với chi phí API cá nhân hoặc chọn model OpenRouter miễn phí',403);const cap=({low:512,normal:1200,high:2400,ultra:2400}[b.mode]||512);const body={model,messages,...(provider==='openai'?{max_completion_tokens:cap}:{max_tokens:cap}),...(provider==='openrouter'?{provider:{allow_fallbacks:false,...(paid?{}:{max_price:{prompt:0,completion:0}})}}:{})};const r=await fetcher(endpoints[provider],{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(45000),body:JSON.stringify(body)});if(!r.ok)throw new GuardError('Nhà cung cấp từ chối yêu cầu ('+r.status+'). Kiểm tra key, quota hoặc credit của bạn.',r.status===429?429:r.status===402?402:502);const j=await r.json(),answer=j.choices?.[0]?.message?.content;if(typeof answer!=='string'||!answer.trim()||answer.includes(key))throw new GuardError('Kết quả không hợp lệ',502);checkSecrets({answer},env);return {answer:answer.slice(0,200000),model:String(j.model||model).slice(0,200),usage:j.usage||null};}
