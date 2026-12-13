import { useEffect, useState, type FormEvent, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, CheckCircle2, Cpu, Eye, FileText, Handshake, ImagePlus, Pencil, Star, Wrench, AlertCircle } from "lucide-react";
import AdminPanelShell from "@/components/AdminPanelShell";
import logo from "@/assets/nowelogo.png";
import heroBg from "@/assets/hero-bg.png";

type Audit = { stagingNoindex: boolean; checkedAt: string; sitemapCount: number; pages: { issues: string[] }[]; checks: { label: string; status: "ok"|"warning"|"manual"; detail: string }[] };
type Stats = { services: number|null; realizations: number|null; rating: number|null; reviews: number|null; audit: Audit|null };
const empty: Stats = { services:null, realizations:null, rating:null, reviews:null, audit:null };
const modules = [
  { href:"/admin/strona?section=hero", label:"Strona główna", description:"Nagłówek, baner, specjalizacja i sekcje", Icon:FileText },
  { href:"/admin/uslugi", label:"Usługi", description:"Oferta, opisy i grafiki", Icon:Wrench },
  { href:"/admin/partnerzy", label:"Partnerzy", description:"Logotypy, linki, widoczność i kolejność", Icon:Handshake },
  { href:"/admin/realizacje", label:"Realizacje i zdjęcia", description:"Portfolio oraz fotografie warsztatu", Icon:ImagePlus },
  { href:"/admin/ecu-tcu", label:"ECU / TCU", description:"Treść podstrony specjalistycznej", Icon:Cpu },
  { href:"/admin/strona?section=onas", label:"O nas", description:"Informacje o warsztacie", Icon:FileText },
  { href:"/admin/strona?section=firma", label:"Dane firmy i menu", description:"Telefony, adres, godziny i nawigacja", Icon:FileText },
  { href:"/admin/strona?section=stopka", label:"Stopka", description:"Informacje i szybkie linki", Icon:FileText },
];
const quick = [
  { href:"/admin/strona?section=hero", label:"Edytuj nagłówek", Icon:Pencil },
  { href:"/admin/uslugi", label:"Zarządzaj usługami", Icon:Wrench },
  { href:"/admin/partnerzy", label:"Edytuj partnerów", Icon:Handshake },
  { href:"/admin/realizacje", label:"Dodaj realizację", Icon:ImagePlus },
  { href:"/admin/seo-center", label:"Centrum SEO", Icon:BarChart3 },
];
async function read(path:string, signal:AbortSignal) {
  const response = await fetch(path,{cache:"no-store",signal});
  if(!response.ok) throw new Error("HTTP "+response.status);
  return response.json();
}
export default function AdminDashboard(){
  const [auth,setAuth]=useState<boolean|null>(null);
  const [login,setLogin]=useState("");
  const [password,setPassword]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(false);
  const [stats,setStats]=useState<Stats>(empty);
  useEffect(()=>{
    const controller=new AbortController();
    read("/api/admin/session",controller.signal).then(data=>setAuth(Boolean(data.authenticated))).catch(()=>{if(!controller.signal.aborted)setAuth(false)});
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    if(!auth)return;
    const controller=new AbortController();
    setLoading(true);
    Promise.allSettled(["/api/services","/api/realizations","/api/google-reviews","/api/admin/seo/audit"].map(path=>read(path,controller.signal))).then(([services,realizations,reviews,audit])=>{
      if(controller.signal.aborted)return;
      setStats({
        services:services.status==="fulfilled"&&Array.isArray(services.value)?services.value.length:null,
        realizations:realizations.status==="fulfilled"&&Array.isArray(realizations.value)?realizations.value.length:null,
        rating:reviews.status==="fulfilled"&&typeof reviews.value?.rating==="number"?reviews.value.rating:null,
        reviews:reviews.status==="fulfilled"&&typeof reviews.value?.reviewCount==="number"?reviews.value.reviewCount:null,
        audit:audit.status==="fulfilled"&&Array.isArray(audit.value?.checks)&&Array.isArray(audit.value?.pages)?audit.value:null,
      });
      setLoading(false);
    });
    return ()=>controller.abort();
  },[auth]);
  const submit=async(event:FormEvent)=>{
    event.preventDefault();setBusy(true);setMessage("");
    try{
      const response=await fetch("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({login,password})});
      if(!response.ok){setMessage("Logowanie nie powiodło się. Sprawdź dane i spróbuj ponownie.");return}
      setPassword("");setAuth(true);
    }catch{setMessage("Nie udało się połączyć z serwerem.")}finally{setBusy(false)}
  };
  if(auth===null)return <main className="grid min-h-screen place-items-center bg-[#101217] text-white">Ładowanie panelu…</main>;
  if(!auth)return <main className="grid min-h-screen place-items-center bg-[#101217] p-5 text-white" style={{backgroundImage:"linear-gradient(90deg,rgba(10,12,16,.94),rgba(10,12,16,.86)),url("+heroBg+")",backgroundSize:"cover",backgroundPosition:"center"}}>
    <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#dca92c]/30 bg-[#171a20] p-8 shadow-2xl">
      <img src={logo} className="h-16 w-auto" alt="Auto Serwis Gl@bcio"/>
      <p className="mt-8 text-xs font-bold uppercase tracking-widest text-[#e4ad43]">Panel administratora</p>
      <h1 className="mt-2 text-3xl font-bold" style={{fontFamily:"inherit"}}>Gl@bcio CMS</h1>
      <p className="mt-3 text-sm text-white/60">Zarządzanie treściami i widocznością strony.</p>
      <label className="mt-6 block text-sm">Login<input required autoComplete="username" value={login} onChange={e=>setLogin(e.target.value)} className="mt-2 block w-full rounded-lg border border-white/20 bg-black/30 p-3"/></label>
      <label className="mt-4 block text-sm">Hasło<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 block w-full rounded-lg border border-white/20 bg-black/30 p-3"/></label>
      <button disabled={busy} className="mt-6 w-full rounded-lg bg-[#e4ad43] p-3 text-sm font-bold text-black disabled:opacity-50">{busy?"Logowanie…":"Zaloguj do panelu"}</button>
      {message&&<p role="alert" className="mt-4 text-sm text-red-300">{message}</p>}
    </form>
  </main>;
  const audit=stats.audit;
  const ok=audit?.checks.filter(c=>c.status==="ok").length??0;
  const total=audit?.checks.length??0;
  const score=total?Math.round(ok/total*100):null;
  const flagged=audit?.pages.filter(p=>p.issues.length>0).length;
  return <AdminPanelShell activePath="/admin" title="Pulpit administratora" eyebrow="Treści, wygląd i widoczność strony">
    <div className="gl-cms-dashboard">
      <section className="gl-cms-hero" style={{backgroundImage:"linear-gradient(90deg,#0d1015 0%,rgba(13,16,21,.94) 40%,rgba(13,16,21,.2) 100%),url("+heroBg+")"}}>
        <div><span className="gl-cms-kicker">Witaj w panelu</span><h1>AutoSerwis<span style={{color:"#e4ad43"}}>Glabcio</span></h1><p>Zarządzaj treściami, usługami, partnerami i widocznością w Google — wszystko w jednym miejscu.</p><Link className="gl-cms-primary mt-5" to="/admin/strona?section=hero"><Pencil size={15}/> Edytuj stronę główną</Link></div>
      </section>
      <section><h2 className="gl-cms-heading mb-3">Szybkie akcje</h2><div className="gl-cms-quick">{quick.map(({href,label,Icon})=><Link className="gl-cms-action" key={href} to={href}><Icon size={28}/><span>{label}<ArrowRight size={15}/></span></Link>)}</div></section>
      <div className="gl-cms-grid">
        <section className="gl-cms-card"><h2 className="gl-cms-heading">Zarządzanie treściami</h2><p className="gl-cms-caption">Wybierz element strony, który chcesz zmienić.</p><div className="mt-4">{modules.map(({href,label,description,Icon})=><div key={href} className="gl-cms-content-row"><div className="gl-cms-content-icon"><Icon size={20}/></div><div className="min-w-0 flex-1"><strong>{label}</strong><p className="gl-cms-caption">{description}</p></div><Link to={href} className="gl-cms-outline" aria-label={"Edytuj: "+label}><Pencil size={14}/><span>Edytuj</span></Link></div>)}</div></section>
        <div className="grid gap-4">
          <section className="gl-cms-card"><div className="flex items-center justify-between gap-2"><h2 className="gl-cms-heading">Audyt SEO</h2><Link to="/admin/seo-center" className="gl-cms-outline">Raport <ArrowRight size={13}/></Link></div><p className="gl-cms-caption">Udział pozytywnych kontroli technicznych, nie pozycja w Google.</p>
            <div className="mt-5 flex flex-wrap items-center gap-4"><div className="gl-cms-score" style={{"--score":(score??0)+"%"} as CSSProperties}><div>{score===null?"—":score+"%"}</div></div><div className="flex-1 space-y-3 text-sm">{audit?<><div className="flex gap-2 items-center"><CheckCircle2 size={16} className="text-[#e4ad43]"/>{ok} / {total} kontroli OK</div><div className="flex gap-2 items-center"><AlertCircle size={16} className="text-[#e4ad43]"/>{flagged} podstron z uwagami</div><div className="text-white/60">{audit.sitemapCount} adresów w sitemap</div></>:<p className="text-white/60">{loading?"Pobieranie audytu…":"Audyt niedostępny. Otwórz Centrum SEO."}</p>}</div></div>
            {audit&&<p className="gl-cms-caption mt-4">Odczyt: {new Date(audit.checkedAt).toLocaleString("pl-PL")}</p>}
          </section>
          <section className="gl-cms-card"><h2 className="gl-cms-heading">Status indeksowania</h2><p className="mt-3 text-sm font-bold text-[#e4ad43]">{!audit?"Nieznany":audit.stagingNoindex?"Tryb testowy · noindex":"Tryb testowy noindex nie jest aktywny"}</p><p className="gl-cms-caption">Konfiguracja serwera nie potwierdza indeksacji przez Google.</p><div className="mt-4 flex flex-wrap gap-2"><Link to="/admin/seo-center?gsc=1" className="gl-cms-outline"><BarChart3 size={15}/> Search Console</Link><a href="/" target="_blank" rel="noreferrer" className="gl-cms-outline"><Eye size={15}/> Podgląd</a></div></section>
          <section className="gl-cms-card"><h2 className="gl-cms-heading">Zawartość strony</h2><div className="mt-4 grid grid-cols-2 gap-2">{[{label:"Usługi",value:stats.services},{label:"Realizacje",value:stats.realizations},{label:"Ocena Google",value:stats.rating?.toFixed(1).replace(".",",")},{label:"Opinie Google",value:stats.reviews}].map(s=><div className="gl-cms-stat" key={s.label}><b>{s.value??"—"}</b><p className="gl-cms-caption">{s.label}</p></div>)}</div><Link to="/admin/opinie" className="gl-cms-outline mt-4"><Star size={15}/> Opinie Google</Link></section>
        </div>
      </div>
    </div>
  </AdminPanelShell>;
}
