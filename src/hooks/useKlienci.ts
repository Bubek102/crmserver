import { Klient } from '@/types';
import { useApi } from './useApi';

export function useKlienci(offset = 0, limit = 20, dependencies: unknown[] = []) {
  return useApi<Klient[]>(`/klienci?offset=${offset}&limit=${limit}`, [offset, limit, ...dependencies]);
}
