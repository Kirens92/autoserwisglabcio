import { useEffect, useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";

type Keyword = { id: string; phrase: string };
type Observation = { id: string; keywordId: string; kind: "rank" | "ai"; source: string; result: number | string; date: string; location: string; note: string };
type Task = { id: string; title: string; due: string; done: boolean };
type Store = { keywords: Keyword[]; observations: Observation[]; tasks: Task[] };
const endpoint = "/api/admin/seo/marketing";
const rankSources = ["Google organic", "Google Maps", "Bing"];
const aiSources = ["ChatGPT", "Gemini", "Perplexity", "Copilot", "Claude"];
const card = "border border-white/10 bg-[#0b0c0b] p-5";
const field = "w-full border border-white/15 bg-[#111211] px-3 py-2 text-sm text-white";
const button = "inline-flex items-center gap-2 border border-[#dca92c]/30 px-4 py-2 text-sm font-bold text-[#e0ad31] hover:bg-[#dca92c]/10 disabled:opacity-40";
const localDate = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-"); };
const labels: Record<string,string> = { "not-found": "Nie znaleziono w badanym zakresie", "mentioned": "Wymieniono warsztat", "not-mentioned": "Nie wymieniono", "unclear": "Wynik niejednoznaczny" };
const resultLabel = (result: string | number) => typeof result === "number" ? "#" + result : labels[result] || result;

export default function SeoMarketingTracker() {
  const [data, setData] = useState<Store | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [phrase, setPhrase] = useState("");
  const [keywordId, setKeywordId] = useState("seed-0");
  const [kind, setKind] = useState<"rank" | "ai">("rank");
  const [source, setSource] = useState("Google organic");
  const [result, setResult] = useState("");
  const [when, setWhen] = useState(localDate);
  const [location, setLocation] = useState("Ostrów Wielkopolski");
  const [note, setNote] = useState("");
  const [task, setTask] = useState("");
  const [due, setDue] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyPage, setHistoryPage] = useState(0);

  const load = async (signal?: AbortSignal) => {
    setError("");
    try {
      const r = await fetch(endpoint, { cache: "no-store", signal });
      if (!r.ok) throw new Error(r.status === 401 ? "Sesja wygasła. Zaloguj się ponownie." : "Nie można odczytać danych marketingowych.");
      const next: Store = await r.json();
      setData(next);
      setKeywordId(old => next.keywords.some(k => k.id === old) ? old : next.keywords[0]?.id || "");
    } catch (e) { if (!signal?.aborted) setError(e instanceof Error ? e.message : "Błąd połączenia."); }
  };
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, []);
  const save = async (payload: Record<string, unknown>, after?: () => void) => {
    setBusy(true); setError(""); setMessage("");
    try {
      const r = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const json = await r.json();
      if (!r.ok) throw new Error(json.message || "Zapis nie powiódł się.");
      setData(json as Store); setMessage("Zapisano."); after?.();
    } catch(e) { setError(e instanceof Error ? e.message : "Błąd połączenia."); }
    finally { setBusy(false); }
  };
  if (!data) return <div className={card} role="status">{error ? <><p>{error}</p><button className={button + " mt-3"} onClick={() => void load()}>Ponów</button></> : "Ładowanie historii marketingowej…"}</div>;
  const submitObservation = (e: FormEvent) => {
    e.preventDefault();
    void save({action:"observation", keywordId, kind, source, result:kind === "rank" && result !== "not-found" ? Number(result) : result, date:when, location, note}, () => {setResult("");setNote("");setHistoryPage(0);});
  };
  const observations = [...data.observations].reverse().sort((a,b) => b.date.localeCompare(a.date)).filter(o => historyFilter === "all" || o.kind === historyFilter);
  const shown = observations.slice(historyPage*30,(historyPage+1)*30);
  const selected = data.keywords.find(k => k.id === keywordId);
  return <div className="space-y-5">
    <div className={card}><h2 className="text-xl font-bold">Local SEO & AI Visibility</h2><p className="mt-2 text-sm text-white/55">Pomiary ręczne z datą, źródłem i lokalizacją. Nie są automatycznym rankingiem ani statystykami Search Console. Zapisuj również zakres sprawdzenia, urządzenie i zauważoną konkurencję w notatce.</p>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center">{[["Frazy",data.keywords.length],["Pomiary",data.observations.length],["Zadania wykonane",data.tasks.filter(t=>t.done).length + "/" + data.tasks.length]].map(([label,value]) => <div key={label} className="border border-white/10 p-3"><div className="text-xs text-white/50">{label}</div><div className="mt-2 text-xl font-bold text-[#e0ad31]">{value}</div></div>)}</div>
    </div>
    {error && <p role="alert" className="border border-red-500/30 p-3 text-red-300">{error}</p>}{message && <p role="status" className="border border-[#dca92c]/30 p-3 text-[#e0ad31]">{message}</p>}
    <div className={card}><h2 className="text-lg font-bold">Frazy kluczowe</h2><form className="mt-3 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void save({action:"keyword",phrase},()=>setPhrase(""));}}><input aria-label="Nowa fraza" className={field+" flex-1 min-w-[180px]"} value={phrase} maxLength={200} required onChange={e=>setPhrase(e.target.value)} placeholder="Dodaj frazę lokalną"/><button disabled={busy} className={button}>Dodaj frazę</button></form>
      <div className="mt-3 max-h-80 overflow-y-auto">{data.keywords.map(k=><div key={k.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 py-3"><span>{k.phrase}</span><div className="flex gap-2"><button className={button} onClick={()=>setKeywordId(k.id)}>Wybierz</button><a className={button} href={"https://www.google.com/search?q="+encodeURIComponent(k.phrase)} target="_blank" rel="noreferrer">Google <ExternalLink className="h-3 w-3"/></a></div></div>)}</div>
    </div>
    <div className={card}><h2 className="text-lg font-bold">Dodaj pomiar widoczności</h2><form onSubmit={submitObservation} className="mt-4 grid gap-3 md:grid-cols-2">
      <label className="text-sm">Fraza<select className={field} value={keywordId} required onChange={e=>setKeywordId(e.target.value)}>{data.keywords.map(k=><option key={k.id} value={k.id}>{k.phrase}</option>)}</select></label>
      <label className="text-sm">Typ<select className={field} value={kind} onChange={e=>{const next=e.target.value as "rank"|"ai";setKind(next);setSource(next==="rank"?rankSources[0]:aiSources[0]);setResult("");}}><option value="rank">Wyszukiwarka / Mapy</option><option value="ai">Odpowiedź AI</option></select></label>
      <label className="text-sm">Źródło<select className={field} value={source} onChange={e=>setSource(e.target.value)}>{(kind==="rank"?rankSources:aiSources).map(s=><option key={s}>{s}</option>)}</select></label>
      <label className="text-sm">Wynik<select className={field} required value={result} onChange={e=>setResult(e.target.value)}><option value="">Wybierz wynik</option>{kind==="rank"?<><option value="not-found">Nie znaleziono w badanym zakresie</option>{Array.from({length:100},(_,i)=><option key={i+1} value={i+1}>Pozycja {i+1}</option>)}</>:["mentioned","not-mentioned","unclear"].map(v=><option key={v} value={v}>{labels[v]}</option>)}</select></label>
      <label className="text-sm">Data pomiaru<input className={field} type="date" required value={when} onChange={e=>setWhen(e.target.value)}/></label>
      <label className="text-sm">Lokalizacja / kontekst<input className={field} required maxLength={150} value={location} onChange={e=>setLocation(e.target.value)}/></label>
      <label className="text-sm md:col-span-2">Notatka (konkurenci, zakres, pytanie do AI, źródła)<textarea className={field} rows={3} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} /></label>
      <button disabled={busy || !selected} className={button}>Zapisz pomiar</button>
    </form></div>
    <div className={card}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Historia pomiarów ({observations.length})</h2><select aria-label="Filtr historii" className={field+" max-w-[220px]"} value={historyFilter} onChange={e=>{setHistoryFilter(e.target.value);setHistoryPage(0);}}><option value="all">Wszystkie źródła</option><option value="rank">Pozycje</option><option value="ai">AI</option></select></div>
      <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="text-white/50"><tr>{["Data / kontekst","Fraza","Źródło","Wynik / notatka"].map(v=><th key={v} className="p-3">{v}</th>)}</tr></thead><tbody>{shown.map(o=><tr key={o.id} className="border-t border-white/10 align-top"><td className="p-3">{o.date}<p className="text-xs text-white/50">{o.location}</p></td><td className="p-3">{data.keywords.find(k=>k.id===o.keywordId)?.phrase}</td><td className="p-3">{o.source}</td><td className="max-w-sm break-words p-3"><strong className="text-[#e0ad31]">{resultLabel(o.result)}</strong><p className="mt-1 whitespace-pre-wrap text-xs text-white/60">{o.note}</p></td></tr>)}</tbody></table></div>{!observations.length && <p className="mt-3 text-sm text-white/50">Brak pomiarów. Dodaj pierwszy rzeczywisty wynik.</p>}
      <div className="mt-3 flex gap-2"><button className={button} disabled={!historyPage} onClick={()=>setHistoryPage(p=>p-1)}>Poprzednia</button><button className={button} disabled={(historyPage+1)*30>=observations.length} onClick={()=>setHistoryPage(p=>p+1)}>Następna</button></div>
    </div>
    <div className={card}><h2 className="text-lg font-bold">Plan marketingowy i katalogi</h2><form className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]" onSubmit={e=>{e.preventDefault();void save({action:"task",title:task,due},()=>{setTask("");setDue("");});}}><input className={field} aria-label="Zadanie" required maxLength={250} value={task} onChange={e=>setTask(e.target.value)} placeholder="Nowe zadanie"/><input className={field} aria-label="Termin" type="date" value={due} onChange={e=>setDue(e.target.value)}/><button className={button} disabled={busy}>Dodaj</button></form>{data.tasks.map(t=><label key={t.id} className="mt-3 flex items-start gap-3 border-t border-white/10 pt-3"><input type="checkbox" className="mt-1" disabled={busy} checked={t.done} onChange={e=>void save({action:"task-status",id:t.id,done:e.target.checked})}/><span className={t.done?"line-through text-white/40":""}>{t.title}{t.due&&<span className="ml-2 text-xs text-white/50">Termin: {t.due}</span>}</span></label>)}</div>
  </div>;
}
