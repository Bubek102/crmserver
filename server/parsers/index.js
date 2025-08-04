const ParserV1 = require('./ParserV1');
const ParserV2 = require('./ParserV2');

class ParserManager {
  constructor() {
    this.parsers = [
      new ParserV1(),
      new ParserV2()
    ];
  }

  /**
   * Automatycznie wybiera odpowiedni parser na podstawie zawartości pliku CSV
   * @param {string} fileContent - zawartość pliku CSV
   * @returns {Object} - wynik parsowania z informacją o użytym parserze
   */
  async parseFile(fileContent) {
    let lastError = null;
    
    for (const parser of this.parsers) {
      try {
        console.log(`🔍 Próba parsowania z ${parser.getName()}...`);
        const result = await parser.parse(fileContent);
        
        console.log(`✅ ${parser.getName()} pomyślnie sparsował plik!`);
        console.log(`📊 Wynik parsowania:`, {
          validRows: result.validRows?.length || 0,
          invalidRows: result.invalidRows?.length || 0,
          summary: result.summary
        });
        
        // Jeśli parsowanie się udało, zwróć wynik z informacją o parserze
        return {
          success: true,
          parser: parser.getName(),
          data: result,
          error: null
        };
      } catch (error) {
        console.log(`❌ Parser ${parser.getName()} nie obsłużył pliku:`, error.message);
        lastError = error;
        continue;
      }
    }
    
    // Jeśli żaden parser nie obsłużył pliku
    return {
      success: false,
      parser: null,
      data: null,
      error: {
        message: 'Żaden dostępny parser nie obsłużył tego formatu pliku CSV',
        details: lastError ? lastError.message : 'Nieznany błąd',
        triedParsers: this.parsers.map(p => p.getName())
      }
    };
  }

  /**
   * Zwraca listę dostępnych parserów
   */
  getAvailableParsers() {
    return this.parsers.map(parser => ({
      name: parser.getName(),
      description: parser.getDescription(),
      supportedFormats: parser.getSupportedFormats()
    }));
  }
}

module.exports = ParserManager; 