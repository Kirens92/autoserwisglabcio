import fs from "node:fs";
import path from "node:path";
import {randomUUID} from "node:crypto";
const words=s=>new Set(String(s).toLocaleLowerCase("pl").match(/[\p{L}\p{N}]{4,}/gu)||[]);
function overlap(a,b){const x=words(a),y=words(b);return [...x].filter(w=>y.has(w)).length;}
export function createSeoMonitor({dir,origin,request=globalThis.fetch,now=Date.now,context,enabled=false}){
 const file=path.join(dir,"seo-health.json");let busy=false;
 function read(){try{const s=JSON.parse(fs.readFileSync(file,"utf8"));if(s.version!==1||!Array.isArray(s.reports))throw Error("Invalid monitor store");return s;}catch(e){if(e.code==="ENOENT")return {version:1,reports:[],lastAttempt:0};throw e;}}
 function write(s){fs.mkdirSync(dir,{recursive:true});const tmp=file+"."+randomUUID()+".tmp";try{fs.writeFileSync(tmp,JSON.stringify(s,null,2),{flag:"wx",mode:0o600});fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
 function status(){const s=read();return {enabled,busy,reports:s.reports.slice().reverse(),lastAttempt:s.lastAttempt};}
 async function run({scheduled=false}={}){
  if(busy)return {state:"busy"};
  const s=read(),time=now();
  if(scheduled&&(!enabled||time-s.lastAttempt<7*86400000))return {state:"not-due"};
  if(time-s.lastAttempt<15*60000&&s.lastAttempt)return {state:"cooldown"};
  busy=true;s.lastAttempt=time;try{write(s);
   const c=await context(),audit=c.audit;
   const targets=[...new Set(["/robots.txt","/sitemap.xml",...audit.pages.map(p=>p.path)])].filter(p=>typeof p==="string"&&p.startsWith("/")&&!p.startsWith("//")).slice(0,60);
   const http=[];
   // Only the local application is probed, no external links or user-controlled hosts.
   for(let i=0;i<targets.length;i+=5)await Promise.all(targets.slice(i,i+5).map(async p=>{
    try{const u=new URL(p,origin);if(u.origin!==origin)throw Error("invalid path");
     const r=await request(u.href,{redirect:"manual",signal:AbortSignal.timeout(3000)});
     const type=r.headers.get("content-type")||"";await r.body?.cancel();
     http.push({path:p,status:r.status,type});
    }catch{http.push({path:p,status:0,type:""});}
   }));
   const available=new Set(c.allowedLinks),broken=[],suggestions=[];
   for(const a of c.articles){
    for(const l of a.links)if(!available.has(l))broken.push({article:a.slug,path:l});
    const candidates=c.services.filter(p=>!a.links.includes(p.path)).map(p=>({path:p.path,title:p.title,score:overlap(a.title+" "+a.tags.join(" "),p.title)})).filter(p=>p.score>0).sort((a,b)=>b.score-a.score).slice(0,3);
    if(candidates.length)suggestions.push({article:a.slug,candidates});
   }
   const gsc=c.gsc||{},opportunities=(gsc.queries||[]).filter(r=>r.impressions>=50&&r.ctr<0.03&&r.position<=20).sort((a,b)=>b.impressions-a.impressions).slice(0,20);
   const improvements=audit.pages.filter(p=>p.issues.length).slice(0,100).map(p=>({path:p.path,issues:p.issues}));
   const report={at:new Date(time).toISOString(),pages:audit.pages.length,sitemapCount:audit.sitemapCount,checked:http.length,http:http.sort((a,b)=>a.path.localeCompare(b.path)),broken:broken.slice(0,100),suggestions:suggestions.slice(0,100),improvements,gscState:gsc.state||"unavailable",totals:gsc.totals||null,opportunities};
   const latest=read();latest.reports.push(report);latest.reports=latest.reports.slice(-12);write(latest);return {state:"success"};
  }finally{busy=false;}
 }
 function start(){if(!enabled)return null;const tick=()=>void run({scheduled:true}).catch(()=>console.warn("SEO Monitor: błąd raportu"));const timer=setInterval(tick,3600000);timer.unref();tick();return timer;}
 return {status,run,start};
}
