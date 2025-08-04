import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useDashboard } from '@/hooks/useDashboard';
import { Activity, Calendar, Users, Package } from 'lucide-react';

export const DashboardStats: React.FC = () => {
  const { data: stats, loading } = useDashboard();

  if (loading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-6 sm:mb-8">
        {[...Array(4)].map((_, i) => (
          <Card key={i} className="animate-pulse">
            <CardContent className="p-4 sm:p-6">
              <div className="h-6 sm:h-8 bg-slate-200 rounded mb-2"></div>
              <div className="h-4 sm:h-6 bg-slate-200 rounded"></div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-6 sm:mb-8">
      <Card className="hover:shadow-md transition-shadow">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
            Wizyty dzisiaj
          </CardTitle>
          <Activity className="h-3 w-3 sm:h-4 sm:w-4 text-blue-600" />
        </CardHeader>
        <CardContent>
          <div className="text-xl sm:text-2xl font-bold text-slate-900">
            {stats?.ilosc_wizyt || 0}
          </div>
          <p className="text-xs text-muted-foreground">
            czynności zakończonych
          </p>
        </CardContent>
      </Card>

      <Card className="hover:shadow-md transition-shadow">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
            Wizyty w tygodniu
          </CardTitle>
          <Calendar className="h-3 w-3 sm:h-4 sm:w-4 text-green-600" />
        </CardHeader>
        <CardContent>
          <div className="text-xl sm:text-2xl font-bold text-slate-900">
            {stats?.wizyty_tydzien || 0}
          </div>
          <p className="text-xs text-muted-foreground">
            ostatnie 7 dni
          </p>
        </CardContent>
      </Card>

      <Card className="hover:shadow-md transition-shadow">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
            Klienci w tygodniu
          </CardTitle>
          <Users className="h-3 w-3 sm:h-4 sm:w-4 text-purple-600" />
        </CardHeader>
        <CardContent>
          <div className="text-xl sm:text-2xl font-bold text-slate-900">
            {stats?.klienci_tydzien || 0}
          </div>
          <p className="text-xs text-muted-foreground">
            unikalni klienci
          </p>
        </CardContent>
      </Card>

      <Card className="hover:shadow-md transition-shadow">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
            Produkty sprzedane
          </CardTitle>
          <Package className="h-3 w-3 sm:h-4 sm:w-4 text-orange-600" />
        </CardHeader>
        <CardContent>
          <div className="text-xl sm:text-2xl font-bold text-slate-900">
            {stats?.produkty_sprzedane_tydzien || 0}
          </div>
          <p className="text-xs text-muted-foreground">
            w tygodniu
          </p>
        </CardContent>
      </Card>
    </div>
  );
};
