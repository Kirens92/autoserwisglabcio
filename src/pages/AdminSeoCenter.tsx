import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, ExternalLink, RefreshCw, Search, ShieldCheck } from "lucide-react";
import AdminPanelShell from "@/components/AdminPanelShell";
import SeoMarketingTracker from "@/components/SeoMarketingTracker";
import SeoLocalBusiness from "@/components/SeoLocalBusiness";
import SeoMarketingStudio from "@/components/SeoMarketingStudio";
import SeoPerformance from "@/components/SeoPerformance";
import SeoSearchConsole from "@/components/SeoSearchConsole";
import SeoLandingEditor from "@/components/SeoLandingEditor";
import SeoAiAutomation from "@/components/SeoAiAutomation";
import SeoKnowledgeEditor from "@/components/SeoKnowledgeEditor";
import SeoHealthCenter from "@/components/SeoHealthCenter";
import SeoContentOptimizer from "@/components/SeoContentOptimizer";

type Page = { path: string; title: string; description: string; canonical: string; robots: string; status: number; inSitemap: boolean; issues: string[] };
type Audit = { checkedAt: string; stagingNoindex: boolean; pages: Page[]; sitemapCount: number; serviceCount: number; realizationCount: number; checks: { label: string; status: "ok" | "warning" | "manual"; detail: string }[] };
const panel = "border border-white/10 bg-[#0b0c0b] p-5";
const action = "inline-flex items-center gap-2 border border-[#dca92c]/30 px-4 py-2.5 text-sm font-bold text-[#e0ad31] hover:bg-[#dca92c]/10 disabled:opacity-40";
const resources = [
  ["Google Search Console", "https://search.google.com/search-console/", "Indeksacja, kliknięcia i zapytania. Raporty dostępne po skonfigurowaniu konta usługi."],
  ["Profil Firmy w Google", "https://www.google.com/business/", "Dane warsztatu, opinie oraz widoczność lokalna."],
  ["Bing Webmaster Tools", "https://www.bing.com/webmasters/", "Indeksacja w Bing; ręczna weryfikacja."],
  ["PageSpeed Insights", "https://pagespeed.web.dev/", "Ręczne testy wydajności i Core Web Vitals."],
  ["Rich Results Test", "https://search.google.com/test/rich-results", "Weryfikacja danych strukturalnych."],
] as const;

