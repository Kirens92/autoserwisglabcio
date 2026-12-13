import fs from "node:fs";
import path from "node:path";
import {randomUUID} from "node:crypto";
const fail=(message,status=400)=>Object.assign(Error(message),{status});
export function editableRoute(route){return ["/","/uslugi","/ecu-tcu"].includes(route)||/^\/uslugi\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(route||"");}
export const serviceDefaults={title:"Usługi samochodowe Ostrów Wielkopolski | Auto Serwis Gl@bcio",description:"Mechanika, elektryka, diagnostyka komputerowa i kompleksowy serwis samochodowy w Ostrowie Wielkopolskim. Sprawdź zakres usług Auto Serwis Gl@bcio."};
function validate(value){
 if(!value||typeof value.title!=="string"||typeof value.description!=="string")throw fail("Uzupełnij tytuł i opis.");
 const title=value.title.trim(),description=value.description.trim();
 if(title.length<10||title.length>100||description.length<50||description.length>320||/[\x00-\x1f<>]/.test(title+description))throw fail("Tytuł 10–100 znaków, opis 50–320 znaków; bez HTML i znaków sterujących.");
 return {title,description};
}
function write(file,value){
 fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=file+"."+randomUUID()+".tmp";
 try{fs.writeFileSync(tmp,JSON.stringify(value,null,2),{flag:"wx",mode:0o600});fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
}
export function readServiceMeta(dir){
 try{return validate(JSON.parse(fs.readFileSync(path.join(dir,"seo-services-meta.json"),"utf8")));}catch(e){if(e.code==="ENOENT")return {...serviceDefaults};throw e;}
}
export function saveServiceMeta(dir,value){readServiceMeta(dir);const next=validate(value);write(path.join(dir,"seo-services-meta.json"),next);return next;}
export function patchCmsMeta(file,value){
 const next=validate(value);
 const current=JSON.parse(fs.readFileSync(file,"utf8"));
 if(!current||Array.isArray(current)||typeof current!=="object"||!current.seo||typeof current.seo!=="object"||Array.isArray(current.seo))throw fail("Brak poprawnego rekordu SEO w CMS.",409);
 write(file,{...current,seo:{...current.seo,...next}});return next;
}
export function applyPageMetadata({route,expected,value,confirmed,current,save}){
 if(!editableRoute(route)||confirmed!==true)throw fail("Wybierz publiczną stronę i potwierdź zmianę.");
 const next=validate(value),old=current(route);
 if(!old)throw fail("Strona nie jest dostępna do edycji.",404);
 if(!expected||expected.title!==old.title||expected.description!==old.description)throw fail("Metadane zmieniły się od odczytu. Odśwież i sprawdź różnice.",409);
 if(old.title===next.title&&old.description===next.description)return {state:"unchanged",before:old,after:next};
 save(route,next);return {state:"saved",before:old,after:next};
}
function routeOf(url,origin){try{const u=new URL(url);return u.origin===origin&&!u.search&&!u.hash?u.pathname.replace(/\/+$/,"")||"/":null;}catch{return null;}}
const genericBrand=/\bgl[@a]?bcio\b/i;
export function pageOpportunities({pages,paired,gsc,origin="https://autoserwisglabcio.pl"}){
 const scope=pages.filter(p=>editableRoute(p.path)),byPath=new Map(scope.map(p=>[p.path,[]]));
 for(const r of paired?.state==="ready"?paired.rows||[]:[]){
  const route=routeOf(r.page,origin),impressions=Number(r.impressions),position=Number(r.position),ctr=Number(r.ctr);
  if(!byPath.has(route)||!r.key||genericBrand.test(r.key)||!Number.isFinite(impressions)||impressions<5||!Number.isFinite(position)||position<1||position>20||!Number.isFinite(ctr)||ctr<0||ctr>1)continue;
  const local=/ostr[oó]w|wielkopolsk/i.test(r.key);
  const score=Math.round(impressions*(1+(local?.5:0)+(position>=2&&position<=10?.4:0)+(ctr<.03?.5:0)));
  byPath.get(route).push({query:String(r.key).slice(0,200),impressions,clicks:Number(r.clicks)||0,ctr,position,score,local});
 }
 return scope.map(p=>{
  const queries=byPath.get(p.path).sort((a,b)=>b.score-a.score).slice(0,10);
  const metric=gsc?.state==="ready"?(gsc.pages||[]).find(r=>routeOf(r.key,origin)===p.path):null;
  const issues=[];
  if(p.title.length>65)issues.push("Sprawdź długość tytułu.");
  if(p.description.length<70||p.description.length>165)issues.push("Sprawdź długość opisu.");
  if(queries.some(q=>q.ctr<.03&&q.impressions>=10))issues.push("Niski CTR dla części zapytań — sprawdź zgodność tytułu i opisu z intencją.");
  if(queries.some(q=>q.local&&q.position>=2&&q.position<=10))issues.push("Lokalne frazy na pozycjach 2–10 — priorytet ręcznego przeglądu.");
  const suggestedTitle=p.path==="/"?"Mechanik Ostrów Wielkopolski | Auto Serwis Gl@bcio":p.path==="/uslugi"?"Usługi samochodowe – Ostrów Wielkopolski | Gl@bcio":p.title;
  return {path:p.path,current:{title:p.title,description:p.description},suggestion:{title:suggestedTitle,description:p.description},issues,queries,score:queries.reduce((sum,q)=>sum+q.score,0),metrics:metric?{clicks:metric.clicks,impressions:metric.impressions,ctr:metric.ctr,position:metric.position}:null};
 }).sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path));
}
