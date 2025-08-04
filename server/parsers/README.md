# System Parserów CSV

Ten system umożliwia automatyczne parsowanie plików CSV z różnymi formatami danych GPS. System automatycznie wybiera odpowiedni parser na podstawie zawartości pliku.

## Architektura

### ParserManager
Główna klasa zarządzająca parserami. Automatycznie próbuje każdy dostępny parser, aż znajdzie taki, który może obsłużyć dany format pliku.

### ParserV1
Standardowy parser dla plików CSV z punktami GPS w formacie:
- Nagłówki: `Zdarzenie, LAT, LON, Data, Czas, Okres (komentarz), Okolice, Przebieg (km), id`
- Współrzędne w formacie decimal (np. 51.280611, 22.580806)
- Data w formacie YYYY-MM-DD
- Separatory: przecinek (,) lub średnik (;)

### ParserV2
Parser dla plików CSV z tabelą zdarzeń GPS w formacie:
- Nagłówki: `Zdarzenie, Data, Godzina, Okres/komentarz, Sgeo, Dgeo, Okolice, Paliwo (%), Przebieg (km)`
- Współrzędne w formacie N/E (np. N 51°16'51',2, E 22°34'50',9)
- Data w formacie DD.MM.YYYY
- Automatyczna konwersja współrzędnych do formatu decimal
- Automatyczna konwersja daty do formatu YYYY-MM-DD

## API Endpoints

### GET /api/parsers
Zwraca listę dostępnych parserów z opisami i obsługiwanymi formatami.

### POST /api/parse-csv
Parsuje plik CSV używając automatycznie wybranego parsera.

**Response (sukces):**
```json
{
  "success": true,
  "parser": "ParserV1",
  "validRows": [...],
  "invalidRows": [...],
  "summary": {
    "totalRows": 10,
    "validRows": 8,
    "invalidRows": 2,
    "dateRange": { "minDate": "2025-07-01", "maxDate": "2025-07-01" },
    "pojazdId": "54E7"
  }
}
```

**Response (błąd):**
```json
{
  "success": false,
  "error": "Żaden dostępny parser nie obsłużył tego formatu pliku CSV",
  "details": "Nieznany błąd",
  "triedParsers": ["ParserV1", "ParserV2"]
}
```

## Dodawanie nowego parsera

1. Stwórz nową klasę parsera w katalogu `parsers/`
2. Zaimplementuj wymagane metody:
   - `getName()` - nazwa parsera
   - `getDescription()` - opis parsera
   - `getSupportedFormats()` - lista obsługiwanych formatów
   - `canParse(fileContent)` - sprawdzenie czy parser może obsłużyć plik
   - `parse(fileContent)` - parsowanie pliku

3. Dodaj parser do `ParserManager` w pliku `parsers/index.js`

### Przykład nowego parsera:

```javascript
class ParserV3 {
  getName() {
    return 'ParserV3';
  }

  getDescription() {
    return 'Parser dla nowego formatu CSV';
  }

  getSupportedFormats() {
    return ['Format opis...'];
  }

  canParse(fileContent) {
    // Logika sprawdzania czy parser może obsłużyć plik
    return true/false;
  }

  async parse(fileContent) {
    // Logika parsowania
    return {
      validRows: [...],
      invalidRows: [...],
      summary: {...}
    };
  }
}
```

## Testowanie

W katalogu głównym znajdują się pliki testowe:
- `test_parser_v1.csv` - przykład pliku dla ParserV1
- `test_parser_v2.csv` - przykład pliku dla ParserV2

## Korzyści systemu

1. **Modularność** - każdy parser jest niezależny
2. **Rozszerzalność** - łatwe dodawanie nowych parserów
3. **Automatyczna detekcja** - system sam wybiera odpowiedni parser
4. **Ochrona istniejącej logiki** - ParserV1 zachowuje obecną funkcjonalność
5. **Przejrzystość** - użytkownik widzi który parser został użyty 