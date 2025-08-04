import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/hooks/useAuth';
import { Play, Square, Clock } from 'lucide-react';
import { toast } from 'sonner';

interface QuickActionsProps {
  onActivityAdded?: () => void | Promise<void>;
  hasStartWorkToday?: boolean;
  existingEndWorkActivity?: { id: number; czas_koniec: string } | null;
}

export const QuickActions: React.FC<QuickActionsProps> = ({ onActivityAdded, hasStartWorkToday = false, existingEndWorkActivity = null }) => {
  const [isLoading, setIsLoading] = useState(false);
  const { post } = useApi('/api/czynnosci');
  const { user } = useAuth();

  const createQuickActivity = async (typ: 'Start pracy' | 'Koniec pracy') => {
    if (!user?.id) {
      toast.error('Błąd: Brak danych użytkownika');
      return;
    }

    setIsLoading(true);
    try {
      const now = new Date();
      const currentDateTime = now.toISOString();
      const currentDate = now.toISOString().slice(0, 10);

      if (typ === 'Koniec pracy' && existingEndWorkActivity) {
        // Aktualizuj istniejącą czynność "Koniec pracy" z autoryzacją
        const token = localStorage.getItem('auth_token');
        if (!token) {
          toast.error('Błąd: Brak tokena autoryzacyjnego');
          return;
        }

        const updateData = {
          czas_koniec: currentDateTime,
          notatka: 'Koniec pracy (zaktualizowano)',
          typ_czynnosci: 'Koniec pracy',
          id_klienta: null,
          czas_start: existingEndWorkActivity.czas_koniec // zachowaj oryginalny czas start
        };

        const response = await fetch(`/api/czynnosc/${existingEndWorkActivity.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(updateData)
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        toast.success('✅ Zaktualizowano godzinę końca pracy');
      } else {
        // Dodaj nową czynność
        const dataToSubmit = {
          id_pracownika: user.id,
          id_klienta: null,
          czas_start: currentDateTime,
          czas_koniec: typ === 'Start pracy' ? null : currentDateTime,
          typ_czynnosci: typ,
          notatka: typ === 'Start pracy' ? 'Start pracy' : 'Koniec pracy',
          data_dnia: currentDate,
          produkty: []
        };

        await post(dataToSubmit);
        
        toast.success(
          typ === 'Start pracy' 
            ? '✅ Rozpoczęto dzień pracy' 
            : '✅ Zakończono dzień pracy'
        );
      }
      
      // Wywołaj callback do odświeżenia listy z opóźnieniem
      if (onActivityAdded) {
        setTimeout(async () => {
          await onActivityAdded();
        }, 500); // Zmniejszamy z 1000ms do 500ms opóźnienia
      }
    } catch (error) {
      console.error('Błąd podczas tworzenia/aktualizacji czynności:', error);
      toast.error('❌ Błąd podczas zapisywania czynności');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
          <span className="text-lg sm:text-xl">Szybkie akcje</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 sm:space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <Button
            onClick={() => createQuickActivity('Start pracy')}
            disabled={isLoading || hasStartWorkToday}
            className={`h-12 sm:h-10 ${
              hasStartWorkToday 
                ? 'bg-gray-400 text-gray-600 cursor-not-allowed' 
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            <Play className="h-4 w-4 mr-2" />
            <span className="text-sm sm:text-base">
              {hasStartWorkToday ? 'Start pracy (już dodano)' : 'Start pracy'}
            </span>
          </Button>
          
          <Button
            onClick={() => createQuickActivity('Koniec pracy')}
            disabled={isLoading}
            variant="destructive"
            className="h-12 sm:h-10"
          >
            <Square className="h-4 w-4 mr-2" />
            <span className="text-sm sm:text-base">
              {existingEndWorkActivity ? 'Aktualizuj koniec pracy' : 'Koniec pracy'}
            </span>
          </Button>
        </div>
        
        <p className="text-xs sm:text-sm text-muted-foreground">
          {hasStartWorkToday 
            ? existingEndWorkActivity
              ? 'Start pracy został już dodany na dzisiaj. Możesz zaktualizować godzinę końca pracy.'
              : 'Start pracy został już dodany na dzisiaj. Możesz dodać koniec pracy lub inne czynności.'
            : 'Kliknij przycisk, aby szybko oznaczyć początek lub koniec dnia pracy.'
          }
        </p>
      </CardContent>
    </Card>
  );
}; 