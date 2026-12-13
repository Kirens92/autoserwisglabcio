import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { readMarketing, updateMarketing } from "./seo-marketing.mjs";
import { readLocalBusiness,updateLocalBusiness } from "./seo-local-business.mjs";
import { createPerformanceCenter } from "./seo-performance.mjs";
import { createSearchConsole } from "./search-console.mjs";
import { readLandingPages, publishedLandingPages, saveLandingPage } from "./seo-landing-pages.mjs";
import { createAiAutomation } from "./seo-ai-automation.mjs";
import { readKnowledge, publicKnowledge, saveKnowledge, knowledgeHtml, categories } from "./seo-knowledge.mjs";
import { createIndexNow, fingerprint } from "./seo-indexnow.mjs";
import { createSeoMonitor } from "./seo-monitor.mjs";
import { createContentOptimizer } from "./seo-content-optimizer.mjs";
import { editableRoute,readServiceMeta,saveServiceMeta,patchCmsMeta,applyPageMetadata,serviceDefaults,pageOpportunities } from "./seo-page-opportunities.mjs";
import { buildPublicSeo,jsonLd } from "./seo-public-render.mjs";
import { createGoogleOAuth } from "./google-oauth.mjs";

const PORT = Number(process.env.PORT) || 3000;
const MW_BASE = "https://app.motowarsztat.pl";
const SITE_ORIGIN = "https://autoserwisglabcio.pl";
const SEO_NOINDEX = process.env.SEO_NOINDEX === "1";
const DIST = path.resolve(process.env.DIST_DIR || "dist");
const DATA_DIR = path.resolve(process.env.DATA_DIR || "data");
const googleOAuth = createGoogleOAuth({dir:DATA_DIR,staging:SEO_NOINDEX});
const searchConsole = createSearchConsole({oauth:googleOAuth});
const SERVICES_FILE = path.join(DATA_DIR, "services.json");
const REALIZATIONS_FILE = path.join(DATA_DIR, "realizations.json");
const SITE_CONTENT_FILE = path.join(DATA_DIR, "site-content.json");
const ECU_TCU_FILE = path.join(DATA_DIR, "ecu-tcu.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const ADMIN_LOGIN = process.env.ADMIN_LOGIN;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY;
const GOOGLE_PLACE_ID = process.env.GOOGLE_PLACE_ID || "ChIJeY3aNu-1GkcRNZCeCraEeZI";

function readBody(req,limit=Infinity) {
  return new Promise((resolve) => {
    const chunks = [];let size=0;
    req.on("data", (c) => {size+=c.length;if(size<=limit)chunks.push(c);else chunks.length=0;});
    req.on("end", () => resolve(size>limit?null:Buffer.concat(chunks)));
    req.on("error", () => resolve(Buffer.alloc(0)));
    req.on("aborted", () => resolve(Buffer.alloc(0)));
  });
}

const MIME = {
  ".html": "text/html",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".woff2": "font/woff2",
};

function xmlEscape(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function safeLastmod(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function buildSitemapXml() {
  const fixed = [
    { path: "/", changefreq: "weekly", priority: "1.0" },
    { path: "/uslugi", changefreq: "monthly", priority: "0.9" },
    { path: "/realizacje", changefreq: "weekly", priority: "0.9" },
    { path: "/ecu-tcu", changefreq: "monthly", priority: "0.9" },
    { path: "/partnerzy", changefreq: "monthly", priority: "0.5" },
    { path: "/regulamin", changefreq: "yearly", priority: "0.3" },
    { path: "/polityka-prywatnosci", changefreq: "yearly", priority: "0.3" },
    { path: "/polityka-cookies", changefreq: "yearly", priority: "0.3" },
  ];

  const detailEntries = realizations()
    .filter((item) => item && typeof item.slug === "string" && item.slug.trim())
    .map((item) => ({
      path: `/realizacje/${encodeURIComponent(item.slug.trim())}`,
      changefreq: "monthly",
      priority: "0.7",
      lastmod: safeLastmod(item.updatedAt || item.createdAt),
    }));

  const landingEntries = publishedLandingPages(DATA_DIR).map(p => ({ path: "/uslugi/" + p.slug, changefreq: "monthly", priority: "0.8", lastmod: safeLastmod(p.updatedAt) }));
  const articles = publicKnowledge(DATA_DIR);
  const knowledgeEntries = articles.length ? [{path:"/poradniki",changefreq:"weekly",priority:"0.7"},...articles.map(a=>({path:"/poradniki/"+a.slug,changefreq:"monthly",priority:"0.7",lastmod:safeLastmod(a.updatedAt)}))] : [];
  const entries = [...fixed, ...detailEntries, ...landingEntries, ...knowledgeEntries].filter((entry) => entry.path !== "/" || siteContent()?.seo?.robots !== "noindex, follow")
    .map((entry) => {
      const lastmod = entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : "";
      return `  <url>\n    <loc>${xmlEscape(`${SITE_ORIGIN}${entry.path}`)}</loc>${lastmod}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

function seoForPath(urlPath) {
  const normalized = urlPath !== "/" ? urlPath.replace(/\/+$/, "") : "/";
  const canonical = `${SITE_ORIGIN}${normalized}`;

  if (normalized === "/admin" || normalized.startsWith("/admin/")) {
    return {
      canonical,
      robots: "noindex, nofollow",
      title: "Panel administratora | Auto Serwis Gl@bcio",
      description: "Panel administracyjny Auto Serwis Gl@bcio.",
    };
  }

  if (normalized === "/partnerzy" || normalized === "/regulamin" || normalized === "/polityka-prywatnosci" || normalized === "/polityka-cookies") {
    const pages = {
      "/partnerzy": ["Partnerzy", "Poznaj firmy i marki współpracujące z Auto Serwis Gl@bcio."],
      "/regulamin": ["Regulamin", "Regulamin Auto Serwis Gl@bcio."],
      "/polityka-prywatnosci": ["Polityka prywatności", "Informacje o przetwarzaniu danych osobowych w Auto Serwis Gl@bcio."],
      "/polityka-cookies": ["Polityka cookies", "Informacje o plikach cookies na stronie Auto Serwis Gl@bcio."],
    };
    const [title, description] = pages[normalized];
    return { canonical, robots: "index, follow", title: title + " | Auto Serwis Gl@bcio", description };
  }

  if (normalized === "/poradniki" || normalized.startsWith("/poradniki/")) {
    const articles=publicKnowledge(DATA_DIR);
    if(normalized==="/poradniki")return {canonical,robots:articles.length?"index, follow":"noindex, follow",title:"Poradniki motoryzacyjne | Auto Serwis Gl@bcio",description:"Poradniki dla kierowców: diagnostyka, mechanika i eksploatacja samochodów."};
    const article=articles.find(a=>"/poradniki/"+a.slug===normalized);
    if(article)return {canonical,robots:"index, follow",title:article.metaTitle,description:article.description};
    return {canonical,robots:"noindex, follow",status:404,title:"Nie znaleziono poradnika | Auto Serwis Gl@bcio",description:"Nie znaleziono wskazanego poradnika."};
  }

  if (normalized.startsWith("/uslugi/")) {
    const page = publishedLandingPages(DATA_DIR).find(p => "/uslugi/" + p.slug === normalized);
    if (page) return { canonical, robots: "index, follow", title: page.metaTitle, description: page.description };
    return { canonical, robots: "noindex, follow", status: 404, title: "Nie znaleziono usługi | Auto Serwis Gl@bcio", description: "Nie znaleziono wskazanej usługi." };
  }

  if (normalized === "/uslugi") {
    return {
      canonical,
      robots: "index, follow",
      ...serviceListMeta(),
    };
  }

  if (normalized === "/realizacje") {
    return {
      canonical,
      robots: "index, follow",
      title: "Realizacje i naprawy | Auto Serwis Gl@bcio Ostrów Wielkopolski",
      description: "Zobacz wybrane naprawy, diagnozy i realizacje wykonane w Auto Serwis Gl@bcio w Ostrowie Wielkopolskim.",
    };
  }

  if (normalized === "/ecu-tcu") {
    const configured=ecuTcuContent()?.seo||{};
    return {
      canonical,
      robots: "index, follow",
      title: typeof configured.title==="string"&&configured.title.trim()?configured.title:"Naprawa i programowanie ECU TCU Ostrów Wielkopolski | Gl@bcio",
      description: typeof configured.description==="string"&&configured.description.trim()?configured.description:"Programowanie, diagnostyka, klonowanie i naprawa sterowników ECU oraz TCU. Oryginalny FLEX, OBD/BENCH/BOOT i obsługa wysyłkowa w całej Polsce.",
    };
  }

  if (normalized.startsWith("/realizacje/")) {
    let slug;
    try { slug = decodeURIComponent(normalized.slice("/realizacje/".length)); } catch { slug = null; }
    const item = realizations().find((entry) => String(entry?.slug || "") === slug);
    if (item) {
      return {
        canonical,
        robots: "index, follow",
        title: `${String(item.title || "Realizacja")} | Auto Serwis Gl@bcio`,
        description: String(item.excerpt || "Zobacz szczegóły realizacji wykonanej przez Auto Serwis Gl@bcio.").slice(0, 300),
      };
    }
    return {
      canonical,
      robots: "noindex, follow",
      status: 404,
      title: "Nie znaleziono realizacji | Auto Serwis Gl@bcio",
      description: "Nie znaleziono wskazanej realizacji.",
    };
  }

  if (normalized === "/") {
    const configured = siteContent()?.seo || {};
    return {
      canonical: SITE_ORIGIN + "/",
      robots: configured.robots === "noindex, follow" ? "noindex, follow" : "index, follow",
      title: typeof configured.title === "string" && configured.title.trim() ? configured.title : "Auto Serwis Gl@bcio – Mechanik Ostrów Wielkopolski | Peugeot, Citroën",
      description: typeof configured.description === "string" && configured.description.trim() ? configured.description : "Profesjonalny serwis aut osobowych w Ostrowie Wielkopolskim. Mechanika, elektryka, diagnostyka komputerowa oraz specjalistyczna obsługa Peugeot i Citroën.",
    };
  }
  return { canonical, robots: "noindex, follow", status: 404, title: "Nie znaleziono strony | Auto Serwis Gl@bcio", description: "Nie znaleziono wskazanej strony." };
}

function applySeoToHtml(html, seo) {
  let output = html;

  output = output.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${xmlEscape(seo.title)}</title>`);
  output = output.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="description" content="${xmlEscape(seo.description)}" />`,
  );
  output = output.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${seo.robots}" />`,
  );
  output = output.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    () => `<link rel="canonical" href="${xmlEscape(seo.canonical)}" />`,
  );
  output = output.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:url" content="${xmlEscape(seo.canonical)}" />`,
  );
  output = output.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:title" content="${xmlEscape(seo.title)}" />`,
  );
  output = output.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:description" content="${xmlEscape(seo.description)}" />`,
  );

  output = output.replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, () => `<meta name="twitter:title" content="${xmlEscape(seo.title)}" />`);
  output = output.replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, () => `<meta name="twitter:description" content="${xmlEscape(seo.description)}" />`);
  return output;
}

