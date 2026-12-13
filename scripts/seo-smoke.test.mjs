import assert from "node:assert/strict";
import { test } from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, writeFile, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { generateKeyPairSync, verify } from "node:crypto";
import { createSearchConsole } from "../server/search-console.mjs";
import { createGoogleOAuth,GSC_SCOPE,GSC_CALLBACK,GSC_STAGING_CALLBACK } from "../server/google-oauth.mjs";
import { createAiAutomation } from "../server/seo-ai-automation.mjs";
import { rankTopics,qualityChecks,contentCalendar } from "../server/seo-editorial-priority.mjs";
import { saveKnowledge,publicKnowledge } from "../server/seo-knowledge.mjs";
import { createIndexNow,fingerprint } from "../server/seo-indexnow.mjs";
import { createSeoMonitor } from "../server/seo-monitor.mjs";
import { analyzeContent,createContentOptimizer } from "../server/seo-content-optimizer.mjs";
import { pageOpportunities,applyPageMetadata,readServiceMeta,saveServiceMeta,patchCmsMeta } from "../server/seo-page-opportunities.mjs";
import { backup,verifyBackup,restore } from "./seo-backup.mjs";
import { checkConfig } from "./seo-preflight.mjs";
import { readFile,symlink } from "node:fs/promises";

async function freePort() {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return port;
}

async function fixture(t, { noindex = false, robots = "index, follow", publicContent = false } = {}) {
  const root = await mkdtemp(join(tmpdir(), "glabcio-seo-"));
  const dist = join(root, "dist");
  const data = join(root, "data");
  await mkdir(dist);
  await mkdir(data);
  await copyFile(new URL(process.env.SEO_TEST_BUILT === "1" ? "../dist/index.html" : "../index.html", import.meta.url), join(dist, "index.html"));
  await copyFile(new URL("../public/robots.txt", import.meta.url), join(dist, "robots.txt"));
  await writeFile(join(dist, "sample.css"), "body{}");
  await writeFile(join(data, "site-content.json"), JSON.stringify({ seo: {
    title: 'Gl@bcio & <Test> "$&"', description: 'Opis "test" & <tag> $&', robots
  }}));
  await writeFile(join(data, "realizations.json"), JSON.stringify([{slug: "naprawa-żółć", title: "Test", excerpt: "Opis", createdAt: "2025-01-01", updatedAt: "2026-12-01"}]));
  if(publicContent){
    await writeFile(join(data,"site-content.json"),JSON.stringify({
      seo:{title:"Warsztat testowy",description:"Opis testowego warsztatu.",robots},
      hero:{titleLine1:"Twój samochód.",titleLine2:"Nasza specjalizacja.",description:"Treść CMS & <script>alert(1)</script>"},
      business:{phone:"+48 123 456 789",email:"test@example.invalid",street:"Testowa 1",postalCode:"63-400",city:"Ostrów Wielkopolski",hoursWeekdays:"8:00–17:00",hoursSaturday:"8:00–13:00",hoursSunday:"zamknięte"},
      specialization:{title:"Specjalizacja",brands:[{name:"Peugeot",description:"Obsługa Peugeot"}]},
      services:{title:"Usługi",items:[{title:"Zapasowa usługa",text:"Opis"}]},
      about:{title:"O warsztacie",description:"Opis firmy"}
    }));
    await writeFile(join(data,"services.json"),JSON.stringify([{title:"Diagnostyka testowa",description:"Opis usługi z CMS",icon:"Wrench"}]));
    await writeFile(join(data,"ecu-tcu.json"),JSON.stringify({seo:{title:"ECU test z CMS",description:"Opis ECU z CMS"},hero:{titleLine1:"Sterowniki",titleLine2:"ECU TCU",description:"Opis diagnostyki"},services:{title:"Zakres",items:[{title:"Diagnostyka ECU",text:"Informacje"}]},faq:{title:"FAQ",items:[{question:"Co to ECU?",answer:"Sterownik silnika."}]}}));
    await writeFile(join(data,"realizations.json"),JSON.stringify([{slug:"naprawa-test",title:"Naprawa testowa",excerpt:"Opis naprawy",content:"Treść realizacji",image:"/uploads/test.jpg",createdAt:"2026-01-01"}]));
    await mkdir(join(dist,"assets"));
    await writeFile(join(dist,"assets","sample-12345678.js"),"console.log(1)");
  }
  const port = await freePort();
  const base = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["server/serve.mjs"], {
    env: { ...process.env, PORT: String(port), DIST_DIR: dist, DATA_DIR: data, SEO_NOINDEX: noindex ? "1" : "0", ADMIN_LOGIN: "seo-test", ADMIN_PASSWORD: "fixture-password", SESSION_SECRET: "fixture-secret-only-for-tests", INDEXNOW_ENABLED:"0", INDEXNOW_KEY:"", SEO_MONITOR_ENABLED:"0", AI_SEO_STAGING_TEST:"0", AI_SEO_RUN: "0", AI_SEO_FREE_TIER_CONFIRMED: "0", AI_SEO_GEMINI_KEY: "", GSC_OAUTH_STAGING_TEST:"0", GSC_OAUTH_CLIENT_ID:"", GSC_OAUTH_CLIENT_SECRET:"", GSC_OAUTH_ENCRYPTION_KEY:"", GSC_OAUTH_REDIRECT_URI:"", GSC_SERVICE_ACCOUNT_JSON_B64: "", GSC_PROPERTY: "sc-domain:autoserwisglabcio.pl" },
    stdio: "ignore",
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    await rm(root, { recursive: true, force: true });
  });
  for (let i = 0; i < 80; i++) {
    try { await fetch(base + "/"); return (path, options = {}) => fetch(base + path, { redirect: "manual", ...options }); } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error("Server did not start");
}

test("SEO foundation: public routes, CMS metadata, redirects and sitemap", async t => {
  const get = await fixture(t);
  const home = await get("/");
  assert.equal(home.status, 200);
  assert.equal(home.headers.get("x-robots-tag"), null);
  const html = await home.text();
  assert.ok(html.includes('<title>Gl@bcio &amp; &lt;Test&gt; &quot;$&amp;&quot;</title>'));
  assert.ok(html.includes('name="robots" content="index, follow"'));
  assert.ok(html.includes('name="twitter:title" content="Gl@bcio &amp;'));
  for (const path of ["/uslugi", "/ecu-tcu", "/partnerzy", "/realizacje", "/regulamin", "/polityka-prywatnosci", "/polityka-cookies", "/realizacje/naprawa-%C5%BC%C3%B3%C5%82%C4%87"]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.ok((await response.text()).includes('rel="canonical" href="https://autoserwisglabcio.pl' + path + '"'), path);
  }
  for (const path of ["/brak-strony", "/realizacje/brak", "/missing.css"]) {
    const response = await get(path);
    assert.equal(response.status, 404, path);
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
  }
  assert.equal((await get("/sample.css")).status, 200);
  const robots = await get("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get("content-type"), /text\/plain/);
  assert.ok((await robots.text()).includes("Sitemap:"));
  const alias = await get("/nowa-strona?utm_source=test");
  assert.equal(alias.status, 301);
  assert.equal(alias.headers.get("location"), "/?utm_source=test");
  const admin = await get("/admin/seo");
  assert.equal(admin.status, 200);
  assert.match(admin.headers.get("x-robots-tag"), /noindex/);
  const sitemap = await (await get("/sitemap.xml")).text();
  assert.ok(sitemap.includes("/partnerzy</loc>"));
  assert.ok(sitemap.includes("<lastmod>2026-12-01</lastmod>"));
  assert.ok(!sitemap.includes("/admin"));
  assert.equal((await get("/api/services")).status, 200);
});

test("Existing CMS noindex is preserved, not silently migrated", async t => {
  const get = await fixture(t, { robots: "noindex, follow" });
  assert.match((await get("/")).headers.get("x-robots-tag"), /noindex/);
  const sitemap = await (await get("/sitemap.xml")).text();
  assert.ok(!sitemap.includes("<loc>https://autoserwisglabcio.pl/</loc>"));
});

test("Staging SEO_NOINDEX protects pages and AI knowledge endpoint", async t => {
  const get = await fixture(t, { noindex: true });
  for (const path of ["/", "/partnerzy", "/llms.txt", "/sitemap.xml"]) {
    const response = await get(path);
    assert.match(response.headers.get("x-robots-tag"), /noindex/, path);
  }
});

test("SEO Center audit is private, read-only and uses actual CMS configuration", async t => {
  const get = await fixture(t);
  const anonymous = await get("/api/admin/seo/audit");
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get("cache-control"), /no-store/);
  const login = await get("/api/admin/login", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({login: "seo-test", password: "fixture-password"})});
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const headers = {cookie};
  const response = await get("/api/admin/seo/audit", {headers});
  assert.equal(response.status, 200);
  assert.match(response.headers.get("x-robots-tag"), /noindex/);
  assert.match(response.headers.get("cache-control"), /no-store/);
  const audit = await response.json();
  assert.equal(audit.pages.length, 9);
  assert.equal(audit.sitemapCount, 9);
  assert.equal(audit.realizationCount, 1);
  assert.equal(audit.pages[0].robots, "index, follow");
  assert.ok(audit.pages[0].title.includes("Gl@bcio & <Test>"));
  assert.ok(audit.pages.some(p => p.path === "/partnerzy" && p.inSitemap));
  assert.ok(audit.checks.some(c => c.status === "manual"));
  assert.ok(!JSON.stringify(audit).includes("fixture-secret"));
  assert.equal((await get("/api/admin/seo/audit", {method:"POST", headers})).status, 405);
  const page = await get("/admin/seo-center");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("x-robots-tag"), /noindex/);
});

