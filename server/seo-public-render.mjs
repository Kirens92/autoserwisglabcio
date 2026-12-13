// Public, escaped HTML from the same CMS records used by the React views.
const arr=v=>Array.isArray(v)?v:[];
const str=v=>typeof v==="string"?v.trim():"";
const heading=(...parts)=>parts.map(str).filter(Boolean).join(" ");
const localPhoto=p=>typeof p==="string"&&/^\/uploads\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|avif)$/i.test(p)?p:"";
const hours=value=>{
 const m=str(value).match(/^(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})$/);
 if(!m||+m[1]>23||+m[3]>23||+m[2]>59||+m[4]>59)return null;
 return {opens:m[1].padStart(2,"0")+":"+m[2],closes:m[3].padStart(2,"0")+":"+m[4]};
};
export function buildPublicSeo({route,origin,site={},services=[],ecu={},realizations=[],landing=[],articles=[],seo,escape}){
 const e=escape,b=site.business||{},businessId=origin+"/#workshop",name="Auto Serwis Gl@bcio";
 const text=(tag,v)=>str(v)?"<"+tag+">"+e(str(v))+"</"+tag+">":"";
 const link=(href,label)=>'<a href="'+e(href)+'">'+e(label)+'</a>';
 const photo=(src,alt)=>localPhoto(src)?'<img src="'+e(localPhoto(src))+'" alt="'+e(str(alt))+'" loading="lazy" decoding="async" style="max-width:100%;height:auto">':"";
 const section=(title,body)=>body?'<section>'+text("h2",title)+body+'</section>':"";
 const servicesList=arr(services).length?arr(services):arr(site.services?.items);
 const list=(items,render)=>arr(items).map(render).join("");
 const serviceCards=items=>list(items,s=>'<article>'+text("h3",s?.title)+text("p",s?.description||s?.text)+'</article>');
 const specialization=landing.length?section("Poznaj nasze specjalizacje",list(landing,p=>'<article><h3>'+link("/uslugi/"+p.slug,p.title)+'</h3>'+text("p",p.intro)+'</article>')):"";
 const recent=arr(realizations).filter(r=>str(r?.slug)&&str(r.title)).slice().sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
 const realizationCards=items=>list(items,r=>'<article><h3>'+link("/realizacje/"+encodeURIComponent(r.slug),r.title)+'</h3>'+text("p",r.excerpt)+'</article>');
 const phone=str(b.phone),tel=phone.replace(/[^+0-9]/g,"");
 const contact=section("Kontakt",'<address>'+e(name)+'<br>'+e([b.street,b.postalCode,b.city].map(str).filter(Boolean).join(", "))+'</address>'+(tel?'<p>'+link("tel:"+tel,phone)+'</p>':""));
 const nav='<nav aria-label="Nawigacja">'+[["/","Strona główna"],["/uslugi","Usługi"],["/ecu-tcu","ECU / TCU"],["/realizacje","Realizacje"],["/partnerzy","Partnerzy"],...(articles.length?[["/poradniki","Poradniki"]]:[])].map(([url,label])=>link(url,label)).join(" · ")+'</nav>';
 const wrap=html=>'<main class="seo-public-fallback" style="max-width:960px;margin:auto;padding:32px 24px;line-height:1.6;color:#eee;background:#0a0a0a"><style>.seo-public-fallback a{color:#e0ad31;text-decoration:underline}.seo-public-fallback h1{font-size:2rem;font-weight:700;margin:1.2rem 0}.seo-public-fallback h2{font-size:1.5rem;font-weight:700;margin:1.2rem 0 .4rem}.seo-public-fallback h3{font-size:1.1rem;font-weight:600;margin:.8rem 0}.seo-public-fallback p{margin:.5rem 0}.seo-public-fallback section{margin:1.5rem 0}</style>'+nav+html+contact+'</main>';
 const address={streetAddress:str(b.street),postalCode:str(b.postalCode),addressLocality:str(b.city)};
 const opening=[];
 for(const [value,dayOfWeek] of [[b.hoursWeekdays,["Monday","Tuesday","Wednesday","Thursday","Friday"]],[b.hoursSaturday,["Saturday"]],[b.hoursSunday,["Sunday"]]]){
  const time=hours(value);if(time)opening.push({"@type":"OpeningHoursSpecification",dayOfWeek,...time});
 }
 const provider={"@type":"AutoRepair","@id":businessId,name,url:origin+"/"};
 if(phone)provider.telephone=phone;
 if(str(b.email))provider.email=str(b.email);
 if(Object.values(address).every(Boolean))provider.address={"@type":"PostalAddress",...address,addressCountry:"PL"};
 if(str(b.city))provider.areaServed=str(b.city);
 if(opening.length)provider.openingHoursSpecification=opening;
 const offerCatalog={"@type":"OfferCatalog",name:"Usługi warsztatu",itemListElement:servicesList.filter(s=>str(s?.title)).map(s=>({"@type":"Offer",itemOffered:{"@type":"Service",name:str(s.title),...(str(s.description||s.text)?{description:str(s.description||s.text)}:{}),provider:{"@id":businessId}}}))};
 if(offerCatalog.itemListElement.length)provider.hasOfferCatalog=offerCatalog;
 let html="",schema=[],image="";
 const parts=route.split("/").filter(Boolean);
 const isDetail=parts.length===2;
 const groupLabels={uslugi:"Usługi",realizacje:"Realizacje",poradniki:"Poradniki","ecu-tcu":"ECU / TCU",partnerzy:"Partnerzy"};
 if(route!=="/"&&groupLabels[parts[0]]){
  const crumbs=[{name:"Strona główna",item:origin+"/"},{name:groupLabels[parts[0]],item:origin+"/"+parts[0]}];
  if(isDetail)crumbs.push({name:seo.title,item:origin+route});
  schema.push({"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:crumbs.map((c,i)=>({"@type":"ListItem",position:i+1,...c}))});
 }
 if(route==="/"){
  const hero=site.hero||{},spec=site.specialization||{},about=site.about||{};
  html=wrap(text("h1",heading(hero.titleLine1,hero.titleLine2)||seo.title)+text("p",hero.description||seo.description)+photo(hero.image,hero.imageAlt)+section(spec.title,list(arr(spec.brands).slice(0,2),s=>'<article>'+text("h3",s.name)+text("p",s.description)+'</article>')+text("p",spec.description))+section(site.services?.title||"Usługi",text("p",site.services?.description)+serviceCards(servicesList.slice(0,6))+link("/uslugi","Pełny zakres usług"))+section(about.title,text("p",about.description))+section(site.realizations?.title||"Realizacje",realizationCards(recent.slice(0,3))+link("/realizacje","Wszystkie realizacje")));
  schema.push({"@context":"https://schema.org",...provider});image=localPhoto(hero.image);
 }else if(route==="/uslugi"){
  html=wrap(text("h1","Kompleksowy zakres usług")+text("p",seo.description)+section("Usługi",serviceCards(servicesList))+specialization+(articles.length?section("Poradniki",link("/poradniki","Przeczytaj nasze poradniki motoryzacyjne")):""));
  if(offerCatalog.itemListElement.length)schema.push({"@context":"https://schema.org",...provider});
 }else if(route==="/ecu-tcu"){
  html=wrap(text("h1",heading(ecu.hero?.titleLine1,ecu.hero?.titleLine2)||seo.title)+text("p",ecu.hero?.description||seo.description)+section(ecu.services?.title||"Usługi ECU / TCU",text("p",ecu.services?.description)+serviceCards(ecu.services?.items))+section(ecu.problem?.title,text("p",ecu.problem?.description))+section(ecu.shipping?.title,text("p",ecu.shipping?.description))+section(ecu.faq?.title||"FAQ",list(arr(ecu.faq?.items).slice(0,3),q=>text("h3",q.question)+text("p",q.answer))));
  schema.push({"@context":"https://schema.org","@type":"Service",name:heading(ecu.hero?.titleLine1,ecu.hero?.titleLine2)||"ECU / TCU",description:seo.description,url:origin+route,provider});
  image=localPhoto(ecu.media?.heroImage);
 }else if(route==="/realizacje"){
  html=wrap(text("h1","Nasze realizacje")+text("p",seo.description)+realizationCards(recent));
 }else if(route.startsWith("/realizacje/")){
  const item=recent.find(r=>"/realizacje/"+encodeURIComponent(r.slug)===route);
  if(item){html=wrap('<article>'+text("h1",item.title)+text("p",item.excerpt)+photo(item.image,item.title)+section("Zgłoszenie klienta",text("p",item.clientReport))+section("Diagnostyka",text("p",item.diagnosis))+section("Realizacja",list(str(item.content).split(/\n+/),p=>text("p",p)))+'</article>');image=localPhoto(item.image);}
 }else if(route.startsWith("/uslugi/"))image=localPhoto(landing.find(p=>"/uslugi/"+p.slug===route)?.image);
 else if(route.startsWith("/poradniki/"))image=localPhoto(articles.find(p=>"/poradniki/"+p.slug===route)?.image);
 return {html,schema,image:image?origin+image:""};
}
export function jsonLd(value){return JSON.stringify(value).replaceAll("<","\\u003c");}
