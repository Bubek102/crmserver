const { parse } = require('csv-parse');

class ParserV2 {
  getName() {
    return 'ParserV2';
  }

  getDescription() {
    return 'Parser dla plików CSV z tabelą zdarzeń GPS - format z nagłówkami: Zdarzenie, Data, Godzina, Okres/komentarz, Sgeo, Dgeo, Okolice, Paliwo (%), Przebieg (km)';
  }

  getSupportedFormats() {
    return [
      'CSV z nagłówkami: Zdarzenie, Data, Godzina, Okres/komentarz, Sgeo, Dgeo, Okolice, Paliwo (%), Przebieg (km)',
      'Separatory: przecinek (,) lub średnik (;)',
      'Kodowanie: UTF-8, Windows-1250',
      'Format z tabeli zdarzeń GPS'
    ];
  }

  /**
   * Sprawdza czy plik może być obsłużony przez ten parser
   */
  canParse(fileContent) {
    // Sprawdź czy zawiera wymagane nagłówki dla nowego formatu
    const requiredHeaders = ['Zdarzenie', 'Data', 'Godzina', 'Okres/komentarz', 'Sgeo', 'Dgeo', 'Okolice', 'Paliwo (%)', 'Przebieg (km)'];
    
    // Pobierz więcej linii do analizy (może być tytuł i puste wiersze na początku)
    const lines = fileContent.split('\n').slice(0, 10);
    
    for (const line of lines) {
      if (!line.trim()) continue;
      
      // Sprawdź różne separatory
      const separators = [';', ','];
      
      for (const separator of separators) {
        const headers = line.split(separator).map(h => h.trim().replace(/^["']|["']$/g, ''));
        
        // Sprawdź czy większość wymaganych nagłówków jest obecna
        const foundHeaders = requiredHeaders.filter(req => 
          headers.some(h => h.replace(/\s/g, '').toLowerCase() === req.replace(/\s/g, '').toLowerCase())
        );
        
        if (foundHeaders.length >= 6) {
          return true;
        }
      }
    }
    
    return false;
  }

  /**
   * Parsuje plik CSV
   */
  async parse(fileContent) {
    // Sprawdź czy parser może obsłużyć ten plik
    if (!this.canParse(fileContent)) {
      throw new Error('Format pliku nie jest obsługiwany przez ParserV2');
    }

    return new Promise((resolve, reject) => {
      // Usuwanie BOM i normalizacja końców linii
      fileContent = fileContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

      // Automatyczne wykrywanie separatora
      let separator = fileContent.includes(';') ? ';' : ',';

      // Parsowanie CSV
      parse(fileContent, { 
        delimiter: separator, 
        relax_column_count: true, 
        trim: true, 
        skip_empty_lines: true,
        quote: '"',
        escape: '"'
      }, (err, records) => {
        if (err) {
          return reject(new Error(`Błąd czytania CSV: ${err.message}`));
        }

        try {
          const result = this.processRecords(records, fileContent);
          resolve(result);
        } catch (error) {
          reject(error);
        }
      });
    });
  }

  /**
   * Konwertuje współrzędne geograficzne z formatu N/E na decimal
   */
  convertCoordinates(sgeo, dgeo) {
    try {
      // Usuń cudzysłowy i spacje
      const cleanSgeo = sgeo.trim().replace(/^["']|["']$/g, '');
      const cleanDgeo = dgeo.trim().replace(/^["']|["']$/g, '');
      
      // Przykład: N 51°16'51',2 -> 51.280611
      // Przykład: E 22°34'50',9 -> 22.580806
      // Możliwe formaty: N 51°16'51", N 51°16'51.2, N 51°16'51,2
      
      // Bardziej elastyczny regex - poprawiony żeby przechwytywał część dziesiętną
      // Format: N 51°13'01',6 -> dopasowuje: 51, 13, 01, 6
      const latMatch = cleanSgeo.match(/N\s*(\d+)°(\d+)'(\d+)'?,(\d+)/);
      const lonMatch = cleanDgeo.match(/E\s*(\d+)°(\d+)'(\d+)'?,(\d+)/);
      
      if (latMatch && lonMatch) {
        const latDegrees = parseInt(latMatch[1]);
        const latMinutes = parseInt(latMatch[2]);
        const latSeconds = parseInt(latMatch[3]) + (parseInt(latMatch[4] || '0') / 10);
        
        const lonDegrees = parseInt(lonMatch[1]);
        const lonMinutes = parseInt(lonMatch[2]);
        const lonSeconds = parseInt(lonMatch[3]) + (parseInt(lonMatch[4] || '0') / 10);
        
        const lat = latDegrees + (latMinutes / 60) + (latSeconds / 3600);
        const lon = lonDegrees + (lonMinutes / 60) + (lonSeconds / 3600);
        
        return { lat: lat.toFixed(6), lon: lon.toFixed(6) };
      }
      
      return { lat: '0', lon: '0' };
    } catch (error) {
      console.warn('❌ ParserV2: Błąd konwersji współrzędnych:', error);
      return { lat: '0', lon: '0' };
    }
  }

  /**
   * Konwertuje datę z formatu DD.MM.YYYY na YYYY-MM-DD
   */
  convertDate(dateStr) {
    try {
      // Usuń dodatkowe spacje i cudzysłowy
      const cleanDate = dateStr.trim().replace(/^["']|["']$/g, '');
      const parts = cleanDate.split('.');
      if (parts.length === 3) {
        return `${parts[2].trim()}-${parts[1].trim().padStart(2, '0')}-${parts[0].trim().padStart(2, '0')}`;
      }
      return cleanDate;
    } catch (error) {
      return dateStr;
    }
  }

  /**
   * Konwertuje czas z formatu HH.MM:SS na HH:MM:SS
   */
  convertTime(timeStr) {
    try {
      // Usuń dodatkowe spacje i cudzysłowy
      const cleanTime = timeStr.trim().replace(/^["']|["']$/g, '');
      
      // Sprawdź czy format to HH.MM:SS (z opcjonalnymi spacjami na początku)
      const timeMatch = cleanTime.match(/^\s*(\d{2})\.(\d{2}):(\d{2})$/);
      if (timeMatch) {
        return `${timeMatch[1]}:${timeMatch[2]}:${timeMatch[3]}`;
      }
      
      // Jeśli już jest w formacie HH:MM:SS, zwróć bez zmian
      return cleanTime;
    } catch (error) {
      return timeStr;
    }
  }

  /**
   * Generuje unikalny ID pojazdu na podstawie zawartości pliku
   */
  generateVehicleId(fileContent) {
    // Spróbuj wyciągnąć ID z tytułu pliku (np. "Lista zdarzeń dla !54E7 (54E7)")
    const titleMatch = fileContent.match(/Lista zdarzeń dla !(\w+)/);
    if (titleMatch) {
      return titleMatch[1];
    }
    
    // Jeśli nie ma tytułu, użyj hash z zawartości pliku
    let hash = 0;
    for (let i = 0; i < fileContent.length; i++) {
      const char = fileContent.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString().substring(0, 8);
  }

  /**
   * Przetwarza rekordy CSV
   */
  processRecords(records, fileContent) {
    // Oczekiwane nagłówki dla nowego formatu
    const requiredHeaders = ['Zdarzenie', 'Data', 'Godzina', 'Okres/komentarz', 'Sgeo', 'Dgeo', 'Okolice', 'Paliwo (%)', 'Przebieg (km)'];
    
    // Znajdź wiersz z nagłówkami (może być po tytule i pustych wierszach)
    let headerRowIndex = -1;
    let headerMap = {};
    
    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const headers = Object.values(row).map(h => (h || '').replace(/^[ \t"']+|[ \t"']+$/g, ''));
      
      // Sprawdź czy ten wiersz zawiera nagłówki
      const foundHeaders = requiredHeaders.filter(req => 
        headers.some(h => h.replace(/\s/g, '').toLowerCase() === req.replace(/\s/g, '').toLowerCase())
      );
      
      if (foundHeaders.length >= 6) {
        headerRowIndex = i;
        // Mapuj nagłówki
        headers.forEach((h, idx) => {
          const found = requiredHeaders.find(rh => rh.replace(/\s/g, '').toLowerCase() === h.replace(/\s/g, '').toLowerCase());
          if (found) headerMap[idx] = found;
        });
        break;
      }
    }
    
    if (headerRowIndex === -1) {
      throw new Error(`Brak wymaganych nagłówków w pliku CSV: ${requiredHeaders.join(', ')}`);
    }
    
    // Usuń wszystkie wiersze przed nagłówkami i sam wiersz z nagłówkami
    records = records.slice(headerRowIndex + 1);

    // Sprawdź, czy wszystkie wymagane nagłówki są obecne
    const missing = requiredHeaders.filter(rh => !Object.values(headerMap).includes(rh));
    if (missing.length > 0) {
      throw new Error(`Brak wymaganych nagłówków w pliku CSV: ${missing.join(', ')}`);
    }

    // Walidacja i przygotowanie danych
    const points = [];
    let minDate = null, maxDate = null;
    let invalidRows = [];
    let validRows = [];
    
    // Generuj ID pojazdu z całego pliku
    const vehicleId = this.generateVehicleId(fileContent);
    
    const requiredFields = ['Zdarzenie', 'Data', 'Godzina', 'Sgeo', 'Dgeo'];
    
    records.forEach((row, idx) => {
      // Mapuj klucze na oczekiwane nagłówki i czyść wartości
      const mappedRow = {};
      Object.keys(row).forEach(k => {
        if (headerMap[k]) {
          let val = (row[k] || '').toString()
            .replace(/^[\s\uFEFF\t]+|[\s\uFEFF\t]+$/g, '') // usuń spacje, BOM, tabulatory
            .replace(/^"+|"+$/g, '') // usuń cudzysłowy z początku/końca
            .replace(/""/g, '"') // zamień podwójne cudzysłowy na pojedyncze
            .replace(/[\x00-\x1F\x7F]/g, ''); // usuń znaki niedrukowalne
          mappedRow[headerMap[k]] = val;
        }
      });

      // Pomijaj wiersze, gdzie wszystkie wymagane pola są puste
      if (requiredFields.every(f => !mappedRow[f])) return;

      // Sprawdź wymagane pola
      const missingFields = requiredFields.filter(f => !mappedRow[f]);
      if (missingFields.length > 0) {
        invalidRows.push({ 
          line: idx + 2, 
          reason: 'Brak wymaganych danych', 
          missingFields,
          data: row,
          mapped: mappedRow
        });
        return;
      }

      // Konwertuj współrzędne
      const coords = this.convertCoordinates(mappedRow['Sgeo'], mappedRow['Dgeo']);
      
      // Konwertuj datę i czas
      const convertedDate = this.convertDate(mappedRow['Data']);
      const convertedTime = this.convertTime(mappedRow['Godzina']);
      
      // Przygotuj rekord w formacie kompatybilnym z bazą danych
      const processedRow = {
        'Zdarzenie': mappedRow['Zdarzenie'],
        'LAT': coords.lat,
        'LON': coords.lon,
        'Data': convertedDate,
        'Czas': convertedTime,
        'Okres (komentarz)': mappedRow['Okres/komentarz'] || '',
        'Okolice': mappedRow['Okolice'] || '',
        'Przebieg (km)': mappedRow['Przebieg (km)'] || '0',
        'id': vehicleId
      };

      if (convertedDate) {
        if (!minDate || convertedDate < minDate) minDate = convertedDate;
        if (!maxDate || convertedDate > maxDate) maxDate = convertedDate;
      }
      
      points.push(processedRow);
      validRows.push({ line: idx + 2, data: processedRow });
    });

    if (points.length === 0) {
      throw new Error('Brak poprawnych danych w pliku CSV');
    }

    return {
      validRows,
      invalidRows,
      summary: {
        totalRows: records.length,
        validRows: points.length,
        invalidRows: invalidRows.length,
        dateRange: { minDate, maxDate },
        pojazdId: vehicleId
      }
    };
  }
}

module.exports = ParserV2; 