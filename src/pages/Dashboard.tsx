import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BarChart3, Users, Package, Activity, Plus } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Link } from 'react-router-dom';
import { useDashboard } from '@/hooks/useDashboard';
import { DashboardStats } from '@/components/dashboard/DashboardStats';
import { RecentActivities } from '@/components/dashboard/RecentActivities';

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { data: stats, loading } = useDashboard();

  const quickActions = [
    {
      title: 'Nowa wizyta',
      description: 'Zaplanuj wizytę u klienta',
      icon: Users,
      href: '/czynnosci/nowa',
      color: 'bg-blue-500 hover:bg-blue-600'
    },
    {
      title: 'Dodaj klienta',
      description: 'Dodaj nowego klienta do systemu',
      icon: Plus,
      href: '/klienci/nowy',
      color: 'bg-green-500 hover:bg-green-600'
    },
    {
      title: 'Przeglądaj produkty',
      description: 'Zobacz dostępne produkty',
      icon: Package,
      href: '/produkty',
      color: 'bg-purple-500 hover:bg-purple-600'
    },
    {
      title: 'Wszystkie czynności',
      description: 'Zobacz historię czynności',
      icon: Activity,
      href: '/',
      color: 'bg-orange-500 hover:bg-orange-600'
    }
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-0">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Dashboard</h1>
        <div className="text-sm text-muted-foreground">
          Witaj, {user?.imie}! • {new Date().toLocaleDateString('pl-PL')}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <Card key={action.title} className="hover:shadow-lg transition-shadow">
              <CardHeader className="pb-3">
                <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-lg ${action.color} flex items-center justify-center mb-3 sm:mb-4`}>
                  <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </div>
                <CardTitle className="text-base sm:text-lg">{action.title}</CardTitle>
                <CardDescription className="text-sm">{action.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild className="w-full text-sm">
                  <Link to={action.href}>
                    Przejdź
                  </Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <DashboardStats />
      <RecentActivities />
    </div>
  );
};

export default Dashboard;
