import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

const EditProduktForm: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [nazwa, setNazwa] = useState('');
  const [opis, setOpis] = useState('');
  const [kategoria, setKategoria] = useState('');
  const [cena, setCena] = useState('');
  const [aktywny, setAktywny] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [produktSnapshot, setProduktSnapshot] = useState<any>(null); // Zrzut danych przed edycją
  const navigate = useNavigate();

  // Pobieranie danych produktu
  useEffect(() => {
    const fetchProdukt = async () => {
      try {
        const res = await fetch(`/api/produkty/${id}`);
        if (res.ok) {
          const produkt = await res.json();
          setNazwa(produkt.nazwa || '');
          setOpis(produkt.opis || '');
          setKategoria(produkt.kategoria || '');
          setCena(produkt.cena?.toString() || '');
          setAktywny(produkt.aktywny !== false);
          
          // Utwórz zrzut danych po pobraniu
          const snapshot = {
            nazwa: produkt.nazwa || '',
            opis: produkt.opis || '',
            kategoria: produkt.kategoria || '',
            cena: produkt.cena || 0,
            aktywny: produkt.aktywny !== false
          };
          setProduktSnapshot(snapshot);
          console.log('📸 Utworzono zrzut danych produktu:', snapshot);
        } else {
          setError('Nie udało się pobrać danych produktu');
          setTimeout(() => navigate('/produkty'), 2000);
        }
      } catch (error) {
        setError('Błąd podczas pobierania danych produktu');
        setTimeout(() => navigate('/produkty'), 2000);
      } finally {
        setLoadingData(false);
      }
    };

    if (id) {
      fetchProdukt();
    }
  }, [id, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setLoading(true);
    
    try {
      // Sprawdź czy użytkownik jest zalogowany
      if (!user) {
        throw new Error('Brak danych użytkownika. Zaloguj się ponownie.');
      }

      // Pobierz token z localStorage
      const token = localStorage.getItem('auth_token');
      
      console.log('Debug - Token:', token ? 'istnieje' : 'brak');
      console.log('Debug - User data:', user);
      
      if (!token) {
        throw new Error('Brak tokena autoryzacyjnego. Zaloguj się ponownie.');
      }

             // Przygotuj dane do wysłania z informacją o zrzucie
       const dataToSend = {
         nazwa,
         opis,
         kategoria,
         cena: Number(cena),
         aktywny,
         _snapshot: produktSnapshot // Dodaj zrzut danych do żądania
       };
       
       console.log('🔍 Debug - Dane wysyłane do serwera:', dataToSend);
       console.log('🔍 Debug - Zrzut danych produktu:', produktSnapshot);

      const res = await fetch(`/api/produkty/${id}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(dataToSend)
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        console.error('Błąd edycji produktu:', errorData);
        
        // Sprawdź czy to błąd autoryzacji
        if (res.status === 401) {
          throw new Error('Sesja wygasła. Zaloguj się ponownie.');
        }
        
        throw new Error(errorData.error || 'Błąd podczas edycji produktu');
      }
      
      setSuccess(true);
      setTimeout(() => {
        navigate('/produkty');
      }, 1000);
    } catch (err: any) {
      console.error('Błąd podczas edycji produktu:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loadingData) {
    return (
      <div className="space-y-6">
        <div className="flex items-center space-x-4">
          <Button variant="ghost" asChild>
            <Link to="/produkty">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Powrót
            </Link>
          </Button>
          <h1 className="text-3xl font-bold text-slate-900">Edycja produktu</h1>
        </div>
        <div className="space-y-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-12 bg-slate-200 rounded animate-pulse"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <Button variant="ghost" asChild>
          <Link to="/produkty">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Powrót
          </Link>
        </Button>
        <h1 className="text-3xl font-bold text-slate-900">Edycja produktu</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Informacje o produkcie</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="nazwa">Nazwa produktu *</Label>
                <Input
                  id="nazwa"
                  value={nazwa}
                  onChange={(e) => setNazwa(e.target.value)}
                  placeholder="Wprowadź nazwę produktu"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="kategoria">Kategoria *</Label>
                <Input
                  id="kategoria"
                  value={kategoria}
                  onChange={(e) => setKategoria(e.target.value)}
                  placeholder="Wprowadź kategorię"
                  required
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="opis">Opis</Label>
              <Textarea
                id="opis"
                value={opis}
                onChange={(e) => setOpis(e.target.value)}
                placeholder="Wprowadź opis produktu"
                rows={3}
              />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="cena">Cena (zł) *</Label>
                <Input
                  id="cena"
                  value={cena}
                  onChange={(e) => setCena(e.target.value)}
                  placeholder="0.00"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                />
              </div>
              <div className="flex items-center space-x-3 pt-6">
                <Switch
                  id="aktywny"
                  checked={aktywny}
                  onCheckedChange={setAktywny}
                />
                <Label htmlFor="aktywny" className="text-sm font-medium">
                  Produkt aktywny
                </Label>
              </div>
            </div>
            
            {error && (
              <div className="text-red-600 text-center p-3 bg-red-50 rounded-lg">
                {error}
              </div>
            )}
            {success && (
              <div className="text-green-600 text-center p-3 bg-green-50 rounded-lg">
                Zmiany zostały zapisane! Przekierowywanie...
              </div>
            )}
            <div className="flex justify-end space-x-4">
              <Button variant="outline" asChild>
                <Link to="/produkty">Anuluj</Link>
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Zapisywanie...' : 'Zapisz zmiany'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default EditProduktForm; 