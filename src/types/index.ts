export interface Samochod {
  id: number;
  numer_rejestracyjny: string;
  vehicle_id?: string; // Unikalny identyfikator pojazdu w systemie GPS
  ostatnia_aktualizacja_raportu: string;
}

export interface RaportGPS {
  id: number;
  id_samochodu: number;
  data_wgrania: string;
  data_poczatkowa: string;
  data_koncowa: string;
}

// Zmieniony interfejs PunktGPS zgodnie z bazą danych
export interface PunktGPS {
  id: number;
  zdarzenie: string;
  lat: string;
  lon: string;
  data: string;
  czas: string;
  okres_komentarz: string;
  okolice: string;
  przebieg_km: string;
  pojazd_id: number;
  raport_id: number;
}

export interface Pracownik {
  id: number;
  imie: string;
  nazwisko: string;
  email: string;
  haslo_hash?: string;
  id_samochodu?: number;
  rola: 'ADMIN' | 'PRACOWNIK';
  samochod?: Samochod;
}

export interface Klient {
  id: number;
  nazwa_firmy: string;
  nazwa?: string;
  nip?: string;
  regon?: string;
  ulica: string;
  kod_pocztowy: string;
  miasto: string;
  kraj: string;
  telefon: string;
  email: string;
  indeks: string;
  latitude?: number;
  longitude?: number;
  // Pola używane przez komponenty
  status?: StatusKlienta;
  adres?: string;
  data_utworzenia?: string;
  notatki?: string;
}

export interface Adnotacja {
  id: number;
  id_klienta: number;
  id_pracownika: number;
  data_dodania: string;
  tresc: string;
  klient?: Klient;
  pracownik?: Pracownik;
}

export interface Produkt {
  id: number;
  nazwa: string;
  opis?: string;
  kategoria?: string;
  cena?: number;
  aktywny?: boolean;
  dostepnosc?: boolean; // Dodane dla kompatybilności z istniejącym kodem
}

export interface Logowanie {
  id: number;
  id_pracownika: number;
  data_logowania: string;
  pracownik?: Pracownik;
}

export interface Czynnosc {
  id: number;
  id_pracownika: number;
  id_klienta?: number;
  czas_start: string;
  czas_koniec?: string;
  czas_trwania?: number;
  typ_czynnosci: string;
  notatka?: string;
  /**
   * Data ostatniej edycji (aktualizowana przy każdej edycji, przy tworzeniu równa czas_start)
   */
  data_dnia: string;
  pracownik?: Pracownik;
  klient?: Klient;
  produkty?: Array<{ nazwa: string; ilosc: number; kategoria?: string; opis?: string }>;
  // Additional properties used by components - aliases for existing fields
  typ: string; // alias for typ_czynnosci
  data_start: string; // alias for czas_start
  opis?: string; // alias for notatka
  lokalizacja?: string; // additional field used by components
  pracownik_id: number; // alias for id_pracownika
}

export interface CzynnoscProdukt {
  id: number;
  id_czynnosc: number;
  id_produktu: number;
  ilosc: number;
  czynnosc?: Czynnosc;
  produkt?: Produkt;
}

export interface KlientProdukt {
  id: number;
  id_klienta: number;
  id_produktu?: number;
  kategoria?: string;
  klient?: Klient;
  produkt?: Produkt;
}

// Typ pomocniczy dla typów czynności
export type TypCzynnosci = 'Wizyta' | 'Trasa' | 'Magazyn' | 'Szkolenie' | 'Start pracy' | 'Koniec pracy' | 'Praca niewiązana' | 'Edycja';

// Typ pomocniczy dla statusu klienta (dla kompatybilności z istniejącym kodem)
export type StatusKlienta = 'aktywny' | 'zamrozony' | 'potencjalny';

// Interfejs dla statystyk dashboardu
export interface DashboardStats {
  ilosc_wizyt: number; // Wizyty dzisiaj
  wizyty_tydzien: number; // Wizyty w tygodniu
  klienci_tydzien: number; // Klienci w tygodniu
  produkty_sprzedane_tydzien: number; // Produkty sprzedane w tygodniu
}

