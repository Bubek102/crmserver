import { Czynnosc } from '@/types';
import { useApiCore } from './useApiCore';

export function useCzynnosci(dependencies: unknown[] = []) {
  // Poprawiony endpoint zgodny z backendem i proxy
  return useApiCore<Czynnosc[]>('/czynnosci', null, dependencies);
}
