const endpoints={gemini:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',groq:'https://api.groq.com/openai/v1/chat/completions',openrouter:'https://openrouter.ai/api/v1/chat/completions'};
const keyName={gemini:'GEMINI_KEY',groq:'GROQ_KEY',openrouter:'OPENROUTER_KEY'};
let cache={until:0,models:[]};
export async function catalog(env,fetcher=fetch){
 const models=[]; const add=(provider,model)=>models.push({id:provider+':'+model,provider,model});
 if(env.GEMINI_KEY) for(const m of (env.GEMINI_MODELS||'').split(',').map(x=>x.trim()).filter(x=>/^gemini-[\w.-]+$/.test(x)).slice(0,2))add('gemini',m);
 if(env.GROQ_KEY){add('groq','openai/gpt-oss-120b');add('groq','openai/gpt-oss-20b');}
 if(env.OPENROUTER_KEY){
  if(cache.until<Date.now())try{const r=await fetcher('https://openrouter.ai/api/v1/models',{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('catalog');const j=await r.json();cache={until:Date.now()+300000,models:(j.data||[]).filter(m=>m.id?.endsWith(':free')&&Number(m.pricing?.prompt)===0&&Number(m.pricing?.completion)===0&&m.architecture?.output_modalities?.includes('text')&&m.architecture?.input_modalities?.includes('text')&&m.context_length>=8192).sort((a,b)=>b.context_length-a.context_length).slice(0,7).map(m=>m.id)};}catch{}
  for(const m of cache.models)add('openrouter',m);add('openrouter','openrouter/free');
 }
 return [...new Map(models.map(m=>[m.id,m])).values()].slice(0,12);
}
const blocked=new Map();
function retrySeconds(r){let v=r.headers.get('retry-after');return v?Math.min(86400,Math.max(30,Number(v)||((Date.parse(v)-Date.now())/1000)||300)):300;}
export async function route(env,models,messages,preferred,fetcher=fetch){
 const traces=[];const ordered=[...models].sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred));const failed=new Set();
 for(const m of ordered){
  if(failed.has(m.provider)|| (blocked.get(m.provider)||0)>Date.now()){traces.push({id:m.id,status:'cooldown'});continue;}
  try{
   const r=await fetcher(endpoints[m.provider],{method:'POST',headers:{Authorization:'Bearer '+env[keyName[m.provider]],'Content-Type':'application/json'},body:JSON.stringify({model:m.model,messages,max_tokens:1600,...(m.provider==='openrouter'?{provider:{allow_fallbacks:true,max_price:{prompt:0,completion:0}}}:{})}),signal:AbortSignal.timeout(25000)});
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
 if(!env.APP_TOKEN||!safeEqual(req.headers.get('Authorization'),'Bearer '+env.APP_TOKEN))return json({error:'Sai hoặc thiếu mã truy cập'},401);
 const path=new URL(req.url).pathname;if(path==='/models'&&req.method==='GET')return json({models:await catalog(env)});
 if(path!=='/chat'||req.method!=='POST')return json({error:'Not found'},404);
 try{const raw=await req.text();if(raw.length>64000)return json({error:'Context quá dài'},413);const body=JSON.parse(raw);if(!Array.isArray(body.messages)||!body.messages.length||body.messages.length>50||body.messages.some(m=>!['system','user','assistant'].includes(m.role)||typeof m.content!=='string'))return json({error:'Messages không hợp lệ'},400);
 const models=await catalog(env);const result=await route(env,models,body.messages,body.preferred);return json(result,result.ok?200:503);
 }catch{return json({error:'Yêu cầu không hợp lệ'},400);}
}};
