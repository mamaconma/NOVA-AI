import {ownerSources,ownerProbe,ownerHealth,diagnosticOnce} from './owner-probe.mjs';
import {qrConfig} from './checkout.mjs';
import {guestTool} from './public-tools.mjs';
import {probeResource,changeResource} from './commerce.mjs';
import {enroll,shopStatus,manualOrder,manualDetail,manualDecide,marketAdmin,purchaseHistory,passNetwork,saveMarket,saveResource,sharedChat,passChat} from './commerce.mjs';
import {energyStatus,meteredChat} from './energy.mjs';
import {ready as paymentReady,autoOrders,makeOrder,getOrder,reconcile} from './zalopay.mjs';
import {planStatus,newOrder,orderDetails,freeReset,adminOrders,adminDecide,uploadText} from './billing.mjs';
import {authConfig,googleLogin,verifySession} from './auth.mjs';
import {repoRead,webSearch,speech,toolStatus,ToolError} from './tools.mjs';
import {secureResponse,readJson,GuardError,safeEqual,issueOwner,verifyOwner,sessionCookie,getCookie,rate,checkSecrets,validAsset,issueMfa,verifyMfa,mfaCookie,getMfaCookie} from './security.mjs';
import {accessIdentity,ownerIdentity,guestChat} from './access.mjs';
import {ui} from './ui.mjs';
export async function verifiedIdentity(req,env,ctx,onFailure=()=>{}){if(ctx?.access){try{const expected=String(env.ACCESS_AUD||'').trim(),actual=ctx.access.aud;if(!expected||!(Array.isArray(actual)?actual:[actual]).includes(expected)){onFailure('session-scope');return null;}const id=await ctx.access.getIdentity();if(typeof id?.email!=='string'||!id.email.includes('@')||typeof id.user_uuid!=='string'||!id.user_uuid||id.service_token_status===true){onFailure('session-identity');return null;}return {email:id.email.trim().toLowerCase(),sub:id.user_uuid};}catch{onFailure('access-context');return null;}}return accessIdentity(req,env,fetch,onFailure);}
function uiAsset(path,method){const p=path==='/'?'/index.html':path;if(!Object.hasOwn(ui,p))return new Response('Not found',{status:404});const ext=p.split('.').at(-1),types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',svg:'image/svg+xml',txt:'text/plain; charset=utf-8'};return new Response(method==='HEAD'?null:ui[p],{headers:{'Content-Type':types[ext]||'application/octet-stream'}});}
const endpoints={mistral:'https://api.mistral.ai/v1/chat/completions',cerebras:'https://api.cerebras.ai/v1/chat/completions',deepseek:'https://api.deepseek.com/chat/completions',openai:'https://api.openai.com/v1/chat/completions',gemini:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',groq:'https://api.groq.com/openai/v1/chat/completions',openrouter:'https://openrouter.ai/api/v1/chat/completions'};
const keyName={mistral:'MISTRAL_KEY',cerebras:'CEREBRAS_KEY',deepseek:'DEEPSEEK_KEY',openai:'OPENAI_KEY',gemini:'GEMINI_KEY',groq:'GROQ_KEY',openrouter:'OPENROUTER_KEY'};
let cache={until:0,models:[]};
function credentials(env,provider){const name=keyName[provider];return [...new Set([env[name],env[name+'_BACKUP']].filter(x=>typeof x==='string'&&x.trim()))];}
export async function catalog(env,fetcher=fetch,paid=false){
 const models=[]; const add=(provider,model)=>models.push({id:provider+':'+model,provider,model});
 if(credentials(env,'gemini').length) for(const m of (env.GEMINI_MODELS||'').split(',').map(x=>x.trim()).filter(x=>/^gemini-[\w.-]+$/.test(x)).slice(0,2))add('gemini',m);
 if(credentials(env,'groq').length){add('groq','openai/gpt-oss-120b');add('groq','openai/gpt-oss-20b');}
 if(credentials(env,'openrouter').length){
  if(cache.until<Date.now())try{const r=await fetcher('https://openrouter.ai/api/v1/models',{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('catalog');const j=await r.json();cache={until:Date.now()+300000,models:(j.data||[]).filter(m=>typeof m.id==='string'&&m.architecture?.output_modalities?.includes('text')&&m.architecture?.input_modalities?.includes('text')&&m.context_length>=8192).map(m=>({model:m.id,name:String(m.name||m.id),context:m.context_length,free:m.id.endsWith(':free')&&Number(m.pricing?.prompt)===0&&Number(m.pricing?.completion)===0,price:{prompt:m.pricing?.prompt,completion:m.pricing?.completion}}))};}catch{}
  for(const m of cache.models.filter(m=>m.free||(paid&&env.ENABLE_EXTRA_APIS==='true')).sort((a,b)=>Number(b.free)-Number(a.free)))models.push({id:'openrouter:'+m.model,provider:'openrouter',...m});add('openrouter','openrouter/free');
 }
 if(env.ENABLE_EXTRA_APIS==='true')for(const provider of ['mistral','cerebras','deepseek','openai'])if(credentials(env,provider).length)for(const model of (env[provider.toUpperCase()+'_MODELS']||'').split(',').map(x=>x.trim()).filter(x=>/^[\w./:-]+$/.test(x)).slice(0,2))add(provider,model);
 return [...new Map(models.map(m=>[m.id,m])).values()];
}
const blocked=new Map();
function retrySeconds(r){let v=r.headers.get('retry-after');return v?Math.min(86400,Math.max(30,Number(v)||((Date.parse(v)-Date.now())/1000)||300)):300;}
export async function route(env,models,messages,preferred,fetcher=fetch,options={}){
 const traces=[];const ordered=[...models].filter(m=>m.free!==false||m.id===preferred).sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred)) .slice(0,8);const failed=new Set();const deadline=Date.now()+85000;
 for(const m of ordered){
  if(failed.has(m.provider)|| (blocked.get(m.provider)||0)>Date.now()){traces.push({id:m.id,status:'cooldown'});continue;}
  if(Date.now()>deadline)break;
  const keys=credentials(env,m.provider);
  if(!keys.length)continue;
  try{
   const payload={model:m.model,messages,max_tokens:options.stage==='plan'||options.stage==='review'&&options.mode==='high'?1800:['high','ultra'].includes(options.mode)?4000:options.mode==='normal'?2800:1600,...(m.provider==='openrouter'?{provider:{allow_fallbacks:true,...(m.free===false&&options.paid===true?{}:{max_price:{prompt:0,completion:0}})}}:{})};
   if(m.provider==='openai'){payload.max_completion_tokens=payload.max_tokens;delete payload.max_tokens;}
   const request=key=>fetcher(endpoints[m.provider],{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(Math.max(1000,Math.min(25000,deadline-Date.now())))});
   let r=await request(keys[0]);
   if(r.status===401&&keys.length>1){traces.push({id:m.id,status:'credential-recovery'});r=await request(keys[1]);}
   /* quota/rate limit and authorization policy never trigger key rotation */
   /* old request removed */
   if(!r.ok){traces.push({id:m.id,status:r.status});if([429,402,401,403].includes(r.status)){failed.add(m.provider);if(r.status===429||r.status===402)blocked.set(m.provider,Date.now()+retrySeconds(r)*1000);}continue;}
   const j=await r.json();const answer=j.choices?.[0]?.message?.content;if(typeof answer!=='string'||!answer.trim()){traces.push({id:m.id,status:'empty'});continue;}checkSecrets({answer},env);return {ok:true,answer:answer.slice(0,200000),model:m.id,actualModel:String(j.model||m.model).slice(0,200),traces,usage:j.usage||null};
  }catch(e){traces.push({id:m.id,status:e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':e instanceof GuardError?'response-blocked':e?.name==='SyntaxError'?'invalid-json':'transport'});failed.add(m.provider);}
 }
 return {ok:false,traces,error:'Không có AI khả dụng. Kiểm tra key, model, hạn mức hoặc thử lại sau.'};
}
export default {async scheduled(event,env,ctx){ctx.waitUntil(diagnosticOnce(env));},async fetch(req,env,ctx){
 const u=new URL(req.url),path=u.pathname,origin=req.headers.get('Origin'),localOrigin=u.origin,legacy=env.OWNER_ACCESS_REQUIRED!=='true'&&env.STRICT_PRIVATE!=='true'&&env.ALLOWED_ORIGIN,fromLegacy=!!legacy&&origin===legacy;
 const headers={'Content-Type':'application/json; charset=utf-8','Vary':'Origin','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type',...(fromLegacy?{'Access-Control-Allow-Origin':origin}:{})};
 const json=(v,status=200,more={})=>secureResponse(new Response(JSON.stringify(v),{status,headers:{...headers,...more}}));
 const deny=(status=403)=>json({error:'Truy cập không được phép'},status);
 try{
  if(u.protocol!=='https:'&&u.hostname!=='localhost')return deny();
  const separateGuest=env.NOVA_GUEST_ORIGIN==='https://nova-guest.error404best404.workers.dev';
  if(separateGuest&&path.startsWith('/guest/'))return json({error:'Phiên bản khách đã chuyển sang địa chỉ mới'},410);
  if(separateGuest&&path==='/guest.html'&&['GET','HEAD'].includes(req.method))return secureResponse(new Response(null,{status:302,headers:{Location:env.NOVA_GUEST_ORIGIN+'/'}}));
  if(validAsset(path)&&['GET','HEAD'].includes(req.method)&&(!origin||origin===localOrigin)){
   if(env.OWNER_ACCESS_REQUIRED==='true'){
    let sessionIssue='unknown';const assetIdentity=await verifiedIdentity(req,env,ctx,code=>{sessionIssue=code;});if(!assetIdentity){if(path==='/'||path==='/index.html'){return json({error:'Không xác minh được phiên Cloudflare Access',code:sessionIssue,help:'Gửi mã lỗi này cho quản trị viên. Không gửi OTP, cookie hoặc token.'},403);}return deny();}
    if(!ownerIdentity(assetIdentity,env)){
     if(separateGuest)return path==='/'||path==='/index.html'?secureResponse(new Response(null,{status:302,headers:{Location:env.NOVA_GUEST_ORIGIN+'/'}})):deny();
     if(env.GUEST_ENABLED!=='true')return deny();
     if(path==='/'||path==='/index.html')return secureResponse(new Response(null,{status:302,headers:{Location:'/guest.html'}}));
     if(!['/guest.html','/guest.js','/style.css','/icon.svg','/robots.txt'].includes(path))return deny();
    }
   }
   const asset=env.ASSETS?await env.ASSETS.fetch(req):uiAsset(path,req.method);if(path==='/studio-preview.html'){const protectedAsset=secureResponse(asset),headers=new Headers(protectedAsset.headers);headers.set('X-Frame-Options','SAMEORIGIN');headers.set('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'");return new Response(protectedAsset.body,{status:protectedAsset.status,headers});}return secureResponse(asset);
  }
  if(origin&&origin!==localOrigin&&!fromLegacy)return deny();
  if(req.method==='OPTIONS'){if(!fromLegacy&&origin!==localOrigin)return deny();if(!['GET','POST'].includes(req.headers.get('Access-Control-Request-Method')||''))return deny();return secureResponse(new Response(null,{status:204,headers}));}
  if(!['GET','POST'].includes(req.method))return json({error:'Method không hợp lệ'},405);
  // Same-origin writes require browser Origin; legacy clients must use their exact configured origin.
  if(req.method==='POST'&&origin!==localOrigin&&!fromLegacy)return deny();
  if(env.EMERGENCY_LOCKDOWN==='true'&&path!=='/auth/logout')return json({error:'NOVA đang khóa khẩn cấp'},503);
  const ip=(req.headers.get('CF-Connecting-IP')||'unknown').slice(0,80);
  const hardened=env.OWNER_ACCESS_REQUIRED==='true',guest=path.startsWith('/guest/');
  const identity=(hardened||guest)?await verifiedIdentity(req,env,ctx):null;
  if(guest){if(!identity||env.GUEST_ENABLED!=='true')return deny();if(!await rate(env,'API_IP_LIMIT','guest-ip:'+ip,60)||!await rate(env,'OWNER_LIMIT','guest:'+identity.sub,30))return json({error:'Giới hạn yêu cầu'},429);await enroll(env,identity,ip);if(path==='/guest/status'&&req.method==='GET')return json({ok:true,email:identity.email,tools:{github:true,web:env.NOVA_GUEST_SEARCH_ENABLED==='true'&&!!env.BRAVE_KEY}});if(path==='/guest/plan'&&req.method==='GET'){const a=await planStatus(env,identity),e=await energyStatus(env,identity);return json({...a,...e,limit:e.fileLimit,remaining:e.fileRemaining,...await shopStatus(env,identity)});}if(path==='/guest/tools'&&req.method==='POST')return json(await guestTool(env,await readJson(req,4096)));if(path==='/guest/upload'&&req.method==='POST')return json(await uploadText(env,identity,req));if(['/guest/order','/guest/order-details','/guest/reset'].includes(path)&&req.method==='POST'){const b=await readJson(req,4096);return json(path==='/guest/order'?await manualOrder(env,identity,b):path==='/guest/order-details'?await manualDetail(env,identity,b):await freeReset(env,identity));}if(path==='/guest/chat'&&req.method==='POST'){const b=await readJson(req,1100000);if(b.source==='codepass'){await passNetwork(env,identity,ip);return json(await passChat(env,identity,b));}return json(await meteredChat(env,identity,b,x=>sharedChat(env,identity,x)));}return json({error:'Không tìm thấy'},404);}
  if(hardened&&!ownerIdentity(identity,env))return deny();
  if(path==='/auth/config'&&req.method==='GET')return json({...authConfig(env),accessRequired:hardened,secondEmail:hardened&&!!env.OWNER_SECOND_EMAIL});
  if(path==='/auth/logout'&&req.method==='POST'&&origin===localOrigin)return json({ok:true},200,{'Set-Cookie':sessionCookie('',0)});
  if(path==='/auth/login'&&req.method==='POST'&&origin===localOrigin){
   if(!await rate(env,'AUTH_LIMIT','ip:'+ip,8))return json({error:'Quá nhiều lần đăng nhập'},429,{'Retry-After':'60'});
   const b=await readJson(req,8192);if(typeof env.APP_TOKEN!=='string'||env.APP_TOKEN.length<32)return json({error:'APP_TOKEN cần tối thiểu 32 ký tự ngẫu nhiên'},503);
   if(!safeEqual(b.token,env.APP_TOKEN))return deny(401);
   if(hardened&&env.OWNER_SECOND_EMAIL){const second=env.OWNER_SECOND_EMAIL.trim().toLowerCase(),cfg=authConfig(env);if(!cfg.googleClientId||second===identity.email||!(env.GOOGLE_ALLOWED_EMAILS||'').split(',').some(x=>x.trim().toLowerCase()===second))return json({error:'Cấu hình email thứ hai chưa hợp lệ'},503);const challenge=await issueMfa(env,identity);return json({ok:false,secondRequired:true,nonce:challenge.nonce,googleClientId:cfg.googleClientId},200,{'Set-Cookie':mfaCookie(challenge.ticket)});}
   return json({ok:true},200,{'Set-Cookie':sessionCookie(await issueOwner(env))});
  }
  if(path==='/auth/second'&&req.method==='POST'&&hardened&&origin===localOrigin){if(!await rate(env,'AUTH_LIMIT','ip:'+ip,8))return json({error:'Quá nhiều lần xác thực'},429);const challenge=await verifyMfa(env,getMfaCookie(req),identity);if(!challenge||!env.OWNER_SECOND_EMAIL)return deny(401);const b=await readJson(req,12000);let g;try{g=await googleLogin(env,b.credential,fetch,challenge.nonce);}catch{return deny(401);}if(g.profile.email.toLowerCase()!==env.OWNER_SECOND_EMAIL.trim().toLowerCase()||g.profile.email.toLowerCase()===identity.email)return deny(401);const res=json({ok:true,profile:{email:identity.email}},200,{'Set-Cookie':sessionCookie(await issueOwner(env))});res.headers.append('Set-Cookie',mfaCookie('',0));return res;
  }
  if(path==='/auth/google'&&req.method==='POST'){if(hardened)return json({error:'Dùng mã truy cập và quy trình xác minh nhiều lớp'},403);
   if(!await rate(env,'AUTH_LIMIT','ip:'+ip,8))return json({error:'Quá nhiều lần đăng nhập'},429,{'Retry-After':'60'});
   const b=await readJson(req,12000);let g;try{g=await googleLogin(env,b.credential);}catch{return deny(401);}
   if(origin===localOrigin)return json({ok:true,profile:g.profile},200,{'Set-Cookie':sessionCookie(g.token,b.remember===true?604800:28800)});
   if(fromLegacy)return json(g);return deny();
  }
  if(!await rate(env,'API_IP_LIMIT','ip:'+ip,60))return json({error:'Quá nhiều yêu cầu'},429,{'Retry-After':'60'});
  const bearer=req.headers.get('Authorization')||'',cookie=getCookie(req);
  // Cookies are accepted only for same-origin requests; no CORS credential sharing.
  const own=(!origin||origin===localOrigin)&&!!cookie&&(await verifyOwner(env,cookie)||(!hardened&&await verifySession(env,cookie)));
  const old=fromLegacy&&bearer.startsWith('Bearer ')&&(!!env.APP_TOKEN&&safeEqual(bearer,'Bearer '+env.APP_TOKEN)||await verifySession(env,bearer.slice(7)));
  if(!own&&!old){if(bearer||cookie){if(!await rate(env,'AUTH_LIMIT','ip:'+ip,8))return json({error:'Quá nhiều lần xác thực thất bại'},429,{'Retry-After':'60'});}return deny(401);}
  if(path==='/auth/status'&&req.method==='GET')return json({ok:true,private:env.STRICT_PRIVATE==='true'});if(path.startsWith('/admin/billing')){if(!hardened||!ownerIdentity(identity,env)||!own)return deny();if(path==='/admin/billing/cloudflare'&&req.method==='GET')return json({providers:ownerSources(env)});if(path==='/admin/billing/cloudflare/probe'&&req.method==='POST'){const b=await readJson(req,4096);return json(await ownerProbe(env,b.provider));}if(path==='/admin/billing/qr'&&req.method==='GET')return json(await qrConfig(env));if(path==='/admin/billing/qr'&&req.method==='POST')return json(await qrConfig(env,await readJson(req,4096)));if(path==='/admin/billing'&&req.method==='GET')return json(await marketAdmin(env));if(path==='/admin/billing/history'&&req.method==='GET')return json(await purchaseHistory(env,identity,{offset:u.searchParams.get('offset')||0},true));if(path==='/admin/billing/decide'&&req.method==='POST')return json(await manualDecide(env,await readJson(req,4096)));if(path==='/admin/billing/settings'&&req.method==='POST')return json(await saveMarket(env,await readJson(req,4096)));if(path==='/admin/billing/resource'&&req.method==='POST')return json(await saveResource(env,await readJson(req,32768)));if(path==='/admin/billing/resource/change'&&req.method==='POST')return json(await changeResource(env,await readJson(req,4096)));if(path==='/admin/billing/probe'&&req.method==='POST'){const b=await readJson(req,4096);return json(await probeResource(env,b.id));}return json({error:'Không tìm thấy'},404);}
  if(!await rate(env,'OWNER_LIMIT','owner',30))return json({error:'Đã đạt giới hạn bảo vệ API'},429,{'Retry-After':'60'});
  if(path==='/api/health'&&req.method==='GET'){if(!hardened||!own||!ownerIdentity(identity,env))return deny();return json(await ownerHealth(env,fetch,u.searchParams.get('refresh')==='1'));}
  if(path==='/models'&&req.method==='GET'){const extra=u.searchParams.get('extra')==='1'&&env.ENABLE_EXTRA_APIS==='true';const all=await catalog(env,fetch,extra);return json({models:extra?all:all.filter(m=>['gemini','groq','openrouter'].includes(m.provider)),tools:toolStatus(env)});}
  if(req.method!=='POST'||!['/chat','/reach','/tools/repo','/tools/search','/tools/speech'].includes(path))return json({error:'Không tìm thấy'},404);
  const b=await readJson(req,path==='/chat'?1100000:16000);checkSecrets(b,env);
  // Independent server-side master switch; client consent alone cannot authorize billable tools.
  b.extraConsent=b.extraConsent===true&&env.ENABLE_EXTRA_APIS==='true';
  if(path==='/tools/repo'||path==='/tools/search'||path==='/tools/speech'){const result=path.endsWith('/repo')?await repoRead(env,b):path.endsWith('/search')?await webSearch(env,b):await speech(env,b);checkSecrets(result,env);return json(result);}
  if(path==='/reach'){if(!env.REACH_URL||!env.REACH_TOKEN||env.DISABLE_REACH==='true')return json({error:'Agent Reach chưa khả dụng'},503);if(typeof b.query!=='string'||!b.query.trim()||b.query.length>500)return json({error:'Query không hợp lệ'},400);const bridge=new URL(env.REACH_URL);if(bridge.protocol!=='https:'||bridge.username||bridge.password)return deny();const res=await fetch(bridge,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+env.REACH_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query:b.query}),signal:AbortSignal.timeout(45000)});if(!res.ok)return json({error:'Agent Reach không khả dụng'},502);const out=await res.json();if(typeof out.text!=='string')return json({error:'Kết quả không hợp lệ'},502);const result={text:out.text.slice(0,8000)};checkSecrets(result,env);return json(result);}
  if(!Array.isArray(b.messages)||!b.messages.length||b.messages.length>50||b.messages.some(m=>!m||!['system','user','assistant'].includes(m.role)||typeof m.content!=='string'||m.content.length>240000))return json({error:'Messages không hợp lệ'},400);
  const messages=b.messages.map(m=>({role:m.role,content:m.content}));if(messages.reduce((n,m)=>n+m.content.length,0)>280000)return json({error:'Context quá dài'},413);
  let models=await catalog(env,fetch,b.extraConsent);if(!b.extraConsent)models=models.filter(m=>['gemini','groq','openrouter'].includes(m.provider));if(typeof b.onlyProvider==='string')models=models.filter(m=>m.provider===b.onlyProvider);
  const result=await route(env,models,messages,typeof b.preferred==='string'?b.preferred:'',fetch,{mode:['low','normal','high','ultra'].includes(b.mode)?b.mode:'low',stage:typeof b.stage==='string'?b.stage.slice(0,40):'',paid:b.extraConsent});checkSecrets(result,env);return json(result,result.ok?200:503);
 }catch(e){if(e instanceof GuardError||e instanceof ToolError)return json({error:e.message},e.status);return json({error:'Yêu cầu không thể xử lý'},502);}
}};