export default function AdminSeoCenter() {
  const [audit, setAudit] = useState<Audit | null>(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [tab, setTab] = useState<"audit" | "keywords" | "local" | "studio" | "performance" | "gsc" | "landing" | "automation" | "knowledge" | "health" | "optimizer" | "tools">(()=>new URLSearchParams(window.location.search).has("gsc")?"gsc":"audit");
  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/seo/audit", { cache: "no-store", signal });
      if (response.status === 401) { setDenied(true); setAudit(null); return; }
      if (!response.ok) throw new Error("Nie udało się pobrać audytu.");
      const result: Audit = await response.json();
      setAudit(result);
      setDenied(false);
    } catch (e) {
      if (!signal?.aborted) setError(e instanceof Error ? e.message : "Błąd połączenia.");
    } finally { if (!signal?.aborted) setLoading(false); }
  }, []);
  useEffect(() => { const controller = new AbortController(); void refresh(controller.signal); return () => controller.abort(); }, [refresh]);
  if (denied) return <main className="grid min-h-screen place-items-center bg-[#070807] p-6 text-white"><div className={panel}><ShieldCheck className="mb-4 text-[#e0ad31]" /><h1 className="text-xl font-bold">Wymagane logowanie</h1><Link to="/admin" className={action + " mt-4"}>Przejdź do logowania</Link></div></main>;
  if (!audit) return <main className="grid min-h-screen place-items-center bg-[#070807] p-6 text-white"><div role="status">{loading ? "Ładowanie SEO Center…" : <><p>{error}</p><button className={action + " mt-4"} onClick={() => void refresh()}>Ponów</button><Link to="/admin" className="ml-4 underline">Dashboard</Link></>}</div></main>;
  const flagged = audit.pages.filter(p => p.issues.length).length;
  const query = filter.toLocaleLowerCase("pl");
  const visible = audit.pages.filter(p => (!issuesOnly || p.issues.length > 0) && (p.path + " " + p.title).toLocaleLowerCase("pl").includes(query));
  return <AdminPanelShell activePath="/admin/seo-center" title="SEO & Marketing Center" eyebrow="Widoczność organiczna · Gl@bcio" previewHref="/">
    <div className="mx-auto max-w-[1500px] space-y-5 px-4 py-7 sm:px-7">
      <div className={panel + " flex flex-wrap items-center justify-between gap-4"}>
        <div><div className="text-xs font-bold uppercase tracking-widest text-[#e0ad31]">SEO Foundation</div><h1 className="mt-2 text-2xl font-bold">Centrum widoczności</h1><p className="mt-2 text-sm text-white/55">Audyt konfiguracji serwera i aktualnych danych CMS. Nie są to pozycje w Google.</p><p className="mt-1 text-xs text-white/40">Odczyt: {new Date(audit.checkedAt).toLocaleString("pl-PL")}</p></div>
        <div className="flex flex-wrap gap-2"><Link to="/admin/seo" className={action}>Edytor SEO</Link><button className={action} disabled={loading} onClick={() => void refresh()}><RefreshCw className="h-4 w-4" />{loading ? "Sprawdzanie…" : "Odśwież audyt"}</button></div>
      </div>
      {error && <p role="alert" className="border border-red-500/30 p-3 text-red-300">Nie odświeżono danych: {error}</p>}
      {audit.stagingNoindex && <p className="border border-[#dca92c]/30 p-4 text-[#e0ad31]">Środowisko testowe: aktywna blokada indeksowania SEO_NOINDEX.</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Adresy w sitemap", audit.sitemapCount], ["Usługi w CMS", audit.serviceCount], ["Realizacje z adresem", audit.realizationCount], ["Strony do przeglądu", flagged]].map(([label, count]) => <div key={label} className={panel}><div className="text-xs text-white/50">{label}</div><div className="mt-2 text-3xl font-bold text-[#e0ad31]">{count}</div></div>)}
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Sekcje SEO">{([["audit", "Audyt techniczny"], ["keywords", "Local SEO i AI"], ["local", "Local Business"], ["studio", "Marketing Studio"], ["performance", "Raporty SEO"], ["gsc", "Search Console"], ["landing", "Podstrony SEO"], ["automation", "AI Automation"], ["knowledge", "Baza wiedzy"], ["health", "Indeksacja i Health"], ["optimizer", "Content Optimizer"], ["tools", "Integracje i narzędzia"]] as const).map(([id, label]) => <button key={id} onClick={() => { setTab(id); void refresh(); }} aria-pressed={tab === id} className={action + (tab === id ? " bg-[#dca92c]/15" : "")}>{label}</button>)}</nav>
      {tab === "audit" && <>
        <div className={panel}><h2 className="mb-4 text-lg font-bold">Kontrola podstaw</h2><div className="grid gap-3 md:grid-cols-2">{audit.checks.map(check => <div key={check.label} className="border border-white/10 p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{check.label}</strong><span className={check.status === "ok" ? "text-emerald-300" : "text-[#e0ad31]"}>{check.status === "ok" ? "OK" : check.status === "warning" ? "Do poprawy" : "Ręczna kontrola"}</span></div><p className="mt-2 text-sm text-white/55">{check.detail}</p></div>)}</div></div>
        <div className={panel}><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Metadane podstron ({visible.length})</h2><label className="flex items-center gap-2 text-sm text-white/70"><input type="checkbox" checked={issuesOnly} onChange={e => setIssuesOnly(e.target.checked)} /> Tylko do przeglądu</label></div><label className="flex items-center gap-2 border border-white/10 px-3 py-2"><Search className="h-4 w-4 text-[#e0ad31]" /><input aria-label="Szukaj podstrony" value={filter} onChange={e => setFilter(e.target.value)} className="w-full bg-transparent text-sm outline-none" placeholder="Szukaj adresu lub tytułu…" /></label><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="text-xs text-white/50"><tr><th className="p-3">Adres i metadane</th><th className="p-3">Robots / sitemap</th><th className="p-3">Uwagi</th></tr></thead><tbody>{visible.map(p => <tr key={p.path} className="border-t border-white/10 align-top"><td className="max-w-md break-words p-3"><a href={p.path} target="_blank" rel="noreferrer" className="font-bold text-[#e0ad31]">{p.path}</a><p className="mt-1">{p.title}</p><p className="mt-1 text-xs text-white/50">{p.description}</p><p className="mt-1 text-xs text-white/40">Canonical: {p.canonical}</p></td><td className="p-3"><div>{p.robots}</div><div className="text-xs text-white/50">Sitemap: {p.inSitemap ? "tak" : "nie"} · HTTP (konfiguracja): {p.status}</div></td><td className="p-3 text-xs">{p.issues.length ? p.issues.join(" · ") : "Brak uwag"}</td></tr>)}</tbody></table>{!visible.length && <p className="p-4 text-white/50">Brak pasujących podstron.</p>}</div></div>
      </>}
      {tab === "keywords" && <SeoMarketingTracker />}
      {tab === "local" && <SeoLocalBusiness />}
      {tab === "studio" && <SeoMarketingStudio />}
      {tab === "performance" && <SeoPerformance />}
      {tab === "gsc" && <SeoSearchConsole />}
      {tab === "landing" && <SeoLandingEditor />}
      {tab === "automation" && <SeoAiAutomation />}
      {tab === "knowledge" && <SeoKnowledgeEditor />}
      {tab === "health" && <SeoHealthCenter />}
      {tab === "optimizer" && <SeoContentOptimizer />}
      {tab === "tools" && <div className={panel}><h2 className="flex items-center gap-2 text-lg font-bold"><BarChart3 className="text-[#e0ad31]" /> Narzędzia bez płatnych abonamentów</h2>{resources.map(([name, url, note]) => <div key={name} className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4"><div><strong>{name}</strong><p className="mt-1 text-sm text-white/50">{note}</p></div><a href={url} target="_blank" rel="noreferrer" className={action}>Otwórz <ExternalLink className="h-3 w-3" /></a></div>)}</div>}
    </div>
  </AdminPanelShell>;
}
