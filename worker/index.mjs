import {authConfig,googleLogin,verifySession} from './auth.mjs';
import {repoRead,webSearch,speech,toolStatus,ToolError} from './tools.mjs';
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
 const traces=[];const ordered=[...models].filter(m=>m.free!==false||m.id===preferred).sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred)).slice(0,24);const failed=new Set();const deadline=Date.now()+85000;
 for(const m of ordered){
  if(failed.has(m.provider)|| (blocked.get(m.provider)||0)>Date.now()){traces.push({id:m.id,status:'cooldown'});continue;}
  if(Date.now()>deadline)break;
  const keys=credentials(env,m.provider);
  if(!keys.length)continue;
  try{
   const payload={model:m.model,messages,max_tokens:options.stage==='plan'||options.stage==='review'&&options.mode==='high'?1800:['high','ultra'].includes(options.mode)?4000:options.mode==='normal'?2800:1600,...(m.provider==='openrouter'?{provider:{allow_fallbacks:true,...(m.free===false&&options.paid===true?{}:{max_price:{prompt:0,completion:0}})}}:{})};
   if(m.provider==='openai'){payload.max_completion_tokens=payload.max_tokens;delete payload.max_tokens;}
   const request=key=>fetcher(endpoints[m.provider],{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(Math.max(1000,Math.min(25000,deadline-Date.now())))});
   let r=await request(keys[0]);
   if(r.status===401&&keys.length>1){traces.push({id:m.id,status:'credential-recovery'});r=await request(keys[1]);}
   /* quota/rate limit and authorization policy never trigger key rotation */
   /* old request removed */
   if(!r.ok){traces.push({id:m.id,status:r.status});if([429,402,401,403].includes(r.status)){failed.add(m.provider);if(r.status===429||r.status===402)blocked.set(m.provider,Date.now()+retrySeconds(r)*1000);}continue;}
   const j=await r.json();const answer=j.choices?.[0]?.message?.content;if(typeof answer!=='string'||!answer.trim()){traces.push({id:m.id,status:'empty'});continue;}return {ok:true,answer,model:m.id,actualModel:j.model||m.model,traces,usage:j.usage||null};
  }catch{traces.push({id:m.id,status:'network'});failed.add(m.provider);}
 }
 return {ok:false,traces,error:'Không có AI khả dụng. Kiểm tra key, model, hạn mức hoặc thử lại sau.'};
}
function safeEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
export default {async fetch(req,env){
 const origin=req.headers.get('Origin');const allowed=env.ALLOWED_ORIGIN;const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type',...(origin&&origin===allowed?{'Access-Control-Allow-Origin':origin}:{})};const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers});
 if(origin&&origin!==allowed)return json({error:'Origin không được phép'},403);if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 const path=new URL(req.url).pathname;
 if(path==='/auth/config'&&req.method==='GET')return json(authConfig(env));
 if(path==='/auth/google'&&req.method==='POST'){try{if(!origin||origin!==allowed)return json({error:'Origin không hợp lệ'},403);const raw=await req.text();if(raw.length>12000)return json({error:'Token quá dài'},400);const b=JSON.parse(raw);return json(await googleLogin(env,b.credential));}catch{return json({error:'Google login không hợp lệ, email chưa được cấp quyền hoặc OAuth chưa cấu hình'},401);}}
 const bearer=req.headers.get('Authorization')||'';
 if(!(env.APP_TOKEN&&safeEqual(bearer,'Bearer '+env.APP_TOKEN))&&!(bearer.startsWith('Bearer ')&&await verifySession(env,bearer.slice(7))))return json({error:'Sai hoặc hết hạn mã truy cập. Hãy đăng nhập lại.'},401);
if(path==='/models'&&req.method==='GET'){const extra=new URL(req.url).searchParams.get('extra')==='1';const all=await catalog(env,fetch,extra);return json({models:extra?all:all.filter(m=>['gemini','groq','openrouter'].includes(m.provider)),tools:toolStatus(env)});}
 if(['/tools/repo','/tools/search','/tools/speech'].includes(path)&&req.method==='POST'){try{const raw=await req.text();if(raw.length>16000)return json({error:'Yêu cầu quá lớn'},413);const b=JSON.parse(raw);const result=path.endsWith('/repo')?await repoRead(env,b):path.endsWith('/search')?await webSearch(env,b):await speech(env,b);return json(result);}catch(e){return json({error:e instanceof ToolError?e.message:'Công cụ chưa khả dụng'},e instanceof ToolError?e.status:502);}}
 if(path==='/reach'&&req.method==='POST'){if(!env.REACH_URL||!env.REACH_TOKEN)return json({error:'Agent Reach bridge chưa cấu hình'},503);try{const b=await req.json();if(typeof b.query!=='string'||!b.query.trim()||b.query.length>500)return json({error:'Query không hợp lệ'},400);const u=new URL(env.REACH_URL);if(u.protocol!=='https:'||u.username||u.password)return json({error:'Bridge cần HTTPS'},503);const res=await fetch(u,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+env.REACH_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query:b.query}),signal:AbortSignal.timeout(45000)});if(!res.ok)return json({error:'Agent Reach không khả dụng ('+res.status+')'},502);const out=await res.json();if(typeof out.text!=='string')return json({error:'Kết quả không hợp lệ'},502);return json({text:out.text.slice(0,8000)});}catch{return json({error:'Lỗi Agent Reach bridge'},502);}}
 if(path!=='/chat'||req.method!=='POST')return json({error:'Not found'},404);
 try{const raw=await req.text();if(raw.length>64000)return json({error:'Context quá dài'},413);const body=JSON.parse(raw);if(!Array.isArray(body.messages)||!body.messages.length||body.messages.length>50||body.messages.some(m=>!['system','user','assistant'].includes(m.role)||typeof m.content!=='string'))return json({error:'Messages không hợp lệ'},400);
 let models=await catalog(env,fetch,body.extraConsent===true);if(body.extraConsent!==true)models=models.filter(m=>['gemini','groq','openrouter'].includes(m.provider));if(typeof body.onlyProvider==='string')models=models.filter(m=>m.provider===body.onlyProvider);const result=await route(env,models,body.messages,body.preferred,fetch,{mode:['low','normal','high','ultra'].includes(body.mode)?body.mode:'low',stage:typeof body.stage==='string'?body.stage:'',paid:body.extraConsent===true&&env.ENABLE_EXTRA_APIS==='true'});return json(result,result.ok?200:503);
 }catch{return json({error:'Yêu cầu không hợp lệ'},400);}
}};
