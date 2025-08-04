import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { 
  Package, 
  ArrowLeft, 
  Edit, 
  Coins, 
  Tag, 
  Calendar,
  User,
  ShoppingCart,
  FileText,
  CheckCircle,
  Clock,
  AlertCircle
} from 'lucide-react';
import { Link } from 'react-router-dom';

interface Produkt {
  id: number;
  nazwa: string;
  opis: string;
  cena: number;
  kategoria: string;
  aktywny: boolean;
  created_at?: string;
  updated_at?: string;
}

interface Zamowienie {
  id: number;
  status: string;
  wartosc_calkowita: number;
  notatki: string;
  created_at: string;
  ilosc: number;
  cena_jednostkowa: number;
  imie: string;
  nazwisko: string;
  nazwa_firmy?: string;
  klient_imie?: string;
  klient_nazwisko?: string;
}

export const ProduktDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [produkt, setProdukt] = useState<Produkt | null>(null);
  const [zamowienia, setZamowienia] = useState<Zamowienie[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingZamowienia, setLoadingZamowienia] = useState(true);

  useEffect(() => {
    if (id) {
      fetchProdukt();
      fetchZamowienia();
    }
  }, [id]);

  const fetchProdukt = async () => {
    try {
      const response = await fetch(`/api/produkty/${id}`);
      if (response.ok) {
        const data = await response.json();
        setProdukt(data);
      } else {
        console.error('Błąd podczas pobierania produktu');
      }
    } catch (error) {
      console.error('Błąd podczas pobierania produktu:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchZamowienia = async () => {
    try {
      const response = await fetch(`/api/produkty/${id}/zamowienia?limit=20`);
      if (response.ok) {
        const data = await response.json();
        setZamowienia(data);
      } else {
        console.error('Błąd podczas pobierania zamówień');
      }
    } catch (error) {
      console.error('Błąd podczas pobierania zamówień:', error);
    } finally {
      setLoadingZamowienia(false);
    }
  };

  const getStatusColor = (aktywny: boolean) => {
    return aktywny ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800';
  };

  const getStatusText = (aktywny: boolean) => {
    return aktywny ? 'Aktywny' : 'Nieaktywny';
  };

  const getZamowienieStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'zrealizowane':
        return 'bg-green-100 text-green-800';
      case 'robocze':
        return 'bg-yellow-100 text-yellow-800';
      case 'anulowane':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getZamowienieStatusIcon = (status: string) => {
    switch (status.toLowerCase()) {
      case 'zrealizowane':
        return <CheckCircle className="w-4 h-4" />;
      case 'robocze':
        return <Clock className="w-4 h-4" />;
      case 'anulowane':
        return <AlertCircle className="w-4 h-4" />;
      default:
        return <Clock className="w-4 h-4" />;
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

  const getKlientNazwa = (zamowienie: Zamowienie) => {
    if (zamowienie.nazwa_firmy) {
      return zamowienie.nazwa_firmy;
    }
    return 'Brak klienta';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900 mx-auto"></div>
          <p className="mt-2 text-slate-600">Ładowanie szczegółów produktu...</p>
        </div>
      </div>
    );
  }

  if (!produkt) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="text-center py-8">
          <Package className="w-12 h-12 text-slate-400 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-slate-900 mb-2">Produkt nie został znaleziony</h2>
          <p className="text-slate-600 mb-4">Produkt o podanym ID nie istnieje lub został usunięty.</p>
          <Button onClick={() => navigate('/produkty')}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Powrót do listy produktów
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Button variant="ghost" onClick={() => navigate('/produkty')}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Powrót
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-slate-900 flex items-center space-x-3">
              <Package className="w-8 h-8 text-slate-600" />
              <span>{produkt.nazwa}</span>
            </h1>
            <p className="text-slate-600 mt-1">Szczegóły produktu</p>
          </div>
        </div>
        <Button asChild>
          <Link to={`/produkty/${produkt.id}/edycja`}>
            <Edit className="w-4 h-4 mr-2" />
            Edytuj produkt
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Informacje o produkcie */}
        <div className="lg:col-span-2 space-y-6">
          {/* Podstawowe informacje */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Package className="w-5 h-5" />
                <span>Informacje o produkcie</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-slate-700">Nazwa produktu</label>
                  <p className="text-lg font-semibold text-slate-900">{produkt.nazwa}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700">Kategoria</label>
                  <div className="flex items-center space-x-2 mt-1">
                    <Tag className="w-4 h-4 text-slate-500" />
                    <Badge variant="outline">{produkt.kategoria}</Badge>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700">Cena</label>
                  <div className="flex items-center space-x-2 mt-1">
                    <Coins className="w-4 h-4 text-slate-500" />
                    <span className="text-lg font-semibold text-slate-900">
                      {produkt.cena?.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł
                    </span>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700">Status</label>
                  <div className="mt-1">
                    <Badge className={getStatusColor(produkt.aktywny)}>
                      {getStatusText(produkt.aktywny)}
                    </Badge>
                  </div>
                </div>
              </div>
              
              <div>
                <label className="text-sm font-medium text-slate-700">Opis</label>
                <div className="mt-2 p-4 bg-slate-50 rounded-lg min-h-[100px]">
                  {produkt.opis ? (
                    <p className="text-slate-700 whitespace-pre-wrap">{produkt.opis}</p>
                  ) : (
                    <p className="text-slate-500 italic">Brak opisu</p>
                  )}
                </div>
              </div>

              {(produkt.created_at || produkt.updated_at) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t">
                  {produkt.created_at && (
                    <div>
                      <label className="text-sm font-medium text-slate-700">Data utworzenia</label>
                      <div className="flex items-center space-x-2 mt-1">
                        <Calendar className="w-4 h-4 text-slate-500" />
                        <span className="text-slate-600">{formatDate(produkt.created_at)}</span>
                      </div>
                    </div>
                  )}
                  {produkt.updated_at && (
                    <div>
                      <label className="text-sm font-medium text-slate-700">Ostatnia aktualizacja</label>
                      <div className="flex items-center space-x-2 mt-1">
                        <Calendar className="w-4 h-4 text-slate-500" />
                        <span className="text-slate-600">{formatDate(produkt.updated_at)}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Ostatnie zamówienia */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <ShoppingCart className="w-5 h-5" />
                <span>Ostatnie zamówienia z tym produktem</span>
                <Badge variant="secondary">{zamowienia.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingZamowienia ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-slate-900 mx-auto"></div>
                  <p className="mt-2 text-slate-600">Ładowanie zamówień...</p>
                </div>
              ) : zamowienia.length > 0 ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>ID</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Klient</TableHead>
                        <TableHead>Pracownik</TableHead>
                        <TableHead>Ilość</TableHead>
                        <TableHead>Cena jedn.</TableHead>
                        <TableHead>Wartość</TableHead>
                        <TableHead>Data</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {zamowienia.map((zamowienie) => (
                        <TableRow key={zamowienie.id} className="hover:bg-slate-50">
                          <TableCell className="font-medium">
                            #{zamowienie.id}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              {getZamowienieStatusIcon(zamowienie.status)}
                              <Badge className={getZamowienieStatusColor(zamowienie.status)}>
                                {zamowienie.status}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="max-w-[200px] truncate">
                              {getKlientNazwa(zamowienie)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-1">
                              <User className="w-3 h-3 text-slate-500" />
                              <span className="text-sm">
                                {zamowienie.imie} {zamowienie.nazwisko}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="font-medium">{zamowienie.ilosc}</span>
                          </TableCell>
                          <TableCell>
                            <span className="text-sm">
                              {zamowienie.cena_jednostkowa?.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="font-semibold">
                              {(zamowienie.cena_jednostkowa * zamowienie.ilosc).toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-1">
                              <Calendar className="w-3 h-3 text-slate-500" />
                              <span className="text-sm">
                                {formatDate(zamowienie.created_at)}
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="text-center py-8">
                  <ShoppingCart className="w-12 h-12 text-slate-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-slate-900 mb-2">Brak zamówień</h3>
                  <p className="text-slate-600">Ten produkt nie został jeszcze użyty w żadnym zamówieniu.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Statystyki */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FileText className="w-5 h-5" />
                <span>Statystyki</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-slate-900">
                  {zamowienia.length}
                </div>
                <div className="text-sm text-slate-600">Wszystkich zamówień</div>
              </div>
              
              <div className="text-center">
                <div className="text-2xl font-bold text-slate-900">
                  {zamowienia.reduce((total, z) => total + z.ilosc, 0)}
                </div>
                <div className="text-sm text-slate-600">Łączna ilość sprzedana</div>
              </div>
              
              <div className="text-center">
                <div className="text-2xl font-bold text-slate-900">
                  {zamowienia
                    .reduce((total, z) => total + (z.cena_jednostkowa * z.ilosc), 0)
                    .toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł
                </div>
                <div className="text-sm text-slate-600">Łączna wartość sprzedaży</div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}; 