import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useApi } from '@/hooks/useApi';
import { useProdukty } from '@/hooks/useProdukty';
import { useKlienci } from '@/hooks/useKlienci';
import { useAuth } from '@/hooks/useAuth';
import { Klient, TypCzynnosci, Produkt } from '@/types';
import { Calendar, Clock, MapPin, User, FileText, Package, TimerReset } from 'lucide-react';
import AsyncSelect from 'react-select/async';

interface WybranyProdukt {
  id: number;
  nazwa: string;
  ilosc: number;
}

export const CzynnoscForm: React.FC = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    typ_czynnosci: 'Wizyta' as TypCzynnosci,
    notatka: '',
    id_klienta: '',
    czas_start: '',
    czas_koniec: '',
    data_dnia: '',
  });

  const [wybraneProducty, setWybraneProducty] = useState<WybranyProdukt[]>([]);
  const [kategorie, setKategorie] = useState<string[]>([]);
  const [wybranaKategoria, setWybranaKategoria] = useState<string>('');
  const [klientQuery, setKlientQuery] = useState('');
  const [showKlientList, setShowKlientList] = useState(false);
  const [selectedKlientOption, setSelectedKlientOption] = useState<{ value: string, label: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: klienci } = useKlienci();
  const { data: produkty } = useProdukty();
  const { post } = useApi('/api/czynnosci');
  const { user } = useAuth();

  // Automatically set current date and time when component mounts
  useEffect(() => {
    const now = new Date();
    const currentDateTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    const currentDate = now.toISOString().slice(0, 10);
    
    setFormData(prev => ({ 
      ...prev, 
      czas_start: currentDateTime,
      data_dnia: currentDate
    }));
  }, []);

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
      formData.typ_czynnosci === 'Wizyta' &&
      formData.czas_start &&
      (!formData.czas_koniec || formData.czas_koniec < formData.czas_start)
    ) {
      const start = new Date(formData.czas_start);
      if (!isNaN(start.getTime())) {
        const end = new Date(start.getTime() + 15 * 60000);
        // Konwertuj na lokalny czas bez przesunięcia UTC
        const endStr = new Date(end.getTime() - end.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        setFormData(prev => ({ ...prev, czas_koniec: endStr }));
      }
    }
    // eslint-disable-next-line
  }, [formData.typ_czynnosci, formData.czas_start]);

  // Funkcja do ustawiania aktualnej godziny w czas_koniec
  const setNowCzasKoniec = () => {
    const now = new Date();
    const nowStr = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setFormData(prev => ({ ...prev, czas_koniec: nowStr }));
  };

  // Funkcja do pobierania klientów z backendu na podstawie wpisanego tekstu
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

  // useEffect na id_klienta
  useEffect(() => {
    if (!formData.id_klienta || formData.id_klienta === 'none') {
      setSelectedKlientOption(null);
      return;
    }
    fetchKlientLabel(formData.id_klienta).then(label => {
      setSelectedKlientOption({ value: formData.id_klienta, label });
    });
  }, [formData.id_klienta]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const dataToSubmit = {
        ...formData,
        id_klienta: formData.id_klienta && formData.id_klienta !== 'none' ? parseInt(formData.id_klienta) : null,
        id_pracownika: user?.id || null,
        produkty: wybraneProducty,
      };
      
      const response = await post(dataToSubmit);
      
      // Jeśli utworzono zamówienie, pokaż komunikat
      if (response && response.zamowienie_id && formData.typ_czynnosci === 'Wizyta') {
        alert(`Czynność została zapisana. Utworzono zamówienie #${response.zamowienie_id} w statusie roboczym.`);
      }
      
      navigate('/');
    } catch (error) {
      console.error('Błąd podczas zapisywania czynności:', error);
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleProduktToggle = (produkt: Produkt, checked: boolean) => {
    if (checked) {
      setWybraneProducty(prev => [...prev, {
        id: produkt.id,
        nazwa: produkt.nazwa,
        ilosc: 1
      }]);
    } else {
      setWybraneProducty(prev => prev.filter(p => p.id !== produkt.id));
    }
  };

  const handleIloscChange = (produktId: number, ilosc: number) => {
    setWybraneProducty(prev => 
      prev.map(p => p.id === produktId ? { ...p, ilosc } : p)
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center space-x-4">
        <Button variant="outline" onClick={() => navigate('/')}>
          ← Powrót
        </Button>
        <h1 className="text-3xl font-bold text-slate-900">Nowa czynność</h1>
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
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="typ_czynnosci">Typ czynności *</Label>
                    <Select value={formData.typ_czynnosci} onValueChange={(value) => handleInputChange('typ_czynnosci', value)}>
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
                      styles={{ menu: (base) => ({ ...base, zIndex: 100 }) }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="data_dnia" className="flex items-center space-x-1">
                    <Calendar className="w-4 h-4" />
                    <span>Data utworzenia *</span>
                  </Label>
                  <Input
                    id="data_dnia"
                    type="date"
                    value={formData.data_dnia}
                    disabled
                    className="bg-gray-50 cursor-not-allowed"
                    required
                  />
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
                  />
                </div>

                <div className="flex justify-end space-x-3 pt-6 border-t">
                  <Button type="button" variant="outline" onClick={() => navigate('/czynnosci')}>
                    Anuluj
                  </Button>
                  <Button type="submit" disabled={!formData.typ_czynnosci || !formData.czas_start || !formData.data_dnia}>
                    Zapisz czynność
                  </Button>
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
                {produkty?.filter(p => !wybranaKategoria || p.kategoria === wybranaKategoria).map((produkt) => {
                  const wybrany = wybraneProducty.find(p => p.id === produkt.id);
                  return (
                    <div key={produkt.id} className="space-y-2">
                      <div className="flex items-start space-x-3">
                        <Checkbox
                          checked={!!wybrany}
                          onCheckedChange={(checked) => handleProduktToggle(produkt, checked as boolean)}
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
    </div>
  );
};