test("Marketing tracker validates writes and stores manual observations privately", async t => {
  const get = await fixture(t);
  const endpoint = "/api/admin/seo/marketing";
  assert.equal((await get(endpoint)).status,401);
  assert.equal((await get(endpoint,{method:"POST"})).status,401);
  const login = await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
  const headers = {cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
  const post = data => get(endpoint,{method:"POST",headers,body:JSON.stringify(data)});
  const first = await get(endpoint,{headers});
  assert.equal(first.status,200);
  assert.match(first.headers.get("cache-control"), /no-store/);
  const initial = await first.json();
  assert.equal(initial.observations.length,0);
  assert.equal(initial.keywords.length,6);
  assert.equal((await post({action:"keyword",phrase:initial.keywords[0].phrase})).status,400);
  const added = await post({action:"keyword",phrase:"test lokalny"});
  assert.equal(added.status,200);
  const keyword = (await added.json()).keywords.at(-1);
  const observation = {action:"observation",keywordId:keyword.id,kind:"rank",source:"Google Maps",result:2,date:"2026-12-11",location:"Ostrów",note:"ręczny test"};
  assert.equal((await post({...observation,result:0})).status,400);
  assert.equal((await post({...observation,date:"2026-02-31"})).status,400);
  assert.equal((await post(observation)).status,200);
  assert.equal((await post({...observation,kind:"ai",source:"Gemini",result:"mentioned"})).status,200);
  assert.equal((await post({...observation,kind:"ai",source:"Google Maps",result:"mentioned"})).status,400);
  assert.equal((await post({action:"task",title:"Sprawdź katalog",due:"2026-12-20"})).status,200);
  const stored = await (await get(endpoint,{headers})).json();
  assert.equal(stored.observations.length,2);
  assert.equal(stored.observations[0].result,2);
  assert.equal(stored.observations[1].result,"mentioned");
  const task = stored.tasks.at(-1);
  assert.equal((await post({action:"task-status",id:task.id,done:true})).status,200);
  assert.equal((await get(endpoint,{method:"POST",headers:{...headers,"sec-fetch-site":"cross-site"},body:JSON.stringify({action:"task",title:"invalid"})})).status,403);
  assert.equal((await get(endpoint,{method:"POST",headers,body:"x".repeat(17000)})).status,413);
  const final = await (await get(endpoint,{headers})).json();
  assert.equal(final.tasks.at(-1).done,true);
  assert.equal(final.tasks.length,stored.tasks.length);
  assert.equal(final.observations.length,2);
  const knowledge = await (await get("/llms.txt")).text();
  assert.ok(!knowledge.includes("test lokalny"));
  const home = await (await get("/")).text();
  assert.ok(home.includes("Gl@bcio &amp;"));
});

test("Search Console endpoint is private and gracefully handles missing configuration", async t => {
  const get = await fixture(t);
  const endpoint = "/api/admin/seo/search-console";
  assert.equal((await get(endpoint)).status,401);
  const login = await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
  const headers = {cookie:login.headers.get("set-cookie").split(";")[0]};
  const response = await get(endpoint+"?days=28",{headers});
  assert.equal(response.status,200);
  assert.match(response.headers.get("cache-control"),/no-store/);
  assert.deepEqual(await response.json(),{configured:false,property:"sc-domain:autoserwisglabcio.pl",state:"not-configured"});
  assert.equal((await get(endpoint+"?days=100",{headers})).status,400);
  assert.equal((await get(endpoint,{headers,method:"POST"})).status,405);
});
test("Search Console uses read-only signed JWT, aggregate totals and cached mock reports", async () => {
  const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
  const account={type:"service_account",client_email:"fixture@example.invalid",private_key:privateKey.export({type:"pkcs8",format:"pem"}).toString()};
  const env={GSC_SERVICE_ACCOUNT_JSON_B64:Buffer.from(JSON.stringify(account)).toString("base64")};
  let calls=0;
  const api=createSearchConsole({env,now:()=>Date.parse("2026-12-11T20:00:00Z"),request:async (url,options)=>{
    calls++;
    if(url==="https://oauth2.googleapis.com/token"){
      const jwt=options.body.get("assertion");
      const [head,payload,signature]=jwt.split(".");
      assert.ok(verify("RSA-SHA256",Buffer.from(head+"."+payload),publicKey,Buffer.from(signature,"base64url")));
      const claims=JSON.parse(Buffer.from(payload,"base64url").toString());
      assert.equal(claims.scope,"https://www.googleapis.com/auth/webmasters.readonly");
      return Response.json({access_token:"fixture-token",expires_in:3600});
    }
    assert.ok(url.includes("sc-domain%3Aautoserwisglabcio.pl/searchAnalytics/query"));
    assert.equal(options.headers.authorization,"Bearer fixture-token");
    const q=JSON.parse(options.body);
    assert.equal(q.startDate,"2026-11-11");
    assert.equal(q.endDate,"2026-12-08");
    assert.equal(q.dataState,"final");
    return Response.json({rows:[{keys:q.dimensions.length?["fixture-row"]:[],clicks:q.dimensions.length?2:10,impressions:100,ctr:0.1,position:5}]});
  }});
  const [a,b]=await Promise.all([api.report(28),api.report(28)]);
  assert.equal(calls,5);
  assert.deepEqual(a,b);
  assert.equal(a.totals.clicks,10);
  assert.equal(a.queries[0].clicks,2);
  assert.equal(a.state,"ready");
  assert.ok(!JSON.stringify(a).includes("fixture-token"));
  await api.report(28);
  assert.equal(calls,5);
  await assert.rejects(api.report(3),RangeError);
});

test("Landing pages keep drafts private and publish crawlable HTML only after approval", async t => {
  const get=await fixture(t);
  const admin="/api/admin/seo/landing-pages", pub="/api/seo/landing-pages", slug="serwis-peugeot", route="/uslugi/"+slug;
  assert.equal((await get(admin)).status,401);
  assert.equal((await get(admin,{method:"POST"})).status,401);
  assert.deepEqual(await (await get(pub)).json(),[]);
  assert.equal((await get(pub+"?slug="+slug)).status,404);
  assert.equal((await get(route)).status,404);
  assert.ok(!(await (await get("/sitemap.xml")).text()).includes(route));
  const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
  const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
  const post=payload=>get(admin,{method:"POST",headers,body:JSON.stringify(payload)});
  const draft=(await (await get(admin,{headers})).json()).pages[0];
  assert.equal(draft.published,false);
  assert.equal((await post({...draft,published:true})).status,400);
  const page={...draft,description:"Opis potwierdzonej oferty serwisu Peugeot dla kierowców z Ostrowa Wielkopolskiego.",intro:"Informacje o diagnostyce i ustalaniu zakresu prac z warsztatem.",body:"Treść usługi testowej. ".repeat(10)+"<script>alert(1)</script>",faq:[{question:"Jak umówić wizytę?",answer:"Skontaktuj się z warsztatem."}],related:["naprawa-żółć"],published:true};
  assert.equal((await post({...page,image:"javascript:alert(1)",imageAlt:"test"})).status,400);
  const saved=await post(page);
  assert.equal(saved.status,200);
  const stored=(await saved.json()).pages.find(p=>p.slug===slug);
  assert.equal(stored.published,true);
  const response=await get(route);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.ok(html.includes("<h1>"+page.title+"</h1>"));
  assert.ok(html.includes("Jak umówić wizytę?"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(html.includes('rel="canonical" href="https://autoserwisglabcio.pl'+route+'"'));
  assert.ok(html.includes('"@type":"Service"'));
  const detail=await (await get(pub+"?slug="+slug)).json();
  assert.equal(detail.related[0].slug,"naprawa-żółć");
  assert.ok((await (await get("/sitemap.xml")).text()).includes(route));
  assert.equal((await post(page)).status,409);
  assert.equal((await post({...stored,published:false})).status,200);
  assert.equal((await get(route)).status,404);
  assert.deepEqual(await (await get(pub)).json(),[]);
  assert.equal((await get("/uslugi")).status,200);
  assert.equal((await get("/")).status,200);
});

test("AI Automation is private, configured as requested, and disabled without free runtime setup", async t => {
  const get=await fixture(t);
  const endpoint="/api/admin/seo/ai-automation";
  assert.equal((await get(endpoint)).status,401);
  assert.equal((await get(endpoint,{method:"POST"})).status,401);
  const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
  const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
  const post=payload=>get(endpoint,{method:"POST",headers,body:JSON.stringify(payload)});
  const data=await (await get(endpoint,{headers})).json();
  assert.equal(data.config.enabled,true);
  assert.equal(data.config.hour,"04:00");
  assert.equal(data.config.timezone,"Europe/Warsaw");
  assert.equal(data.config.dailyLimit,1);
  assert.equal(data.config.mode,"draft");
  assert.equal(data.config.modules.length,8);
  assert.equal(data.ready,false);
  assert.equal(data.drafts.length,0);
  assert.equal((await (await post({action:"run"})).json()).result.state,"disabled");
  assert.equal((await post({action:"topic",title:"Test prywatnej kolejki",keywords:["test"]})).status,200);
  assert.equal((await post({action:"enabled",enabled:false})).status,200);
  assert.equal((await (await get(endpoint,{headers})).json()).config.enabled,false);
  assert.ok(!(await (await get("/llms.txt")).text()).includes("Test prywatnej kolejki"));
  assert.equal((await get("/")).status,200);
});
test("AI scheduler observes Warsaw time, persists daily reservation and validates private drafts offline", async t=>{
  const dir=await mkdtemp(join(tmpdir(),"seo-ai-"));t.after(()=>rm(dir,{recursive:true,force:true}));
  let time=Date.parse("2026-07-01T01:59:00Z"),calls=0;
  const env={AI_SEO_RUN:"1",AI_SEO_FREE_TIER_CONFIRMED:"1",AI_SEO_GEMINI_KEY:"fake-key"};
  const output={title:"Diagbox – zakres diagnostyki",metaTitle:"Diagbox w Ostrowie",description:"Praktyczny opis diagnostyki samochodu i przygotowania do wizyty w warsztacie.",body:"Przykładowa treść poradnika do weryfikacji. ".repeat(30),faq:[{question:"Co sprawdzić?",answer:"Umów diagnostykę."}],links:["/uslugi"],facebook:"Szkic wpisu",googlePost:"Szkic Google",verify:["Potwierdzić zakres diagnostyki"]};
  const options={dir,env,now:()=>time,context:async()=>({pages:9,flagged:2,sitemapCount:9,gscState:"ready",queries:[{key:"diagbox PRIVATE-QUERY",impressions:100,clicks:2,ctr:.02,position:5}]}),request:async(url,opts)=>{
    calls++;assert.ok(url.includes("gemini-3.1-flash-lite"));assert.equal(opts.headers["x-goog-api-key"],"fake-key");assert.ok(!opts.body.includes("PRIVATE-QUERY"));assert.ok(opts.body.includes("Diagbox"));return Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(output)}]}}]});
  }};
  const agent=createAiAutomation(options);
  assert.equal((await agent.run({scheduled:true})).state,"too-early");
  assert.equal((await createAiAutomation({...options,staging:true}).run()).state,"disabled");
  assert.equal((await createAiAutomation({...options,env:{...env,AI_SEO_FREE_TIER_CONFIRMED:"0"}}).run()).state,"disabled");
  time+=60000;
  const results=await Promise.all([agent.run({scheduled:true}),agent.run({scheduled:true})]);
  assert.deepEqual(results.map(r=>r.state).sort(),["daily-limit","success"]);
  assert.equal(calls,1);
  const restarted=createAiAutomation(options);
  assert.equal((await restarted.run()).state,"daily-limit");
  const state=restarted.status(),draft=state.drafts[0];
  assert.equal(draft.status,"draft");
  assert.equal(draft.topicId,"diagbox");
  assert.equal(draft.audit.topicImpressions,100);
  assert.ok(!JSON.stringify(state).includes("fake-key"));
  assert.equal(restarted.review(draft.id,"reviewed",draft).drafts[0].status,"reviewed");
  assert.throws(()=>restarted.review(draft.id,"published"),/decyzja/);
  time+=86400000;
  const quota=createAiAutomation({...options,request:async()=>{calls++;return new Response("",{status:429});}});
  assert.equal((await quota.run()).state,"quota");
  assert.equal((await quota.run()).state,"daily-limit");
  assert.equal(calls,2);
});

