import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
export function checkConfig(env=process.env,mode="staging"){
 const results=[];
 const add=(name,ok,detail)=>results.push({name,ok,detail});
 if(!["staging","production"].includes(mode))throw Error("Invalid environment mode");
 const staging=mode==="staging";
 add("SEO_NOINDEX",staging?env.SEO_NOINDEX==="1":env.SEO_NOINDEX!=="1",staging?"Staging musi blokować indeksowanie.":"Produkcja nie powinna blokować całej witryny.");
 add("ADMIN_LOGIN",Boolean(env.ADMIN_LOGIN),"Wymagany login administratora.");
 add("ADMIN_PASSWORD",typeof env.ADMIN_PASSWORD==="string"&&env.ADMIN_PASSWORD.length>=12,"Hasło co najmniej 12 znaków.");
 add("SESSION_SECRET",typeof env.SESSION_SECRET==="string"&&env.SESSION_SECRET.length>=32,"Losowy sekret co najmniej 32 znaki.");
 const dir=path.resolve(env.DATA_DIR||"data");
 let writable=false;try{fs.accessSync(dir,fs.constants.R_OK|fs.constants.W_OK);writable=fs.statSync(dir).isDirectory();}catch{}
 add("DATA_DIR",writable,"Katalog musi istnieć i być zapisywalny; trwały wolumen sprawdź ręcznie.");
 add("SEO_FLAGS",["SEO_NOINDEX","AI_SEO_RUN","AI_SEO_STAGING_TEST","AI_SEO_FREE_TIER_CONFIRMED","GSC_OAUTH_STAGING_TEST","INDEXNOW_ENABLED","SEO_MONITOR_ENABLED"].every(k=>env[k]===undefined||env[k]===""||["0","1"].includes(env[k])),"Flagi muszą mieć wartość 0 lub 1.");
 if(staging){
  add("SEO_MONITOR_ENABLED",env.SEO_MONITOR_ENABLED!=="1","Harmonogram monitoringu wyłączony na stagingu.");
  const aiTest=env.AI_SEO_STAGING_TEST==="1";
  add("AI_SEO_RUN",aiTest?(env.AI_SEO_RUN==="0"&&env.AI_SEO_FREE_TIER_CONFIRMED==="1"&&Boolean(env.AI_SEO_GEMINI_KEY)&&env.GSC_OAUTH_STAGING_TEST==="1"&&env.INDEXNOW_ENABLED!=="1"&&env.SEO_MONITOR_ENABLED!=="1"):env.AI_SEO_RUN!=="1"&&!env.AI_SEO_GEMINI_KEY,"Kontrolowany test: odrębny klucz Free Tier, tylko ręcznie, bez harmonogramu.");
  add("INDEXNOW_ENABLED",env.INDEXNOW_ENABLED!=="1"&&!env.INDEXNOW_KEY,"Bez klucza i wysyłki IndexNow.");
  add("GSC_SERVICE_ACCOUNT_JSON_B64",!env.GSC_SERVICE_ACCOUNT_JSON_B64,"Nie kopiuj danych dostępowych Google.");
  add("GOOGLE_PLACES_API_KEY",!env.GOOGLE_PLACES_API_KEY,"Nie kopiuj klucza Google Places.");
  const oauthTest=env.GSC_OAUTH_STAGING_TEST==="1";
  const oauthEmpty=!env.GSC_OAUTH_CLIENT_ID&&!env.GSC_OAUTH_CLIENT_SECRET&&!env.GSC_OAUTH_ENCRYPTION_KEY&&!env.GSC_OAUTH_REDIRECT_URI;
  add("GSC_OAUTH",oauthTest?(String(env.GSC_OAUTH_CLIENT_ID||"").endsWith(".apps.googleusercontent.com")&&Boolean(env.GSC_OAUTH_CLIENT_SECRET)&&/^[0-9a-f]{64}$/i.test(env.GSC_OAUTH_ENCRYPTION_KEY||"")&&env.GSC_OAUTH_REDIRECT_URI==="https://testowy.zarembatech.pl/api/admin/seo/google/callback"&&!env.GSC_SERVICE_ACCOUNT_JSON_B64&&["sc-domain:autoserwisglabcio.pl","https://autoserwisglabcio.pl/"].includes(env.GSC_PROPERTY||"sc-domain:autoserwisglabcio.pl")):oauthEmpty,"Domyślnie OAuth wyłączony; kontrolowany test wymaga odrębnego klienta i klucza staging.");
 }else{
  const required=[["site-content.json",v=>v&&typeof v==="object"&&!Array.isArray(v)&&typeof v.seo?.title==="string"&&v.seo.title.trim()&&typeof v.seo?.description==="string"&&v.seo.description.trim()&&v.seo.robots==="index, follow"],["services.json",Array.isArray],["realizations.json",Array.isArray]];
  const cmsOk=required.every(([name,validate])=>{try{return Boolean(validate(JSON.parse(fs.readFileSync(path.join(dir,name),"utf8"))));}catch{return false;}});
  add("CMS_DATA",cmsOk,"Sprawdź istniejące pliki CMS i indeksowanie strony głównej; nie nadpisuj danych domyślnymi.");
  add("AI_SEO_STAGING_TEST",env.AI_SEO_STAGING_TEST!=="1","Flaga testowa musi być wyłączona na produkcji.");
  add("AI_SEO_RUN",env.AI_SEO_RUN!=="1"||(env.AI_SEO_FREE_TIER_CONFIRMED==="1"&&Boolean(env.AI_SEO_GEMINI_KEY)),"Wymagana ręczna weryfikacja Free Tier; brak płatnego fallbacku.");
  add("INDEXNOW_ENABLED",env.INDEXNOW_ENABLED!=="1"||/^[A-Za-z0-9-]{8,128}$/.test(env.INDEXNOW_KEY||""),"Wymagany poprawny klucz, jeśli integracja włączona.");
  let gscOk=true;if(env.GSC_SERVICE_ACCOUNT_JSON_B64){try{const key=JSON.parse(Buffer.from(env.GSC_SERVICE_ACCOUNT_JSON_B64,"base64").toString("utf8"));gscOk=key.type==="service_account"&&typeof key.client_email==="string"&&typeof key.private_key==="string"&&["sc-domain:autoserwisglabcio.pl","https://autoserwisglabcio.pl/"].includes(env.GSC_PROPERTY||"sc-domain:autoserwisglabcio.pl");}catch{gscOk=false;}}
  add("GSC",gscOk,"Sprawdzenie formatu klucza i właściwości, nie dostępu do Google.");
  const oauthSet=Boolean(env.GSC_OAUTH_CLIENT_ID||env.GSC_OAUTH_CLIENT_SECRET||env.GSC_OAUTH_ENCRYPTION_KEY||env.GSC_OAUTH_REDIRECT_URI);
  add("GSC_OAUTH_STAGING_TEST",env.GSC_OAUTH_STAGING_TEST!=="1","Flaga testowa musi być wyłączona na produkcji.");
  add("GSC_OAUTH",!oauthSet||(String(env.GSC_OAUTH_CLIENT_ID||"").endsWith(".apps.googleusercontent.com")&&Boolean(env.GSC_OAUTH_CLIENT_SECRET)&&/^[0-9a-f]{64}$/i.test(env.GSC_OAUTH_ENCRYPTION_KEY||"")&&(!env.GSC_OAUTH_REDIRECT_URI||env.GSC_OAUTH_REDIRECT_URI==="https://autoserwisglabcio.pl/api/admin/seo/google/callback")&&["sc-domain:autoserwisglabcio.pl","https://autoserwisglabcio.pl/"].includes(env.GSC_PROPERTY||"sc-domain:autoserwisglabcio.pl")),"Kompletna konfiguracja klienta OAuth i szyfrowania; nie potwierdza dostępu do Google.");
 }
 return results;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
const mode=process.argv[2]||"staging";
if(!["staging","production"].includes(mode)){console.error("Use staging or production");process.exitCode=1;}
else{const results=checkConfig(process.env,mode);for(const row of results)console.log((row.ok?"OK":"FAIL")+" "+row.name+" — "+row.detail);if(results.some(r=>!r.ok))process.exitCode=1;}

}
