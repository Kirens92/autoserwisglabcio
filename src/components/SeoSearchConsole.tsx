import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";

type Authorization = {mode:"oauth"|"service-account"|"none";serviceAccount:boolean;oauth:{ready:boolean;staging:boolean;stagingTest:boolean;property:string;connected:boolean;stored:boolean;storageError:boolean;reauthorize:boolean;connectedAt:string|null}|null};
type Metric = { key: string; clicks: number; impressions: number; ctr: number; position: number };
type Report = { configured: boolean; property?: string; state: "ready" | "not-configured" | "staging-disabled"; startDate?: string; endDate?: string; fetchedAt?: string; totals?: Metric | null; daily?: Metric[]; queries?: Metric[]; pages?: Metric[] };
const panel = "border border-white/10 bg-[#0b0c0b] p-5";
const action = "inline-flex items-center gap-2 border border-[#dca92c]/30 px-4 py-2 text-sm font-bold text-[#e0ad31] hover:bg-[#dca92c]/10 disabled:opacity-40";
const number = (v: number, decimals = 0) => v.toLocaleString("pl-PL", { maximumFractionDigits: decimals });
const percent = (v: number) => number(v * 100, 2) + "%";

function ReportTable({ title, rows }: { title: string; rows: Metric[] }) {
  return <section className={panel}><h3 className="mb-3 text-lg font-bold">{title}</h3><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-xs text-white/50"><tr>{["Nazwa", "Kliknięcia", "Wyświetlenia", "CTR", "Śr. pozycja"].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.key} className="border-t border-white/10"><td className="max-w-sm break-all p-3">{row.key}</td><td className="p-3">{number(row.clicks)}</td><td className="p-3">{number(row.impressions)}</td><td className="p-3">{percent(row.ctr)}</td><td className="p-3">{number(row.position, 2)}</td></tr>)}</tbody></table></div>{!rows.length && <p className="text-sm text-white/50">Brak danych w tym zakresie.</p>}</section>;
}

