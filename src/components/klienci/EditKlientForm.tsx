import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Mail, Building2, Phone, UserCog, ArrowLeft, MapPin, Navigation } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

interface EditKlientFormProps {
  klient: any;
  onCancel: () => void;
  onSuccess: (updated: any) => void;
  klientSnapshot?: any; // Zrzut danych przed edycją
}

const EditKlientForm: React.FC<EditKlientFormProps> = ({ klient, onCancel, onSuccess, klientSnapshot }) => {
  console.log('EditKlientForm render - klient:', klient);
  
  if (!klient) {
    console.error('EditKlientForm: klient is undefined');
    return (
      <div className="flex justify-center items-center min-h-[80vh] bg-slate-50 py-8">
        <Card className="w-full max-w-xl shadow-lg border-0">
          <CardContent className="text-center py-8">
            <div className="text-red-600">Błąd: Brak danych klienta</div>
            <Button onClick={onCancel} className="mt-4">Powrót</Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  
  const { user } = useAuth();
  const [form, setForm] = useState({ 
    ...klient,
    indeks: klient.indeks ? klient.indeks.toString() : '',
    latitude: klient.latitude?.toString() || '',
    longitude: klient.longitude?.toString() || ''
  });
  const [loading, setLoading] = useState(false);
  const [geocodingLoading, setGeocodingLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pracownicy, setPracownicy] = useState<any[]>([]);
  const [loadingPracownicy, setLoadingPracownicy] = useState(false);

  console.log('EditKlientForm render - form.indeks:', form?.indeks);
  console.log('EditKlientForm render - pracownicy.length:', pracownicy?.length);
  console.log('EditKlientForm render - loadingPracownicy:', loadingPracownicy);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleStatusChange = (value: string) => {
    setForm({ ...form, status: value });
  };

  const handlePracownikChange = (value: string) => {
    setForm({ ...form, indeks: value === '' ? null : value });
  };

  // Pobierz listę pracowników
  React.useEffect(() => {
    const fetchPracownicy = async () => {
      console.log('Rozpoczynam pobieranie pracowników...');
      setLoadingPracownicy(true);
      try {
        const res = await fetch('/api/pracownicy');
        console.log('Odpowiedź z API pracownicy:', res.status, res.ok);
        if (res.ok) {
          const data = await res.json();
          console.log('Pobrane dane pracowników:', data);
          setPracownicy(data);
        } else {
          console.error('Błąd pobierania pracowników:', res.status);
        }
      } catch (error) {
        console.error('Błąd podczas pobierania pracowników:', error);
      } finally {
        setLoadingPracownicy(false);
        console.log('Zakończono pobieranie pracowników');
      }
    };

    fetchPracownicy();
  }, []);

  const handleGeocode = async () => {
    if (!form.ulica) {
      setError('Wprowadź ulicę przed geokodowaniem');
      return;
    }

    setGeocodingLoading(true);
    setError(null);
    
    try {
      // Buduj adres z dostępnych danych
      let address = form.ulica;
      if (form.kod_pocztowy) {
        address += `, ${form.kod_pocztowy}`;
      }
      if (form.miasto) {
        address += ` ${form.miasto}`;
      }
      if (form.kraj) {
        address += `, ${form.kraj}`;
      }
      
      const response = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address })
      });

      const data = await response.json();
      
      if (data.success) {
        setForm({
          ...form,
          latitude: data.latitude.toString(),
          longitude: data.longitude.toString()
        });
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      } else {
        setError('Nie udało się geokodować adresu. Sprawdź poprawność danych.');
      }
    } catch (err: any) {
      setError('Błąd podczas geokodowania: ' + err.message);
    } finally {
      setGeocodingLoading(false);
    }
  };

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
        ...form,
        _snapshot: klientSnapshot // Dodaj zrzut danych do żądania
      };

      const res = await fetch(`/api/klienci/${klient.id}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(dataToSend)
      });
      
      if (!res.ok) {
        const data = await res.json();
        console.error('Błąd edycji klienta:', data);
        
        // Sprawdź czy to błąd autoryzacji
        if (res.status === 401) {
          throw new Error('Sesja wygasła. Zaloguj się ponownie.');
        }
        
        throw new Error(data.error || 'Błąd edycji klienta');
      }
      
      setSuccess(true);
      onSuccess({ ...form });
    } catch (err: any) {
      console.error('Błąd podczas edycji klienta:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex justify-center items-center min-h-[80vh] bg-slate-50 py-8">
      <Card className="w-full max-w-xl shadow-lg border-0 relative">
        <button
          type="button"
          onClick={onCancel}
          className="absolute right-4 top-4 p-2 rounded-full hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-300"
          title="Anuluj edycję"
        >
          <ArrowLeft className="w-6 h-6 text-slate-500" />
        </button>
        <CardHeader className="flex flex-col items-center gap-2 pb-2">
          <div className="bg-blue-100 rounded-full p-3 mb-2">
            <UserCog className="w-8 h-8 text-blue-600" />
          </div>
          <CardTitle className="text-2xl font-bold text-center">Edytuj klienta</CardTitle>
          <CardDescription className="text-center text-slate-600">
            Zmień dane klienta i zapisz zmiany.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit} autoComplete="off">
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <Label htmlFor="nazwa_firmy">Nazwa firmy *</Label>
              <div className="relative">
                <Input name="nazwa_firmy" id="nazwa_firmy" value={form.nazwa_firmy || ''} onChange={handleChange} required placeholder="np. Scanvet Warszawa" className="pl-10" />
                <Building2 className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>
            <div className="space-y-3">
              <Label htmlFor="email">Email *</Label>
              <div className="relative">
                <Input name="email" id="email" type="email" value={form.email || ''} onChange={handleChange} required placeholder="np. biuro@firma.pl" className="pl-10" />
                <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>
            <div className="space-y-3">
              <Label htmlFor="nip">NIP</Label>
              <Input name="nip" id="nip" value={form.nip || ''} onChange={handleChange} placeholder="np. 1234567890" />
            </div>
            <div className="space-y-3">
              <Label htmlFor="telefon">Telefon</Label>
              <div className="relative">
                <Input name="telefon" id="telefon" value={form.telefon || ''} onChange={handleChange} placeholder="np. +48 123 456 789" className="pl-10" />
                <Phone className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>
            <div className="space-y-3">
              <Label htmlFor="regon">REGON</Label>
              <Input name="regon" id="regon" value={form.regon || ''} onChange={handleChange} placeholder="np. 123456789" />
            </div>
            <div className="space-y-3">
              <Label htmlFor="indeks">Przypisany pracownik</Label>
              {loadingPracownicy ? (
                <div className="flex items-center space-x-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                  <span className="text-sm text-gray-500">Ładowanie pracowników...</span>
                </div>
              ) : (
                <Select value={form.indeks || '1'} onValueChange={handlePracownikChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Wybierz pracownika" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Brak przypisanego pracownika</SelectItem>
                    {Array.isArray(pracownicy) && pracownicy
                      .filter(pracownik => pracownik && typeof pracownik.id === 'number' && pracownik.id > 1)
                      .map(pracownik => {
                        const displayName = `${(pracownik.imie || '')} ${(pracownik.nazwisko || '')}`.trim();
                        return (
                          <SelectItem key={pracownik.id} value={pracownik.id.toString()}>
                            {displayName}
                          </SelectItem>
                        );
                      })}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-3">
              <Label htmlFor="ulica">Ulica</Label>
              <Input name="ulica" id="ulica" value={form.ulica || ''} onChange={handleChange} placeholder="np. ul. Przykładowa 1" />
            </div>
            <div className="space-y-3">
              <Label htmlFor="kod_pocztowy">Kod pocztowy</Label>
              <Input name="kod_pocztowy" id="kod_pocztowy" value={form.kod_pocztowy || ''} onChange={handleChange} placeholder="np. 00-001" />
            </div>
            <div className="space-y-3">
              <Label htmlFor="miasto">Miasto</Label>
              <Input name="miasto" id="miasto" value={form.miasto || ''} onChange={handleChange} placeholder="np. Warszawa" />
            </div>
            <div className="space-y-3">
              <Label htmlFor="kraj">Kraj</Label>
              <Input name="kraj" id="kraj" value={form.kraj || ''} onChange={handleChange} placeholder="np. Polska" />
            </div>
            <div className="space-y-3">
              <Label htmlFor="status">Status klienta</Label>
              <Select value={form.status || 'aktywny'} onValueChange={handleStatusChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Wybierz status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="aktywny">Aktywny</SelectItem>
                  <SelectItem value="zamrozony">Zamrożony</SelectItem>
                  <SelectItem value="potencjalny">Potencjalny</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Sekcja współrzędnych geograficznych */}
            <div className="space-y-3 md:col-span-2">
              <div className="flex items-center gap-2 mb-2">
                <MapPin className="w-4 h-4 text-slate-400" />
                <Label className="text-sm font-medium">Współrzędne geograficzne</Label>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="latitude">Szerokość (Latitude)</Label>
                  <Input 
                    name="latitude" 
                    id="latitude" 
                    type="number" 
                    step="0.00000001"
                    value={form.latitude} 
                    onChange={handleChange} 
                    placeholder="np. 52.2297" 
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="longitude">Długość (Longitude)</Label>
                  <Input 
                    name="longitude" 
                    id="longitude" 
                    type="number" 
                    step="0.00000001"
                    value={form.longitude} 
                    onChange={handleChange} 
                    placeholder="np. 21.0122" 
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm text-slate-500">Akcje</Label>
                  <Button 
                    type="button"
                    variant="outline" 
                    size="sm" 
                    onClick={handleGeocode}
                    disabled={geocodingLoading || !form.ulica}
                    className="w-full"
                  >
                    {geocodingLoading ? (
                      <>Ładowanie...</>
                    ) : (
                      <>
                        <Navigation className="w-4 h-4 mr-2" />
                        Pobierz współrzędne
                      </>
                    )}
                  </Button>
                </div>
              </div>
              
              {form.latitude && form.longitude && (
                <div className="text-xs text-green-600 bg-green-50 p-2 rounded">
                  ✓ Współrzędne ustawione: {form.latitude}, {form.longitude}
                </div>
              )}
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-2 pt-2">
            {error && <div className="text-red-600 text-center w-full">{error}</div>}
            {success && <div className="text-green-600 text-center w-full">Zapisano zmiany!</div>}
            <Button type="submit" className="w-full mt-2" disabled={loading}>
              {loading ? 'Zapisywanie...' : 'Zapisz zmiany'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
};

export default EditKlientForm; 