test("Knowledge center exposes only approved articles after their scheduled date", async t=>{
 const get=await fixture(t);
 const admin="/api/admin/seo/knowledge",pub="/api/seo/knowledge",route="/poradniki/test-poradnik";
 assert.equal((await get(admin)).status,401);
 assert.equal((await get(admin,{method:"POST"})).status,401);
 assert.deepEqual(await(await get(pub)).json(),[]);
 assert.equal((await get(route)).status,404);
 assert.match((await get("/poradniki")).headers.get("x-robots-tag"),/noindex/);
 const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
 const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
 const post=payload=>get(admin,{method:"POST",headers,body:JSON.stringify(payload)});
 const page={slug:"test-poradnik",sourceId:"",title:"Test poradnika",metaTitle:"Poradnik testowy",description:"Opis testowego poradnika dla kierowców, który można odczytać z HTML.",body:"## Nagłówek testowy\n"+"Treść poradnika testowego. ".repeat(30)+"<script>alert(1)</script>",category:"Diagnostyka",author:"Auto Serwis Gl@bcio",image:"",imageAlt:"",tags:["diagnostyka"],faq:[{question:"Pytanie testowe?",answer:"Odpowiedź."}],links:["/uslugi"],status:"draft",updatedAt:null};
 assert.equal((await post({...page,sourceId:"unreviewed"})).status,400);
 assert.equal((await post({...page,status:"published"})).status,400);
 assert.equal((await post({...page,links:["https://evil.invalid"]})).status,400);
 let saved=await post(page);assert.equal(saved.status,200);let article=(await saved.json()).articles[0];
 assert.equal((await get(route)).status,404);
 assert.ok(!(await(await get("/sitemap.xml")).text()).includes(route));
 saved=await post({...article,status:"published",confirmed:true,publishAt:"2099-01-01T04:00:00Z"});assert.equal(saved.status,200);article=(await saved.json()).articles[0];
 assert.equal((await get(route)).status,404);
 assert.deepEqual(await(await get(pub)).json(),[]);
 saved=await post({...article,status:"published",confirmed:true,publishAt:"2026-01-01T04:00:00Z"});assert.equal(saved.status,200);article=(await saved.json()).articles[0];
 const response=await get(route);assert.equal(response.status,200);
 const html=await response.text();assert.ok(html.includes("<h1>Test poradnika</h1>"));assert.ok(html.includes("<h2>Nagłówek testowy</h2>"));assert.ok(html.includes('"@type":"Article"'));assert.ok(html.includes("&lt;script&gt;"));assert.ok(!html.includes("<script>alert(1)</script>"));
 const detail=await(await get(pub+"?slug="+article.slug)).json();assert.ok(!("sourceId" in detail));assert.ok(!("status" in detail));assert.equal(detail.author,"Auto Serwis Gl@bcio");
 assert.ok((await(await get("/sitemap.xml")).text()).includes(route));
 assert.ok((await(await get("/poradniki")).text()).includes(route));
 assert.equal((await post({...article,status:"draft"})).status,200);
 assert.equal((await get(route)).status,404);
 assert.equal((await get("/")).status,200);
 assert.equal((await get("/uslugi")).status,200);
});
test("Knowledge storage imports a reviewed AI draft once and respects publication time",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"seo-knowledge-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const start=Date.parse("2026-12-01T03:00:00Z");
 const source={id:"reviewed-1",status:"reviewed"};
 const page={slug:"article",sourceId:source.id,title:"Przykład",metaTitle:"Przykład",description:"Długi opis przykładowego artykułu do testu publikacji.",body:"Treść do testu. ".repeat(40),category:"Mechanika",author:"Auto Serwis Gl@bcio",image:"",imageAlt:"",tags:[],faq:[],links:[],status:"published",confirmed:true,publishAt:"2026-12-02T03:00:00Z"};
 saveKnowledge(dir,page,{reviewed:[source],now:start});
 assert.equal(publicKnowledge(dir,start).length,0);
 assert.equal(publicKnowledge(dir,start+86400000).length,1);
 assert.throws(()=>saveKnowledge(dir,{...page,slug:"duplicate"},{reviewed:[source],now:start}),/wykorzystany/);
});

