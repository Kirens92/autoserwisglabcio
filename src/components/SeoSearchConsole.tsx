import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";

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
  const daily = [...(report?.daily || [])].sort((a,b) => a.key.localeCompare(b.key));
  const maximum = Math.max(1, ...daily.map(row => row.clicks));
  return <div className="space-y-5">
    <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Google Search Console</h2><p className="mt-2 text-sm text-white/55">Wyniki organiczne Google, tylko odczyt. Dane nie obejmują pozycji w Mapach.</p></div><div className="flex flex-wrap gap-2">{[7,28,90].map(d => <button key={d} aria-pressed={days===d} className={action+(days===d?" bg-[#dca92c]/15":"")} onClick={()=>setDays(d)}>{d} dni</button>)}<button className={action} disabled={loading} onClick={()=>setReload(r=>r+1)}><RefreshCw className="h-4 w-4"/>Odczytaj</button></div></div></section>
    {loading && <p role="status" className={panel}>Pobieranie raportu…</p>}
    {error && <p role="alert" className={panel+" text-red-300"}>{error}</p>}
    {report?.state === "staging-disabled" && <div className={panel}>Integracja jest wyłączona w środowisku testowym z SEO_NOINDEX=1.</div>}
    {report?.state === "not-configured" && <section className={panel}><h3 className="text-lg font-bold text-[#e0ad31]">Wymagana konfiguracja</h3><p className="mt-2 text-sm text-white/60">Włącz Search Console API, utwórz konto usługi, przyznaj mu dostęp do właściwości witryny i ustaw sekret GSC_SERVICE_ACCOUNT_JSON_B64 oraz GSC_PROPERTY w Coolify. Nie umieszczaj klucza w repozytorium ani w zmiennych VITE_.</p><a className={action+" mt-4"} href="https://search.google.com/search-console/" target="_blank" rel="noreferrer">Otwórz Search Console <ExternalLink className="h-4 w-4"/></a></section>}
    {report?.state === "ready" && <>
      <div className="text-xs text-white/55">{report.property} · {report.startDate} – {report.endDate} · Odczyt: {new Date(report.fetchedAt || "").toLocaleString("pl-PL")} · Cache 15 min</div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Kliknięcia",report.totals ? number(report.totals.clicks):"—"],["Wyświetlenia",report.totals ? number(report.totals.impressions):"—"],["CTR",report.totals ? percent(report.totals.ctr):"—"],["Średnia pozycja",report.totals ? number(report.totals.position,2):"—"]].map(([label,value])=><div key={label} className={panel}><p className="text-xs text-white/50">{label}</p><p className="mt-2 text-3xl font-bold text-[#e0ad31]">{value}</p></div>)}</div>
      <section className={panel}><h3 className="text-lg font-bold">Kliknięcia według dnia</h3><p className="mt-1 text-xs text-white/50">Dni bez zwróconych danych są pominięte.</p><div className="mt-4 max-h-80 space-y-2 overflow-y-auto">{daily.map(row=><div key={row.key} className="grid grid-cols-[90px_1fr_45px] items-center gap-2 text-xs"><span>{row.key}</span><div className="h-2 bg-white/10"><div className="h-2 bg-[#dca92c]" style={{width:(row.clicks/maximum*100)+"%"}} /></div><span className="text-right">{row.clicks}</span></div>)}</div>{!daily.length&&<p className="mt-3 text-sm text-white/50">Brak danych dziennych.</p>}</section>
      <ReportTable title="Najważniejsze zapytania (do 50)" rows={report.queries || []}/><ReportTable title="Najważniejsze podstrony (do 50)" rows={report.pages || []}/>
      <p className="text-xs text-white/50">Raport obejmuje dane finalne do dnia sprzed 3 dni, według czasu Pacific. Google może nie zwrócić wszystkich zapytań; sumy raportu pochodzą z osobnego zapytania zbiorczego, nie z sumowania tabel.</p>
    </>}
  </div>;
}
