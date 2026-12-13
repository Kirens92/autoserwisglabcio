import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,cp,rm,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {createServer} from "node:net";
import {chromium} from "playwright";

const work=await mkdtemp(join(tmpdir(),"glabcio-browser-"));
const data=join(work,"data");
const screenshots=resolve(process.env.SEO_SCREENSHOTS||"test-results/seo-browser");
await mkdir(screenshots,{recursive:true});
await cp("data",data,{recursive:true});
const socket=createServer();socket.listen(0,"127.0.0.1");await once(socket,"listening");
const port=socket.address().port;await new Promise(r=>socket.close(r));
const origin="http://127.0.0.1:"+port;
const child=spawn(process.execPath,["server/serve.mjs"],{env:{...process.env,PORT:String(port),DATA_DIR:data,DIST_DIR:resolve("dist"),SEO_NOINDEX:"1",ADMIN_LOGIN:"browser-test",ADMIN_PASSWORD:"browser-fixture-password",SESSION_SECRET:"browser-fixture-secret-only",AI_SEO_STAGING_TEST:"0",AI_SEO_RUN:"0",AI_SEO_GEMINI_KEY:"",AI_SEO_FREE_TIER_CONFIRMED:"0",GSC_SERVICE_ACCOUNT_JSON_B64:"",GSC_OAUTH_STAGING_TEST:"0",GSC_OAUTH_CLIENT_ID:"",GSC_OAUTH_CLIENT_SECRET:"",GSC_OAUTH_ENCRYPTION_KEY:"",GSC_OAUTH_REDIRECT_URI:"",INDEXNOW_ENABLED:"0",INDEXNOW_KEY:"",SEO_MONITOR_ENABLED:"0",GOOGLE_PLACES_API_KEY:""},stdio:"inherit"});
let browser;
async function waitReady(){for(let i=0;i<100;i++){try{if((await fetch(origin)).ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error("Server failed to start");}
async function context(options={}){
 const ctx=await browser.newContext(options);
 await ctx.route("**/*",route=>{const url=new URL(route.request().url());return url.origin===origin&&!url.pathname.startsWith("/mw/")?route.continue():route.abort();});
 return ctx;
}
async function checkOverflow(page){const sizes=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(sizes.scroll<=sizes.width+2,"Horizontal overflow: "+JSON.stringify(sizes));}
try{
 await waitReady();browser=await chromium.launch({headless:true});
 for(const [name,viewport] of [["desktop",{width:1440,height:900}],["mobile",{width:390,height:844}]]){
  const ctx=await context({viewport});
  await ctx.addInitScript(()=>localStorage.setItem("glabcio-cookie-consent","necessary"));
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  for(const [route,selector,label] of [["/",".home-hero h1","home"],["/uslugi",".services-page h1, main h1","services"],["/ecu-tcu","main h1, .ecu-page h1","ecu"],["/realizacje","main h1","realizations"],["/poradniki","main h1","knowledge"]]){
   const response=await page.goto(origin+route,{waitUntil:"domcontentloaded"});
   assert.equal(response.status(),200);
   await page.locator(selector).first().waitFor({state:"visible"});
   await page.waitForFunction(()=>!document.querySelector(".seo-public-fallback"));
   await checkOverflow(page);
   assert.match(await page.locator('meta[name="robots"]').getAttribute("content"),/noindex/);
   await page.screenshot({path:join(screenshots,name+"-"+label+".png"),animations:"disabled",fullPage:false});
  }
  await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
  if(name==="mobile"){
   const menu=page.locator(".home-menu-btn");await menu.click();
   assert.equal(await menu.getAttribute("aria-expanded"),"true");await menu.click();
  }
  assert.deepEqual(errors,[],name+" uncaught page errors");
  await ctx.close();
 }
 const nojs=await context({javaScriptEnabled:false});const staticPage=await nojs.newPage();
 await staticPage.goto(origin+"/");await staticPage.locator(".seo-public-fallback h1").waitFor();
 assert.ok(await staticPage.locator(".seo-public-fallback a[href='/uslugi']").count());
 await nojs.close();
 const ctx=await context({viewport:{width:1440,height:900}}),page=await ctx.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin+"/admin/seo-center");
 await page.getByRole("heading",{name:"Wymagane logowanie"}).waitFor();
 await page.getByRole("link",{name:"Przejdź do logowania"}).click();
 await page.getByPlaceholder("Login administratora").fill("browser-test");
 await page.locator('input[type="password"]').fill("browser-fixture-password");
 await page.getByRole("button",{name:"Zaloguj do panelu"}).click();
 await page.getByRole("heading",{name:"Wszystko w jednym panelu."}).waitFor();
 await page.goto(origin+"/admin/seo-center");
 await page.getByRole("heading",{name:"Centrum widoczności"}).waitFor();
 assert.equal(await page.locator("header").filter({hasText:"SEO & Marketing Center"}).evaluate(el=>getComputedStyle(el).position),"relative","SEO header must not overlay scrolling reports");
 for(const [tab,heading] of [["Local SEO i AI","Local SEO & AI Visibility"],["Local Business","Local Business Center"],["Search Console","Google Search Console"],["Podstrony SEO","Podstrony usługowe SEO"],["AI Automation","AI Automation Center"],["Baza wiedzy","Gl@bcio Knowledge Center"],["Indeksacja i Health","Indeksacja i SEO Health Monitor"],["Content Optimizer","Content Optimizer & Automation Overview"],["Integracje i narzędzia","Narzędzia bez płatnych abonamentów"]]){
  await page.getByRole("button",{name:tab,exact:true}).click();
  await page.getByRole("heading",{name:heading,exact:true}).waitFor();
 }
 await page.getByRole("button",{name:"Search Console",exact:true}).click();
 await page.getByText("OAuth zablokowany na stagingu.",{exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Połącz z Google",exact:true}).isDisabled(),true);
 assert.equal(await page.getByRole("button",{name:"Rozłącz konto Google",exact:true}).isDisabled(),true);
 await page.getByRole("button",{name:"AI Automation",exact:true}).click();
 await page.getByText("Staging: połączenie z Gemini zablokowane.").waitFor();
 assert.equal(await page.getByRole("button",{name:"Generuj teraz"}).isDisabled(),true);
 await page.getByRole("button",{name:"Baza wiedzy",exact:true}).click();
 await page.getByRole("button",{name:"Nowy artykuł"}).click();
 await page.getByLabel("Adres URL",{exact:true}).fill("browser-fixture");
 await page.getByLabel("Tytuł H1",{exact:true}).fill("Prywatny szkic przeglądarkowy");
 await page.getByLabel("Meta title",{exact:true}).fill("Test przeglądarkowy");
 await page.getByRole("button",{name:"Zapisz",exact:true}).click();
 await page.getByText("Zapisano artykuł.",{exact:true}).waitFor();
 assert.equal((await ctx.request.get(origin+"/poradniki/browser-fixture")).status(),404);
 await page.screenshot({path:join(screenshots,"admin-knowledge.png"),animations:"disabled"});
 assert.deepEqual(errors,[],"Admin uncaught page errors");
 await ctx.close();
 console.log("Browser smoke checks completed (external services blocked).");
}finally{
 await browser?.close();
 if(child.exitCode===null&&child.signalCode===null){const exited=once(child,"exit");child.kill();await exited;}
 await rm(work,{recursive:true,force:true});
}
