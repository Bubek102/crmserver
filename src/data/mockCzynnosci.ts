
import { Czynnosc } from '@/types';
import { mockKlienci } from './mockKlienci';

export const mockCzynnosci: Czynnosc[] = [
  {
    id: 1,
    id_klienta: 1,
    id_pracownika: 1,
    typ_czynnosci: 'Start pracy',
    notatka: 'Rozpoczęcie dnia pracy',
    czas_start: new Date().toISOString(),
    czas_koniec: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    czas_trwania: 5,
    data_dnia: new Date().toISOString().slice(0, 10),
    klient: null,
    // Aliases for component compatibility
    typ: 'Start pracy',
    data_start: new Date().toISOString(),
    opis: 'Rozpoczęcie dnia pracy',
    lokalizacja: 'Biuro główne',
    pracownik_id: 1
  },
  {
    id: 2,
    id_klienta: 1,
    id_pracownika: 1,
    typ_czynnosci: 'Wizyta',
    notatka: 'Prezentacja nowego aparatu USG ProVet 3000',
    czas_start: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    czas_koniec: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    czas_trwania: 120,
    data_dnia: new Date().toISOString().slice(0, 10),
    klient: mockKlienci[0],
    // Aliases for component compatibility
    typ: 'Wizyta',
    data_start: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    opis: 'Prezentacja nowego aparatu USG ProVet 3000',
    lokalizacja: 'Warszawa, ul. Marszałkowska 1',
    pracownik_id: 1
  },
  {
    id: 2,
    id_klienta: 2,
    id_pracownika: 1,
    typ_czynnosci: 'Wizyta',
    notatka: 'Konsultacja techniczna zestawu chirurgicznego',
    czas_start: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    czas_koniec: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    czas_trwania: 60,
    data_dnia: new Date().toISOString().slice(0, 10),
    klient: mockKlienci[1],
    // Aliases for component compatibility
    typ: 'Wizyta',
    data_start: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    opis: 'Konsultacja techniczna zestawu chirurgicznego',
    lokalizacja: 'Kraków, ul. Floriańska 10',
    pracownik_id: 1
  },
  {
    id: 3,
    id_klienta: null,
    id_pracownika: 1,
    typ_czynnosci: 'Magazyn',
    notatka: 'Inwentaryzacja sprzętu medycznego',
    czas_start: new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(),
    czas_koniec: new Date().toISOString(),
    czas_trwania: 90,
    data_dnia: new Date().toISOString().slice(0, 10),
    klient: null,
    // Aliases for component compatibility
    typ: 'Magazyn',
    data_start: new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(),
    opis: 'Inwentaryzacja sprzętu medycznego',
    lokalizacja: 'Magazyn centralny',
    pracownik_id: 1
  },
  {
    id: 4,
    id_klienta: 3,
    id_pracownika: 1,
    typ_czynnosci: 'Wizyta',
    notatka: 'Serwis mikroskopu laboratoryjnego',
    czas_start: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    czas_koniec: new Date(Date.now() - 22 * 60 * 60 * 1000).toISOString(),
    czas_trwania: 150,
    data_dnia: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    klient: mockKlienci[2],
    // Aliases for component compatibility
    typ: 'Wizyta',
    data_start: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    opis: 'Serwis mikroskopu laboratoryjnego',
    lokalizacja: 'Gdańsk, ul. Długa 45',
    pracownik_id: 1
  },
  {
    id: 5,
    id_klienta: null,
    id_pracownika: 1,
    typ_czynnosci: 'Szkolenie',
    notatka: 'Szkolenie z obsługi nowego sprzętu USG',
    czas_start: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    czas_koniec: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000).toISOString(),
    czas_trwania: 240,
    data_dnia: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    klient: null,
    // Aliases for component compatibility
    typ: 'Szkolenie',
    data_start: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    opis: 'Szkolenie z obsługi nowego sprzętu USG',
    lokalizacja: 'Biuro główne',
    pracownik_id: 1
  },
  {
    id: 6,
    id_klienta: null,
    id_pracownika: 1,
    typ_czynnosci: 'Praca niewiązana',
    notatka: 'Przygotowanie dokumentacji technicznej',
    czas_start: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    czas_koniec: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000).toISOString(),
    czas_trwania: 120,
    data_dnia: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    klient: null,
    // Aliases for component compatibility
    typ: 'Praca niewiązana',
    data_start: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    opis: 'Przygotowanie dokumentacji technicznej',
    lokalizacja: 'Biuro główne',
    pracownik_id: 1
  },
  {
    id: 7,
    id_klienta: null,
    id_pracownika: 1,
    typ_czynnosci: 'Koniec pracy',
    notatka: 'Zakończenie dnia pracy',
    czas_start: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000 + 8 * 60 * 60 * 1000).toISOString(),
    czas_koniec: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000 + 8 * 60 * 60 * 1000 + 5 * 60 * 1000).toISOString(),
    czas_trwania: 5,
    data_dnia: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    klient: null,
    // Aliases for component compatibility
    typ: 'Koniec pracy',
    data_start: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000 + 8 * 60 * 60 * 1000).toISOString(),
    opis: 'Zakończenie dnia pracy',
    lokalizacja: 'Biuro główne',
    pracownik_id: 1
  }
];
