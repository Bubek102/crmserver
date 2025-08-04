import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { TrendingUp, Clock, Users, MapPin, Activity, Car, AlertTriangle, CheckCircle, Calendar, BarChart3, Info, Download } from 'lucide-react';
import { usePracownicy } from '@/hooks/usePracownicy';
import { useCzynnosci } from '@/hooks/useCzynnosci';
import { useZamowienia } from '@/hooks/useZamowienia';
import { useProdukty } from '@/hooks/useProdukty';
import { Pracownik, Czynnosc, Samochod, PunktGPS, Zamowienie, Produkt, AnalizaSamochodu } from '@/types';
import { useApiCore } from '@/hooks/useApiCore';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

interface AnalizaGPS {
  id: number;
  id_pracownika: number;
  data_analizy: string;
  zgodnosc_gps: number; // procent zgodności
  rozbieznosci: Array<{
    data: string;
    typ: 'brak_wizyty' | 'brak_gps' | 'czas_rozny';
    opis: string;
    czas_czynnosci?: string;
    czas_gps?: string;
    najlepsze_dopasowanie?: {
      id: number;
      zdarzenie: string;
      lat: string;
      lon: string;
      data: string;
      czas: string;
      okres_komentarz: string;
      okolice: string;
      przebieg_km: string;
      roznica_czasowa: number;
      odleglosc_geograficzna?: number; // Odległość w metrach
    };
  }>;
  szczegolowe_dopasowania: Array<{
    czynnosc: {
      id: number;
      typ_czynnosci: string;
      opis: string;
      data_dnia: string;
      czas_start: string;
      czas_koniec?: string;
      klient_nazwa?: string;
      czas_trwania?: number;
    };
    najblizsze_gps: Array<{
      id: number;
      zdarzenie: string;
      lat: string;
      lon: string;
      data: string;
      czas: string;
      okres_komentarz: string;
      okolice: string;
      przebieg_km: string;
      roznica_czasowa: number;
      odleglosc_geograficzna?: number; // Odległość w metrach
    }>;
    ma_dopasowanie: boolean;
    najlepsze_dopasowanie: {
      id: number;
      zdarzenie: string;
      lat: string;
      lon: string;
      data: string;
      czas: string;
      okres_komentarz: string;
      okolice: string;
      przebieg_km: string;
      roznica_czasowa: number;
      odleglosc_geograficzna?: number; // Odległość w metrach
    } | null;
  }>;
  analiza_dnia: Record<string, {
    data: string;
    start_dnia: {
      czynnosc: {
        id?: number;
        czas?: string;
        opis?: string;
        klient?: string;
        czas_minuty: number;
      };
      gps: {
        id?: number;
        czas?: string;
        lokalizacja?: string;
        czas_minuty: number;
        roznica_minuty: number;
      };
    };
    koniec_dnia: {
      czynnosc: {
        id?: number;
        czas?: string;
        opis?: string;
        klient?: string;
        czas_minuty: number;
      };
      gps: {
        id?: number;
        czas?: string;
        lokalizacja?: string;
        czas_minuty: number;
        roznica_minuty: number;
      };
    };
    statystyki: {
      liczba_czynnosci: number;
      liczba_punktow_gps: number;
      czas_pracy_czynnosci: number;
      czas_pracy_gps: number;
    };
  }>;
  podsumowanie: {
    laczny_czas_pracy: number; // w minutach
    laczny_czas_gps: number; // w minutach
    liczba_wizyt: number;
    liczba_punktow_gps: number;
  };
  statystyki_odleglosci?: {
    liczba_obliczonych_odleglosci: number;
    srednia_odleglosc: number; // w metrach
    min_odleglosc: number; // w metrach
    max_odleglosc: number; // w metrach
    liczba_bliskich_odleglosci: number; // ≤100m
    liczba_srednich_odleglosci: number; // 100-500m
    liczba_dalekich_odleglosci: number; // >500m
  };
}

interface AnalizaCzasuGPS {
  id: number;
  id_pracownika: number;
  data_analizy: string;
  okres_analizy: {
    data_od: string;
    data_do: string;
  };
  statystyki_czasu: {
    laczny_czas_pracy: number; // w minutach
    czas_z_silnikiem: number; // w minutach
    czas_bez_silnika: number; // w minutach
    czas_jazdy: number; // w minutach
    czas_postojow: number; // w minutach
    liczba_rozruchow: number;
    liczba_wylaczen: number;
    liczba_pozycji: number;
  };
  analiza_dzienna: Record<string, {
    data: string;
    start_pracy: string;
    koniec_pracy: string;
    czas_pracy: number; // w minutach
    czas_z_silnikiem: number;
    czas_bez_silnika: number;
    czas_jazdy: number;
    czas_spotkan: number;
    samochod_w_garazu: number;
    liczba_rozruchow: number;
    liczba_wylaczen: number;
    wydajnosc: number; // procent czasu jazdy do czasu z silnikiem
  }>;
  wzorce_pracy: {
    najczesciej_start: string; // godzina
    najczesciej_koniec: string; // godzina
    sredni_czas_pracy: number; // w minutach
    sredni_czas_jazdy: number; // w minutach
    sredni_czas_postojow: number; // w minutach
  };
  szczegolowe_zdarzenia: Array<{
    id: number;
    zdarzenie: string;
    data: string;
    czas: string;
    kategoria: 'rozruch' | 'wylaczenie' | 'jazda' | 'postoj' | 'pozycja';
    czas_trwania?: number; // w minutach, jeśli można obliczyć
  }>;
}

interface AnalizaProduktowa {
  id: number;
  id_pracownika: number;
  data_analizy: string;
  okres_analizy: {
    data_od: string;
    data_do: string;
  };
  statystyki_ogolne: {
    laczna_liczba_zamowien: number;
    laczna_wartosc_sprzedazy: number;
    laczna_liczba_produktow: number;
    srednia_wartosc_zamowienia: number;
    liczba_klientow: number;
    liczba_roznych_produktow: number;
  };
  top_produkty: Array<{
    id_produktu: number;
    nazwa_produktu: string;
    kategoria?: string;
    laczna_ilosc: number;
    laczna_wartosc: number;
    liczba_zamowien: number;
    srednia_cena: number;
    procent_udzialu: number; // procent udziału w całkowitej sprzedaży
  }>;
  top_klienci: Array<{
    id_klienta: number;
    nazwa_klienta: string;
    laczna_wartosc: number;
    liczba_zamowien: number;
    liczba_produktow: number;
    srednia_wartosc_zamowienia: number;
    procent_udzialu: number; // procent udziału w całkowitej sprzedaży
  }>;
  analiza_miesieczna: Record<string, {
    miesiac: string;
    liczba_zamowien: number;
    wartosc_sprzedazy: number;
    liczba_produktow: number;
    top_produkt: {
      nazwa: string;
      ilosc: number;
      wartosc: number;
    };
  }>;
  analiza_kategorii: Array<{
    kategoria: string;
    laczna_ilosc: number;
    laczna_wartosc: number;
    liczba_produktow: number;
    procent_udzialu: number;
  }>;
  wzorce_sprzedazy: {
    najlepszy_dzien: string;
    najlepszy_miesiac: string;
    srednia_dzienna_sprzedaz: number;
    srednia_miesieczna_sprzedaz: number;
    najwyzsza_wartosc_zamowienia: number;
    najnizsza_wartosc_zamowienia: number;
  };
  szczegolowe_zamowienia: Array<{
    id_zamowienia: number;
    data_utworzenia: string;
    status: string;
    wartosc_calkowita: number;
    liczba_produktow: number;
    klient_nazwa: string;
    produkty: Array<{
      nazwa: string;
      ilosc: number;
      cena_jednostkowa: number;
      wartosc: number;
    }>;
  }>;
}



type TypAnalizy = 'jednodniowa' | 'tygodniowa' | 'miesieczna';
type RodzajAnalizy = 'gps' | 'produktowa' | 'samochodu';

