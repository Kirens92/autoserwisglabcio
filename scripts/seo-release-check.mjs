import {pathToFileURL} from "node:url";
import path from "node:path";
import {performance} from "node:perf_hooks";
export const publicRoutes=["/","/uslugi","/ecu-tcu","/realizacje","/partnerzy","/poradniki","/regulamin","/polityka-prywatnosci","/polityka-cookies","/robots.txt","/sitemap.xml","/llms.txt","/ai-knowledge.txt"];
export const privateRoutes=["audit","marketing","search-console","landing-pages","ai-automation","knowledge","indexnow","health","optimizer","overview","google/status","local-business","page-metadata","performance"].map(x=>"/api/admin/seo/"+x);
const expectedOrigin="https://autoserwisglabcio.pl";
function noindex(value){return /\bnoindex\b/i.test(value||"");}
function metaRobots(html){return html.match(/<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=["']([^"']*)["']/i)?.[1]||"";}
export async function releaseCheck({base,mode,request=globalThis.fetch,now=()=>performance.now()}){
 if(!["staging","production"].includes(mode))throw Error("Choose staging or production");
 const url=new URL(base);if(url.pathname!=="/"||url.search||url.hash||url.username||url.password)throw Error("Use an origin only");
 const staging=mode==="staging";
 const rows=[];
 async function check(route,expected,extra=()=>true){
  const start=now();
  try{
   const r=await request(url.origin+route,{method:"GET",redirect:"manual",signal:AbortSignal.timeout(15000),headers:{"cache-control":"no-cache"}});
   const elapsed=Math.round(now()-start),body=await r.text();
   const ok=r.status===expected&&extra(r,body);
   rows.push({route,expected,actual:r.status,ok,ms:elapsed});
  }catch{rows.push({route,expected,actual:null,ok:false,ms:Math.round(now()-start)});}
 }
 for(const route of publicRoutes){
  await check(route,200,(r,body)=>{
   if(staging&&!noindex(r.headers.get("x-robots-tag")))return false;
   if(route==="/robots.txt")return /text\/plain/i.test(r.headers.get("content-type")||"")&&body.includes(expectedOrigin+"/sitemap.xml");
   if(route==="/sitemap.xml")return /<urlset\b/.test(body)&&body.includes("<loc>"+expectedOrigin+"/</loc>")&&!body.includes("testowy.zarembatech.pl");
   if(route==="/llms.txt"||route==="/ai-knowledge.txt")return /text\/plain/i.test(r.headers.get("content-type")||"")&&body.includes(expectedOrigin);
   if(!/<title>[^<]+<\/title>/i.test(body))return false;
   if(staging&&!noindex(metaRobots(body)))return false;
   if(!staging&&route!=="/poradniki"&&(noindex(metaRobots(body))||noindex(r.headers.get("x-robots-tag"))))return false;
   return body.includes(expectedOrigin+(route==="/" ? "/" : route));
  });
 }
 await check("/nowa-strona?release-check=1",301,r=>r.headers.get("location")==="/?release-check=1");
 await check("/__seo-release-missing__",404,(r,b)=>noindex(r.headers.get("x-robots-tag"))||noindex(metaRobots(b)));
 await check("/admin/seo-center",200,(r,b)=>noindex(r.headers.get("x-robots-tag"))||noindex(metaRobots(b)));
 for(const route of privateRoutes)await check(route,401,(r,b)=>/no-store/i.test(r.headers.get("cache-control")||"")&&noindex(r.headers.get("x-robots-tag"))&&JSON.parse(b).message==="Brak dostępu");
 return rows;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{
  const [mode,base]=process.argv.slice(2);
  const expected=mode==="staging"?"https://testowy.zarembatech.pl":mode==="production"?expectedOrigin:null;
  if(!expected||!base||new URL(base).origin!==expected)throw Error("Usage: node scripts/seo-release-check.mjs staging https://testowy.zarembatech.pl | production https://autoserwisglabcio.pl");
  const rows=await releaseCheck({base,mode});
  for(const r of rows)console.log((r.ok?"OK":"FAIL")+" "+r.route+" HTTP "+(r.actual??"—")+" (expected "+r.expected+") "+r.ms+" ms");
  console.log(rows.filter(r=>r.ok).length+"/"+rows.length+" checks passed; timings are sequential response observations, not a load test.");
  if(rows.some(r=>!r.ok))process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=1;}
}
