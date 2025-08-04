import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useCzynnosci } from '@/hooks/useCzynnosci';
import { Czynnosc } from '@/types';
import { Clock, MapPin, User } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useApiCore } from '@/hooks/useApiCore';

interface CzynnoscResponse {
  data: Czynnosc[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
}

export const RecentActivities: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.rola === 'ADMIN';
  const idPracownika = user?.id;
  const endpoint = isAdmin ? '/czynnosci' : `/czynnosci?id_pracownika=${idPracownika}`;
  const { data: activities, loading } = useApiCore<CzynnoscResponse>(endpoint, null, [endpoint]);

  const getActivityColor = (typ_czynnosci: string) => {
    switch (typ_czynnosci) {
      case 'Wizyta': return 'bg-blue-100 text-blue-800';
      case 'Trasa': return 'bg-green-100 text-green-800';
      case 'Magazyn': return 'bg-orange-100 text-orange-800';
      case 'Szkolenie': return 'bg-purple-100 text-purple-800';
      case 'Start pracy': return 'bg-emerald-100 text-emerald-800';
      case 'Koniec pracy': return 'bg-red-100 text-red-800';
      case 'Praca niewiązana': return 'bg-gray-100 text-gray-800';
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

  // Pobierz tylko ostatnie 20 czynności
  const recentActivities = (activities?.data as (Czynnosc & { 
    produkty?: Array<{ nazwa: string; ilosc: number; kategoria?: string; opis?: string }>;
    created_at?: string;
    updated_at?: string;
  })[] | undefined)?.slice(0, 20) || [];

  return (
    <Card className="col-span-1 lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
          <span className="text-lg sm:text-xl">Ostatnie czynności</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3 sm:space-y-4">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="h-4 bg-slate-200 rounded mb-2"></div>
                <div className="h-3 bg-slate-200 rounded w-3/4"></div>
              </div>
            ))}
          </div>
        ) : recentActivities.length > 0 ? (
          <div className="space-y-3 sm:space-y-4">
            {recentActivities.map((activity) => (
              <div key={activity.id} className="flex items-start space-x-2 sm:space-x-3 p-2 sm:p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-2 mb-1 gap-1">
                    <Badge className={`${getActivityColor(activity.typ_czynnosci || activity.typ)} text-xs`}>
                      {activity.typ_czynnosci || activity.typ}
                    </Badge>
                    <div className="flex flex-wrap gap-1 sm:gap-2 text-xs sm:text-sm text-muted-foreground">
                      <span>{formatTime(activity.czas_start || activity.data_start)}</span>
                      {activity.czas_trwania && (
                        <>
                          <span className="hidden sm:inline">•</span>
                          <span>{formatDuration(activity.czas_trwania)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {activity.notatka || activity.opis}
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
                      {activity.created_at && (
                        <span className="bg-gray-100 px-2 py-1 rounded hidden sm:inline">
                          🕒 {new Date(activity.created_at).toLocaleString('pl-PL')}
                        </span>
                      )}
                      {activity.updated_at && (
                        <span className="bg-gray-100 px-2 py-1 rounded hidden sm:inline">
                          🔄 {new Date(activity.updated_at).toLocaleString('pl-PL')}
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
            <Clock className="w-8 h-8 sm:w-12 sm:h-12 mx-auto mb-3 sm:mb-4 opacity-50" />
            <p className="text-sm sm:text-base">Brak ostatnich czynności</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
