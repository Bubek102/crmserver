import { useState, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

export interface ApiResult<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  post: (postData: unknown) => Promise<unknown>;
  put: (id: number, putData: unknown) => Promise<unknown>;
  remove: (id: number) => Promise<void>;
}

export function useApiCore<T>(
  endpoint: string, 
  mockDataProvider: (() => T) | null,
  dependencies: unknown[] = []
): ApiResult<T> {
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
      
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result = await response.json();
      setData(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Wystąpił błąd';
      setError(message);
      toast({
        title: "Błąd",
        description: message,
        variant: "destructive",
      });
      
      // Jeśli wystąpił błąd i mamy mockDataProvider, użyj mockowych danych
      if (mockDataProvider) {
        setData(mockDataProvider());
      }
    } finally {
      setLoading(false);
    }
  };

  const post = async (postData: unknown) => {
    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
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

      const result = await response.json();
      
      toast({
        title: "Sukces",
        description: "Dane zostały zapisane",
      });
      
      fetchData(); // Refresh data
      return result;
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
      const response = await fetch(`${API_BASE_URL}${endpoint}/${id}`, {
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

      const result = await response.json();
      
      toast({
        title: "Sukces",
        description: "Dane zostały zaktualizowane",
      });
      
      fetchData(); // Refresh data
      return result;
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
      const response = await fetch(`${API_BASE_URL}${endpoint}/${id}`, {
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
