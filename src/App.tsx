import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { Layout } from "@/components/layout/Layout";
import Dashboard from "./pages/Dashboard";
import Klienci from "./pages/Klienci";
import Produkty from "./pages/Produkty";
import Czynnosci from "./pages/Czynnosci";
import Samochody from "./pages/Samochody";
import NotFound from "./pages/NotFound";
import Zamowienia from "./pages/Zamowienia";
import Analizy from "./pages/Analizy";
import Profil from './pages/Index';

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="*" element={<Czynnosci />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/klienci/*" element={<Klienci />} />
              <Route path="/produkty/*" element={<Produkty />} />
              <Route path="/czynnosci/*" element={<Czynnosci />} />
              <Route path="/samochody" element={<Samochody />} />
              <Route path="/zamowienia" element={<Zamowienia />} />
              <Route path="/analizy" element={<Analizy />} />
              <Route path="/profil" element={<Profil />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
