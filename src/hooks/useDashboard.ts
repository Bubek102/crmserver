import { DashboardStats } from '@/types';
import { useApiCore } from './useApiCore';

export function useDashboard(dependencies: unknown[] = []) {
  const mockData = () => ({
    ilosc_wizyt: 0,
    wizyty_tydzien: 0,
    klienci_tydzien: 0,
    produkty_sprzedane_tydzien: 0
  });

  return useApiCore<DashboardStats>('/dashboard/stats', mockData, dependencies);
}