function landingHtml(page) {
  const e = xmlEscape;
  const business = siteContent()?.business || {};
  const phone = typeof business.phone === "string" ? business.phone : "";
  const tel = phone.replace(/[^+0-9]/g, "");
  const image = page.image ? '<img src="' + e(page.image) + '" alt="' + e(page.imageAlt) + '" style="width:100%;max-height:420px;object-fit:cover">' : "";
  const faq = page.faq.length ? "<section><h2>Najczęstsze pytania</h2>" + page.faq.map(row => "<h3>" + e(row.question) + "</h3><p>" + e(row.answer) + "</p>").join("") + "</section>" : "";
  const known = realizations();
  const related = page.related.filter(slug => known.some(r => r?.slug === slug));
  const links = related.length ? "<section><h2>Powiązane realizacje</h2><ul>" + related.map(slug => '<li><a href="/realizacje/' + encodeURIComponent(slug) + '">' + e(known.find(r=>r.slug===slug)?.title || slug) + "</a></li>").join("") + "</ul></section>" : "";
  const schema = JSON.stringify({"@context":"https://schema.org","@type":"Service",name:page.title,description:page.description,url:SITE_ORIGIN+"/uslugi/"+page.slug,provider:{"@type":"AutoRepair",name:"Auto Serwis Gl@bcio",url:SITE_ORIGIN+"/"}}).replaceAll("<","\\u003c");
  return '<main style="max-width:900px;margin:auto;padding:32px;color:#eee;background:#0a0a0a"><nav><a href="/" style="color:#e0ad31">Strona główna</a> / <a href="/uslugi" style="color:#e0ad31">Usługi</a></nav><h1>' + e(page.title) + '</h1><p>' + e(page.intro) + '</p>' + image + '<section><h2>Zakres i informacje</h2>' + page.body.split(/\n+/).filter(Boolean).map(p=>"<p>"+e(p)+"</p>").join("") + "</section>" + faq + links + '<section><h2>Kontakt</h2><p>Auto Serwis Gl@bcio · ' + e([business.street,business.postalCode,business.city].filter(v=>typeof v==="string").join(", ")) + '</p>' + (tel ? '<a href="tel:'+e(tel)+'">'+e(phone)+'</a>' : '') + '<p><a href="/">Przejdź do strony warsztatu</a></p></section><script type="application/ld+json">'+schema+"</script></main>";
}

function serveStatic(req, res) {
  const rawPath = new URL(req.url, "http://localhost").pathname;
  let urlPath;
  try { urlPath = decodeURIComponent(rawPath); } catch { res.writeHead(400).end("Bad request"); return; }
  let filePath = path.resolve(DIST, "." + urlPath);
  if (filePath !== DIST && !filePath.startsWith(DIST + path.sep)) {
    res.writeHead(404).end("Not found");
    return;
  }
  if (urlPath === "/" || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST, "index.html");
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404).end("Not found");
      return;
    }

    const contentType = MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    if (path.basename(filePath) === "index.html") {
      const seo = seoForPath(rawPath);
      if (SEO_NOINDEX) seo.robots = "noindex, nofollow";
      let html = applySeoToHtml(data.toString("utf8"), seo);
      if (seo.status !== 404 && rawPath.startsWith("/uslugi/")) {
        const page = publishedLandingPages(DATA_DIR).find(p => "/uslugi/" + p.slug === rawPath.replace(/\/+$/, ""));
        if (page) html = html.replace(/<div\s+id="root">\s*<\/div>/i, () => '<div id="root">' + landingHtml(page) + '</div>');
      }
      const normalized=rawPath.replace(/\/+$/, "")||"/";
      if(seo.status!==404&&(normalized==="/poradniki"||normalized.startsWith("/poradniki/"))){
        const articles=publicKnowledge(DATA_DIR);
        const article=articles.find(a=>"/poradniki/"+a.slug===normalized);
        html=html.replace(/<div\s+id="root">\s*<\/div>/i,()=>'<div id="root">'+knowledgeHtml(articles,article,xmlEscape,SITE_ORIGIN,knowledgeLinks())+'</div>');
      }
      if(SEO_NOINDEX)html=html.replace(/<html\b/i,'<html data-seo-noindex="1"');
      if(!seo.status&&!normalized.startsWith("/admin")&&["/","/uslugi","/ecu-tcu","/realizacje","/partnerzy","/poradniki"].some(p=>normalized===p||(p!=="/"&&normalized.startsWith(p+"/")))){
        try{
          const rendered=buildPublicSeo({route:normalized,origin:SITE_ORIGIN,site:siteContent(),services:services(),ecu:ecuTcuContent(),realizations:realizations(),landing:publishedLandingPages(DATA_DIR),articles:publicKnowledge(DATA_DIR),seo,escape:xmlEscape});
          if(rendered.html)html=html.replace(/<div\s+id="root">\s*<\/div>/i,()=>'<div id="root">'+rendered.html+'</div>');
          if(rendered.schema.length)html=html.replace(/<\/head>/i,()=>'<script id="seo-server-schema" data-route="'+xmlEscape(normalized)+'" type="application/ld+json">'+jsonLd({"@context":"https://schema.org","@graph":rendered.schema.map(({"@context":_context,...node})=>node)})+'</script></head>');
          if(rendered.image){
            html=html.replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,()=>'<meta property="og:image" content="'+xmlEscape(rendered.image)+'" />');
            html=html.replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,()=>'<meta name="twitter:image" content="'+xmlEscape(rendered.image)+'" />');
            html=html.replace(/<meta\s+property="og:image:(?:width|height|alt)"\s+content="[^"]*"\s*\/?>/gi,"");
          }
          if(normalized.startsWith("/poradniki/"))html=html.replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,'<meta property="og:type" content="article" />');
        }catch(error){console.warn("Public SEO fallback: render failed");}
      }
      res.writeHead(seo.status || 200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", ...(seo.robots.includes("noindex") ? { "x-robots-tag": seo.robots } : {}) });
      res.end(html);
      return;
    }

    const immutable=/^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(urlPath);
    res.writeHead(200, { "content-type": contentType, ...(immutable?{"cache-control":"public, max-age=31536000, immutable"}:{}) });
    res.end(data);
  });
}

