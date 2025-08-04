
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { 
  ArrowLeft, 
  Phone, 
  Mail, 
  MapPin, 
  Calendar,
  FileText,
  Package,
  Edit,
  Trash2,
  PlusCircle,
  Building2,
  Users
} from 'lucide-react';
import { Klient, StatusKlienta } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import EditKlientForm from './EditKlientForm';
import { Input } from '@/components/ui/input';

interface KlientDetailsProps {
  klient: Klient;
  onBack: () => void;
}



export const KlientDetails: React.FC<KlientDetailsProps> = ({ klient, onBack }) => {
  console.log('KlientDetails render - klient prop:', klient);
  
  if (!klient) {
    console.error('KlientDetails: klient prop is undefined');
    return (
      <div className="space-y-6">
        <div className="flex items-center space-x-4">
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Powrót do listy
          </Button>
          <h1 className="text-3xl font-bold text-slate-900">Błąd</h1>
        </div>
        <div className="text-center py-8">
          <div className="text-red-600">Błąd: Brak danych klienta</div>
        </div>
      </div>
    );
  }
  
  const { user } = useAuth();
  const isAdmin = user?.rola === 'ADMIN';
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [loadingDelete, setLoadingDelete] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [klientData, setKlientData] = useState(klient);
  const [klientSnapshot, setKlientSnapshot] = useState<any>(null); // Zrzut danych przed edycją
  const [loadingKlient, setLoadingKlient] = useState(false);
  const [adnotacje, setAdnotacje] = useState([]);
  const [nowaAdnotacja, setNowaAdnotacja] = useState('');
  const [produkty, setProdukty] = useState([]);
  const [nowyProdukt, setNowyProdukt] = useState('');
  const [nowaKategoria, setNowaKategoria] = useState('');
  const [produktyLista, setProduktyLista] = useState([]); // do selecta
  const [loadingAdnotacje, setLoadingAdnotacje] = useState(false);
  const [loadingProdukty, setLoadingProdukty] = useState(false);
  const [loadingPracownicy, setLoadingPracownicy] = useState(false);
  const [confirmDeleteAdnotacja, setConfirmDeleteAdnotacja] = useState<number|null>(null);
  const [confirmDeleteProdukt, setConfirmDeleteProdukt] = useState<number|null>(null);
  const [pracownicy, setPracownicy] = useState([]);

  // Pobierz szczegóły klienta, adnotacje, produkty i pracowników
  useEffect(() => {
    if (klientData?.id) {
      fetchKlientDetails();
      fetchAdnotacje();
      fetchProdukty();
      fetchProduktyLista();
      fetchPracownicy();
    }
  }, [klientData?.id]);

  const fetchKlientDetails = async () => {
    if (!klientData?.id) return;
    
    setLoadingKlient(true);
    try {
      const res = await fetch(`/api/klienci/${klientData.id}`);
      if (res.ok) {
        const klientDetails = await res.json();
        setKlientData(klientDetails);
      }
    } catch (error) {
      console.error('Błąd podczas pobierania szczegółów klienta:', error);
    } finally {
      setLoadingKlient(false);
    }
  };

  const fetchAdnotacje = async () => {
    if (!klientData?.id) return;
    
    setLoadingAdnotacje(true);
    const res = await fetch(`/api/klienci/${klientData.id}/adnotacje`);
    setAdnotacje(await res.json());
    setLoadingAdnotacje(false);
  };
  const fetchProdukty = async () => {
    if (!klientData?.id) return;
    
    setLoadingProdukty(true);
    const res = await fetch(`/api/klienci/${klientData.id}/produkty`);
    setProdukty(await res.json());
    setLoadingProdukty(false);
  };
  const fetchProduktyLista = async () => {
    const res = await fetch('/api/produkty');
    setProduktyLista(await res.json());
  };

  const fetchPracownicy = async () => {
    if (!klientData?.id) return;
    
    setLoadingPracownicy(true);
    try {
      const res = await fetch(`/api/klienci/${klientData.id}/pracownicy`);
      setPracownicy(await res.json());
    } catch (error) {
      console.error('Błąd podczas pobierania pracowników:', error);
      setPracownicy([]);
    } finally {
      setLoadingPracownicy(false);
    }
  };

  // Dodaj adnotację
  const handleAddAdnotacja = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nowaAdnotacja.trim()) return;
    await fetch(`/api/klienci/${klientData.id}/adnotacje`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tresc: nowaAdnotacja, id_pracownika: user?.id })
    });
    setNowaAdnotacja('');
    fetchAdnotacje();
  };
  // Usuń adnotację
  const handleDeleteAdnotacja = async (id: number) => {
    await fetch(`/api/klienci/${klientData.id}/adnotacje/${id}`, { method: 'DELETE' });
    setConfirmDeleteAdnotacja(null);
    fetchAdnotacje();
  };

  // Dodaj produkt
  const handleAddProdukt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nowyProdukt) return;
    await fetch(`/api/klienci/${klientData.id}/produkty`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_produktu: nowyProdukt, kategoria: nowaKategoria })
    });
    setNowyProdukt('');
    setNowaKategoria('');
    fetchProdukty();
  };
  // Usuń produkt
  const handleDeleteProdukt = async (id: number) => {
    await fetch(`/api/klienci/${klientData.id}/produkty/${id}`, { method: 'DELETE' });
    setConfirmDeleteProdukt(null);
    fetchProdukty();
  };

  const getStatusColor = (status: StatusKlienta) => {
    switch (status) {
      case 'aktywny': return 'bg-green-100 text-green-800';
      case 'zamrozony': return 'bg-yellow-100 text-yellow-800';
      case 'potencjalny': return 'bg-blue-100 text-blue-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('pl-PL', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Funkcja do tworzenia zrzutu danych klienta przed edycją
  const createKlientSnapshot = () => {
    if (klientData) {
      const snapshot = {
        ...klientData,
        indeks: klientData.indeks ? klientData.indeks.toString() : '',
        latitude: klientData.latitude?.toString() || '',
        longitude: klientData.longitude?.toString() || ''
      };
      setKlientSnapshot(snapshot);
      console.log('📸 Utworzono zrzut danych klienta:', snapshot);
    }
  };

  // Funkcja do przełączania do trybu edycji
  const handleEditClick = () => {
    createKlientSnapshot();
    setEditMode(true);
  };

  // Funkcja do anulowania edycji
  const handleCancelEdit = () => {
    setEditMode(false);
    setKlientSnapshot(null); // Usuń zrzut z pamięci
    console.log('🗑️ Anulowano edycję - zrzut danych usunięty z pamięci');
  };

  // Funkcja do obsługi sukcesu edycji
  const handleEditSuccess = (updated: any) => {
    setKlientData(updated);
    setEditMode(false);
    setKlientSnapshot(null); // Usuń zrzut z pamięci po udanej edycji
    console.log('✅ Edycja zakończona pomyślnie - zrzut danych usunięty z pamięci');
  };


  // Usuwanie klienta
  const handleDelete = async () => {
    setLoadingDelete(true);
    try {
      const res = await fetch(`/api/klienci/${klient.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        setShowDeleteDialog(false);
        onBack();
      } else {
        alert('Błąd podczas usuwania klienta');
      }
    } catch {
      alert('Błąd podczas usuwania klienta');
    } finally {
      setLoadingDelete(false);
      setDeleteConfirm(false);
    }
  };

  if (editMode) {
    console.log('KlientDetails: editMode=true, klientData:', klientData);
    
    if (!klientData) {
      return (
        <div className="space-y-6">
          <div className="flex items-center space-x-4">
            <Button variant="outline" onClick={onBack}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Powrót do listy
            </Button>
            <h1 className="text-3xl font-bold text-slate-900">Błąd</h1>
          </div>
          <div className="text-center py-8">
            <div className="text-red-600">Błąd: Brak danych klienta do edycji</div>
            <Button onClick={handleCancelEdit} className="mt-4">Powrót do szczegółów</Button>
          </div>
        </div>
      );
    }
    
    return (
      <EditKlientForm
        klient={klientData}
        klientSnapshot={klientSnapshot}
        onCancel={handleCancelEdit}
        onSuccess={handleEditSuccess}
      />
    );
  }

  if (loadingKlient) {
    return (
      <div className="space-y-6">
        <div className="flex items-center space-x-4">
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Powrót do listy
          </Button>
          <h1 className="text-3xl font-bold text-slate-900">Szczegóły klienta</h1>
        </div>
        <div className="text-center py-8">
          <div className="text-muted-foreground">Ładowanie szczegółów klienta...</div>
        </div>
      </div>
    );
  }

  if (!klientData) {
    return (
      <div className="space-y-6">
        <div className="flex items-center space-x-4">
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Powrót do listy
          </Button>
          <h1 className="text-3xl font-bold text-slate-900">Ładowanie...</h1>
        </div>
        <div className="text-center py-8">
          <div className="text-muted-foreground">Ładowanie danych klienta...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Powrót do listy
        </Button>
        <h1 className="text-3xl font-bold text-slate-900">Szczegóły klienta</h1>
        {isAdmin && (
          <div className="flex space-x-2 ml-auto">
            <Button variant="secondary" size="sm" onClick={handleEditClick}>
              <Edit className="w-4 h-4 mr-1" /> Edytuj
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setShowDeleteDialog(true)}>
              <Trash2 className="w-4 h-4 mr-1" /> Usuń
            </Button>
          </div>
        )}
      </div>

      {/* Modal potwierdzenia usunięcia */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Czy na pewno chcesz usunąć klienta?</DialogTitle>
          </DialogHeader>
          <p className="text-red-600 font-semibold">Tej operacji nie można cofnąć!</p>
          {!deleteConfirm ? (
            <DialogFooter>
              <Button variant="secondary" onClick={() => setShowDeleteDialog(false)}>Anuluj</Button>
              <Button variant="destructive" onClick={() => setDeleteConfirm(true)}>Tak, usuń klienta</Button>
            </DialogFooter>
          ) : (
            <DialogFooter>
              <Button variant="secondary" onClick={() => setShowDeleteDialog(false)}>Anuluj</Button>
              <Button variant="destructive" onClick={handleDelete} disabled={loadingDelete}>
                {loadingDelete ? 'Usuwanie...' : 'Potwierdź usunięcie'}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Basic client info */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex justify-between items-start">
            <CardTitle className="text-2xl font-bold text-slate-900">
              {klientData.nazwa}
            </CardTitle>
            <Badge className={getStatusColor(klientData.status)}>
              {klientData.status}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center space-x-2 text-sm">
              <MapPin className="w-4 h-4 text-muted-foreground" />
              <span>{klientData.adres}</span>
            </div>
            <div className="flex items-center space-x-2 text-sm">
              <MapPin className="w-4 h-4 text-muted-foreground" />
              <span>{klientData.miasto}, {klientData.kod_pocztowy}</span>
            </div>
            {klientData.telefon && (
              <div className="flex items-center space-x-2 text-sm">
                <Phone className="w-4 h-4 text-muted-foreground" />
                <span>{klientData.telefon}</span>
              </div>
            )}
            {klientData.email && (
              <div className="flex items-center space-x-2 text-sm">
                <Mail className="w-4 h-4 text-muted-foreground" />
                <span>{klientData.email}</span>
              </div>
            )}
            {klientData.latitude && klientData.longitude && (
              <div className="flex items-center space-x-2 text-sm">
                <MapPin className="w-4 h-4 text-muted-foreground" />
                <span>Współrzędne: {klientData.latitude}, {klientData.longitude}</span>
              </div>
            )}
            {klientData.nip && (
              <div className="flex items-center space-x-2 text-sm">
                <Building2 className="w-4 h-4 text-muted-foreground" />
                <span>NIP: {klientData.nip}</span>
              </div>
            )}
            {klientData.regon && (
              <div className="flex items-center space-x-2 text-sm">
                <Building2 className="w-4 h-4 text-muted-foreground" />
                <span>REGON: {klientData.regon}</span>
              </div>
            )}

          </div>
          <div className="flex items-center space-x-2 text-sm text-muted-foreground">
            <Calendar className="w-4 h-4" />
            <span>Dodano: {formatDate(klientData.data_utworzenia)}</span>
          </div>
          {klientData.notatki && (
            <div className="pt-4 border-t">
              <p className="text-sm text-muted-foreground">{klientData.notatki}</p>
            </div>
          )}
        </CardContent>
      </Card>



      {/* Adnotacje klienta - tylko jeden box! */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <FileText className="w-5 h-5" />
            <span>Adnotacje / notatki</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddAdnotacja} className="flex gap-2 pb-4 border-b mb-4">
            <Input
              placeholder="Dodaj nową adnotację..."
              value={nowaAdnotacja}
              onChange={e => setNowaAdnotacja(e.target.value)}
              className="flex-1"
            />
            <Button type="submit" disabled={!nowaAdnotacja.trim()}><PlusCircle className="w-4 h-4 mr-1" />Dodaj</Button>
          </form>
          {loadingAdnotacje ? (
            <div>Ładowanie...</div>
          ) : adnotacje.length > 0 ? (
            <ul className="space-y-2">
              {adnotacje.map((a: any) => (
                <li key={a.id} className="border rounded p-3 flex items-center justify-between">
                  <span>{a.tresc}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{a.data_dodania?.slice(0, 16).replace('T', ' ')}</span>
                    <Button variant="ghost" size="icon" onClick={() => setConfirmDeleteAdnotacja(a.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                  </div>
                  {confirmDeleteAdnotacja === a.id && (
                    <div className="absolute bg-white border rounded shadow p-2 z-50">
                      <div className="mb-2">Na pewno usunąć?</div>
                      <Button size="sm" variant="destructive" onClick={() => handleDeleteAdnotacja(a.id)}>Tak, usuń</Button>
                      <Button size="sm" variant="secondary" onClick={() => setConfirmDeleteAdnotacja(null)}>Anuluj</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-muted-foreground py-4">Brak adnotacji dla tego klienta</div>
          )}
        </CardContent>
      </Card>

      {/* Przypisane produkty klienta */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Package className="w-5 h-5" />
            <span>Przypisane produkty</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddProdukt} className="flex gap-2 pb-4 border-b mb-4">
            <select
              className="border rounded px-2 py-1"
              value={nowyProdukt}
              onChange={e => setNowyProdukt(e.target.value)}
            >
              <option value="">Wybierz produkt...</option>
              {produktyLista.map((p: any) => (
                <option key={p.id} value={p.id}>{p.nazwa}</option>
              ))}
            </select>
            <Input
              placeholder="Kategoria (opcjonalnie)"
              value={nowaKategoria}
              onChange={e => setNowaKategoria(e.target.value)}
              className="w-48"
            />
            <Button type="submit" disabled={!nowyProdukt}><PlusCircle className="w-4 h-4 mr-1" />Dodaj</Button>
          </form>
          {loadingProdukty ? (
            <div>Ładowanie...</div>
          ) : produkty.length > 0 ? (
            <ul className="space-y-2">
              {produkty.map((p: any) => (
                <li key={p.id} className="border rounded p-3 flex items-center justify-between">
                  <span>{produktyLista.find((pl: any) => pl.id === p.id_produktu)?.nazwa || `ID ${p.id_produktu}`}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{p.kategoria}</span>
                    <Button variant="ghost" size="icon" onClick={() => setConfirmDeleteProdukt(p.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                  </div>
                  {confirmDeleteProdukt === p.id && (
                    <div className="absolute bg-white border rounded shadow p-2 z-50">
                      <div className="mb-2">Na pewno usunąć?</div>
                      <Button size="sm" variant="destructive" onClick={() => handleDeleteProdukt(p.id)}>Tak, usuń</Button>
                      <Button size="sm" variant="secondary" onClick={() => setConfirmDeleteProdukt(null)}>Anuluj</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-muted-foreground py-4">Brak przypisanych produktów</div>
          )}
        </CardContent>
      </Card>

      {/* Przypisany pracownik */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Users className="w-5 h-5" />
            <span>Przypisany pracownik</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadingPracownicy ? (
            <div>Ładowanie...</div>
          ) : pracownicy.length > 0 ? (
            <div className="text-lg font-medium">
              {pracownicy[0].imie} {pracownicy[0].nazwisko}
            </div>
          ) : (
            <div className="text-muted-foreground py-4">
              Brak przypisanego pracownika dla tego klienta
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
