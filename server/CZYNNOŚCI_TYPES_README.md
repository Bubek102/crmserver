# Nowe Typy Czynności - Dokumentacja

## Opis
Dodano trzy nowe typy czynności do systemu ScanVet:
- **Start pracy** - oznaczenie rozpoczęcia dnia pracy
- **Koniec pracy** - oznaczenie zakończenia dnia pracy  
- **Praca niewiązana** - czynności biurowe i administracyjne

## Typy Czynności

### 1. Start pracy
- **Opis**: Oznaczenie rozpoczęcia dnia pracy
- **Kolor**: Zielony (emerald)
- **Ikona**: ▶️ (Play)
- **Klient**: Nie wymagany
- **Produkty**: Nie wymagane
- **Użycie**: Szybkie oznaczenie rozpoczęcia pracy

### 2. Koniec pracy
- **Opis**: Oznaczenie zakończenia dnia pracy
- **Kolor**: Czerwony (red)
- **Ikona**: ⏹️ (Square)
- **Klient**: Nie wymagany
- **Produkty**: Nie wymagane
- **Użycie**: Szybkie oznaczenie zakończenia pracy

### 3. Praca niewiązana
- **Opis**: Czynności biurowe, administracyjne, dokumentacja
- **Kolor**: Szary (gray)
- **Ikona**: 📄 (File)
- **Klient**: Opcjonalny
- **Produkty**: Opcjonalne
- **Użycie**: Prace biurowe, przygotowanie dokumentacji, szkolenia wewnętrzne

## Istniejące Typy

### 4. Wizyta
- **Opis**: Wizyty u klientów, prezentacje, serwis
- **Kolor**: Niebieski (blue)
- **Klient**: Wymagany
- **Produkty**: Opcjonalne (automatycznie tworzy zamówienie)

### 5. Trasa
- **Opis**: Podróże między klientami, transport
- **Kolor**: Zielony (green)
- **Klient**: Opcjonalny
- **Produkty**: Nie wymagane

### 6. Magazyn
- **Opis**: Prace magazynowe, inwentaryzacja
- **Kolor**: Pomarańczowy (orange)
- **Klient**: Nie wymagany
- **Produkty**: Opcjonalne

### 7. Szkolenie
- **Opis**: Szkolenia, kursy, rozwój kompetencji
- **Kolor**: Fioletowy (purple)
- **Klient**: Nie wymagany
- **Produkty**: Nie wymagane

## Instalacja

### 1. Uruchom migrację bazy danych
```bash
cd server
npm run migrate-czynnosci
```

### 2. Sprawdź czy migracja się powiodła
```bash
# Sprawdź w bazie danych
psql -d scanvet -c "SELECT DISTINCT typ_czynnosci FROM czynnosc ORDER BY typ_czynnosci;"
```

## Użycie w Aplikacji

### Szybkie Akcje
Na stronie Czynności dodano komponent "Szybkie akcje" z przyciskami:
- **Start pracy** - szybkie oznaczenie rozpoczęcia dnia
- **Koniec pracy** - szybkie oznaczenie zakończenia dnia

### Formularz Czynności
W formularzu dodawania/edycji czynności dostępne są wszystkie 7 typów w rozwijanej liście.

### Kolory i Ikony
Każdy typ ma przypisany kolor i ikonę dla łatwej identyfikacji w interfejsie.

## API

### Endpoint: POST /api/czynnosci
Akceptuje nowe typy czynności w polu `typ_czynnosci`:
```json
{
  "id_pracownika": 1,
  "typ_czynnosci": "Start pracy",
  "notatka": "Rozpoczęcie dnia pracy",
  "czas_start": "2024-01-15T08:00:00",
  "data_dnia": "2024-01-15"
}
```

### Endpoint: GET /api/czynnosci
Zwraca czynności z nowymi typami w polu `typ_czynnosci`.

## Baza Danych

### Tabela: czynnosc
Pole `typ_czynnosci` akceptuje nowe wartości:
- 'Start pracy'
- 'Koniec pracy' 
- 'Praca niewiązana'

### Migracja
Plik: `server/migrations/add_new_czynnosci_types.sql`
- Dodaje komentarz do kolumny opisujący wszystkie typy
- Sprawdza czy typy już istnieją

## Frontend

### TypeScript
Zaktualizowano typ `TypCzynnosci` w `src/types/index.ts`:
```typescript
export type TypCzynnosci = 'Wizyta' | 'Trasa' | 'Magazyn' | 'Szkolenie' | 'Start pracy' | 'Koniec pracy' | 'Praca niewiązana';
```

### Komponenty
- `CzynnoscForm.tsx` - dodano nowe opcje w Select
- `EditCzynnoscForm.tsx` - dodano nowe opcje w Select
- `QuickActions.tsx` - nowy komponent do szybkich akcji
- `Czynnosci.tsx` - dodano komponent QuickActions
- `RecentActivities.tsx` - dodano kolory dla nowych typów

### Kolory
- Start pracy: `bg-emerald-100 text-emerald-800`
- Koniec pracy: `bg-red-100 text-red-800`
- Praca niewiązana: `bg-gray-100 text-gray-800`

## Testowanie

### 1. Test migracji
```bash
cd server
npm run migrate-czynnosci
```

### 2. Test szybkich akcji
1. Przejdź do strony Czynności
2. Kliknij "Start pracy"
3. Sprawdź czy czynność została dodana
4. Kliknij "Koniec pracy"
5. Sprawdź czy czynność została dodana

### 3. Test formularza
1. Przejdź do "Dodaj czynność"
2. Sprawdź czy nowe typy są dostępne w rozwijanej liście
3. Utwórz czynność z nowym typem
4. Sprawdź czy została zapisana poprawnie

## Rozwiązywanie Problemów

### Błąd: "Typ nie jest obsługiwany"
- Sprawdź czy migracja została uruchomiona
- Sprawdź czy frontend został przebudowany
- Sprawdź czy serwer został zrestartowany

### Błąd: "Nieprawidłowy typ w bazie danych"
- Sprawdź czy pole `typ_czynnosci` akceptuje nowe wartości
- Sprawdź czy nie ma ograniczeń w bazie danych

### Błąd: "Komponent nie renderuje się"
- Sprawdź czy importy są poprawne
- Sprawdź czy TypeScript nie zgłasza błędów
- Sprawdź czy wszystkie zależności są zainstalowane

## Przyszłe Rozszerzenia

### Możliwe dodatki:
1. **Automatyczne wykrywanie** - automatyczne oznaczenie start/koniec pracy
2. **Raporty czasowe** - analiza czasu pracy na podstawie start/koniec
3. **Powiadomienia** - przypomnienia o rozpoczęciu/zakończeniu pracy
4. **Integracja z kalendarzem** - synchronizacja z kalendarzem pracownika
5. **Szablony** - predefiniowane notatki dla różnych typów czynności 