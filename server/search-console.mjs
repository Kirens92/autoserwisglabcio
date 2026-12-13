import { createSign } from "node:crypto";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const allowedProperties = ["sc-domain:autoserwisglabcio.pl", "https://autoserwisglabcio.pl/"];
const periods = [7, 28, 90];

export function createSearchConsole({ env = process.env, request = globalThis.fetch, now = Date.now, oauth = null } = {}) {
  let token = null;
  let tokenPending = null;
  const cache = new Map();
  const pending = new Map();
  const property = env.GSC_PROPERTY || allowedProperties[0];
  const serviceConfigured = Boolean(env.GSC_SERVICE_ACCOUNT_JSON_B64 && allowedProperties.includes(property));
  const oauthState=()=>oauth?.status();
  const mode=()=>oauthState()?.stored?"oauth":serviceConfigured?"service-account":"none";
  const status = () => {const a=oauthState();return {configured:a?.stored?Boolean(a.ready&&a.connected&&!a.reauthorize&&!a.storageError):serviceConfigured,property:allowedProperties.includes(property)?property:null};};
  let generation="";
  function synchronize(){
    const a=oauthState(),next=mode()+":"+(a?.revision||0)+":"+(a?.reauthorize||false);
    if(next!==generation){generation=next;cache.clear();pending.clear();pairedCache=null;pairedPending=null;token=null;tokenPending=null;}
    return generation;
  }
  async function getToken() {
    if(mode()==="oauth")return oauth.getToken();
    if (token && token.expires > now() + 60000) return token.value;
    if (tokenPending) return tokenPending;
    tokenPending = (async () => {
      const account = JSON.parse(Buffer.from(env.GSC_SERVICE_ACCOUNT_JSON_B64, "base64").toString("utf8"));
      if (account.type !== "service_account" || typeof account.client_email !== "string" || typeof account.private_key !== "string") throw new Error("Invalid credentials");
      const time = Math.floor(now() / 1000);
      const encode = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
      const unsigned = encode({ alg: "RS256", typ: "JWT" }) + "." + encode({ iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat: time, exp: time + 3600 });
      const signature = createSign("RSA-SHA256").update(unsigned).end().sign(account.private_key, "base64url");
      const response = await request(TOKEN_URL, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10000), headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: unsigned + "." + signature }) });
      if (!response.ok) throw new Error("Token authorization failed");
      const value = await response.json();
      if (typeof value.access_token !== "string" || !Number.isFinite(value.expires_in) || value.expires_in <= 0) throw new Error("Invalid token");
      token = { value: value.access_token, expires: now() + Math.min(value.expires_in, 3600) * 1000 };
      return token.value;
    })();
    try { return await tokenPending; } finally { tokenPending = null; }
  }
  async function query(access, startDate, endDate, dimensions, rowLimit) {
    const response = await request("https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(property) + "/searchAnalytics/query", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
      headers: { authorization: "Bearer " + access, "content-type": "application/json" },
      body: JSON.stringify({ startDate, endDate, dimensions, rowLimit, type: "web", dataState: "final" })
    });
    if (response.status === 401) {token = null;oauth?.invalidate();}
    if (!response.ok) { const error = new Error("Search Console query failed"); error.upstreamStatus = response.status; throw error; }
    const result = await response.json();
    if (result.rows !== undefined && !Array.isArray(result.rows)) throw new Error("Invalid report");
    return (result.rows || []).map(row => {
      const metric = key => { if (!Number.isFinite(row[key]) || row[key] < 0) throw new Error("Invalid metric"); return row[key]; };
      return { key: typeof row.keys?.[0] === "string" ? row.keys[0] : "", ...(dimensions.length===2?{page:typeof row.keys?.[1]==="string"?row.keys[1]:""}:{}), clicks: metric("clicks"), impressions: metric("impressions"), ctr: metric("ctr"), position: metric("position") };
    });
  }
  async function report(days, previous = false) {
    if (!periods.includes(days)||typeof previous!=="boolean") throw new RangeError("Invalid period");
    const cacheKey=previous?"previous:"+days:days;
    const epoch=synchronize();
    if (!status().configured) return { ...status(), state: "not-configured" };
    const existing = cache.get(cacheKey);
    if (existing && existing.until > now()) return existing.value;
    if (pending.has(cacheKey)) return pending.get(cacheKey);
    const task = (async () => {
      const current = new Date(now());
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(current);
      const part = key => Number(parts.find(p => p.type === key).value);
      const midnight = Date.UTC(part("year"), part("month") - 1, part("day"));
      const day = offset => new Date(midnight - offset * 86400000).toISOString().slice(0, 10);
      const offset=previous?days:0;
      const endDate = day(3+offset), startDate = day(days+2+offset);
      const access = await getToken();
      const [totals, daily, queries, pages] = await Promise.all([
        query(access, startDate, endDate, [], 1),
        query(access, startDate, endDate, ["date"], days),
        query(access, startDate, endDate, ["query"], 50),
        query(access, startDate, endDate, ["page"], 50)
      ]);
      const value = { ...status(), state: "ready", startDate, endDate, fetchedAt: new Date(now()).toISOString(), totals: totals[0] || null, daily, queries, pages };
      if(synchronize()!==epoch)throw Error("Authorization changed");
      cache.set(cacheKey, { value, until: now() + 15 * 60000 });
      return value;
    })();
    pending.set(cacheKey, task);
    try { return await task; } finally { if(pending.get(cacheKey)===task)pending.delete(cacheKey); }
  }
  let pairedCache=null, pairedPending=null;
  async function queryPages(){
    const epoch=synchronize();
    if(!status().configured)return {...status(),state:"not-configured",rows:[]};
    if(pairedCache&&pairedCache.until>now())return pairedCache.value;
    if(pairedPending)return pairedPending;
    const task=(async()=>{
      const base=await report(28);
      const access=await getToken();
      const rows=await query(access,base.startDate,base.endDate,["query","page"],1000);
      const value={state:"ready",startDate:base.startDate,endDate:base.endDate,rows};
      if(synchronize()!==epoch)throw Error("Authorization changed");
      pairedCache={value,until:now()+15*60000};return value;
    })();
    pairedPending=task;
    try{return await task;}finally{if(pairedPending===task)pairedPending=null;}
  }
  return { status, report, queryPages, authorization:()=>({mode:mode(),serviceAccount:serviceConfigured,oauth:oauthState()||null}) };
}
