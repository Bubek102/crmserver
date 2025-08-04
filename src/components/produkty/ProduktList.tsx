import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Package, Plus, Search, Eye, Tag, Coins, Edit } from 'lucide-react';
import { Link } from 'react-router-dom';
import debounce from 'lodash.debounce';

interface Produkt {
  id: number;
  nazwa: string;
  opis: string;
  cena: number;
  kategoria: string;
  aktywny: boolean;
}

export const ProduktList: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [kategoriaFilter, setKategoriaFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'aktywny' | 'nieaktywny'>('all');
  const [produkty, setProdukty] = useState<Produkt[]>([]);
  const [kategorie, setKategorie] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  // Pobieranie produktów z API z debounce
  const fetchProdukty = React.useCallback(
    debounce(async (search: string, kategoria: string, status: string) => {
      setLoading(true);
      try {
        let url = `/api/produkty?limit=50`;
        const params = new URLSearchParams();
        
        if (search.length > 1) {
          params.append('search', search);
        }
        if (kategoria !== 'all') {
          params.append('kategoria', kategoria);
        }
        if (status !== 'all') {
          params.append('aktywny', status === 'aktywny' ? 'true' : 'false');
        }
        
        if (params.toString()) {
          url += '&' + params.toString();
        }
        
        // Debug: wyświetl URL i parametry
        console.log('Frontend - wysyłane parametry:', { search, kategoria, status });
        console.log('Frontend - finalny URL:', url);
        
        const res = await fetch(url);
        const data = await res.json();
        console.log('Frontend - otrzymane dane:', data.length, 'produktów');
        console.log('Frontend - przykładowe produkty:', data.slice(0, 2).map((p: Produkt) => ({ id: p.id, nazwa: p.nazwa, aktywny: p.aktywny })));
        
        setProdukty(data);
        
        // Wyciągnij unikalne kategorie z produktów
        const unikalneKategorie = [...new Set(data.map((p: Produkt) => p.kategoria).filter((k: string) => k))] as string[];
        setKategorie(unikalneKategorie);
      } catch {
        setProdukty([]);
      } finally {
        setLoading(false);
      }
    }, 400),
    []
  );

  useEffect(() => {
    fetchProdukty(searchTerm, kategoriaFilter, statusFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, kategoriaFilter, statusFilter]);

  const getStatusColor = (aktywny: boolean) => {
    return aktywny ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800';
  };

  const getStatusText = (aktywny: boolean) => {
    return aktywny ? 'Aktywny' : 'Nieaktywny';
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 sm:gap-0">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Produkty</h1>
        <Button asChild className="w-full sm:w-auto">
          <Link to="/produkty/nowy">
            <Plus className="w-4 h-4 mr-2" />
            Dodaj produkt
          </Link>
        </Button>
      </div>

      {/* Filtry */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Szukaj produktów..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-4">
              <Select value={kategoriaFilter} onValueChange={(value) => setKategoriaFilter(value)}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Filtruj po kategorii" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Wszystkie kategorie</SelectItem>
                  {kategorie.map(kat => (
                    <SelectItem key={kat} value={kat}>{kat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as 'all' | 'aktywny' | 'nieaktywny')}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Filtruj po statusie" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Wszystkie statusy</SelectItem>
                  <SelectItem value="aktywny">Aktywne</SelectItem>
                  <SelectItem value="nieaktywny">Nieaktywne</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Lista produktów */}
      <Card>
        <CardHeader>
          <CardTitle>Lista produktów ({produkty.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="h-12 bg-slate-200 rounded animate-pulse"></div>
              ))}
            </div>
          ) : produkty.length > 0 ? (
            <>
              {/* Mobile view - cards */}
              <div className="block sm:hidden space-y-3">
                {produkty.map((produkt) => (
                  <Card 
                    key={produkt.id} 
                    className="hover:shadow-md transition-shadow"
                  >
                    <CardContent className="p-4">
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-2">
                            <Package className="w-4 h-4 text-muted-foreground" />
                            <h3 className="font-semibold text-slate-900">{produkt.nazwa}</h3>
                          </div>
                          <p className="text-sm text-muted-foreground mb-2 line-clamp-2">
                            {produkt.opis}
                          </p>
                        </div>
                        <Badge className={getStatusColor(produkt.aktywny)}>
                          {getStatusText(produkt.aktywny)}
                        </Badge>
                      </div>
                      
                      <div className="space-y-2">
                        <div className="flex items-center space-x-2 text-sm">
                          <Tag className="w-4 h-4 text-muted-foreground" />
                          <Badge variant="outline" className="text-xs">
                            {produkt.kategoria}
                          </Badge>
                        </div>
                        
                        <div className="flex items-center space-x-2 text-sm font-semibold">
                          <Coins className="w-4 h-4 text-muted-foreground" />
                          <span>{produkt.cena?.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł</span>
                        </div>
                      </div>
                      
                      <div className="flex justify-end space-x-2 mt-4 pt-3 border-t">
                        <Button 
                          variant="ghost" 
                          size="sm"
                          asChild
                        >
                          <Link to={`/produkty/${produkt.id}/edycja`}>
                            <Edit className="w-4 h-4" />
                          </Link>
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm"
                          asChild
                        >
                          <Link to={`/produkty/${produkt.id}`}>
                            <Eye className="w-4 h-4" />
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Desktop view - table */}
              <div className="hidden sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nazwa</TableHead>
                      <TableHead>Opis</TableHead>
                      <TableHead>Kategoria</TableHead>
                      <TableHead>Cena</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Akcje</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {produkty.map((produkt) => (
                      <TableRow 
                        key={produkt.id} 
                        className="cursor-pointer hover:bg-muted/50"
                      >
                        <TableCell className="font-medium">
                          <div className="flex items-center space-x-2">
                            <Package className="w-4 h-4 text-muted-foreground" />
                            <span>{produkt.nazwa}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="max-w-xs truncate text-sm text-muted-foreground">
                            {produkt.opis}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-1">
                            <Tag className="w-3 h-3 text-muted-foreground" />
                            <Badge variant="outline" className="text-xs">
                              {produkt.kategoria}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-1 font-semibold">
                            <Coins className="w-3 h-3 text-muted-foreground" />
                            <span>{produkt.cena?.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} zł</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge className={getStatusColor(produkt.aktywny)}>
                            {getStatusText(produkt.aktywny)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end space-x-2">
                            <Button 
                              variant="ghost" 
                              size="sm"
                              asChild
                            >
                              <Link to={`/produkty/${produkt.id}/edycja`}>
                                <Edit className="w-4 h-4" />
                              </Link>
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              asChild
                            >
                              <Link to={`/produkty/${produkt.id}`}>
                                <Eye className="w-4 h-4" />
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <div className="text-center text-slate-500 py-8">
              {searchTerm || kategoriaFilter !== 'all' || statusFilter !== 'all' 
                ? 'Nie znaleziono produktów spełniających kryteria wyszukiwania'
                : 'Brak produktów do wyświetlenia'
              }
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}; 