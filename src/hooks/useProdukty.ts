
import { Produkt } from '@/types';
import { useApi } from './useApi';

export function useProdukty(dependencies: unknown[] = []) {
  return useApi<Produkt[]>('/produkty', dependencies);
}
