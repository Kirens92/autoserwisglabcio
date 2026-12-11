import fs from "node:fs";
import path from "node:path";
import {randomUUID} from "node:crypto";
const err=(message,status=400)=>Object.assign(new Error(message),{status});
const clean=(v,max,min=0)=>{if(typeof v!=="string"||v.length>max||v.trim().length<min)throw err("Sprawdź wymagane pola i długość treści.");return v.trim();};
const slugOk=s=>typeof s==="string"&&s.length<=100&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
export const categories=["Diagnostyka","Mechanika","Elektryka","Peugeot i Citroën","Eksploatacja"];
export function readKnowledge(dir){
 try{const rows=JSON.parse(fs.readFileSync(path.join(dir,"seo-knowledge.json"),"utf8"));if(!Array.isArray(rows)||rows.length>500)throw Error("Invalid knowledge store");return rows;}
 catch(e){if(e.code==="ENOENT")return [];throw e;}
}
export function publicKnowledge(dir,now=Date.now()){
 try{return readKnowledge(dir).filter(a=>a.status==="published"&&Date.parse(a.publishAt)<=now).map(a=>({slug:a.slug,title:a.title,metaTitle:a.metaTitle,description:a.description,body:a.body,category:a.category,tags:a.tags,author:a.author,image:a.image,imageAlt:a.imageAlt,faq:a.faq,links:a.links,publishAt:a.publishAt,updatedAt:a.updatedAt})).sort((a,b)=>b.publishAt.localeCompare(a.publishAt));}
 catch{return [];}
}
function save(dir,rows){
 fs.mkdirSync(dir,{recursive:true});const target=path.join(dir,"seo-knowledge.json"),tmp=target+"."+randomUUID()+".tmp";
 try{fs.writeFileSync(tmp,JSON.stringify(rows,null,2),{flag:"wx",mode:0o600});fs.renameSync(tmp,target);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
}
export function saveKnowledge(dir,input,{reviewed=[],allowedLinks=[],now=Date.now()}={}){
 if(!input||!slugOk(input.slug))throw err("Nieprawidłowy slug.");
 const rows=readKnowledge(dir),index=rows.findIndex(a=>a.slug===input.slug),old=rows[index];
 if(old&&old.updatedAt!==(input.updatedAt??null))throw err("Wpis zmienił się. Odśwież edytor.",409);
 if(!old&&rows.length>=500)throw err("Limit artykułów.");
 const sourceId=old?.sourceId||clean(input.sourceId??"",100);
 if(sourceId&&!old&&!reviewed.some(d=>d.id===sourceId&&d.status==="reviewed"))throw err("Najpierw zweryfikuj szkic AI.");
 if(sourceId&&rows.some(a=>a.sourceId===sourceId&&a.slug!==input.slug))throw err("Szkic AI został już wykorzystany.",409);
 if(!["draft","published"].includes(input.status)||!categories.includes(input.category))throw err("Nieprawidłowy status lub kategoria.");
 const article={slug:input.slug,sourceId,title:clean(input.title,150,1),metaTitle:clean(input.metaTitle,150,1),description:clean(input.description,320),body:clean(input.body,16000),category:input.category,author:clean(input.author,120),image:clean(input.image,300),imageAlt:clean(input.imageAlt,200),status:input.status};
 if(!Array.isArray(input.tags)||input.tags.length>10||!Array.isArray(input.faq)||input.faq.length>12||!Array.isArray(input.links)||input.links.length>12)throw err("Nieprawidłowe listy.");
 article.tags=[...new Set(input.tags.map(t=>clean(t,60,1)))];
 article.faq=input.faq.map(q=>({question:clean(q?.question,250,1),answer:clean(q?.answer,1500,1)}));
 article.links=[...new Set(input.links.map(l=>clean(l,200,1)))];
 if(article.links.some(l=>!allowedLinks.includes(l)))throw err("Wybierz istniejące publiczne linki.");
 if(article.image&&(!/^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpe?g|webp|avif)$/i.test(article.image)||!article.imageAlt||!fs.existsSync(path.join(dir,article.image.slice(1)))))throw err("Wybierz istniejące lokalne zdjęcie i opis alternatywny.");
 if(article.status==="published"){
  if(input.confirmed!==true||!article.author||article.description.length<40||article.body.length<500)throw err("Wymagana akceptacja merytoryczna, autor, opis i pełna treść.");
  const timestamp=input.publishAt?Date.parse(input.publishAt):now;
  if(!Number.isFinite(timestamp))throw err("Nieprawidłowy termin publikacji.");
  article.publishAt=new Date(timestamp).toISOString();
 }else article.publishAt=null;
 article.updatedAt=new Date(now).toISOString();
 if(old)rows[index]=article;else rows.push(article);
 save(dir,rows);return rows;
}
export function articleBlocks(body){
 return body.split(/\n+/).map(s=>s.trim()).filter(Boolean).map(s=>s.startsWith("## ")?{heading:true,text:s.slice(3)}:{heading:false,text:s});
}
export function knowledgeHtml(articles,article,escape,origin,allowedLinks){
 const e=escape;
 const wrap=html=>'<main style="max-width:900px;margin:auto;padding:100px 24px;color:#eee;background:#0a0a0a"><nav><a href="/">Strona główna</a> / <a href="/poradniki">Poradniki</a></nav>'+html+'</main>';
 if(!article)return wrap('<h1>Poradniki motoryzacyjne</h1>'+articles.map(a=>'<article><h2><a href="/poradniki/'+e(a.slug)+'">'+e(a.title)+'</a></h2><p>'+e(a.description)+'</p></article>').join(""));
 const a=article;
 const schema=JSON.stringify({"@context":"https://schema.org","@type":"Article",headline:a.title,description:a.description,author:{"@type":a.author==="Auto Serwis Gl@bcio"?"Organization":"Person",name:a.author},publisher:{"@type":"Organization",name:"Auto Serwis Gl@bcio"},datePublished:a.publishAt,dateModified:a.updatedAt,mainEntityOfPage:origin+"/poradniki/"+a.slug,...(a.image?{image:origin+a.image}:{})}).replaceAll("<","\\u003c");
 return wrap('<article><h1>'+e(a.title)+'</h1><p>'+e(a.author)+' · '+e(a.publishAt.slice(0,10))+'</p><p>'+e(a.description)+'</p>'+(a.image?'<img style="max-width:100%" src="'+e(a.image)+'" alt="'+e(a.imageAlt)+'">':'')+articleBlocks(a.body).map(b=>b.heading?'<h2>'+e(b.text)+'</h2>':'<p>'+e(b.text)+'</p>').join("")+(a.faq.length?'<h2>Najczęstsze pytania</h2>'+a.faq.map(q=>'<h3>'+e(q.question)+'</h3><p>'+e(q.answer)+'</p>').join(""):'')+'<ul>'+a.links.filter(l=>allowedLinks.includes(l)).map(l=>'<li><a href="'+e(l)+'">'+e(l)+'</a></li>').join("")+'</ul></article><script type="application/ld+json">'+schema+'</script>');
}