const Analizy: React.FC = () => {
  const [displayedEvents, setDisplayedEvents] = useState(50);
  
  // Funkcja do formatowania czasu w formacie "X h Y min"
  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours} h ${mins} min`;
  };

  const [selectedEmployee, setSelectedEmployee] = useState<string>('');
  const [selectedDateFrom, setSelectedDateFrom] = useState<string>('');
  const [selectedDateTo, setSelectedDateTo] = useState<string>('');
  const [analysisResult, setAnalysisResult] = useState<AnalizaGPS | null>(null);
  const [produktAnalysisResult, setProduktAnalysisResult] = useState<AnalizaProduktowa | null>(null);
  const [samochodAnalysisResult, setSamochodAnalysisResult] = useState<AnalizaSamochodu | null>(null);
  const [gpsPoints, setGpsPoints] = useState<PunktGPS[]>([]);
  const [loading, setLoading] = useState(false);
  const [typAnalizy, setTypAnalizy] = useState<TypAnalizy>('tygodniowa');
  const [rodzajAnalizy, setRodzajAnalizy] = useState<RodzajAnalizy>('gps');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('');

  // Hooki do pobierania danych
  const { data: pracownicy, loading: loadingPracownicy } = usePracownicy();
  const { data: czynnosci, loading: loadingCzynnosci } = useCzynnosci();
  const { data: zamowienia, loading: loadingZamowienia } = useZamowienia(selectedEmployee ? parseInt(selectedEmployee) : undefined);
  const { data: produkty, loading: loadingProdukty } = useProdukty();

  const selectedPracownik = pracownicy?.find(p => p.id.toString() === selectedEmployee);
  const selectedSamochod = selectedPracownik?.samochod;

  // Ustaw domyślne daty na podstawie typu analizy
  useEffect(() => {
    const today = new Date();
    
    switch (typAnalizy) {
      case 'jednodniowa':
        setSelectedDate(today.toISOString().split('T')[0]);
        setSelectedDateFrom(today.toISOString().split('T')[0]);
        setSelectedDateTo(today.toISOString().split('T')[0]);
        break;
      case 'tygodniowa':
        const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
        setSelectedWeek(today.toISOString().split('T')[0]);
        setSelectedDateFrom(weekAgo.toISOString().split('T')[0]);
        setSelectedDateTo(today.toISOString().split('T')[0]);
        break;
      case 'miesieczna':
        const monthAgo = new Date(today.getFullYear(), today.getMonth() - 1, today.getDate());
        setSelectedMonth(today.toISOString().split('T')[0]);
        setSelectedDateFrom(monthAgo.toISOString().split('T')[0]);
        setSelectedDateTo(today.toISOString().split('T')[0]);
        break;
    }
  }, [typAnalizy]);

  // Aktualizuj daty gdy zmienia się wybór okresu
  useEffect(() => {
    switch (typAnalizy) {
      case 'jednodniowa':
        if (selectedDate) {
          setSelectedDateFrom(selectedDate);
          setSelectedDateTo(selectedDate);
        }
        break;
      case 'tygodniowa':
        if (selectedWeek) {
          const weekStart = new Date(selectedWeek);
          weekStart.setDate(weekStart.getDate() - 7);
          setSelectedDateFrom(weekStart.toISOString().split('T')[0]);
          setSelectedDateTo(selectedWeek);
        }
        break;
      case 'miesieczna':
        if (selectedMonth) {
          const monthStart = new Date(selectedMonth);
          monthStart.setMonth(monthStart.getMonth() - 1);
          setSelectedDateFrom(monthStart.toISOString().split('T')[0]);
          setSelectedDateTo(selectedMonth);
        }
        break;
    }
  }, [selectedDate, selectedWeek, selectedMonth, typAnalizy]);

  // Resetuj analizy gdy zmienia się pracownik, okres lub rodzaj analizy
  useEffect(() => {
    setAnalysisResult(null);
  }, [selectedEmployee, selectedDateFrom, selectedDateTo, rodzajAnalizy]);

  // Pobierz punkty GPS gdy zmieni się okres lub samochód
  useEffect(() => {
    if (selectedSamochod && selectedDateFrom && selectedDateTo) {
      fetchGpsPoints();
    }
  }, [selectedSamochod, selectedDateFrom, selectedDateTo]);

  // Funkcja do pobierania punktów GPS z wybranego okresu
  const fetchGpsPoints = async () => {
    if (!selectedSamochod || !selectedDateFrom || !selectedDateTo) return;

    try {
      const response = await fetch(`/api/samochody/${selectedSamochod.id}/punkty-gps?data_od=${selectedDateFrom}&data_do=${selectedDateTo}`);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setGpsPoints(data);
    } catch (error) {
      console.error('Błąd pobierania punktów GPS:', error);
      setGpsPoints([]);
    }
  };

  // Funkcja do analizy produktowej
  const performProductAnalysis = (zamowienia: Zamowienie[], produkty: Produkt[], dataOd: string, dataDo: string, idPracownika: number): AnalizaProduktowa => {
    // Filtruj zamówienia z wybranego okresu i odpowiednich statusów
    const zamowieniaZOkresu = zamowienia.filter(z => {
      const dataZamowienia = new Date(z.data_utworzenia);
      const dataOdDate = new Date(dataOd);
      const dataDoDate = new Date(dataDo);
      const odpowiednieStatusy = ['wysłany', 'w realizacji', 'zatwierdzone', 'zrealizowane'];
      
      const wOkresie = dataZamowienia >= dataOdDate && dataZamowienia <= dataDoDate;
      const odpowiedniStatus = odpowiednieStatusy.includes(z.status);
      
      console.log(`Zamówienie ${z.id}: data=${z.data_utworzenia}, status=${z.status}, wOkresie=${wOkresie}, odpowiedniStatus=${odpowiedniStatus}`);
      
      return wOkresie && odpowiedniStatus;
    });
    
    console.log('📋 Zamówienia po filtrowaniu:', zamowieniaZOkresu);
    console.log('🔍 Analiza produktowa - idPracownika:', idPracownika);
    
    // Sprawdź czy zamówienia są dla właściwego pracownika
    if (zamowieniaZOkresu.length > 0) {
      const pracownicyWZamowieniach = [...new Set(zamowieniaZOkresu.map(z => z.id_pracownika))];
      console.log('🔍 Pracownicy w zamówieniach po filtrowaniu:', pracownicyWZamowieniach);
      console.log('🔍 Czy wszystkie zamówienia są dla właściwego pracownika:', pracownicyWZamowieniach.every(p => p == idPracownika));
    }

    // Oblicz statystyki ogólne
    const lacznaWartoscSprzedazy = zamowieniaZOkresu.reduce((sum, z) => sum + (z.wartosc_calkowita || 0), 0);
    const lacznaLiczbaProduktow = zamowieniaZOkresu.reduce((sum, z) => sum + z.pozycje_zamowienia.length, 0);
    const unikalniKlienci = new Set(zamowieniaZOkresu.map(z => z.id_klienta).filter(Boolean));
    const unikalneProdukty = new Set(zamowieniaZOkresu.flatMap(z => z.pozycje_zamowienia.map(p => p.id_produktu)));

    // Analiza produktów
    const produktStats = new Map<number, {
      id_produktu: number;
      nazwa_produktu: string;
      kategoria?: string;
      laczna_ilosc: number;
      laczna_wartosc: number;
      liczba_zamowien: number[];
      ceny: number[];
    }>();

    zamowieniaZOkresu.forEach(zamowienie => {
      zamowienie.pozycje_zamowienia.forEach(pozycja => {
        const produkt = produkty.find(p => p.id === pozycja.id_produktu);
        if (!produkt) return;

        const existing = produktStats.get(pozycja.id_produktu);
        if (existing) {
          existing.laczna_ilosc += pozycja.ilosc;
          existing.laczna_wartosc += (pozycja.cena_jednostkowa || 0) * pozycja.ilosc;
          existing.ceny.push(pozycja.cena_jednostkowa || 0);
          if (!existing.liczba_zamowien.includes(zamowienie.id)) {
            existing.liczba_zamowien.push(zamowienie.id);
          }
        } else {
          produktStats.set(pozycja.id_produktu, {
            id_produktu: pozycja.id_produktu,
            nazwa_produktu: produkt.nazwa,
            kategoria: produkt.kategoria,
            laczna_ilosc: pozycja.ilosc,
            laczna_wartosc: (pozycja.cena_jednostkowa || 0) * pozycja.ilosc,
            liczba_zamowien: [zamowienie.id],
            ceny: [pozycja.cena_jednostkowa || 0]
          });
        }
      });
    });

    // Analiza klientów
    const klientStats = new Map<number, {
      id_klienta: number;
      nazwa_klienta: string;
      laczna_wartosc: number;
      liczba_zamowien: number;
      liczba_produktow: number;
      wartosci_zamowien: number[];
    }>();

    zamowieniaZOkresu.forEach(zamowienie => {
      if (!zamowienie.id_klienta || !zamowienie.klient) return;

      const existing = klientStats.get(zamowienie.id_klienta);
      if (existing) {
        existing.laczna_wartosc += zamowienie.wartosc_calkowita || 0;
        existing.liczba_zamowien += 1;
        existing.liczba_produktow += zamowienie.pozycje_zamowienia.length;
        existing.wartosci_zamowien.push(zamowienie.wartosc_calkowita || 0);
      } else {
        klientStats.set(zamowienie.id_klienta, {
          id_klienta: zamowienie.id_klienta,
          nazwa_klienta: zamowienie.klient.nazwa_firmy,
          laczna_wartosc: zamowienie.wartosc_calkowita || 0,
          liczba_zamowien: 1,
          liczba_produktow: zamowienie.pozycje_zamowienia.length,
          wartosci_zamowien: [zamowienie.wartosc_calkowita || 0]
        });
      }
    });

    // Analiza miesięczna
    const miesieczneStats = new Map<string, {
      miesiac: string;
      liczba_zamowien: number;
      wartosc_sprzedazy: number;
      liczba_produktow: number;
      produkty: Map<number, { nazwa: string; ilosc: number; wartosc: number }>;
    }>();

    zamowieniaZOkresu.forEach(zamowienie => {
      const miesiac = new Date(zamowienie.data_utworzenia).toLocaleDateString('pl-PL', { year: 'numeric', month: 'long' });
      const existing = miesieczneStats.get(miesiac);
      
      if (existing) {
        existing.liczba_zamowien += 1;
        existing.wartosc_sprzedazy += zamowienie.wartosc_calkowita || 0;
        existing.liczba_produktow += zamowienie.pozycje_zamowienia.length;
        
        if (zamowienie.pozycje_zamowienia.length > 0) {
          zamowienie.pozycje_zamowienia.forEach(pozycja => {
            const produkt = produkty.find(p => p.id === pozycja.id_produktu);
            if (!produkt) return;

            const existingProdukt = existing.produkty.get(pozycja.id_produktu);
            if (existingProdukt) {
              existingProdukt.ilosc += pozycja.ilosc;
              existingProdukt.wartosc += (pozycja.cena_jednostkowa || 0) * pozycja.ilosc;
            } else {
              existing.produkty.set(pozycja.id_produktu, {
                nazwa: produkt.nazwa,
                ilosc: pozycja.ilosc,
                wartosc: (pozycja.cena_jednostkowa || 0) * pozycja.ilosc
              });
            }
          });
        }
      } else {
        const produktyMap = new Map();
        if (zamowienie.pozycje_zamowienia.length > 0) {
          zamowienie.pozycje_zamowienia.forEach(pozycja => {
            const produkt = produkty.find(p => p.id === pozycja.id_produktu);
            if (produkt) {
              produktyMap.set(pozycja.id_produktu, {
                nazwa: produkt.nazwa,
                ilosc: pozycja.ilosc,
                wartosc: (pozycja.cena_jednostkowa || 0) * pozycja.ilosc
              });
            }
          });
        }

        miesieczneStats.set(miesiac, {
          miesiac,
          liczba_zamowien: 1,
          wartosc_sprzedazy: zamowienie.wartosc_calkowita || 0,
          liczba_produktow: zamowienie.pozycje_zamowienia.length,
          produkty: produktyMap
        });
      }
    });

    // Analiza kategorii
    const kategoriaStats = new Map<string, {
      kategoria: string;
      laczna_ilosc: number;
      laczna_wartosc: number;
      liczba_produktow: number;
    }>();

    zamowieniaZOkresu.forEach(zamowienie => {
      zamowienie.pozycje_zamowienia.forEach(pozycja => {
        const produkt = produkty.find(p => p.id === pozycja.id_produktu);
        if (!produkt || !produkt.kategoria) return;

        const existing = kategoriaStats.get(produkt.kategoria);
        if (existing) {
          existing.laczna_ilosc += pozycja.ilosc;
          existing.laczna_wartosc += (pozycja.cena_jednostkowa || 0) * pozycja.ilosc;
          existing.liczba_produktow += 1;
        } else {
          kategoriaStats.set(produkt.kategoria, {
            kategoria: produkt.kategoria,
            laczna_ilosc: pozycja.ilosc,
            laczna_wartosc: (pozycja.cena_jednostkowa || 0) * pozycja.ilosc,
            liczba_produktow: 1
          });
        }
      });
    });

    // Wzorce sprzedaży
    const dzienneWartosci = new Map<string, number>();
    const miesieczneWartosci = new Map<string, number>();
    const wartosciZamowien: number[] = [];

    zamowieniaZOkresu.forEach(zamowienie => {
      const dzien = new Date(zamowienie.data_utworzenia).toLocaleDateString('pl-PL');
      const miesiac = new Date(zamowienie.data_utworzenia).toLocaleDateString('pl-PL', { year: 'numeric', month: 'long' });
      const wartosc = zamowienie.wartosc_calkowita || 0;

      dzienneWartosci.set(dzien, (dzienneWartosci.get(dzien) || 0) + wartosc);
      miesieczneWartosci.set(miesiac, (miesieczneWartosci.get(miesiac) || 0) + wartosc);
      wartosciZamowien.push(wartosc);
    });

    const najlepszyDzien = dzienneWartosci.size > 0 ? Array.from(dzienneWartosci.entries()).reduce((a, b) => a[1] > b[1] ? a : b)[0] : 'Brak danych';
    const najlepszyMiesiac = miesieczneWartosci.size > 0 ? Array.from(miesieczneWartosci.entries()).reduce((a, b) => a[1] > b[1] ? a : b)[0] : 'Brak danych';

    return {
      id: Date.now(),
      id_pracownika: idPracownika,
      data_analizy: new Date().toISOString(),
      okres_analizy: { data_od: dataOd, data_do: dataDo },
      statystyki_ogolne: {
        laczna_liczba_zamowien: zamowieniaZOkresu.length,
        laczna_wartosc_sprzedazy: lacznaWartoscSprzedazy,
        laczna_liczba_produktow: lacznaLiczbaProduktow,
        srednia_wartosc_zamowienia: zamowieniaZOkresu.length > 0 ? lacznaWartoscSprzedazy / zamowieniaZOkresu.length : 0,
        liczba_klientow: unikalniKlienci.size,
        liczba_roznych_produktow: unikalneProdukty.size
      },
      top_produkty: produktStats.size > 0 ? Array.from(produktStats.values())
        .map(p => ({
          ...p,
          liczba_zamowien: p.liczba_zamowien.length,
          srednia_cena: p.ceny.length > 0 ? p.ceny.reduce((a, b) => a + b, 0) / p.ceny.length : 0,
          procent_udzialu: lacznaWartoscSprzedazy > 0 ? (p.laczna_wartosc / lacznaWartoscSprzedazy) * 100 : 0
        }))
        .sort((a, b) => b.laczna_wartosc - a.laczna_wartosc)
        .slice(0, 10) : [],
      top_klienci: klientStats.size > 0 ? Array.from(klientStats.values())
        .map(k => ({
          ...k,
          srednia_wartosc_zamowienia: k.wartosci_zamowien.length > 0 ? k.wartosci_zamowien.reduce((a, b) => a + b, 0) / k.wartosci_zamowien.length : 0,
          procent_udzialu: lacznaWartoscSprzedazy > 0 ? (k.laczna_wartosc / lacznaWartoscSprzedazy) * 100 : 0
        }))
        .sort((a, b) => b.laczna_wartosc - a.laczna_wartosc)
        .slice(0, 10) : [],
      analiza_miesieczna: miesieczneStats.size > 0 ? Object.fromEntries(
        Array.from(miesieczneStats.entries()).map(([miesiac, stats]) => [
          miesiac,
          {
            ...stats,
            produkty: undefined,
            top_produkt: stats.produkty.size > 0 ? Array.from(stats.produkty.values())
              .sort((a, b) => b.wartosc - a.wartosc)[0] : { nazwa: 'Brak', ilosc: 0, wartosc: 0 }
          }
        ])
      ) : {},
      analiza_kategorii: kategoriaStats.size > 0 ? Array.from(kategoriaStats.values())
        .map(k => ({
          ...k,
          procent_udzialu: lacznaWartoscSprzedazy > 0 ? (k.laczna_wartosc / lacznaWartoscSprzedazy) * 100 : 0
        }))
        .sort((a, b) => b.laczna_wartosc - a.laczna_wartosc) : [],
      wzorce_sprzedazy: {
        najlepszy_dzien: najlepszyDzien,
        najlepszy_miesiac: najlepszyMiesiac,
        srednia_dzienna_sprzedaz: dzienneWartosci.size > 0 ? Array.from(dzienneWartosci.values()).reduce((a, b) => a + b, 0) / dzienneWartosci.size : 0,
        srednia_miesieczna_sprzedaz: miesieczneWartosci.size > 0 ? Array.from(miesieczneWartosci.values()).reduce((a, b) => a + b, 0) / miesieczneWartosci.size : 0,
        najwyzsza_wartosc_zamowienia: wartosciZamowien.length > 0 ? Math.max(...wartosciZamowien) : 0,
        najnizsza_wartosc_zamowienia: wartosciZamowien.length > 0 ? Math.min(...wartosciZamowien) : 0
      },
      szczegolowe_zamowienia: zamowieniaZOkresu.length > 0 ? zamowieniaZOkresu.map(z => ({
        id_zamowienia: z.id,
        data_utworzenia: z.data_utworzenia,
        status: z.status,
        wartosc_calkowita: z.wartosc_calkowita || 0,
        liczba_produktow: z.pozycje_zamowienia.length,
        klient_nazwa: z.klient?.nazwa_firmy || 'Brak klienta',
        produkty: z.pozycje_zamowienia.map(p => {
          const produkt = produkty.find(prod => prod.id === p.id_produktu);
          return {
            nazwa: produkt?.nazwa || 'Nieznany produkt',
            ilosc: p.ilosc,
            cena_jednostkowa: p.cena_jednostkowa || 0,
            wartosc: (p.cena_jednostkowa || 0) * p.ilosc
          };
        })
      })) : []
    };
  };

  // Funkcja do analizy porównawczej
  const performAnalysis = async () => {
    setDisplayedEvents(50); // Reset do pierwszych 50 zdarzeń
    if (!selectedEmployee || !selectedDateFrom || !selectedDateTo) {
      alert('Proszę wybrać wszystkie wymagane pola');
      return;
    }

    // Sprawdź czy dla analizy GPS jest wymagany samochód
    if (rodzajAnalizy === 'gps' && !selectedSamochod) {
      alert('Analiza GPS wymaga przypisanego samochodu z GPS');
      return;
    }

    setLoading(true);
    try {
      if (rodzajAnalizy === 'gps') {
        // Wywołaj endpoint analizy GPS
        const response = await fetch('/api/analiza-gps', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            id_pracownika: selectedEmployee,
            data_od: selectedDateFrom,
            data_do: selectedDateTo,
            id_samochodu: selectedSamochod?.id
          })
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const analysis = await response.json();
        setAnalysisResult(analysis);

      } else if (rodzajAnalizy === 'produktowa') {
        // Analiza produktowa - wykonujemy lokalnie
        if (!zamowienia || !produkty) {
          alert('Brak danych o zamówieniach lub produktach');
          return;
        }

        console.log('🔍 Analiza produktowa - dane wejściowe:');
        console.log('Zamówienia:', zamowienia);
        console.log('Liczba zamówień:', zamowienia?.length);
        console.log('Produkty:', produkty);
        console.log('Okres:', { od: selectedDateFrom, do: selectedDateTo });
        console.log('Pracownik:', selectedEmployee);
        console.log('ID pracownika:', selectedEmployee ? parseInt(selectedEmployee) : undefined);
        
        // Sprawdź czy zamówienia są dla właściwego pracownika
        if (zamowienia && zamowienia.length > 0) {
          console.log('🔍 Sprawdzanie pracowników w zamówieniach:');
          const pracownicyWZamowieniach = [...new Set(zamowienia.map(z => z.id_pracownika))];
          console.log('Pracownicy w zamówieniach:', pracownicyWZamowieniach);
          console.log('Oczekiwany pracownik:', selectedEmployee ? parseInt(selectedEmployee) : undefined);
        }

        const analizaProduktowa = performProductAnalysis(zamowienia, produkty, selectedDateFrom, selectedDateTo, parseInt(selectedEmployee));
        
        console.log('📊 Wynik analizy produktowej:', analizaProduktowa);
        
        setProduktAnalysisResult(analizaProduktowa);
        setAnalysisResult(null); // Wyczyść poprzednie wyniki GPS
      } else if (rodzajAnalizy === 'samochodu') {
        // Analiza samochodu
        if (!selectedSamochod) {
          alert('Analiza samochodu wymaga przypisanego samochodu z GPS');
          return;
        }

        const response = await fetch('/api/analiza-samochodu', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            id_samochodu: selectedSamochod.id,
            data_od: selectedDateFrom,
            data_do: selectedDateTo
          })
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const analysis = await response.json();
        setSamochodAnalysisResult(analysis);
        setAnalysisResult(null); // Wyczyść poprzednie wyniki GPS
      }
    } catch (error) {
      console.error('Błąd podczas analizy:', error);
      alert('Wystąpił błąd podczas analizy danych');
    } finally {
      setLoading(false);
    }
  };

  // Funkcja pomocnicza do formatowania dat
  const formatDateRange = () => {
    const from = new Date(selectedDateFrom);
    const to = new Date(selectedDateTo);
    
    if (typAnalizy === 'jednodniowa') {
      return from.toLocaleDateString('pl-PL');
    } else if (typAnalizy === 'tygodniowa') {
      return `${from.toLocaleDateString('pl-PL')} - ${to.toLocaleDateString('pl-PL')}`;
    } else {
      return `${from.toLocaleDateString('pl-PL')} - ${to.toLocaleDateString('pl-PL')}`;
    }
  };

  // Funkcja do generowania PDF dla analizy samochodu
  const generateSamochodPDF = async () => {
    if (!samochodAnalysisResult) return;

    try {
      const element = document.getElementById('samochod-analysis-content');
      if (!element) {
        alert('Nie można znaleźć zawartości do eksportu');
        return;
      }

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      const fileName = `analiza_samochodu_${selectedSamochod?.numer_rejestracyjny}_${formatDateRange().replace(/\s/g, '_')}.pdf`;
      pdf.save(fileName);
    } catch (error) {
      console.error('Błąd podczas generowania PDF:', error);
      alert('Wystąpił błąd podczas generowania PDF');
    }
  };

  // Funkcja do generowania PDF dla analizy GPS
  const generateGPSPDF = async () => {
    if (!analysisResult) return;

    try {
      const element = document.getElementById('gps-analysis-content');
      if (!element) {
        alert('Nie można znaleźć zawartości do eksportu');
        return;
      }

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      const selectedPracownik = pracownicy?.find(p => p.id.toString() === selectedEmployee);
      const fileName = `analiza_gps_${selectedPracownik?.imie}_${selectedPracownik?.nazwisko}_${formatDateRange().replace(/\s/g, '_')}.pdf`;
      pdf.save(fileName);
    } catch (error) {
      console.error('Błąd podczas generowania PDF:', error);
      alert('Wystąpił błąd podczas generowania PDF');
    }
  };

  // Funkcja do generowania PDF dla analizy produktowej
  const generateProduktowaPDF = async () => {
    if (!produktAnalysisResult) return;

    try {
      const element = document.getElementById('produktowa-analysis-content');
      if (!element) {
        alert('Nie można znaleźć zawartości do eksportu');
        return;
      }

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      const selectedPracownik = pracownicy?.find(p => p.id.toString() === selectedEmployee);
      const fileName = `analiza_produktowa_${selectedPracownik?.imie}_${selectedPracownik?.nazwisko}_${formatDateRange().replace(/\s/g, '_')}.pdf`;
      pdf.save(fileName);
    } catch (error) {
      console.error('Błąd podczas generowania PDF:', error);
      alert('Wystąpił błąd podczas generowania PDF');
    }
  };

  // Przygotuj dane dla wykresów
  const prepareChartData = () => {
    if (!analysisResult) return [];

    const dailyData = (analysisResult.rozbieznosci || []).reduce((acc, roz) => {
      const date = roz.data;
      const formattedDate = new Date(date).toLocaleDateString('pl-PL');
      if (!acc[formattedDate]) {
        acc[formattedDate] = { data: formattedDate, rozbieznosci: 0, zgodne: 0 };
      }
      acc[formattedDate].rozbieznosci++;
      return acc;
    }, {} as Record<string, { data: string; rozbieznosci: number; zgodne: number }>);

    return Object.values(dailyData);
  };

  const chartData = prepareChartData();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Analizy pracowników</h1>
          <p className="text-muted-foreground">Szczegółowe raporty i porównanie z danymi GPS</p>
        </div>
      </div>

      {/* Selection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-sm">
              <Users className="w-4 h-4" />
              <span>Pracownik</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
              <SelectTrigger>
                <SelectValue placeholder="Wybierz pracownika..." />
              </SelectTrigger>
              <SelectContent>
                {pracownicy?.map((pracownik) => (
                  <SelectItem key={pracownik.id} value={pracownik.id.toString()}>
                    {pracownik.imie} {pracownik.nazwisko}
                    {pracownik.samochod && ` (${pracownik.samochod.numer_rejestracyjny})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-sm">
              <BarChart3 className="w-4 h-4" />
              <span>Rodzaj analizy</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Select value={rodzajAnalizy} onValueChange={(value: RodzajAnalizy) => setRodzajAnalizy(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Wybierz rodzaj analizy..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gps">Analiza GPS</SelectItem>
                <SelectItem value="produktowa">Analiza produktowa</SelectItem>
                <SelectItem value="samochodu">Analiza samochodu</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-sm">
              <Activity className="w-4 h-4" />
              <span>Typ analizy</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Select value={typAnalizy} onValueChange={(value: TypAnalizy) => setTypAnalizy(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Wybierz typ analizy..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="jednodniowa">Analiza jednodniowa</SelectItem>
                <SelectItem value="tygodniowa">Analiza tygodniowa</SelectItem>
                <SelectItem value="miesieczna">Analiza miesięczna</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-sm">
              <Calendar className="w-4 h-4" />
              <span>Okres analizy</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {typAnalizy === 'jednodniowa' && (
              <div>
                <label className="text-xs text-muted-foreground">Data</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full p-2 border rounded"
                />
              </div>
            )}
            
            {typAnalizy === 'tygodniowa' && (
              <div>
                <label className="text-xs text-muted-foreground">Do dnia</label>
                <input
                  type="date"
                  value={selectedWeek}
                  onChange={(e) => setSelectedWeek(e.target.value)}
                  className="w-full p-2 border rounded"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Analiza obejmie 7 dni wstecz od wybranej daty
                </p>
              </div>
            )}
            
            {typAnalizy === 'miesieczna' && (
              <div>
                <label className="text-xs text-muted-foreground">Do dnia</label>
                <input
                  type="date"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-full p-2 border rounded"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Analiza obejmie 30 dni wstecz od wybranej daty
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Wyświetl wybrany okres */}
      {selectedDateFrom && selectedDateTo && (
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center space-x-2 text-sm">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span className="font-medium">Wybrany okres:</span>
              <span className="text-muted-foreground">{formatDateRange()}</span>
              <span className="text-muted-foreground">•</span>
              <span className="font-medium">Rodzaj analizy:</span>
              <span className="text-muted-foreground">
                {rodzajAnalizy === 'gps' ? 'Analiza GPS' : 
                 'Analiza produktowa'}
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Informacja o samochodzie i statusie GPS - tylko dla analizy GPS */}
      {rodzajAnalizy === 'gps' && selectedPracownik && !selectedSamochod && (
        <Card>
          <CardContent className="text-center py-8">
            <Car className="w-12 h-12 mx-auto mb-4 text-orange-600" />
            <h3 className="text-lg font-medium mb-2">Brak przypisanego samochodu</h3>
            <p className="text-muted-foreground">
              Pracownik {selectedPracownik.imie} {selectedPracownik.nazwisko} nie ma przypisanego samochodu z GPS.
              Nie można przeprowadzić analizy GPS.
            </p>
          </CardContent>
        </Card>
      )}

      {rodzajAnalizy === 'gps' && selectedSamochod && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <MapPin className="w-5 h-5" />
              <span>Dane GPS</span>
            </CardTitle>
            <CardDescription>
              Automatyczne pobieranie punktów GPS dla samochodu {selectedSamochod.numer_rejestracyjny} z wybranego okresu
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="p-3 bg-blue-50 rounded-lg">
                <p className="text-sm font-medium text-blue-900">
                  Samochód: {selectedSamochod.numer_rejestracyjny}
                </p>
                <p className="text-xs text-blue-700">
                  Ostatnia aktualizacja: {selectedSamochod.ostatnia_aktualizacja_raportu ? 
                    new Date(selectedSamochod.ostatnia_aktualizacja_raportu).toLocaleString('pl-PL', {
                      year: 'numeric',
                      month: '2-digit',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit'
                    }) : 
                    'Brak danych'}
                </p>
                <p className="text-xs text-blue-700 mt-1">
                  Pobrane punkty GPS: {gpsPoints.length}
                </p>
              </div>
              
              {gpsPoints.length === 0 && selectedDateFrom && selectedDateTo && (
                <div className="p-3 bg-yellow-50 rounded-lg">
                  <p className="text-sm text-yellow-800">
                    Brak danych GPS dla wybranego okresu. Sprawdź czy samochód był aktywny w tym czasie.
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}



      {/* Informacja o analizie produktowej */}
      {rodzajAnalizy === 'produktowa' && (
        <Card>
          <CardContent className="text-center py-8">
            <BarChart3 className="w-12 h-12 mx-auto mb-4 text-green-600" />
            <h3 className="text-lg font-medium mb-2">Analiza produktowa</h3>
            <p className="text-muted-foreground">
              Analiza sprzedaży produktów, porównanie pracowników z ich zamówieniami,
              najlepiej sprzedające się produkty i wzorce sprzedaży.
            </p>
          </CardContent>
        </Card>
      )}



      {/* Analysis Button */}
      {((selectedEmployee && selectedDateFrom && selectedDateTo) || 
        (rodzajAnalizy === 'samochodu' && selectedSamochod && selectedDateFrom && selectedDateTo)) && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col space-y-4">
              <Button 
                onClick={performAnalysis} 
                disabled={loading}
                className="w-full md:w-auto"
              >
                {loading ? 'Analizuję...' : `Przeprowadź ${
                  rodzajAnalizy === 'gps' ? 'analizę GPS' : 
                  rodzajAnalizy === 'samochodu' ? 'analizę samochodu' :
                  'analizę produktową'
                }`}
              </Button>
              
              {/* Informacja o resetowaniu analizy */}
              {!analysisResult && (
                <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                  <Info className="w-4 h-4" />
                  <span>
                    Wybierz pracownika, okres i kliknij przycisk powyżej, aby przeprowadzić analizę.
                    {rodzajAnalizy === 'produktowa' && ' Analiza uwzględni tylko zamówienia o statusach: wysłany, w realizacji, zatwierdzone, zrealizowane.'}
                  </span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Analysis Results - tylko dla analizy GPS */}
      {analysisResult && rodzajAnalizy === 'gps' && (
        <div id="gps-analysis-content">
          <>
          {/* Informacja o analizie */}
          <Card className="mb-6">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                  <Info className="w-4 h-4" />
                  <span>
                    Analiza GPS dla pracownika: <strong>{selectedPracownik?.imie} {selectedPracownik?.nazwisko}</strong> 
                    w okresie: <strong>{formatDateRange()}</strong>
                  </span>
                </div>
                <Button 
                  onClick={generateGPSPDF}
                  variant="outline"
                  size="sm"
                  className="flex items-center space-x-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Pobierz PDF</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Zgodność GPS</CardTitle>
                {analysisResult.zgodnosc_gps >= 80 ? (
                  <CheckCircle className="h-4 w-4 text-green-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-orange-600" />
                )}
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{analysisResult.zgodnosc_gps}%</div>
                <p className="text-xs text-muted-foreground">
                  {analysisResult.zgodnosc_gps >= 80 ? 'Wysoka zgodność' : 'Wymaga uwagi'}
                </p>
              </CardContent>
            </Card>

            {analysisResult.statystyki_odleglosci && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Odległości geograficzne</CardTitle>
                  <MapPin className="h-4 w-4 text-blue-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{analysisResult.statystyki_odleglosci.liczba_obliczonych_odleglosci}</div>
                  <p className="text-xs text-muted-foreground">
                    Średnia: {analysisResult.statystyki_odleglosci.srednia_odleglosc >= 1000 
                      ? `${(analysisResult.statystyki_odleglosci.srednia_odleglosc / 1000).toFixed(1)} km`
                      : `${analysisResult.statystyki_odleglosci.srednia_odleglosc} m`}
                  </p>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Czas pracy (czynności)</CardTitle>
                <Clock className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {formatTime(analysisResult.podsumowanie.laczny_czas_pracy)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {analysisResult.podsumowanie.liczba_wizyt} wizyt
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Czas GPS</CardTitle>
                <MapPin className="h-4 w-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {formatTime(analysisResult.podsumowanie.laczny_czas_gps)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {analysisResult.podsumowanie.liczba_punktow_gps} punktów
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Rozbieżności</CardTitle>
                <AlertTriangle className="h-4 w-4 text-red-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{analysisResult.rozbieznosci.length}</div>
                <p className="text-xs text-muted-foreground">
                  Wymagają weryfikacji
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <TrendingUp className="w-5 h-5" />
                  <span>Rozbieżności dzienne</span>
                </CardTitle>
                <CardDescription>
                  Liczba rozbieżności między czynnościami a danymi GPS
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="data" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="rozbieznosci" fill="#ef4444" name="Rozbieżności" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Podział rozbieżności</CardTitle>
                <CardDescription>
                  Typy rozbieżności między czynnościami a GPS
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Brak GPS', value: analysisResult.rozbieznosci.filter(r => r.typ === 'brak_gps').length, color: '#ef4444' },
                        { name: 'Brak wizyty', value: analysisResult.rozbieznosci.filter(r => r.typ === 'brak_wizyty').length, color: '#f59e0b' },
                        { name: 'Czas różny', value: analysisResult.rozbieznosci.filter(r => r.typ === 'czas_rozny').length, color: '#8b5cf6' }
                      ]}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      dataKey="value"
                      label={({ name, value }) => `${name}: ${value}`}
                    >
                      {[
                        { name: 'Brak GPS', value: analysisResult.rozbieznosci.filter(r => r.typ === 'brak_gps').length, color: '#ef4444' },
                        { name: 'Brak wizyty', value: analysisResult.rozbieznosci.filter(r => r.typ === 'brak_wizyty').length, color: '#f59e0b' },
                        { name: 'Czas różny', value: analysisResult.rozbieznosci.filter(r => r.typ === 'czas_rozny').length, color: '#8b5cf6' }
                      ].map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Analiza początku i końca dnia */}
          {analysisResult && Object.keys(analysisResult.analiza_dnia).length > 0 && (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Analiza początku i końca dnia</CardTitle>
                <CardDescription>
                  Porównanie pierwszego i ostatniego wpisu z czynności z pierwszym i ostatnim punktem GPS
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {Object.entries(analysisResult.analiza_dnia).map(([data, analiza]) => (
                    <div key={data} className="border rounded-lg p-4">
                      <h4 className="font-semibold text-lg mb-4">Data: {new Date(new Date(data).getTime() + 24 * 60 * 60 * 1000).toLocaleDateString('pl-PL')}</h4>
                      
                      {/* Start dnia */}
                      <div className="mb-4">
                        <h5 className="font-medium text-blue-600 mb-2">🌅 Start dnia</h5>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="bg-blue-50 p-3 rounded">
                            <h6 className="font-medium text-blue-800">Czynność</h6>
                            <p className="text-sm">Czas: {analiza.start_dnia.czynnosc.czas ? 
                              new Date(analiza.start_dnia.czynnosc.czas).toLocaleTimeString('pl-PL', { 
                                hour: '2-digit', 
                                minute: '2-digit',
                                second: '2-digit'
                              }) : 'N/A'}</p>
                            <p className="text-sm">Opis: {analiza.start_dnia.czynnosc.opis || 'N/A'}</p>
                          </div>
                          <div className="bg-green-50 p-3 rounded">
                            <h6 className="font-medium text-green-800">GPS</h6>
                            <p className="text-sm">Czas: {(() => {
                              if (!analiza.start_dnia.gps.czas || analiza.start_dnia.gps.czas === 'null' || analiza.start_dnia.gps.czas === 'undefined') return 'N/A';
                              
                              try {
                                if (analiza.start_dnia.gps.czas.includes('T') || analiza.start_dnia.gps.czas.includes('-')) {
                                  const date = new Date(analiza.start_dnia.gps.czas);
                                  if (!isNaN(date.getTime())) {
                                    return date.toLocaleTimeString('pl-PL', { 
                                      hour: '2-digit', 
                                      minute: '2-digit',
                                      second: '2-digit'
                                    });
                                  }
                                }
                                return analiza.start_dnia.gps.czas;
                              } catch (error) {
                                return `Błąd: ${analiza.start_dnia.gps.czas}`;
                              }
                            })()}</p>
                            <p className="text-sm">Lokalizacja: {analiza.start_dnia.gps.lokalizacja || 'N/A'}</p>
                            <Badge variant={analiza.start_dnia.gps.roznica_minuty <= 30 ? "default" : "destructive"}>
                              Różnica: {formatTime(analiza.start_dnia.gps.roznica_minuty)}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      
                      {/* Koniec dnia */}
                      <div className="mb-4">
                        <h5 className="font-medium text-red-600 mb-2">🌆 Koniec dnia</h5>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="bg-red-50 p-3 rounded">
                            <h6 className="font-medium text-red-800">Czynność</h6>
                            <p className="text-sm">Czas: {analiza.koniec_dnia.czynnosc.czas ? 
                              new Date(analiza.koniec_dnia.czynnosc.czas).toLocaleTimeString('pl-PL', { 
                                hour: '2-digit', 
                                minute: '2-digit',
                                second: '2-digit'
                              }) : 'N/A'}</p>
                            <p className="text-sm">Opis: {analiza.koniec_dnia.czynnosc.opis || 'N/A'}</p>
                          </div>
                          <div className="bg-orange-50 p-3 rounded">
                            <h6 className="font-medium text-orange-800">GPS</h6>
                            <p className="text-sm">Czas: {(() => {
                              if (!analiza.koniec_dnia.gps.czas || analiza.koniec_dnia.gps.czas === 'null' || analiza.koniec_dnia.gps.czas === 'undefined') return 'N/A';
                              
                              try {
                                if (analiza.koniec_dnia.gps.czas.includes('T') || analiza.koniec_dnia.gps.czas.includes('-')) {
                                  const date = new Date(analiza.koniec_dnia.gps.czas);
                                  if (!isNaN(date.getTime())) {
                                    return date.toLocaleTimeString('pl-PL', { 
                                      hour: '2-digit', 
                                      minute: '2-digit',
                                      second: '2-digit'
                                    });
                                  }
                                }
                                return analiza.koniec_dnia.gps.czas;
                              } catch (error) {
                                return `Błąd: ${analiza.koniec_dnia.gps.czas}`;
                              }
                            })()}</p>
                            <p className="text-sm">Lokalizacja: {analiza.koniec_dnia.gps.lokalizacja || 'N/A'}</p>
                            <Badge variant={analiza.koniec_dnia.gps.roznica_minuty <= 30 ? "default" : "destructive"}>
                              Różnica: {formatTime(analiza.koniec_dnia.gps.roznica_minuty)}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      
                      {/* Statystyki */}
                      <div className="bg-gray-50 p-3 rounded">
                        <h6 className="font-medium mb-2">📊 Statystyki dnia</h6>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div>
                            <span className="font-medium">Czynności:</span> {analiza.statystyki.liczba_czynnosci}
                          </div>
                          <div>
                            <span className="font-medium">Punkty GPS:</span> {analiza.statystyki.liczba_punktow_gps}
                          </div>
                          <div>
                            <span className="font-medium">Czas pracy (czynności):</span> {formatTime(analiza.statystyki.czas_pracy_czynnosci)}
                          </div>
                          <div>
                            <span className="font-medium">Czas pracy (GPS):</span> {formatTime(analiza.statystyki.czas_pracy_gps)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Detailed Activity Matches */}
          <Card>
            <CardHeader>
              <CardTitle>Szczegółowe dopasowania czynności</CardTitle>
              <CardDescription>
                Każda czynność pracownika z wybranego okresu z trzema najbliższymi punktami GPS
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {analysisResult.szczegolowe_dopasowania.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Clock className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <h3 className="text-lg font-medium mb-2">Brak czynności</h3>
                    <p>Nie znaleziono czynności w wybranym okresie</p>
                  </div>
                ) : (
                  analysisResult.szczegolowe_dopasowania.map((dopasowanie, index) => (
                    <div key={index} className="border rounded-lg p-4 bg-slate-50">
                      {/* Czynność */}
                      <div className="mb-4">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="font-semibold text-slate-900">
                            {dopasowanie.czynnosc.typ_czynnosci} - {dopasowanie.czynnosc.opis}
                          </h4>
                          <div className={`px-2 py-1 rounded-full text-xs font-medium ${
                            dopasowanie.ma_dopasowanie 
                              ? 'bg-green-100 text-green-800' 
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {dopasowanie.ma_dopasowanie ? 'Dopasowane' : 'Brak dopasowania'}
                          </div>
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm text-slate-600">
                          <div>
                            <span className="font-medium">Data:</span> {new Date(dopasowanie.czynnosc.data_dnia).toLocaleDateString('pl-PL')}
                          </div>
                          <div>
                            <span className="font-medium">Start:</span> {new Date(dopasowanie.czynnosc.czas_start).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                          {dopasowanie.czynnosc.czas_koniec && (
                            <div>
                              <span className="font-medium">Koniec:</span> {new Date(dopasowanie.czynnosc.czas_koniec).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          )}
                          {dopasowanie.czynnosc.czas_trwania && (
                            <div>
                              <span className="font-medium">Czas:</span> {formatTime(dopasowanie.czynnosc.czas_trwania)}
                            </div>
                          )}
                        </div>
                        
                        {dopasowanie.czynnosc.klient_nazwa && (
                          <div className="mt-2 text-sm">
                            <span className="font-medium">Klient:</span> {dopasowanie.czynnosc.klient_nazwa}
                          </div>
                        )}
                        
                        {/* Informacja o geokodowaniu */}
                        {dopasowanie.najblizsze_gps.some(gps => gps.odleglosc_geograficzna !== null && gps.odleglosc_geograficzna !== undefined) && (
                          <div className="mt-2 text-xs text-blue-600">
                            📍 Odległości obliczone na podstawie współrzędnych klienta
                            {dopasowanie.czynnosc.klient_nazwa && (
                              <span className="ml-1">({dopasowanie.czynnosc.klient_nazwa})</span>
                            )}
                          </div>
                        )}
                        {dopasowanie.najblizsze_gps.some(gps => gps.odleglosc_geograficzna === null || gps.odleglosc_geograficzna === undefined) && (
                          <div className="mt-2 text-xs text-orange-600">
                            ⚠️ Brak współrzędnych klienta - wyświetlana tylko różnica czasowa
                          </div>
                        )}
                      </div>

                      {/* Najbliższe punkty GPS */}
                      <div>
                        <h5 className="font-medium text-slate-700 mb-2">Trzy najbliższe punkty GPS:</h5>
                        <div className="space-y-2">
                          {dopasowanie.najblizsze_gps.length > 0 ? (
                            dopasowanie.najblizsze_gps.map((gps, gpsIndex) => (
                              <div key={gps.id} className={`p-3 rounded border-l-4 ${
                                gpsIndex === 0 
                                  ? 'bg-blue-50 border-blue-400' 
                                  : gpsIndex === 1 
                                    ? 'bg-green-50 border-green-400' 
                                    : 'bg-orange-50 border-orange-400'
                              }`}>
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-medium text-sm">
                                    {gpsIndex === 0 ? '🥇 Najbliższy' : gpsIndex === 1 ? '🥈 Drugi' : '🥉 Trzeci'}
                                  </span>
                                  <span className={`text-xs px-2 py-1 rounded ${
                                    gps.odleglosc_geograficzna !== null && gps.odleglosc_geograficzna !== undefined
                                      ? gps.odleglosc_geograficzna <= 100 
                                        ? 'bg-green-100 text-green-800' 
                                        : gps.odleglosc_geograficzna <= 500 
                                          ? 'bg-yellow-100 text-yellow-800' 
                                          : 'bg-red-100 text-red-800'
                                      : gps.roznica_czasowa <= 30 
                                        ? 'bg-green-100 text-green-800' 
                                        : gps.roznica_czasowa <= 60 
                                          ? 'bg-yellow-100 text-yellow-800' 
                                          : 'bg-red-100 text-red-800'
                                  }`}>
                                    {gps.odleglosc_geograficzna !== null && gps.odleglosc_geograficzna !== undefined
                                      ? gps.odleglosc_geograficzna >= 1000 
                                        ? `${(gps.odleglosc_geograficzna / 1000).toFixed(1)} km`
                                        : `${gps.odleglosc_geograficzna} m`
                                      : `${(gps.roznica_czasowa / 60).toFixed(2)} h różnicy`
                                    }
                                  </span>
                                </div>
                                
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-slate-600">
                                  <div>
                                    <span className="font-medium">Czas GPS:</span> {(() => {
                                      if (!gps.czas || gps.czas === 'null' || gps.czas === 'undefined') return 'N/A';
                                      
                                      try {
                                        // Jeśli to string w formacie ISO
                                        if (typeof gps.czas === 'string' && gps.czas.includes('T')) {
                                          const date = new Date(gps.czas);
                                          if (!isNaN(date.getTime())) {
                                            return date.toLocaleTimeString('pl-PL', { 
                                              hour: '2-digit', 
                                              minute: '2-digit',
                                              second: '2-digit'
                                            });
                                          }
                                        }
                                        
                                        // Jeśli to string w formacie HH:MM:SS lub HH:MM
                                        if (typeof gps.czas === 'string' && /^\d{1,2}:\d{2}(:\d{2})?$/.test(gps.czas)) {
                                          return gps.czas;
                                        }
                                        
                                        // Próbuj parsować jako Date
                                        const date = new Date(gps.czas);
                                        if (!isNaN(date.getTime())) {
                                          return date.toLocaleTimeString('pl-PL', { 
                                            hour: '2-digit', 
                                            minute: '2-digit',
                                            second: '2-digit'
                                          });
                                        }
                                        
                                        return `Nieprawidłowy format: ${gps.czas}`;
                                      } catch (error) {
                                        return `Błąd parsowania: ${gps.czas}`;
                                      }
                                    })()}
                                  </div>
                                  <div>
                                    <span className="font-medium">Zdarzenie:</span> {gps.zdarzenie}
                                  </div>
                                  <div>
                                    <span className="font-medium">Lokalizacja:</span> {gps.okolice || 'Brak'}
                                  </div>
                                  <div>
                                    <span className="font-medium">Przebieg:</span> {gps.przebieg_km} km
                                  </div>
                                </div>
                                

                                
                                {gps.okres_komentarz && (
                                  <div className="mt-1 text-xs text-slate-500">
                                    <span className="font-medium">Komentarz:</span> {gps.okres_komentarz}
                                  </div>
                                )}
                              </div>
                            ))
                          ) : (
                            <div className="p-3 rounded bg-red-50 border-l-4 border-red-400">
                              <p className="text-sm text-red-800">Brak punktów GPS z tego dnia</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
          </>
        </div>
      )}

      {/* Analysis Results - dla analizy produktowej */}
      {produktAnalysisResult && rodzajAnalizy === 'produktowa' && (
        <div id="produktowa-analysis-content">
          <>
          {/* Informacja o analizie */}
          <Card className="mb-6">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                  <Info className="w-4 h-4" />
                  <span>
                    Analiza produktowa dla pracownika: <strong>{selectedPracownik?.imie} {selectedPracownik?.nazwisko}</strong> 
                    w okresie: <strong>{formatDateRange()}</strong>
                  </span>
                </div>
                <Button 
                  onClick={generateProduktowaPDF}
                  variant="outline"
                  size="sm"
                  className="flex items-center space-x-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Pobierz PDF</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Komunikat gdy nie ma danych */}
          {produktAnalysisResult.statystyki_ogolne.laczna_liczba_zamowien === 0 && (
            <Card className="mb-6">
              <CardContent className="pt-6">
                <div className="flex items-center space-x-2 text-sm text-orange-600">
                  <AlertTriangle className="w-4 h-4" />
                  <span>
                    <strong>Brak danych do analizy.</strong> Pracownik nie ma zamówień w wybranym okresie 
                    o statusach: wysłany, w realizacji, zatwierdzone, zrealizowane.
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Wyniki analizy tylko gdy są dane */}
          {produktAnalysisResult.statystyki_ogolne.laczna_liczba_zamowien > 0 && (
            <>
              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Łączna wartość sprzedaży</CardTitle>
                    <TrendingUp className="h-4 w-4 text-green-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {produktAnalysisResult.statystyki_ogolne.laczna_wartosc_sprzedazy.toLocaleString('pl-PL')} zł
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {produktAnalysisResult.statystyki_ogolne.laczna_liczba_zamowien} zamówień
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Średnia wartość zamówienia</CardTitle>
                    <BarChart3 className="h-4 w-4 text-blue-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {produktAnalysisResult.statystyki_ogolne.srednia_wartosc_zamowienia.toLocaleString('pl-PL')} zł
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Na zamówienie
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Liczba klientów</CardTitle>
                    <Users className="h-4 w-4 text-purple-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{produktAnalysisResult.statystyki_ogolne.liczba_klientow}</div>
                    <p className="text-xs text-muted-foreground">
                      Unikalnych klientów
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Liczba produktów</CardTitle>
                    <Activity className="h-4 w-4 text-orange-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{produktAnalysisResult.statystyki_ogolne.liczba_roznych_produktow}</div>
                    <p className="text-xs text-muted-foreground">
                      Różnych produktów
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Top produkty i klienci */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <TrendingUp className="w-5 h-5" />
                      <span>Top 10 produktów</span>
                    </CardTitle>
                    <CardDescription>
                      Najlepiej sprzedające się produkty według wartości
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {produktAnalysisResult.top_produkty.map((produkt, index) => (
                        <div key={produkt.id_produktu} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center text-sm font-bold text-blue-600">
                              {index + 1}
                            </div>
                            <div>
                              <div className="font-medium">{produkt.nazwa_produktu}</div>
                              {produkt.kategoria && (
                                <div className="text-xs text-muted-foreground">{produkt.kategoria}</div>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold">{produkt.laczna_wartosc.toLocaleString('pl-PL')} zł</div>
                            <div className="text-xs text-muted-foreground">
                              {produkt.laczna_ilosc} szt. • {produkt.procent_udzialu.toFixed(1)}%
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <Users className="w-5 h-5" />
                      <span>Top 10 klientów</span>
                    </CardTitle>
                    <CardDescription>
                      Najlepsi klienci według wartości zamówień
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {produktAnalysisResult.top_klienci.map((klient, index) => (
                        <div key={klient.id_klienta} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center text-sm font-bold text-green-600">
                              {index + 1}
                            </div>
                            <div>
                              <div className="font-medium">{klient.nazwa_klienta}</div>
                              <div className="text-xs text-muted-foreground">
                                {klient.liczba_zamowien} zamówień
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold">{klient.laczna_wartosc.toLocaleString('pl-PL')} zł</div>
                            <div className="text-xs text-muted-foreground">
                              {klient.procent_udzialu.toFixed(1)}% • {klient.srednia_wartosc_zamowienia.toLocaleString('pl-PL')} zł/śr.
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Analiza kategorii */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <BarChart3 className="w-5 h-5" />
                      <span>Analiza kategorii</span>
                    </CardTitle>
                    <CardDescription>
                      Podział sprzedaży według kategorii produktów
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={produktAnalysisResult.analiza_kategorii.map(kat => ({
                            name: kat.kategoria,
                            value: kat.laczna_wartosc,
                            color: `hsl(${Math.random() * 360}, 70%, 50%)`
                          }))}
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          dataKey="value"
                          label={({ name, value }) => `${name}: ${value.toLocaleString('pl-PL')} zł`}
                        >
                          {produktAnalysisResult.analiza_kategorii.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={`hsl(${index * 60}, 70%, 50%)`} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => [`${Number(value).toLocaleString('pl-PL')} zł`, 'Wartość']} />
                      </PieChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Wzorce sprzedaży</CardTitle>
                    <CardDescription>
                      Statystyki i wzorce sprzedaży
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="text-center p-3 bg-blue-50 rounded-lg">
                          <div className="text-lg font-bold text-blue-600">
                            {produktAnalysisResult.wzorce_sprzedazy.najlepszy_dzien}
                          </div>
                          <div className="text-xs text-blue-700">Najlepszy dzień</div>
                        </div>
                        <div className="text-center p-3 bg-green-50 rounded-lg">
                          <div className="text-lg font-bold text-green-600">
                            {produktAnalysisResult.wzorce_sprzedazy.najlepszy_miesiac}
                          </div>
                          <div className="text-xs text-green-700">Najlepszy miesiąc</div>
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Średnia dzienna sprzedaż:</span>
                          <span className="text-sm font-bold">
                            {produktAnalysisResult.wzorce_sprzedazy.srednia_dzienna_sprzedaz.toLocaleString('pl-PL')} zł
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Średnia miesięczna sprzedaż:</span>
                          <span className="text-sm font-bold">
                            {produktAnalysisResult.wzorce_sprzedazy.srednia_miesieczna_sprzedaz.toLocaleString('pl-PL')} zł
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Najwyższa wartość zamówienia:</span>
                          <span className="text-sm font-bold">
                            {produktAnalysisResult.wzorce_sprzedazy.najwyzsza_wartosc_zamowienia.toLocaleString('pl-PL')} zł
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Najniższa wartość zamówienia:</span>
                          <span className="text-sm font-bold">
                            {produktAnalysisResult.wzorce_sprzedazy.najnizsza_wartosc_zamowienia.toLocaleString('pl-PL')} zł
                          </span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Szczegółowe zamówienia */}
              <Card>
                <CardHeader>
                  <CardTitle>Szczegółowe zamówienia</CardTitle>
                  <CardDescription>
                    Lista wszystkich zamówień z wybranego okresu
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {produktAnalysisResult.szczegolowe_zamowienia.map((zamowienie) => (
                      <div key={zamowienie.id_zamowienia} className="border rounded-lg p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <h4 className="font-semibold">Zamówienie #{zamowienie.id_zamowienia}</h4>
                            <p className="text-sm text-muted-foreground">
                              {new Date(zamowienie.data_utworzenia).toLocaleDateString('pl-PL')} • {zamowienie.klient_nazwa}
                            </p>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-lg">{zamowienie.wartosc_calkowita.toLocaleString('pl-PL')} zł</div>
                            <Badge variant={zamowienie.status === 'zrealizowane' ? 'default' : 'secondary'}>
                              {zamowienie.status}
                            </Badge>
                          </div>
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                          {zamowienie.produkty.map((produkt, index) => (
                            <div key={index} className="bg-slate-50 p-2 rounded text-sm">
                              <div className="font-medium">{produkt.nazwa}</div>
                              <div className="text-muted-foreground">
                                {produkt.ilosc} × {produkt.cena_jednostkowa.toLocaleString('pl-PL')} zł = {produkt.wartosc.toLocaleString('pl-PL')} zł
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </>
          )}
          </>
        </div>
      )}

      {/* Analysis Results - dla analizy samochodu */}
      {samochodAnalysisResult && rodzajAnalizy === 'samochodu' && (
        <div id="samochod-analysis-content">
          <>
          {/* Informacja o analizie */}
          <Card className="mb-6">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                  <Info className="w-4 h-4" />
                  <span>
                    Analiza samochodu: <strong>{selectedSamochod?.numer_rejestracyjny}</strong> 
                    w okresie: <strong>{formatDateRange()}</strong>
                  </span>
                </div>
                <Button 
                  onClick={generateSamochodPDF}
                  variant="outline"
                  size="sm"
                  className="flex items-center space-x-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Pobierz PDF</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Całkowity czas analizy</CardTitle>
                <Clock className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {formatTime(samochodAnalysisResult.statystyki_ogolne.laczny_czas_pracy)}
                </div>
                <p className="text-xs text-muted-foreground">
                  Okres: {new Date(samochodAnalysisResult.okres_analizy.data_od).toLocaleDateString('pl-PL')} - {new Date(samochodAnalysisResult.okres_analizy.data_do).toLocaleDateString('pl-PL')}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Przebieg całkowity</CardTitle>
                <Car className="h-4 w-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {samochodAnalysisResult.statystyki_ogolne.przebieg_calkowity.toFixed(1)} km
                </div>
                <p className="text-xs text-muted-foreground">
                  Średnio {samochodAnalysisResult.wzorce_pracy.sredni_przebieg_dzienny.toFixed(1)} km/dzień
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Liczba postojów w ciągu dnia</CardTitle>
                <Clock className="h-4 w-4 text-orange-600" />
              </CardHeader>
              <CardContent>
                                  <div className="text-2xl font-bold">
                    {(() => {
                      const we2Wlaczenia = samochodAnalysisResult.szczegolowe_zdarzenia.filter(z => z.kategoria === 'we2_wlaczenie');
                      const we2Wylaczenia = samochodAnalysisResult.szczegolowe_zdarzenia.filter(z => z.kategoria === 'we2_wylaczenie');
                      
                      // Jeśli jest mniej niż 2 sesje, nie ma postojów w ciągu dnia
                      if (we2Wlaczenia.length < 2) return 0;
                      
                      // Licz postojów = liczba wylaczeń minus pierwszy i ostatni (jeśli są)
                      // Pierwszy wylaczenie to koniec pierwszej sesji, ostatni to koniec ostatniej sesji
                      return Math.max(0, we2Wylaczenia.length - 2);
                    })()}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Postojów w ciągu dnia
                  </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Liczba rozruchów</CardTitle>
                <Activity className="h-4 w-4 text-purple-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{samochodAnalysisResult.statystyki_ogolne.liczba_rozruchow}</div>
                <p className="text-xs text-muted-foreground">
                  Wyłączeń: {samochodAnalysisResult.statystyki_ogolne.liczba_wylaczen}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Charts dla analizy samochodu */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <BarChart3 className="w-5 h-5" />
                  <span>Podział czasu pracy</span>
                </CardTitle>
                <CardDescription>
                  Rozkład czasu: jazda, postoje w ciągu dnia, silnik wyłączony
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Jazda', value: samochodAnalysisResult.statystyki_ogolne.czas_jazdy, color: '#3b82f6' },
                        { name: 'Spotkania', value: samochodAnalysisResult.statystyki_ogolne.czas_spotkan, color: '#f59e0b' },
                        { name: 'Samochód w garażu', value: samochodAnalysisResult.statystyki_ogolne.samochod_w_garazu, color: '#6b7280' }
                      ]}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      dataKey="value"
                      label={({ name, value }) => `${name}: ${formatTime(value)}`}
                    >
                      {[
                        { name: 'Jazda', value: samochodAnalysisResult.statystyki_ogolne.czas_jazdy, color: '#3b82f6' },
                        { name: 'Spotkania', value: samochodAnalysisResult.statystyki_ogolne.czas_spotkan, color: '#f59e0b' },
                        { name: 'Samochód w garażu', value: samochodAnalysisResult.statystyki_ogolne.samochod_w_garazu, color: '#6b7280' }
                      ].map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                                         <Tooltip formatter={(value) => [formatTime(Number(value)), 'Czas']} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Wzorce pracy</CardTitle>
                <CardDescription>
                  Średnie czasy pracy i aktywności
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium">Średni czas pracy dziennie:</span>
                    <span className="text-sm">
                      {formatTime(samochodAnalysisResult.wzorce_pracy.sredni_czas_pracy)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium">Średni czas jazdy dziennie:</span>
                    <span className="text-sm">
                      {formatTime(samochodAnalysisResult.wzorce_pracy.sredni_czas_jazdy)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium">Najczęściej start pracy:</span>
                    <span className="text-sm">{samochodAnalysisResult.wzorce_pracy.najczesciej_start}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium">Najczęściej koniec pracy:</span>
                    <span className="text-sm">{samochodAnalysisResult.wzorce_pracy.najczesciej_koniec}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Analiza efektywności */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <TrendingUp className="w-5 h-5" />
                <span>Analiza efektywności</span>
              </CardTitle>
              <CardDescription>
                Wskaźniki wydajności i optymalizacji pracy samochodu
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="text-center p-4 bg-blue-50 rounded-lg">
                  <div className="text-2xl font-bold text-blue-600">
                    {samochodAnalysisResult.analiza_efektywnosci.procent_czasu_jazdy.toFixed(1)}%
                  </div>
                  <div className="text-sm text-blue-700">Efektywność jazdy</div>
                </div>
                
                <div className="text-center p-4 bg-green-50 rounded-lg">
                  <div className="text-2xl font-bold text-green-600">
                    {formatTime(samochodAnalysisResult.analiza_efektywnosci.czas_aktywnej_jazdy)}
                  </div>
                  <div className="text-sm text-green-700">Czas aktywnej jazdy</div>
                </div>
                
                <div className="text-center p-4 bg-orange-50 rounded-lg">
                  <div className="text-2xl font-bold text-orange-600">
                    {formatTime(samochodAnalysisResult.analiza_efektywnosci.sredni_czas_jazdy)}
                  </div>
                  <div className="text-sm text-orange-700">Średni czas jazdy</div>
                </div>
                
                <div className="text-center p-4 bg-purple-50 rounded-lg">
                  <div className="text-2xl font-bold text-purple-600">
                    {formatTime(samochodAnalysisResult.analiza_efektywnosci.sredni_czas_spotkania)}
                  </div>
                  <div className="text-sm text-purple-700">Średni czas spotkania</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Nowe wykresy i analizy */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Wykres aktywności godzinowej */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Clock className="w-5 h-5" />
                  <span>Aktywność godzinowa</span>
                </CardTitle>
                <CardDescription>
                  Rozkład aktywności w ciągu dnia
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={(() => {
                    // Przygotuj dane aktywności godzinowej
                    const hourlyActivity = Array.from({ length: 24 }, (_, hour) => ({
                      godzina: `${hour.toString().padStart(2, '0')}:00`,
                      aktywnosc: 0,
                      jazda: 0,
                      sesje: 0
                    }));

                    // Analizuj zdarzenia i dodaj do odpowiednich godzin
                    samochodAnalysisResult.szczegolowe_zdarzenia.forEach(event => {
                      const hour = parseInt(event.czas.split(':')[0]);
                      if (hour >= 0 && hour < 24) {
                        hourlyActivity[hour].aktywnosc += 1;
                        
                        if (event.kategoria === 'jazda') {
                          hourlyActivity[hour].jazda += 1;
                        } else if (event.kategoria === 'we2_wlaczenie' || event.kategoria === 'we2_wylaczenie') {
                          hourlyActivity[hour].sesje += 1;
                        }
                      }
                    });

                    return hourlyActivity;
                  })()}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="godzina" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="jazda" fill="#3b82f6" name="Jazda" />
                    <Bar dataKey="sesje" fill="#f59e0b" name="Postoje" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Analiza przerw i efektywności */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <TrendingUp className="w-5 h-5" />
                  <span>Analiza efektywności</span>
                </CardTitle>
                <CardDescription>
                  Wskaźniki wydajności i optymalizacji
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {/* Wskaźnik wykorzystania czasu */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-sm font-medium">Wykorzystanie czasu pracy</span>
                      <span className="text-sm font-bold">
                                              {samochodAnalysisResult.statystyki_ogolne.laczny_czas_pracy > 0 
                        ? ((samochodAnalysisResult.statystyki_ogolne.czas_z_silnikiem / samochodAnalysisResult.statystyki_ogolne.laczny_czas_pracy) * 100).toFixed(1)
                        : 0}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className="bg-blue-600 h-2 rounded-full transition-all duration-300" 
                        style={{ 
                          width: `${samochodAnalysisResult.statystyki_ogolne.laczny_czas_pracy > 0 
                            ? (samochodAnalysisResult.statystyki_ogolne.czas_z_silnikiem / samochodAnalysisResult.statystyki_ogolne.laczny_czas_pracy) * 100
                            : 0}%` 
                        }}
                      ></div>
                    </div>
                  </div>

                  {/* Wskaźnik efektywności jazdy */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-sm font-medium">Efektywność jazdy</span>
                      <span className="text-sm font-bold">
                        {samochodAnalysisResult.statystyki_ogolne.czas_z_silnikiem > 0 
                          ? ((samochodAnalysisResult.statystyki_ogolne.czas_jazdy / samochodAnalysisResult.statystyki_ogolne.czas_z_silnikiem) * 100).toFixed(1)
                          : 0}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className="bg-green-600 h-2 rounded-full transition-all duration-300" 
                        style={{ 
                          width: `${samochodAnalysisResult.statystyki_ogolne.czas_z_silnikiem > 0 
                            ? (samochodAnalysisResult.statystyki_ogolne.czas_jazdy / samochodAnalysisResult.statystyki_ogolne.czas_z_silnikiem) * 100
                            : 0}%` 
                        }}
                      ></div>
                    </div>
                  </div>

                                      {/* Statystyki prędkości */}
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="text-center p-3 bg-green-50 rounded-lg">
                      <div className="text-2xl font-bold text-green-600">{samochodAnalysisResult.statystyki_ogolne.srednia_predkosc}</div>
                      <div className="text-xs text-green-700">Średnia prędkość (km/h)</div>
                    </div>
                    <div className="text-center p-3 bg-red-50 rounded-lg">
                      <div className="text-2xl font-bold text-red-600">{samochodAnalysisResult.statystyki_ogolne.maksymalna_predkosc}</div>
                      <div className="text-xs text-red-700">Maksymalna prędkość (km/h)</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Porównanie dni */}
          {Object.keys(samochodAnalysisResult.analiza_dzienna).length > 1 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <BarChart3 className="w-5 h-5" />
                  <span>Porównanie dni</span>
                </CardTitle>
                <CardDescription>
                  Porównanie aktywności między dniami
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={Object.entries(samochodAnalysisResult.analiza_dzienna).map(([data, stats]) => ({
                    dzien: new Date(data).toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric' }),
                    czas_pracy: Math.round(stats.czas_pracy / 60 * 10) / 10,
                    czas_jazdy: Math.round(stats.czas_jazdy / 60 * 10) / 10,
                    wydajnosc: Math.round(stats.wydajnosc),
                    przebieg: Math.round(stats.przebieg_dzienny * 10) / 10
                  }))}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="dzien" />
                    <YAxis />
                    <Tooltip formatter={(value, name) => [
                      name === 'wydajnosc' ? `${value}%` : name === 'przebieg' ? `${value}km` : `${value}h`, 
                      name === 'czas_pracy' ? 'Czas pracy' : 
                      name === 'czas_jazdy' ? 'Czas jazdy' : 
                      name === 'wydajnosc' ? 'Wydajność' : 'Przebieg'
                    ]} />
                    <Bar dataKey="czas_pracy" fill="#3b82f6" name="Czas pracy" />
                    <Bar dataKey="czas_jazdy" fill="#10b981" name="Czas jazdy" />
                    <Line type="monotone" dataKey="wydajnosc" stroke="#f59e0b" strokeWidth={2} name="Wydajność" />
                    <Line type="monotone" dataKey="przebieg" stroke="#8b5cf6" strokeWidth={2} name="Przebieg" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Analiza geograficzna */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <MapPin className="w-5 h-5" />
                <span>Analiza geograficzna</span>
              </CardTitle>
              <CardDescription>
                Najczęściej odwiedzane lokalizacje i dystanse
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="font-semibold mb-3">Statystyki lokalizacji</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm">Liczba różnych lokalizacji:</span>
                      <span className="text-sm font-medium">{samochodAnalysisResult.analiza_geograficzna.liczba_roznych_lokalizacji}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Średni dystans dzienny:</span>
                      <span className="text-sm font-medium">{samochodAnalysisResult.analiza_geograficzna.sredni_dystans_dzienny} km</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Maksymalny dystans dzienny:</span>
                      <span className="text-sm font-medium">{samochodAnalysisResult.analiza_geograficzna.maksymalny_dystans_dzienny} km</span>
                    </div>
                  </div>
                </div>
                
                <div>
                  <h4 className="font-semibold mb-3">Top lokalizacje</h4>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {samochodAnalysisResult.analiza_geograficzna.najczesciej_odwiedzane_miejsca.slice(0, 5).map((miejsce, index) => (
                      <div key={index} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                        <div className="flex-1">
                          <div className="text-sm font-medium">{miejsce.lokalizacja}</div>
                          <div className="text-xs text-gray-500">
                            Ostatnia wizyta: {new Date(miejsce.ostatnia_wizyta).toLocaleDateString('pl-PL')}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-bold">{miejsce.liczba_wizyt}</div>
                          <div className="text-xs text-gray-500">wizyt</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Szczegółowe zdarzenia */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Activity className="w-5 h-5" />
                <span>Szczegółowe zdarzenia</span>
              </CardTitle>
              <CardDescription>
                Lista wszystkich zdarzeń GPS z kategoryzacją
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2">Data</th>
                      <th className="text-left p-2">Czas</th>
                      <th className="text-left p-2">Zdarzenie</th>
                      <th className="text-left p-2">Kategoria</th>
                      <th className="text-left p-2">Przebieg</th>
                      <th className="text-left p-2">Prędkość</th>
                      <th className="text-left p-2">Lokalizacja</th>
                    </tr>
                  </thead>
                  <tbody>
                                         {samochodAnalysisResult.szczegolowe_zdarzenia
                       .filter(z => z.kategoria === 'we2_wlaczenie' || z.kategoria === 'we2_wylaczenie' || 
                                   z.kategoria === 'jazda')
                       .slice(0, displayedEvents).map((zdarzenie, index) => (
                      <tr key={zdarzenie.id} className="border-b hover:bg-gray-50">
                        <td className="p-2">{new Date(zdarzenie.data).toLocaleDateString('pl-PL')}</td>
                        <td className="p-2">{zdarzenie.czas}</td>
                        <td className="p-2 max-w-xs truncate" title={zdarzenie.zdarzenie}>{zdarzenie.zdarzenie}</td>
                        <td className="p-2">
                          <Badge variant={
                            zdarzenie.kategoria === 'we2_wlaczenie' ? 'default' :
                            zdarzenie.kategoria === 'we2_wylaczenie' ? 'destructive' :
                            zdarzenie.kategoria === 'jazda' || zdarzenie.kategoria === 'pozycja' || zdarzenie.kategoria === 'predkosc' ? 'secondary' :
                            'default'
                          }>
                            {zdarzenie.kategoria}
                          </Badge>
                        </td>
                        <td className="p-2">{zdarzenie.przebieg} km</td>
                        <td className="p-2">
                          {zdarzenie.kategoria === 'jazda' && zdarzenie.predkosc > 0 ? `${zdarzenie.predkosc} km/h` : '-'}
                        </td>
                        <td className="p-2 max-w-xs truncate" title={zdarzenie.lokalizacja}>
                          {zdarzenie.lokalizacja}
                          {zdarzenie.kategoria === 'we2_wlaczenie' && (
                            <div className="text-xs text-green-600 mt-1">
                              Start sesji o {zdarzenie.czas}
                            </div>
                          )}
                          {zdarzenie.kategoria === 'we2_wylaczenie' && (
                            <div className="text-xs text-red-600 mt-1">
                              Koniec sesji o {zdarzenie.czas}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                                 {samochodAnalysisResult.szczegolowe_zdarzenia
                   .filter(z => z.kategoria === 'we2_wlaczenie' || z.kategoria === 'we2_wylaczenie' || 
                               z.kategoria === 'jazda').length > displayedEvents && (
                   <div className="text-center p-4">
                     <Button 
                       variant="outline" 
                       onClick={() => setDisplayedEvents(prev => prev + 50)}
                       className="w-full"
                     >
                       Pokaż więcej zdarzeń
                     </Button>
                     <div className="text-sm text-muted-foreground mt-2">
                       Pokazano {displayedEvents} z {samochodAnalysisResult.szczegolowe_zdarzenia
                         .filter(z => z.kategoria === 'we2_wlaczenie' || z.kategoria === 'we2_wylaczenie' || 
                                     z.kategoria === 'jazda').length} zdarzeń
                     </div>
                   </div>
                 )}
              </div>
            </CardContent>
          </Card>
          </>
        </div>
      )}

      {/* Placeholder when no employee selected */}
      {!selectedEmployee && rodzajAnalizy !== 'samochodu' && (
        <Card>
          <CardContent className="text-center py-12">
            <Users className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-lg font-medium mb-2">Wybierz pracownika</h3>
            <p className="text-muted-foreground">
              Wybierz pracownika i skonfiguruj parametry analizy, aby rozpocząć porównanie z danymi GPS
            </p>
          </CardContent>
        </Card>
      )}

      {/* Placeholder when no car selected for car analysis */}
      {rodzajAnalizy === 'samochodu' && !selectedSamochod && (
        <Card>
          <CardContent className="text-center py-12">
            <Car className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-lg font-medium mb-2">Brak przypisanego samochodu</h3>
            <p className="text-muted-foreground">
              Wybrany pracownik nie ma przypisanego samochodu z GPS. Analiza samochodu wymaga samochodu z systemem GPS.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Analizy;
