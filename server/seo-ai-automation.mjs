import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { rankTopics,qualityChecks,contentCalendar } from "./seo-editorial-priority.mjs";

export const DEFAULT_CONFIG = { enabled: true, provider: "gemini", hour: "04:00", timezone: "Europe/Warsaw", dailyLimit: 1, mode: "draft", modules: ["articles","metadata","keywords","faq","links","duplicates","social","report"] };
const MODEL = "gemini-3.1-flash-lite";
const topics = [
 ["puretech-objawy","1.2 PureTech – objawy, które warto zgłosić mechanikowi",["puretech"]],
 ["bluehdi-halasy","1.5 BlueHDi – nietypowe odgłosy silnika i diagnostyka",["bluehdi"]],
 ["ecu-diagnostyka","Kiedy podejrzewać problem ze sterownikiem ECU?",["ecu","sterownik"]],
 ["utrata-mocy","Dlaczego samochód traci moc?",["utrata mocy","traci moc","turbo"]],
 ["diagbox","Co można sprawdzić podczas diagnostyki Diagbox?",["diagbox","diagnostyka"]],
 ["elektryka","Objawy usterek elektrycznych samochodu",["elektryk","elektryka"]],
 ["kontrolki","Kontrolki ostrzegawcze – kiedy przerwać jazdę?",["kontrolka","check engine"]],
 ["akumulator","Problemy z rozruchem i akumulatorem",["akumulator","rozruch"]],
 ["peugeot-przeglad","Jak przygotować Peugeot do wizyty w warsztacie?",["peugeot"]],
 ["citroen-przeglad","Jak przygotować Citroën do diagnostyki?",["citro"]],
 ["hamulce","Objawy problemów z hamulcami",["hamul"]],
 ["wycieki","Wycieki płynów – jakie informacje przekazać mechanikowi?",["wyciek"]],
 ["klimatyzacja","Klimatyzacja nie chłodzi – co warto sprawdzić w warsztacie?",["klimatyz"]],
 ["drgania","Drgania podczas jazdy – jak opisać objawy?",["drgani"]],
 ["zimny-silnik","Problemy z uruchomieniem zimnego silnika",["zimny silnik","rozruch","odpalanie"]],
 ["przeglad","Jak przygotować samochód do dłuższej podróży?",["dłuższa podróż","przed wyjazdem","przygotowanie auta"]],
 ["olej-kontrola","Wymiana oleju – co sprawdzić przed wizytą w warsztacie?",["wymiana oleju","olej silnikowy"]],
 ["bluehdi-rozrzad","1.5 BlueHDi – co ustalić z mechanikiem w sprawie rozrządu?",["bluehdi rozrząd","wymiana rozrządu","bluehdi wymiana rozrządu"]],
 ["peugeot-diagnostyka","Diagnostyka Peugeot – jakie objawy zgłosić mechanikowi?",["serwis peugeot","diagnostyka peugeot"]],
 ["citroen-diagnostyka","Diagnostyka Citroën – jak opisać usterkę?",["serwis citroen","diagnostyka citroen"]],
 ["geometria-objawy","Kiedy warto sprawdzić geometrię kół?",["geometria kół","zbieżność kół"]],
 ["hamulce-kontrola","Kontrola hamulców przed zimą – na co zwrócić uwagę?",["kontrola hamulców","hamulce zimą"]]
];
function localClock(ms) {
 const parts = new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Warsaw",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(ms));
 const get = k => parts.find(p=>p.type===k).value;
 return {day:get("year")+"-"+get("month")+"-"+get("day"),time:get("hour")+":"+get("minute")};
}
const fail = (message,status=400) => Object.assign(new Error(message),{status});
const clean = (v,max,min=1) => {if(typeof v!=="string"||v.trim().length<min||v.length>max)throw fail("Nieprawidłowa długość treści.");return v.trim();};
const normalized = s => s.toLocaleLowerCase("pl").normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu," ").trim();
function similarity(a,b) {const x=new Set(normalized(a).split(" ")),y=new Set(normalized(b).split(" "));return [...x].filter(k=>y.has(k)).length/new Set([...x,...y]).size;}
function validateDraft(raw, links) {
 if(!raw||typeof raw!=="object")throw fail("Nieprawidłowa odpowiedź modelu.");
 const draft={title:clean(raw.title,150),metaTitle:clean(raw.metaTitle,100),description:clean(raw.description,320,40),body:clean(raw.body,16000,500),facebook:clean(raw.facebook,2000),googlePost:clean(raw.googlePost,1500)};
 if(!Array.isArray(raw.faq)||raw.faq.length<1||raw.faq.length>6)throw fail("Nieprawidłowe FAQ.");
 draft.faq=raw.faq.map(row=>({question:clean(row?.question,250),answer:clean(row?.answer,1200)}));
 if(!Array.isArray(raw.links)||raw.links.length>8||raw.links.some(l=>typeof l!=="string"||!links.includes(l)))throw fail("Nieprawidłowe linki.");
 draft.links=[...new Set(raw.links)];
 if(!Array.isArray(raw.verify)||!raw.verify.length||raw.verify.length>12)throw fail("Brak listy informacji do weryfikacji.");
 draft.verify=raw.verify.map(v=>clean(v,500));
 return draft;
}
export function createAiAutomation({dir,env=process.env,request=globalThis.fetch,now=Date.now,context=async()=>({}),staging=false}){
 const file=path.join(dir,"seo-ai-automation.json");
 const initial=()=>({version:1,enabled:true,attempts:[],drafts:[],extraTopics:[]});
 function read(){
  try{const s=JSON.parse(fs.readFileSync(file,"utf8"));if(s.version!==1||typeof s.enabled!=="boolean"||!Array.isArray(s.attempts)||!Array.isArray(s.drafts))throw Error("Invalid AI store");return {...s,extraTopics:Array.isArray(s.extraTopics)?s.extraTopics:[]};}
  catch(e){if(e.code==="ENOENT")return initial();throw e;}
 }
 function write(s){
  fs.mkdirSync(dir,{recursive:true});const tmp=file+"."+randomUUID()+".tmp";
  try{fs.writeFileSync(tmp,JSON.stringify(s,null,2),{flag:"wx",mode:0o600});fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
 }
 const stagingTest=staging&&env.AI_SEO_STAGING_TEST==="1"&&env.AI_SEO_RUN==="0"&&env.GSC_OAUTH_STAGING_TEST==="1"&&env.INDEXNOW_ENABLED!=="1"&&env.SEO_MONITOR_ENABLED!=="1"&&!env.GSC_SERVICE_ACCOUNT_JSON_B64;
 const runtimeReady=()=>(staging?stagingTest:env.AI_SEO_RUN==="1"&&env.AI_SEO_STAGING_TEST!=="1")&&env.AI_SEO_FREE_TIER_CONFIRMED==="1"&&Boolean(env.AI_SEO_GEMINI_KEY);
 function status(){const s=read();return {remainingTopics:[...topics,...s.extraTopics].filter(([id])=>!s.drafts.some(d=>d.topicId===id)).map(([id,title])=>({id,title})),config:{...DEFAULT_CONFIG,enabled:s.enabled},model:MODEL,ready:runtimeReady(),staging,stagingTest,schedulerActive:!staging&&runtimeReady()&&s.enabled,clock:localClock(now()),attempts:s.attempts.slice(-90).reverse(),drafts:s.drafts.slice().reverse().map(d=>({...d,quality:qualityChecks(d)}))};}
 function addTopic(title,keywords){
  title=clean(title,180);
  if(!Array.isArray(keywords)||keywords.length>8)throw fail("Maksymalnie 8 słów kluczowych.");
  const terms=keywords.map(k=>clean(k,60).toLocaleLowerCase("pl"));
  const s=read();if(s.extraTopics.length>=365)throw fail("Limit 365 dodatkowych tematów.");
  if([...topics,...s.extraTopics].some(t=>similarity(t[1],title)>=0.8))throw fail("Podobny temat już istnieje.");
  s.extraTopics.push([randomUUID(),title,terms]);write(s);return status();
 }
 function setEnabled(enabled){if(typeof enabled!=="boolean")throw fail("Nieprawidłowy status.");const s=read();s.enabled=enabled;write(s);return status();}
 function review(id,decision,edited){
  if(!["reviewed","rejected","draft"].includes(decision))throw fail("Nieprawidłowa decyzja.");
  const s=read(),d=s.drafts.find(x=>x.id===id);if(!d)throw fail("Nie znaleziono szkicu.",404);
  if(edited){const next=validateDraft(edited,d.allowedLinks);if(s.drafts.some(x=>x.id!==id&&similarity(x.title,next.title)>=0.8))throw fail("Podobny tytuł już istnieje.");Object.assign(d,next);}
  d.status=decision;d.reviewedAt=new Date(now()).toISOString();write(s);return status();
 }
 let planning=null;
 async function plan(){
  if(planning)return planning;
  planning=(async()=>{
   const c=await context(),s=read(),clock=localClock(now());
   const rows=c.gscState==="ready"&&Array.isArray(c.queries)?c.queries:[];
   const remaining=[...topics,...s.extraTopics].filter(([id])=>!s.drafts.some(d=>d.topicId===id));
   const ranked=rankTopics(remaining,rows,clock.day);
   const eligible=staging?ranked.filter(t=>t.impressions>0):ranked;
   return {gscState:c.gscState||"unavailable",generatedAt:new Date(now()).toISOString(),calendar:contentCalendar(eligible,clock.day,s.attempts.some(a=>a.day===clock.day)),remaining:remaining.length,matched:ranked.filter(t=>t.impressions>0).length,serviceOpportunities:rows.filter(r=>Number(r.impressions)>=20&&Number(r.ctr)<.03&&Number(r.position)>=2&&Number(r.position)<=10&&/mechanik|warsztat|serwis/i.test(String(r.key))&&/ostr[oó]w|wielkopolsk/i.test(String(r.key))&&!/gl.?bcio/i.test(String(r.key))).sort((a,b)=>b.impressions-a.impressions).slice(0,10).map(r=>({query:String(r.key).slice(0,200),impressions:Number(r.impressions),ctr:Number(r.ctr),position:Number(r.position)}))};
  })();
  try{return await planning;}finally{planning=null;}
 }
 async function run({scheduled=false}={}){
  const clock=localClock(now()),s=read();
  if(!runtimeReady()||!s.enabled||(staging&&scheduled))return {state:"disabled"};
  if(scheduled&&clock.time<DEFAULT_CONFIG.hour)return {state:"too-early"};
  if(s.attempts.some(x=>x.day===clock.day))return {state:"daily-limit"};
  if(s.drafts.filter(d=>d.status==="draft").length>=14)return {state:"review-backlog"};
  if(s.drafts.length>=365)return {state:"storage-limit"};
  const remaining=[...topics,...s.extraTopics].filter(([id])=>!s.drafts.some(d=>d.topicId===id));
  if(!remaining.length)return {state:"topics-exhausted"};
  // Reserve the daily attempt before awaiting anything: no automatic retry after crash or quota error.
  const attempt={id:randomUUID(),day:clock.day,at:new Date(now()).toISOString(),state:"running"};
  s.attempts.push(attempt);s.attempts=s.attempts.slice(-400);write(s);
  function finish(state,message,draft){
   const latest=read();const record=latest.attempts.find(a=>a.id===attempt.id);if(!record)throw Error("Missing attempt");
   Object.assign(record,{state,message,finishedAt:new Date(now()).toISOString()});
   if(draft)latest.drafts.push(draft);write(latest);return {state,message};
  }
  try{
   const c=await context();
   // Search terms are used locally only; never transmit raw GSC queries, CMS notes, customer data or secrets to Gemini.
   const rows=Array.isArray(c.queries)?c.queries:[];
   const ranked=rankTopics(remaining,c.gscState==="ready"?rows:[],clock.day),priority=ranked[0];
   const topic=remaining.find(t=>t[0]===priority.id);
   if(staging&&(c.gscState!=="ready"||priority.impressions<=0))return finish("gsc-required","Brak dopasowania do rzeczywistych danych GSC. Nie wywołano Gemini; próba dzienna została zapisana.");
   const links=["/","/uslugi","/ecu-tcu","/realizacje",...(Array.isArray(c.links)?c.links.filter(l=>/^\/uslugi\/[a-z0-9-]+$/.test(l)).slice(0,30):[])];
   const audit={pages:Number(c.pages)||0,flagged:Number(c.flagged)||0,sitemapCount:Number(c.sitemapCount)||0,searchConsole:c.gscState||"unavailable",topicImpressions:priority.impressions,priority,priorityQueries:rows.filter(r=>Number(r.impressions)>0).sort((a,b)=>Number(b.impressions)-Number(a.impressions)).slice(0,10).map(r=>({query:String(r.key).slice(0,200),impressions:Number(r.impressions),clicks:Number(r.clicks)||0,ctr:Number(r.ctr)||0,position:Number(r.position)||0}))};
   const prompt="Napisz po polsku szkic poradnika dla kierowców, temat: "+topic[1]+". Marka Auto Serwis Gl@bcio, Ostrów Wielkopolski. Nie twierdź, że warsztat wykonuje konkretne naprawy, jeśli nie ma potwierdzenia. Nie wymyślaj źródeł, cen, terminów, opinii ani danych klientów. Nie podawaj niezweryfikowanych parametrów technicznych lub instrukcji ryzykownych napraw. Wskazuj kiedy przerwać jazdę i skorzystać z profesjonalnej pomocy. Treść 400–700 słów, zwykły tekst, nagłówki H2 zaczynaj od ## w osobnych liniach. Zwróć wyłącznie JSON: {title,metaTitle,description,body,faq:[{question,answer}],links:[ścieżki],facebook,googlePost,verify:[informacje do sprawdzenia]}. Wybierz tylko pasujące linki z listy "+JSON.stringify(links)+". Posty są szkicami, bez obietnic. Nie używaj HTML. Dopasuj posty do aktualnej pory roku: "+priority.season+". Tytuł H1 maksymalnie 85 znaków, meta title 20–65 znaków, opis 70–165 znaków. Nie powtarzaj nazwy marki bez potrzeby. Zalecenia dotyczące kontrolek i płynów uzależnij od instrukcji konkretnego pojazdu. Nie twierdź, że mechanicy mają konkretne doświadczenie, którego nie potwierdzono.";
   const response=await request("https://generativelanguage.googleapis.com/v1beta/models/"+MODEL+":generateContent",{method:"POST",redirect:"error",signal:AbortSignal.timeout(60000),headers:{"content-type":"application/json","x-goog-api-key":env.AI_SEO_GEMINI_KEY},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:8192,temperature:0.4}})});
   if(!response.ok)return finish(response.status===429?"quota":"error","Gemini HTTP "+response.status+"; bez ponawiania dziś.");
   const json=await response.json();const candidate=json.candidates?.[0];
   if(candidate?.finishReason!=="STOP")return finish("error","Niepełna lub zablokowana odpowiedź modelu.");
   const raw=JSON.parse(candidate.content.parts.filter(p=>!p.thought&&typeof p.text==="string").map(p=>p.text).join(""));
   const draft=validateDraft(raw,links);
   const current=read();
   if(current.drafts.some(d=>similarity(d.title,draft.title)>=0.8||similarity(d.body,draft.body)>=0.75))return finish("duplicate","Odrzucono podobną treść.");
   return finish("success","Zapisano szkic do weryfikacji.",{...draft,id:randomUUID(),topicId:topic[0],topic:topic[1],status:"draft",createdAt:new Date(now()).toISOString(),allowedLinks:links,audit});
  }catch{return finish("error","Nie udało się wygenerować lub zweryfikować szkicu. Bez ponawiania dziś.");}
 }
 function start(){
  if(staging||!runtimeReady())return null;
  const tick=()=>{void run({scheduled:true}).catch(()=>console.warn("AI SEO: błąd lokalnego zadania"));};
  const timer=setInterval(tick,60000);timer.unref();tick();return timer;
 }
 return {status,setEnabled,addTopic,review,run,start,plan};
}
