import fs from "node:fs";
import path from "node:path";
import {randomUUID,createHash} from "node:crypto";
const stop=new Set(["oraz","jest","które","który","tego","przez","auto","serwis","glabcio","gl","ostrow","ostrowie","wielkopolski","wielkopolskim","samochodowy","samochodu","samochodów","nasze","warto","można","kiedy","jak","dla","się"]);
const tokens=s=>String(s||"").toLocaleLowerCase("pl").normalize("NFKC").match(/[\p{L}\p{N}]{3,}/gu)?.filter(w=>!stop.has(w))||[];
const set=s=>new Set(tokens(s));
function similarity(x,y){const common=[...x].filter(w=>y.has(w)).length;return common/Math.max(1,x.size+y.size-common);}
const grams=s=>{const t=tokens(s).slice(0,2500);return new Set(t.slice(2).map((w,i)=>t[i]+" "+t[i+1]+" "+w));};
const hash=s=>createHash("sha256").update(JSON.stringify(s)).digest("hex");
function routeOf(url,origin){try{const u=new URL(url);return u.origin===origin&&!u.search&&!u.hash?u.pathname.replace(/\/+$/,"")||"/":null;}catch{return null;}}
export function analyzeContent({pages,paired,gsc,origin="https://autoserwisglabcio.pl"}){
 const scope=pages.slice(0,300),known=new Set(pages.map(p=>p.path));
 const indexed=scope.map(p=>({p,title:set(p.title),body:grams(p.body)}));
 const duplicates=[];
 for(let i=0;i<indexed.length;i++)for(let j=i+1;j<indexed.length;j++){
  const a=indexed[i],b=indexed[j],title=similarity(a.title,b.title),body=a.body.size>=20&&b.body.size>=20?similarity(a.body,b.body):0;
  if(title>=0.8||body>=0.55)duplicates.push({left:a.p.path,right:b.p.path,titleSimilarity:Math.round(title*100),bodySimilarity:Math.round(body*100)});
 }
 duplicates.sort((a,b)=>Math.max(b.titleSimilarity,b.bodySimilarity)-Math.max(a.titleSimilarity,a.bodySimilarity));
 const groups=new Map();
 for(const row of paired?.rows||[]){
  const route=routeOf(row.page,origin);
  if(!route||!known.has(route)||row.impressions<10||!row.key)continue;
  const list=groups.get(row.key)||[];
  list.push({path:route,impressions:row.impressions,clicks:row.clicks,position:row.position});groups.set(row.key,list);
 }
 const cannibalization=[...groups].filter(([,rows])=>new Set(rows.map(r=>r.path)).size>=2).map(([query,rows])=>({query,impressions:rows.reduce((s,r)=>s+r.impressions,0),pages:rows.sort((a,b)=>b.impressions-a.impressions).slice(0,10)})).sort((a,b)=>b.impressions-a.impressions).slice(0,100);
 const titleTerms=scope.map(p=>set(p.title+" "+p.description+" "+String(p.body||"").slice(0,12000)));
 const gaps=(gsc?.queries||[]).filter(r=>r.impressions>=20&&tokens(r.key).length>=2&&!titleTerms.some(t=>tokens(r.key).every(w=>t.has(w)))).sort((a,b)=>b.impressions-a.impressions).slice(0,25).map(r=>({query:r.key,impressions:r.impressions,position:r.position}));
 const recommendations=scope.flatMap(p=>{
  const issues=[];
  if(p.title.length>65)issues.push("Skróć lub uporządkuj tytuł; sprawdź czy najważniejszy temat jest na początku.");
  if(p.description.length<50||p.description.length>165)issues.push("Przejrzyj opis SEO; dopasuj go do rzeczywistej zawartości.");
  if(p.body&&tokens(p.body).length<80)issues.push("Sprawdź, czy treść odpowiada na pytania kierowców i zawiera konkretne informacje.");
  if(duplicates.some(d=>d.left===p.path||d.right===p.path))issues.push("Porównaj podobne strony; rozdziel intencje, zanim zmienisz adresy lub treści.");
  if(cannibalization.some(d=>d.pages.some(r=>r.path===p.path)))issues.push("Sprawdź intencję wspólnych zapytań w GSC; wiele adresów nie musi oznaczać problemu.");
  return issues.length?[{path:p.path,issues}]:[];
 }).slice(0,150);
 return {scope:scope.length,totalPages:pages.length,duplicates:duplicates.slice(0,100),cannibalization,gaps,recommendations,gscState:paired?.state||"unavailable"};
}
export function createContentOptimizer({dir,context,now=Date.now}){
 const file=path.join(dir,"seo-content-optimizer.json");let busy=false;
 function read(){try{const s=JSON.parse(fs.readFileSync(file,"utf8"));if(s.version!==1||!Array.isArray(s.reports)||!Array.isArray(s.baseline)||!Array.isArray(s.changes))throw Error("Invalid optimizer store");return s;}catch(e){if(e.code==="ENOENT")return {version:1,reports:[],baseline:[],changes:[],lastAttempt:0};throw e;}}
 function write(s){fs.mkdirSync(dir,{recursive:true});const tmp=file+"."+randomUUID()+".tmp";try{fs.writeFileSync(tmp,JSON.stringify(s,null,2),{flag:"wx",mode:0o600});fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
 function status(){const s=read();return {busy,lastAttempt:s.lastAttempt,reports:s.reports.slice().reverse(),changes:s.changes.slice().reverse()};}
 async function run(){
  if(busy)return {state:"busy"};
  const s=read(),time=now();if(s.lastAttempt&&time-s.lastAttempt<15*60000)return {state:"cooldown"};
  busy=true;s.lastAttempt=time;
  try{
   write(s);const c=await context(),at=new Date(time).toISOString();
   const report=analyzeContent(c);
   const previous=new Map(s.baseline.map(p=>[p.path,p]));
   const next=c.pages.slice(0,300).map(p=>({path:p.path,title:p.title,description:p.description,hash:hash([p.title,p.description])}));
   for(const p of next){const old=previous.get(p.path);if(old&&old.hash!==p.hash)s.changes.push({path:p.path,observedAt:at,before:{title:old.title,description:old.description},after:{title:p.title,description:p.description}});}
   s.baseline=next;s.changes=s.changes.slice(-500);
   const metrics=c.gsc?.state==="ready"?{startDate:c.gsc.startDate,endDate:c.gsc.endDate,pages:(c.gsc.pages||[]).slice(0,50).map(r=>({...r,path:routeOf(r.key,c.origin)})).filter(r=>r.path)}:null;
   const comparisons=[];
   if(metrics){for(const change of s.changes.slice(-100)){
    const day=change.observedAt.slice(0,10);
    if(metrics.startDate<=day)continue;
    const before=[...s.reports].reverse().find(r=>r.metrics?.endDate<day&&r.metrics.pages.some(p=>p.path===change.path));
    const a=before?.metrics.pages.find(p=>p.path===change.path),b=metrics.pages.find(p=>p.path===change.path);
    if(a&&b&&before.metrics.startDate&&before.metrics.endDate)comparisons.push({path:change.path,observedAt:change.observedAt,before:{start:before.metrics.startDate,end:before.metrics.endDate,clicks:a.clicks,impressions:a.impressions,ctr:a.ctr,position:a.position},after:{start:metrics.startDate,end:metrics.endDate,clicks:b.clicks,impressions:b.impressions,ctr:b.ctr,position:b.position}});
   }}
   s.reports.push({...report,at,metrics,comparisons:comparisons.slice(-30)});s.reports=s.reports.slice(-12);write(s);return {state:"success"};
  }finally{busy=false;}
 }
 return {status,run};
}
