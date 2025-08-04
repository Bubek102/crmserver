
// Legacy API hook - kept for backward compatibility
// Use specific hooks like useKlienci, useProdukty, etc. for new code

import { useState, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';

export function useApi<T>(endpoint: string, dependencies: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetchData();
  }, dependencies);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Dodaj /api na początku endpointu żeby użyć proxy Vite
      const apiEndpoint = endpoint.startsWith('/api/') ? endpoint : `/api${endpoint}`;
      
      const response = await fetch(apiEndpoint, {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      setData(result as T);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Wystąpił błąd';
      setError(message);
      toast({
        title: "Błąd",
        description: message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const post = async (postData: unknown) => {
    try {
      // Dodaj /api na początku endpointu żeby użyć proxy Vite
      const apiEndpoint = endpoint.startsWith('/api/') ? endpoint : `/api${endpoint}`;
      
      const response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(postData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      toast({
        title: "Sukces",
        description: "Dane zostały zapisane",
      });

      fetchData(); // Refresh data
      return await response.json();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Wystąpił błąd';
      toast({
        title: "Błąd",
        description: message,
        variant: "destructive",
      });
      throw err;
    }
  };

  const put = async (id: number, putData: unknown) => {
    try {
      // Dodaj /api na początku endpointu żeby użyć proxy Vite
      const apiEndpoint = endpoint.startsWith('/api/') ? endpoint : `/api${endpoint}`;
      
      const response = await fetch(`${apiEndpoint}/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(putData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      toast({
        title: "Sukces",
        description: "Dane zostały zaktualizowane",
      });

      fetchData(); // Refresh data
      return await response.json();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Wystąpił błąd';
      toast({
        title: "Błąd",
        description: message,
        variant: "destructive",
      });
      throw err;
    }
  };

  const remove = async (id: number) => {
    try {
      // Dodaj /api na początku endpointu żeby użyć proxy Vite
      const apiEndpoint = endpoint.startsWith('/api/') ? endpoint : `/api${endpoint}`;
      
      const response = await fetch(`${apiEndpoint}/${id}`, {
        method: 'DELETE',
        headers: {
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      toast({
        title: "Sukces",
        description: "Rekord został usunięty",
      });

      fetchData(); // Refresh data
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Wystąpił błąd';
      toast({
        title: "Błąd",
        description: message,
        variant: "destructive",
      });
      throw err;
    }
  };

  return { data, loading, error, refetch: fetchData, post, put, remove };
}

// Re-export specific hooks for new code
export { useKlienci } from './useKlienci';
export { useProdukty } from './useProdukty';
export { useCzynnosci } from './useCzynnosci';
export { useZamowienia } from './useZamowienia';
export { useDashboard } from './useDashboard';