export interface Zamowienie {
  id: number;
  id_pracownika: number;
  id_klienta?: number;
  id_czynnosc?: number;
  data_utworzenia: string;
  data_zatwierdzenia?: string;
  status: 'robocze' | 'wysłany' | 'w realizacji' | 'oczekujace' | 'zatwierdzone' | 'odrzucone' | 'zrealizowane';
  notatki?: string;
  wartosc_calkowita?: number;
  pracownik?: Pracownik;
  klient?: Klient;
  pozycje_zamowienia: PozycjaZamowienia[];
}

export interface PozycjaZamowienia {
  id: number;
  id_zamowienia: number;
  id_produktu: number;
  ilosc: number;
  cena_jednostkowa?: number;
  produkt?: Produkt;
}

// Typ pomocniczy dla statusu zamówienia
export type StatusZamowienia = 'robocze' | 'wysłany' | 'w realizacji' | 'oczekujace' | 'zatwierdzone' | 'odrzucone' | 'zrealizowane';

// Interfejs dla analizy samochodu
export interface AnalizaSamochodu {
  id: number;
  id_samochodu: number;
  data_analizy: string;
  okres_analizy: {
    data_od: string;
    data_do: string;
  };
  statystyki_ogolne: {
    laczny_czas_pracy: number; // w minutach
    czas_z_silnikiem: number; // w minutach
    czas_bez_silnikiem: number; // w minutach
    czas_jazdy: number; // w minutach
    czas_postojow: number; // w minutach
    czas_spotkan: number; // w minutach
    samochod_w_garazu: number; // w minutach
    liczba_rozruchow: number;
    liczba_wylaczen: number;
    liczba_pozycji: number;
    przebieg_calkowity: number; // w km
    srednia_predkosc: number; // km/h
    maksymalna_predkosc: number; // km/h
  };
  analiza_dzienna: Record<string, {
    data: string;
    start_pracy: string;
    koniec_pracy: string;
    czas_pracy: number; // w minutach
    czas_z_silnikiem: number;
    czas_bez_silnikiem: number;
    czas_jazdy: number;
    czas_spotkan: number;
    samochod_w_garazu: number;
    liczba_rozruchow: number;
    liczba_wylaczen: number;
    przebieg_dzienny: number; // w km
    wydajnosc: number; // procent czasu jazdy do czasu z silnikiem
    srednia_predkosc_dzienna: number; // km/h
    max_predkosc_dzienna: number; // km/h
  }>;
  wzorce_pracy: {
    najczesciej_start: string; // godzina
    najczesciej_koniec: string; // godzina
    sredni_czas_pracy: number; // w minutach
    sredni_czas_jazdy: number; // w minutach
    sredni_czas_postojow: number; // w minutach
    sredni_przebieg_dzienny: number; // w km
  };
  szczegolowe_zdarzenia: Array<{
    id: number;
    zdarzenie: string;
    data: string;
    czas: string;
          kategoria: 'we2_wlaczenie' | 'we2_wylaczenie' | 'rozruch' | 'wylaczenie' | 'jazda' | 'postoj' | 'pozycja' | 'predkosc';
    czas_trwania?: number; // w minutach, jeśli można obliczyć
    przebieg?: number; // w km
    predkosc?: number; // km/h
    lokalizacja?: string;
    lat?: string;
    lon?: string;
  }>;
  analiza_efektywnosci: {
    czas_aktywnej_jazdy: number; // w minutach
    czas_postojow_z_silnikiem: number; // w minutach
    czas_postojow_bez_silnikiem: number; // w minutach
    procent_czasu_jazdy: number; // procent czasu jazdy do czasu z silnikiem
    procent_czasu_postojow: number; // procent czasu postojów do czasu z silnikiem
    sredni_czas_jazdy: number; // w minutach - średni czas od we2_wlaczenie do we2_wylaczenie
    sredni_czas_spotkania: number; // w minutach - średni czas od we2_wylaczenie do we2_wlaczenie
  };
  analiza_geograficzna: {
    liczba_roznych_lokalizacji: number;
    najczesciej_odwiedzane_miejsca: Array<{
      lokalizacja: string;
      liczba_wizyt: number;
      czas_spedzony: number; // w minutach
      ostatnia_wizyta: string;
    }>;
    sredni_dystans_dzienny: number; // w km
    maksymalny_dystans_dzienny: number; // w km
  };
}
