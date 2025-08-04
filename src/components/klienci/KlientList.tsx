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
import { Klient, StatusKlienta } from '@/types';
import { Search, Plus, Phone, Mail, MapPin, Eye } from 'lucide-react';
import { Link } from 'react-router-dom';
import { KlientDetails } from './KlientDetails';
import debounce from 'lodash.debounce';

export const KlientList: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusKlienta | 'all'>('all');
  const [klienci, setKlienci] = useState<Klient[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedKlient, setSelectedKlient] = useState<Klient | null>(null);

  // Pobieranie klientów z API z debounce
  const fetchKlienci = React.useCallback(
    debounce(async (search: string, status: string) => {
      setLoading(true);
      try {
        let url = `/api/klienci?limit=50`;
        if (search.length > 1) url += `&search=${encodeURIComponent(search)}`;
        const res = await fetch(url);
        const data = await res.json();
        console.log('KlientList: fetched klienci data:', data);
        let filtered = data;
        if (status !== 'all') {
          filtered = filtered.filter((k: Klient) => k.status === status);
        }
        console.log('KlientList: filtered klienci:', filtered);
        setKlienci(filtered);
      } catch (error) {
        console.error('KlientList: error fetching klienci:', error);
        setKlienci([]);
      } finally {
        setLoading(false);
      }
    }, 400),
    []
  );

  useEffect(() => {
    fetchKlienci(searchTerm, statusFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, statusFilter]);

  // Funkcja do odświeżenia listy po usunięciu klienta
  const handleBackAndRefresh = () => {
    setSelectedKlient(null);
    fetchKlienci(searchTerm, statusFilter);
  };

  const getStatusColor = (status: StatusKlienta) => {
    switch (status) {
      case 'aktywny': return 'bg-green-100 text-green-800';
      case 'zamrozony': return 'bg-yellow-100 text-yellow-800';
      case 'potencjalny': return 'bg-blue-100 text-blue-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  if (selectedKlient) {
    console.log('KlientList: selectedKlient:', selectedKlient);
    return (
      <KlientDetails 
        klient={selectedKlient} 
        onBack={handleBackAndRefresh} 
      />
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 sm:gap-0">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Klienci</h1>
        <Button asChild className="w-full sm:w-auto">
          <Link to="/klienci/nowy">
            <Plus className="w-4 h-4 mr-2" />
            Dodaj klienta
          </Link>
        </Button>
      </div>

      {/* Filtry */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Szukaj po nazwie firmy, mieście lub kodzie pocztowym..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusKlienta | 'all')}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Filtruj po statusie" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Wszystkie statusy</SelectItem>
                <SelectItem value="aktywny">Aktywny</SelectItem>
                <SelectItem value="zamrozony">Zamrożony</SelectItem>
                <SelectItem value="potencjalny">Potencjalny</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Lista klientów */}
      <Card>
        <CardHeader>
          <CardTitle>Lista klientów ({klienci?.length || 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="h-12 bg-slate-200 rounded animate-pulse"></div>
              ))}
            </div>
          ) : klienci && klienci.length > 0 ? (
            <>
              {/* Mobile view - cards */}
              <div className="block sm:hidden space-y-3">
                {klienci?.map((klient) => {
                  console.log('KlientList: mapping klient in mobile view:', klient);
                  return (
                  <Card 
                    key={klient.id} 
                    className="cursor-pointer hover:shadow-md transition-shadow"
                    onClick={() => {
                      console.log('KlientList: setting selectedKlient from mobile card:', klient);
                      setSelectedKlient(klient);
                    }}
                  >
                    <CardContent className="p-4">
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex-1">
                          <h3 className="font-semibold text-slate-900 mb-1">
                            {klient.nazwa_firmy || klient.nazwa}
                          </h3>
                          <div className="text-sm text-muted-foreground space-y-1">
                            {klient.nip && <p>NIP: {klient.nip}</p>}
                            {klient.regon && <p>REGON: {klient.regon}</p>}
                          </div>
                        </div>
                        <Badge className={getStatusColor(klient.status)}>
                          {klient.status}
                        </Badge>
                      </div>
                      
                      <div className="space-y-2">
                        <div className="flex items-center space-x-2 text-sm">
                          <MapPin className="w-4 h-4 text-muted-foreground" />
                          <span>{klient.miasto}, {klient.kod_pocztowy}</span>
                          {klient.kraj && klient.kraj !== 'Polska' && (
                            <span className="text-muted-foreground"> • {klient.kraj}</span>
                          )}
                        </div>
                        
                        {klient.telefon && (
                          <div className="flex items-center space-x-2 text-sm">
                            <Phone className="w-4 h-4 text-muted-foreground" />
                            <span>{klient.telefon}</span>
                          </div>
                        )}
                        
                        {klient.email && (
                          <div className="flex items-center space-x-2 text-sm">
                            <Mail className="w-4 h-4 text-muted-foreground" />
                            <span className="truncate">{klient.email}</span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
                })}
              </div>

              {/* Desktop view - table */}
              <div className="hidden sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nazwa</TableHead>
                      <TableHead>Lokalizacja</TableHead>
                      <TableHead>Kontakt</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Akcje</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {klienci?.map((klient) => {
                      console.log('KlientList: mapping klient in table view:', klient);
                      return (
                        <TableRow 
                          key={klient.id} 
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => {
                            console.log('KlientList: setting selectedKlient from table:', klient);
                            setSelectedKlient(klient);
                          }}
                        >
                        <TableCell className="font-medium">
                          <div>
                            <p className="font-semibold">{klient.nazwa_firmy || klient.nazwa}</p>
                            <p className="text-sm text-muted-foreground">
                              {klient.nip && `NIP: ${klient.nip}`}
                              {klient.regon && ` • REGON: ${klient.regon}`}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-1 text-sm">
                            <MapPin className="w-3 h-3 text-muted-foreground" />
                            <span>{klient.miasto}, {klient.kod_pocztowy}</span>
                            {klient.kraj && klient.kraj !== 'Polska' && (
                              <span className="text-muted-foreground"> • {klient.kraj}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            {klient.telefon && (
                              <div className="flex items-center space-x-1 text-sm">
                                <Phone className="w-3 h-3 text-muted-foreground" />
                                <span>{klient.telefon}</span>
                              </div>
                            )}
                            {klient.email && (
                              <div className="flex items-center space-x-1 text-sm">
                                <Mail className="w-3 h-3 text-muted-foreground" />
                                <span className="truncate max-w-[150px]">{klient.email}</span>
                              </div>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          <Badge className={getStatusColor(klient.status)}>
                            {klient.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedKlient(klient);
                            }}
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <div className="text-center text-slate-500 py-8">
              {klienci ? 'Brak klientów do wyświetlenia' : 'Ładowanie klientów...'}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
