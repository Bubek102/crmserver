import { useState, useEffect, useCallback, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface InfiniteScrollResult<T> {
  data: T[];
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  refresh: () => Promise<void>;
  reset: () => void;
}

export function useInfiniteScroll<T>(
  endpoint: string,
  dependencies: unknown[] = []
): InfiniteScrollResult<T> {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const { toast } = useToast();
  
  // Cache dla endpointów aby uniknąć niespójności
  const cacheKey = JSON.stringify({ endpoint, dependencies });
  const cacheRef = useRef<{ [key: string]: T[] }>({});

  // Dodajemy zabezpieczenie przed zbyt dużą liczbą stron
  const MAX_PAGES = 10; // Zmniejszamy z 25 do 10 stron
  const MAX_TOTAL_RECORDS = 200; // Zmniejszamy z 500 do 200 rekordów

  const fetchData = useCallback(async (page: number = 1, append: boolean = false) => {
    try {
      // Sprawdź cache dla pierwszej strony
      if (page === 1 && !append && cacheRef.current[cacheKey]) {
        console.log('📦 Using cached data for:', cacheKey);
        setData(cacheRef.current[cacheKey]);
        setLoading(false);
        return;
      }

      // Zabezpieczenie przed zbyt dużą liczbą stron
      if (page > MAX_PAGES) {
        setHasMore(false);
        return;
      }

      // Zabezpieczenie przed zbyt dużą liczbą rekordów
      if (append && data.length >= MAX_TOTAL_RECORDS) {
        setHasMore(false);
        return;
      }

      if (page === 1) {
        setLoading(true);
      } else {
        setIsLoadingMore(true);
      }
      setError(null);
      
      const url = new URL(`${API_BASE_URL}${endpoint}`);
      url.searchParams.set('page', page.toString());
      url.searchParams.set('limit', '20');
      
      // Dodaj timestamp aby uniknąć cache'owania
      url.searchParams.set('_t', Date.now().toString());
      
      const response = await fetch(url.toString(), {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(5000) // Zmniejszamy z 10 sekund do 5 sekund
      });
      
      if (!response.ok) {
        // Tylko dla 429 blokujemy dalsze ładowanie
        if (response.status === 429) {
          setHasMore(false);
          setError('Zbyt wiele zapytań. Spróbuj ponownie za chwilę.');
          return; // Nie rzucamy błędu, tylko kończymy
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result = await response.json();
      
      if (result.data && result.pagination) {
        // Sprawdź czy nie przekroczyliśmy limitu rekordów
        const newTotalRecords = append ? data.length + result.data.length : result.data.length;
        if (newTotalRecords > MAX_TOTAL_RECORDS) {
          setHasMore(false);
          // Ogranicz dane do limitu
          const remainingSlots = MAX_TOTAL_RECORDS - (append ? data.length : 0);
          const limitedData = result.data.slice(0, remainingSlots);
          
          if (append) {
            setData(prev => [...prev, ...limitedData]);
          } else {
            setData(limitedData);
            // Zapisz do cache'a dla pierwszej strony
            if (page === 1) {
              cacheRef.current[cacheKey] = limitedData;
            }
          }
        } else {
          if (append) {
            setData(prev => [...prev, ...result.data]);
          } else {
            // Sprawdź czy dane się nie zmieniły (dla pierwszej strony)
            if (page === 1 && data.length > 0) {
              const currentIds = new Set(data.map(item => (item as any).id));
              const newIds = new Set(result.data.map((item: any) => item.id));
              const hasChanges = currentIds.size !== newIds.size || 
                !result.data.every((item: any) => currentIds.has(item.id));
              
              if (hasChanges) {
                console.log('⚠️ Data inconsistency detected, updating cache');
                delete cacheRef.current[cacheKey];
              }
            }
            
            setData(result.data);
            // Zapisz do cache'a dla pierwszej strony
            if (page === 1) {
              cacheRef.current[cacheKey] = result.data;
            }
          }
          setHasMore(result.pagination.hasMore);
        }
        setCurrentPage(result.pagination.page);
      } else {
        // Fallback dla starych endpointów bez paginacji
        const newTotalRecords = append ? data.length + result.length : result.length;
        if (newTotalRecords > MAX_TOTAL_RECORDS) {
          setHasMore(false);
          const remainingSlots = MAX_TOTAL_RECORDS - (append ? data.length : 0);
          const limitedData = result.slice(0, remainingSlots);
          
          if (append) {
            setData(prev => [...prev, ...limitedData]);
          } else {
            setData(limitedData);
          }
        } else {
          if (append) {
            setData(prev => [...prev, ...result]);
          } else {
            setData(result);
          }
          setHasMore(false);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Wystąpił błąd';
      setError(message);
      console.error('Błąd w useInfiniteScroll:', {
        endpoint,
        page: currentPage,
        dataLength: data.length,
        error: err
      });
      
      // Nie pokazuj toast dla błędów 429 - już obsłużone wyżej
      if (!message.includes('429')) {
        toast({
          title: "Błąd ładowania danych",
          description: message,
          variant: "destructive",
        });
      }
    } finally {
      setLoading(false);
      setIsLoadingMore(false);
    }
  }, [endpoint, toast]);

  const loadMore = useCallback(async () => {
    if (!hasMore || isLoadingMore || error) return; // Nie ładuj więcej jeśli jest błąd
    await fetchData(currentPage + 1, true);
  }, [hasMore, isLoadingMore, currentPage, fetchData, error]);

  const refresh = useCallback(async () => {
    setCurrentPage(1);
    setError(null); // Wyczyść błąd przed odświeżeniem
    await fetchData(1, false);
  }, [fetchData]);

  const reset = useCallback(() => {
    setData([]);
    setCurrentPage(1);
    setHasMore(true);
    setError(null);
    setLoading(false);
    setIsLoadingMore(false);
    // Wyczyść cache dla tego endpointu
    delete cacheRef.current[cacheKey];
  }, [cacheKey]);

  useEffect(() => {
    // Dodaj debounce dla reset i fetchData
    const timeoutId = setTimeout(() => {
      console.log('🔄 useInfiniteScroll reset i fetchData:', { endpoint, dependencies });
      reset();
      fetchData(1, false);
    }, 50); // Zmniejszamy z 100ms do 50ms debounce
    
    // Cleanup przy unmount
    return () => {
      clearTimeout(timeoutId);
      setData([]);
      setCurrentPage(1);
      setHasMore(true);
      setError(null);
      // Wyczyść cache dla tego endpointu
      delete cacheRef.current[cacheKey];
    };
  }, dependencies);

  return {
    data,
    loading,
    error,
    hasMore,
    loadMore,
    refresh,
    reset
  };
} 