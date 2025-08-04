import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Mail, Building2, Phone, UserPlus, ArrowLeft, MapPin, Navigation } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface AddKlientFormProps {
  onSuccess?: () => void;
}

const AddKlientForm: React.FC<AddKlientFormProps> = ({ onSuccess }) => {
  const [form, setForm] = useState({
    nazwa_firmy: '',
    nip: '',
    regon: '',
    ulica: '',
    kod_pocztowy: '',
    miasto: '',
    kraj: 'Polska',
    telefon: '',
    email: '',
    indeks: '',
    status: 'aktywny',
    latitude: '',
    longitude: ''
  });
  const [loading, setLoading] = useState(false);
  const [geocodingLoading, setGeocodingLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pracownicy, setPracownicy] = useState<any[]>([]);
  const [loadingPracownicy, setLoadingPracownicy] = useState(false);

  console.log('AddKlientForm render - form.indeks:', form?.indeks);
  console.log('AddKlientForm render - pracownicy.length:', pracownicy?.length);
  console.log('AddKlientForm render - loadingPracownicy:', loadingPracownicy);
  const navigate = useNavigate();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleStatusChange = (value: string) => {
    setForm({ ...form, status: value });
  };

  const handlePracownikChange = (value: string) => {
    console.log('AddKlientForm - handlePracownikChange:', value);
    setForm({ ...form, indeks: value === '' ? null : value });
  };

  // Pobierz listę pracowników
  React.useEffect(() => {
    const fetchPracownicy = async () => {
      console.log('AddKlientForm - Rozpoczynam pobieranie pracowników...');
      setLoadingPracownicy(true);
      try {
        const res = await fetch('/api/pracownicy');
        console.log('AddKlientForm - Odpowiedź z API pracownicy:', res.status, res.ok);
        if (res.ok) {
          const data = await res.json();
          console.log('AddKlientForm - Pobrane dane pracowników:', data);
          console.log('AddKlientForm - Szczegóły każdego pracownika:');
          data.forEach((pracownik, index) => {
            console.log(`Pracownik ${index}:`, {
              id: pracownik.id,
              idType: typeof pracownik.id,
              imie: pracownik.imie,
              nazwisko: pracownik.nazwisko
            });
          });
          setPracownicy(data);
        } else {
          console.error('AddKlientForm - Błąd pobierania pracowników:', res.status);
        }
      } catch (error) {
        console.error('AddKlientForm - Błąd podczas pobierania pracowników:', error);
      } finally {
        setLoadingPracownicy(false);
        console.log('AddKlientForm - Zakończono pobieranie pracowników');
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
      const res = await fetch('/api/klienci', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Błąd dodawania klienta');
      }
      setSuccess(true);
      setForm({
        nazwa_firmy: '', nip: '', regon: '', ulica: '', kod_pocztowy: '', miasto: '', kraj: 'Polska', telefon: '', email: '', indeks: '', status: 'aktywny', latitude: '', longitude: ''
      });
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex justify-center items-center min-h-[80vh] bg-slate-50 py-4 sm:py-8">
      <Card className="w-full max-w-xl shadow-lg border-0 relative mx-4">
        {/* Przycisk cofania w prawym górnym rogu */}
        <button
          type="button"
          onClick={() => navigate('/klienci')}
          className="absolute right-3 sm:right-4 top-3 sm:top-4 p-2 rounded-full hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-300"
          title="Wróć do listy klientów"
        >
          <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6 text-slate-500" />
        </button>
        <CardHeader className="flex flex-col items-center gap-2 pb-2">
          <div className="bg-green-100 rounded-full p-2 sm:p-3 mb-2">
            <UserPlus className="w-6 h-6 sm:w-8 sm:h-8 text-green-600" />
          </div>
          <CardTitle className="text-xl sm:text-2xl font-bold text-center">Dodaj nowego klienta</CardTitle>
          <CardDescription className="text-center text-slate-600 text-sm sm:text-base">
            Wprowadź dane firmy, aby dodać nowego klienta do systemu.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit} autoComplete="off">
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="nazwa_firmy">Nazwa firmy *</Label>
              <div className="relative">
                <Input name="nazwa_firmy" id="nazwa_firmy" value={form.nazwa_firmy} onChange={handleChange} required placeholder="np. Scanvet Warszawa" className="pl-10" />
                <Building2 className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="email">Email *</Label>
              <div className="relative">
                <Input name="email" id="email" type="email" value={form.email} onChange={handleChange} required placeholder="np. biuro@firma.pl" className="pl-10" />
                <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="nip">NIP</Label>
              <Input name="nip" id="nip" value={form.nip} onChange={handleChange} placeholder="np. 1234567890" />
            </div>
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="telefon">Telefon</Label>
              <div className="relative">
                <Input name="telefon" id="telefon" value={form.telefon} onChange={handleChange} placeholder="np. +48 123 456 789" className="pl-10" />
                <Phone className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="regon">REGON</Label>
              <Input name="regon" id="regon" value={form.regon} onChange={handleChange} placeholder="np. 123456789" />
            </div>
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="indeks">Przypisany pracownik</Label>
              {loadingPracownicy ? (
                <div className="flex items-center space-x-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                  <span className="text-sm text-gray-500">Ładowanie pracowników...</span>
                </div>
              ) : pracownicy && pracownicy.length > 0 ? (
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
              ) : (
                <div className="text-sm text-gray-500">Brak dostępnych pracowników</div>
              )}
            </div>
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="ulica">Ulica</Label>
              <Input name="ulica" id="ulica" value={form.ulica} onChange={handleChange} placeholder="np. ul. Przykładowa 1" />
            </div>
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="kod_pocztowy">Kod pocztowy</Label>
              <Input name="kod_pocztowy" id="kod_pocztowy" value={form.kod_pocztowy} onChange={handleChange} placeholder="np. 00-001" />
            </div>
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="miasto">Miasto</Label>
              <Input name="miasto" id="miasto" value={form.miasto} onChange={handleChange} placeholder="np. Warszawa" />
            </div>
            <div className="space-y-2 sm:space-y-3">
              <Label htmlFor="kraj">Kraj</Label>
              <Input name="kraj" id="kraj" value={form.kraj} onChange={handleChange} placeholder="np. Polska" />
            </div>
            <div className="space-y-2 sm:space-y-3 md:col-span-2">
              <Label htmlFor="status">Status klienta</Label>
              <Select value={form.status} onValueChange={handleStatusChange}>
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
            <div className="space-y-2 sm:space-y-3 md:col-span-2">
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
            {error && <div className="text-red-600 text-center w-full text-sm">{error}</div>}
            {success && <div className="text-green-600 text-center w-full text-sm">Klient został dodany!</div>}
            <Button type="submit" className="w-full mt-2" disabled={loading}>
              {loading ? 'Dodawanie...' : 'Dodaj klienta'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
};

export default AddKlientForm; 