test("IndexNow establishes baseline, batches changes and backs off without external requests",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"seo-indexnow-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const env={INDEXNOW_ENABLED:"1",INDEXNOW_KEY:"test-key-12345678"};
 let current=[{path:"/",hash:fingerprint("home")}],time=Date.parse("2026-12-01T04:00:00Z"),calls=[],code=200;
 const opts={dir,env,now:()=>time,snapshot:()=>current,request:async(url,options)=>{assert.equal(url,"https://api.indexnow.org/indexnow");calls.push(JSON.parse(options.body));return new Response(null,{status:code});}};
 let agent=createIndexNow(opts);
 assert.equal(agent.keyForPath("/test-key-12345678.txt"),env.INDEXNOW_KEY);
 assert.equal((await createIndexNow({...opts,staging:true}).tick()).state,"disabled");
 assert.equal((await agent.tick()).state,"empty");
 assert.equal(calls.length,0);
 assert.equal((await agent.tick({initial:true})).state,"accepted");
 assert.deepEqual(calls[0].urlList,["https://autoserwisglabcio.pl/"]);
 assert.equal((await agent.tick({initial:true})).state,"empty");
 current.push({path:"/poradniki/test",hash:fingerprint("article")});
 assert.equal((await agent.tick()).state,"cooldown");
 time+=15*60000;agent=createIndexNow(opts);
 assert.equal((await agent.tick()).state,"accepted");
 assert.deepEqual(calls[1].urlList,["https://autoserwisglabcio.pl/poradniki/test"]);
 current=current.slice(0,1);code=429;time+=15*60000;
 assert.equal((await agent.tick()).state,"error");
 assert.equal(agent.status().queue[0].kind,"removed");
 assert.equal(agent.status().nextAttempt,time+24*3600000);
 assert.equal((await agent.tick()).state,"cooldown");
 assert.equal(calls.length,3);
 code=202;time+=24*3600000;
 assert.equal((await agent.tick()).state,"accepted");
 assert.equal(agent.status().queue.length,0);
 assert.ok(!JSON.stringify(agent.status()).includes(env.INDEXNOW_KEY));
});
test("SEO monitor records local HTTP, broken CMS links and opportunities",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"seo-health-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const origin="http://127.0.0.1:3000";let time=Date.parse("2026-12-01T04:00:00Z"),calls=0;
 const agent=createSeoMonitor({dir,origin,now:()=>time,enabled:true,request:async url=>{calls++;assert.equal(new URL(url).origin,origin);return new Response(null,{status:url.endsWith("/uslugi")?404:200});},context:async()=>({audit:{pages:[{path:"/",issues:[]},{path:"/uslugi",issues:["Opis"]}],sitemapCount:2},articles:[{slug:"poradnik",title:"Diagnostyka samochodowa",tags:["diagnostyka"],links:["/uslugi/usunieta"]}],allowedLinks:["/uslugi","/uslugi/diagnostyka"],services:[{path:"/uslugi/diagnostyka",title:"Diagnostyka samochodowa"}],gsc:{state:"ready",queries:[{key:"diagnostyka",impressions:200,ctr:0.01,clicks:2,position:9},{key:"mało",impressions:2,ctr:0,position:1}]}})});
 assert.equal((await agent.run()).state,"success");
 assert.equal(calls,4);
 const report=agent.status().reports[0];
 assert.equal(report.http.find(x=>x.path==="/uslugi").status,404);
 assert.equal(report.broken.length,1);assert.equal(report.suggestions.length,1);assert.equal(report.opportunities.length,1);
 assert.equal((await agent.run()).state,"cooldown");
 assert.equal((await agent.run({scheduled:true})).state,"not-due");
 time+=7*86400000;
 assert.equal((await agent.run({scheduled:true})).state,"success");
 assert.equal(agent.status().reports.length,2);
});
test("SEO health endpoints are private, IndexNow is off and local scan works without API",async t=>{
 const get=await fixture(t);
 const index="/api/admin/seo/indexnow",health="/api/admin/seo/health";
 for(const route of [index,health]){assert.equal((await get(route)).status,401);assert.equal((await get(route,{method:"POST"})).status,401);}
 const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
 const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
 const post=route=>get(route,{method:"POST",headers,body:JSON.stringify({action:"run"})});
 assert.equal((await(await get(index,{headers})).json()).ready,false);
 assert.equal((await(await post(index)).json()).result.state,"disabled");
 const response=await post(health);assert.equal(response.status,200);
 const report=(await response.json()).reports[0];
 assert.equal(report.http.find(x=>x.path==="/").status,200);
 assert.equal(report.gscState,"not-configured");
 const knowledge=await(await get("/llms.txt")).text();
 assert.ok(knowledge.includes("## Opublikowane poradniki"));
 assert.ok(!knowledge.includes("/uslugi/serwis-peugeot"));
});

test("Content optimizer reports similar CMS content and real query-page overlap without modifying pages",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"seo-optimizer-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const origin="https://autoserwisglabcio.pl";
 const body=Array.from({length:40},(_,i)=>"Diagnostyka czujnika numer "+(i+100)+" kontrola napięcia").join(" ");
 let pages=[{path:"/uslugi/diagnostyka",title:"Diagnostyka silnika Peugeot",description:"Opis diagnostyki",body},{path:"/poradniki/diagnostyka",title:"Diagnostyka silnika Peugeot",description:"Opis poradnika",body}];
 let time=Date.parse("2026-10-01T04:00:00Z");
 let gsc={state:"ready",startDate:"2026-09-01",endDate:"2026-09-28",queries:[{key:"wymiana rozrządu",impressions:100,position:9}],pages:[{key:origin+pages[0].path,clicks:2,impressions:100,ctr:.02,position:10}]};
 const paired={state:"ready",rows:[{key:"diagnostyka peugeot",page:origin+pages[0].path,impressions:30,clicks:1,position:10},{key:"diagnostyka peugeot",page:origin+pages[1].path,impressions:20,clicks:1,position:8},{key:"diagnostyka peugeot",page:"https://other.invalid/",impressions:100,clicks:1,position:1}]};
 const agent=createContentOptimizer({dir,now:()=>time,context:async()=>({pages,paired,gsc,origin})});
 assert.equal((await agent.run()).state,"success");
 let r=agent.status().reports[0];
 assert.equal(r.duplicates.length,1);assert.equal(r.duplicates[0].bodySimilarity,100);assert.equal(r.cannibalization.length,1);assert.equal(r.cannibalization[0].pages.length,2);assert.equal(r.gaps[0].query,"wymiana rozrządu");assert.ok(r.recommendations.length);
 assert.equal((await agent.run()).state,"cooldown");
 time=Date.parse("2026-10-02T04:00:00Z");pages=[{...pages[0],title:"Diagnostyka silnika Peugeot – weryfikacja"},pages[1]];
 assert.equal((await agent.run()).state,"success");assert.equal(agent.status().changes.length,1);assert.equal(agent.status().reports[0].comparisons.length,0);
 time=Date.parse("2026-11-05T04:00:00Z");gsc={...gsc,startDate:"2026-10-05",endDate:"2026-11-01",pages:[{...gsc.pages[0],clicks:5}]};
 await agent.run();r=agent.status().reports[0];assert.equal(r.comparisons.length,1);assert.equal(r.comparisons[0].before.clicks,2);assert.equal(r.comparisons[0].after.clicks,5);
 assert.equal(pages[0].title,"Diagnostyka silnika Peugeot – weryfikacja");
});
test("Optimizer and overview endpoints are private and work without external APIs",async t=>{
 const get=await fixture(t),optimizer="/api/admin/seo/optimizer",overview="/api/admin/seo/overview";
 assert.equal((await get(optimizer)).status,401);assert.equal((await get(overview)).status,401);
 const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
 const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
 const r=await get(optimizer,{method:"POST",headers,body:JSON.stringify({action:"run"})});assert.equal(r.status,200);
 const data=await r.json();assert.equal(data.result.state,"success");assert.equal(data.reports[0].gscState,"not-configured");assert.equal(data.reports[0].cannibalization.length,0);
 const o=await(await get(overview,{headers})).json();assert.equal(o.gsc.configured,false);assert.equal(o.ai.ready,false);assert.equal(o.indexnow.ready,false);assert.ok(o.optimizer.last);assert.ok(!JSON.stringify(o).includes("fixture-password"));
});

