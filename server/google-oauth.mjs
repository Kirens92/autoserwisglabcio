import fs from "node:fs";
import path from "node:path";
import {randomBytes,createHash,createCipheriv,createDecipheriv,timingSafeEqual} from "node:crypto";

export const GSC_SCOPE="https://www.googleapis.com/auth/webmasters.readonly";
export const GSC_CALLBACK="https://autoserwisglabcio.pl/api/admin/seo/google/callback";
export const GSC_STAGING_CALLBACK="https://testowy.zarembatech.pl/api/admin/seo/google/callback";
const tokenUrl="https://oauth2.googleapis.com/token",revokeUrl="https://oauth2.googleapis.com/revoke";
const random=()=>randomBytes(32).toString("base64url");
const digest=s=>createHash("sha256").update(s).digest("base64url");
const equal=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length===b.length&&/^[A-Za-z0-9_-]+$/.test(a)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const properties=["sc-domain:autoserwisglabcio.pl","https://autoserwisglabcio.pl/"];
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export function createGoogleOAuth({dir,env=process.env,request=globalThis.fetch,now=Date.now,staging=false}){
 const property=env.GSC_PROPERTY||properties[0],file=path.join(dir,"seo-google-oauth.enc.json");
 const clientId=env.GSC_OAUTH_CLIENT_ID||"",secret=env.GSC_OAUTH_CLIENT_SECRET||"",redirect=env.GSC_OAUTH_REDIRECT_URI||GSC_CALLBACK;
 const keyHex=env.GSC_OAUTH_ENCRYPTION_KEY||"";
 const stagingTest=staging&&env.GSC_OAUTH_STAGING_TEST==="1"&&redirect===GSC_STAGING_CALLBACK&&!env.GSC_SERVICE_ACCOUNT_JSON_B64;
 const permitted=staging?stagingTest:env.GSC_OAUTH_STAGING_TEST!=="1"&&redirect===GSC_CALLBACK;
 const ready=permitted&&clientId.endsWith(".apps.googleusercontent.com")&&Boolean(secret)&&/^[0-9a-f]{64}$/i.test(keyHex)&&properties.includes(property);
 const key=ready?Buffer.from(keyHex,"hex"):null;
 const aad=Buffer.from("glabcio-gsc-oauth-v1:"+clientId+":"+property+(staging?":staging":""));
 let pending=null,access=null,refreshing=null,mutating=false,revision=0;
 function stored(){return fs.existsSync(file);}
 function read(){
  if(!ready||!stored())return null;
  const box=JSON.parse(fs.readFileSync(file,"utf8"));
  if(box.version!==1)throw Error("Invalid OAuth store");
  const decipher=createDecipheriv("aes-256-gcm",key,Buffer.from(box.iv,"base64url"));
  decipher.setAAD(aad);decipher.setAuthTag(Buffer.from(box.tag,"base64url"));
  const value=JSON.parse(Buffer.concat([decipher.update(Buffer.from(box.data,"base64url")),decipher.final()]).toString("utf8"));
  if(typeof value.refreshToken!=="string"||!value.refreshToken||typeof value.connectedAt!=="string")throw Error("Invalid OAuth token");
  return value;
 }
 function write(value){
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);cipher.setAAD(aad);
  const data=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);
  const box={version:1,iv:iv.toString("base64url"),tag:cipher.getAuthTag().toString("base64url"),data:data.toString("base64url")};
  fs.mkdirSync(dir,{recursive:true});const tmp=file+"."+random()+".tmp";
  try{fs.writeFileSync(tmp,JSON.stringify(box),{flag:"wx",mode:0o600});fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
 }
 function status(){
  let value=null,storageError=false;
  if(ready){try{value=read();}catch{storageError=true;}}
  return {ready,staging,stagingTest,property,connected:Boolean(value),stored:stored(),storageError,reauthorize:Boolean(value?.reauthorize),connectedAt:value?.connectedAt||null,revision};
 }
 function begin(session){
  if(!ready)throw fail("OAuth nie jest skonfigurowany lub jest zablokowany.",409);
  if(stored()||mutating)throw fail("Najpierw rozłącz istniejące konto.",409);
  const state=random(),proof=random(),verifier=randomBytes(48).toString("base64url");
  const expiry=Number(session.split(".")[0]);if(!Number.isFinite(expiry)||expiry<=now())throw fail("Sesja wygasła.",403);
  pending={state,proofHash:digest(proof),verifier,expires:Math.min(now()+10*60000,expiry),sessionHash:digest(session)};
  const url=new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search=new URLSearchParams({client_id:clientId,redirect_uri:redirect,response_type:"code",scope:GSC_SCOPE,access_type:"offline",prompt:"consent",state,code_challenge:digest(verifier),code_challenge_method:"S256"}).toString();
  return {url:url.href,proof};
 }
 function cancel(session){if(pending&&equal(pending.sessionHash,digest(session)))pending=null;}
 async function exchange(params){
  const response=await request(tokenUrl,{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId,client_secret:secret,...params})});
  if(!response.ok){let invalid=false;try{invalid=(await response.json()).error==="invalid_grant";}catch{}throw Object.assign(Error("OAuth token exchange failed"),{invalidGrant:invalid});}
  const value=await response.json();
  if(typeof value.access_token!=="string"||!value.access_token||!Number.isFinite(value.expires_in)||value.expires_in<=0||typeof value.token_type!=="string"||value.token_type.toLowerCase()!=="bearer")throw Error("Invalid OAuth response");
  if(value.scope!==undefined&&(typeof value.scope!=="string"||value.scope.trim()!==GSC_SCOPE))throw Error("Unexpected OAuth scope");
  return value;
 }
 const cacheToken=v=>({value:v.access_token,expires:now()+Math.min(v.expires_in,3600)*1000});
 async function complete({state,proof,code,denied=false}){
  const diagnostic=(reason)=>Object.assign(fail("Nieprawidłowa lub wygasła autoryzacja.",403),{oauthReason:reason});
  if(!ready||mutating)throw diagnostic("flow-unavailable");
  if(!pending||pending.expires<now())throw diagnostic("flow-expired");
  if(!equal(state,pending.state))throw diagnostic("state-mismatch");
  if(!proof||!equal(digest(proof),pending.proofHash))throw diagnostic("proof-missing");
  const flow=pending;pending=null;
  if(denied)return {state:"denied"};
  if(typeof code!=="string"||!code||code.length>4096||stored())throw fail("Nieprawidłowa autoryzacja.");
  mutating=true;
  try{
   const v=await exchange({grant_type:"authorization_code",code,redirect_uri:redirect,code_verifier:flow.verifier});
   if(typeof v.refresh_token!=="string"||!v.refresh_token||v.scope!==GSC_SCOPE)throw Error("Missing offline permission");
   const check=await request("https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(property),{redirect:"error",signal:AbortSignal.timeout(12000),headers:{authorization:"Bearer "+v.access_token}});
   if(!check.ok)throw Object.assign(fail("Nie udało się potwierdzić właściwości warsztatu.",403),{oauthReason:check.status===403?"property-forbidden":check.status===404?"property-not-found":check.status===401?"google-unauthorized":"property-check-failed"});
   const site=await check.json();
   if(site.siteUrl!==property||!["siteOwner","siteFullUser","siteRestrictedUser"].includes(site.permissionLevel))throw Object.assign(fail("Brak dostępu do właściwości warsztatu.",403),{oauthReason:"property-forbidden"});
   write({refreshToken:v.refresh_token,connectedAt:new Date(now()).toISOString(),reauthorize:false});access=cacheToken(v);revision++;return {state:"connected"};
  }finally{mutating=false;}
 }
 async function getToken(){
  if(!ready||mutating)throw Error("OAuth unavailable");
  if(access&&access.expires>now()+60000)return access.value;
  if(refreshing)return refreshing;
  const saved=read();if(!saved||saved.reauthorize)throw Error("OAuth reauthorization required");
  const generation=revision;
  refreshing=(async()=>{
   try{
    const v=await exchange({grant_type:"refresh_token",refresh_token:saved.refreshToken});
    if(revision!==generation||mutating)throw Error("OAuth connection changed");
    if(typeof v.refresh_token==="string"&&v.refresh_token&&v.refresh_token!==saved.refreshToken)write({...saved,refreshToken:v.refresh_token});
    access=cacheToken(v);return access.value;
   }catch(e){if(e.invalidGrant&&revision===generation&&!mutating){write({...saved,reauthorize:true});access=null;revision++;}throw e;}
  })();
  try{return await refreshing;}finally{refreshing=null;}
 }
 async function disconnect(){
  if(!ready||mutating)throw fail("OAuth niedostępny.",409);
  mutating=true;pending=null;revision++;access=null;
  try{
   if(refreshing){try{await refreshing;}catch{}}
   const value=read();if(!value)return {state:"disconnected",revoked:true};
   let revoked=false;
   try{const response=await request(revokeUrl,{method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({token:value.refreshToken})});revoked=response.ok;}catch{}
   fs.unlinkSync(file);return {state:"disconnected",revoked};
  }finally{mutating=false;}
 }
 return {status,begin,cancel,complete,getToken,invalidate:()=>{access=null;},disconnect};
}
