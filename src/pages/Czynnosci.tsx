
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { CzynnoscForm } from '@/components/czynnosci/CzynnoscForm';
import { EditCzynnoscForm } from '@/components/czynnosci/EditCzynnoscForm';
import { QuickActions } from '@/components/czynnosci/QuickActions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Activity, Calendar as CalendarIcon, Plus, Clock, User, MapPin, Users, Package, FileText, Edit, Trash2, Download } from 'lucide-react';
import { format, isSameDay } from 'date-fns';
import { pl } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll';
import { usePracownicy } from '@/hooks/usePracownicy';
import { Czynnosc, Pracownik } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Link } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { InfiniteScroll } from '@/components/ui/infinite-scroll';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

const CzynnosciList: React.FC = () => {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedPracownikId, setSelectedPracownikId] = useState<string>('all');
  const [debouncedPracownikId, setDebouncedPracownikId] = useState<string>('all');
  const [selectedCzynnosc, setSelectedCzynnosc] = useState<Czynnosc | null>(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const { user } = useAuth();
  const isAdmin = user?.rola === 'ADMIN';
  const { data: pracownicy } = usePracownicy();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  // Debounce dla zmiany pracownika - 200ms opóźnienie
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPracownikId(selectedPracownikId);
    }, 200); // Zmniejszamy z 500ms do 200ms

    return () => clearTimeout(timer);
  }, [selectedPracownikId]);
  
  // Dynamic endpoint based on selected worker (używamy debounced value)
  const getEndpoint = useCallback(() => {
    const dateParam = format(selectedDate, 'yyyy-MM-dd');
    if (isAdmin && debouncedPracownikId !== 'all') {
      return `/czynnosci/date?date=${dateParam}&id_pracownika=${debouncedPracownikId}`;
    } else if (isAdmin) {
      return `/czynnosci/date?date=${dateParam}`;
    } else {
      return `/czynnosci/date?date=${dateParam}&id_pracownika=${user?.id}`;
    }
  }, [isAdmin, debouncedPracownikId, user?.id, selectedDate]);
  
  const endpoint = getEndpoint();
  const { 
    data: dayActivities, 
    loading, 
    error, 
    hasMore, 
    loadMore,
    reset,
    refresh 
  } = useInfiniteScroll<Czynnosc>(endpoint, [endpoint]);

  // Debug logging
  useEffect(() => {
    const sortedActivities = dayActivities.sort((a, b) => {
      const timeA = new Date(a.czas_start || a.data_start).getTime();
      const timeB = new Date(b.czas_start || b.data_start).getTime();
      if (timeA !== timeB) {
        return timeA - timeB;
      }
      return a.id - b.id;
    });
    
    console.log('🔍 Czynnosci debug:', {
      endpoint,
      selectedDate: format(selectedDate, 'yyyy-MM-dd'),
      dayActivitiesCount: dayActivities.length,
      activities: dayActivities.map(a => ({ id: a.id, typ: a.typ, data_start: a.data_start })),
      sortedCount: sortedActivities.length,
      sortedActivities: sortedActivities.map(a => ({ id: a.id, typ: a.typ, data_start: a.data_start }))
    });
  }, [endpoint, selectedDate, dayActivities.length]);

  // Reset infinite scroll przy zmianie pracownika (debounced)
  useEffect(() => {
    reset();
  }, [debouncedPracownikId, reset]);

  // Reset infinite scroll przy zmianie daty
  useEffect(() => {
    reset();
  }, [selectedDate, reset]);

  const isToday = isSameDay(selectedDate, new Date());

  // Sort activities chronologically with stable sorting (data is already filtered by date from API)
  const sortedDayActivities = useMemo(() => {
    return dayActivities.sort((a, b) => {
      // Sortuj chronologicznie od najwcześniejszej do najpóźniejszej
      const timeA = new Date(a.czas_start || a.data_start).getTime();
      const timeB = new Date(b.czas_start || b.data_start).getTime();
      if (timeA !== timeB) {
        return timeA - timeB;
      }
      // Jeśli czasy są takie same, sortuj po ID dla stabilności
      return a.id - b.id;
    });
  }, [dayActivities]);

  // Check if there's already a "Start pracy" activity for today
  const hasStartWorkToday = useMemo(() => {
    return sortedDayActivities.some(activity => 
      activity.typ?.toLowerCase() === 'start pracy'
    );
  }, [sortedDayActivities]);

  // Check if there's already a "Koniec pracy" activity for today
  const existingEndWorkActivity = useMemo(() => {
    return sortedDayActivities.find(activity => 
      activity.typ?.toLowerCase() === 'koniec pracy'
    );
  }, [sortedDayActivities]);

  // Filter only visits for recent activities (from all loaded activities)
  const recentVisits = useMemo(() => {
    return sortedDayActivities.filter(activity => 
      activity.typ?.toLowerCase() === 'wizyta'
    ).slice(0, 5);
  }, [sortedDayActivities]);

  // Check if we need to load more data for the selected date
  // Uproszczona logika - ładuj więcej tylko jeśli:
  // 1. Są jeszcze dane do załadowania (hasMore)
  // 2. Mamy mniej niż 20 czynności dla wybranej daty (rozsądny limit)
  const hasMoreForSelectedDate = hasMore && sortedDayActivities.length < 20;

  const getActivityColor = (typ: string) => {
    switch (typ?.toLowerCase()) {
      case 'wizyta': return 'bg-blue-100 text-blue-800';
      case 'trasa': return 'bg-green-100 text-green-800';
      case 'magazyn': return 'bg-orange-100 text-orange-800';
      case 'szkolenie': return 'bg-purple-100 text-purple-800';
      case 'start pracy': return 'bg-emerald-100 text-emerald-800';
      case 'koniec pracy': return 'bg-red-100 text-red-800';
      case 'praca niewiązana': return 'bg-gray-100 text-gray-800';
      case 'edycja': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('pl-PL', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatDuration = (minutes?: number) => {
    if (!minutes) return '';
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  };

  const handleCzynnoscClick = (czynnosc: Czynnosc) => {
    setSelectedCzynnosc(czynnosc);
    setShowDetailsModal(true);
  };

  const handleEditCzynnosc = () => {
    if (selectedCzynnosc) {
      setShowDetailsModal(false);
      navigate(`/czynnosci/edytuj/${selectedCzynnosc.id}`);
    }
  };

  const handleDeleteCzynnosc = async () => {
    if (!selectedCzynnosc) return;
    
    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetch(`/api/czynnosc/${selectedCzynnosc.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Błąd podczas usuwania czynności');
      }
      
      setShowDetailsModal(false);
      setSelectedCzynnosc(null);
      refresh(); // Odśwież listę
    } catch (err) {
      console.error('Błąd podczas usuwania czynności:', err);
      alert(err instanceof Error ? err.message : 'Błąd podczas usuwania czynności');
    }
  };

  // Referencja do elementu z czynnościami
  const activitiesRef = useRef<HTMLDivElement>(null);

  // Funkcja do generowania PDF
  const handleGeneratePDF = async () => {
    try {
      if (!activitiesRef.current) {
        throw new Error('Nie znaleziono elementu z czynnościami');
      }

      const dateParam = format(selectedDate, 'yyyy-MM-dd');
      const pracownikParam = isAdmin && debouncedPracownikId !== 'all' ? debouncedPracownikId : user?.id;
      const pracownikNazwa = isAdmin && debouncedPracownikId !== 'all' && pracownicy 
        ? `${pracownicy.find(p => p.id.toString() === debouncedPracownikId)?.imie} ${pracownicy.find(p => p.id.toString() === debouncedPracownikId)?.nazwisko}`
        : user?.imie && user?.nazwisko ? `${user.imie} ${user.nazwisko}` : 'Wszyscy pracownicy';

      // Pokaż toast o rozpoczęciu generowania
      toast({
        title: "Generowanie PDF",
        description: "Przygotowywanie pliku PDF... Może to potrwać kilka sekund.",
      });

      // Konwertuj element HTML na canvas
      const canvas = await html2canvas(activitiesRef.current, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        removeContainer: true
      });

      // Utwórz PDF
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210; // A4 szerokość w mm
      const pageHeight = 295; // A4 wysokość w mm
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      let position = 0;

      // Dodaj nagłówek
      pdf.setFontSize(18);
      pdf.text('Dziennik czynności', 105, 20, { align: 'center' });
      pdf.setFontSize(12);
      pdf.text(`Data: ${format(selectedDate, "dd MMMM yyyy", { locale: pl })}`, 20, 35);
      pdf.text(`Pracownik: ${pracownikNazwa}`, 20, 42);
      pdf.text(`Liczba czynności: ${sortedDayActivities.length}`, 20, 49);
      pdf.text(`Wygenerowano: ${format(new Date(), "dd.MM.yyyy HH:mm", { locale: pl })}`, 20, 56);

      // Dodaj linię oddzielającą
      pdf.line(20, 65, 190, 65);

      // Dodaj obrazek z czynnościami
      pdf.addImage(canvas, 'PNG', 0, 70, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      // Dodaj kolejne strony jeśli potrzeba
      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(canvas, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      // Zapisz PDF
      const fileName = `czynnosci_${dateParam}_${pracownikParam || 'wszyscy'}.pdf`;
      pdf.save(fileName);

      // Wyczyść canvas z pamięci
      canvas.remove();

      toast({
        title: "PDF wygenerowany",
        description: "Plik PDF został pobrany pomyślnie",
      });
    } catch (error) {
      console.error('Błąd podczas generowania PDF:', error);
      toast({
        title: "Błąd generowania PDF",
        description: "Nie udało się wygenerować pliku PDF",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 sm:gap-0">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Dziennik czynności</h1>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          {isAdmin && pracownicy && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2">
              <div className="flex items-center space-x-2">
                <Users className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium text-slate-700">Pracownik:</span>
              </div>
              <Select value={selectedPracownikId} onValueChange={setSelectedPracownikId}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Wybierz pracownika" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Wszyscy pracownicy</SelectItem>
                  {pracownicy.map((pracownik) => (
                    <SelectItem key={pracownik.id} value={pracownik.id.toString()}>
                      {pracownik.imie} {pracownik.nazwisko}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedPracownikId !== debouncedPracownikId && (
                <div className="flex items-center space-x-1 text-sm text-blue-600">
                  <div className="w-2 h-2 bg-blue-600 rounded-full animate-pulse"></div>
                  <span>Ładowanie...</span>
                </div>
              )}
            </div>
          )}
          <div className="text-sm text-muted-foreground">
            Witaj, {user?.imie}! • {new Date().toLocaleDateString('pl-PL')}
          </div>
        </div>
      </div>
      
      {/* Debug info */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-800">Błąd: {error}</p>
          {error.includes('429') && (
            <div className="mt-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => reset()}
                className="text-red-700 border-red-300 hover:bg-red-100"
              >
                Spróbuj ponownie
              </Button>
            </div>
          )}
        </div>
      )}
      
      {loading && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <p className="text-blue-800">Ładowanie danych...</p>
          <p className="text-blue-600 text-sm mt-1">Pobieranie czynności z bazy danych</p>
        </div>
      )}

      {/* Szybkie akcje */}
      <div className="mb-4 sm:mb-6">
        <QuickActions 
          onActivityAdded={refresh} 
          hasStartWorkToday={hasStartWorkToday}
          existingEndWorkActivity={existingEndWorkActivity ? {
            id: existingEndWorkActivity.id,
            czas_koniec: existingEndWorkActivity.czas_koniec || ''
          } : null}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Dziennik - Journal */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-0">
              <CardTitle className="flex items-center space-x-2">
                <Activity className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="text-lg sm:text-xl">Dziennik czynności</span>
              </CardTitle>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "justify-start text-left font-normal w-full sm:w-auto",
                      !selectedDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {selectedDate ? format(selectedDate, "dd MMMM yyyy", { locale: pl }) : "Wybierz datę"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={(date) => date && setSelectedDate(date)}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
            <CardDescription className="text-sm">
              {isToday ? 'Dzisiejsze czynności' : `Czynności z ${format(selectedDate, "dd MMMM yyyy", { locale: pl })}`}
              {isAdmin && debouncedPracownikId !== 'all' && pracownicy && (
                <span className="block mt-1">
                  Pracownik: {pracownicy.find(p => p.id.toString() === debouncedPracownikId)?.imie} {pracownicy.find(p => p.id.toString() === debouncedPracownikId)?.nazwisko}
                </span>
              )}
              <span className="block mt-1 text-xs text-muted-foreground">
                Załadowano {dayActivities.length} czynności • Pokazano {sortedDayActivities.length} dla wybranej daty
                {sortedDayActivities.length === 0 && dayActivities.length > 0 && (
                  <span className="text-blue-600 font-medium"> • Brak czynności dla wybranej daty</span>
                )}
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isToday && (
              <div className="mb-4 sm:mb-6 p-3 sm:p-4 border-2 border-dashed border-primary/20 rounded-lg">
                <div className="text-center">
                  <Plus className="w-6 h-6 sm:w-8 sm:h-8 mx-auto mb-2 text-primary" />
                  <p className="text-sm text-muted-foreground mb-3">
                    Dodaj nową czynność na dziś
                  </p>
                  <Button asChild className="w-full sm:w-auto">
                    <Link to="/czynnosci/nowa">
                      Nowa czynność
                    </Link>
                  </Button>
                </div>
              </div>
            )}

            {/* Przycisk Pobierz PDF */}
            {sortedDayActivities.length > 0 && (
              <div className="mb-4 flex flex-col items-center space-y-2">
                <Button 
                  onClick={handleGeneratePDF}
                  variant="outline"
                  className="flex items-center space-x-2 bg-green-50 border-green-200 text-green-700 hover:bg-green-100"
                >
                  <Download className="w-4 h-4" />
                  <span>Pobierz PDF</span>
                </Button>
                <p className="text-xs text-muted-foreground text-center">
                  PDF zawiera wszystkie czynności z {format(selectedDate, "dd MMMM yyyy", { locale: pl })}
                  {isAdmin && debouncedPracownikId !== 'all' && pracownicy && (
                    <span> dla {pracownicy.find(p => p.id.toString() === debouncedPracownikId)?.imie} {pracownicy.find(p => p.id.toString() === debouncedPracownikId)?.nazwisko}</span>
                  )}
                  <br />
                  <span className="text-xs">Plik zostanie pobrany automatycznie</span>
                </p>
              </div>
            )}

            <InfiniteScroll
              onLoadMore={loadMore}
              hasMore={hasMoreForSelectedDate}
              loading={loading}
              className="space-y-3 sm:space-y-4"
            >
              <div ref={activitiesRef} className="bg-white p-4 rounded-lg">
                {sortedDayActivities.length > 0 ? (
                  sortedDayActivities.map((activity) => (
                  <div 
                    key={activity.id} 
                    className="flex items-start space-x-2 sm:space-x-3 p-2 sm:p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer"
                    onClick={() => handleCzynnoscClick(activity)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-2 mb-1 gap-1">
                        <Badge className={`${getActivityColor(activity.typ)} text-xs`}>
                          {activity.typ}
                        </Badge>
                        <div className="flex flex-wrap gap-1 sm:gap-2 text-xs sm:text-sm text-muted-foreground">
                          <span>{formatTime(activity.data_start)}</span>
                          {activity.czas_trwania && (
                            <>
                              <span className="hidden sm:inline">•</span>
                              <span>{formatDuration(activity.czas_trwania)}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <p className="text-sm font-medium text-slate-900">
                        {activity.opis}
                      </p>
                      <div className="flex flex-col gap-1 mt-1 text-xs text-muted-foreground">
                        {/* Pracownik */}
                        {activity.pracownik && (
                          <div className="flex items-center space-x-1">
                            <span className="font-medium">👤 {activity.pracownik.imie} {activity.pracownik.nazwisko}</span>
                          </div>
                        )}
                        
                        {/* Klient */}
                        {activity.klient && (
                          <div className="flex items-center space-x-1">
                            <User className="w-3 h-3" />
                            <span className="font-medium">{activity.klient.nazwa}</span>
                            <span className="hidden sm:inline">
                              {activity.klient.ulica && <span>, {activity.klient.ulica}</span>}
                              {activity.klient.kod_pocztowy && <span>, {activity.klient.kod_pocztowy}</span>}
                              {activity.klient.miasto && <span>, {activity.klient.miasto}</span>}
                            </span>
                            <span className="sm:hidden">
                              {activity.klient.miasto && <span>, {activity.klient.miasto}</span>}
                            </span>
                          </div>
                        )}
                        
                        {/* Kontakt klienta */}
                        {activity.klient && (activity.klient.email || activity.klient.telefon) && (
                          <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-2 text-xs gap-1">
                            {activity.klient.email && (
                              <span className="truncate">📧 {activity.klient.email}</span>
                            )}
                            {activity.klient.telefon && (
                              <span>📞 {activity.klient.telefon}</span>
                            )}
                          </div>
                        )}
                        
                        {/* Lokalizacja */}
                        {activity.lokalizacja && (
                          <div className="flex items-center space-x-1">
                            <MapPin className="w-3 h-3" />
                            <span className="truncate">{activity.lokalizacja}</span>
                          </div>
                        )}
                        
                        {/* Produkty */}
                        {activity.produkty && activity.produkty.length > 0 && (
                          <div className="flex flex-col bg-blue-50 p-2 rounded border-l-2 border-blue-300">
                            <span className="font-semibold text-blue-800 text-xs">📦 Produkty:</span>
                            <ul className="list-disc list-inside ml-2 text-xs">
                              {activity.produkty?.map((prod: { nazwa: string; ilosc: number; kategoria?: string; opis?: string }, idx: number) => (
                                <li key={idx} className="text-blue-700">
                                  {prod.nazwa} ({prod.ilosc} szt.)
                                  {prod.kategoria && <span className="text-blue-600 hidden sm:inline"> • {prod.kategoria}</span>}
                                  {prod.opis && <span className="text-blue-600 hidden sm:inline"> - {prod.opis}</span>}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        
                        {/* Miejsce na przyszłe produkty */}
                        {(!activity.produkty || activity.produkty.length === 0) && (
                          <div className="text-xs text-gray-400 italic">
                            📦 Brak przypisanych produktów
                          </div>
                        )}
                        
                        {/* Dodatkowe informacje */}
                        <div className="flex flex-wrap gap-1 sm:gap-2 mt-1 text-xs">
                          {activity.data_dnia && (
                            <span className="bg-gray-100 px-2 py-1 rounded">
                              📅 {new Date(activity.data_dnia).toLocaleDateString('pl-PL')}
                            </span>
                          )}
                          {activity.czas_start && (
                            <span className="bg-green-100 px-2 py-1 rounded text-green-800">
                              🟢 {new Date(activity.czas_start).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                          {activity.czas_koniec && (
                            <span className="bg-red-100 px-2 py-1 rounded text-red-800">
                              🔴 {new Date(activity.czas_koniec).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                          {activity.czas_trwania && (
                            <span className="bg-blue-100 px-2 py-1 rounded text-blue-800">
                              ⏱️ {Math.floor(activity.czas_trwania / 60)}h {activity.czas_trwania % 60}m
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                  </div>
                ))
              ) : (
                <div className="text-center text-muted-foreground py-6 sm:py-8">
                  <Clock className="w-8 h-8 sm:w-12 sm:h-12 mx-auto mb-3 sm:mb-4 opacity-50" />
                  <p className="text-sm sm:text-base">Brak czynności na {isToday ? 'dziś' : 'wybrany dzień'}</p>
                  {isToday && (
                    <Button asChild className="mt-3 sm:mt-4" variant="outline">
                      <Link to="/czynnosci/nowa">
                        Dodaj pierwszą czynność
                      </Link>
                    </Button>
                  )}
                </div>
              )}
              </div>
            </InfiniteScroll>
          </CardContent>
        </Card>

        {/* Ostatnie wizyty */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <User className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-lg sm:text-xl">Ostatnie wizyty</span>
            </CardTitle>
            <CardDescription className="text-sm">
              {isAdmin ? 'Najnowsze wizyty u klientów' : 'Twoje najnowsze wizyty u klientów'}
              {isAdmin && debouncedPracownikId !== 'all' && pracownicy && (
                <span className="block mt-1">
                  Pracownik: {pracownicy.find(p => p.id.toString() === debouncedPracownikId)?.imie} {pracownicy.find(p => p.id.toString() === debouncedPracownikId)?.nazwisko}
                </span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recentVisits.length > 0 ? (
              <div className="space-y-3 sm:space-y-4">
                {recentVisits.map((visit) => (
                  <div 
                    key={visit.id} 
                    className="flex items-start space-x-2 sm:space-x-3 p-2 sm:p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer"
                    onClick={() => handleCzynnoscClick(visit)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-2 mb-1 gap-1">
                        <span className="text-xs sm:text-sm text-muted-foreground">
                          {format(new Date(visit.data_start), "dd MMM", { locale: pl })} • {formatTime(visit.data_start)}
                        </span>
                        {visit.czas_trwania && (
                          <>
                            <span className="hidden sm:inline text-xs sm:text-sm text-muted-foreground">•</span>
                            <span className="text-xs sm:text-sm text-muted-foreground">{formatDuration(visit.czas_trwania)}</span>
                          </>
                        )}
                      </div>
                      <p className="text-sm font-medium text-slate-900">
                        {visit.opis}
                      </p>
                      <div className="flex flex-col gap-1 mt-1 text-xs text-muted-foreground">
                        {/* Pracownik */}
                        {visit.pracownik && (
                          <div className="flex items-center space-x-1">
                            <span className="font-medium">👤 {visit.pracownik.imie} {visit.pracownik.nazwisko}</span>
                          </div>
                        )}
                        
                        {/* Klient */}
                        {visit.klient && (
                          <div className="flex items-center space-x-1">
                            <User className="w-3 h-3" />
                            <span className="font-medium">{visit.klient.nazwa}</span>
                            <span className="hidden sm:inline">
                              {visit.klient.ulica && <span>, {visit.klient.ulica}</span>}
                              {visit.klient.kod_pocztowy && <span>, {visit.klient.kod_pocztowy}</span>}
                              {visit.klient.miasto && <span>, {visit.klient.miasto}</span>}
                            </span>
                            <span className="sm:hidden">
                              {visit.klient.miasto && <span>, {visit.klient.miasto}</span>}
                            </span>
                          </div>
                        )}
                        
                        {/* Kontakt klienta */}
                        {visit.klient && (visit.klient.email || visit.klient.telefon) && (
                          <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-2 text-xs gap-1">
                            {visit.klient.email && (
                              <span className="truncate">📧 {visit.klient.email}</span>
                            )}
                            {visit.klient.telefon && (
                              <span>📞 {visit.klient.telefon}</span>
                            )}
                          </div>
                        )}
                        
                        {/* Lokalizacja */}
                        {visit.lokalizacja && (
                          <div className="flex items-center space-x-1">
                            <MapPin className="w-3 h-3" />
                            <span className="truncate">{visit.lokalizacja}</span>
                          </div>
                        )}
                        
                        {/* Produkty */}
                        {visit.produkty && visit.produkty.length > 0 && (
                          <div className="flex flex-col bg-blue-50 p-2 rounded border-l-2 border-blue-300">
                            <span className="font-semibold text-blue-800 text-xs">📦 Produkty:</span>
                            <ul className="list-disc list-inside ml-2 text-xs">
                              {visit.produkty?.map((prod: { nazwa: string; ilosc: number; kategoria?: string; opis?: string }, idx: number) => (
                                <li key={idx} className="text-blue-700">
                                  {prod.nazwa} ({prod.ilosc} szt.)
                                  {prod.kategoria && <span className="text-blue-600 hidden sm:inline"> • {prod.kategoria}</span>}
                                  {prod.opis && <span className="text-blue-600 hidden sm:inline"> - {prod.opis}</span>}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        
                        {/* Miejsce na przyszłe produkty */}
                        {(!visit.produkty || visit.produkty.length === 0) && (
                          <div className="text-xs text-gray-400 italic">
                            📦 Brak przypisanych produktów
                          </div>
                        )}
                        
                        {/* Dodatkowe informacje */}
                        <div className="flex flex-wrap gap-1 sm:gap-2 mt-1 text-xs">
                          {visit.data_dnia && (
                            <span className="bg-gray-100 px-2 py-1 rounded">
                              📅 {new Date(visit.data_dnia).toLocaleDateString('pl-PL')}
                            </span>
                          )}
                          {visit.czas_start && (
                            <span className="bg-green-100 px-2 py-1 rounded text-green-800">
                              🟢 {new Date(visit.czas_start).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                          {visit.czas_koniec && (
                            <span className="bg-red-100 px-2 py-1 rounded text-red-800">
                              🔴 {new Date(visit.czas_koniec).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                          {visit.czas_trwania && (
                            <span className="bg-blue-100 px-2 py-1 rounded text-blue-800">
                              ⏱️ {Math.floor(visit.czas_trwania / 60)}h {visit.czas_trwania % 60}m
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center text-muted-foreground py-6 sm:py-8">
                <User className="w-8 h-8 sm:w-12 sm:h-12 mx-auto mb-3 sm:mb-4 opacity-50" />
                <p className="text-sm sm:text-base">Brak ostatnich wizyt</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal z szczegółami czynności */}
      <Dialog open={showDetailsModal} onOpenChange={setShowDetailsModal}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2">
              <FileText className="w-5 h-5" />
              <span>Szczegóły czynności</span>
            </DialogTitle>
          </DialogHeader>
          
          {selectedCzynnosc && (
            <div className="space-y-6">
              {/* Nagłówek z typem i czasem */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Badge className={`${getActivityColor(selectedCzynnosc.typ)}`}>
                    {selectedCzynnosc.typ}
                  </Badge>
                  <span className="text-sm text-muted-foreground">
                    {formatTime(selectedCzynnosc.data_start)}
                  </span>
                </div>
                
                {/* Przyciski akcji */}
                <div className="flex space-x-2">
                  {/* Przycisk Edytuj - sprawdź uprawnienia */}
                  {(() => {
                    // Nie pokazuj przycisku edycji dla czynności typu "Edycja"
                    if (selectedCzynnosc.typ_czynnosci === 'Edycja') {
                      return null;
                    }
                    
                    // Dla administratorów - mogą edytować wszystkie czynności (oprócz "Edycja")
                    if (isAdmin) {
                      return (
                        <Button size="sm" variant="outline" onClick={handleEditCzynnosc}>
                          <Edit className="w-4 h-4 mr-1" />
                          Edytuj
                        </Button>
                      );
                    }
                    
                    // Dla pracowników - tylko własne czynności
                    if (user?.id === selectedCzynnosc.pracownik_id) {
                      return (
                        <Button size="sm" variant="outline" onClick={handleEditCzynnosc}>
                          <Edit className="w-4 h-4 mr-1" />
                          Edytuj
                        </Button>
                      );
                    }
                    
                    return null;
                  })()}
                  
                  {/* Przycisk Usuń - sprawdź uprawnienia */}
                  {(() => {
                    // Dla czynności typu "Edycja" - tylko admin może usuwać
                    if (selectedCzynnosc.typ_czynnosci === 'Edycja') {
                      if (isAdmin) {
                        return (
                          <Button size="sm" variant="destructive" onClick={handleDeleteCzynnosc}>
                            <Trash2 className="w-4 h-4 mr-1" />
                            Usuń
                          </Button>
                        );
                      }
                      return null;
                    }
                    
                    // Dla administratorów - mogą usuwać wszystkie czynności
                    if (isAdmin) {
                      return (
                        <Button size="sm" variant="destructive" onClick={handleDeleteCzynnosc}>
                          <Trash2 className="w-4 h-4 mr-1" />
                          Usuń
                        </Button>
                      );
                    }
                    
                    // Dla pracowników - tylko własne czynności
                    if (user?.id === selectedCzynnosc.pracownik_id) {
                      return (
                        <Button size="sm" variant="destructive" onClick={handleDeleteCzynnosc}>
                          <Trash2 className="w-4 h-4 mr-1" />
                          Usuń
                        </Button>
                      );
                    }
                    
                    return null;
                  })()}
                </div>
              </div>

              <Separator />

              {/* Komunikat dla czynności typu "Edycja" */}
              {selectedCzynnosc.typ_czynnosci === 'Edycja' && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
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

              {/* Opis czynności */}
              {selectedCzynnosc.opis && (
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2">Opis</h3>
                  <p className="text-slate-700 bg-slate-50 p-3 rounded-lg">
                    {selectedCzynnosc.opis}
                  </p>
                </div>
              )}

              {/* Informacje o pracowniku */}
              {selectedCzynnosc.pracownik && (
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2 flex items-center">
                    <User className="w-4 h-4 mr-2" />
                    Pracownik
                  </h3>
                  <div className="bg-slate-50 p-3 rounded-lg">
                    <p className="font-medium">{selectedCzynnosc.pracownik.imie} {selectedCzynnosc.pracownik.nazwisko}</p>
                    {selectedCzynnosc.pracownik.email && (
                      <p className="text-sm text-slate-600">📧 {selectedCzynnosc.pracownik.email}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Informacje o kliencie */}
              {selectedCzynnosc.klient && (
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2 flex items-center">
                    <User className="w-4 h-4 mr-2" />
                    Klient
                  </h3>
                  <div className="bg-slate-50 p-3 rounded-lg">
                    <p className="font-medium">{selectedCzynnosc.klient.nazwa}</p>
                    {selectedCzynnosc.klient.ulica && (
                      <p className="text-sm text-slate-600">
                        <MapPin className="w-3 h-3 inline mr-1" />
                        {selectedCzynnosc.klient.ulica}, {selectedCzynnosc.klient.kod_pocztowy} {selectedCzynnosc.klient.miasto}
                      </p>
                    )}
                    {selectedCzynnosc.klient.email && (
                      <p className="text-sm text-slate-600">📧 {selectedCzynnosc.klient.email}</p>
                    )}
                    {selectedCzynnosc.klient.telefon && (
                      <p className="text-sm text-slate-600">📞 {selectedCzynnosc.klient.telefon}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Czasy */}
              <div>
                <h3 className="font-semibold text-slate-900 mb-2 flex items-center">
                  <Clock className="w-4 h-4 mr-2" />
                  Czasy
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {selectedCzynnosc.czas_start && (
                    <div className="bg-green-50 p-3 rounded-lg border border-green-200">
                      <p className="text-sm font-medium text-green-800">🟢 Rozpoczęcie</p>
                      <p className="text-green-700">
                        {new Date(selectedCzynnosc.czas_start).toLocaleString('pl-PL')}
                      </p>
                    </div>
                  )}
                  {selectedCzynnosc.czas_koniec && (
                    <div className="bg-red-50 p-3 rounded-lg border border-red-200">
                      <p className="text-sm font-medium text-red-800">🔴 Zakończenie</p>
                      <p className="text-red-700">
                        {new Date(selectedCzynnosc.czas_koniec).toLocaleString('pl-PL')}
                      </p>
                    </div>
                  )}
                </div>
                {selectedCzynnosc.czas_trwania && (
                  <div className="mt-3 bg-blue-50 p-3 rounded-lg border border-blue-200">
                    <p className="text-sm font-medium text-blue-800">⏱️ Czas trwania</p>
                    <p className="text-blue-700">{formatDuration(selectedCzynnosc.czas_trwania)}</p>
                  </div>
                )}
              </div>

              {/* Produkty */}
              {selectedCzynnosc.produkty && selectedCzynnosc.produkty.length > 0 && (
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2 flex items-center">
                    <Package className="w-4 h-4 mr-2" />
                    Produkty ({selectedCzynnosc.produkty.length})
                  </h3>
                  <div className="space-y-2">
                    {selectedCzynnosc.produkty.map((produkt: any, index: number) => (
                      <div key={index} className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-medium text-blue-900">{produkt.nazwa}</p>
                            <p className="text-sm text-blue-700">Ilość: {produkt.ilosc} szt.</p>
                            {produkt.kategoria && (
                              <p className="text-sm text-blue-600">Kategoria: {produkt.kategoria}</p>
                            )}
                            {produkt.opis && (
                              <p className="text-sm text-blue-600 mt-1">{produkt.opis}</p>
                            )}
                          </div>
                          {produkt.cena && (
                            <p className="text-sm font-medium text-blue-900">
                              {produkt.cena.toLocaleString('pl-PL')} zł
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Lokalizacja */}
              {selectedCzynnosc.lokalizacja && (
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2 flex items-center">
                    <MapPin className="w-4 h-4 mr-2" />
                    Lokalizacja
                  </h3>
                  <div className="bg-slate-50 p-3 rounded-lg">
                    <p className="text-slate-700">{selectedCzynnosc.lokalizacja}</p>
                  </div>
                </div>
              )}

              {/* Data utworzenia */}
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">Informacje systemowe</h3>
                <div className="bg-slate-50 p-3 rounded-lg">
                  <p className="text-sm text-slate-600">
                    <span className="font-medium">Data utworzenia:</span> {selectedCzynnosc.data_dnia && new Date(selectedCzynnosc.data_dnia).toLocaleDateString('pl-PL')}
                  </p>
                  <p className="text-sm text-slate-600">
                    <span className="font-medium">ID czynności:</span> {selectedCzynnosc.id}
                  </p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

const Czynnosci: React.FC = () => {
  return (
    <Routes>
      <Route index element={<CzynnosciList />} />
      <Route path="nowa" element={<CzynnoscForm />} />
      <Route path="edytuj/:id" element={<EditCzynnoscForm />} />
    </Routes>
  );
};

export default Czynnosci;
