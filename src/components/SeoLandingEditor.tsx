import { useEffect, useState, type FormEvent } from "react";

type Landing = { slug:string;title:string;metaTitle:string;description:string;intro:string;body:string;image:string;imageAlt:string;faq:{question:string;answer:string}[];related:string[];published:boolean;updatedAt:string|null };
type Data = { pages:Landing[];realizations:{slug:string;title:string}[] };
const endpoint="/api/admin/seo/landing-pages";
const panel="border border-white/10 bg-[#0b0c0b] p-5";
const field="mt-1 w-full border border-white/15 bg-[#111211] px-3 py-2 text-sm text-white";
const action="inline-flex items-center gap-2 border border-[#dca92c]/30 px-4 py-2 text-sm font-bold text-[#e0ad31] hover:bg-[#dca92c]/10 disabled:opacity-40";
const empty=():Landing=>({slug:"",title:"",metaTitle:"",description:"",intro:"",body:"",image:"",imageAlt:"",faq:[],related:[],published:false,updatedAt:null});
export default function SeoLandingEditor(){
 const [data,setData]=useState<Data|null>(null);
 const [draft,setDraft]=useState<Landing|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [isNew,setIsNew]=useState(false);
 const load=async(signal?:AbortSignal)=>{
  setError("");
  try{const r=await fetch(endpoint,{cache:"no-store",signal});if(!r.ok)throw Error("Nie udało się odczytać podstron. Sprawdź sesję.");const result:Data=await r.json();if(!signal?.aborted)setData(result);}
  catch(e){if(!signal?.aborted)setError(e instanceof Error?e.message:"Błąd odczytu.");}
 };
 useEffect(()=>{const controller=new AbortController();void load(controller.signal);return()=>controller.abort();},[]);
 const choose=(page:Landing,newPage=false)=>{setDraft(structuredClone(page));setIsNew(newPage);setMessage("");setError("");};
 const patch=<K extends keyof Landing,>(key:K,value:Landing[K])=>setDraft(old=>old?{...old,[key]:value}:old);
 const save=async(e:FormEvent)=>{
  e.preventDefault();if(!draft)return;
  if(isNew&&data?.pages.some(p=>p.slug===draft.slug)){setError("Taki adres już istnieje.");return;}
  if(draft.published&&!window.confirm("Zapisać publiczną wersję tej podstrony? Treść będzie dostępna dla klientów i wyszukiwarek."))return;
  setBusy(true);setError("");setMessage("");
  try{const r=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(draft)});const result=await r.json();if(!r.ok)throw Error(result.message||"Nie udało się zapisać.");setData(result);setDraft(result.pages.find((p:Landing)=>p.slug===draft.slug)||null);setIsNew(false);setMessage("Zapisano podstronę.");}catch(e){setError(e instanceof Error?e.message:"Błąd zapisu.");}finally{setBusy(false);}
 };
 return <div className="space-y-5">
  <div className={panel}><h2 className="text-xl font-bold">Podstrony usługowe SEO</h2><p className="mt-2 text-sm text-white/55">Szkice nie są publiczne. Publikuj tylko potwierdzony zakres usług i unikalne, sprawdzone treści. Adres ustalasz przy tworzeniu strony.</p><div className="mt-4 flex gap-2"><button disabled={busy||!data} className={action} onClick={()=>choose(empty(),true)}>Nowa podstrona</button><button disabled={busy} className={action} onClick={()=>{setDraft(null);void load();}}>Odśwież listę</button></div></div>
  {error&&<p role="alert" className={panel+" text-red-300"}>{error}</p>}{message&&<p role="status" className={panel+" text-[#e0ad31]"}>{message}</p>}
  {data&&<div className={panel}><h3 className="font-bold">Podstrony ({data.pages.length})</h3>{data.pages.map(page=><div key={page.slug} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3"><div><strong>{page.title}</strong><p className="text-xs text-white/50">/uslugi/{page.slug} · {page.published?"Opublikowana":"Szkic"}</p></div><div className="flex gap-2"><button disabled={busy} className={action} onClick={()=>choose(page)}>Edytuj</button>{page.published&&<a className={action} href={"/uslugi/"+page.slug} target="_blank" rel="noreferrer">Otwórz</a>}</div></div>)}</div>}
  {draft&&<form onSubmit={save} className={panel+" space-y-4"}><h3 className="text-lg font-bold">{isNew?"Nowa podstrona":"Edytuj podstronę"}</h3>
   <fieldset disabled={busy} className="space-y-4">
    <label className="block text-sm">Adres (slug)<input className={field} required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" disabled={!isNew||busy} value={draft.slug} onChange={e=>patch("slug",e.target.value)}/></label>
    {([["title","Nagłówek H1",150],["metaTitle","Meta title",150],["image","Adres zdjęcia /uploads/…",300],["imageAlt","Opis alternatywny zdjęcia",200]] as const).map(([key,label,max])=><label key={key} className="block text-sm">{label}<input className={field} required={key==="title"||key==="metaTitle"} maxLength={max} value={draft[key]} onChange={e=>patch(key,e.target.value)}/></label>)}
    {([["description","Meta description",320,3],["intro","Wstęp",600,3],["body","Treść usługi (akapity oddzielone nową linią)",12000,10]] as const).map(([key,label,max,rows])=><label key={key} className="block text-sm">{label} ({draft[key].length}/{max})<textarea className={field} rows={rows} maxLength={max} value={draft[key]} onChange={e=>patch(key,e.target.value)}/></label>)}
    <div><h4 className="font-bold">FAQ</h4>{draft.faq.map((row,i)=><div key={i} className="mt-3 space-y-2 border border-white/10 p-3"><input className={field} aria-label="Pytanie" required maxLength={250} value={row.question} onChange={e=>patch("faq",draft.faq.map((r,j)=>j===i?{...r,question:e.target.value}:r))}/><textarea className={field} aria-label="Odpowiedź" required maxLength={1500} value={row.answer} onChange={e=>patch("faq",draft.faq.map((r,j)=>j===i?{...r,answer:e.target.value}:r))}/><button type="button" className={action} onClick={()=>patch("faq",draft.faq.filter((_,j)=>j!==i))}>Usuń pytanie</button></div>)}<button type="button" disabled={draft.faq.length>=12} className={action+" mt-3"} onClick={()=>patch("faq",[...draft.faq,{question:"",answer:""}])}>Dodaj pytanie</button></div>
    <div><h4 className="font-bold">Powiązane realizacje (maks. 12)</h4><div className="mt-2 max-h-56 overflow-y-auto">{data?.realizations.map(r=><label key={r.slug} className="flex items-center gap-2 py-2 text-sm"><input type="checkbox" checked={draft.related.includes(r.slug)} disabled={!draft.related.includes(r.slug)&&draft.related.length>=12} onChange={e=>patch("related",e.target.checked?[...draft.related,r.slug]:draft.related.filter(s=>s!==r.slug))}/>{r.title}</label>)}</div></div>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.published} onChange={e=>patch("published",e.target.checked)}/> Opublikowana – dostępna publicznie i w sitemap</label>
   </fieldset>
   <button className={action} disabled={busy}>{busy?"Zapisywanie…":"Zapisz podstronę"}</button>
  </form>}
 </div>;
}
