import { useState, useEffect, createContext, useContext } from 'react';
import { Pracownik } from '@/types';
import { useToast } from '@/hooks/use-toast';
import jwt_decode from 'jwt-decode';

interface AuthContextType {
  user: Pracownik | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  loading: boolean;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}

export function useAuthProvider() {
  const [user, setUser] = useState<Pracownik | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      const token = localStorage.getItem('auth_token');
      const userData = localStorage.getItem('auth_user');
      if (token && userData) {
        setUser(JSON.parse(userData));
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      if (!response.ok) {
        const err = await response.json();
        toast({
          title: 'Błąd logowania',
          description: err.error || 'Nieprawidłowe dane logowania.',
          variant: 'destructive',
        });
        return false;
      }
      const data = await response.json();
      localStorage.setItem('auth_token', data.token);
      localStorage.setItem('auth_user', JSON.stringify(data.user));
      setUser(data.user);
      toast({
        title: 'Sukces',
        description: `Witaj ${data.user.imie}!`,
      });
      return true;
    } catch (error) {
      toast({
        title: 'Błąd logowania',
        description: 'Wystąpił błąd podczas logowania.',
        variant: 'destructive',
      });
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    setUser(null);
    toast({
      title: 'Wylogowano',
      description: 'Do zobaczenia!',
    });
  };

  return { user, login, logout, loading };
}
