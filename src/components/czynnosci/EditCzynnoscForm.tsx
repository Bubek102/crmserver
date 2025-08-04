import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useProdukty } from '@/hooks/useProdukty';
import { useKlienci } from '@/hooks/useKlienci';
import { useAuth } from '@/hooks/useAuth';
import { useApi } from '@/hooks/useApi';
import { Calendar, Clock, FileText, Package, TimerReset } from 'lucide-react';
import { TypCzynnosci, Klient, Produkt } from '@/types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import AsyncSelect from 'react-select/async';

function toLocalDatetimeInput(isoString: string) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const tzOffset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - tzOffset * 60000);
  return local.toISOString().slice(0, 16);
}

// Funkcja do pobierania nazwy klienta po ID
async function fetchKlientLabel(id: string): Promise<string> {
  try {
    const res = await fetch(`/api/klienci/${id}`);
    const data = await res.json();
    return data?.nazwa || data?.nazwa_firmy || '';
  } catch {
    return '';
  }
}

export const EditCzynnoscForm: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: klienci } = useKlienci();
  const { data: produkty } = useProdukty();
  const { data, loading, error, refetch, put } = useApi<any>(`/api/czynnosci`); // do pobrania listy, potem fetch pojedynczy
  const [formData, setFormData] = useState<any>(null);
  const [wybraneProducty, setWybraneProducty] = useState<any[]>([]);
  const [kategorie, setKategorie] = useState<string[]>([]);
  const [wybranaKategoria, setWybranaKategoria] = useState<string>('');
  const [loadingCzyn, setLoadingCzyn] = useState(true);
  const [errorCzyn, setErrorCzyn] = useState<string | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  // Dodaj lokalny stan na wybraną opcję klienta
  const [selectedKlientOption, setSelectedKlientOption] = useState<{ value: string, label: string } | null>(null);

  // Pobierz szczegóły czynności po ID
  useEffect(() => {
    const fetchCzynnosc = async () => {
      setLoadingCzyn(true);
      setErrorCzyn(null);
      try {
        const res = await fetch(`/api/czynnosc/${id}`);
        if (!res.ok) throw new Error('Nie znaleziono czynności');
        const czynnosc = await res.json();
        setFormData({
          typ_czynnosci: czynnosc.typ_czynnosci || '',
          notatka: czynnosc.notatka || '',
          id_klienta: czynnosc.id_klienta ? czynnosc.id_klienta.toString() : '',
          czas_start: czynnosc.czas_start ? toLocalDatetimeInput(czynnosc.czas_start) : '',
          czas_koniec: czynnosc.czas_koniec ? toLocalDatetimeInput(czynnosc.czas_koniec) : '',
          data_dnia: czynnosc.data_dnia || '',
        });
        setWybraneProducty(
          (czynnosc.produkty || []).map((p: any) => ({
            id: p.id || p.id_produktu,
            nazwa: p.nazwa,
            ilosc: p.ilosc
          }))
        );
      } catch (e: any) {
        setErrorCzyn(e.message);
      } finally {
        setLoadingCzyn(false);
      }
    };
    if (id) fetchCzynnosc();
  }, [id]);

  // Gdy zmienia się id_klienta, ustaw selectedKlientOption na podstawie klienci lub pobierz nazwę przez API
  useEffect(() => {
    if (!formData) return; // Dodaj ten warunek!
    const setOption = async () => {
      if (formData.id_klienta && formData.id_klienta !== 'none') {
        let klient = klienci?.find(k => k.id.toString() === formData.id_klienta) || null;
        let label = klient?.nazwa || klient?.nazwa_firmy || '';
        if (!label) {
          try {
            const res = await fetch(`/api/klienci/${formData.id_klienta}`);
            const data = await res.json();
            label = data?.nazwa || data?.nazwa_firmy || '';
          } catch {}
        }
        setSelectedKlientOption({ value: formData.id_klienta, label });
      } else {
        setSelectedKlientOption(null);
      }
    };
    setOption();
  }, [formData, klienci]);

  // useEffect na id_klienta
  useEffect(() => {
    if (!formData || !formData.id_klienta || formData.id_klienta === 'none') {
      setSelectedKlientOption(null);
      return;
    }
    fetchKlientLabel(formData.id_klienta).then(label => {
      setSelectedKlientOption({ value: formData.id_klienta, label });
    });
  }, [formData && formData.id_klienta]);

  // Pobierz kategorie produktów
  useEffect(() => {
    // Pobierz unikalne kategorie z produktów
    if (produkty && produkty.length > 0) {
      const uniqueKategorie = [...new Set(produkty.map(p => p.kategoria).filter(Boolean))];
      setKategorie(uniqueKategorie.sort());
    }
  }, [produkty]);

  // Automatyczne ustawianie czasu zakończenia na +15 min dla wizyty
  useEffect(() => {
    if (
      formData &&
      formData.typ_czynnosci === 'Wizyta' &&
      formData.czas_start &&
      (!formData.czas_koniec || formData.czas_koniec < formData.czas_start)
    ) {
      const start = new Date(formData.czas_start);
      if (!isNaN(start.getTime())) {
        const end = new Date(start.getTime() + 15 * 60000);
        // Konwertuj na lokalny czas bez przesunięcia UTC
        const endStr = new Date(end.getTime() - end.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        setFormData((prev: any) => ({ ...prev, czas_koniec: endStr }));
      }
    }
    // eslint-disable-next-line
  }, [formData && formData.typ_czynnosci, formData && formData.czas_start]);

  // Funkcja do ustawiania aktualnej godziny w czas_koniec
  const setNowCzasKoniec = () => {
    const now = new Date();
    const nowStr = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setFormData((prev: any) => ({ ...prev, czas_koniec: nowStr }));
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev: any) => ({ ...prev, [field]: value }));
  };

  const handleProduktToggle = (produkt: Produkt, checked: boolean) => {
    if (checked) {
      setWybraneProducty((prev) => [...prev, { id: produkt.id, nazwa: produkt.nazwa, ilosc: 1 }]);
    } else {
      setWybraneProducty((prev) => prev.filter((p) => p.id !== produkt.id));
    }
  };

  const handleIloscChange = (produktId: number, ilosc: number) => {
    setWybraneProducty((prev) =>
      prev.map((p) => (p.id === produktId ? { ...p, ilosc } : p))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData) return;
    
    // Sprawdź czy użytkownik jest zalogowany
    if (!user) {
      alert('Nie jesteś zalogowany. Zaloguj się ponownie.');
      navigate('/login');
      return;
    }
    
    try {
      const token = localStorage.getItem('auth_token');
      if (!token) {
        alert('Brak tokena autoryzacyjnego. Zaloguj się ponownie.');
        navigate('/login');
        return;
      }
      const res = await fetch(`/api/czynnosc/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          ...formData,
          id_klienta: formData.id_klienta && formData.id_klienta !== 'none' ? parseInt(formData.id_klienta) : null,
          produkty: wybraneProducty,
        })
      });
      if (!res.ok) {
        const errorData = await res.json();
        if (res.status === 401) {
          // Token nieprawidłowy - przekieruj do logowania
          alert('Sesja wygasła. Zaloguj się ponownie.');
          localStorage.removeItem('auth_token');
          localStorage.removeItem('auth_user');
          navigate('/login');
          return;
        }
        throw new Error(errorData.error || `HTTP ${res.status}: ${res.statusText}`);
      }
      navigate('/');
    } catch (err) {
      console.error('Błąd podczas edycji czynności:', err);
      alert(`Błąd podczas edycji czynności: ${err instanceof Error ? err.message : 'Nieznany błąd'}`);
    }
  };

  const handleDelete = async () => {
    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetch(`/api/czynnosc/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error('Zbyt wiele zapytań. Spróbuj ponownie za chwilę.');
        }
        throw new Error('Błąd podczas usuwania wpisu');
      }
      setShowDelete(false);
      navigate('/');
    } catch (err) {
      console.error('Błąd podczas usuwania czynności:', err);
      alert(err instanceof Error ? err.message : 'Błąd podczas usuwania wpisu');
    }
  };

  // Dodaj funkcję do pobierania klientów po wpisaniu tekstu (tak jak w CzynnoscForm)
  const loadKlienciOptions = async (inputValue: string, callback: any) => {
    if (!inputValue || inputValue.length < 2) return callback([]);
    try {
      const res = await fetch(`/api/klienci?search=${encodeURIComponent(inputValue)}&limit=20`);
      const data = await res.json();
      callback(data.map((k: any) => ({ value: k.id, label: k.nazwa })));
    } catch {
      callback([]);
    }
  };

  if (loadingCzyn) return <div className="p-8 text-center">Ładowanie danych czynności...</div>;
  if (errorCzyn) return <div className="p-8 text-center text-red-600">{errorCzyn}</div>;
  if (!formData) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center space-x-4">
        <Button variant="outline" onClick={() => navigate('/')}>
          ← Powrót
        </Button>
        <h1 className="text-3xl font-bold text-slate-900">Edytuj czynność</h1>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Główny formularz */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FileText className="w-5 h-5" />
                <span>Szczegóły czynności</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {/* Komunikat dla czynności typu "Edycja" */}
              {formData.typ_czynnosci === 'Edycja' && (
                <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <span className="text-amber-600">⚠️</span>
                    <span className="text-amber-800 font-medium">Czynność typu "Edycja"</span>
                  </div>
                  <p className="text-amber-700 text-sm mt-1">
                    Ta czynność została automatycznie wygenerowana przez system i nie może być edytowana.
                    Służy do śledzenia historii zmian w systemie.
                  </p>
                </div>
              )}
              
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="typ_czynnosci">Typ czynności *</Label>
                    <Select 
                      value={formData.typ_czynnosci} 
                      onValueChange={(value) => handleInputChange('typ_czynnosci', value)}
                      disabled={formData.typ_czynnosci === 'Edycja'}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Wybierz typ czynności" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Wizyta">Wizyta</SelectItem>
                        <SelectItem value="Trasa">Trasa</SelectItem>
                        <SelectItem value="Magazyn">Magazyn</SelectItem>
                        <SelectItem value="Szkolenie">Szkolenie</SelectItem>
                        <SelectItem value="Start pracy">Start pracy</SelectItem>
                        <SelectItem value="Koniec pracy">Koniec pracy</SelectItem>
                        <SelectItem value="Praca niewiązana">Praca niewiązana</SelectItem>
                        <SelectItem value="Edycja">Edycja</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="klient">Klient</Label>
                    <AsyncSelect
                      cacheOptions
                      defaultOptions={[]}
                      loadOptions={loadKlienciOptions}
                      placeholder="Wpisz nazwę klienta..."
                      value={selectedKlientOption}
                      onChange={async option => {
                        if (option && option.value) {
                          const label = await fetchKlientLabel(option.value);
                          setSelectedKlientOption({ value: option.value, label });
                          handleInputChange('id_klienta', option.value);
                        } else {
                          setSelectedKlientOption(null);
                          handleInputChange('id_klienta', '');
                        }
                      }}
                      isClearable
                      isDisabled={formData.typ_czynnosci === 'Edycja'}
                      styles={{ menu: (base) => ({ ...base, zIndex: 100 }) }}
                    />
                    {formData.id_klienta && formData.id_klienta !== 'none' && klienci && (() => {
                      const klient = klienci.find(k => k.id.toString() === formData.id_klienta);
                      if (!klient) return null;
                      return (
                        <div className="mt-2 p-3 border rounded bg-blue-50 text-blue-900 text-sm">
                          <div className="font-semibold">{klient.nazwa || klient.nazwa_firmy}</div>
                          <div>{klient.ulica}, {klient.kod_pocztowy} {klient.miasto}</div>
                          {klient.email && <div>Email: {klient.email}</div>}
                          {klient.telefon && <div>Telefon: {klient.telefon}</div>}
                        </div>
                      );
                    })()}
                  </div>
                </div>
                {/* Data dnia tylko do podglądu, nie do edycji */}
                <div className="space-y-2">
                  <Label className="flex items-center space-x-1">
                    <Calendar className="w-4 h-4" />
                    <span>Data dnia (data utworzenia wpisu)</span>
                  </Label>
                  <div className="px-3 py-2 border rounded bg-gray-50 text-gray-700">
                    {formData.data_dnia && formData.data_dnia.split('-').reverse().join('.')}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="czas_start" className="flex items-center space-x-1">
                      <Clock className="w-4 h-4" />
                      <span>Czas rozpoczęcia *</span>
                    </Label>
                    <Input
                      id="czas_start"
                      type="datetime-local"
                      value={formData.czas_start}
                      onChange={(e) => handleInputChange('czas_start', e.target.value)}
                      required
                      disabled={formData.typ_czynnosci === 'Edycja'}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="czas_koniec" className="flex items-center space-x-1">
                      <Clock className="w-4 h-4" />
                      <span>Czas zakończenia</span>
                      <button type="button" title="Ustaw aktualną godzinę" onClick={setNowCzasKoniec} className="ml-1 p-1 rounded hover:bg-slate-100 focus:outline-none">
                        <TimerReset className="w-4 h-4 text-blue-500" />
                      </button>
                    </Label>
                    <Input
                      id="czas_koniec"
                      type="datetime-local"
                      value={formData.czas_koniec}
                      onChange={(e) => handleInputChange('czas_koniec', e.target.value)}
                      disabled={formData.typ_czynnosci === 'Edycja'}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notatka">Notatka</Label>
                  <Textarea
                    id="notatka"
                    placeholder="Opis czynności i dodatkowe uwagi..."
                    value={formData.notatka}
                    onChange={(e) => handleInputChange('notatka', e.target.value)}
                    rows={4}
                    disabled={formData.typ_czynnosci === 'Edycja'}
                  />
                </div>
                <div className="flex justify-between items-center pt-6 border-t gap-2">
                  {/* Przycisk usuwania - sprawdź uprawnienia */}
                  {(() => {
                    // Nie pokazuj przycisku usuwania dla czynności typu "Edycja"
                    if (formData.typ_czynnosci === 'Edycja') {
                      return (
                        <div className="text-sm text-amber-600 bg-amber-50 px-3 py-2 rounded border">
                          ⚠️ Czynności typu "Edycja" nie można edytować ani usuwać
                        </div>
                      );
                    }
                    
                    // Dla administratorów - mogą usuwać wszystkie czynności (oprócz "Edycja")
                    if (user?.rola === 'ADMIN') {
                      return (
                        <Button type="button" variant="destructive" onClick={() => setShowDelete(true)}>
                          Usuń wpis
                        </Button>
                      );
                    }
                    
                    // Dla pracowników - tylko własne czynności
                    return (
                      <Button type="button" variant="destructive" onClick={() => setShowDelete(true)}>
                        Usuń wpis
                      </Button>
                    );
                  })()}
                  
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => navigate('/czynnosci')}>
                      Anuluj
                    </Button>
                    <Button 
                      type="submit" 
                      disabled={!formData.typ_czynnosci || !formData.czas_start || !formData.data_dnia || formData.typ_czynnosci === 'Edycja'}
                    >
                      Zapisz zmiany
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
        {/* Panel wyboru produktów */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Package className="w-5 h-5" />
                <span>Produkty</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {/* Filtrowanie po kategorii */}
              <div className="mb-4">
                <label className="block text-sm font-medium mb-1">Kategoria produktu</label>
                <select
                  className="w-full border rounded px-2 py-1"
                  value={wybranaKategoria}
                  onChange={e => setWybranaKategoria(e.target.value)}
                >
                  <option value="">Wszystkie kategorie</option>
                  {kategorie.map(kat => (
                    <option key={kat} value={kat}>{kat}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-4">
                {produkty?.filter((p: Produkt) => !wybranaKategoria || p.kategoria === wybranaKategoria).map((produkt: Produkt) => {
                  const wybrany = wybraneProducty.find((p) => p.id === produkt.id);
                  return (
                    <div key={produkt.id} className="space-y-2">
                      <div className="flex items-start space-x-3">
                        <input
                          type="checkbox"
                          checked={!!wybrany}
                          onChange={e => handleProduktToggle(produkt, e.target.checked)}
                          className="mt-1"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900">
                            {produkt.nazwa}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {produkt.kategoria} • {produkt.cena.toLocaleString('pl-PL')} zł
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            {produkt.aktywny ? (
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                Dostępny
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                Nieaktywny
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {wybrany && (
                        <div className="ml-6">
                          <Label htmlFor={`ilosc-${produkt.id}`} className="text-xs">Ilość</Label>
                          <Input
                            id={`ilosc-${produkt.id}`}
                            type="number"
                            min="1"
                            value={wybrany.ilosc}
                            onChange={(e) => handleIloscChange(produkt.id, parseInt(e.target.value) || 1)}
                            className="w-20 h-8 text-sm"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
                {!produkty?.length && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Brak dostępnych produktów
                  </p>
                )}
              </div>
              {wybraneProducty.length > 0 && (
                <div className="mt-6 pt-4 border-t">
                  <h4 className="text-sm font-medium mb-2">Wybrane produkty:</h4>
                  <div className="space-y-1">
                    {wybraneProducty.map((produkt) => (
                      <div key={produkt.id} className="text-xs text-muted-foreground">
                        {produkt.nazwa} × {produkt.ilosc}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      <Dialog open={showDelete} onOpenChange={setShowDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Czy na pewno chcesz usunąć ten wpis?</DialogTitle>
          </DialogHeader>
          <div className="py-4 text-sm">Tej operacji nie można cofnąć.</div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDelete(false)}>Anuluj</Button>
            <Button variant="destructive" onClick={handleDelete}>Usuń</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}; 