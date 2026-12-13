import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Cpu, Eye, FileText, Handshake, ImagePlus, LayoutDashboard, LogOut, Settings, Star, Wrench, ChevronRight } from "lucide-react";
import logo from "@/assets/nowelogo.png";
import "./AdminPanel.css";

export const adminGroups = [
  { title: "Przegląd", items: [{ href: "/admin", label: "Pulpit", Icon: LayoutDashboard }] },
  { title: "Zarządzanie treścią", items: [
    { href: "/admin/strona", label: "Strony i sekcje", Icon: FileText },
    { href: "/admin/uslugi", label: "Usługi", Icon: Wrench },
    { href: "/admin/ecu-tcu", label: "ECU / TCU", Icon: Cpu },
    { href: "/admin/partnerzy", label: "Partnerzy", Icon: Handshake },
    { href: "/admin/realizacje", label: "Realizacje i zdjęcia", Icon: ImagePlus },
    { href: "/admin/opinie", label: "Opinie Google", Icon: Star },
  ] },
  { title: "Widoczność i system", items: [
    { href: "/admin/seo-center", label: "Centrum SEO", Icon: BarChart3 },
    { href: "/admin/ustawienia", label: "Ustawienia", Icon: Settings },
  ] },
];

type Props = { activePath: string; title: string; eyebrow: string; previewHref?: string; children: ReactNode };
export default function AdminPanelShell({ activePath, title, eyebrow, previewHref = "/", children }: Props) {
  const logout = async () => {
    try {
      const response = await fetch("/api/admin/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      window.location.assign("/admin");
    } catch { window.alert("Nie udało się wylogować. Spróbuj ponownie."); }
  };
  return <main className="gl-cms">
    <aside className="gl-cms-sidebar">
      <Link to="/admin" className="gl-cms-brand"><img src={logo} alt="Auto Serwis Gl@bcio" /><span>Panel administratora</span></Link>
      <nav aria-label="Nawigacja administratora" className="gl-cms-nav">
        {adminGroups.map(group => <div key={group.title} className="gl-cms-group"><p>{group.title}</p>{group.items.map(({href,label,Icon}) => <Link key={href} to={href} aria-current={activePath===href?"page":undefined} className={activePath===href?"gl-cms-link active":"gl-cms-link"}><Icon size={19}/><span>{label}</span>{activePath===href && <ChevronRight size={14} className="ml-auto"/>}</Link>)}</div>)}
      </nav>
      <div className="gl-cms-sidefoot"><a href="/" target="_blank" rel="noreferrer" className="gl-cms-outline"><Eye size={16}/> Podgląd strony</a><small>AutoSerwisGlabcio · CMS</small></div>
    </aside>
    <section className="gl-cms-workspace">
      <header className="gl-cms-header">
        <div><div className="gl-cms-title">{title}</div><div className="gl-cms-subtitle">{eyebrow}</div></div>
        <div className="gl-cms-header-actions"><a href={previewHref} target="_blank" rel="noreferrer" className="gl-cms-outline"><Eye size={16}/><span>Podgląd</span></a><button type="button" className="gl-cms-outline" onClick={logout}><LogOut size={16}/><span>Wyloguj</span></button></div>
      </header>
      <nav className="gl-cms-mobile" aria-label="Nawigacja mobilna">{adminGroups.flatMap(g=>g.items).map(({href,label,Icon})=><Link key={href} to={href} aria-current={activePath===href?"page":undefined} className={activePath===href?"active":""}><Icon size={16}/>{label}</Link>)}</nav>
      {children}
    </section>
  </main>;
}
