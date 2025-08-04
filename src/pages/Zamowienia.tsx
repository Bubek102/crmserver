
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ShoppingCart, Plus, Eye, Check, X, Clock, AlertCircle, User, Building, Edit, Send, Search, MapPin, Phone, Mail } from 'lucide-react';
import { useZamowienia, useZamowieniaStats } from '@/hooks/useZamowienia';
import { useAuth } from '@/hooks/useAuth';
import { useKlienci } from '@/hooks/useKlienci';
import { useProdukty } from '@/hooks/useProdukty';
import { Zamowienie, Klient, Produkt } from '@/types';
import { format } from 'date-fns';
import { pl } from 'date-fns/locale';
import { useApi } from '@/hooks/useApi';
import debounce from 'lodash.debounce';

const Zamowienia: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.rola === 'ADMIN';
  const { data: zamowienia, loading, error, refetch } = useZamowienia(isAdmin ? undefined : (user?.id ? Number(user.id) : undefined));
  const { data: stats } = useZamowieniaStats(isAdmin ? undefined : (user?.id ? Number(user.id) : undefined));
  const { data: klienci } = useKlienci();
  const { data: produkty } = useProdukty();
  const { put, post } = useApi('/zamowienia');
  
  // Funkcja do wyszukiwania klientów z debounce
  const fetchSearchedClients = React.useCallback(
    debounce(async (search: string, isEdit = false) => {
      if (isEdit) {
        setEditClientSearchLoading(true);
      } else {
        setClientSearchLoading(true);
      }
      try {
        let url = `/api/klienci?limit=20`;
        if (search.length > 1) {
          url += `&search=${encodeURIComponent(search)}`;
        }
        const res = await fetch(url);
        const data = await res.json();
        if (isEdit) {
          setEditSearchedClients(data);
        } else {
          setSearchedClients(data);
        }
      } catch (error) {
        console.error('Błąd podczas wyszukiwania klientów:', error);
        if (isEdit) {
          setEditSearchedClients([]);
        } else {
          setSearchedClients([]);
        }
      } finally {
        if (isEdit) {
          setEditClientSearchLoading(false);
        } else {
          setClientSearchLoading(false);
        }
      }
    }, 300),
    []
  );
  
  // State dla formularza nowego zamówienia
  const [showNewOrderDialog, setShowNewOrderDialog] = useState(false);
  const [newOrder, setNewOrder] = useState({
    id_klienta: 'none',
    notatki: '',
    pozycje: [] as Array<{ id_produktu: number; produkt: Produkt; ilosc: number }>
  });

  // State dla wyszukiwania klientów
  const [clientSearchTerm, setClientSearchTerm] = useState('');
  const [searchedClients, setSearchedClients] = useState<Klient[]>([]);
  const [clientSearchLoading, setClientSearchLoading] = useState(false);
  const [showClientSearch, setShowClientSearch] = useState(false);

  // State dla szczegółów zamówienia
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [selectedZamowienie, setSelectedZamowienie] = useState<Zamowienie | null>(null);

  // State dla edycji zamówienia
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editingZamowienie, setEditingZamowienie] = useState<Zamowienie | null>(null);
  const [editForm, setEditForm] = useState({
    id_klienta: 'none',
    notatki: '',
    pozycje: [] as Array<{ id_produktu: number; produkt: Produkt; ilosc: number }>
  });

  // State dla wyszukiwania klientów w edycji
  const [editClientSearchTerm, setEditClientSearchTerm] = useState('');
  const [editSearchedClients, setEditSearchedClients] = useState<Klient[]>([]);
  const [editClientSearchLoading, setEditClientSearchLoading] = useState(false);
  const [showEditClientSearch, setShowEditClientSearch] = useState(false);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'robocze':
        return <Badge variant="outline" className="bg-gray-50 text-gray-700 border-gray-200"><Clock className="w-3 h-3 mr-1" />Robocze</Badge>;
      case 'wysłany':
        return <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200"><Send className="w-3 h-3 mr-1" />Wysłany</Badge>;
      case 'w realizacji':
        return <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200"><Clock className="w-3 h-3 mr-1" />W realizacji</Badge>;
      case 'oczekujace':
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200"><Clock className="w-3 h-3 mr-1" />Oczekujące</Badge>;
      case 'zatwierdzone':
        return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200"><Check className="w-3 h-3 mr-1" />Zatwierdzone</Badge>;
      case 'odrzucone':
        return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200"><X className="w-3 h-3 mr-1" />Odrzucone</Badge>;
      case 'zrealizowane':
        return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200"><Check className="w-3 h-3 mr-1" />Zrealizowane</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const calculateTotal = (zamowienie: Zamowienie) => {
    return zamowienie.wartosc_calkowita || zamowienie.pozycje_zamowienia.reduce((total, pozycja) => {
      return total + (pozycja.produkt?.cena || 0) * pozycja.ilosc;
    }, 0);
  };

  const handleStatusChange = async (zamowienieId: number, newStatus: string) => {
    try {
      const response = await fetch(`/api/zamowienia/${zamowienieId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });
      
      if (!response.ok) {
        throw new Error('Błąd podczas zmiany statusu');
      }
      
      // Odśwież dane
      window.location.reload();
    } catch (error) {
      console.error('Błąd podczas zmiany statusu:', error);
    }
  };

  // Funkcje dla formularza nowego zamówienia
  const addProductToOrder = (produktId: string) => {
    const produkt = produkty?.find(p => p.id.toString() === produktId);
    if (!produkt) return;

    const existingIndex = newOrder.pozycje.findIndex(p => p.id_produktu === produkt.id);
    if (existingIndex >= 0) {
      const newPozycje = [...newOrder.pozycje];
      newPozycje[existingIndex].ilosc += 1;
      setNewOrder(prev => ({ ...prev, pozycje: newPozycje }));
    } else {
      setNewOrder(prev => ({
        ...prev,
        pozycje: [...prev.pozycje, {
          id_produktu: produkt.id,
          produkt,
          ilosc: 1
        }]
      }));
    }
  };

  const updateProductQuantity = (produktId: number, ilosc: number) => {
    if (ilosc <= 0) {
      setNewOrder(prev => ({
        ...prev,
        pozycje: prev.pozycje.filter(p => p.id_produktu !== produktId)
      }));
      return;
    }
    
    setNewOrder(prev => ({
      ...prev,
      pozycje: prev.pozycje.map(p => 
        p.id_produktu === produktId ? { ...p, ilosc } : p
      )
    }));
  };

  const calculateOrderTotal = () => {
    return newOrder.pozycje.reduce((total, pozycja) => {
      return total + (pozycja.produkt.cena || 0) * pozycja.ilosc;
    }, 0);
  };

  const handleCreateOrder = async () => {
    try {
      if (newOrder.pozycje.length === 0) {
        alert('Dodaj przynajmniej jeden produkt do zamówienia');
        return;
      }

      const orderData = {
        id_pracownika: user?.id,
        id_klienta: newOrder.id_klienta && newOrder.id_klienta !== 'none' ? parseInt(newOrder.id_klienta) : null,
        notatki: newOrder.notatki,
        pozycje: newOrder.pozycje.map(p => ({
          id_produktu: p.id_produktu,
          ilosc: p.ilosc
        }))
      };

      await post(orderData);
      
      // Reset formularza
      setNewOrder({
        id_klienta: 'none',
        notatki: '',
        pozycje: []
      });
      setClientSearchTerm('');
      setSearchedClients([]);
      setShowClientSearch(false);
      setShowNewOrderDialog(false);
      
      // Odśwież listę zamówień
      refetch();
    } catch (error) {
      console.error('Błąd podczas tworzenia zamówienia:', error);
    }
  };

  // Funkcje dla wyszukiwania klientów
  const handleClientSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setClientSearchTerm(value);
    setShowClientSearch(true);
    if (value.length > 1) {
      fetchSearchedClients(value);
    } else {
      setSearchedClients([]);
    }
  };

  const handleClientSelect = (klient: Klient) => {
    setNewOrder(prev => ({ ...prev, id_klienta: klient.id.toString() }));
    setClientSearchTerm(klient.nazwa_firmy);
    setShowClientSearch(false);
    setSearchedClients([]);
  };

  const handleClientSearchFocus = () => {
    setShowClientSearch(true);
    if (clientSearchTerm.length > 1) {
      fetchSearchedClients(clientSearchTerm);
    }
  };

  const handleClientSearchBlur = () => {
    // Opóźnij ukrycie, żeby można było kliknąć na wynik
    setTimeout(() => {
      setShowClientSearch(false);
    }, 200);
  };

  // Funkcje dla wyszukiwania klientów w edycji
  const handleEditClientSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setEditClientSearchTerm(value);
    setShowEditClientSearch(true);
    if (value.length > 1) {
      fetchSearchedClients(value, true);
    } else {
      setEditSearchedClients([]);
    }
  };

  const handleEditClientSelect = (klient: Klient) => {
    setEditForm(prev => ({ ...prev, id_klienta: klient.id.toString() }));
    setEditClientSearchTerm(klient.nazwa_firmy);
    setShowEditClientSearch(false);
    setEditSearchedClients([]);
  };

  const handleEditClientSearchFocus = () => {
    setShowEditClientSearch(true);
    if (editClientSearchTerm.length > 1) {
      fetchSearchedClients(editClientSearchTerm, true);
    }
  };

  const handleEditClientSearchBlur = () => {
    // Opóźnij ukrycie, żeby można było kliknąć na wynik
    setTimeout(() => {
      setShowEditClientSearch(false);
    }, 200);
  };

  // Funkcja do otwierania szczegółów zamówienia
  const handleShowDetails = (zamowienie: Zamowienie) => {
    setSelectedZamowienie(zamowienie);
    setShowDetailsDialog(true);
  };

  // Funkcja do akceptacji zamówienia ze szczegółów
  const handleAcceptFromDetails = async () => {
    if (!selectedZamowienie) return;
    
    try {
      await handleStatusChange(selectedZamowienie.id, 'zatwierdzone');
      setShowDetailsDialog(false);
      setSelectedZamowienie(null);
    } catch (error) {
      console.error('Błąd podczas akceptacji zamówienia:', error);
    }
  };

  // Funkcja do odrzucenia zamówienia ze szczegółów
  const handleRejectFromDetails = async () => {
    if (!selectedZamowienie) return;
    
    try {
      await handleStatusChange(selectedZamowienie.id, 'odrzucone');
      setShowDetailsDialog(false);
      setSelectedZamowienie(null);
    } catch (error) {
      console.error('Błąd podczas odrzucenia zamówienia:', error);
    }
  };

  // Funkcje dla edycji zamówienia
  const handleEditZamowienie = (zamowienie: Zamowienie) => {
    setEditingZamowienie(zamowienie);
    setEditForm({
      id_klienta: zamowienie.id_klienta?.toString() || 'none',
      notatki: zamowienie.notatki || '',
      pozycje: zamowienie.pozycje_zamowienia.map(p => ({
        id_produktu: p.id_produktu,
        produkt: p.produkt!,
        ilosc: p.ilosc
      }))
    });
    // Inicjalizuj pole wyszukiwania klienta
    if (zamowienie.klient) {
      setEditClientSearchTerm(zamowienie.klient.nazwa_firmy);
    } else {
      setEditClientSearchTerm('');
    }
    setShowEditDialog(true);
  };

  const addProductToEdit = (produktId: string) => {
    const produkt = produkty?.find(p => p.id.toString() === produktId);
    if (!produkt) return;

    const existingIndex = editForm.pozycje.findIndex(p => p.id_produktu === produkt.id);
    if (existingIndex >= 0) {
      const newPozycje = [...editForm.pozycje];
      newPozycje[existingIndex].ilosc += 1;
      setEditForm(prev => ({ ...prev, pozycje: newPozycje }));
    } else {
      setEditForm(prev => ({
        ...prev,
        pozycje: [...prev.pozycje, {
          id_produktu: produkt.id,
          produkt,
          ilosc: 1
        }]
      }));
    }
  };

  const updateEditProductQuantity = (produktId: number, ilosc: number) => {
    if (ilosc <= 0) {
      setEditForm(prev => ({
        ...prev,
        pozycje: prev.pozycje.filter(p => p.id_produktu !== produktId)
      }));
      return;
    }
    
    setEditForm(prev => ({
      ...prev,
      pozycje: prev.pozycje.map(p => 
        p.id_produktu === produktId ? { ...p, ilosc } : p
      )
    }));
  };

  const calculateEditTotal = () => {
    return editForm.pozycje.reduce((total, pozycja) => {
      return total + (pozycja.produkt.cena || 0) * pozycja.ilosc;
    }, 0);
  };

  const handleSaveEdit = async () => {
    if (!editingZamowienie) return;
    
    try {
      if (editForm.pozycje.length === 0) {
        alert('Dodaj przynajmniej jeden produkt do zamówienia');
        return;
      }

      const editData = {
        id_klienta: editForm.id_klienta && editForm.id_klienta !== 'none' ? parseInt(editForm.id_klienta) : null,
        notatki: editForm.notatki,
        pozycje: editForm.pozycje.map(p => ({
          id_produktu: p.id_produktu,
          ilosc: p.ilosc
        }))
      };

      await put(editingZamowienie.id, editData);
      
      // Reset formularza
      setEditForm({
        id_klienta: 'none',
        notatki: '',
        pozycje: []
      });
      setEditClientSearchTerm('');
      setEditSearchedClients([]);
      setShowEditClientSearch(false);
      setShowEditDialog(false);
      setEditingZamowienie(null);
      
      // Odśwież listę zamówień
      refetch();
    } catch (error) {
      console.error('Błąd podczas edycji zamówienia:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Zamówienia pracowników</h1>
          <p className="text-muted-foreground">Zarządzaj zamówieniami produktów od pracowników</p>
        </div>
        <Dialog open={showNewOrderDialog} onOpenChange={setShowNewOrderDialog}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Nowe zamówienie
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Nowe zamówienie</DialogTitle>
              <DialogDescription>
                Utwórz nowe zamówienie produktów. Wybierz klienta (opcjonalnie) i dodaj produkty z odpowiednimi ilościami.
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-6">
              {/* Wybór klienta z wyszukiwaniem */}
              <div className="relative">
                <Label htmlFor="klient">Klient (opcjonalnie)</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="klient"
                    placeholder="Wyszukaj klienta po nazwie firmy, mieście lub kodzie pocztowym..."
                    value={clientSearchTerm}
                    onChange={handleClientSearchChange}
                    onFocus={handleClientSearchFocus}
                    onBlur={handleClientSearchBlur}
                    className="pl-10"
                  />
                </div>
                
                {/* Dropdown z wynikami wyszukiwania */}
                {showClientSearch && (
                  <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border rounded-lg shadow-lg max-h-80 overflow-y-auto">
                    {clientSearchLoading ? (
                      <div className="p-4 text-center text-muted-foreground">
                        Wyszukiwanie...
                      </div>
                    ) : searchedClients.length > 0 ? (
                      <div className="space-y-1">
                        {searchedClients.map((klient) => (
                          <div
                            key={klient.id}
                            className="p-3 cursor-pointer hover:bg-slate-50 transition-colors border-b last:border-b-0"
                            onClick={() => handleClientSelect(klient)}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex-1">
                                <div className="flex items-center space-x-2">
                                  <Building className="w-4 h-4 text-muted-foreground" />
                                  <span className="font-medium">{klient.nazwa_firmy}</span>
                                </div>
                                
                                <div className="mt-1 space-y-1">
                                  {/* NIP i REGON */}
                                  <div className="text-sm text-muted-foreground">
                                    {klient.nip && `NIP: ${klient.nip}`}
                                    {klient.nip && klient.regon && ' • '}
                                    {klient.regon && `REGON: ${klient.regon}`}
                                  </div>
                                  
                                  {/* Adres */}
                                  <div className="flex items-center space-x-1 text-sm text-muted-foreground">
                                    <MapPin className="w-3 h-3" />
                                    <span>{klient.miasto}, {klient.kod_pocztowy}</span>
                                    {klient.kraj && klient.kraj !== 'Polska' && (
                                      <span> • {klient.kraj}</span>
                                    )}
                                  </div>
                                  
                                  {/* Kontakt */}
                                  <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                                    {klient.telefon && (
                                      <div className="flex items-center space-x-1">
                                        <Phone className="w-3 h-3" />
                                        <span>{klient.telefon}</span>
                                      </div>
                                    )}
                                    {klient.email && (
                                      <div className="flex items-center space-x-1">
                                        <Mail className="w-3 h-3" />
                                        <span className="truncate">{klient.email}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                              
                              {/* Status */}
                              <Badge 
                                variant="outline" 
                                className={`ml-2 ${
                                  klient.status === 'aktywny' ? 'bg-green-50 text-green-700 border-green-200' :
                                  klient.status === 'zamrozony' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                  'bg-blue-50 text-blue-700 border-blue-200'
                                }`}
                              >
                                {klient.status}
                              </Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : clientSearchTerm.length > 1 ? (
                      <div className="p-4 text-center text-muted-foreground">
                        Nie znaleziono klientów dla "{clientSearchTerm}"
                      </div>
                    ) : (
                      <div className="p-4 text-center text-muted-foreground">
                        Wpisz nazwę firmy, miasto lub kod pocztowy aby wyszukać klientów
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Wybór produktów */}
              <div>
                <Label htmlFor="produkt">Dodaj produkt</Label>
                <Select onValueChange={addProductToOrder}>
                  <SelectTrigger>
                    <SelectValue placeholder="Wybierz produkt do dodania..." />
                  </SelectTrigger>
                  <SelectContent>
                    {produkty && produkty.length > 0 ? produkty.filter(p => p.aktywny).map((produkt) => (
                      <SelectItem key={produkt.id} value={produkt.id.toString()}>
                        <div className="flex items-center justify-between w-full">
                          <span>{produkt.nazwa}</span>
                          <Badge variant="outline" className="ml-2">
                            {produkt.cena?.toLocaleString('pl-PL')} zł
                          </Badge>
                        </div>
                      </SelectItem>
                    )) : (
                      <SelectItem value="loading" disabled>Ładowanie produktów...</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              {/* Lista wybranych produktów */}
              {newOrder.pozycje.length > 0 && (
                <div className="space-y-4">
                  <Label>Wybrane produkty</Label>
                  <div className="border rounded-lg p-4 space-y-3">
                    {newOrder.pozycje.map((pozycja, index) => (
                      <div key={`${pozycja.id_produktu}-${index}`} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                        <div className="flex-1">
                          <p className="font-medium">{pozycja.produkt.nazwa}</p>
                          <p className="text-sm text-muted-foreground">{pozycja.produkt.kategoria}</p>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => updateProductQuantity(pozycja.id_produktu, pozycja.ilosc - 1)}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                          <Input
                            type="number"
                            value={pozycja.ilosc}
                            onChange={(e) => updateProductQuantity(pozycja.id_produktu, parseInt(e.target.value) || 0)}
                            className="w-16 text-center"
                            min="1"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => updateProductQuantity(pozycja.id_produktu, pozycja.ilosc + 1)}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                          <span className="w-20 text-right font-medium">
                            {((pozycja.produkt.cena || 0) * pozycja.ilosc).toLocaleString('pl-PL')} zł
                          </span>
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-between items-center pt-3 border-t">
                      <span className="font-medium">Wartość całkowita:</span>
                      <span className="text-lg font-bold text-primary">
                        {calculateOrderTotal().toLocaleString('pl-PL')} zł
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Notatki */}
              <div>
                <Label htmlFor="notatki">Notatki do zamówienia</Label>
                <Textarea
                  id="notatki"
                  placeholder="Dodatkowe informacje o zamówieniu..."
                  value={newOrder.notatki}
                  onChange={(e) => setNewOrder(prev => ({ ...prev, notatki: e.target.value }))}
                  rows={3}
                />
              </div>

              {/* Przyciski akcji */}
              <div className="flex space-x-3 pt-4">
                <Button onClick={handleCreateOrder} disabled={newOrder.pozycje.length === 0}>
                  <ShoppingCart className="w-4 h-4 mr-2" />
                  Utwórz zamówienie
                </Button>
                <Button variant="outline" onClick={() => setShowNewOrderDialog(false)}>
                  Anuluj
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Modal ze szczegółami zamówienia */}
        <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Szczegóły zamówienia #{selectedZamowienie?.id}</DialogTitle>
              <DialogDescription>
                Pełne informacje o zamówieniu, produktach i możliwość zarządzania statusem.
              </DialogDescription>
            </DialogHeader>
            
            {selectedZamowienie && (
              <div className="space-y-6">
                {/* Informacje podstawowe */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Informacje o zamówieniu</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex justify-between">
                        <span className="font-medium">Status:</span>
                        {getStatusBadge(selectedZamowienie.status)}
                      </div>
                      <div className="flex justify-between">
                        <span className="font-medium">Data utworzenia:</span>
                        <span>{format(new Date(selectedZamowienie.data_utworzenia), "dd MMM yyyy 'o' HH:mm", { locale: pl })}</span>
                      </div>
                      {selectedZamowienie.data_zatwierdzenia && (
                        <div className="flex justify-between">
                          <span className="font-medium">Data zatwierdzenia:</span>
                          <span>{format(new Date(selectedZamowienie.data_zatwierdzenia), "dd MMM yyyy 'o' HH:mm", { locale: pl })}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="font-medium">Wartość całkowita:</span>
                        <span className="font-bold text-lg text-primary">
                          {calculateTotal(selectedZamowienie).toLocaleString('pl-PL')} zł
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Pracownik</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {selectedZamowienie.pracownik ? (
                        <>
                          <div className="flex justify-between">
                            <span className="font-medium">Imię i nazwisko:</span>
                            <span>{selectedZamowienie.pracownik.imie} {selectedZamowienie.pracownik.nazwisko}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="font-medium">Email:</span>
                            <span>{selectedZamowienie.pracownik.email}</span>
                          </div>
                        </>
                      ) : (
                        <div className="text-muted-foreground">Brak danych pracownika</div>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* Informacje o kliencie */}
                {selectedZamowienie.klient && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Klient</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex justify-between">
                        <span className="font-medium">Nazwa firmy:</span>
                        <span>{selectedZamowienie.klient.nazwa_firmy}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-medium">Adres:</span>
                        <span>{selectedZamowienie.klient.ulica}, {selectedZamowienie.klient.kod_pocztowy} {selectedZamowienie.klient.miasto}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-medium">Email:</span>
                        <span>{selectedZamowienie.klient.email}</span>
                      </div>
                      {selectedZamowienie.klient.telefon && (
                        <div className="flex justify-between">
                          <span className="font-medium">Telefon:</span>
                          <span>{selectedZamowienie.klient.telefon}</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}

                {/* Produkty w zamówieniu */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Produkty w zamówieniu</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {selectedZamowienie.pozycje_zamowienia.map((pozycja, index) => (
                        <div key={pozycja.id || `pozycja-${index}`} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                          <div className="flex-1">
                            <p className="font-medium">{pozycja.produkt.nazwa}</p>
                            <p className="text-sm text-muted-foreground">{pozycja.produkt.kategoria}</p>
                            {pozycja.produkt.opis && (
                              <p className="text-sm text-muted-foreground mt-1">{pozycja.produkt.opis}</p>
                            )}
                          </div>
                          <div className="text-right">
                            <div className="font-medium">{pozycja.ilosc} szt.</div>
                            <div className="text-sm text-muted-foreground">
                              {pozycja.cena_jednostkowa?.toLocaleString('pl-PL')} zł/szt.
                            </div>
                            <div className="font-bold text-primary">
                              {(pozycja.cena_jednostkowa * pozycja.ilosc).toLocaleString('pl-PL')} zł
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Notatki */}
                {selectedZamowienie.notatki && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Notatki</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-muted-foreground">{selectedZamowienie.notatki}</p>
                    </CardContent>
                  </Card>
                )}

                {/* Przyciski akcji */}
                <div className="flex space-x-3 pt-4 border-t">
                  {/* Przyciski dla pracownika - tylko dla swoich zamówień w statusie robocze */}
                  {!isAdmin && selectedZamowienie.status === 'robocze' && (
                    <Button 
                      className="bg-blue-600 hover:bg-blue-700"
                      onClick={() => {
                        handleStatusChange(selectedZamowienie.id, 'oczekujace');
                        setShowDetailsDialog(false);
                        setSelectedZamowienie(null);
                      }}
                    >
                      <Check className="w-4 h-4 mr-2" />
                      Akceptuj zamówienie
                    </Button>
                  )}
                  
                                                              {/* Przyciski dla admina - tylko dla zamówień oczekujących */}
                  {isAdmin && selectedZamowienie.status === 'oczekujace' && (
                    <div className="flex space-x-3">
                      <Button 
                        className="bg-green-600 hover:bg-green-700"
                        onClick={handleAcceptFromDetails}
                      >
                        <Check className="w-4 h-4 mr-2" />
                        Zatwierdź zamówienie
                      </Button>
                      <Button 
                        className="bg-purple-600 hover:bg-purple-700"
                        onClick={() => {
                          handleStatusChange(selectedZamowienie.id, 'w realizacji');
                          setShowDetailsDialog(false);
                          setSelectedZamowienie(null);
                        }}
                      >
                        <Clock className="w-4 h-4 mr-2" />
                        Rozpocznij realizację
                      </Button>
                      <Button 
                        variant="destructive"
                        onClick={handleRejectFromDetails}
                      >
                        <X className="w-4 h-4 mr-2" />
                        Odrzuć zamówienie
                      </Button>
                    </div>
                  )}
                  
                  {/* Przyciski dla admina - tylko dla zamówień zatwierdzonych */}
                  {isAdmin && selectedZamowienie.status === 'zatwierdzone' && (
                    <Button 
                      className="bg-purple-600 hover:bg-purple-700"
                      onClick={() => {
                        handleStatusChange(selectedZamowienie.id, 'w realizacji');
                        setShowDetailsDialog(false);
                        setSelectedZamowienie(null);
                      }}
                    >
                      <Clock className="w-4 h-4 mr-2" />
                      Rozpocznij realizację
                    </Button>
                  )}
                  
                  {/* Przyciski dla admina - tylko dla zamówień w realizacji */}
                  {isAdmin && selectedZamowienie.status === 'w realizacji' && (
                    <Button 
                      className="bg-blue-600 hover:bg-blue-700"
                      onClick={() => {
                        handleStatusChange(selectedZamowienie.id, 'zrealizowane');
                        setShowDetailsDialog(false);
                        setSelectedZamowienie(null);
                      }}
                    >
                      <Check className="w-4 h-4 mr-2" />
                      Zakończ realizację
                    </Button>
                  )}
                </div>

                {/* Przycisk zamknięcia */}
                <div className="flex justify-end pt-4">
                  <Button variant="outline" onClick={() => setShowDetailsDialog(false)}>
                    Zamknij
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Modal edycji zamówienia */}
        <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Edytuj zamówienie #{editingZamowienie?.id}</DialogTitle>
              <DialogDescription>
                Zmień klienta, produkty lub notatki w zamówieniu. Można edytować tylko zamówienia w statusie "robocze" lub "wysłany".
              </DialogDescription>
            </DialogHeader>
            
            {editingZamowienie && (
              <div className="space-y-6">
                {/* Wybór klienta z wyszukiwaniem */}
                <div className="relative">
                  <Label htmlFor="edit-klient">Klient (opcjonalnie)</Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="edit-klient"
                      placeholder="Wyszukaj klienta po nazwie firmy, mieście lub kodzie pocztowym..."
                      value={editClientSearchTerm}
                      onChange={handleEditClientSearchChange}
                      onFocus={handleEditClientSearchFocus}
                      onBlur={handleEditClientSearchBlur}
                      className="pl-10"
                    />
                  </div>
                  
                  {/* Dropdown z wynikami wyszukiwania */}
                  {showEditClientSearch && (
                    <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border rounded-lg shadow-lg max-h-80 overflow-y-auto">
                      {editClientSearchLoading ? (
                        <div className="p-4 text-center text-muted-foreground">
                          Wyszukiwanie...
                        </div>
                      ) : editSearchedClients.length > 0 ? (
                        <div className="space-y-1">
                          {editSearchedClients.map((klient) => (
                            <div
                              key={klient.id}
                              className="p-3 cursor-pointer hover:bg-slate-50 transition-colors border-b last:border-b-0"
                              onClick={() => handleEditClientSelect(klient)}
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex-1">
                                  <div className="flex items-center space-x-2">
                                    <Building className="w-4 h-4 text-muted-foreground" />
                                    <span className="font-medium">{klient.nazwa_firmy}</span>
                                  </div>
                                  
                                  <div className="mt-1 space-y-1">
                                    {/* NIP i REGON */}
                                    <div className="text-sm text-muted-foreground">
                                      {klient.nip && `NIP: ${klient.nip}`}
                                      {klient.nip && klient.regon && ' • '}
                                      {klient.regon && `REGON: ${klient.regon}`}
                                    </div>
                                    
                                    {/* Adres */}
                                    <div className="flex items-center space-x-1 text-sm text-muted-foreground">
                                      <MapPin className="w-3 h-3" />
                                      <span>{klient.miasto}, {klient.kod_pocztowy}</span>
                                      {klient.kraj && klient.kraj !== 'Polska' && (
                                        <span> • {klient.kraj}</span>
                                      )}
                                    </div>
                                    
                                    {/* Kontakt */}
                                    <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                                      {klient.telefon && (
                                        <div className="flex items-center space-x-1">
                                          <Phone className="w-3 h-3" />
                                          <span>{klient.telefon}</span>
                                        </div>
                                      )}
                                      {klient.email && (
                                        <div className="flex items-center space-x-1">
                                          <Mail className="w-3 h-3" />
                                          <span className="truncate">{klient.email}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                
                                {/* Status */}
                                <Badge 
                                  variant="outline" 
                                  className={`ml-2 ${
                                    klient.status === 'aktywny' ? 'bg-green-50 text-green-700 border-green-200' :
                                    klient.status === 'zamrozony' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                    'bg-blue-50 text-blue-700 border-blue-200'
                                  }`}
                                >
                                  {klient.status}
                                </Badge>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : editClientSearchTerm.length > 1 ? (
                        <div className="p-4 text-center text-muted-foreground">
                          Nie znaleziono klientów dla "{editClientSearchTerm}"
                        </div>
                      ) : (
                        <div className="p-4 text-center text-muted-foreground">
                          Wpisz nazwę firmy, miasto lub kod pocztowy aby wyszukać klientów
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Wybór produktów */}
                <div>
                  <Label htmlFor="edit-produkt">Dodaj produkt</Label>
                  <Select onValueChange={addProductToEdit}>
                    <SelectTrigger>
                      <SelectValue placeholder="Wybierz produkt do dodania..." />
                    </SelectTrigger>
                    <SelectContent>
                      {produkty && produkty.length > 0 ? produkty.filter(p => p.aktywny).map((produkt) => (
                        <SelectItem key={produkt.id} value={produkt.id.toString()}>
                          <div className="flex items-center justify-between w-full">
                            <span>{produkt.nazwa}</span>
                            <Badge variant="outline" className="ml-2">
                              {produkt.cena?.toLocaleString('pl-PL')} zł
                            </Badge>
                          </div>
                        </SelectItem>
                      )) : (
                        <SelectItem value="loading" disabled>Ładowanie produktów...</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                {/* Lista wybranych produktów */}
                {editForm.pozycje.length > 0 && (
                  <div className="space-y-4">
                    <Label>Wybrane produkty</Label>
                    <div className="border rounded-lg p-4 space-y-3">
                      {editForm.pozycje.map((pozycja, index) => (
                        <div key={`${pozycja.id_produktu}-${index}`} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                          <div className="flex-1">
                            <p className="font-medium">{pozycja.produkt.nazwa}</p>
                            <p className="text-sm text-muted-foreground">{pozycja.produkt.kategoria}</p>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => updateEditProductQuantity(pozycja.id_produktu, pozycja.ilosc - 1)}
                            >
                              <X className="w-3 h-3" />
                            </Button>
                            <Input
                              type="number"
                              value={pozycja.ilosc}
                              onChange={(e) => updateEditProductQuantity(pozycja.id_produktu, parseInt(e.target.value) || 0)}
                              className="w-16 text-center"
                              min="1"
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => updateEditProductQuantity(pozycja.id_produktu, pozycja.ilosc + 1)}
                            >
                              <Plus className="w-3 h-3" />
                            </Button>
                            <span className="w-20 text-right font-medium">
                              {((pozycja.produkt.cena || 0) * pozycja.ilosc).toLocaleString('pl-PL')} zł
                            </span>
                          </div>
                        </div>
                      ))}
                      <div className="flex justify-between items-center pt-3 border-t">
                        <span className="font-medium">Wartość całkowita:</span>
                        <span className="text-lg font-bold text-primary">
                          {calculateEditTotal().toLocaleString('pl-PL')} zł
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Notatki */}
                <div>
                  <Label htmlFor="edit-notatki">Notatki do zamówienia</Label>
                  <Textarea
                    id="edit-notatki"
                    placeholder="Dodatkowe informacje o zamówieniu..."
                    value={editForm.notatki}
                    onChange={(e) => setEditForm(prev => ({ ...prev, notatki: e.target.value }))}
                    rows={3}
                  />
                </div>

                {/* Przyciski akcji */}
                <div className="flex space-x-3 pt-4">
                  <Button onClick={handleSaveEdit} disabled={editForm.pozycje.length === 0}>
                    <Check className="w-4 h-4 mr-2" />
                    Zapisz zmiany
                  </Button>
                  <Button variant="outline" onClick={() => setShowEditDialog(false)}>
                    Anuluj
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {isAdmin ? 'Wysłane' : 'Wysłane'}
            </CardTitle>
            <Send className="h-4 w-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.wysłany || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {isAdmin ? 'Oczekujące' : 'Do zatwierdzenia'}
            </CardTitle>
            <Clock className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.oczekujace || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {isAdmin ? 'Zatwierdzone' : 'Zatwierdzone'}
            </CardTitle>
            <Check className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.zatwierdzone || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">W tym miesiącu</CardTitle>
            <ShoppingCart className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.w_tym_miesiacu || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {isAdmin ? 'Wartość ogółem' : 'Wartość moich'}
            </CardTitle>
            <span className="h-4 w-4 text-primary">zł</span>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{(stats?.wartosc_ogolem || 0).toLocaleString('pl-PL')}</div>
          </CardContent>
        </Card>
      </div>

      {/* Loading and Error States */}
      {loading && (
        <Card>
          <CardContent className="flex items-center justify-center py-8">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-muted-foreground">Ładowanie zamówień...</p>
            </div>
          </CardContent>
        </Card>
      )}

      {error && (
        <Card>
          <CardContent className="flex items-center justify-center py-8">
            <div className="text-center">
              <AlertCircle className="h-8 w-8 text-red-500 mx-auto mb-4" />
              <p className="text-red-600">Błąd podczas ładowania zamówień: {error}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Orders Table */}
      {!loading && !error && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <ShoppingCart className="w-5 h-5" />
              <span>Lista zamówień</span>
            </CardTitle>
            <CardDescription>
              {isAdmin ? 'Wszystkie zamówienia produktów od pracowników' : 'Twoje zamówienia produktów'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {zamowienia && zamowienia.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Pracownik</TableHead>
                    <TableHead>Klient</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Produkty</TableHead>
                    <TableHead>Wartość</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Akcje</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {zamowienia.map((zamowienie, index) => (
                    <TableRow key={zamowienie.id || `zamowienie-${index}`}>
                      <TableCell className="font-medium">#{zamowienie.id}</TableCell>
                      <TableCell>
                        {zamowienie.pracownik ? `${zamowienie.pracownik.imie} ${zamowienie.pracownik.nazwisko}` : `Pracownik #${zamowienie.id_pracownika}`}
                      </TableCell>
                      <TableCell>
                        {zamowienie.klient ? zamowienie.klient.nazwa_firmy : 'Brak klienta'}
                      </TableCell>
                      <TableCell>
                        {format(new Date(zamowienie.data_utworzenia), "dd MMM yyyy", { locale: pl })}
                      </TableCell>
                      <TableCell>
                        {zamowienie.pozycje_zamowienia.length} pozycji
                      </TableCell>
                      <TableCell className="font-medium">
                        {calculateTotal(zamowienie).toLocaleString('pl-PL')} zł
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(zamowienie.status)}
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Button 
                            size="sm" 
                            variant="outline"
                            onClick={() => handleShowDetails(zamowienie)}
                          >
                            <Eye className="w-3 h-3 mr-1" />
                            Szczegóły
                          </Button>
                          
                          {/* Przycisk edycji - tylko dla zamówień roboczych i wysłanych */}
                          {(zamowienie.status === 'robocze' || zamowienie.status === 'wysłany') && (
                            <Button 
                              size="sm" 
                              variant="outline"
                              onClick={() => handleEditZamowienie(zamowienie)}
                            >
                              <Edit className="w-3 h-3 mr-1" />
                              Edytuj
                            </Button>
                          )}
                          
                          {/* Przycisk akceptuj - tylko dla zamówień roboczych */}
                          {zamowienie.status === 'robocze' && (
                            <Button 
                              size="sm" 
                              className="bg-orange-600 hover:bg-orange-700"
                              onClick={() => handleStatusChange(zamowienie.id, 'wysłany')}
                            >
                              <Send className="w-3 h-3 mr-1" />
                              Akceptuj
                            </Button>
                          )}
                          
                          {/* Przyciski dla pracownika - tylko dla swoich zamówień w statusie wysłany */}
                          {!isAdmin && zamowienie.status === 'wysłany' && (
                            <Button 
                              size="sm" 
                              className="bg-blue-600 hover:bg-blue-700"
                              onClick={() => handleStatusChange(zamowienie.id, 'oczekujace')}
                            >
                              Wyślij do zatwierdzenia
                            </Button>
                          )}
                          
                          {/* Przyciski dla admina - tylko dla zamówień oczekujących */}
                          {isAdmin && zamowienie.status === 'oczekujace' && (
                            <div className="flex space-x-2">
                              <Button 
                                size="sm" 
                                className="bg-green-600 hover:bg-green-700"
                                onClick={() => handleStatusChange(zamowienie.id, 'zatwierdzone')}
                              >
                                <Check className="w-3 h-3 mr-1" />
                                Zatwierdź
                              </Button>
                              <Button 
                                size="sm" 
                                className="bg-purple-600 hover:bg-purple-700"
                                onClick={() => handleStatusChange(zamowienie.id, 'w realizacji')}
                              >
                                <Clock className="w-3 h-3 mr-1" />
                                Rozpocznij realizację
                              </Button>
                              <Button 
                                size="sm" 
                                variant="destructive"
                                onClick={() => handleStatusChange(zamowienie.id, 'odrzucone')}
                              >
                                <X className="w-3 h-3 mr-1" />
                                Odrzuć
                              </Button>
                            </div>
                          )}
                          
                          {/* Przyciski dla admina - tylko dla zamówień zatwierdzonych */}
                          {isAdmin && zamowienie.status === 'zatwierdzone' && (
                            <Button 
                              size="sm" 
                              className="bg-purple-600 hover:bg-purple-700"
                              onClick={() => handleStatusChange(zamowienie.id, 'w realizacji')}
                            >
                              <Clock className="w-3 h-3 mr-1" />
                              Rozpocznij realizację
                            </Button>
                          )}
                          
                          {/* Przyciski dla admina - tylko dla zamówień w realizacji */}
                          {isAdmin && zamowienie.status === 'w realizacji' && (
                            <Button 
                              size="sm" 
                              className="bg-blue-600 hover:bg-blue-700"
                              onClick={() => handleStatusChange(zamowienie.id, 'zrealizowane')}
                            >
                              <Check className="w-3 h-3 mr-1" />
                              Zakończ realizację
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8">
                <ShoppingCart className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">Brak zamówień</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Zamowienia;
