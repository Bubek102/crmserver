
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ShoppingCart, Plus, Minus, Trash2 } from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { Produkt } from '@/types';

interface PozycjaZamowienia {
  id_produktu: number;
  produkt: Produkt;
  ilosc: number;
}

interface ZamowienieFormProps {
  onSubmit?: (zamowienie: {
    pozycje_zamowienia: PozycjaZamowienia[];
    notatki: string;
    wartosc_calkowita: number;
  }) => void;
  onCancel?: () => void;
}

export const ZamowienieForm: React.FC<ZamowienieFormProps> = ({ onSubmit, onCancel }) => {
  const { data: produkty } = useApi<Produkt[]>('/produkty');
  const [pozycje, setPozycje] = useState<PozycjaZamowienia[]>([]);
  const [notatki, setNotatki] = useState('');

  const dodajProdukt = (produktId: string) => {
    const produkt = produkty?.find(p => p.id.toString() === produktId);
    if (!produkt) return;

    const existingIndex = pozycje.findIndex(p => p.id_produktu === produkt.id);
    if (existingIndex >= 0) {
      const newPozycje = [...pozycje];
      newPozycje[existingIndex].ilosc += 1;
      setPozycje(newPozycje);
    } else {
      setPozycje([...pozycje, {
        id_produktu: produkt.id,
        produkt,
        ilosc: 1
      }]);
    }
  };

  const zmienIlosc = (index: number, nowaIlosc: number) => {
    if (nowaIlosc <= 0) {
      usunPozycje(index);
      return;
    }
    const newPozycje = [...pozycje];
    newPozycje[index].ilosc = nowaIlosc;
    setPozycje(newPozycje);
  };

  const usunPozycje = (index: number) => {
    setPozycje(pozycje.filter((_, i) => i !== index));
  };

  const obliczWartosc = () => {
    return pozycje.reduce((total, pozycja) => {
      return total + (pozycja.produkt.cena || 0) * pozycja.ilosc;
    }, 0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const zamowienie = {
      pozycje_zamowienia: pozycje,
      notatki,
      wartosc_calkowita: obliczWartosc()
    };
    onSubmit?.(zamowienie);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <ShoppingCart className="w-5 h-5" />
          <span>Zamówienie produktów</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Product Selection */}
          <div>
            <Label htmlFor="product-select">Dodaj produkt</Label>
            <Select onValueChange={dodajProdukt}>
              <SelectTrigger>
                <SelectValue placeholder="Wybierz produkt do dodania..." />
              </SelectTrigger>
              <SelectContent>
                {produkty?.filter(p => p.aktywny).map((produkt) => (
                  <SelectItem key={produkt.id} value={produkt.id.toString()}>
                    <div className="flex items-center justify-between w-full">
                      <span>{produkt.nazwa}</span>
                      <Badge variant="outline" className="ml-2">
                        {produkt.cena?.toLocaleString('pl-PL')} zł
                      </Badge>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Order Items */}
          {pozycje.length > 0 && (
            <div className="space-y-4">
              <Label>Pozycje zamówienia</Label>
              <div className="border rounded-lg p-4 space-y-3">
                {pozycje.map((pozycja, index) => (
                  <div key={pozycja.id_produktu} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <div className="flex-1">
                      <p className="font-medium">{pozycja.produkt.nazwa}</p>
                      <p className="text-sm text-muted-foreground">{pozycja.produkt.kategoria}</p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => zmienIlosc(index, pozycja.ilosc - 1)}
                      >
                        <Minus className="w-3 h-3" />
                      </Button>
                      <Input
                        type="number"
                        value={pozycja.ilosc}
                        onChange={(e) => zmienIlosc(index, parseInt(e.target.value) || 0)}
                        className="w-16 text-center"
                        min="1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => zmienIlosc(index, pozycja.ilosc + 1)}
                      >
                        <Plus className="w-3 h-3" />
                      </Button>
                      <span className="w-20 text-right font-medium">
                        {((pozycja.produkt.cena || 0) * pozycja.ilosc).toLocaleString('pl-PL')} zł
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => usunPozycje(index)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                ))}
                <div className="flex justify-between items-center pt-3 border-t">
                  <span className="font-medium">Wartość całkowita:</span>
                  <span className="text-lg font-bold text-primary">
                    {obliczWartosc().toLocaleString('pl-PL')} zł
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Notes */}
          <div>
            <Label htmlFor="notatki">Notatki do zamówienia</Label>
            <Textarea
              id="notatki"
              placeholder="Dodatkowe informacje o zamówieniu..."
              value={notatki}
              onChange={(e) => setNotatki(e.target.value)}
              rows={3}
            />
          </div>

          {/* Actions */}
          <div className="flex space-x-3 pt-4">
            <Button type="submit" disabled={pozycje.length === 0}>
              <ShoppingCart className="w-4 h-4 mr-2" />
              Złóż zamówienie
            </Button>
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel}>
                Anuluj
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
