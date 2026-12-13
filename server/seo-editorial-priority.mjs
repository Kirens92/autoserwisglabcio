// Deterministic editorial heuristics, not a Google ranking or factual accuracy score.
const normalize=s=>String(s||"").toLocaleLowerCase("pl").normalize("NFKD").replace(/\p{M}/gu,"").replace(/ł/g,"l").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const broad=new Set(["serwis","auto","mechanik","samochod","silnik","przeglad","moc","warsztat"]);
const branded=/\b(?:glabcio|gl bcio|glabcio pl)\b/;
const local=/\b(?:ostrow(?:ie|a|u)?|wielkopolsk\w*)\b/;
function matches(query,term){
 const t=normalize(term);if(!t||broad.has(t))return false;
 return query.split(" ").some(w=>w===t||(t.length>=5&&w.startsWith(t)))||(" "+query+" ").includes(" "+t+" ");
}
const winter=new Set(["akumulator","zimny-silnik","kontrolki","elektryka"]);
const summer=new Set(["klimatyzacja","przeglad"]);
export function rankTopics(topics,rows,day){
 const month=Number(day.slice(5,7)),season=month===12||month<=2?"zima":month<=5?"wiosna":month<=8?"lato":"jesień";
 return topics.map(([id,title,terms])=>{
  let impressions=0,localImpressions=0,ctrOpportunity=0,nearTop=0,matched=0,base=0;
  for(const row of rows.slice(0,1000)){
   const q=normalize(row.key),n=Number(row.impressions),position=Number(row.position),ctr=Number(row.ctr);
   if(!q||branded.test(q)||!Number.isFinite(n)||n<=0||!terms.some(t=>matches(q,t)))continue;
   impressions+=n;matched++;
   const isLocal=local.test(q),near=position>=2&&position<=10,low=Number.isFinite(ctr)&&ctr>=0&&ctr<.03&&n>=10;
   if(isLocal)localImpressions+=n;if(near)nearTop+=n;if(low)ctrOpportunity+=n;
   base+=n*(1+(isLocal?.5:0)+(near?.4:0)+(low?.5:0));
  }
  const seasonal=(season==="zima"&&winter.has(id))||(season==="lato"&&summer.has(id));
  return {id,title,impressions,localImpressions,nearTop,ctrOpportunity,matched,season,seasonal,score:Math.round(base*(seasonal?1.2:1)+(seasonal?1:0))};
 }).sort((a,b)=>b.score-a.score||b.impressions-a.impressions||a.id.localeCompare(b.id));
}
export function qualityChecks(d){
 const words=String(d.body||"").trim().split(/\s+/).filter(Boolean).length;
 const headings=(String(d.body||"").match(/^##\s+\S/gm)||[]).length;
 const checks=[
 ["title","Tytuł H1: 20–85 znaków",String(d.title||"").length>=20&&String(d.title||"").length<=85,10],
 ["meta","Meta title: 20–65 znaków",String(d.metaTitle||"").length>=20&&String(d.metaTitle||"").length<=65,15],
 ["description","Meta description: 70–165 znaków",String(d.description||"").length>=70&&String(d.description||"").length<=165,15],
 ["length","Treść: 400–700 słów (cel redakcyjny)",words>=400&&words<=700,20],
 ["headings","Co najmniej dwa nagłówki H2",headings>=2,10],
 ["faq","Co najmniej dwa pytania FAQ",Array.isArray(d.faq)&&d.faq.length>=2,10],
 ["links","Co najmniej jeden link do podstrony, nie tylko strony głównej",Array.isArray(d.links)&&d.links.some(l=>l!=="/"),10],
 ["review","Lista kwestii do sprawdzenia",Array.isArray(d.verify)&&d.verify.length>0,10]
 ].map(([id,label,ok,weight])=>({id,label,ok,weight}));
 return {score:checks.reduce((n,c)=>n+(c.ok?c.weight:0),0),words,headings,checks};
}
export function contentCalendar(ranked,day,usedToday=false){
 const start=Date.parse(day+"T12:00:00Z");
 return ranked.slice(0,30).map((topic,i)=>({...topic,date:new Date(start+(i+(usedToday?1:0))*86400000).toISOString().slice(0,10)}));
}
