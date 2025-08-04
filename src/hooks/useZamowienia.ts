
import { useApi } from './useApi';
import { Zamowienie } from '@/types';

export const useZamowienia = (idPracownika?: number) => {
  const endpoint = idPracownika ? `/zamowienia?id_pracownika=${idPracownika}` : '/zamowienia';
  console.log('🔍 useZamowienia - endpoint:', endpoint, 'idPracownika:', idPracownika);
  return useApi<Zamowienie[]>(endpoint);
};

export const useZamowienie = (id: number) => {
  return useApi<Zamowienie>(`/zamowienia/${id}`);
};

export const useZamowieniaStats = (idPracownika?: number) => {
  const endpoint = idPracownika ? `/zamowienia/stats?id_pracownika=${idPracownika}` : '/zamowienia/stats';
  return useApi<{
    wysłany: number;
    oczekujace: number;
    zatwierdzone: number;
    zrealizowane: number;
    w_tym_miesiacu: number;
    wartosc_ogolem: number;
  }>(endpoint);
};
