import fs from "node:fs";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
const origin="https://autoserwisglabcio.pl";
const validKey=k=>typeof k==="string"&&/^[a-zA-Z0-9-]{8,128}$/.test(k);
const allowedPath=p=>typeof p==="string"&&p.length<=500&&(/^\/(?:uslugi|realizacje|poradniki|ecu-tcu|partnerzy|regulamin|polityka-prywatnosci|polityka-cookies)?$/.test(p)||/^\/(?:uslugi|realizacje|poradniki)\/(?:[a-zA-Z0-9_-]|%[0-9A-Fa-f]{2})+$/.test(p));
export const fingerprint=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function createIndexNow({dir,env=process.env,staging=false,now=Date.now,request=globalThis.fetch,snapshot=()=>[]}){
 const key=env.INDEXNOW_KEY||"",file=path.join(dir,"seo-indexnow.json");
 const ready=()=>!staging&&env.INDEXNOW_ENABLED==="1"&&validKey(key);
 let busy=false;
 function read(){try{const s=JSON.parse(fs.readFileSync(file,"utf8"));if(s.version!==1||!Array.isArray(s.known)||!Array.isArray(s.queue)||!Array.isArray(s.history))throw Error("Invalid IndexNow store");return s;}catch(e){if(e.code==="ENOENT")return {version:1,known:[],queue:[],history:[],initialized:false,nextAttempt:0};throw e;}}
 function write(s){fs.mkdirSync(dir,{recursive:true});const tmp=file+"."+randomUUID()+".tmp";try{fs.writeFileSync(tmp,JSON.stringify(s,null,2),{flag:"wx",mode:0o600});fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
 function scan({initial=false}={}){
  const current=snapshot();
  if(!Array.isArray(current)||current.length>3000||current.some(x=>!allowedPath(x.path)||typeof x.hash!=="string"))throw Error("Invalid public snapshot");
  const s=read(),known=new Map(s.known.map(x=>[x.path,x.hash])),next=new Map(current.map(x=>[x.path,x.hash]));
  const queue=new Map(s.queue.map(x=>[x.path,x]));
  function add(p,kind){queue.set(p,{path:p,kind,queuedAt:new Date(now()).toISOString()});}
  if(s.initialized||initial){for(const [p,h] of next)if(known.get(p)!==h||(initial&&!s.initialQueued))add(p,known.has(p)?"updated":"new");for(const p of known.keys())if(!next.has(p))add(p,"removed");}
  if(initial)s.initialQueued=true;
  if(queue.size>3000)throw Error("IndexNow queue limit");
  s.known=[...next].map(([path,hash])=>({path,hash}));s.queue=[...queue.values()];s.initialized=true;write(s);return s;
 }
 function status(){const s=read();return {ready:ready(),staging,initialized:s.initialized,initialQueued:Boolean(s.initialQueued),knownCount:s.known.length,queue:s.queue,history:s.history.slice(-30).reverse(),nextAttempt:s.nextAttempt||0,busy};}
 function keyForPath(p){return ready()&&p==="/"+key+".txt"?key:null;}
 async function tick({initial=false}={}){
  if(!ready())return {state:"disabled"};
  if(busy)return {state:"busy"};
  busy=true;
  try{
   const s=scan({initial});
   if(!s.queue.length)return {state:"empty"};
   if(now()<(s.nextAttempt||0))return {state:"cooldown"};
   const batch=s.queue.slice(0,100);
   // Reserve attempt before I/O, including after process restart.
   s.nextAttempt=now()+3600000;write(s);
   let code=0;
   try{const r=await request("https://api.indexnow.org/indexnow",{method:"POST",redirect:"error",signal:AbortSignal.timeout(15000),headers:{"content-type":"application/json; charset=utf-8"},body:JSON.stringify({host:"autoserwisglabcio.pl",key,keyLocation:origin+"/"+key+".txt",urlList:batch.map(x=>origin+x.path)})});code=r.status;}catch{}
   const latest=read(),accepted=code===200||code===202;
   if(accepted){const sent=new Map(batch.map(x=>[x.path,x.queuedAt]));latest.queue=latest.queue.filter(x=>sent.get(x.path)!==x.queuedAt);}
   latest.nextAttempt=now()+(accepted?15*60000:code===429?24*3600000:3600000);
   latest.history.push({at:new Date(now()).toISOString(),code,count:batch.length,state:accepted?"accepted":"error"});latest.history=latest.history.slice(-100);
   write(latest);return {state:accepted?"accepted":"error",code,count:batch.length};
  }finally{busy=false;}
 }
 function start(){if(!ready())return null;const run=()=>void tick().catch(()=>console.warn("IndexNow: lokalny błąd kolejki"));const timer=setInterval(run,5*60000);timer.unref();run();return timer;}
 return {status,keyForPath,tick,start};
}