test("Public core pages expose escaped CMS text and structured data without executing JavaScript",async t=>{
 const get=await fixture(t,{publicContent:true});
 const home=await get("/");assert.equal(home.status,200);const html=await home.text();
 assert.ok(html.includes("<h1>Twój samochód. Nasza specjalizacja.</h1>"));
 assert.ok(html.includes("Treść CMS &amp; &lt;script&gt;alert(1)&lt;/script&gt;"));
 assert.ok(!html.includes("<script>alert(1)</script>"));
 assert.ok(html.includes("Opis usługi z CMS"));
 assert.ok(html.includes("/realizacje/naprawa-test"));
 const schema=JSON.parse(html.match(/<script id="seo-server-schema"[^>]*>(.*?)<\/script>/s)[1]);
 const workshop=schema["@graph"].find(x=>x["@type"]==="AutoRepair");
 assert.equal(workshop.address.addressLocality,"Ostrów Wielkopolski");assert.equal(workshop.openingHoursSpecification.length,2);
 assert.equal(workshop.hasOfferCatalog.itemListElement[0].itemOffered.name,"Diagnostyka testowa");
 const services=await(await get("/uslugi")).text();assert.ok(services.includes("<h1>Kompleksowy zakres usług</h1>"));assert.ok(services.includes("Diagnostyka testowa"));assert.ok(services.includes('"@type":"BreadcrumbList"'));
 const ecu=await(await get("/ecu-tcu")).text();assert.ok(ecu.includes("<title>ECU test z CMS</title>"));assert.ok(ecu.includes("Co to ECU?"));assert.ok(ecu.includes('"@type":"Service"'));
 const list=await(await get("/realizacje")).text();assert.ok(list.includes("Naprawa testowa"));
 const detail=await(await get("/realizacje/naprawa-test")).text();assert.ok(detail.includes("<h1>Naprawa testowa</h1>"));assert.ok(detail.includes("Treść realizacji"));assert.ok(detail.includes('property="og:image" content="https://autoserwisglabcio.pl/uploads/test.jpg"'));assert.ok(!detail.includes('property="og:image:width"'));
 assert.equal((await get("/realizacje/brak")).status,404);
 assert.ok(!(await(await get("/admin/seo-center")).text()).includes('id="seo-server-schema"'));
 assert.match((await get("/assets/sample-12345678.js")).headers.get("cache-control"),/immutable/);
 assert.equal((await get("/sample.css")).headers.get("cache-control"),null);
 assert.equal((await get("/")).headers.get("cache-control"),"no-cache");
});
test("Server-rendered staging keeps noindex marker for React",async t=>{
 const get=await fixture(t,{publicContent:true,noindex:true});
 for(const route of ["/","/ecu-tcu"]){
  const res=await get(route);assert.match(res.headers.get("x-robots-tag"),/noindex/);
  const html=await res.text();assert.ok(html.includes('data-seo-noindex="1"'));assert.ok(html.includes('name="robots" content="noindex, nofollow"'));
 }
});

test("Release backup verifies all data and refuses overwriting or corrupted copies",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"seo-backup-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const data=join(dir,"data"),dest=join(dir,"backup"),restored=join(dir,"restored");
 await mkdir(join(data,"uploads"),{recursive:true});await writeFile(join(data,"site-content.json"),'{"seo":{"robots":"index, follow"}}');await writeFile(join(data,"uploads","sample.png"),Buffer.from([1,2,3]));
 const manifest=backup(data,dest);assert.equal(manifest.files.length,2);
 assert.deepEqual(verifyBackup(dest),manifest);assert.throws(()=>restore(dest,data),/new directory/);
 restore(dest,restored);assert.deepEqual(await readFile(join(restored,"uploads","sample.png")),Buffer.from([1,2,3]));
 assert.throws(()=>backup(data,join(data,"nested")),/new directory/);
 await writeFile(join(dest,"data","site-content.json"),"corrupt");
 assert.throws(()=>verifyBackup(dest),/checksum/);assert.throws(()=>restore(dest,join(dir,"bad")),/checksum/);
 await symlink(join(data,"site-content.json"),join(data,"link"));assert.throws(()=>backup(data,join(dir,"symlink-copy")),/Unsupported/);
});
test("Preflight flags unsafe staging configuration without exposing credentials",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"seo-preflight-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const env={DATA_DIR:dir,SEO_NOINDEX:"1",ADMIN_LOGIN:"test",ADMIN_PASSWORD:"fixture-password",SESSION_SECRET:"x".repeat(32)};
 assert.ok(checkConfig(env,"staging").every(r=>r.ok));
 const bad=checkConfig({...env,AI_SEO_RUN:"1",AI_SEO_GEMINI_KEY:"secret-fixture",INDEXNOW_ENABLED:"1",GSC_SERVICE_ACCOUNT_JSON_B64:"bad"},"staging");
 assert.ok(bad.some(r=>!r.ok&&r.name==="AI_SEO_RUN"));assert.ok(bad.some(r=>!r.ok&&r.name==="INDEXNOW_ENABLED"));assert.ok(!JSON.stringify(bad).includes("secret-fixture"));
});
test("SEO API matrix rejects anonymous access, malformed cookies and cross-origin writes",async t=>{
 const get=await fixture(t);
 const routes=["audit","marketing","search-console","landing-pages","ai-automation","knowledge","indexnow","health","optimizer","overview","google/status","local-business","page-metadata","performance"];
 for(const route of routes){
  const endpoint="/api/admin/seo/"+route;
  assert.equal((await get(endpoint)).status,401);
  assert.equal((await get(endpoint,{headers:{cookie:"admin_session=9999999999999."+"a".repeat(42)+"é"}})).status,401);
  assert.equal((await get(endpoint,{method:"POST"})).status,401);
 }
 const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
 const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json",origin:"https://other.invalid"};
 for(const route of ["marketing","landing-pages","ai-automation","knowledge","indexnow","health","optimizer","local-business","page-metadata","performance"]){
  const r=await get("/api/admin/seo/"+route,{method:"POST",headers,body:"{}"});assert.equal(r.status,403,route);
 }
 assert.equal((await get("/")).status,200);
});

test("Google OAuth uses PKCE, readonly offline consent, encrypted storage and refresh after restart",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"gsc-oauth-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const env={GSC_OAUTH_CLIENT_ID:"fixture.apps.googleusercontent.com",GSC_OAUTH_CLIENT_SECRET:"fake-client-secret",GSC_OAUTH_ENCRYPTION_KEY:"ab".repeat(32)};
 let time=Date.parse("2026-12-01T04:00:00Z"),refreshes=0,revocations=0,exchanges=0,grantExpired=false,challenge;
 const request=async(url,options)=>{
  if(url==="https://oauth2.googleapis.com/token"){
   assert.equal(options.body.get("client_secret"),"fake-client-secret");
   if(options.body.get("grant_type")==="authorization_code"){
    exchanges++;const {createHash}=await import("node:crypto");assert.equal(createHash("sha256").update(options.body.get("code_verifier")).digest("base64url"),challenge);
    assert.equal(options.body.get("redirect_uri"),GSC_CALLBACK);
    return Response.json({access_token:"initial-access",refresh_token:"fixture-refresh-secret",expires_in:3600,scope:GSC_SCOPE,token_type:"Bearer"});
   }
   refreshes++;assert.equal(options.body.get("refresh_token"),"fixture-refresh-secret");
   if(grantExpired)return Response.json({error:"invalid_grant"},{status:400});
   return Response.json({access_token:"refreshed-access",expires_in:3600,token_type:"Bearer"});
  }
  if(url==="https://oauth2.googleapis.com/revoke"){revocations++;assert.equal(options.body.get("token"),"fixture-refresh-secret");return new Response(null,{status:200});}
  assert.equal(url,"https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aautoserwisglabcio.pl");assert.equal(options.headers.authorization,"Bearer initial-access");return Response.json({siteUrl:"sc-domain:autoserwisglabcio.pl",permissionLevel:"siteOwner"});
 };
 const opts={dir,env,request,now:()=>time};
 let oauth=createGoogleOAuth(opts);
 const session=String(time+3600000)+".fixture";
 assert.throws(()=>createGoogleOAuth({...opts,staging:true}).begin(session),/zablokowany/);
 const flow=oauth.begin(session),url=new URL(flow.url);challenge=url.searchParams.get("code_challenge");
 assert.equal(url.searchParams.get("scope"),GSC_SCOPE);assert.equal(url.searchParams.get("access_type"),"offline");assert.equal(url.searchParams.get("code_challenge_method"),"S256");assert.ok(!flow.url.includes("fake-client-secret"));
 const state=url.searchParams.get("state");
 await assert.rejects(oauth.complete({state:"wrong",proof:flow.proof,code:"fixture"}),{oauthReason:"state-mismatch"});
 await assert.rejects(oauth.complete({state,proof:"wrong",code:"fixture"}),{oauthReason:"proof-missing"});
 assert.equal(exchanges,0);
 await oauth.complete({state,proof:flow.proof,code:"fixture"});
 await assert.rejects(oauth.complete({state,proof:flow.proof,code:"fixture"}));
 assert.equal(await oauth.getToken(),"initial-access");
 const disk=await readFile(join(dir,"seo-google-oauth.enc.json"),"utf8");assert.ok(!disk.includes("fixture-refresh-secret"));assert.ok(!disk.includes("initial-access"));assert.ok(!JSON.stringify(oauth.status()).includes("fixture-refresh-secret"));
 assert.equal(createGoogleOAuth({...opts,env:{...env,GSC_OAUTH_ENCRYPTION_KEY:"cd".repeat(32)}}).status().storageError,true);
 oauth=createGoogleOAuth(opts);assert.equal(oauth.status().connected,true);
 assert.deepEqual(await Promise.all([oauth.getToken(),oauth.getToken()]),["refreshed-access","refreshed-access"]);assert.equal(refreshes,1);
 time+=3600000;grantExpired=true;
 await assert.rejects(oauth.getToken());assert.equal(oauth.status().reauthorize,true);
 const result=await oauth.disconnect();assert.equal(result.revoked,true);assert.equal(revocations,1);assert.equal(oauth.status().stored,false);
 const expired=oauth.begin(String(time+60000)+".fixture");time+=61000;
 await assert.rejects(oauth.complete({state:new URL(expired.url).searchParams.get("state"),proof:expired.proof,code:"fixture"}),{oauthReason:"flow-expired"});
 assert.equal(exchanges,1);
});
test("OAuth GSC reports do not retain cached data after disconnect",async()=>{
 let connected=true,revision=1,calls=0;
 const oauth={status:()=>({ready:true,stored:connected,connected,revision}),getToken:async()=>"oauth-fixture",invalidate:()=>{}};
 const api=createSearchConsole({env:{},oauth,request:async(url,opts)=>{calls++;assert.equal(opts.headers.authorization,"Bearer oauth-fixture");return Response.json({rows:[]});}});
 assert.equal((await api.report(28)).state,"ready");assert.equal(calls,4);
 connected=false;revision++;
 assert.equal((await api.report(28)).state,"not-configured");assert.equal(calls,4);
});
test("OAuth endpoints require administrator and remain disabled on staging",async t=>{
 const get=await fixture(t,{noindex:true});
 const prefix="/api/admin/seo/google/";
 assert.equal((await get(prefix+"status")).status,401);
 assert.equal((await get(prefix+"connect",{method:"POST"})).status,401);
 assert.equal((await get(prefix+"callback?state=bad&code=bad")).status,403);
 const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
 const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
 const status=await(await get(prefix+"status",{headers})).json();assert.equal(status.oauth.staging,true);assert.equal(status.oauth.ready,false);
 for(const action of ["connect","disconnect"])assert.equal((await get(prefix+action,{method:"POST",headers,body:"{}"})).status,403);
});

