import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

const AddProduktForm: React.FC = () => {
  const [nazwa, setNazwa] = useState('');
  const [opis, setOpis] = useState('');
  const [kategoria, setKategoria] = useState('');
  const [cena, setCena] = useState('');
  const [aktywny, setAktywny] = useState(true);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      const res = await fetch('/api/produkty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          nazwa, 
          opis, 
          kategoria, 
          cena: Number(cena), 
          aktywny 
        }),
      });
      
      if (res.ok) {
        navigate('/produkty');
      } else {
        alert('Błąd podczas dodawania produktu');
      }
    } catch (error) {
      alert('Błąd podczas dodawania produktu');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <Button variant="ghost" asChild>
          <Link to="/produkty">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Powrót
          </Link>
        </Button>
        <h1 className="text-3xl font-bold text-slate-900">Dodaj nowy produkt</h1>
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
            
            <div className="flex justify-end space-x-4">
              <Button variant="outline" asChild>
                <Link to="/produkty">Anuluj</Link>
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Dodawanie...' : 'Dodaj produkt'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default AddProduktForm; 