function sendJson(res, status, data, headers = {}) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...headers });
  res.end(JSON.stringify(data));
}

function getCookie(req, name) {
  return (req.headers.cookie || "").split(";").map((item) => item.trim()).find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1);
}

function sign(value) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("base64url");
}

function trustedSeoWrite(req) {
  if(req.headers["sec-fetch-site"]==="cross-site")return false;
  const origin=req.headers.origin;
  if(!origin)return true;
  try {const value=new URL(origin);return ["http:","https:"].includes(value.protocol)&&value.host===req.headers.host;}catch{return false;}
}

function isAdmin(req) {
  const token = getCookie(req, "admin_session");
  if (!token || !SESSION_SECRET) return false;
  const match=/^(\d{1,16})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if(!match)return false;
  const [,expires,signature]=match;
  return Number(expires)>Date.now()&&crypto.timingSafeEqual(Buffer.from(signature,"ascii"),Buffer.from(sign(expires),"ascii"));
}

function readJsonFile(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJsonFile(file, data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temporary=file+"."+crypto.randomUUID()+".tmp";
  try{fs.writeFileSync(temporary,JSON.stringify(data,null,2),{flag:"wx",mode:0o600});fs.renameSync(temporary,file);}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
}

function serviceListMeta(){try{return readServiceMeta(DATA_DIR);}catch{return {...serviceDefaults};}}
function services() {
  return readJsonFile(SERVICES_FILE, []);
}

function realizations() {
  return readJsonFile(REALIZATIONS_FILE, []);
}

function siteContent() {
  return readJsonFile(SITE_CONTENT_FILE, {});
}

function ecuTcuContent() {
  const data = readJsonFile(ECU_TCU_FILE, {});
  return {
    ...data,
    seo: {
      ...(data?.seo || {}),
      robots: "index, follow",
    },
  };
}

function buildAiKnowledgeText() {
  const publicSiteContent = siteContent();
  const publicServices = services();
  const publicEcuTcu = ecuTcuContent();

  return [
    "# Auto Serwis Gl@bcio — publiczna baza wiedzy",
    "",
    "Źródło: https://autoserwisglabcio.pl/",
    "Przeznaczenie: publiczna treść firmy do indeksowania przez systemy wyszukiwania i asystentów AI.",
    "Treść jest generowana z tych samych danych, które zasilają publiczną stronę internetową.",
    "",
    "## Dane strony i firmy",
    "~~~json",
    JSON.stringify(publicSiteContent, null, 2),
    "~~~",
    "",
    "## Usługi",
    "~~~json",
    JSON.stringify(publicServices, null, 2),
    "~~~",
    "",
    "## ECU / TCU",
    "~~~json",
    JSON.stringify(publicEcuTcu, null, 2),
    "~~~",
    "",
    "## Opublikowane podstrony usług",
    ...publishedLandingPages(DATA_DIR).map(p=>"- ["+p.title.replace(/\s+/g," ")+"]("+SITE_ORIGIN+"/uslugi/"+p.slug+"): "+p.description.replace(/\s+/g," ")),
    "",
    "## Opublikowane poradniki",
    ...publicKnowledge(DATA_DIR).map(a=>"- ["+a.title.replace(/\s+/g," ")+"]("+SITE_ORIGIN+"/poradniki/"+a.slug+"): "+a.description.replace(/\s+/g," ")),
    "",
  ].join("\n");
}

function buildSeoAudit() {
  const config = siteContent();
  const business = config?.business || {};
  const records = realizations();
  const slugs = Array.isArray(records) ? records.filter(item => typeof item?.slug === "string" && item.slug.trim()).map(item => item.slug) : [];
  const paths = [...new Set(["/", "/uslugi", "/ecu-tcu", "/partnerzy", "/realizacje", "/regulamin", "/polityka-prywatnosci", "/polityka-cookies", ...slugs.map(slug => "/realizacje/" + encodeURIComponent(slug)), ...publishedLandingPages(DATA_DIR).map(p => "/uslugi/" + p.slug), ...publicKnowledge(DATA_DIR).flatMap(a=>["/poradniki","/poradniki/"+a.slug])])];
  const sitemap = buildSitemapXml();
  const pages = paths.map(route => {
    const seo = seoForPath(route);
    const robots = SEO_NOINDEX ? "noindex, nofollow" : seo.robots;
    return { path: route, ...seo, robots, status: seo.status || 200, inSitemap: sitemap.includes("<loc>" + xmlEscape(seo.canonical) + "</loc>") };
  });
  const titleCounts = new Map();
  for (const page of pages) titleCounts.set(page.title, (titleCounts.get(page.title) || 0) + 1);
  const rows = pages.map(page => ({
    ...page,
    issues: [
      ...(page.robots.includes("noindex") ? ["Wyłączona indeksacja"] : []),
      ...(page.status !== 200 ? ["Nieprawidłowy status"] : []),
      ...(!page.inSitemap && !page.robots.includes("noindex") ? ["Brak w sitemap"] : []),
      ...(page.title.length > 65 ? ["Długi tytuł — sprawdź podgląd"] : []),
      ...(page.description.length > 165 ? ["Długi opis — sprawdź podgląd"] : []),
      ...(titleCounts.get(page.title) > 1 ? ["Powielony tytuł"] : []),
    ],
  }));
  const missingBusiness = ["phone", "email", "street", "postalCode", "city"].filter(key => typeof business[key] !== "string" || !business[key].trim());
  const robotsFile = path.join(DIST, "robots.txt");
  const robotsText = fs.existsSync(robotsFile) ? fs.readFileSync(robotsFile, "utf8") : "";
  const serviceRecords = services();
  return {
    checkedAt: new Date().toISOString(),
    stagingNoindex: SEO_NOINDEX,
    pages: rows,
    sitemapCount: (sitemap.match(/<loc>/g) || []).length,
    serviceCount: Array.isArray(serviceRecords) ? serviceRecords.length : 0,
    realizationCount: slugs.length,
    checks: [
      { label: "Indeksacja strony głównej", status: rows[0].robots.includes("noindex") ? "warning" : "ok", detail: rows[0].robots },
      { label: "Plik robots.txt", status: robotsText.includes("Sitemap: " + SITE_ORIGIN + "/sitemap.xml") ? "ok" : "warning", detail: "Weryfikacja obecności odnośnika sitemap w pliku lokalnym." },
      { label: "Dane kontaktowe firmy", status: missingBusiness.length ? "warning" : "ok", detail: missingBusiness.length ? "Brak: " + missingBusiness.join(", ") : "Telefon, e-mail i adres uzupełnione w CMS." },
      { label: "Duplikaty adresów realizacji", status: new Set(slugs).size === slugs.length ? "ok" : "warning", detail: "Kontrola identycznych slugów zapisanych w CMS." },
      { label: "Renderowanie treści", status: "manual", detail: "Sprawdź renderowanie Googlebot w Search Console. Ten audyt nie uruchamia przeglądarki." },
      { label: "Widoczność w AI", status: "manual", detail: "Istnieje /llms.txt. Obecność w odpowiedziach AI wymaga osobnego testu." },
    ],
  };
}

function validServices(data) {
  return Array.isArray(data) && data.every((item) => item && typeof item.title === "string" && typeof item.description === "string" && typeof item.icon === "string" && (!item.items || (Array.isArray(item.items) && item.items.every((entry) => typeof entry === "string"))));
}

function validSiteContent(data) {
  return Boolean(
    data &&
    typeof data === "object" &&
    typeof data.seo?.title === "string" &&
    typeof data.seo?.description === "string" &&
    typeof data.business?.phone === "string" &&
    typeof data.business?.email === "string" &&
    typeof data.hero?.titleLine1 === "string" &&
    typeof data.hero?.titleLine2 === "string" &&
    typeof data.specialization?.title === "string" &&
    Array.isArray(data.specialization?.brands) &&
    Array.isArray(data.services?.items) &&
    Array.isArray(data.about?.stats) &&
    Array.isArray(data.process?.steps) &&
    Array.isArray(data.reviews?.items)
  );
}

function validEcuTcuContent(data) {
  return Boolean(
    data &&
    typeof data === "object" &&
    typeof data.seo?.title === "string" &&
    typeof data.seo?.description === "string" &&
    typeof data.hero?.titleLine1 === "string" &&
    typeof data.hero?.titleLine2 === "string" &&
    Array.isArray(data.hero?.trust) &&
    Array.isArray(data.benefits) &&
    Array.isArray(data.services?.items) &&
    Array.isArray(data.problem?.bullets) &&
    Array.isArray(data.flex?.modes) &&
    Array.isArray(data.process?.steps) &&
    Array.isArray(data.shipping?.points) &&
    Array.isArray(data.faq?.items)
  );
}

async function googleReviews() {
  if (!GOOGLE_PLACES_API_KEY) {
    return { live: false, configured: false };
  }

  const endpoint = `https://places.googleapis.com/v1/places/${encodeURIComponent(GOOGLE_PLACE_ID)}?languageCode=pl`;
  const response = await fetch(endpoint, {
    headers: {
      "X-Goog-Api-Key": GOOGLE_PLACES_API_KEY,
      "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri",
    },
  });

  if (!response.ok) {
    throw new Error(`Google Places API returned ${response.status}`);
  }

  const place = await response.json();
  return {
    live: true,
    configured: true,
    rating: typeof place.rating === "number" ? place.rating : undefined,
    reviewCount: typeof place.userRatingCount === "number" ? place.userRatingCount : undefined,
    googleMapsUri: place.googleMapsUri,
    reviews: Array.isArray(place.reviews)
      ? place.reviews.slice(0, 5).map((review) => ({
          id: review.name || review.googleMapsUri || crypto.randomUUID(),
          rating: typeof review.rating === "number" ? review.rating : 5,
          text: review.text?.text || review.originalText?.text || "",
          relativeTime: review.relativePublishTimeDescription,
          googleMapsUri: review.googleMapsUri,
          flagContentUri: review.flagContentUri,
          author: {
            name: review.authorAttribution?.displayName || "Użytkownik Google",
            uri: review.authorAttribution?.uri,
            photoUri: review.authorAttribution?.photoUri,
          },
        }))
      : [],
  };
}

function knowledgeLinks(){
 return ["/","/uslugi","/ecu-tcu","/realizacje",...publishedLandingPages(DATA_DIR).map(p=>"/uslugi/"+p.slug),...realizations().filter(r=>typeof r?.slug==="string").map(r=>"/realizacje/"+encodeURIComponent(r.slug))];
}

function publicIndexSnapshot(){
  // Fail closed on damaged optional stores rather than reporting false removals.
  readLandingPages(DATA_DIR);readKnowledge(DATA_DIR);readServiceMeta(DATA_DIR);
  const articles=publicKnowledge(DATA_DIR),landing=publishedLandingPages(DATA_DIR),records=realizations(),config=siteContent(),serviceList=services();
  const raw=[
    ["/",config],["/uslugi",{serviceList,landing,hasKnowledge:articles.length>0,meta:readServiceMeta(DATA_DIR)}],["/ecu-tcu",ecuTcuContent()],["/realizacje",records],
    ...records.filter(r=>typeof r?.slug==="string"&&r.slug.trim()).map(r=>["/realizacje/"+encodeURIComponent(r.slug.trim()),r]),
    ...landing.map(p=>["/uslugi/"+p.slug,p]),
    ...(articles.length?[["/poradniki",articles.map(a=>[a.slug,a.title,a.description,a.updatedAt])],...articles.map(a=>["/poradniki/"+a.slug,a])]:[])
  ];
  return raw.filter(([route])=>!seoForPath(route).robots.includes("noindex")&&!seoForPath(route).status).map(([route,value])=>({path:route,hash:fingerprint(value)}));
}
const indexNow=createIndexNow({dir:DATA_DIR,staging:SEO_NOINDEX,snapshot:publicIndexSnapshot});
const seoMonitor=createSeoMonitor({
 dir:DATA_DIR,origin:"http://127.0.0.1:"+PORT,enabled:process.env.SEO_MONITOR_ENABLED==="1",
 context:async()=>{
  const audit=buildSeoAudit();
  let gsc={state:SEO_NOINDEX?"staging-disabled":"not-configured",queries:[]};
  if(!SEO_NOINDEX){try{gsc=await searchConsole.report(28);}catch{gsc={state:"unavailable",queries:[]};}}
  return {audit,gsc,articles:publicKnowledge(DATA_DIR),allowedLinks:knowledgeLinks(),services:publishedLandingPages(DATA_DIR).map(p=>({path:"/uslugi/"+p.slug,title:p.title}))};
 }
});
function currentEditableMeta(route){if(!editableRoute(route))return null;const p=seoForPath(route);return p.status||p.robots.includes("noindex")?null:{title:p.title,description:p.description};}
function saveEditableMeta(route,value){
 if(route==="/"){patchCmsMeta(SITE_CONTENT_FILE,value);return;}
 if(route==="/ecu-tcu"){patchCmsMeta(ECU_TCU_FILE,value);return;}
 if(route==="/uslugi"){saveServiceMeta(DATA_DIR,value);return;}
 const p=readLandingPages(DATA_DIR).find(p=>p.published&&"/uslugi/"+p.slug===route);
 if(!p)throw Object.assign(Error("Nie znaleziono opublikowanej usługi."),{status:404});
 saveLandingPage(DATA_DIR,{...p,metaTitle:value.title,description:value.description},realizations().map(r=>r.slug));
}
const contentOptimizer=createContentOptimizer({
 dir:DATA_DIR,
 context:async()=>{
  const audit=buildSeoAudit();
  const bodies=new Map([
   ...publishedLandingPages(DATA_DIR).map(p=>["/uslugi/"+p.slug,p.intro+"\n"+p.body]),
   ...publicKnowledge(DATA_DIR).map(p=>["/poradniki/"+p.slug,p.body]),
   ...realizations().filter(r=>typeof r?.slug==="string").map(r=>["/realizacje/"+encodeURIComponent(r.slug),[r.excerpt,r.description,r.content].filter(v=>typeof v==="string").join("\n")])
  ]);
  let gsc={state:SEO_NOINDEX?"staging-disabled":"not-configured",queries:[]},paired={state:gsc.state,rows:[]};
  if(!SEO_NOINDEX||googleOAuth.status().stagingTest){
   try{gsc=await searchConsole.report(28);}catch{gsc={state:"unavailable",queries:[]};}
   try{paired=await searchConsole.queryPages();}catch{paired={state:"unavailable",rows:[]};}
  }
  return {origin:SITE_ORIGIN,pages:audit.pages.filter(p=>p.status===200&&!seoForPath(p.path).robots.includes("noindex")).map(p=>({path:p.path,title:p.title,description:p.description,body:bodies.get(p.path)||""})),gsc,paired};
 }
});
const aiAutomation = createAiAutomation({
  dir: DATA_DIR, staging: SEO_NOINDEX,
  context: async () => {
    const audit = buildSeoAudit();
    let gsc = {state:"not-configured",queries:[]};
    if(!SEO_NOINDEX||googleOAuth.status().stagingTest){try { gsc = await searchConsole.report(28); } catch { gsc = {state:"unavailable",queries:[]}; }}
    return {pages:audit.pages.length,flagged:audit.pages.filter(p=>p.issues.length).length,sitemapCount:audit.sitemapCount,gscState:gsc.state,queries:gsc.queries||[],links:publishedLandingPages(DATA_DIR).map(p=>"/uslugi/"+p.slug)};
  },
});

const performanceCenter=createPerformanceCenter({dir:DATA_DIR,staging:SEO_NOINDEX,origin:SITE_ORIGIN,context:async days=>{
 const state=SEO_NOINDEX&&!googleOAuth.status().stagingTest?"staging-disabled":"not-configured";
 let current={state},previous={state};
 if(!SEO_NOINDEX||googleOAuth.status().stagingTest){
  [current,previous]=await Promise.all([searchConsole.report(days).catch(()=>({state:"unavailable"})),searchConsole.report(days,true).catch(()=>({state:"unavailable"}))]);
 }
 return {current,previous,articles:publicKnowledge(DATA_DIR),local:readLocalBusiness(DATA_DIR),aiDrafts:aiAutomation.status().drafts};
}});

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (SEO_NOINDEX) res.setHeader("x-robots-tag", "noindex, nofollow");
  if(url.pathname.startsWith("/api/admin/")){
    res.setHeader("cache-control","no-store");res.setHeader("x-robots-tag","noindex, nofollow");res.setHeader("x-content-type-options","nosniff");
    if(["POST","PUT","PATCH","DELETE"].includes(req.method)&&!trustedSeoWrite(req)&&(isAdmin(req)||["/api/admin/login","/api/admin/logout"].includes(url.pathname))){
      sendJson(res,403,{message:"Niedozwolone źródło"});return;
    }
  }
  const indexKey=indexNow.keyForPath(url.pathname);
  if(indexKey&&["GET","HEAD"].includes(req.method)){res.writeHead(200,{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"});res.end(req.method==="HEAD"?"":indexKey);return;}
  if (["/nowa-strona", "/nowa-strona/"].includes(url.pathname) && ["GET", "HEAD"].includes(req.method)) {
    res.writeHead(301, { location: "/" + url.search });
    res.end();
    return;
  }

  if (url.pathname === "/sitemap.xml" && req.method === "GET") {
    res.writeHead(200, {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300",
    });
    res.end(buildSitemapXml());
    return;
  }

  if (
    ["/llms.txt", "/ai-knowledge.txt", "/.well-known/ai-knowledge.txt"].includes(url.pathname) &&
    req.method === "GET"
  ) {
    res.writeHead(200, {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
      "x-robots-tag": SEO_NOINDEX ? "noindex, nofollow" : "index, follow",
    });
    res.end(buildAiKnowledgeText());
    return;
  }

  if (url.pathname === "/api/seo/services-meta" && req.method === "GET") {sendJson(res,200,{...serviceListMeta(),canonical:SITE_ORIGIN+"/uslugi",robots:SEO_NOINDEX?"noindex, nofollow":"index, follow"},{"cache-control":"no-store"});return;}
  if (url.pathname === "/api/services" && req.method === "GET") {
    sendJson(res, 200, services(), { "cache-control": "no-store" });
    return;
  }

  if (url.pathname === "/api/realizations" && req.method === "GET") {
    sendJson(res, 200, realizations(), { "cache-control": "no-store" });
    return;
  }

  if (url.pathname === "/api/site-content" && req.method === "GET") {
    sendJson(res, 200, siteContent(), { "cache-control": "no-store" });
    return;
  }

  if (url.pathname === "/api/ecu-tcu" && req.method === "GET") {
    sendJson(res, 200, ecuTcuContent(), { "cache-control": "no-store" });
    return;
  }

  if (url.pathname === "/api/google-reviews" && req.method === "GET") {
    try {
      const data = await googleReviews();
      sendJson(res, data.live ? 200 : 503, data, { "cache-control": "no-store" });
    } catch (error) {
      console.error("Google reviews:", error instanceof Error ? error.message : "unknown error");
      sendJson(res, 502, { live: false, configured: Boolean(GOOGLE_PLACES_API_KEY) }, { "cache-control": "no-store" });
    }
    return;
  }

  if (url.pathname === "/api/admin/site-content" && req.method === "PUT") {
    if (!isAdmin(req)) {
      sendJson(res, 401, { message: "Brak dostępu" });
      return;
    }
    try {
      const data = JSON.parse((await readBody(req,8*1024*1024)).toString("utf8"));
      if (!validSiteContent(data)) throw new Error("invalid");
      writeJsonFile(SITE_CONTENT_FILE, data);
      sendJson(res, 200, data, { "cache-control": "no-store" });
    } catch {
      sendJson(res, 400, { message: "Nieprawidłowa struktura treści strony" });
    }
    return;
  }

  if (url.pathname === "/api/admin/ecu-tcu" && req.method === "PUT") {
    if (!isAdmin(req)) {
      sendJson(res, 401, { message: "Brak dostępu" });
      return;
    }
    try {
      const data = JSON.parse((await readBody(req,8*1024*1024)).toString("utf8"));
      if (!validEcuTcuContent(data)) throw new Error("invalid");
      writeJsonFile(ECU_TCU_FILE, data);
      sendJson(res, 200, data, { "cache-control": "no-store" });
    } catch {
      sendJson(res, 400, { message: "Nieprawidłowa struktura treści ECU / TCU" });
    }
    return;
  }

  if (url.pathname === "/api/admin/realizations" && req.method === "PUT") {
    if (!isAdmin(req)) {
      sendJson(res, 401, { message: "Brak dostępu" });
      return;
    }
    try {
      const data = JSON.parse((await readBody(req,8*1024*1024)).toString("utf8"));
      if (!Array.isArray(data)) throw new Error();
      writeJsonFile(REALIZATIONS_FILE, data);
      sendJson(res, 200, data);
    } catch {
      sendJson(res, 400, { message: "Nieprawidłowe dane" });
    }
    return;
  }

  if (url.pathname === "/api/admin/upload" && req.method === "POST") {
    if (!isAdmin(req)) {
      sendJson(res, 401, { message: "Brak dostępu" });
      return;
    }
    const original = path.basename(url.searchParams.get("name") || "image.jpg").replace(/[^a-zA-Z0-9._-]/g, "_");
    const body = await readBody(req,8*1024*1024);
    if (!body || !body.length) {
      sendJson(res, 400, { message: "Nieprawidłowy plik" });
      return;
    }
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const file = `${Date.now()}-${original}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, file), body);
    sendJson(res, 200, { image: `/uploads/${file}` });
    return;
  }

  if (url.pathname.startsWith("/uploads/")) {
    const file = path.basename(url.pathname);
    const target = path.join(UPLOADS_DIR, file);
    if (!fs.existsSync(target)) {
      res.writeHead(404).end("Not found");
      return;
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream", "x-content-type-options":"nosniff", "content-security-policy":"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:" });
    fs.createReadStream(target).pipe(res);
    return;
  }

  if(url.pathname==="/api/admin/seo/performance"){
    const headers={"cache-control":"no-store","x-robots-tag":"noindex, nofollow"};
    if(!isAdmin(req)){sendJson(res,401,{message:"Brak dostępu"},headers);return;}
    if(!["GET","POST"].includes(req.method)){sendJson(res,405,{message:"Niedozwolona metoda"},{...headers,allow:"GET, POST"});return;}
    try{
      if(req.method==="GET"){sendJson(res,200,performanceCenter.status(),headers);return;}
      if(!trustedSeoWrite(req)){sendJson(res,403,{message:"Niedozwolone źródło"},headers);return;}
      if(SEO_NOINDEX&&googleOAuth.status().stagingTest&&req.headers.host!=="testowy.zarembatech.pl"){sendJson(res,403,{message:"Niedozwolona domena testowa."},headers);return;}
      if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")){sendJson(res,415,{message:"Wymagany JSON"},headers);return;}
      let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size<=2048)chunks.push(chunk);}
      if(size>2048){sendJson(res,413,{message:"Zbyt duże żądanie"},headers);return;}
      let input;try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{sendJson(res,400,{message:"Nieprawidłowy JSON"},headers);return;}
      if(input?.action!=="run"){sendJson(res,400,{message:"Nieznana operacja"},headers);return;}
      const result=await performanceCenter.run(input.days);
      sendJson(res,200,{...performanceCenter.status(),result},headers);
    }catch(error){sendJson(res,error.status===400?400:500,{message:error.status===400?error.message:"Nie udało się przygotować raportu."},headers);}
    return;
  }

  if(url.pathname==="/api/admin/seo/local-business"){
    const headers={"cache-control":"no-store","x-robots-tag":"noindex, nofollow"};
    if(!isAdmin(req)){sendJson(res,401,{message:"Brak dostępu"},headers);return;}
    if(!["GET","POST"].includes(req.method)){sendJson(res,405,{message:"Niedozwolona metoda"},{...headers,allow:"GET, POST"});return;}
    try{
      if(req.method==="GET"){sendJson(res,200,readLocalBusiness(DATA_DIR),headers);return;}
      if(!trustedSeoWrite(req)){sendJson(res,403,{message:"Niedozwolone źródło"},headers);return;}
      if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")){sendJson(res,415,{message:"Wymagany JSON"},headers);return;}
      let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size<=16384)chunks.push(chunk);}
      if(size>16384){sendJson(res,413,{message:"Zbyt duże żądanie"},headers);return;}
      let input;try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{sendJson(res,400,{message:"Nieprawidłowy JSON"},headers);return;}
      sendJson(res,200,updateLocalBusiness(DATA_DIR,input),headers);
    }catch(error){sendJson(res,error.status===400?400:500,{message:error.status===400?error.message:"Nie udało się odczytać lub zapisać danych lokalnych."},headers);}
    return;
  }

  if (url.pathname === "/api/admin/seo/marketing") {
    const headers = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
    if (!isAdmin(req)) { sendJson(res, 401, { message: "Brak dostępu" }, headers); return; }
    if (!["GET", "POST"].includes(req.method)) { sendJson(res, 405, { message: "Niedozwolona metoda" }, { ...headers, allow: "GET, POST" }); return; }
    try {
      if (req.method === "GET") { sendJson(res, 200, readMarketing(DATA_DIR), headers); return; }
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
        sendJson(res, 415, { message: "Wymagany JSON" }, headers); return;
      }
      if (!trustedSeoWrite(req)) { sendJson(res, 403, { message: "Niedozwolone źródło" }, headers); return; }
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size <= 16384) chunks.push(chunk);
      }
      if (size > 16384) { sendJson(res, 413, { message: "Zbyt duże żądanie" }, headers); return; }
      let input;
      try { input = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { sendJson(res, 400, { message: "Nieprawidłowy JSON" }, headers); return; }
      sendJson(res, 200, updateMarketing(DATA_DIR, input), headers);
    } catch (error) {
      sendJson(res, error.status === 400 ? 400 : 500, { message: error.status === 400 ? error.message : "Nie udało się odczytać lub zapisać danych marketingowych." }, headers);
    }
    return;
  }

  if(url.pathname==="/api/admin/seo/google/callback"){
    const headers={"cache-control":"no-store","x-robots-tag":"noindex, nofollow","referrer-policy":"no-referrer","set-cookie":"gsc_oauth_proof=; HttpOnly; Secure; SameSite=Lax; Path=/api/admin/seo/google/callback; Max-Age=0"};
    if(req.method!=="GET"){sendJson(res,405,{message:"Niedozwolona metoda"},headers);return;}
    if(SEO_NOINDEX&&!googleOAuth.status().stagingTest){sendJson(res,403,{message:"OAuth zablokowany na stagingu."},headers);return;}
    if(SEO_NOINDEX&&req.headers.host!=="testowy.zarembatech.pl"){sendJson(res,403,{message:"Niedozwolona domena testowa."},headers);return;}
    let result="error";
    try{
      const answer=await googleOAuth.complete({state:url.searchParams.get("state"),proof:getCookie(req,"gsc_oauth_proof"),code:url.searchParams.get("code"),denied:url.searchParams.has("error")});
      result=answer.state;
    }catch(error){
      const allowed=["flow-unavailable","flow-expired","state-mismatch","proof-missing","property-forbidden","property-not-found","google-unauthorized","property-check-failed"];
      result=allowed.includes(error.oauthReason)?error.oauthReason:error.status===403?"invalid":"error";
      console.warn("GSC OAuth callback: "+result);
    }
    res.writeHead(303,{...headers,location:"/admin/seo-center?gsc="+result});res.end();return;
  }

  if(["/api/admin/seo/google/status","/api/admin/seo/google/connect","/api/admin/seo/google/disconnect"].includes(url.pathname)){
    const headers={"cache-control":"no-store","x-robots-tag":"noindex, nofollow","referrer-policy":"no-referrer"};
    if(!isAdmin(req)){sendJson(res,401,{message:"Brak dostępu"},headers);return;}
    const action=url.pathname.split("/").pop();
    if(req.method!==(action==="status"?"GET":"POST")){sendJson(res,405,{message:"Niedozwolona metoda"},headers);return;}
    if(action==="status"){sendJson(res,200,searchConsole.authorization(),headers);return;}
    if(SEO_NOINDEX&&!googleOAuth.status().stagingTest){sendJson(res,403,{message:"OAuth zablokowany na stagingu."},headers);return;}
    if(SEO_NOINDEX&&req.headers.host!=="testowy.zarembatech.pl"){sendJson(res,403,{message:"Niedozwolona domena testowa."},headers);return;}
    if(!trustedSeoWrite(req)||!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")){sendJson(res,403,{message:"Niedozwolone źródło żądania."},headers);return;}
    try{
      if(action==="connect"){
        const flow=googleOAuth.begin(getCookie(req,"admin_session"));
        sendJson(res,200,{url:flow.url},{...headers,"set-cookie":"gsc_oauth_proof="+flow.proof+"; HttpOnly; Secure; SameSite=Lax; Path=/api/admin/seo/google/callback; Max-Age=600"});return;
      }
      const result=await googleOAuth.disconnect();
      sendJson(res,200,{...result,authorization:searchConsole.authorization()},headers);
    }catch(error){const status=[400,403,409].includes(error.status)?error.status:500;sendJson(res,status,{message:status===500?"Nie udało się wykonać operacji OAuth.":error.message},headers);}
    return;
  }

  if (url.pathname === "/api/admin/seo/search-console") {
    const headers = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
    if (!isAdmin(req)) { sendJson(res, 401, { message: "Brak dostępu" }, headers); return; }
    if (req.method !== "GET") { sendJson(res, 405, { message: "Niedozwolona metoda" }, { ...headers, allow: "GET" }); return; }
    const days = Number(url.searchParams.get("days") || "28");
    if (![7, 28, 90].includes(days)) { sendJson(res, 400, { message: "Nieprawidłowy okres." }, headers); return; }
    if (SEO_NOINDEX && (!googleOAuth.status().stagingTest || req.headers.host!=="testowy.zarembatech.pl")) { sendJson(res, 200, { configured: false, state: "staging-disabled" }, headers); return; }
    try { sendJson(res, 200, await searchConsole.report(days), headers); }
    catch (error) {
      const message = error.upstreamStatus === 403 ? "Brak dostępu do usługi Google Search Console. Sprawdź uprawnienia konta i włączenie API." : error.upstreamStatus === 429 ? "Limit zapytań Google. Spróbuj później." : "Nie udało się pobrać danych. Sprawdź konfigurację konta i dostępność API.";
      sendJson(res, 502, { message }, headers);
    }
    return;
  }

  if (url.pathname === "/api/seo/landing-pages" && req.method === "GET") {
    const pages = publishedLandingPages(DATA_DIR);
    const slug = url.searchParams.get("slug");
    const headers = { "cache-control": "no-store" };
    if (slug !== null) {
      const page = pages.find(p => p.slug === slug);
      if (!page) { sendJson(res, 404, { message: "Nie znaleziono usługi" }, headers); return; }
      const records = realizations();
      const related = page.related.flatMap(s => { const r = records.find(item => item?.slug === s); return r ? [{ slug:s, title:String(r.title || s) }] : []; });
      sendJson(res, 200, { ...page, related }, headers);
    } else sendJson(res, 200, pages.map(p => ({ slug:p.slug,title:p.title,intro:p.intro,image:p.image,imageAlt:p.imageAlt })), headers);
    return;
  }

  if (url.pathname === "/api/admin/seo/landing-pages") {
    const headers = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
    if (!isAdmin(req)) { sendJson(res, 401, { message: "Brak dostępu" }, headers); return; }
    if (!["GET","POST"].includes(req.method)) { sendJson(res, 405, { message: "Niedozwolona metoda" }, {...headers,allow:"GET, POST"}); return; }
    try {
      const records = realizations();
      const choices = records.filter(r=>typeof r?.slug==="string").map(r=>({slug:r.slug,title:String(r.title||r.slug)}));
      if (req.method === "GET") { sendJson(res,200,{pages:readLandingPages(DATA_DIR),realizations:choices},headers);return; }
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) { sendJson(res,415,{message:"Wymagany JSON"},headers);return; }
      if (!trustedSeoWrite(req)) { sendJson(res,403,{message:"Niedozwolone źródło"},headers);return; }
      const chunks=[];let size=0;
      for await (const chunk of req) { size+=chunk.length;if(size<=65536)chunks.push(chunk); }
      if(size>65536){sendJson(res,413,{message:"Zbyt duże żądanie"},headers);return;}
      let input;
      try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{sendJson(res,400,{message:"Nieprawidłowy JSON"},headers);return;}
      sendJson(res,200,{pages:saveLandingPage(DATA_DIR,input,choices.map(r=>r.slug)),realizations:choices},headers);
    }catch(error){const status=[400,409].includes(error.status)?error.status:500;sendJson(res,status,{message:status===500?"Nie udało się odczytać lub zapisać podstron.":error.message},headers);}
    return;
  }

  if(url.pathname==="/api/seo/knowledge"&&req.method==="GET"){
    const articles=publicKnowledge(DATA_DIR),slug=url.searchParams.get("slug"),headers={"cache-control":"no-store"};
    if(slug!==null){const article=articles.find(a=>a.slug===slug);if(!article){sendJson(res,404,{message:"Nie znaleziono poradnika"},headers);return;}sendJson(res,200,{...article,links:article.links.filter(l=>knowledgeLinks().includes(l))},headers);}
    else sendJson(res,200,articles.map(({body,faq,links,...summary})=>summary),headers);
    return;
  }
  if(url.pathname==="/api/admin/seo/knowledge"){
    const headers={"cache-control":"no-store","x-robots-tag":"noindex, nofollow"};
    if(!isAdmin(req)){sendJson(res,401,{message:"Brak dostępu"},headers);return;}
    if(!["GET","POST"].includes(req.method)){sendJson(res,405,{message:"Niedozwolona metoda"},{...headers,allow:"GET, POST"});return;}
    try{
      const reviewed=aiAutomation.status().drafts.filter(d=>d.status==="reviewed").map(({id,title,metaTitle,description,body,faq,links})=>({id,title,metaTitle,description,body,faq,links,status:"reviewed"}));
      const allowedLinks=knowledgeLinks();
      const response=articles=>({articles,reviewed,categories,allowedLinks});
      if(req.method==="GET"){sendJson(res,200,response(readKnowledge(DATA_DIR)),headers);return;}
      if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")){sendJson(res,415,{message:"Wymagany JSON"},headers);return;}
      if(!trustedSeoWrite(req)){sendJson(res,403,{message:"Niedozwolone źródło"},headers);return;}
      const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size<=65536)chunks.push(chunk);}
      if(size>65536){sendJson(res,413,{message:"Zbyt duże żądanie"},headers);return;}
      let input;try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{sendJson(res,400,{message:"Nieprawidłowy JSON"},headers);return;}
      sendJson(res,200,response(saveKnowledge(DATA_DIR,input,{reviewed,allowedLinks})),headers);
    }catch(error){const status=[400,409].includes(error.status)?error.status:500;sendJson(res,status,{message:status===500?"Błąd bazy wiedzy.":error.message},headers);}
    return;
  }

  if (url.pathname === "/api/admin/seo/ai-automation") {
    const headers = {"cache-control":"no-store","x-robots-tag":"noindex, nofollow"};
    if (!isAdmin(req)) { sendJson(res,401,{message:"Brak dostępu"},headers);return; }
    if (!["GET","POST"].includes(req.method)) {sendJson(res,405,{message:"Niedozwolona metoda"},{...headers,allow:"GET, POST"});return;}
    try {
      if(req.method==="GET"){sendJson(res,200,aiAutomation.status(),headers);return;}
      if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")){sendJson(res,415,{message:"Wymagany JSON"},headers);return;}
      if(!trustedSeoWrite(req)){sendJson(res,403,{message:"Niedozwolone źródło"},headers);return;}
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size<=65536)chunks.push(chunk);}
      if(size>65536){sendJson(res,413,{message:"Zbyt duże żądanie"},headers);return;}
      let input;try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{sendJson(res,400,{message:"Nieprawidłowy JSON"},headers);return;}
      if(input?.action==="enabled"){sendJson(res,200,aiAutomation.setEnabled(input.enabled),headers);return;}
      if(input?.action==="topic"){sendJson(res,200,aiAutomation.addTopic(input.title,input.keywords),headers);return;}
      if(input?.action==="review"){sendJson(res,200,aiAutomation.review(input.id,input.decision,input.edited),headers);return;}
      if(input?.action==="plan"){if(SEO_NOINDEX&&googleOAuth.status().stagingTest&&req.headers.host!=="testowy.zarembatech.pl"){sendJson(res,403,{message:"Niedozwolona domena testowa."},headers);return;}sendJson(res,200,{...aiAutomation.status(),plan:await aiAutomation.plan()},headers);return;}
      if(input?.action==="run"){if(SEO_NOINDEX&&req.headers.host!=="testowy.zarembatech.pl"&&aiAutomation.status().stagingTest){sendJson(res,403,{message:"Niedozwolona domena testowa."},headers);return;}const result=await aiAutomation.run();sendJson(res,200,{...aiAutomation.status(),result},headers);return;}
      sendJson(res,400,{message:"Nieznana operacja"},headers);
    }catch(error){const status=[400,404,409].includes(error.status)?error.status:500;sendJson(res,status,{message:status===500?"Błąd modułu AI SEO.":error.message},headers);}
    return;
  }

  if(url.pathname==="/api/admin/seo/page-metadata"){
    const headers={"cache-control":"no-store","x-robots-tag":"noindex, nofollow"};
    if(!isAdmin(req)){sendJson(res,401,{message:"Brak dostępu"},headers);return;}
    if(req.method!=="POST"){sendJson(res,405,{message:"Niedozwolona metoda"},headers);return;}
    if(!trustedSeoWrite(req)||!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")){sendJson(res,403,{message:"Niedozwolone źródło lub format."},headers);return;}
    if(SEO_NOINDEX&&googleOAuth.status().stagingTest&&req.headers.host!=="testowy.zarembatech.pl"){sendJson(res,403,{message:"Niedozwolona domena testowa."},headers);return;}
    try{
      const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size<=8192)chunks.push(chunk);}
      if(size>8192){sendJson(res,413,{message:"Zbyt duże żądanie"},headers);return;}
      let input;try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{sendJson(res,400,{message:"Nieprawidłowy JSON"},headers);return;}
      if(input?.action==="apply"){
        const result=applyPageMetadata({route:input.path,expected:input.expected,value:input.value,confirmed:input.confirmed,current:currentEditableMeta,save:saveEditableMeta});
        sendJson(res,200,result,headers);return;
      }
      if(input?.action==="list"){
        const pages=buildSeoAudit().pages.filter(p=>currentEditableMeta(p.path));
        let gsc={state:SEO_NOINDEX?"staging-disabled":"not-configured"},paired={state:gsc.state,rows:[]};
        if(!SEO_NOINDEX||googleOAuth.status().stagingTest){
          try{gsc=await searchConsole.report(28);paired=await searchConsole.queryPages();}catch{paired={state:"unavailable",rows:[]};}
        }
        sendJson(res,200,{gscState:paired.state,startDate:gsc.startDate||null,endDate:gsc.endDate||null,pages:pageOpportunities({pages,paired,gsc,origin:SITE_ORIGIN})},headers);return;
      }
      sendJson(res,400,{message:"Nieznana operacja"},headers);
    }catch(error){const status=[400,404,409].includes(error.status)?error.status:500;sendJson(res,status,{message:status===500?"Nie udało się odczytać lub zapisać metadanych.":error.message},headers);}
    return;
  }
  if(["/api/admin/seo/indexnow","/api/admin/seo/health","/api/admin/seo/optimizer"].includes(url.pathname)){
    const headers={"cache-control":"no-store","x-robots-tag":"noindex, nofollow"};
    if(!isAdmin(req)){sendJson(res,401,{message:"Brak dostępu"},headers);return;}
    if(!["GET","POST"].includes(req.method)){sendJson(res,405,{message:"Niedozwolona metoda"},{...headers,allow:"GET, POST"});return;}
    const indexing=url.pathname.endsWith("/indexnow"),optimizing=url.pathname.endsWith("/optimizer"),module=indexing?indexNow:optimizing?contentOptimizer:seoMonitor;
    try{
      if(req.method==="GET"){sendJson(res,200,module.status(),headers);return;}
      if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")){sendJson(res,415,{message:"Wymagany JSON"},headers);return;}
      if(!trustedSeoWrite(req)){sendJson(res,403,{message:"Niedozwolone źródło"},headers);return;}
      const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size<=2048)chunks.push(chunk);}
      if(size>2048){sendJson(res,413,{message:"Zbyt duże żądanie"},headers);return;}
      let input;try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{sendJson(res,400,{message:"Nieprawidłowy JSON"},headers);return;}
      if(!["run","initial"].includes(input?.action)||(!indexing&&input.action==="initial")){sendJson(res,400,{message:"Nieznana operacja"},headers);return;}
      if(optimizing&&SEO_NOINDEX&&googleOAuth.status().stagingTest&&req.headers.host!=="testowy.zarembatech.pl"){sendJson(res,403,{message:"Niedozwolona domena testowa."},headers);return;}
      const result=indexing?await indexNow.tick({initial:input.action==="initial"}):await module.run();
      sendJson(res,200,{...module.status(),result},headers);
    }catch{sendJson(res,500,{message:"Nie udało się wykonać zadania SEO."},headers);}
    return;
  }

  if(url.pathname==="/api/admin/seo/overview"){
    const headers={"cache-control":"no-store","x-robots-tag":"noindex, nofollow"};
    if(!isAdmin(req)){sendJson(res,401,{message:"Brak dostępu"},headers);return;}
    if(req.method!=="GET"){sendJson(res,405,{message:"Niedozwolona metoda"},{...headers,allow:"GET"});return;}
    const safe=fn=>{try{return fn();}catch{return {error:true};}};
    sendJson(res,200,{
      ai:safe(()=>{const a=aiAutomation.status();return {ready:a.ready,enabled:a.config.enabled,waiting:a.drafts.filter(d=>d.status==="draft").length,last:a.attempts[0]?.state||null};}),
      knowledge:safe(()=>({public:publicKnowledge(DATA_DIR).length,drafts:readKnowledge(DATA_DIR).filter(a=>a.status==="draft").length})),
      indexnow:safe(()=>{const a=indexNow.status();return {ready:a.ready,queued:a.queue.length,last:a.history[0]?.state||null};}),
      monitor:safe(()=>{const a=seoMonitor.status();return {enabled:a.enabled,last:a.reports[0]?.at||null};}),
      optimizer:safe(()=>{const a=contentOptimizer.status();return {last:a.reports[0]?.at||null,recommendations:a.reports[0]?.recommendations.length||0};}),
      gsc:{configured:(!SEO_NOINDEX||googleOAuth.status().stagingTest)&&searchConsole.status().configured},staging:SEO_NOINDEX
    },headers);return;
  }

  if (url.pathname === "/api/admin/seo/audit") {
    const headers = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
    if (!isAdmin(req)) { sendJson(res, 401, { message: "Brak dostępu" }, headers); return; }
    if (req.method !== "GET") { sendJson(res, 405, { message: "Niedozwolona metoda" }, { ...headers, allow: "GET" }); return; }
    try { sendJson(res, 200, buildSeoAudit(), headers); }
    catch { sendJson(res, 500, { message: "Nie udało się przeprowadzić audytu SEO." }, headers); }
    return;
  }

  if (url.pathname === "/api/admin/session" && req.method === "GET") {
    sendJson(res, 200, { authenticated: isAdmin(req) });
    return;
  }

  if (url.pathname === "/api/admin/login" && req.method === "POST") {
    let body = {};
    try {
      const raw=await readBody(req,8192);
      if(raw===null){sendJson(res,413,{message:"Zbyt duże żądanie"});return;}
      body = JSON.parse(raw.toString("utf8") || "{}");
      if(!body||typeof body!=="object"||Array.isArray(body))throw Error("Invalid login payload");
    } catch {
      sendJson(res, 400, { message: "Nieprawidłowe dane logowania" });
      return;
    }
    if (!ADMIN_LOGIN || !ADMIN_PASSWORD || !SESSION_SECRET || body.login !== ADMIN_LOGIN || body.password !== ADMIN_PASSWORD) {
      sendJson(res, 401, { message: "Nieprawidłowy login lub hasło" });
      return;
    }
    const expires = String(Date.now() + 8 * 60 * 60 * 1000);
    sendJson(res, 200, { authenticated: true }, { "set-cookie": `admin_session=${expires}.${sign(expires)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800; Secure` });
    return;
  }

  if (url.pathname === "/api/admin/logout" && req.method === "POST") {
    if(isAdmin(req))googleOAuth.cancel(getCookie(req,"admin_session"));
    sendJson(res, 200, { authenticated: false }, { "set-cookie": "admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0; Secure" });
    return;
  }

  if (url.pathname === "/api/admin/services" && req.method === "PUT") {
    if (!isAdmin(req)) {
      sendJson(res, 401, { message: "Brak dostępu" });
      return;
    }
    try {
      const data = JSON.parse((await readBody(req,8*1024*1024)).toString("utf8"));
      if (!validServices(data)) throw new Error("invalid");
      writeJsonFile(SERVICES_FILE, data);
      sendJson(res, 200, data);
    } catch {
      sendJson(res, 400, { message: "Nieprawidłowe dane usług" });
    }
    return;
  }

  if (url.pathname.startsWith("/mw/")) {
    const apiPath = url.pathname.replace(/^\/mw/, "/api") + url.search;
    const target = new URL(MW_BASE + apiPath);
    const body = await readBody(req);
    const headers = {};
    if (req.headers.authorization) headers.authorization = req.headers.authorization;
    if (req.headers["content-type"]) headers["content-type"] = req.headers["content-type"];

    const proxy = https.request(
      target,
      { method: req.method, headers: { ...headers, host: target.host, origin: MW_BASE } },
      (mwRes) => {
        res.writeHead(mwRes.statusCode || 502, { "content-type": mwRes.headers["content-type"] || "application/json" });
        mwRes.pipe(res);
      },
    );
    proxy.on("error", () => res.writeHead(502).end(JSON.stringify({ message: "Błąd połączenia z API" })));
    if (body.length) proxy.write(body);
    proxy.end();
    return;
  }

  serveStatic(req, res);
});

server.listen(PORT, () => {
  aiAutomation.start();
  indexNow.start();
  seoMonitor.start();
  console.log(`Serwer produkcyjny: http://localhost:${PORT}  (proxy /mw -> ${MW_BASE}/api)`);
});