export default function SeoSearchConsole() {
  const [days, setDays] = useState(28);
  const [auth,setAuth]=useState<Authorization|null>(null);
  const [authBusy,setAuthBusy]=useState(false);
  const [authError,setAuthError]=useState("");
  const [notice,setNotice]=useState(()=>{
    const state=new URLSearchParams(window.location.search).get("gsc");
    const diagnostics:Record<string,string>={"flow-unavailable":"Autoryzacja OAuth jest niedostępna. Sprawdź konfigurację serwera.","flow-expired":"Sesja autoryzacji wygasła lub serwer został zrestartowany. Rozpocznij połączenie od nowa.","state-mismatch":"Niezgodny parametr state. Rozpocznij nową autoryzację w jednej karcie.","proof-missing":"Brak prawidłowego ciasteczka potwierdzającego OAuth. Użyj tej samej przeglądarki i domeny; sprawdź blokowanie cookies.","property-forbidden":"Google odrzucił dostęp do skonfigurowanej właściwości. Sprawdź konto, uprawnienia, GSC_PROPERTY i włączenie Search Console API.","property-not-found":"Google nie znalazł skonfigurowanej właściwości. Sprawdź GSC_PROPERTY.","google-unauthorized":"Google odrzucił token dostępu. Ponów autoryzację.","property-check-failed":"Google nie potwierdził właściwości. Spróbuj ponownie później."};
    if(state&&diagnostics[state])return diagnostics[state];
    return state==="connected"?"Połączono Google Search Console.":state==="denied"?"Autoryzacja anulowana.":state==="invalid"?"Autoryzacja wygasła lub konto nie ma dostępu do właściwości.":state==="error"?"Nie udało się połączyć z Google. Sprawdź konfigurację i spróbuj ponownie.":"";
  });
  useEffect(()=>{
    const url=new URL(window.location.href);
    if(url.searchParams.has("gsc")){url.searchParams.delete("gsc");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash);}
  },[]);
  async function changeAuth(action:"connect"|"disconnect"){
    if(action==="disconnect"&&!window.confirm("Rozłączyć konto Google? Jeżeli skonfigurowano Service Account, raporty wrócą do tego mechanizmu."))return;
    setAuthBusy(true);setAuthError("");setNotice("");
    try{
      const response=await fetch("/api/admin/seo/google/"+action,{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
      const result=await response.json();
      if(!response.ok)throw Error(result.message||"Nie udało się wykonać operacji.");
      if(action==="connect"){
        const target=new URL(result.url);if(target.origin!=="https://accounts.google.com"||target.pathname!=="/o/oauth2/v2/auth")throw Error("Nieprawidłowy adres autoryzacji.");
        window.location.assign(target.href);return;
      }
      setAuth(result.authorization);setReport(null);setReload(r=>r+1);
      setNotice(result.revoked?"Rozłączono konto i cofnięto zgodę Google.":"Rozłączono lokalnie. Cofnięcie zgody w Google nie zostało potwierdzone. Usuń dostęp aplikacji na koncie Google.");
    }catch(e){setAuthError(e instanceof Error?e.message:"Błąd autoryzacji.");}
    finally{setAuthBusy(false);}
  }
  const [reload, setReload] = useState(0);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setReport(null);
    void (async () => {
      try {
        const response = await fetch("/api/admin/seo/search-console?days=" + days, { cache: "no-store", signal: controller.signal });
        const json = await response.json();
        if (!response.ok) throw new Error(json.message || "Nie udało się odczytać danych.");
        if (!controller.signal.aborted) setReport(json);
      } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Błąd połączenia."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [days, reload]);
  useEffect(()=>{
    const controller=new AbortController();
    void(async()=>{try{const r=await fetch("/api/admin/seo/google/status",{cache:"no-store",signal:controller.signal});if(!r.ok)throw Error("Nie udało się odczytać statusu autoryzacji.");const v=await r.json();if(!controller.signal.aborted)setAuth(v);}catch(e){if(!controller.signal.aborted)setAuthError(e instanceof Error?e.message:"Błąd.");}})();
    return()=>controller.abort();
  },[reload]);
  const daily = [...(report?.daily || [])].sort((a,b) => a.key.localeCompare(b.key));
  const maximum = Math.max(1, ...daily.map(row => row.clicks));
  return <div className="space-y-5">
    <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Google Search Console</h2><p className="mt-2 text-sm text-white/55">Wyniki organiczne Google, tylko odczyt. Dane nie obejmują pozycji w Mapach.</p></div><div className="flex flex-wrap gap-2">{[7,28,90].map(d => <button key={d} aria-pressed={days===d} className={action+(days===d?" bg-[#dca92c]/15":"")} onClick={()=>setDays(d)}>{d} dni</button>)}<button className={action} disabled={loading} onClick={()=>setReload(r=>r+1)}><RefreshCw className="h-4 w-4"/>Odczytaj</button></div></div></section>
    <section className={panel}>
      <h3 className="text-lg font-bold">Autoryzacja Google OAuth 2.0</h3>
      <p className="mt-2 text-sm text-white/60">Połączenie konta z dostępem do właściwości warsztatu. Wyłącznie odczyt danych Search Console, nie logowanie do CMS.</p>
      {auth&&<><p className="mt-3 text-sm text-[#e0ad31]">{auth.oauth?.staging&&!auth.oauth.stagingTest?"OAuth zablokowany na stagingu.":auth.oauth?.storageError?"Nie można odszyfrować magazynu. Sprawdź konfigurację klucza.":auth.oauth?.reauthorize?"Google wymaga ponownej autoryzacji. Rozłącz i połącz konto ponownie.":auth.oauth?.connected?"Konto Google połączone.":auth.oauth?.ready?"Gotowy do połączenia.":"Brak konfiguracji OAuth w Coolify."}</p>
      {auth.oauth?.stagingTest&&<p className="mt-2 text-sm text-[#e0ad31]">Kontrolowany test OAuth: tylko ręczny odczyt GSC. Noindex i pozostałe blokady pozostają aktywne.</p>}
      {auth.oauth?.property&&<p className="mt-2 text-sm text-white/65">Właściwość GSC: {auth.oauth.property}</p>}
      <p className="mt-1 text-xs text-white/50">Metoda: {auth.mode==="oauth"?"OAuth 2.0":auth.mode==="service-account"?"Service Account":"Brak"} · Service Account: {auth.serviceAccount?"skonfigurowany":"brak"}</p>
      {auth.oauth?.connectedAt&&<p className="mt-1 text-xs text-white/50">Połączono: {new Date(auth.oauth.connectedAt).toLocaleString("pl-PL")}</p>}
      <div className="mt-4 flex flex-wrap gap-2"><button className={action} disabled={authBusy||!auth.oauth?.ready||auth.oauth.stored} onClick={()=>void changeAuth("connect")}>Połącz z Google</button><button className={action} disabled={authBusy||!auth.oauth?.ready||!auth.oauth.stored||auth.oauth.storageError} onClick={()=>void changeAuth("disconnect")}>Rozłącz konto Google</button><a className={action} href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">Zarządzaj zgodami Google</a></div></>}
      {!auth&&<p className="mt-2 text-sm text-white/50">Odczyt konfiguracji…</p>}
      {notice&&<p role="status" className="mt-3 text-sm">{notice}</p>}
      {authError&&<p role="alert" className="mt-3 text-sm text-red-300">{authError}</p>}
    </section>
    {loading && <p role="status" className={panel}>Pobieranie raportu…</p>}
    {error && <p role="alert" className={panel+" text-red-300"}>{error}</p>}
    {report?.state === "staging-disabled" && <div className={panel}>Integracja jest wyłączona w środowisku testowym z SEO_NOINDEX=1.</div>}
    {report?.state === "not-configured" && <section className={panel}><h3 className="text-lg font-bold text-[#e0ad31]">Wymagana konfiguracja</h3><p className="mt-2 text-sm text-white/60">Włącz Search Console API i skonfiguruj klienta OAuth w Coolify (GSC_OAUTH_CLIENT_ID, GSC_OAUTH_CLIENT_SECRET, GSC_OAUTH_ENCRYPTION_KEY). Alternatywnie użyj konta usługi z GSC_SERVICE_ACCOUNT_JSON_B64. Nie umieszczaj sekretów w repozytorium ani w zmiennych VITE_.</p><a className={action+" mt-4"} href="https://search.google.com/search-console/" target="_blank" rel="noreferrer">Otwórz Search Console <ExternalLink className="h-4 w-4"/></a></section>}
    {report?.state === "ready" && <>
      <div className="text-xs text-white/55">{report.property} · {report.startDate} – {report.endDate} · Odczyt: {new Date(report.fetchedAt || "").toLocaleString("pl-PL")} · Cache 15 min</div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Kliknięcia",report.totals ? number(report.totals.clicks):"—"],["Wyświetlenia",report.totals ? number(report.totals.impressions):"—"],["CTR",report.totals ? percent(report.totals.ctr):"—"],["Średnia pozycja",report.totals ? number(report.totals.position,2):"—"]].map(([label,value])=><div key={label} className={panel}><p className="text-xs text-white/50">{label}</p><p className="mt-2 text-3xl font-bold text-[#e0ad31]">{value}</p></div>)}</div>
      <section className={panel}><h3 className="text-lg font-bold">Kliknięcia według dnia</h3><p className="mt-1 text-xs text-white/50">Dni bez zwróconych danych są pominięte.</p><div className="mt-4 max-h-80 space-y-2 overflow-y-auto">{daily.map(row=><div key={row.key} className="grid grid-cols-[90px_1fr_45px] items-center gap-2 text-xs"><span>{row.key}</span><div className="h-2 bg-white/10"><div className="h-2 bg-[#dca92c]" style={{width:(row.clicks/maximum*100)+"%"}} /></div><span className="text-right">{row.clicks}</span></div>)}</div>{!daily.length&&<p className="mt-3 text-sm text-white/50">Brak danych dziennych.</p>}</section>
      <ReportTable title="Najważniejsze zapytania (do 50)" rows={report.queries || []}/><ReportTable title="Najważniejsze podstrony (do 50)" rows={report.pages || []}/>
      <p className="text-xs text-white/50">Raport obejmuje dane finalne do dnia sprzed 3 dni, według czasu Pacific. Google może nie zwrócić wszystkich zapytań; sumy raportu pochodzą z osobnego zapytania zbiorczego, nie z sumowania tabel.</p>
    </>}
  </div>;
}
