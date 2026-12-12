import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import CallButton from "@/components/CallButton";
import { Phone } from "lucide-react";

type Page={slug:string;title:string;metaTitle:string;description:string;intro:string;body:string;image:string;imageAlt:string;faq:{question:string;answer:string}[];related:{slug:string;title:string}[]};
export default function ServiceLandingPage(){
 const {slug}=useParams();
 const [page,setPage]=useState<Page|null>(null);
 const [status,setStatus]=useState("loading");
 useEffect(()=>{
  const controller=new AbortController();setPage(null);setStatus("loading");
  void(async()=>{try{const r=await fetch("/api/seo/landing-pages?slug="+encodeURIComponent(slug||""),{cache:"no-store",signal:controller.signal});
   if(!r.ok){if(!controller.signal.aborted)setStatus(r.status===404?"missing":"error");return;}
   const data:Page=await r.json();if(!controller.signal.aborted){setPage(data);setStatus("ready");}
  }catch{if(!controller.signal.aborted)setStatus("error");}})();
  return()=>controller.abort();
 },[slug]);
 useEffect(()=>{
  if(!page)return;
  document.title=page.metaTitle;
  const meta=document.querySelector('meta[name="description"]');meta?.setAttribute("content",page.description);
  const canonical=document.querySelector('link[rel="canonical"]');canonical?.setAttribute("href","https://autoserwisglabcio.pl/uslugi/"+page.slug);
 },[page]);
 return <><Navbar/><main className="min-h-screen bg-[#0a0a0a] px-5 pb-20 pt-32 text-white"><div className="mx-auto max-w-5xl">
  <nav aria-label="Ścieżka nawigacji" className="mb-8 text-sm text-white/60"><a className="text-[#e0ad31]" href="/">Strona główna</a> / <a className="text-[#e0ad31]" href="/uslugi">Usługi</a>{page&&" / "+page.title}</nav>
  {!page?<div role="status"><h1 className="text-3xl font-bold">{status==="loading"?"Ładowanie usługi…":status==="missing"?"Nie znaleziono usługi":"Nie udało się odczytać usługi"}</h1><a className="mt-4 inline-block text-[#e0ad31]" href="/uslugi">Wróć do usług</a></div>:<>
   <div className="mb-8 text-xs font-bold uppercase tracking-widest text-[#e0ad31]">Auto Serwis Gl@bcio</div>
   <h1 className="font-heading text-4xl font-bold leading-tight sm:text-5xl">{page.title}</h1><p className="mt-5 max-w-3xl text-lg leading-relaxed text-white/70">{page.intro}</p>
   {page.image&&<img className="mt-8 max-h-[440px] w-full object-cover" src={page.image} alt={page.imageAlt}/>}
   <section className="mt-10 border-t border-white/10 pt-8"><h2 className="text-2xl font-bold">Zakres i informacje</h2>{page.body.split(/\n+/).filter(Boolean).map((text,i)=><p key={i} className="mt-4 whitespace-pre-wrap leading-8 text-white/75">{text}</p>)}</section>
   {!!page.faq.length&&<section className="mt-10"><h2 className="mb-4 text-2xl font-bold">Najczęstsze pytania</h2>{page.faq.map((row,i)=><details key={i} className="mb-3 border border-white/10 p-4" open><summary className="cursor-pointer font-bold">{row.question}</summary><p className="mt-3 whitespace-pre-wrap text-white/70">{row.answer}</p></details>)}</section>}
   {!!page.related.length&&<section className="mt-10"><h2 className="text-2xl font-bold">Powiązane realizacje</h2><ul className="mt-4 space-y-3">{page.related.map(r=><li key={r.slug}><a className="text-[#e0ad31] underline" href={"/realizacje/"+encodeURIComponent(r.slug)}>{r.title}</a></li>)}</ul></section>}
   <section className="mt-10 border border-[#dca92c]/30 bg-[#14130f] p-6"><h2 className="text-2xl font-bold">Skontaktuj się z warsztatem</h2><p className="mt-3 text-white/70">Ustal termin i zakres prac.</p><div className="mt-5 flex flex-wrap gap-3"><CallButton className="inline-flex items-center gap-2 bg-[#e0ad31] px-5 py-3 font-bold text-black"><Phone className="h-4 w-4"/>Zadzwoń</CallButton><a className="border border-white/20 px-5 py-3" href="/">Strona warsztatu</a></div></section>
  </>}
 </div></main></>;
}
