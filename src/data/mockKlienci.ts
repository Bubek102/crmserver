
import { Klient } from '@/types';

export const mockKlienci: Klient[] = [
  {
    id: 1,
    nazwa: 'Scanvet Warszawa',
    ulica: 'ul. Marszałkowska 1',
    kod_pocztowy: '00-001',
    miasto: 'Warszawa',
    telefon: '+48 22 123 45 67',
    email: 'warszawa@scanvet.pl',
    indeks: 'SCN001',
    status: 'aktywny' as const,
    adres: 'ul. Marszałkowska 1',
    data_utworzenia: '2023-01-15T10:00:00Z',
    notatki: 'Stały klient, duże zamówienia'
  },
  {
    id: 2,
    nazwa: 'Vetcom Kraków',
    ulica: 'ul. Floriańska 10',
    kod_pocztowy: '31-021',
    miasto: 'Kraków',
    telefon: '+48 12 987 65 43',
    email: 'krakow@vetcom.pl',
    indeks: 'VET002',
    status: 'aktywny' as const,
    adres: 'ul. Floriańska 10',
    data_utworzenia: '2023-02-20T14:30:00Z',
    notatki: 'Specjalizacja w sprzęcie chirurgicznym'
  },
  {
    id: 3,
    nazwa: 'Lecznica Zwierząt Gdańsk',
    ulica: 'ul. Długa 45',
    kod_pocztowy: '80-831',
    miasto: 'Gdańsk',
    telefon: '+48 58 456 78 90',
    email: 'gdansk@lecznica.pl',
    indeks: 'LEZ003',
    status: 'potencjalny' as const,
    adres: 'ul. Długa 45',
    data_utworzenia: '2023-03-10T09:15:00Z',
    notatki: 'Potencjalny klient - pierwsza wizyta zaplanowana'
  }
];
