
import { Zamowienie } from '@/types';
import { mockProdukty } from './mockProdukty';

export const mockZamowienia: Zamowienie[] = [
  {
    id: 1,
    id_pracownika: 1,
    data_utworzenia: new Date().toISOString(),
    status: 'oczekujace',
    notatki: 'Pilne zamówienie dla klienta w Warszawie',
    pozycje_zamowienia: [
      {
        id: 1,
        id_zamowienia: 1,
        id_produktu: 1,
        ilosc: 2,
        produkt: mockProdukty[0]
      }
    ]
  },
  {
    id: 2,
    id_pracownika: 2,
    data_utworzenia: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    status: 'zatwierdzone',
    notatki: 'Standardowe zamówienie miesięczne',
    pozycje_zamowienia: [
      {
        id: 2,
        id_zamowienia: 2,
        id_produktu: 2,
        ilosc: 1,
        produkt: mockProdukty[1]
      }
    ]
  }
];
