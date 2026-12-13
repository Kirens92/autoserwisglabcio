import fs from "node:fs";
import path from "node:path";
import {randomUUID} from "node:crypto";
const fail=message=>{throw Object.assign(Error(message),{status:400});};
const clean=(v,max,optional=false)=>{if(typeof v!=="string"||v.length>max||(!optional&&!v.trim())||/[\x00-\x08\x0b-\x1f]/.test(v))fail("Sprawdź wymagane pola i długość.");return v.trim();};
function day(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))fail("Nieprawidłowa data.");const d=new Date(v+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)fail("Nieprawidłowa data.");return v;}
function count(v,max){if(!Number.isInteger(v)||v<0||v>max)fail("Nieprawidłowa liczba.");return v;}
function reviewLink(v){if(v==="")return "";let u;try{u=new URL(clean(v,1000));}catch{fail("Wklej link z Profilu Firmy w Google.");}
 if(u.protocol!=="https:"||u.username||u.password||u.port||!((u.hostname==="g.page"&&u.pathname.endsWith("/review"))||(u.hostname==="search.google.com"&&u.pathname==="/local/writereview"&&u.searchParams.get("placeid"))))fail("Użyj linku do opinii g.page/.../review lub search.google.com/local/writereview.");
 return u.href;}
const checklist=["Nazwa, adres i telefon zgodne z CMS","Godziny otwarcia i godziny świąteczne","Kategorie i rzeczywiście świadczone usługi","Aktualny adres strony internetowej","Aktualne zdjęcia warsztatu za zgodą właściciela","Odpowiedzi na opinie bez danych klientów","Spójność danych w katalogach lokalnych"];
const initial=()=>({version:1,reviewUrl:"",checks:checklist.map((title,i)=>({id:String(i),title,done:false})),snapshots:[],posts:[]});
export function readLocalBusiness(dir){
 try{const s=JSON.parse(fs.readFileSync(path.join(dir,"seo-local-business.json"),"utf8"));if(s.version!==1||typeof s.reviewUrl!=="string"||!Array.isArray(s.checks)||!Array.isArray(s.snapshots)||!Array.isArray(s.posts))throw Error("Invalid local business store");return s;}catch(e){if(e.code==="ENOENT")return initial();throw e;}
}
function write(dir,s){fs.mkdirSync(dir,{recursive:true});const target=path.join(dir,"seo-local-business.json"),tmp=target+"."+randomUUID()+".tmp";try{fs.writeFileSync(tmp,JSON.stringify(s,null,2),{flag:"wx",mode:0o600});fs.renameSync(tmp,target);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
export function updateLocalBusiness(dir,input){
 const s=readLocalBusiness(dir),id=randomUUID(),at=new Date().toISOString();
 switch(input?.action){
 case "review-link":s.reviewUrl=reviewLink(input.url);break;
 case "check":{const c=s.checks.find(c=>c.id===input.id);if(!c||typeof input.done!=="boolean")fail("Nieprawidłowa kontrola.");c.done=input.done;c.checkedAt=at;break;}
 case "snapshot":{
  if(s.snapshots.length>=3000)fail("Limit 3000 pomiarów.");
  if(!["own","competitor"].includes(input.kind)||!["Google Maps","Google local pack"].includes(input.source))fail("Wybierz typ pomiaru.");
  const name=input.kind==="own"?"Auto Serwis Gl@bcio":clean(input.name,120),phrase=clean(input.phrase,200),location=clean(input.location,160),date=day(input.date);
  const rank=input.rank==="not-found"?"not-found":count(input.rank,100);if(rank===0)fail("Pozycja od 1 do 100.");
  const rating=input.rating===null?null:input.rating;if(rating!==null&&(!Number.isFinite(rating)||rating<1||rating>5||Math.abs(rating*10-Math.round(rating*10))>1e-8))fail("Ocena od 1 do 5, jedno miejsce po przecinku.");
  const reviews=input.reviews===null?null:count(input.reviews,10000000),note=clean(input.note??"",500,true);
  s.snapshots.push({id,at,kind:input.kind,source:input.source,name,phrase,location,date,rank,rating,reviews,note});break;
 }
 case "post":{
  if(s.posts.length>=500)fail("Limit 500 wpisów.");
  if(!["Google Business Profile","Facebook"].includes(input.channel))fail("Wybierz kanał.");
  const title=clean(input.title,120),body=clean(input.body,1500),date=day(input.date);
  s.posts.push({id,at,channel:input.channel,title,body,date,status:"draft"});break;
 }
 case "post-status":{const p=s.posts.find(p=>p.id===input.id);if(!p||!["draft","ready","published"].includes(input.status))fail("Nieprawidłowy status.");p.status=input.status;p.updatedAt=at;break;}
 case "remove":{if(!["posts","snapshots"].includes(input.collection))fail("Nieprawidłowa kolekcja.");const i=s[input.collection].findIndex(x=>x.id===input.id);if(i<0)fail("Nie znaleziono wpisu.");s[input.collection].splice(i,1);break;}
 default:fail("Nieznana operacja.");
 }
 write(dir,s);return s;
}
