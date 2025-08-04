import { Pracownik } from '@/types';
import { useApiCore } from './useApiCore';

export function usePracownicy(dependencies: unknown[] = []) {
  const mockData = () => ([]);
  return useApiCore<Pracownik[]>('/pracownicy', mockData, dependencies);
} 