import {checkoutDetail,checkoutProcess} from './checkout.mjs';
import {modelCatalog} from './model-catalog.mjs';
import {ensemble} from './ensemble.mjs';
import {accessIdentity} from './access.mjs';
import {secureResponse,readJson,GuardError,rate} from './security.mjs';
import {ToolError} from './tools.mjs';
import {guestTool} from './public-tools.mjs';
import {planStatus,freeReset,uploadText} from './billing.mjs';
import {energyStatus,meteredChat} from './energy.mjs';
import {enroll,shopStatus,manualOrder,manualDetail,sharedChat,passChat,purchaseHistory,passNetwork,publicPoolStatus} from './commerce.mjs';
import {ui} from './guest-ui.mjs';
export async function guestIdentity(req,env,ctx){if(ctx?.access){try{const aud=ctx.access.aud,expected=String(env.ACCESS_AUD||'');if(!expected||!(Array.isArray(aud)?aud:[aud]).includes(expected))return null;const id=await ctx.access.getIdentity();if(typeof id?.email!=='string'||!id.email.includes('@')||typeof id.user_uuid!=='string'||!id.user_uuid||id.service_token_status===true)return null;return {email:id.email.trim().toLowerCase(),sub:id.user_uuid};}catch{return null;}}return accessIdentity(req,env);}
const json=(v,status=200)=>secureResponse(new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json; charset=utf-8'}}));
const deny=()=>json({error:'Truy cập không được phép'},403);
const types={webmanifest:'application/manifest+json',html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',txt:'text/plain; charset=utf-8'};
export default {async fetch(req,env,ctx){try{const u=new URL(req.url),path=u.pathname,origin=req.headers.get('Origin');if(u.protocol!=='https:'||env.GUEST_ENABLED!=='true'||env.EMERGENCY_LOCKDOWN==='true')return deny();if(origin&&origin!==u.origin||req.method==='POST'&&origin!==u.origin)return deny();
 const identity=await guestIdentity(req,env,ctx);if(!identity)return deny();if(env.OWNER_EMAIL&&identity.email===env.OWNER_EMAIL.trim().toLowerCase()&&['/','/guest.html','/checkout.html'].includes(path)&&['GET','HEAD'].includes(req.method))return secureResponse(new Response(null,{status:302,headers:{Location:'https://nova-ai-router.error404best404.workers.dev/'}}));
 const asset=path==='/'?'/guest.html':path;if(Object.hasOwn(ui,asset)&&['GET','HEAD'].includes(req.method))return secureResponse(new Response(req.method==='HEAD'?null:ui[asset],{headers:{'Content-Type':types[asset.split('.').at(-1)]||'application/octet-stream'}}));
 if(!path.startsWith('/guest/'))return json({error:'Không tìm thấy'},404);
 const ip=(req.headers.get('CF-Connecting-IP')||'unknown').slice(0,80);if(!await rate(env,'API_IP_LIMIT','guest-ip:'+ip,60)||!await rate(env,'OWNER_LIMIT','guest:'+identity.sub,30))return json({error:'Giới hạn yêu cầu'},429);
 await enroll(env,identity,ip);
 if(path==='/guest/status'&&req.method==='GET')return json({ok:true,email:identity.email,tools:{github:true,web:false}});
 if(path==='/guest/plan'&&req.method==='GET'){const a=await planStatus(env,identity),e=await energyStatus(env,identity);return json({...a,...e,limit:e.fileLimit,remaining:e.fileRemaining,...await shopStatus(env,identity)});}
 if(path==='/guest/models'&&req.method==='GET')return json({models:await modelCatalog(),pool:await publicPoolStatus(env)});
 if(path==='/guest/checkout'&&req.method==='POST')return json(await checkoutDetail(env,identity,await readJson(req,4096)));if(path==='/guest/process'&&req.method==='POST')return json(await checkoutProcess(env,identity,await readJson(req,4096)));
 if(path==='/guest/history'&&req.method==='GET')return json(await purchaseHistory(env,identity,{offset:u.searchParams.get('offset')||0}));
 if(path==='/guest/tools'&&req.method==='POST')return json(await guestTool(env,await readJson(req,4096)));
 if(path==='/guest/upload'&&req.method==='POST')return json(await uploadText(env,identity,req));
 if(['/guest/order','/guest/order-details','/guest/reset'].includes(path)&&req.method==='POST'){const b=await readJson(req,4096);return json(path==='/guest/order'?await manualOrder(env,identity,b):path==='/guest/order-details'?await manualDetail(env,identity,b):await freeReset(env,identity));}
 if(path==='/guest/chat'&&req.method==='POST'){const b=await readJson(req,1100000);if(b.source==='codepass'){await passNetwork(env,identity,ip);return json(await passChat(env,identity,b));}return json(await ensemble(env,identity,b));}
 return json({error:'Không tìm thấy'},404);
 }catch(e){if(e instanceof GuardError||e instanceof ToolError)return json({error:e.message},e.status);return json({error:'Yêu cầu không thể xử lý'},502);}}};
