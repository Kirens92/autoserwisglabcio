import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import NotFound from "./pages/NotFound";
const Admin = lazy(() => import("./pages/Admin"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AdminEcuTcu = lazy(() => import("./pages/AdminEcuTcu"));
const AdminGoogleReviews = lazy(() => import("./pages/AdminGoogleReviews"));
const AdminSettings = lazy(() => import("./pages/AdminSettings"));
const AdminPartners = lazy(() => import("./pages/AdminPartners"));
import Realizations from "./pages/Realizations";
import RealizationDetail from "./pages/RealizationDetail";
const AdminRealizations = lazy(() => import("./pages/AdminRealizations"));
const AdminSiteContent = lazy(() => import("./pages/AdminSiteContent"));
const AdminSeoCenter = lazy(() => import("./pages/AdminSeoCenter"));
import ServicesPage from "./pages/ServicesPage";
import ServiceLandingPage from "./pages/ServiceLandingPage";
import KnowledgePage from "./pages/KnowledgePage";
import NewHomepage from "./pages/NewHomepage";
import PartnersPage from "./pages/PartnersPage";
import EcuTcuPage from "./pages/EcuTcuPage";
import CookiePolicyPage from "./pages/CookiePolicyPage";
import { PrivacyPolicyPage, TermsPage } from "./pages/LegalPages";
import SiteLegalFooter from "./components/SiteLegalFooter";
import CookieConsent from "./components/CookieConsent";
import AssistantWidget from "./components/AssistantWidget";
import "./pages/CookiePolicyPage.css";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AssistantWidget />
        <Suspense fallback={<div role="status" className="min-h-screen bg-[#0a0a0a] p-8 text-white">Ładowanie panelu…</div>}>
        <Routes>
          {/* Nowy wygląd jest jedyną stroną główną serwisu. */}
          <Route path="/" element={<NewHomepage />} />
          <Route path="/nowa-strona" element={<Navigate to="/" replace />} />

          <Route path="/ecu-tcu" element={<EcuTcuPage />} />
          <Route path="/partnerzy" element={<PartnersPage />} />
          <Route path="/regulamin" element={<TermsPage />} />
          <Route path="/polityka-prywatnosci" element={<PrivacyPolicyPage />} />
          <Route path="/polityka-cookies" element={<CookiePolicyPage />} />

          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/strona" element={<AdminSiteContent />} />
          <Route path="/admin/ecu-tcu" element={<AdminEcuTcu />} />
          <Route path="/admin/uslugi" element={<Admin />} />
          <Route path="/admin/realizacje" element={<AdminRealizations />} />
          <Route path="/admin/partnerzy" element={<AdminPartners />} />
          <Route path="/admin/opinie" element={<AdminGoogleReviews />} />
          <Route path="/admin/seo" element={<Navigate to="/admin/seo-center" replace />} />
          <Route path="/admin/seo-center" element={<AdminSeoCenter />} />
          <Route path="/admin/ustawienia" element={<AdminSettings />} />

          <Route path="/realizacje" element={<Realizations />} />
          <Route path="/realizacje/:slug" element={<RealizationDetail />} />
          <Route path="/uslugi" element={<ServicesPage />} />
          <Route path="/uslugi/:slug" element={<ServiceLandingPage />} />
          <Route path="/poradniki" element={<KnowledgePage />} />
          <Route path="/poradniki/:slug" element={<KnowledgePage />} />

          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        <SiteLegalFooter />
        <CookieConsent />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