test("Explicit staging OAuth opt-in is limited to exact staging callback and separate configuration",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"gsc-stage-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const env={DATA_DIR:dir,SEO_NOINDEX:"1",ADMIN_LOGIN:"test",ADMIN_PASSWORD:"fixture-password",SESSION_SECRET:"x".repeat(32),GSC_OAUTH_STAGING_TEST:"1",GSC_OAUTH_CLIENT_ID:"test.apps.googleusercontent.com",GSC_OAUTH_CLIENT_SECRET:"fixture",GSC_OAUTH_ENCRYPTION_KEY:"ab".repeat(32),GSC_OAUTH_REDIRECT_URI:GSC_STAGING_CALLBACK};
 const time=Date.parse("2026-12-01T04:00:00Z");
 const opts={dir,env,staging:true,now:()=>time,request:async()=>{throw Error("No outbound requests");}};
 const oauth=createGoogleOAuth(opts);
 assert.equal(oauth.status().ready,true);
 assert.equal(oauth.status().stagingTest,true);
 const flow=oauth.begin(String(time+600000)+".fixture");
 assert.equal(new URL(flow.url).searchParams.get("redirect_uri"),GSC_STAGING_CALLBACK);
 for(const overrides of [{GSC_OAUTH_STAGING_TEST:"0"},{GSC_OAUTH_REDIRECT_URI:GSC_CALLBACK},{GSC_OAUTH_REDIRECT_URI:"https://other.invalid/api/admin/seo/google/callback"},{GSC_SERVICE_ACCOUNT_JSON_B64:"fixture"}]){
  assert.equal(createGoogleOAuth({...opts,env:{...env,...overrides}}).status().ready,false);
 }
 assert.equal(createGoogleOAuth({...opts,staging:false}).status().ready,false);
 assert.equal(checkConfig(env,"staging").find(x=>x.name==="GSC_OAUTH").ok,true);
 assert.equal(checkConfig({...env,GSC_OAUTH_REDIRECT_URI:GSC_CALLBACK},"staging").find(x=>x.name==="GSC_OAUTH").ok,false);
 assert.equal(checkConfig(env,"production").find(x=>x.name==="GSC_OAUTH_STAGING_TEST").ok,false);
});

test("OAuth distinguishes Google property access errors from browser flow failures",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"gsc-property-errors-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const env={GSC_OAUTH_CLIENT_ID:"fixture.apps.googleusercontent.com",GSC_OAUTH_CLIENT_SECRET:"fixture",GSC_OAUTH_ENCRYPTION_KEY:"ab".repeat(32)};
 const time=Date.parse("2026-12-01T04:00:00Z");
 let status=403;
 const oauth=createGoogleOAuth({dir,env,now:()=>time,request:async url=>url==="https://oauth2.googleapis.com/token"?Response.json({access_token:"fixture",refresh_token:"fixture",expires_in:3600,scope:GSC_SCOPE,token_type:"Bearer"}):new Response(null,{status})});
 for(const [code,reason] of [[403,"property-forbidden"],[404,"property-not-found"]]){
  status=code;const flow=oauth.begin(String(time+600000)+".fixture");
  await assert.rejects(oauth.complete({state:new URL(flow.url).searchParams.get("state"),proof:flow.proof,code:"fixture"}),{oauthReason:reason});
  assert.equal(oauth.status().stored,false);
 }
});

test("Manual staging Gemini requires explicit Free Tier opt-in and GSC match, never schedules",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"ai-staging-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const env={AI_SEO_STAGING_TEST:"1",AI_SEO_RUN:"0",AI_SEO_FREE_TIER_CONFIRMED:"1",AI_SEO_GEMINI_KEY:"fake-key",GSC_OAUTH_STAGING_TEST:"1",INDEXNOW_ENABLED:"0",SEO_MONITOR_ENABLED:"0"};
 let time=Date.parse("2026-12-01T04:00:00Z"),calls=0,contextCalls=0,available=false;
 const output={title:"Diagbox – zakres diagnostyki",metaTitle:"Diagbox w Ostrowie",description:"Praktyczny opis diagnostyki samochodu i przygotowania do wizyty w warsztacie.",body:"Przykładowa treść poradnika do weryfikacji. ".repeat(30),faq:[{question:"Co sprawdzić?",answer:"Umów diagnostykę."}],links:["/uslugi"],facebook:"Szkic wpisu",googlePost:"Szkic Google",verify:["Potwierdzić zakres diagnostyki"]};
 const opts={dir,env,staging:true,now:()=>time,context:async()=>{contextCalls++;return {gscState:available?"ready":"unavailable",queries:available?[{key:"diagbox PRIVATE-QUERY",impressions:100}]:[]};},request:async(url,options)=>{calls++;assert.ok(!options.body.includes("PRIVATE-QUERY"));assert.ok(options.body.includes("Diagbox"));return Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(output)}]}}]});}};
 const agent=createAiAutomation(opts);
 assert.equal(agent.status().ready,true);
 assert.equal(agent.status().schedulerActive,false);
 assert.equal(agent.start(),null);
 assert.equal((await agent.run({scheduled:true})).state,"disabled");
 assert.equal(contextCalls,0);
 for(const overrides of [{AI_SEO_STAGING_TEST:"0"},{AI_SEO_RUN:"1"},{AI_SEO_FREE_TIER_CONFIRMED:"0"},{GSC_OAUTH_STAGING_TEST:"0"},{INDEXNOW_ENABLED:"1"},{SEO_MONITOR_ENABLED:"1"},{GSC_SERVICE_ACCOUNT_JSON_B64:"fixture"}]){
  assert.equal((await createAiAutomation({...opts,env:{...env,...overrides}}).run()).state,"disabled");
 }
 assert.equal((await agent.run()).state,"gsc-required");
 assert.equal(calls,0);
 assert.equal((await agent.run()).state,"daily-limit");
 time+=86400000;available=true;
 assert.equal((await agent.run()).state,"success");
 assert.equal(calls,1);
 assert.equal(agent.status().drafts[0].status,"draft");
 assert.equal(agent.status().drafts[0].topicId,"diagbox");
 assert.equal(agent.status().drafts[0].audit.topicImpressions,100);
 assert.equal((await createAiAutomation(opts).run()).state,"daily-limit");
 assert.equal(createAiAutomation({...opts,staging:false,env:{...env,AI_SEO_RUN:"1"}}).status().ready,false);
 assert.equal(checkConfig({...env,DATA_DIR:dir},"staging").find(x=>x.name==="AI_SEO_RUN").ok,true);
 assert.equal(checkConfig({...env,DATA_DIR:dir},"production").find(x=>x.name==="AI_SEO_STAGING_TEST").ok,false);
});

