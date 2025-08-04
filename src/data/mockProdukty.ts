
import { Produkt } from '@/types';

export const mockProdukty: Produkt[] = [
  {
    id: 1,
    nazwa: 'Aparat USG ProVet 3000',
    opis: 'Profesjonalny aparat ultrasonograficzny dla weterynarii',
    kategoria: 'Diagnostyka',
    cena: 45000,
    aktywny: true
  },
  {
    id: 2,
    nazwa: 'Zestaw chirurgiczny VetSurg',
    opis: 'Kompletny zestaw narzędzi chirurgicznych',
    kategoria: 'Chirurgia',
    cena: 12500,
    aktywny: true
  },
  {
    id: 3,
    nazwa: 'Mikroskop VetLab 200X',
    opis: 'Mikroskop laboratoryjny do badań weterynaryjnych',
    kategoria: 'Laboratorium',
    cena: 8900,
    aktywny: false
  }
];
