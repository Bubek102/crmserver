const { parse } = require('csv-parse');

class ParserV1 {
  getName() {
    return 'ParserV1';
  }

  getDescription() {
    return 'Standardowy parser dla plików CSV z punktami GPS - format z nagłówkami: Zdarzenie, LAT, LON, Data, Czas, Okres (komentarz), Okolice, Przebieg (km), id';
  }

  getSupportedFormats() {
    return [
      'CSV z nagłówkami: Zdarzenie, LAT, LON, Data, Czas, Okres (komentarz), Okolice, Przebieg (km), id',
      'Separatory: przecinek (,) lub średnik (;)',
      'Kodowanie: UTF-8, Windows-1250'
    ];
  }

  /**
   * Sprawdza czy plik może być obsłużony przez ten parser
   */
  canParse(fileContent) {
    // Sprawdź czy zawiera wymagane nagłówki
    const requiredHeaders = ['Zdarzenie', 'LAT', 'LON', 'Data', 'Czas', 'Okres (komentarz)', 'Okolice', 'Przebieg (km)', 'id'];
    
    // Pobierz pierwsze kilka linii do analizy
    const lines = fileContent.split('\n').slice(0, 5);
    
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
      throw new Error('Format pliku nie jest obsługiwany przez ParserV1');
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
          const result = this.processRecords(records);
          resolve(result);
        } catch (error) {
          reject(error);
        }
      });
    });
  }

  /**
   * Przetwarza rekordy CSV
   */
  processRecords(records) {
    // Usuwanie spacji/tabulatorów z nagłówków
    let headers = Object.keys(records[0] || {}).map(h => h.replace(/^[ \t]+|[ \t]+$/g, ''));
    
    // Oczekiwane nagłówki
    const requiredHeaders = ['Zdarzenie', 'LAT', 'LON', 'Data', 'Czas', 'Okres (komentarz)', 'Okolice', 'Przebieg (km)', 'id'];
    
    // Mapowanie nagłówków do oczekiwanych
    let headerMap = {};
    headers.forEach(h => {
      const found = requiredHeaders.find(rh => rh.replace(/\s/g, '').toLowerCase() === h.replace(/\s/g, '').toLowerCase());
      if (found) headerMap[h] = found;
    });

    // Jeśli parser nie rozpoznał nagłówków (headers to 0,1,2...), spróbuj potraktować pierwszy wiersz jako nagłówek
    const allNumeric = headers.every(h => /^\d+$/.test(h));
    if (allNumeric && records.length > 1) {
      // Spróbuj zmapować pierwszy wiersz jako nagłówek
      const firstRow = records[0];
      const possibleHeaders = Object.values(firstRow).map(h => (h || '').replace(/^[ \t"']+|[ \t"']+$/g, ''));
      let possibleHeaderMap = {};
      possibleHeaders.forEach((h, idx) => {
        const found = requiredHeaders.find(rh => rh.replace(/\s/g, '').toLowerCase() === h.replace(/\s/g, '').toLowerCase());
        if (found) possibleHeaderMap[idx] = found;
      });
      // Jeśli większość nagłówków się zgadza, potraktuj pierwszy wiersz jako nagłówek
      if (Object.keys(possibleHeaderMap).length >= 6) {
        headerMap = possibleHeaderMap;
        // Usuń pierwszy wiersz z records
        records = records.slice(1);
        headers = Object.values(headerMap);
      }
    }

    // Sprawdź, czy wszystkie wymagane nagłówki są obecne
    const missing = requiredHeaders.filter(rh => !Object.values(headerMap).includes(rh));
    if (missing.length > 0) {
      throw new Error(`Brak wymaganych nagłówków w pliku CSV: ${missing.join(', ')}`);
    }

    // Walidacja i przygotowanie danych
    const points = [];
    let minDate = null, maxDate = null, pojazdId = null;
    let invalidRows = [];
    let validRows = [];
    
    const requiredFields = ['Zdarzenie', 'LAT', 'LON', 'Data', 'Czas', 'id'];
    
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

      // Sprawdź liczbę kolumn
      if (Object.keys(mappedRow).length < requiredFields.length) {
        invalidRows.push({ 
          line: idx + 2, 
          reason: 'Nieprawidłowa liczba kolumn', 
          data: row,
          mapped: mappedRow
        });
        return;
      }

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

      if (!pojazdId) pojazdId = mappedRow['id'];
      const dataVal = mappedRow['Data'];
      if (dataVal) {
        if (!minDate || dataVal < minDate) minDate = dataVal;
        if (!maxDate || dataVal > maxDate) maxDate = dataVal;
      }
      points.push(mappedRow);
      validRows.push({ line: idx + 2, data: mappedRow });
    });

    if (!pojazdId || points.length === 0) {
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
        pojazdId
      }
    };
  }
}

module.exports = ParserV1; 