test("Editorial ranking prioritizes local low-CTR relevant queries over generic and branded terms",()=>{
 const topics=[["generic","Ogólny poradnik",["serwis"]],["oil","Wymiana oleju",["wymiana oleju"]],["other","Rozrząd",["rozrząd"]],["akumulator","Akumulator",["akumulator"]]];
 const rows=[{key:"auto serwis gl@bcio",impressions:9000,position:1,ctr:.2},{key:"mechanik ostrów wielkopolski",impressions:1000,position:4,ctr:.01},{key:"wymiana oleju ostrów wielkopolski",impressions:40,position:4,ctr:.01},{key:"rozrząd",impressions:55,position:25,ctr:0},{key:"akumulator",impressions:10,position:20,ctr:.05}];
 const ranked=rankTopics(topics,rows,"2026-12-13");
 assert.equal(ranked[0].id,"oil");assert.equal(ranked[0].impressions,40);assert.equal(ranked[0].localImpressions,40);assert.equal(ranked[0].nearTop,40);assert.equal(ranked[0].ctrOpportunity,40);
 assert.equal(ranked.find(r=>r.id==="generic").impressions,0);
 assert.equal(ranked.find(r=>r.id==="akumulator").seasonal,true);
 assert.equal(rankTopics(topics,rows,"2026-07-01").find(r=>r.id==="akumulator").seasonal,false);
 assert.equal(contentCalendar(ranked,"2026-12-31",true)[0].date,"2027-01-01");
 assert.equal(contentCalendar(Array.from({length:35},()=>ranked[0]),"2026-12-13").length,30);
});
test("Editorial quality is a bounded structural score, not a publication gate",()=>{
 const q=qualityChecks({title:"Jak przygotować samochód do podróży?",metaTitle:"Przygotowanie samochodu do podróży",description:"Praktyczny poradnik dla kierowców dotyczący przygotowania samochodu do podróży.",body:"## Pierwszy nagłówek\n"+"słowo ".repeat(220)+"\n## Drugi nagłówek\n"+"słowo ".repeat(220),faq:[{},{}],links:["/uslugi"],verify:["Sprawdź dane"]});
 assert.equal(q.score,100);
 assert.equal(q.headings,2);
 assert.ok(qualityChecks({body:"Krótka treść"}).score<100);
});
test("Editorial plan is private, requires no Gemini and does not consume daily generation",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"editorial-plan-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const now=()=>Date.parse("2026-12-13T04:00:00Z");
 let calls=0;
 const agent=createAiAutomation({dir,now,staging:true,context:async()=>({gscState:"ready",queries:[{key:"wymiana oleju ostrów wielkopolski",impressions:40,ctr:.01,position:4},{key:"mechanik ostrów wielkopolski",impressions:110,ctr:.009,position:4}]}),request:async()=>{calls++;throw Error("No Gemini");}});
 const plan=await agent.plan();assert.equal(plan.calendar[0].id,"olej-kontrola");assert.equal(plan.serviceOpportunities[0].impressions,110);assert.equal(plan.calendar.length,1);assert.equal(calls,0);assert.equal(agent.status().attempts.length,0);
 const get=await fixture(t);const endpoint="/api/admin/seo/ai-automation";
 assert.equal((await get(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:'{"action":"plan"}'})).status,401);
 const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
 const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
 const r=await get(endpoint,{method:"POST",headers,body:'{"action":"plan"}'});assert.equal(r.status,200);const result=await r.json();assert.equal(result.plan.gscState,"not-configured");assert.equal(result.attempts.length,0);
});

test("Page opportunities use observed query-page pairs and ignore unknown or draft URLs",()=>{
 const origin="https://autoserwisglabcio.pl",pages=[{path:"/",title:"Warsztat",description:"Opis"},{path:"/uslugi",title:"Usługi",description:"Opis"},{path:"/regulamin",title:"Regulamin",description:"Opis"}];
 const row=(key,page,impressions,position=4,ctr=.01)=>({key,page,impressions,position,ctr,clicks:1});
 const paired={state:"ready",rows:[row("mechanik ostrów wielkopolski",origin+"/",110),row("wymiana oleju",origin+"/uslugi",24),row("auto serwis gl@bcio",origin+"/",500),row("test",origin+"/uslugi/szkic",200),row("test","https://other.invalid/",200)]};
 const result=pageOpportunities({pages,paired,gsc:{state:"ready",pages:[{key:origin+"/",impressions:300,clicks:6,ctr:.02,position:4}]},origin});
 assert.equal(result.length,2);assert.equal(result[0].path,"/");assert.equal(result[0].queries.length,1);assert.equal(result[0].queries[0].impressions,110);assert.equal(result[0].metrics.impressions,300);
 assert.equal(result[1].queries[0].query,"wymiana oleju");assert.equal(pageOpportunities({pages,paired:{state:"unavailable",rows:paired.rows}})[0].queries.length,0);
});
test("Metadata saves preserve other CMS fields and reject stale edits",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"page-meta-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,"site-content.json"),old={title:"Stary tytuł strony",description:"Stary opis strony przeznaczony wyłącznie do testów zapisu."},value={title:"Nowy tytuł strony",description:"Nowy opis strony przeznaczony wyłącznie do testów zapisu."};
 await writeFile(file,JSON.stringify({seo:{...old,robots:"noindex, follow"},hero:{title:"Bez zmian"}}));
 let readCms=JSON.stringify({seo:old});
 const args={route:"/",expected:old,value,confirmed:true,current:()=>JSON.parse(readCms).seo,save:(route,next)=>{patchCmsMeta(file,next);readCms=JSON.stringify({seo:next});}};
 assert.throws(()=>applyPageMetadata({...args,confirmed:false}),{status:400});assert.equal(applyPageMetadata(args).state,"saved");assert.throws(()=>applyPageMetadata(args),{status:409});
 const data=JSON.parse(await readFile(file,"utf8"));assert.equal(data.seo.robots,"noindex, follow");assert.equal(data.hero.title,"Bez zmian");assert.equal(data.seo.title,value.title);
 saveServiceMeta(dir,value);assert.deepEqual(readServiceMeta(dir),value);
 await writeFile(join(dir,"seo-services-meta.json"),"invalid");assert.throws(()=>saveServiceMeta(dir,value));
});
test("Page metadata API requires admin, confirms writes and preserves staging robots",async t=>{
 const get=await fixture(t,{noindex:true,publicContent:true});const route="/api/admin/seo/page-metadata";
 assert.equal((await get(route,{method:"POST"})).status,401);
 const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
 const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
 const post=input=>get(route,{method:"POST",headers,body:JSON.stringify(input)});
 const report=await(await post({action:"list"})).json();assert.equal(report.gscState,"staging-disabled");
 assert.deepEqual(report.pages.map(x=>x.path).sort(),["/","/ecu-tcu","/uslugi"].sort());
 const home=report.pages.find(x=>x.path==="/"),service=report.pages.find(x=>x.path==="/uslugi"),value={title:"Mechanik – test zapisu metadanych",description:"Przykładowy opis testowy metadanych strony warsztatu samochodowego."};
 const input={action:"apply",path:"/",expected:home.current,value,confirmed:true};
 assert.equal((await post({...input,confirmed:false})).status,400);
 assert.equal((await get(route,{method:"POST",headers:{...headers,origin:"https://other.invalid"},body:JSON.stringify(input)})).status,403);
 assert.equal((await post(input)).status,200);assert.equal((await post(input)).status,409);
 const res=await get("/");assert.match(res.headers.get("x-robots-tag"),/noindex/);assert.ok((await res.text()).includes("<title>"+value.title+"</title>"));
 const content=await(await get("/api/site-content")).json();assert.equal(content.hero.titleLine1,"Twój samochód.");assert.equal(content.seo.robots,"index, follow");
 assert.equal((await post({...input,path:"/uslugi",expected:service.current})).status,200);
 const serviceMeta=await(await get("/api/seo/services-meta")).json();assert.equal(serviceMeta.title,value.title);assert.equal(serviceMeta.robots,"noindex, nofollow");
 assert.ok((await(await get("/uslugi")).text()).includes("<title>"+value.title+"</title>"));
 assert.equal((await post({...input,path:"/uslugi/serwis-peugeot"})).status,404);
});

