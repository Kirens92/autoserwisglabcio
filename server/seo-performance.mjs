import fs from "node:fs";
import path from "node:path";
import {randomUUID} from "node:crypto";
const dayMs=86400000;
function dayOffset(day,offset){return new Date(Date.parse(day+"T00:00:00Z")+offset*dayMs).toISOString().slice(0,10);}
export function periodsFor(time,days){
 const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(time));
 const end=dayOffset(date,-3),start=dayOffset(end,1-days);
 return {current:{startDate:start,endDate:end},previous:{startDate:dayOffset(start,-days),endDate:dayOffset(start,-1)}};
}
const metricKeys=["clicks","impressions","ctr","position"];
function metrics(row){return row&&metricKeys.every(k=>Number.isFinite(row[k])&&row[k]>=0)?Object.fromEntries(metricKeys.map(k=>[k,row[k]])):null;}
export function metricDelta(current,previous){if(!current||!previous)return null;return Object.fromEntries(metricKeys.map(k=>[k,current[k]-previous[k]]));}
function route(url,origin){try{const u=new URL(url);return u.origin===origin&&!u.search&&!u.hash?u.pathname.replace(/\/+$/,"")||"/":null;}catch{return null;}}
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d);
const inPeriod=(date,p)=>validDate(date)&&date>=p.startDate&&date<=p.endDate;
const localKey=s=>JSON.stringify([s.source,s.phrase.trim().toLocaleLowerCase("pl"),s.location.trim().toLocaleLowerCase("pl")]);
export function buildPerformance({days,time,origin,current,previous,articles=[],local={snapshots:[],posts:[],checks:[]},aiDrafts=[],staging=false}){
 const windows=periodsFor(time,days);
 function windowResult(raw,w){
  if(raw?.state!=="ready")return {...w,state:raw?.state||"unavailable",totals:null,pages:[],queries:[]};
  if(raw.startDate!==w.startDate||raw.endDate!==w.endDate)return {...w,state:"period-mismatch",totals:null,pages:[],queries:[]};
  const rows=list=>(Array.isArray(list)?list:[]).slice(0,50).flatMap(r=>{const m=metrics(r);return m&&typeof r.key==="string"?[{key:r.key.slice(0,1000),...m}]:[];});
  return {...w,state:"ready",totals:metrics(raw.totals),pages:rows(raw.pages),queries:rows(raw.queries)};
 }
 const a=windowResult(current,windows.current),b=windowResult(previous,windows.previous);
 const previousPages=new Map(b.pages.map(p=>[p.key,p])),previousQueries=new Map(b.queries.map(q=>[q.key,q]));
 const changes=(rows,old)=>rows.slice(0,15).map(r=>({key:r.key,current:metrics(r),previous:metrics(old.get(r.key)),delta:metricDelta(metrics(r),metrics(old.get(r.key)))}));
 const articleMap=new Map(a.pages.filter(p=>route(p.key,origin)?.startsWith("/poradniki/")).map(p=>[route(p.key,origin),p]));
 const articleRows=articles.slice(0,100).map(p=>{const pathname="/poradniki/"+p.slug;return {path:pathname,title:p.title,current:metrics(articleMap.get(pathname)),previous:metrics(b.pages.find(r=>route(r.key,origin)===pathname))};}).sort((x,y)=>(y.current?.clicks??-1)-(x.current?.clicks??-1));
 const groups=new Map();
 for(const s of local.snapshots||[]){
  if(s.kind!=="own"||typeof s.phrase!=="string"||typeof s.location!=="string"||!inPeriod(s.date,{startDate:b.startDate,endDate:a.endDate}))continue;
  const key=localKey(s),list=groups.get(key)||[];list.push(s);groups.set(key,list);
 }
 const cleanLocal=s=>s?{date:s.date,rank:s.rank,rating:s.rating,reviews:s.reviews}:null;
 const localRows=[...groups.values()].map(list=>{
  list.sort((x,y)=>x.date.localeCompare(y.date)||String(x.at).localeCompare(String(y.at)));
  const c=list.filter(s=>inPeriod(s.date,a)).at(-1),p=list.filter(s=>inPeriod(s.date,b)).at(-1),label=c||p;
  return {source:label.source,phrase:label.phrase,location:label.location,current:cleanLocal(c),previous:cleanLocal(p),rankDelta:typeof c?.rank==="number"&&typeof p?.rank==="number"?p.rank-c.rank:null};
 }).slice(0,100);
 return {id:randomUUID(),createdAt:new Date(time).toISOString(),days,origin,staging,current:a,previous:b,delta:metricDelta(a.totals,b.totals),queries:changes(a.queries,previousQueries),pages:changes(a.pages,previousPages),articles:articleRows,local:localRows,activity:{publicArticles:articles.length,aiDraftsCreated:aiDrafts.filter(d=>inPeriod(String(d.createdAt||"").slice(0,10),a)).length,profileChecks:(local.checks||[]).filter(c=>c.done).length,profileChecksTotal:(local.checks||[]).length,plannedPosts:(local.posts||[]).filter(p=>inPeriod(p.date,a)).length,markedPublishedPosts:(local.posts||[]).filter(p=>inPeriod(p.date,a)&&p.status==="published").length}};
}
export function createPerformanceCenter({dir,context,now=Date.now,staging=false,origin="https://autoserwisglabcio.pl"}){
 const file=path.join(dir,"seo-performance.json");let busy=false;
 function read(){try{const s=JSON.parse(fs.readFileSync(file,"utf8"));if(s.version!==1||!Array.isArray(s.reports))throw Error("Invalid performance store");return s;}catch(e){if(e.code==="ENOENT")return {version:1,reports:[],lastAttempt:{}};throw e;}}
 function write(s){fs.mkdirSync(dir,{recursive:true});const tmp=file+"."+randomUUID()+".tmp";try{fs.writeFileSync(tmp,JSON.stringify(s,null,2),{flag:"wx",mode:0o600});fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
 function status(){const s=read();return {busy,reports:s.reports.slice().reverse()};}
 async function run(days){
  if(![7,28].includes(days))throw Object.assign(Error("Wybierz 7 lub 28 dni."),{status:400});
  if(busy)return {state:"busy"};
  const s=read(),time=now();s.lastAttempt||={};
  if(s.lastAttempt[days]&&time-s.lastAttempt[days]<15*60000)return {state:"cooldown"};
  busy=true;s.lastAttempt[days]=time;
  try{write(s);const c=await context(days);const report=buildPerformance({...c,days,time,staging,origin});s.reports.push(report);s.reports=s.reports.slice(-24);write(s);return {state:"success",id:report.id};}finally{busy=false;}
 }
 return {status,run};
}