test("Local Business Center stores only manual observations and posts behind admin authorization",async t=>{
 const get=await fixture(t,{noindex:true});
 const endpoint="/api/admin/seo/local-business";
 assert.equal((await get(endpoint)).status,401);
 const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
 const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
 const post=input=>get(endpoint,{method:"POST",headers,body:JSON.stringify(input)});
 const initial=await(await get(endpoint,{headers})).json();assert.equal(initial.snapshots.length,0);assert.equal(initial.posts.length,0);assert.equal(initial.reviewUrl,"");
 assert.equal((await post({action:"review-link",url:"https://g.page.evil.invalid/test/review"})).status,400);
 assert.equal((await post({action:"review-link",url:"https://g.page/fixture/review"})).status,200);
 assert.equal((await post({action:"check",id:initial.checks[0].id,done:true})).status,200);
 const snapshot={action:"snapshot",kind:"own",source:"Google Maps",phrase:"mechanik testowy",location:"centrum",date:"2026-12-13",rank:3,rating:4.8,reviews:100,note:"Fixture only"};
 assert.equal((await post({...snapshot,rank:0})).status,400);
 assert.equal((await post({...snapshot,date:"2026-02-31"})).status,400);
 assert.equal((await post({...snapshot,rating:5.5})).status,400);
 assert.equal((await post(snapshot)).status,200);
 assert.equal((await post({...snapshot,kind:"competitor",name:"Testowy konkurent",rank:"not-found",rating:null,reviews:null})).status,200);
 assert.equal((await post({action:"post",channel:"Facebook",title:"Test",body:"Prywatny szkic lokalny",date:"2026-12-14"})).status,200);
 const state=await(await get(endpoint,{headers})).json();assert.equal(state.snapshots.length,2);assert.equal(state.snapshots[0].name,"Auto Serwis Gl@bcio");assert.equal(state.posts[0].status,"draft");assert.equal(state.checks[0].done,true);
 assert.equal((await post({action:"post-status",id:state.posts[0].id,status:"published"})).status,200);
 assert.equal((await get(endpoint,{method:"POST",headers:{...headers,origin:"https://other.invalid"},body:JSON.stringify({action:"check",id:initial.checks[0].id,done:false})})).status,403);
 assert.ok(!(await(await get("/llms.txt")).text()).includes("Prywatny szkic lokalny"));
 assert.equal((await post({action:"remove",collection:"snapshots",id:state.snapshots[1].id})).status,200);
 assert.equal((await(await get(endpoint,{headers})).json()).snapshots.length,1);
});

test("Performance reports compare equal non-overlapping windows and preserve missing metrics",async()=>{
 const {periodsFor,buildPerformance}=await import("../server/seo-performance.mjs");
 const time=Date.parse("2026-12-13T12:00:00Z"),w=periodsFor(time,7);
 assert.deepEqual(w,{current:{startDate:"2026-12-04",endDate:"2026-12-10"},previous:{startDate:"2026-11-27",endDate:"2026-12-03"}});
 const totals={clicks:20,impressions:200,ctr:.1,position:4};
 const base={state:"ready",totals,queries:[{key:"mechanik",...totals}],pages:[{key:"https://autoserwisglabcio.pl/poradniki/test",...totals}]};
 const r=buildPerformance({days:7,time,origin:"https://autoserwisglabcio.pl",current:{...base,...w.current},previous:{...base,...w.previous,totals:{clicks:10,impressions:100,ctr:.1,position:7},pages:[],queries:[]},articles:[{slug:"test",title:"Test"},{slug:"missing",title:"Brak danych"}],local:{checks:[],posts:[],snapshots:[{kind:"own",source:"Google Maps",phrase:"Mechanik",location:"Centrum",date:"2026-12-02",rank:5,rating:null,reviews:null},{kind:"own",source:"Google Maps",phrase:"mechanik",location:"centrum",date:"2026-12-10",rank:2,rating:null,reviews:null},{kind:"own",source:"Google Maps",phrase:"mechanik",location:"Południe",date:"2026-12-10",rank:1,rating:null,reviews:null}]},staging:true});
 assert.equal(r.delta.clicks,10);assert.equal(r.delta.position,-3);assert.equal(r.queries[0].previous,null);assert.equal(r.articles.find(a=>a.path.endsWith("missing")).current,null);assert.equal(r.local[0].rankDelta,3);assert.equal(r.local[1].rankDelta,null);assert.equal(r.staging,true);
});
test("Performance API protects private history and records staging reports without external calls",async t=>{
 const get=await fixture(t,{noindex:true});
 const endpoint="/api/admin/seo/performance";
 assert.equal((await get(endpoint)).status,401);
 const login=await get("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login:"seo-test",password:"fixture-password"})});
 const headers={cookie:login.headers.get("set-cookie").split(";")[0],"content-type":"application/json"};
 const post=days=>get(endpoint,{method:"POST",headers,body:JSON.stringify({action:"run",days})});
 assert.equal((await post(30)).status,400);
 assert.equal((await get(endpoint,{method:"POST",headers:{...headers,origin:"https://other.invalid"},body:'{"action":"run","days":7}'})).status,403);
 const result=await(await post(7)).json();assert.equal(result.result.state,"success");assert.equal(result.reports[0].staging,true);assert.equal(result.reports[0].current.state,"staging-disabled");assert.equal(result.reports[0].delta,null);
 assert.equal((await(await post(7)).json()).result.state,"cooldown");
 assert.equal((await(await post(28)).json()).result.state,"success");
 assert.equal((await(await get(endpoint,{headers})).json()).reports.length,2);
});

test("Release smoke command checks staging and production locally without external calls",async t=>{
 const {releaseCheck}=await import("../scripts/seo-release-check.mjs");
 for(const mode of ["staging","production"]){
  const get=await fixture(t,{noindex:mode==="staging",publicContent:true});
  const rows=await releaseCheck({base:"http://localhost",mode,request:(url,opts)=>{const u=new URL(url);return get(u.pathname+u.search,opts);}});
  assert.equal(rows.length,30);
  assert.deepEqual(rows.filter(r=>!r.ok).map(r=>r.route),[],mode);
 }
});
test("Admin login rejects invalid and oversized input, legacy CMS writes reject cross-origin requests",async t=>{
 const get=await fixture(t,{publicContent:true});const login="/api/admin/login",headers={"content-type":"application/json"};
 const post=(body,extra={})=>get(login,{method:"POST",headers:{...headers,...extra},body});
 assert.equal((await post("null")).status,400);
 assert.equal((await post("[]")).status,400);
 assert.equal((await post(JSON.stringify({login:"x".repeat(9000)}))).status,413);
 assert.equal((await post('{"login":"seo-test","password":"fixture-password"}',{origin:"https://other.invalid"})).status,403);
 const authenticated=await post('{"login":"seo-test","password":"fixture-password"}');assert.equal(authenticated.status,200);assert.equal(authenticated.headers.get("cache-control"),"no-store");assert.match(authenticated.headers.get("x-robots-tag"),/noindex/);
 const cookie=authenticated.headers.get("set-cookie").split(";")[0];
 for(const p of ["site-content","services","realizations","ecu-tcu"]){
  const r=await get("/api/admin/"+p,{method:"PUT",headers:{...headers,cookie,origin:"https://other.invalid"},body:"{}"});assert.equal(r.status,403,p);
 }
 assert.equal((await get("/api/admin/upload",{method:"POST",headers:{cookie,origin:"https://other.invalid"},body:"test"})).status,403);
 assert.equal((await get("/")).status,200);
});
test("Production preflight validates current CMS data and blocks test flags",async t=>{
 const dir=await mkdtemp(join(tmpdir(),"release-preflight-"));t.after(()=>rm(dir,{recursive:true,force:true}));
 const env={DATA_DIR:dir,SEO_NOINDEX:"0",ADMIN_LOGIN:"test",ADMIN_PASSWORD:"fixture-password",SESSION_SECRET:"x".repeat(32)};
 const find=(e,mode,name)=>checkConfig(e,mode).find(x=>x.name===name).ok;
 assert.equal(find(env,"production","CMS_DATA"),false);
 await writeFile(join(dir,"site-content.json"),JSON.stringify({seo:{title:"Warsztat",description:"Opis warsztatu",robots:"index, follow"}}));
 await writeFile(join(dir,"services.json"),"[]");await writeFile(join(dir,"realizations.json"),"[]");
 assert.equal(find(env,"production","CMS_DATA"),true);
 assert.equal(find({...env,AI_SEO_STAGING_TEST:"1"},"production","AI_SEO_STAGING_TEST"),false);
 assert.equal(find({...env,SEO_NOINDEX:"1",SEO_MONITOR_ENABLED:"1"},"staging","SEO_MONITOR_ENABLED"),false);
 assert.equal(find({...env,SEO_NOINDEX:"true"},"production","SEO_FLAGS"),false);
});
