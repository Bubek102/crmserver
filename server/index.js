const express = require('express');
const cors = require('cors');
const db = require('./config/db');
const multer = require('multer');
const { parse } = require('csv-parse');
const upload = multer({ dest: 'uploads/' });
const fs = require('fs');
const iconv = require('iconv-lite');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'tajny_klucz';
const ParserManager = require('./parsers');
const DuplicateChecker = require('./parsers/DuplicateChecker');
const { createEditActivity } = require('./utils/editHistoryLogger');

const app = express();
const port = process.env.PORT || 3000;

console.log('Serwer Express wystartował!');

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

console.log('Rejestruję middleware express.json');
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Prosty rate limiting dla endpointów czynności
const requestCounts = new Map();
const RATE_LIMIT_WINDOW = 30000; // Zmniejszamy z 60 sekund do 30 sekund
const RATE_LIMIT_MAX_REQUESTS = 120; // Zwiększamy z 60 do 120 zapytań na 30 sekund

function checkRateLimit(req, res, next) {
  const clientIP = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  
  if (!requestCounts.has(clientIP)) {
    requestCounts.set(clientIP, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
  } else {
    const clientData = requestCounts.get(clientIP);
    if (now > clientData.resetTime) {
      // Reset window
      clientData.count = 1;
      clientData.resetTime = now + RATE_LIMIT_WINDOW;
    } else {
      clientData.count++;
    }
    
    if (clientData.count > RATE_LIMIT_MAX_REQUESTS) {
      return res.status(429).json({ 
        error: 'Zbyt wiele zapytań. Spróbuj ponownie za chwilę.',
        retryAfter: Math.ceil((clientData.resetTime - now) / 1000)
      });
    }
  }
  
  next();
}

// Endpointy API
app.get('/api/dashboard/stats', async (req, res) => {
  try {
    const today = new Date();
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    // Formatuj daty do SQL
    const todayStr = today.toISOString().split('T')[0];
    const weekAgoStr = weekAgo.toISOString().split('T')[0];
    
    // Pobierz nowe statystyki
    const stats = await db.query(`
      SELECT 
        -- Wizyty dzisiaj
        (SELECT COUNT(*) FROM czynnosc 
         WHERE typ_czynnosci = 'Wizyta' 
         AND DATE(data_dnia) = $1) as wizyty_dzisiaj,
        
        -- Wizyty w tygodniu
        (SELECT COUNT(*) FROM czynnosc 
         WHERE typ_czynnosci = 'Wizyta' 
         AND DATE(data_dnia) >= $2 
         AND DATE(data_dnia) <= $1) as wizyty_tydzien,
        
        -- Klienci w tygodniu (unikalni klienci z czynności w ostatnim tygodniu)
        (SELECT COUNT(DISTINCT c.id_klienta) FROM czynnosc c
         WHERE c.id_klienta IS NOT NULL
         AND DATE(c.data_dnia) >= $2 
         AND DATE(c.data_dnia) <= $1) as klienci_tydzien,
        
        -- Produkty sprzedane w tygodniu (suma ilości z zamówień)
        (SELECT COALESCE(SUM(pz.ilosc), 0) FROM pozycja_zamowienia pz
         JOIN zamowienie z ON pz.id_zamowienia = z.id
         WHERE z.status IN ('zatwierdzone', 'zrealizowane')
         AND DATE(z.data_utworzenia) >= $2 
         AND DATE(z.data_utworzenia) <= $1) as produkty_sprzedane_tydzien
    `, [todayStr, weekAgoStr]);
    
    res.json({
      ilosc_wizyt: parseInt(stats.rows[0].wizyty_dzisiaj) || 0,
      wizyty_tydzien: parseInt(stats.rows[0].wizyty_tydzien) || 0,
      klienci_tydzien: parseInt(stats.rows[0].klienci_tydzien) || 0,
      produkty_sprzedane_tydzien: parseInt(stats.rows[0].produkty_sprzedane_tydzien) || 0
    });
  } catch (err) {
    console.error('Błąd podczas pobierania statystyk dashboard:', err);
    // Zwróć domyślne statystyki w przypadku błędu
    res.json({
      ilosc_wizyt: 0,
      wizyty_tydzien: 0,
      klienci_tydzien: 0,
      produkty_sprzedane_tydzien: 0
    });
  }
});

// GET czynnosci
app.get('/api/czynnosci', checkRateLimit, async (req, res) => {
  try {
    const { id_pracownika, page = 1, limit = 20 } = req.query;
    
    // Dodajemy zabezpieczenia przed zbyt dużymi wartościami
    const pageNum = Math.max(1, Math.min(parseInt(page) || 1, 50)); // Maksymalnie 50 stron
    const limitNum = Math.max(1, Math.min(parseInt(limit) || 20, 100)); // Maksymalnie 100 rekordów na stronę
    const offset = (pageNum - 1) * limitNum;
    
    let query = `
      SELECT c.*, 
             k.nazwa_firmy AS klient_nazwa, k.ulica AS klient_ulica, k.kod_pocztowy AS klient_kod_pocztowy, k.miasto AS klient_miasto, k.email AS klient_email, k.telefon AS klient_telefon,
             p.imie AS pracownik_imie, p.nazwisko AS pracownik_nazwisko, p.email AS pracownik_email,
             c.czas_koniec, c.data_dnia
      FROM czynnosc c
      LEFT JOIN klient k ON c.id_klienta = k.id
      LEFT JOIN pracownik p ON c.id_pracownika = p.id
    `;
    let params = [];
    if (id_pracownika) {
      query += ' WHERE c.id_pracownika = $1';
      params.push(id_pracownika);
    }
    query += ' ORDER BY c.czas_koniec DESC NULLS LAST, c.id DESC LIMIT $' + (params.length + 1) + ' OFFSET $' + (params.length + 2);
    params.push(limitNum, offset);
    
    const czynnosciRes = await db.query(query, params);
    const czynnosci = czynnosciRes.rows;

    // Pobierz produkty powiązane z czynnościami
    const czynnosciIds = czynnosci.map(c => c.id);
    let produktyMap = {};
    if (czynnosciIds.length > 0) {
      const produktyQuery = `
        SELECT cp.id_czynnosc, p.nazwa, p.kategoria, p.opis, cp.ilosc
        FROM czynnoscprodukt cp
        JOIN produkt p ON cp.id_produktu = p.id
        WHERE cp.id_czynnosc = ANY($1)
      `;
      const produktyRes = await db.query(produktyQuery, [czynnosciIds]);
      produktyMap = produktyRes.rows.reduce((acc, row) => {
        if (!acc[row.id_czynnosc]) acc[row.id_czynnosc] = [];
        acc[row.id_czynnosc].push({
          nazwa: row.nazwa,
          kategoria: row.kategoria,
          opis: row.opis,
          ilosc: row.ilosc
        });
        return acc;
      }, {});
    }

    // Mapuj dane do formatu kompatybilnego z frontendem
    const czynnosciWithDetails = czynnosci.map(c => {
      // Oblicz czas trwania jeśli są dane czasowe
      let czas_trwania = null;
      if (c.czas_start && c.czas_koniec) {
        const start = new Date(c.czas_start);
        const end = new Date(c.czas_koniec);
        czas_trwania = Math.round((end.getTime() - start.getTime()) / (1000 * 60)); // w minutach
      }

      return {
        ...c,
        klient: c.klient_nazwa ? {
          nazwa: c.klient_nazwa,
          ulica: c.klient_ulica,
          kod_pocztowy: c.klient_kod_pocztowy,
          miasto: c.klient_miasto,
          email: c.klient_email,
          telefon: c.klient_telefon
        } : null,
        pracownik: {
          imie: c.pracownik_imie || `Pracownik`,
          nazwisko: c.pracownik_nazwisko || `#${c.id_pracownika}`,
          email: c.pracownik_email || `pracownik${c.id_pracownika}@scanvet.pl`
        },
        produkty: produktyMap[c.id] || [],
        // Aliases for component compatibility
        typ: c.typ_czynnosci,
        data_start: c.czas_start,
        opis: c.notatka,
        pracownik_id: c.id_pracownika,
        data_dnia: c.data_dnia,
        czas_trwania: czas_trwania
      };
    });

    // Pobierz całkowitą liczbę rekordów dla paginacji
    let countQuery = 'SELECT COUNT(*) as total FROM czynnosc c';
    let countParams = [];
    if (id_pracownika) {
      countQuery += ' WHERE c.id_pracownika = $1';
      countParams.push(id_pracownika);
    }
    const countRes = await db.query(countQuery, countParams);
    const totalRecords = parseInt(countRes.rows[0].total);

    res.json({
      data: czynnosciWithDetails,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalRecords,
        totalPages: Math.ceil(totalRecords / limitNum),
        hasMore: pageNum * limitNum < totalRecords
      }
    });
  } catch (err) {
    console.error('Błąd podczas pobierania czynności:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania czynności' });
  }
});

// GET /api/czynnosc - pobierz ostatnie 20 czynności z danymi klienta, pracownika i produktami
app.get('/api/czynnosc', async (req, res) => {
  try {
    // Pobierz czynności wraz z klientem
    const czynnosciQuery = `
      SELECT c.*, 
             k.nazwa_firmy AS klient_nazwa, k.ulica AS klient_ulica, k.kod_pocztowy AS klient_kod_pocztowy, k.miasto AS klient_miasto, k.email AS klient_email, k.telefon AS klient_telefon,
             p.imie AS pracownik_imie, p.nazwisko AS pracownik_nazwisko, p.email AS pracownik_email,
             c.czas_koniec, c.data_dnia
      FROM czynnosc c
      LEFT JOIN klient k ON c.id_klienta = k.id
      LEFT JOIN pracownik p ON c.id_pracownika = p.id
      ORDER BY c.id DESC
      LIMIT 20
    `;
    const czynnosciRes = await db.query(czynnosciQuery);
    const czynnosci = czynnosciRes.rows;

    // Pobierz produkty powiązane z czynnościami
    const czynnosciIds = czynnosci.map(c => c.id);
    let produktyMap = {};
    if (czynnosciIds.length > 0) {
      const produktyQuery = `
        SELECT cp.id_czynnosc, p.nazwa, p.kategoria, p.opis, cp.ilosc
        FROM czynnoscprodukt cp
        JOIN produkt p ON cp.id_produktu = p.id
        WHERE cp.id_czynnosc = ANY($1)
      `;
      const produktyRes = await db.query(produktyQuery, [czynnosciIds]);
      produktyMap = produktyRes.rows.reduce((acc, row) => {
        if (!acc[row.id_czynnosc]) acc[row.id_czynnosc] = [];
        acc[row.id_czynnosc].push({
          nazwa: row.nazwa,
          kategoria: row.kategoria,
          opis: row.opis,
          ilosc: row.ilosc
        });
        return acc;
      }, {});
    }

    // Połącz dane
    const czynnosciWithDetails = czynnosci.map(c => ({
      ...c,
      klient: c.klient_nazwa ? {
        nazwa: c.klient_nazwa,
        ulica: c.klient_ulica,
        kod_pocztowy: c.klient_kod_pocztowy,
        miasto: c.klient_miasto,
        email: c.klient_email,
        telefon: c.klient_telefon
      } : null,
      pracownik: {
        imie: c.pracownik_imie || `Pracownik`,
        nazwisko: c.pracownik_nazwisko || `#${c.id_pracownika}`,
        email: c.pracownik_email || `pracownik${c.id_pracownika}@scanvet.pl`
      },
      produkty: produktyMap[c.id] || []
    }));

    res.json(czynnosciWithDetails);
  } catch (err) {
    console.error('Błąd podczas pobierania czynności:', err);
    res.status(500).json({ error: 'Błąd serwera' });
  }
});

// GET pojedyncza czynność po ID
app.get('/api/czynnosc/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const czynnosciQuery = `
      SELECT c.*, 
             k.nazwa_firmy AS klient_nazwa, k.ulica AS klient_ulica, k.kod_pocztowy AS klient_kod_pocztowy, k.miasto AS klient_miasto, k.email AS klient_email, k.telefon AS klient_telefon,
             p.imie AS pracownik_imie, p.nazwisko AS pracownik_nazwisko, p.email AS pracownik_email,
             c.czas_koniec, c.data_dnia
      FROM czynnosc c
      LEFT JOIN klient k ON c.id_klienta = k.id
      LEFT JOIN pracownik p ON c.id_pracownika = p.id
      WHERE c.id = $1
      LIMIT 1
    `;
    const czynnosciRes = await db.query(czynnosciQuery, [id]);
    if (czynnosciRes.rows.length === 0) return res.status(404).json({ error: 'Nie znaleziono czynności' });
    const c = czynnosciRes.rows[0];
    // Pobierz produkty powiązane z czynnością
    const produktyQuery = `
      SELECT cp.id_czynnosc, cp.id_produktu, p.nazwa, p.kategoria, p.opis, cp.ilosc
      FROM czynnoscprodukt cp
      JOIN produkt p ON cp.id_produktu = p.id
      WHERE cp.id_czynnosc = $1
    `;
    const produktyRes = await db.query(produktyQuery, [id]);
    const produkty = produktyRes.rows.map(row => ({
      id: row.id_produktu,
      nazwa: row.nazwa,
      kategoria: row.kategoria,
      opis: row.opis,
      ilosc: row.ilosc
    }));
    // Zbuduj obiekt czynności
    const czyn = {
      ...c,
      klient: c.klient_nazwa ? {
        nazwa: c.klient_nazwa,
        ulica: c.klient_ulica,
        kod_pocztowy: c.klient_kod_pocztowy,
        miasto: c.klient_miasto,
        email: c.klient_email,
        telefon: c.klient_telefon
      } : null,
      pracownik: {
        imie: c.pracownik_imie || `Pracownik`,
        nazwisko: c.pracownik_nazwisko || `#${c.id_pracownika}`,
        email: c.pracownik_email || `pracownik${c.id_pracownika}@scanvet.pl`
      },
      produkty
    };
    res.json(czyn);
  } catch (err) {
    console.error('Błąd podczas pobierania czynności po ID:', err);
    res.status(500).json({ error: 'Błąd serwera' });
  }
});

// GET pracownicy
app.get('/api/pracownicy', async (req, res) => {
  try {
    const pracownicy = await db.query(`
      SELECT p.id, p.imie, p.nazwisko, p.email, p.id_samochodu, p.rola,
             s.numer_rejestracyjny, s.ostatnia_aktualizacja_raportu
      FROM pracownik p
      LEFT JOIN samochod s ON p.id_samochodu = s.id
      ORDER BY p.imie, p.nazwisko
    `);
    
    // Mapuj dane do formatu kompatybilnego z frontendem
    const mappedPracownicy = pracownicy.rows.map(p => ({
      id: p.id,
      imie: p.imie,
      nazwisko: p.nazwisko,
      email: p.email,
      rola: p.rola,
      id_samochodu: p.id_samochodu,
      samochod: p.id_samochodu ? {
        id: p.id_samochodu,
        numer_rejestracyjny: p.numer_rejestracyjny,
        ostatnia_aktualizacja_raportu: p.ostatnia_aktualizacja_raportu
      } : null
    }));
    
    res.json(mappedPracownicy);
  } catch (err) {
    console.error('Błąd podczas pobierania pracowników:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania pracowników' });
  }
});

app.get('/api/klienci', async (req, res) => {
  try {
    console.log('Próba pobrania klientów...');
    const limit = parseInt(req.query.limit) || 20;
    const offset = parseInt(req.query.offset) || 0;
    const search = req.query.search ? req.query.search.toString().trim() : '';
    let query = `
      SELECT 
        id,
        nazwa_firmy,
        nip,
        regon,
        ulica,
        kod_pocztowy,
        miasto,
        kraj,
        telefon,
        email,
        indeks,
        status,
        latitude,
        longitude
      FROM klient`;
    let params = [];
    let where = '';
    let paramIdx = 1;
    if (search.length > 1) {
      where = ` WHERE (nazwa_firmy ILIKE $${paramIdx} OR miasto ILIKE $${paramIdx} OR kod_pocztowy ILIKE $${paramIdx})`;
      params.push(`%${search}%`);
      paramIdx++;
    }
    query += where + ` ORDER BY nazwa_firmy, id LIMIT $${paramIdx++} OFFSET $${paramIdx}`;
    params.push(limit, offset);
    const klienci = await db.query(query, params);
    
    console.log('Liczba pobranych klientów:', klienci.rows.length);
    if (klienci.rows.length > 0) {
      console.log('Przykładowy klient:', JSON.stringify(klienci.rows[0], null, 2));
    }
    
    const mappedKlienci = klienci.rows.map(klient => ({
      ...klient,
      nazwa: klient.nazwa_firmy, // alias dla kompatybilności
      status: klient.status || 'aktywny', // status z bazy danych lub domyślny
      adres: `${klient.ulica}, ${klient.kod_pocztowy} ${klient.miasto}`,
      data_utworzenia: new Date().toISOString() // domyślna data
    }));
    
    console.log('Przykładowy zmappowany klient:', JSON.stringify(mappedKlienci[0], null, 2));
    res.json(mappedKlienci);
  } catch (err) {
    console.error('Szczegóły błędu podczas pobierania klientów:', {
      message: err.message,
      stack: err.stack,
      code: err.code
    });
    res.status(500).json({ 
      error: 'Wystąpił błąd podczas pobierania klientów',
      details: err.message 
    });
  }
});

// Endpoint testowy do sprawdzenia wszystkich tabel
app.get('/api/test/tables', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);
    console.log('Dostępne tabele:', result.rows);
    res.json(result.rows);
  } catch (err) {
    console.error('Błąd podczas sprawdzania tabel:', err);
    res.status(500).json({ error: err.message });
  }
});

// Endpoint testowy do sprawdzenia czy tabela istnieje
app.get('/api/test/table-exists', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'klient'
      );
    `);
    console.log('Czy tabela klient istnieje:', result.rows[0].exists);
    res.json({ exists: result.rows[0].exists });
  } catch (err) {
    console.error('Błąd podczas sprawdzania istnienia tabeli:', err);
    res.status(500).json({ error: err.message });
  }
});

// Endpoint testowy do sprawdzenia danych
app.get('/api/test/klienci-count', async (req, res) => {
  try {
    const result = await db.query('SELECT COUNT(*) FROM klient');
    console.log('Liczba rekordów w tabeli klient:', result.rows[0].count);
    res.json({ count: result.rows[0].count });
  } catch (err) {
    console.error('Błąd podczas liczenia rekordów:', err);
    res.status(500).json({ error: err.message });
  }
});

// Endpoint testowy do sprawdzenia pracowników i samochodów
app.get('/api/test/pracownicy-samochody', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT p.id, p.imie, p.nazwisko, p.email, p.id_samochodu, p.rola,
             s.numer_rejestracyjny, s.ostatnia_aktualizacja_raportu
      FROM pracownik p
      LEFT JOIN samochod s ON p.id_samochodu = s.id
      ORDER BY p.imie, p.nazwisko
    `);
    
    res.json({
      pracownicy: result.rows,
      liczba_pracownikow: result.rows.length,
      pracownicy_z_samochodami: result.rows.filter(p => p.id_samochodu).length,
      pracownicy_bez_samochodow: result.rows.filter(p => !p.id_samochodu).length
    });
  } catch (err) {
    console.error('Błąd podczas sprawdzania pracowników i samochodów:', err);
    res.status(500).json({ error: err.message });
  }
});

// Endpoint testowy do sprawdzenia struktury i danych
app.get('/api/test/debug', async (req, res) => {
  try {
    // Sprawdź czy tabela istnieje
    const tableExists = await db.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'klient'
      );
    `);
    
    // Pobierz strukturę tabeli
    const tableStructure = await db.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'klient'
      ORDER BY ordinal_position;
    `);
    
    // Pobierz przykładowe dane
    const sampleData = await db.query(`
      SELECT * FROM klient LIMIT 1;
    `);
    
    // Pobierz liczbę rekordów
    const recordCount = await db.query(`
      SELECT COUNT(*) FROM klient;
    `);
    
    res.json({
      tableExists: tableExists.rows[0].exists,
      structure: tableStructure.rows,
      sampleData: sampleData.rows[0] || null,
      recordCount: recordCount.rows[0].count
    });
  } catch (err) {
    console.error('Błąd podczas debugowania:', err);
    res.status(500).json({ 
      error: err.message,
      stack: err.stack
    });
  }
});

// Endpoint do utworzenia tabeli klient
app.get('/api/test/create-table', async (req, res) => {
  try {
    // Najpierw usuń tabelę jeśli istnieje
    await db.query('DROP TABLE IF EXISTS klient CASCADE');
    
    // Utwórz tabelę z nową strukturą
    await db.query(`
      CREATE TABLE klient (
        id SERIAL PRIMARY KEY,
        nazwa_firmy VARCHAR(255) NOT NULL,
        nip VARCHAR(20),
        regon VARCHAR(14),
        ulica VARCHAR(100),
        kod_pocztowy VARCHAR(10),
        miasto VARCHAR(100),
        kraj VARCHAR(100) DEFAULT 'Polska',
        telefon VARCHAR(20),
        email VARCHAR(100),
        indeks VARCHAR(50)
      );
    `);
    
    // Dodaj przykładowe dane
    await db.query(`
      INSERT INTO klient (nazwa_firmy, nip, regon, ulica, kod_pocztowy, miasto, kraj, telefon, email, indeks)
      VALUES 
        ('Przykładowa Firma 1', '1234567890', '123456789', 'ul. Przykładowa 1', '00-001', 'Warszawa', 'Polska', '123456789', 'firma1@example.com', 'IND001'),
        ('Przykładowa Firma 2', '0987654321', '987654321', 'ul. Testowa 2', '00-002', 'Kraków', 'Polska', '987654321', 'firma2@example.com', 'IND002');
    `);
    
    res.json({ message: 'Tabela klient została utworzona i wypełniona przykładowymi danymi' });
  } catch (err) {
    console.error('Błąd podczas tworzenia tabeli:', err);
    res.status(500).json({ 
      error: 'Wystąpił błąd podczas tworzenia tabeli',
      details: err.message 
    });
  }
});

// Endpoint: pobierz wszystkie produkty lub produkty z wybranej kategorii
app.get('/api/produkty', async (req, res) => {
  try {
    const { kategoria, search, aktywny, limit } = req.query;
    
    // Debug: wyświetl otrzymane parametry
    console.log('API /produkty - otrzymane parametry:', { kategoria, search, aktywny, limit });
    
    let query = 'SELECT * FROM produkt';
    let params = [];
    let conditions = [];
    
    if (kategoria) {
      conditions.push('kategoria = $' + (params.length + 1));
      params.push(kategoria);
    }
    
    if (search) {
      conditions.push('(nazwa ILIKE $' + (params.length + 1) + ' OR opis ILIKE $' + (params.length + 1) + ')');
      params.push('%' + search + '%');
    }
    
    // Filtrowanie po statusie aktywny
    if (aktywny !== undefined && aktywny !== 'all') {
      conditions.push('aktywny = $' + (params.length + 1));
      const aktywnyValue = aktywny === 'true';
      params.push(aktywnyValue);
      console.log('Dodano filtr aktywny:', { aktywny, aktywnyValue });
    }
    
    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }
    
    query += ' ORDER BY nazwa ASC';
    
    // Dodaj limit jeśli podano
    if (limit) {
      query += ' LIMIT $' + (params.length + 1);
      params.push(parseInt(limit));
    }
    
    // Debug: wyświetl finalne zapytanie i parametry
    console.log('Finalne zapytanie SQL:', query);
    console.log('Parametry:', params);
    
    const produkty = await db.query(query, params);
    console.log('Liczba zwróconych produktów:', produkty.rows.length);
    console.log('Przykładowe produkty:', produkty.rows.slice(0, 2).map(p => ({ id: p.id, nazwa: p.nazwa, aktywny: p.aktywny })));
    
    res.json(produkty.rows);
  } catch (err) {
    console.error('Błąd podczas pobierania produktów:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania produktów' });
  }
});



// POST czynnosci
app.post('/api/czynnosci', async (req, res) => {
  const client = await db.pool.connect();
  try {
    const { id_pracownika, id_klienta, czas_start, czas_koniec, typ_czynnosci, notatka, data_dnia, produkty } = req.body;
    await client.query('BEGIN');
    // Dodaj czynność
    const insertCzyn = await client.query(
      `INSERT INTO czynnosc (id_pracownika, id_klienta, czas_start, czas_koniec, typ_czynnosci, notatka, data_dnia)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        id_pracownika,
        id_klienta,
        emptyToNull(czas_start),
        emptyToNull(czas_koniec),
        typ_czynnosci,
        notatka,
        emptyToNull(data_dnia)
      ]
    );
    const id_czynnosc = insertCzyn.rows[0].id;
    let zamowienieId = null;
    
    // Dodaj produkty do czynnoscprodukt
    if (Array.isArray(produkty) && produkty.length > 0) {
      for (const prod of produkty) {
        await client.query(
          `INSERT INTO czynnoscprodukt (id_czynnosc, id_produktu, ilosc) VALUES ($1, $2, $3)`,
          [id_czynnosc, prod.id, prod.ilosc]
        );
      }
      
      // Jeśli to wizyta z produktami, automatycznie utwórz zamówienie
      if (typ_czynnosci === 'Wizyta') {
        // Pobierz ceny produktów
        const produktyQuery = `
          SELECT cp.id_produktu, cp.ilosc, p.cena
          FROM czynnoscprodukt cp
          JOIN produkt p ON cp.id_produktu = p.id
          WHERE cp.id_czynnosc = $1
        `;
        const produktyRes = await client.query(produktyQuery, [id_czynnosc]);
        const produktyZCenami = produktyRes.rows;

        // Oblicz wartość całkowitą
        const wartoscCalkowita = produktyZCenami.reduce((total, prod) => {
          return total + (prod.cena || 0) * prod.ilosc;
        }, 0);

        // Utwórz zamówienie
        const zamowienieRes = await client.query(
          `INSERT INTO zamowienie (id_pracownika, id_klienta, id_czynnosc, status, notatki, wartosc_calkowita)
           VALUES ($1, $2, $3, 'robocze', $4, $5) RETURNING id`,
          [id_pracownika, id_klienta || null, id_czynnosc, notatka || null, wartoscCalkowita]
        );
        zamowienieId = zamowienieRes.rows[0].id;

        // Dodaj pozycje zamówienia
        for (const prod of produktyZCenami) {
          await client.query(
            `INSERT INTO pozycja_zamowienia (id_zamowienia, id_produktu, ilosc, cena_jednostkowa)
             VALUES ($1, $2, $3, $4)`,
            [zamowienieId, prod.id_produktu, prod.ilosc, prod.cena || 0]
          );
        }
      }
    }
    
    // Placeholder: wysyłka maila z podsumowaniem
    // TODO: Zaimplementować wysyłkę maila przez PHPMailer
    console.log('Wysłano maila z podsumowaniem czynności do pracownika i biura (placeholder)');
    await client.query('COMMIT');
    res.status(201).json({ 
      success: true, 
      id: id_czynnosc,
      zamowienie_id: zamowienieId 
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Błąd podczas zapisu czynności:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas zapisu czynności' });
  } finally {
    client.release();
  }
});

// POST czynnosc (alias dla pojedynczej ścieżki, zgodny z frontendem)
app.post('/api/czynnosc', async (req, res) => {
  const client = await db.pool.connect();
  try {
    const { id_pracownika, id_klienta, czas_start, czas_koniec, typ_czynnosci, notatka, data_dnia, produkty } = req.body;
    await client.query('BEGIN');
    // Dodaj czynność
    const insertCzyn = await client.query(
      `INSERT INTO czynnosc (id_pracownika, id_klienta, czas_start, czas_koniec, typ_czynnosci, notatka, data_dnia)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        id_pracownika,
        id_klienta,
        emptyToNull(czas_start),
        emptyToNull(czas_koniec),
        typ_czynnosci,
        notatka,
        emptyToNull(data_dnia)
      ]
    );
    const id_czynnosc = insertCzyn.rows[0].id;
    let zamowienieId = null;
    
    // Dodaj produkty do czynnoscprodukt
    if (Array.isArray(produkty) && produkty.length > 0) {
      for (const prod of produkty) {
        await client.query(
          `INSERT INTO czynnoscprodukt (id_czynnosc, id_produktu, ilosc) VALUES ($1, $2, $3)`,
          [id_czynnosc, prod.id, prod.ilosc]
        );
      }
      
      // Jeśli to wizyta z produktami, automatycznie utwórz zamówienie
      if (typ_czynnosci === 'Wizyta') {
        // Pobierz ceny produktów
        const produktyQuery = `
          SELECT cp.id_produktu, cp.ilosc, p.cena
          FROM czynnoscprodukt cp
          JOIN produkt p ON cp.id_produktu = p.id
          WHERE cp.id_czynnosc = $1
        `;
        const produktyRes = await client.query(produktyQuery, [id_czynnosc]);
        const produktyZCenami = produktyRes.rows;

        // Oblicz wartość całkowitą
        const wartoscCalkowita = produktyZCenami.reduce((total, prod) => {
          return total + (prod.cena || 0) * prod.ilosc;
        }, 0);

        // Utwórz zamówienie
        const zamowienieRes = await client.query(
          `INSERT INTO zamowienie (id_pracownika, id_klienta, id_czynnosc, status, notatki, wartosc_calkowita)
           VALUES ($1, $2, $3, 'robocze', $4, $5) RETURNING id`,
          [id_pracownika, id_klienta || null, id_czynnosc, notatka || null, wartoscCalkowita]
        );
        zamowienieId = zamowienieRes.rows[0].id;

        // Dodaj pozycje zamówienia
        for (const prod of produktyZCenami) {
          await client.query(
            `INSERT INTO pozycja_zamowienia (id_zamowienia, id_produktu, ilosc, cena_jednostkowa)
             VALUES ($1, $2, $3, $4)`,
            [zamowienieId, prod.id_produktu, prod.ilosc, prod.cena || 0]
          );
        }
      }
    }
    
    // Placeholder: wysyłka maila z podsumowaniem
    // TODO: Zaimplementować wysyłkę maila przez PHPMailer
    console.log('Wysłano maila z podsumowaniem czynności do pracownika i biura (placeholder)');
    await client.query('COMMIT');
    res.status(201).json({ 
      success: true, 
      id: id_czynnosc,
      zamowienie_id: zamowienieId 
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Błąd podczas zapisu czynności:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas zapisu czynności' });
  } finally {
    client.release();
  }
});

// Endpoint do edycji czynności (tylko autor może edytować)
app.put('/api/czynnosc/:id', async (req, res) => {
  try {
    // Wymagaj autoryzacji JWT
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ error: 'Brak tokena autoryzacyjnego' });
    const token = authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Brak tokena JWT' });
    let user;
    try {
      user = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Nieprawidłowy token' });
    }
    const userId = user.id;
    const czynnosciId = req.params.id;
    
    // Sprawdź, czy czynność istnieje i pobierz jej dane
    const check = await db.query('SELECT * FROM czynnosc WHERE id = $1', [czynnosciId]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Czynność nie istnieje' });
    
    const czynnosc = check.rows[0];
    
    // Sprawdź czy to czynność typu "Edycja" - nie można jej edytować
    if (czynnosc.typ_czynnosci === 'Edycja') {
      return res.status(403).json({ error: 'Nie można edytować czynności typu "Edycja"' });
    }
    
    // Sprawdź, czy czynność należy do użytkownika (tylko dla pracowników)
    if (user.rola !== 'ADMIN' && czynnosc.id_pracownika !== userId) {
      return res.status(403).json({ error: 'Brak uprawnień do edycji tej czynności' });
    }
    
    const oldData = check.rows[0];
    const { typ_czynnosci, notatka, id_klienta, czas_start, czas_koniec, produkty } = req.body;
    
    // Przygotuj dane do aktualizacji
    const newData = {
      typ_czynnosci: typ_czynnosci || oldData.typ_czynnosci,
      notatka: notatka || oldData.notatka,
      id_klienta: id_klienta || oldData.id_klienta,
      czas_start: emptyToNull(czas_start) || oldData.czas_start,
      czas_koniec: emptyToNull(czas_koniec) || oldData.czas_koniec
    };
    
    // Aktualizuj czynność
    await db.query(
      `UPDATE czynnosc SET typ_czynnosci = $1, notatka = $2, id_klienta = $3, czas_start = $4, czas_koniec = $5, data_dnia = NOW() WHERE id = $6`,
      [newData.typ_czynnosci, newData.notatka, newData.id_klienta, newData.czas_start, newData.czas_koniec, czynnosciId]
    );
    
    // Aktualizuj produkty jeśli zostały podane
    if (Array.isArray(produkty)) {
      // Usuń stare produkty
      await db.query('DELETE FROM czynnoscprodukt WHERE id_czynnosc = $1', [czynnosciId]);
      
      // Dodaj nowe produkty
      for (const produkt of produkty) {
        await db.query(
          'INSERT INTO czynnoscprodukt (id_czynnosc, id_produktu, ilosc) VALUES ($1, $2, $3)',
          [czynnosciId, produkt.id, produkt.ilosc]
        );
      }
    }
    
    // Przygotuj zmiany do logowania
    const changes = {};
    

    
    // Funkcja pomocnicza do bezpiecznego porównywania
    const safeCompare = (oldVal, newVal) => {
      const oldStr = oldVal !== null && oldVal !== undefined ? String(oldVal).trim() : '';
      const newStr = newVal !== null && newVal !== undefined ? String(newVal).trim() : '';
      return oldStr !== newStr;
    };
    
    if (safeCompare(oldData.typ_czynnosci, newData.typ_czynnosci)) {
      changes.typ_czynnosci = { old: oldData.typ_czynnosci, new: newData.typ_czynnosci };
    }
    if (safeCompare(oldData.notatka, newData.notatka)) {
      changes.notatka = { old: oldData.notatka, new: newData.notatka };
    }
    if (safeCompare(oldData.id_klienta, newData.id_klienta)) {
      changes.id_klienta = { old: oldData.id_klienta, new: newData.id_klienta };
    }
    if (safeCompare(oldData.czas_start, newData.czas_start)) {
      changes.czas_start = { old: oldData.czas_start, new: newData.czas_start };
    }
    if (safeCompare(oldData.czas_koniec, newData.czas_koniec)) {
      changes.czas_koniec = { old: oldData.czas_koniec, new: newData.czas_koniec };
    }
    

    
    // Utwórz czynność edycji jeśli jakieś zmiany
    if (Object.keys(changes).length > 0) {
      await createEditActivity(db, 'czynnosc', czynnosciId, changes, userId, {
        action: 'Edycja czynności',
        czynnosc_id: czynnosciId
      });
    }
    
    // Pobierz zaktualizowane dane czynności z produktami
    const updatedResult = await db.query(
      `SELECT c.*, 
              k.nazwa_firmy as klient_nazwa,
              p.imie, p.nazwisko
       FROM czynnosc c
       LEFT JOIN klient k ON c.id_klienta = k.id
       LEFT JOIN pracownik p ON c.id_pracownika = p.id
       WHERE c.id = $1`,
      [czynnosciId]
    );
    
    // Pobierz produkty czynności
    const produktyResult = await db.query(
      `SELECT cp.id_produktu, cp.ilosc, p.nazwa, p.cena
       FROM czynnoscprodukt cp
       JOIN produkt p ON cp.id_produktu = p.id
       WHERE cp.id_czynnosc = $1`,
      [czynnosciId]
    );
    
    const czynnoscWithProdukty = {
      ...updatedResult.rows[0],
      produkty: produktyResult.rows
    };
    
    res.json({ 
      success: true, 
      czynnosc: czynnoscWithProdukty 
    });
  } catch (err) {
    console.error('Błąd podczas edycji czynności:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas edycji czynności' });
  }
});



// Endpoint do usuwania czynności (tylko autor może usunąć)
app.delete('/api/czynnosc/:id', checkRateLimit, async (req, res) => {
  try {
    // Wymagaj autoryzacji JWT
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ error: 'Brak tokena autoryzacyjnego' });
    const token = authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Brak tokena JWT' });
    let user;
    try {
      user = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Nieprawidłowy token' });
    }
    const userId = user.id;
    const czynnosciId = req.params.id;
    
    // Sprawdź, czy czynność istnieje i pobierz jej dane
    const check = await db.query('SELECT id_pracownika, typ_czynnosci FROM czynnosc WHERE id = $1', [czynnosciId]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Czynność nie istnieje' });
    
    const czynnosc = check.rows[0];
    
    // Sprawdź czy to czynność typu "Edycja" - tylko admin może usunąć
    if (czynnosc.typ_czynnosci === 'Edycja') {
      if (user.rola !== 'ADMIN') {
        return res.status(403).json({ error: 'Tylko administrator może usunąć czynność typu "Edycja"' });
      }
    } else {
      // Dla innych typów czynności - sprawdź czy należy do użytkownika (tylko dla pracowników)
      if (user.rola !== 'ADMIN' && czynnosc.id_pracownika !== userId) {
        return res.status(403).json({ error: 'Brak uprawnień do usunięcia tej czynności' });
      }
    }
    // Usuń powiązane produkty
    await db.query('DELETE FROM czynnoscprodukt WHERE id_czynnosc = $1', [czynnosciId]);
    // Usuń czynność
    await db.query('DELETE FROM czynnosc WHERE id = $1', [czynnosciId]);
    res.json({ success: true });
  } catch (err) {
    console.error('Błąd podczas usuwania czynności:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas usuwania czynności' });
  }
});

app.post('/api/produkty', async (req, res) => {
  try {
    const { nazwa, opis, kategoria, cena, aktywny } = req.body;
    const result = await db.query(
      `INSERT INTO produkt (nazwa, opis, kategoria, cena, aktywny)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [nazwa, opis, kategoria, cena, aktywny]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Błąd podczas dodawania produktu:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas dodawania produktu' });
  }
});

// PUT produkt - edycja produktu
app.put('/api/produkty/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { nazwa, opis, kategoria, cena, aktywny, _snapshot } = req.body;
    
    // Pobierz stare dane produktu
    const oldDataResult = await db.query('SELECT * FROM produkt WHERE id = $1', [id]);
    if (oldDataResult.rows.length === 0) {
      return res.status(404).json({ error: 'Produkt nie został znaleziony' });
    }
    
    const oldData = oldDataResult.rows[0];
    
    // Aktualizuj produkt
    const result = await db.query(
      `UPDATE produkt SET nazwa = $1, opis = $2, kategoria = $3, cena = $4, aktywny = $5
       WHERE id = $6 RETURNING *`,
      [nazwa, opis, kategoria, cena, aktywny, id]
    );
    
    const newData = result.rows[0];
    
    // Loguj zmiany do historii edycji
    console.log('🔍 Debug - Stare dane produktu:', oldData);
    console.log('🔍 Debug - Nowe dane produktu:', newData);
    
    const changes = {};
    if ((oldData.nazwa || '') !== (newData.nazwa || '')) {
      changes.nazwa = { old: oldData.nazwa, new: newData.nazwa };
      console.log('🔍 Debug - Zmiana nazwy:', oldData.nazwa, '→', newData.nazwa);
    }
    if ((oldData.opis || '') !== (newData.opis || '')) {
      changes.opis = { old: oldData.opis, new: newData.opis };
      console.log('🔍 Debug - Zmiana opisu:', oldData.opis, '→', newData.opis);
    }
    if ((oldData.kategoria || '') !== (newData.kategoria || '')) {
      changes.kategoria = { old: oldData.kategoria, new: newData.kategoria };
      console.log('🔍 Debug - Zmiana kategorii:', oldData.kategoria, '→', newData.kategoria);
    }
    if (Number(oldData.cena) !== Number(newData.cena)) {
      changes.cena = { old: oldData.cena, new: newData.cena };
      console.log('🔍 Debug - Zmiana ceny:', oldData.cena, '→', newData.cena);
    }
    if (Boolean(oldData.aktywny) !== Boolean(newData.aktywny)) {
      changes.aktywny = { old: oldData.aktywny, new: newData.aktywny };
      console.log('🔍 Debug - Zmiana statusu aktywnego:', oldData.aktywny, '→', newData.aktywny);
    }
    
    // Utwórz czynność edycji jeśli jakieś zmiany
    console.log('🔍 Debug - Zmiany w produkcie:', changes);
    console.log('🔍 Debug - Liczba zmian:', Object.keys(changes).length);
    console.log('🔍 Debug - Zrzut danych:', _snapshot);
    console.log('🔍 Debug - Typ zrzutu danych:', typeof _snapshot);
    console.log('🔍 Debug - Czy zrzut istnieje:', _snapshot !== undefined && _snapshot !== null);
    
    if (Object.keys(changes).length > 0) {
      const userId = req.user.id; // ID zalogowanego pracownika
      
      // Przygotuj dodatkowe informacje o edycji
      const additionalInfo = {
        action: 'Edycja produktu',
        produkt_id: parseInt(id),
        produkt_nazwa: newData.nazwa,
        snapshot_data: _snapshot // Dodaj zrzut danych do czynności
      };
      
      console.log('🔍 Debug - Tworzenie czynności edycji produktu...');
      console.log('🔍 Debug - Funkcja createEditActivity dostępna:', typeof createEditActivity);
      await createEditActivity(db, 'produkt', parseInt(id), changes, userId, additionalInfo);
      console.log('✅ Debug - Czynność edycji produktu utworzona');
    } else {
      console.log('⚠️ Debug - Brak zmian w produkcie, czynność nie zostanie utworzona');
    }
    
    res.json(newData);
  } catch (err) {
    console.error('Błąd podczas edycji produktu:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas edycji produktu' });
  }
});

// GET produkt - pobieranie pojedynczego produktu
app.get('/api/produkty/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query('SELECT * FROM produkt WHERE id = $1', [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produkt nie został znaleziony' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Błąd podczas pobierania produktu:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania produktu' });
  }
});

// GET zamówienia produktu
app.get('/api/produkty/:id/zamowienia', async (req, res) => {
  try {
    const { id } = req.params;
    const limit = parseInt(req.query.limit) || 20;
    
    const query = `
      SELECT 
        z.id,
        z.status,
        z.wartosc_calkowita,
        z.notatki,
        z.data_utworzenia as created_at,
        pz.ilosc,
        pz.cena_jednostkowa,
        pr.imie,
        pr.nazwisko,
        k.nazwa_firmy,
        NULL as klient_imie,
        NULL as klient_nazwisko
      FROM zamowienie z
      JOIN pozycja_zamowienia pz ON z.id = pz.id_zamowienia
      JOIN pracownik pr ON z.id_pracownika = pr.id
      LEFT JOIN klient k ON z.id_klienta = k.id
      WHERE pz.id_produktu = $1
      ORDER BY z.data_utworzenia DESC
      LIMIT $2
    `;
    
    const result = await db.query(query, [id, limit]);
    res.json(result.rows);
  } catch (err) {
    console.error('Błąd podczas pobierania zamówień produktu:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania zamówień produktu' });
  }
});

// GET czynnosci/wizyty
app.get('/api/czynnosci/wizyty', async (req, res) => {
  try {
    const wizyty = await db.query(
      `SELECT * FROM czynnosc WHERE typ_czynnosci = 'Wizyta' ORDER BY data_dnia DESC, czas_start DESC LIMIT 10`
    );
    res.json(wizyty.rows);
  } catch (err) {
    console.error('Błąd podczas pobierania wizyt:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania wizyt' });
  }
});

// Endpoint do pobierania listy samochodów
app.get('/api/samochody', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT id, numer_rejestracyjny, vehicle_id, ostatnia_aktualizacja_raportu
      FROM samochod
      ORDER BY numer_rejestracyjny
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Błąd podczas pobierania samochodów:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania samochodów' });
  }
});

// Endpoint do pobierania raportów GPS dla wybranego samochodu
app.get('/api/samochody/:id/raporty', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query(`
      SELECT id, data_wgrania, data_poczatkowa, data_koncowa
      FROM RaportGPS
      WHERE id_samochodu = $1
      ORDER BY data_wgrania DESC
    `, [id]);
    res.json(result.rows);
  } catch (err) {
    console.error('Błąd podczas pobierania raportów GPS:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania raportów GPS' });
  }
});

// Endpoint do pobierania punktów GPS dla danego raportu
app.get('/api/raporty/:id/punkty', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query(`
      SELECT id, zdarzenie, lat, lon, data, czas, okres_komentarz, okolice, przebieg_km, pojazd_id, raport_id
      FROM punktgps
      WHERE raport_id = $1
      ORDER BY data, czas
    `, [id]);
    res.json(result.rows);
  } catch (err) {
    console.error('Błąd podczas pobierania punktów GPS:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania punktów GPS' });
  }
});

// Endpoint do pobierania punktów GPS z określonego okresu dla samochodu
app.get('/api/samochody/:id/punkty-gps', async (req, res) => {
  const { id } = req.params;
  const { data_od, data_do } = req.query;
  
  try {
    if (!data_od || !data_do) {
      return res.status(400).json({ error: 'Brak wymaganych parametrów data_od i data_do' });
    }

    const result = await db.query(`
      SELECT id, zdarzenie, lat, lon, data, czas, okres_komentarz, okolice, przebieg_km, pojazd_id, raport_id
      FROM punktgps
      WHERE pojazd_id = $1 
        AND data >= $2 
        AND data <= $3
      ORDER BY data, czas
    `, [id, data_od, data_do]);
    
    res.json(result.rows);
  } catch (err) {
    console.error('Błąd podczas pobierania punktów GPS dla samochodu:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania punktów GPS' });
  }
});

// Funkcja do obliczania odległości geograficznej między dwoma punktami (wzór haversine)
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  try {
    const R = 6371; // Promień Ziemi w kilometrach
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const distance = R * c; // Odległość w kilometrach
    return Math.round(distance * 1000); // Zwróć w metrach
  } catch (error) {
    console.error('Błąd obliczania odległości:', error);
    return null;
  }
};

// Funkcja do geokodowania adresu na współrzędne (używa OpenStreetMap Nominatim)
const geocodeAddress = async (address) => {
  try {
    if (!address || address.trim() === '') return null;
    
    console.log('🔍 Próba geokodowania adresu:', address);
    
    // Wyczyść adres z problematycznych elementów
    let cleanAddress = address
      .replace(/m\.\s*\d+/gi, '') // usuń "m. 39", "m.123" itp.
      .replace(/lok\.\s*\d+/gi, '') // usuń "lok. 39" itp.
      .replace(/ap\.\s*\d+/gi, '') // usuń "ap. 39" itp.
      .replace(/p\.\s*\d+/gi, '') // usuń "p. 39" itp.
      .replace(/,\s*,/g, ',') // usuń podwójne przecinki
      .replace(/^\s*,\s*/, '') // usuń przecinek na początku
      .replace(/,\s*$/, '') // usuń przecinek na końcu
      .trim();
    
    // Jeśli adres zawiera kod pocztowy ale nie ma miasta, spróbuj dodać miasto na podstawie kodu
    if (cleanAddress.match(/\d{2}-\d{3}/) && !cleanAddress.match(/[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+/)) {
      // Dodaj "Polska" na końcu jeśli nie ma kraju
      if (!cleanAddress.includes('Polska')) {
        cleanAddress += ', Polska';
      }
    }
    
    console.log('🧹 Wyczyczony adres:', cleanAddress);
    
    // Buduj pełny adres
    const fullAddress = `${cleanAddress}, Polska`;
    const encodedAddress = encodeURIComponent(fullAddress);
    
    console.log('🌍 Pełny adres do geokodowania:', fullAddress);
    
    // Użyj OpenStreetMap Nominatim API (darmowe, bez klucza API)
    const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodedAddress}&limit=1&countrycodes=pl`);
    
    if (!response.ok) {
      console.warn('❌ Błąd HTTP podczas geokodowania adresu:', address, 'Status:', response.status);
      return null;
    }
    
    const data = await response.json();
    console.log('📡 Odpowiedź z Nominatim:', data);
    
    if (data && data.length > 0) {
      const result = {
        lat: parseFloat(data[0].lat),
        lon: parseFloat(data[0].lon)
      };
      console.log('✅ Geokodowanie udane:', result);
      return result;
    }
    
    console.log('❌ Brak wyników geokodowania dla adresu:', address);
    return null;
  } catch (error) {
    console.error('❌ Błąd geokodowania adresu:', address, error);
    return null;
  }
};

// Endpoint do analizy porównawczej GPS z czynnościami
app.post('/api/analiza-gps', async (req, res) => {
  try {
    const { id_pracownika, data_od, data_do, id_samochodu } = req.body;
    
    if (!id_pracownika || !data_od || !data_do || !id_samochodu) {
      return res.status(400).json({ error: 'Brak wymaganych parametrów' });
    }

    // Pobierz czynności pracownika w danym okresie z danymi klienta (włącznie z adresem)
    const czynnosciQuery = `
      SELECT c.*, k.nazwa_firmy AS klient_nazwa, k.ulica AS klient_ulica, k.kod_pocztowy AS klient_kod_pocztowy, k.miasto AS klient_miasto, k.latitude AS klient_latitude, k.longitude AS klient_longitude
      FROM czynnosc c
      LEFT JOIN klient k ON c.id_klienta = k.id
      WHERE c.id_pracownika = $1 
        AND c.data_dnia >= $2 
        AND c.data_dnia <= $3
      ORDER BY c.data_dnia, c.czas_start
    `;
    const czynnosciResult = await db.query(czynnosciQuery, [id_pracownika, data_od, data_do]);
    const czynnosci = czynnosciResult.rows;

    console.log(`Pobrano ${czynnosci.length} czynności dla pracownika ${id_pracownika}`);

    // Pobierz punkty GPS z samochodu w danym okresie
    const gpsQuery = `
      SELECT id, zdarzenie, lat, lon, data, czas, okres_komentarz, okolice, przebieg_km
      FROM punktgps
      WHERE pojazd_id = $1 
        AND data >= $2 
        AND data <= $3
      ORDER BY data, czas
    `;
    
    console.log(`🔍 Pobieranie punktów GPS: samochód=${id_samochodu}, data_od=${data_od}, data_do=${data_do}`);
    const gpsResult = await db.query(gpsQuery, [id_samochodu, data_od, data_do]);
    const gpsPoints = gpsResult.rows;
    
    // Sprawdź czy zapytanie zwróciło jakieś wyniki
    if (gpsPoints.length === 0) {
      console.log(`⚠️  Zapytanie GPS nie zwróciło żadnych wyników!`);
      console.log(`   Sprawdzam czy istnieją punkty GPS dla samochodu ${id_samochodu}...`);
      
      // Sprawdź czy w ogóle istnieją punkty GPS dla tego samochodu
      const checkQuery = `SELECT COUNT(*) as count FROM punktgps WHERE pojazd_id = $1`;
      const checkResult = await db.query(checkQuery, [id_samochodu]);
      console.log(`   Łącznie punktów GPS dla samochodu ${id_samochodu}: ${checkResult.rows[0].count}`);
      
      // Sprawdź jakie daty są dostępne dla tego samochodu
      const datesQuery = `SELECT DISTINCT data FROM punktgps WHERE pojazd_id = $1 ORDER BY data LIMIT 10`;
      const datesResult = await db.query(datesQuery, [id_samochodu]);
      console.log(`   Dostępne daty dla samochodu ${id_samochodu}:`, datesResult.rows.map(r => r.data));
    }

    console.log(`Pobrano ${gpsPoints.length} punktów GPS dla samochodu ${id_samochodu}`);
    
    // Funkcja do normalizacji daty do formatu YYYY-MM-DD
    const normalizeDate = (dateStr) => {
      if (!dateStr) return null;
      
      try {
        // Jeśli to już format YYYY-MM-DD
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          return dateStr;
        }
        
        // Jeśli to format DD-MM-YYYY
        if (/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) {
          const [day, month, year] = dateStr.split('-');
          return `${year}-${month}-${day}`;
        }
        
        // Jeśli to format DD/MM/YYYY
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
          const [day, month, year] = dateStr.split('/');
          return `${year}-${month}-${day}`;
        }
        
        // Spróbuj sparsować jako Date
        const date = new Date(dateStr);
        if (!isNaN(date.getTime())) {
          return date.toISOString().split('T')[0];
        }
        
        console.warn('Nieznany format daty:', dateStr);
        return null;
      } catch (error) {
        console.error('Błąd normalizacji daty:', dateStr, error);
        return null;
      }
    };

    // Funkcja do konwersji czasu na minuty
    const convertTimeToMinutes = (timeStr) => {
      if (!timeStr) return 0;
      
      try {
        // Debug: sprawdź typ i zawartość
        console.log(`🔍 Konwersja czasu: "${timeStr}" (typ: ${typeof timeStr})`);
        
        // Jeśli to obiekt Date (np. z bazy danych)
        if (timeStr instanceof Date) {
          console.log(`   📅 Wykryto obiekt Date: ${timeStr}`);
          const hours = timeStr.getHours();
          const minutes = timeStr.getMinutes();
          const result = hours * 60 + minutes;
          console.log(`   ✅ Date konwersja: ${hours}:${minutes} → ${result} min`);
          return result;
        }
        
        // Jeśli to pełna data ISO (np. 2025-07-15T18:16:17.000Z)
        if (typeof timeStr === 'string' && timeStr.includes('T')) {
          console.log(`   📅 Wykryto format ISO z 'T': ${timeStr}`);
          const date = new Date(timeStr);
          if (!isNaN(date.getTime())) {
            const hours = date.getHours();
            const minutes = date.getMinutes();
            const result = hours * 60 + minutes;
            console.log(`   ✅ ISO konwersja: ${hours}:${minutes} → ${result} min`);
            return result;
          } else {
            console.log(`   ❌ Nie udało się sparsować daty ISO: ${timeStr}`);
          }
        }
        
        // Jeśli to string w formacie HH:MM:SS (np. 17:54:41, 20:16:17)
        if (typeof timeStr === 'string' && /^\d{1,2}:\d{2}:\d{2}$/.test(timeStr)) {
          console.log(`   🕐 Wykryto format HH:MM:SS: ${timeStr}`);
          const [hours, minutes] = timeStr.split(':').map(Number);
          if (!isNaN(hours) && !isNaN(minutes)) {
            const result = hours * 60 + minutes;
            console.log(`   ✅ HH:MM:SS konwersja: ${hours}:${minutes} → ${result} min`);
            return result;
          }
        }
        
        // Jeśli to string w formacie HH:MM (np. 18:16)
        if (typeof timeStr === 'string' && /^\d{1,2}:\d{2}$/.test(timeStr)) {
          console.log(`   🕐 Wykryto format HH:MM: ${timeStr}`);
          const [hours, minutes] = timeStr.split(':').map(Number);
          if (!isNaN(hours) && !isNaN(minutes)) {
            const result = hours * 60 + minutes;
            console.log(`   ✅ HH:MM konwersja: ${hours}:${minutes} → ${result} min`);
            return result;
          }
        }
        
        console.warn(`❌ Nieznany format czasu: "${timeStr}"`);
        return 0;
      } catch (error) {
        console.error('Błąd konwersji czasu:', timeStr, error);
        return 0;
      }
    };
    
    // Sprawdź przykładowe dane czasowe i daty
    if (czynnosci.length > 0) {
      console.log('Przykładowa czynność:', {
        id: czynnosci[0].id,
        czas_start: czynnosci[0].czas_start,
        typ_czas_start: typeof czynnosci[0].czas_start,
        czas_minuty: convertTimeToMinutes(czynnosci[0].czas_start),
        data_dnia: czynnosci[0].data_dnia,
        typ_data_dnia: typeof czynnosci[0].data_dnia,
        znormalizowana_data: normalizeDate(czynnosci[0].data_dnia)
      });
    }
    
    if (gpsPoints.length > 0) {
      console.log('Przykładowy punkt GPS:', {
        id: gpsPoints[0].id,
        czas: gpsPoints[0].czas,
        typ_czas: typeof gpsPoints[0].czas,
        czas_minuty: convertTimeToMinutes(gpsPoints[0].czas),
        data: gpsPoints[0].data,
        typ_data: typeof gpsPoints[0].data,
        znormalizowana_data: normalizeDate(gpsPoints[0].data)
      });
    }
    
    // Sprawdź unikalne formaty dat w punktach GPS
    const uniqueGpsDates = [...new Set(gpsPoints.map(gps => gps.data))];
    console.log('Unikalne daty w punktach GPS:', uniqueGpsDates.slice(0, 10));
    
    // Sprawdź unikalne formaty dat w czynnościach
    const uniqueCzynnoscDates = [...new Set(czynnosci.map(cz => cz.data_dnia))];
    console.log('Unikalne daty w czynnościach:', uniqueCzynnoscDates.slice(0, 10));
    
    // Sprawdź czy są jakieś wspólne daty
    const commonDates = uniqueGpsDates.filter(gpsDate => 
      uniqueCzynnoscDates.some(czDate => normalizeDate(gpsDate) === normalizeDate(czDate))
    );
    console.log('Wspólne daty między GPS a czynnościami:', commonDates);
    
    // Sprawdź przykładowe punkty GPS z datą 2025-07-15
    const gps20250715 = gpsPoints.filter(gps => normalizeDate(gps.data) === '2025-07-15');
    console.log(`Znaleziono ${gps20250715.length} punktów GPS z datą 2025-07-15`);
    if (gps20250715.length > 0) {
      console.log('Przykładowe punkty GPS z 2025-07-15:', gps20250715.slice(0, 3).map(gps => ({
        id: gps.id,
        czas: gps.czas,
        data: gps.data,
        czas_minuty: convertTimeToMinutes(gps.czas)
      })));
    }
    
    // Sprawdź przykładowe czynności z datą 2025-07-15
    const czynnosc20250715 = czynnosci.filter(cz => normalizeDate(cz.data_dnia) === '2025-07-15');
    console.log(`Znaleziono ${czynnosc20250715.length} czynności z datą 2025-07-15`);
    if (czynnosc20250715.length > 0) {
      console.log('Przykładowe czynności z 2025-07-15:', czynnosc20250715.slice(0, 3).map(cz => ({
        id: cz.id,
        czas_start: cz.czas_start,
        data_dnia: cz.data_dnia,
        czas_minuty: convertTimeToMinutes(cz.czas_start)
      })));
    }

    // Funkcja do znajdowania trzech najbliższych punktów GPS dla danej czynności
    const findNearestGpsPoints = async (czynnosc, gpsPoints) => {
      // Sprawdź czy czynność ma wymagane dane
      if (!czynnosc.czas_start || !czynnosc.data_dnia) {
        console.warn('Czynność bez wymaganych danych czasowych:', czynnosc.id);
        return [];
      }
      
      const czynnoscTime = convertTimeToMinutes(czynnosc.czas_start);
      const czynnoscDate = normalizeDate(czynnosc.data_dnia);
      
      // Jeśli nie udało się przekonwertować czasu lub daty, zwróć pustą tablicę
      if (czynnoscTime === 0 || !czynnoscDate) {
        console.warn('Nie udało się przekonwertować czasu lub daty czynności:', {
          czas: czynnosc.czas_start,
          data: czynnosc.data_dnia,
          znormalizowana_data: czynnoscDate
        });
        return [];
      }
      
      // Filtruj punkty GPS z tego samego dnia (używając znormalizowanych dat)
      const sameDayGps = gpsPoints.filter(gps => {
        const gpsDate = normalizeDate(gps.data);
        return gpsDate === czynnoscDate;
      });
      
      console.log(`Czynność ${czynnosc.id} (${czynnoscDate}): znaleziono ${sameDayGps.length} punktów GPS z tego samego dnia`);
      
      if (sameDayGps.length === 0) {
        console.log(`❌ Brak punktów GPS dla czynności ${czynnosc.id} z datą ${czynnoscDate}`);
        console.log(`   Czynność czas: ${czynnosc.czas_start} (${czynnoscTime} min)`);
        console.log(`   Dostępne daty GPS:`, [...new Set(gpsPoints.map(gps => normalizeDate(gps.data)))]);
        return [];
      }
      
      // Pobierz współrzędne klienta (z bazy danych lub geokoduj adres)
      let clientCoords = null;
      if (czynnosc.klient_latitude && czynnosc.klient_longitude) {
        // Użyj współrzędnych z bazy danych
        clientCoords = {
          lat: parseFloat(czynnosc.klient_latitude),
          lon: parseFloat(czynnosc.klient_longitude)
        };
        console.log(`📍 Użyto współrzędnych z bazy danych dla klienta ${czynnosc.klient_nazwa}: ${clientCoords.lat}, ${clientCoords.lon}`);
      } else if (czynnosc.klient_ulica) {
        // Geokoduj adres klienta jeśli nie ma współrzędnych w bazie
        let address = czynnosc.klient_ulica;
        if (czynnosc.klient_kod_pocztowy) {
          address += `, ${czynnosc.klient_kod_pocztowy}`;
        }
        if (czynnosc.klient_miasto) {
          address += ` ${czynnosc.klient_miasto}`;
        }
        
        clientCoords = await geocodeAddress(address);
        if (clientCoords) {
          console.log(`📍 Geokodowano adres klienta ${czynnosc.klient_nazwa}: ${address} → ${clientCoords.lat}, ${clientCoords.lon}`);
        } else {
          console.log(`❌ Nie udało się geokodować adresu klienta ${czynnosc.klient_nazwa}: ${address}`);
        }
      } else {
        console.log(`⚠️ Brak danych adresowych dla klienta ${czynnosc.klient_nazwa} - nie można obliczyć odległości geograficznych`);
      }
      
      // Oblicz różnicę czasową i odległość geograficzną dla każdego punktu GPS
      const gpsWithDiff = sameDayGps.map(gps => {
        const gpsTime = convertTimeToMinutes(gps.czas);
        const timeDiff = Math.abs(gpsTime - czynnoscTime);
        
        // Oblicz odległość geograficzną jeśli mamy współrzędne klienta i GPS
        let distance = null;
        if (clientCoords && gps.lat && gps.lon) {
          distance = calculateDistance(
            clientCoords.lat, 
            clientCoords.lon,
            parseFloat(gps.lat), 
            parseFloat(gps.lon)
          );
          console.log(`📏 Odległość od klienta ${czynnosc.klient_nazwa} do punktu GPS ${gps.id}: ${distance}m (czas: ${timeDiff} min)`);
        } else {
          console.log(`⚠️ Brak współrzędnych - nie można obliczyć odległości dla punktu GPS ${gps.id}`);
        }
        
        return {
          ...gps,
          timeDiff,
          czas_minuty: gpsTime,
          odleglosc_geograficzna: distance
        };
      }).filter(gps => gps.czas_minuty > 0); // Filtruj tylko punkty z poprawnym czasem
      
      // Sortuj po różnicy czasowej i weź 3 najbliższe
      return gpsWithDiff
        .sort((a, b) => a.timeDiff - b.timeDiff)
        .slice(0, 3)
        .map(gps => ({
          id: gps.id,
          zdarzenie: gps.zdarzenie,
          lat: gps.lat,
          lon: gps.lon,
          data: gps.data,
          czas: gps.czas,
          okres_komentarz: gps.okres_komentarz,
          okolice: gps.okolice,
          przebieg_km: gps.przebieg_km,
          roznica_czasowa: gps.timeDiff,
          roznica_czasowa_minuty: gps.timeDiff,
          odleglosc_geograficzna: gps.odleglosc_geograficzna
        }));
    };

    // Analiza początku i końca dnia
    const analizaDnia = {};
    const unikalneDaty = [...new Set(czynnosci.map(cz => normalizeDate(cz.data_dnia)))];
    
    unikalneDaty.forEach(data => {
      if (!data) return;
      
      // Czynności z tego dnia
      const czynnosciDnia = czynnosci.filter(cz => normalizeDate(cz.data_dnia) === data);
      const czynnoscCzasy = czynnosciDnia.map(cz => convertTimeToMinutes(cz.czas_start)).filter(t => t > 0);
      
      // Punkty GPS z tego dnia
      const gpsDnia = gpsPoints.filter(gps => normalizeDate(gps.data) === data);
      const gpsCzasy = gpsDnia.map(gps => convertTimeToMinutes(gps.czas)).filter(t => t > 0);
      
      if (czynnoscCzasy.length > 0 && gpsCzasy.length > 0) {
        const pierwszaCzynnosc = Math.min(...czynnoscCzasy);
        const ostatniaCzynnosc = Math.max(...czynnoscCzasy);
        const pierwszyGps = Math.min(...gpsCzasy);
        const ostatniGps = Math.max(...gpsCzasy);
        
        // Znajdź odpowiednie rekordy
        const pierwszaCzynnoscRecord = czynnosciDnia.find(cz => convertTimeToMinutes(cz.czas_start) === pierwszaCzynnosc);
        const ostatniaCzynnoscRecord = czynnosciDnia.find(cz => convertTimeToMinutes(cz.czas_start) === ostatniaCzynnosc);
        const pierwszyGpsRecord = gpsDnia.find(gps => convertTimeToMinutes(gps.czas) === pierwszyGps);
        const ostatniGpsRecord = gpsDnia.find(gps => convertTimeToMinutes(gps.czas) === ostatniGps);
        
        analizaDnia[data] = {
          data: data,
          start_dnia: {
            czynnosc: {
              id: pierwszaCzynnoscRecord?.id,
              czas: pierwszaCzynnoscRecord?.czas_start,
              opis: pierwszaCzynnoscRecord?.notatka || pierwszaCzynnoscRecord?.opis,
              klient: pierwszaCzynnoscRecord?.klient_nazwa,
              czas_minuty: pierwszaCzynnosc
            },
            gps: {
              id: pierwszyGpsRecord?.id,
              czas: pierwszyGpsRecord?.czas,
              lokalizacja: pierwszyGpsRecord?.okolice,
              czas_minuty: pierwszyGps,
              roznica_minuty: Math.abs(pierwszaCzynnosc - pierwszyGps)
            }
          },
          koniec_dnia: {
            czynnosc: {
              id: ostatniaCzynnoscRecord?.id,
              czas: ostatniaCzynnoscRecord?.czas_start,
              opis: ostatniaCzynnoscRecord?.notatka || ostatniaCzynnoscRecord?.opis,
              klient: ostatniaCzynnoscRecord?.klient_nazwa,
              czas_minuty: ostatniaCzynnosc
            },
            gps: {
              id: ostatniGpsRecord?.id,
              czas: ostatniGpsRecord?.czas,
              lokalizacja: ostatniGpsRecord?.okolice,
              czas_minuty: ostatniGps,
              roznica_minuty: Math.abs(ostatniaCzynnosc - ostatniGps)
            }
          },
          statystyki: {
            liczba_czynnosci: czynnosciDnia.length,
            liczba_punktow_gps: gpsDnia.length,
            czas_pracy_czynnosci: ostatniaCzynnosc - pierwszaCzynnosc,
            czas_pracy_gps: ostatniGps - pierwszyGps
          }
        };
        
        console.log(`📊 Analiza dnia ${data}:`);
        console.log(`   Start: Czynność ${pierwszaCzynnoscRecord?.id} (${pierwszaCzynnosc} min) vs GPS ${pierwszyGpsRecord?.id} (${pierwszyGps} min) - różnica: ${Math.abs(pierwszaCzynnosc - pierwszyGps)} min`);
        console.log(`   Koniec: Czynność ${ostatniaCzynnoscRecord?.id} (${ostatniaCzynnosc} min) vs GPS ${ostatniGpsRecord?.id} (${ostatniGps} min) - różnica: ${Math.abs(ostatniaCzynnosc - ostatniGps)} min`);
      }
    });
    
    // Analiza porównawcza z szczegółowymi dopasowaniami
    const rozbieznosci = [];
    const szczegoloweDopasowania = [];
    
    // Dla każdej czynności znajdź trzy najbliższe punkty GPS
    for (const cz of czynnosci) {
      try {
        const nearestGps = await findNearestGpsPoints(cz, gpsPoints);
        const hasCloseMatch = nearestGps.some(gps => gps.roznica_czasowa <= 30);
        
        szczegoloweDopasowania.push({
          czynnosc: {
            id: cz.id,
            typ_czynnosci: cz.typ_czynnosci,
            opis: cz.notatka,
            data_dnia: cz.data_dnia,
            czas_start: cz.czas_start,
            czas_koniec: cz.czas_koniec,
            klient_nazwa: cz.klient_nazwa,
            czas_trwania: cz.czas_trwania
          },
          najblizsze_gps: nearestGps,
          ma_dopasowanie: hasCloseMatch,
          najlepsze_dopasowanie: nearestGps.length > 0 ? nearestGps[0] : null
        });
        
        // Dodaj do rozbieżności jeśli nie ma bliskiego dopasowania
        if (!hasCloseMatch) {
          rozbieznosci.push({
            data: cz.data_dnia,
            typ: 'brak_gps',
            opis: `Brak bliskiego punktu GPS dla wizyty o ${cz.czas_start}`,
            czas_czynnosci: cz.czas_start,
            klient: cz.klient_nazwa || 'Brak klienta',
            najlepsze_dopasowanie: nearestGps.length > 0 ? nearestGps[0] : null
          });
        }
      } catch (error) {
        console.error('Błąd podczas przetwarzania czynności:', cz.id, error);
        // Dodaj czynność z błędem jako rozbieżność
        rozbieznosci.push({
          data: cz.data_dnia,
          typ: 'brak_gps',
          opis: `Błąd przetwarzania czynności: ${cz.czas_start}`,
          czas_czynnosci: cz.czas_start,
          klient: cz.klient_nazwa || 'Brak klienta'
        });
      }
    }

    // Sprawdź punkty GPS bez odpowiadających czynności
    gpsPoints.forEach(gps => {
      try {
        const gpsDate = normalizeDate(gps.data);
        const matchingCzynnosc = czynnosci.find(cz => {
          const czDate = normalizeDate(cz.data_dnia);
          return czDate === gpsDate &&
                 Math.abs(convertTimeToMinutes(cz.czas_start) - convertTimeToMinutes(gps.czas)) <= 30;
        });

        if (!matchingCzynnosc) {
          rozbieznosci.push({
            data: gps.data,
            typ: 'brak_wizyty',
            opis: `Brak czynności dla punktu GPS o ${gps.czas}`,
            czas_gps: gps.czas,
            lokalizacja: gps.okolice || 'Brak lokalizacji'
          });
        }
      } catch (error) {
        console.error('Błąd podczas przetwarzania punktu GPS:', gps.id, error);
      }
    });

    // Oblicz statystyki
    const lacznyCzasPracy = czynnosci.reduce((total, cz) => {
      if (cz.czas_trwania) return total + cz.czas_trwania;
      if (cz.czas_start && cz.czas_koniec) {
        const start = convertTimeToMinutes(cz.czas_start);
        const end = convertTimeToMinutes(cz.czas_koniec);
        return total + (end - start);
      }
      return total;
    }, 0);

    const lacznyCzasGPS = gpsPoints.length * 15; // 15 minut na punkt
    const totalChecks = czynnosci.length + gpsPoints.length;
    const matches = totalChecks - rozbieznosci.length;
    const zgodnoscGps = totalChecks > 0 ? Math.round((matches / totalChecks) * 100) : 100;

    // Statystyki odległości geograficznych
    const wszystkieOdleglosci = szczegoloweDopasowania
      .flatMap(dopasowanie => dopasowanie.najblizsze_gps)
      .filter(gps => gps.odleglosc_geograficzna !== null && gps.odleglosc_geograficzna !== undefined)
      .map(gps => gps.odleglosc_geograficzna);

    const statystykiOdleglosci = {
      liczba_obliczonych_odleglosci: wszystkieOdleglosci.length,
      srednia_odleglosc: wszystkieOdleglosci.length > 0 ? Math.round(wszystkieOdleglosci.reduce((a, b) => a + b, 0) / wszystkieOdleglosci.length) : 0,
      min_odleglosc: wszystkieOdleglosci.length > 0 ? Math.min(...wszystkieOdleglosci) : 0,
      max_odleglosc: wszystkieOdleglosci.length > 0 ? Math.max(...wszystkieOdleglosci) : 0,
      liczba_bliskich_odleglosci: wszystkieOdleglosci.filter(d => d <= 100).length,
      liczba_srednich_odleglosci: wszystkieOdleglosci.filter(d => d > 100 && d <= 500).length,
      liczba_dalekich_odleglosci: wszystkieOdleglosci.filter(d => d > 500).length
    };

    const analiza = {
      id: Date.now(),
      id_pracownika: parseInt(id_pracownika),
      data_analizy: new Date().toISOString(),
      zgodnosc_gps: zgodnoscGps,
      rozbieznosci,
      szczegolowe_dopasowania: szczegoloweDopasowania,
      analiza_dnia: analizaDnia,
      podsumowanie: {
        laczny_czas_pracy: lacznyCzasPracy,
        laczny_czas_gps: lacznyCzasGPS,
        liczba_wizyt: czynnosci.length,
        liczba_punktow_gps: gpsPoints.length
      },
      statystyki_odleglosci: statystykiOdleglosci,
      szczegoly: {
        czynnosci,
        gps_points: gpsPoints
      }
    };

    res.json(analiza);
  } catch (err) {
    console.error('Błąd podczas analizy GPS:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas analizy GPS' });
  }
});

// Nowy endpoint do importu CSV z punktami GPS
app.post('/api/upload-gps', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Brak pliku CSV' });
  }

  const filePath = req.file.path;
  let fileContent = fs.readFileSync(filePath, 'utf8');
  fs.unlinkSync(filePath);

  // Usuwanie BOM i normalizacja końców linii
  fileContent = fileContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Automatyczne wykrywanie separatora
  let separator = fileContent.includes(';') ? ';' : ',';

  // Parsowanie CSV
  parse(fileContent, { delimiter: separator, relax_column_count: true, trim: true, skip_empty_lines: true }, async (err, records) => {
    if (err) {
      return res.status(400).json({ error: 'Błąd czytania CSV', details: err.message });
    }

    // Usuwanie spacji/tabulatorów z nagłówków
    let headers = Object.keys(records[0] || {}).map(h => h.replace(/^[ \t]+|[ \t]+$/g, ''));
    // Oczekiwane nagłówki
    const requiredHeaders = ['Zdarzenie', 'LAT', 'LON', 'Data', 'Czas', 'Okres (komentarz)', 'Okolice', 'Przebieg (km)', 'id'];
    // Mapowanie nagłówków do oczekiwanych
    const headerMap = {};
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
      return res.status(400).json({ error: 'Brak wymaganych nagłówków w pliku CSV', missing });
    }

    // Walidacja i przygotowanie danych
    const points = [];
    let minDate = null, maxDate = null, pojazdId = null;
    let invalidRows = [];
    records.forEach((row, idx) => {
      // Mapuj klucze na oczekiwane nagłówki
      const mappedRow = {};
      Object.keys(row).forEach(k => {
        if (headerMap[k]) mappedRow[headerMap[k]] = (row[k] || '').toString().trim();
      });

      // Pomijaj puste wiersze
      if (Object.values(mappedRow).every(v => !v)) return;

      // Sprawdź liczbę kolumn
      if (Object.keys(mappedRow).length !== requiredHeaders.length) {
        invalidRows.push(idx + 2); // +2 bo 0 = nagłówek, 1 = pierwszy wiersz danych
        return;
      }

      // Sprawdź wymagane pola
      if (!mappedRow['LAT'] || !mappedRow['LON'] || !mappedRow['Data'] || !mappedRow['Czas'] || !mappedRow['id']) {
        invalidRows.push(idx + 2);
        return;
      }

      if (!pojazdId) pojazdId = mappedRow['id'];
      const dataVal = mappedRow['Data'];
      if (dataVal) {
        if (!minDate || dataVal < minDate) minDate = dataVal;
        if (!maxDate || dataVal > maxDate) maxDate = dataVal;
      }
      points.push(mappedRow);
    });

    if (!pojazdId || points.length === 0) {
      return res.status(400).json({ error: 'Brak poprawnych danych w pliku CSV', invalidRows });
    }

    // Import do bazy
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      // Tworzenie nowego raportu
      const insertRaport = await client.query(
        `INSERT INTO RaportGPS (id_samochodu, data_wgrania, data_poczatkowa, data_koncowa)
         VALUES ($1, NOW(), $2, $3) RETURNING id`,
        [pojazdId, minDate, maxDate]
      );
      const raportId = insertRaport.rows[0].id;

      // Wstawianie punktów GPS
      for (const row of points) {
        await client.query(
          `INSERT INTO punktGPS
          (zdarzenie, lat, lon, data, czas, okres_komentarz, okolice, przebieg_km, pojazd_id, raport_id)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            row['Zdarzenie'],
            row['LAT'],
            row['LON'],
            row['Data'],
            row['Czas'],
            row['Okres (komentarz)'],
            row['Okolice'],
            row['Przebieg (km)'],
            row['id'],
            raportId
          ]
        );
      }
      await client.query('COMMIT');
      res.json({ status: 'ok', raport_id: raportId, liczba_punktow: points.length, invalidRows });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(500).json({ error: 'Błąd podczas importu punktów GPS', details: err.message });
    } finally {
      client.release();
    }
    });
});

// Endpoint do batch importu CSV (optymalizacja)
app.post('/api/import-csv-batch', async (req, res) => {
  try {
    const { records } = req.body;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'Brak rekordów do importu.' });
    }

    // --- DODANE: automatyczna konwersja Sgeo/Dgeo na LAT/LON jeśli trzeba ---
    function convertCoordinates(sgeo, dgeo) {
      try {
        if (!sgeo || !dgeo) return { lat: '0', lon: '0' };
        const cleanSgeo = sgeo.trim().replace(/^['"]|['"]$/g, '');
        const cleanDgeo = dgeo.trim().replace(/^['"]|['"]$/g, '');
        const latMatch = cleanSgeo.match(/N\s*(\d+)°(\d+)'(\d+),?(\d+)?/);
        const lonMatch = cleanDgeo.match(/E\s*(\d+)°(\d+)'(\d+),?(\d+)?/);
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
        return { lat: '0', lon: '0' };
      }
    }
    // Przejdź po wszystkich rekordach i uzupełnij LAT/LON jeśli trzeba
    let convertedCount = 0;
    for (const row of records) {
      if ((!row['LAT'] || !row['LON']) && row['Sgeo'] && row['Dgeo']) {
        const coords = convertCoordinates(row['Sgeo'], row['Dgeo']);
        row['LAT'] = coords.lat;
        row['LON'] = coords.lon;
        convertedCount++;
      }
    }
    if (convertedCount > 0) {
      console.log(`📈 Skonwertowano ${convertedCount} rekordów z Sgeo/Dgeo na LAT/LON`);
    }
    // --- KONIEC DODANEGO ---

    // Pobierz mapowanie vehicle_id -> id z bazy
    const result = await db.query('SELECT id, vehicle_id FROM samochod WHERE vehicle_id IS NOT NULL');
    const vehicleIdMap = {};
    result.rows.forEach(row => {
      vehicleIdMap[row.vehicle_id] = row.id;
    });

    // Grupuj rekordy po vehicle_id
    const grouped = {};
    for (const row of records) {
      const vehicleId = row['id'];
      if (!grouped[vehicleId]) grouped[vehicleId] = [];
      grouped[vehicleId].push(row);
    }

    // Sprawdź, czy wszystkie vehicle_id istnieją w bazie
    const missingVehicleIds = Object.keys(grouped).filter(vid => !vehicleIdMap[vid]);
    if (missingVehicleIds.length > 0) {
      console.log('Brakujące vehicle_id w bazie:', missingVehicleIds);
      console.log('Dostępne vehicle_id w bazie:', Object.keys(vehicleIdMap));
      console.log('Przykładowe rekordy z CSV:', records.slice(0, 3));
      return res.status(400).json({ 
        error: 'Brakujące pojazdy w bazie', 
        missing_vehicle_ids: missingVehicleIds,
        available_vehicle_ids: Object.keys(vehicleIdMap),
        message: 'Dodaj brakujące pojazdy do bazy przed importem.'
      });
    }

    const client = await db.pool.connect();
    const raporty = [];
    let total = 0;
    try {
      await client.query('BEGIN');
      for (const vehicleId of Object.keys(grouped)) {
        const dbId = vehicleIdMap[vehicleId];
        const points = grouped[vehicleId];
        // Wyznacz zakres dat dla tego pojazdu
        let minDate = null, maxDate = null;
        for (const row of points) {
          const dataVal = row['Data'];
          const isoDate = convertDatePLtoISO(dataVal) || dataVal;
          if (isoDate) {
            if (!minDate || isoDate < minDate) minDate = isoDate;
            if (!maxDate || isoDate > maxDate) maxDate = isoDate;
          }
        }
        // Tworzenie raportu dla pojazdu
        const insertRaport = await client.query(
          `INSERT INTO RaportGPS (id_samochodu, data_wgrania, data_poczatkowa, data_koncowa)
           VALUES ($1, NOW(), $2, $3) RETURNING id`,
          [dbId, minDate, maxDate]
        );
        const raportId = insertRaport.rows[0].id;
        // Przygotuj batch insert
        const values = [];
        const params = [];
        let idx = 1;
        for (const row of points) {
          values.push(`($${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++})`);
          params.push(
            row['Zdarzenie'],
            row['LAT'],
            row['LON'],
            convertDatePLtoISO(row['Data']) || row['Data'],
            row['Czas'],
            row['Okres (komentarz)'],
            row['Okolice'],
            row['Przebieg (km)'],
            dbId, // poprawka: id z bazy, nie vehicleId z CSV
            raportId
          );
        }
        const sql = `INSERT INTO punktGPS
          (zdarzenie, lat, lon, data, czas, okres_komentarz, okolice, przebieg_km, pojazd_id, raport_id)
          VALUES ${values.join(',')}`;
        await client.query(sql, params);
        raporty.push({ pojazd_id: vehicleId, raport_id: raportId, liczba_punktow: points.length });
        total += points.length;
      }
      await client.query('COMMIT');
      res.json({ status: 'ok', raporty, liczba_punktow: total });
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('Błąd podczas importu punktów GPS (transakcja):', err);
      res.status(500).json({ error: 'Błąd podczas importu punktów GPS', details: err.message });
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Błąd serwera w /api/import-csv-batch:', err);
    res.status(500).json({ error: 'Błąd serwera', details: err.message });
  }
});

// Funkcja pomocnicza do parsowania LAT/LON
function parseLatLon(val) {
  // Przykład: "N 52°,13433" lub "E 21°,06503"
  if (!val) return null;
  const match = val.match(/[NSWE]\s*(\d+)°,(\d+)/);
  if (!match) return null;
  const deg = parseInt(match[1]);
  const frac = parseInt(match[2]);
  // Zamiana na format dziesiętny
  return deg + frac / 100000;
}

// Funkcja pomocnicza do próby konwersji na UTF-8
function tryConvertToUtf8(buffer) {
  let text = buffer.toString('utf8');
  if (text.includes('')) {
    // Spróbuj Windows-1250
    text = iconv.decode(buffer, 'windows-1250');
  }
  return text;
}

// Funkcja konwertująca datę z DD.MM.YYYY na YYYY-MM-DD
function convertDatePLtoISO(dateStr) {
  if (!dateStr) return null;
  const [d, m, y] = dateStr.split('.');
  if (!d || !m || !y) return null;
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

// Funkcja pomocnicza do zamiany pustych stringów na null
function emptyToNull(val) {
  return val === "" ? null : val;
}

// Endpoint do podglądu pliku CSV przed importem
app.post('/api/preview-csv', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Brak pliku CSV' });
  }

  const filePath = req.file.path;
  try {
    const fileBuffer = fs.readFileSync(filePath);
    fs.unlinkSync(filePath);
    let fileContent = tryConvertToUtf8(fileBuffer);
    res.json({ 
      content: fileContent,
      size: fileContent.length,
      lines: fileContent.split('\n').length
    });
  } catch (err) {
    fs.unlinkSync(filePath);
    res.status(500).json({ error: 'Błąd podczas czytania pliku', details: err.message });
  }
});

// Endpoint do sprawdzania dostępnych parserów
app.get('/api/parsers', (req, res) => {
  try {
    const parserManager = new ParserManager();
    const parsers = parserManager.getAvailableParsers();
    res.json({ parsers });
  } catch (error) {
    console.error('Błąd podczas pobierania parserów:', error);
    res.status(500).json({ 
      error: 'Błąd serwera podczas pobierania parserów', 
      details: error.message 
    });
  }
});

// Endpoint do sprawdzania duplikatów w pliku CSV
app.post('/api/check-duplicates', async (req, res) => {
  try {
    const { points, vehicleId } = req.body;
    
    if (!points || !Array.isArray(points) || points.length === 0) {
      return res.status(400).json({ error: 'Brak punktów do sprawdzenia' });
    }
    
    if (!vehicleId) {
      return res.status(400).json({ error: 'Brak ID pojazdu' });
    }

    const duplicateChecker = new DuplicateChecker();
    const result = await duplicateChecker.checkDuplicates(points, vehicleId);
    const report = duplicateChecker.generateReport(result);

    res.json({
      success: true,
      duplicates: result,
      report: report
    });
  } catch (error) {
    console.error('Błąd podczas sprawdzania duplikatów:', error);
    res.status(500).json({ 
      error: 'Błąd serwera podczas sprawdzania duplikatów', 
      details: error.message 
    });
  }
});

// Endpoint do deduplikacji już zaimportowanych danych
app.post('/api/deduplicate-database', async (req, res) => {
  try {
    const { vehicleId, strategy = 'remove' } = req.body; // remove, replace
    
    if (!vehicleId) {
      return res.status(400).json({ error: 'Brak ID pojazdu' });
    }

    // Znajdź pojazd w bazie
    const vehicleResult = await db.query(
      'SELECT id FROM samochod WHERE vehicle_id = $1',
      [vehicleId]
    );

    if (vehicleResult.rows.length === 0) {
      return res.status(400).json({ error: 'Pojazd nie istnieje w bazie danych' });
    }

    const dbVehicleId = vehicleResult.rows[0].id;

    if (strategy === 'remove') {
      // Sprawdź ile punktów ma pojazd przed deduplikacją
      const countBefore = await db.query(
        'SELECT COUNT(*) as count FROM punktgps WHERE pojazd_id = $1',
        [dbVehicleId]
      );
      console.log(`🔍 Przed deduplikacją: ${countBefore.rows[0].count} punktów dla pojazdu ${vehicleId}`);
      
      // Sprawdź przykładowe dane
      const sampleData = await db.query(`
        SELECT zdarzenie, lat, lon, data, czas, okolice, okres_komentarz, przebieg_km
        FROM punktgps 
        WHERE pojazd_id = $1 
        LIMIT 5
      `, [dbVehicleId]);
      console.log('🔍 Przykładowe dane:', sampleData.rows);
      
      // Usuń duplikaty, zostawiając tylko pierwszy wystąpienie każdego punktu
      const result = await db.query(`
        DELETE FROM punktgps 
        WHERE id NOT IN (
          SELECT MIN(id) 
          FROM punktgps 
          WHERE pojazd_id = $1 
          GROUP BY zdarzenie, lat, lon, data, czas, COALESCE(okolice, ''), COALESCE(okres_komentarz, ''), COALESCE(przebieg_km, 0)
        ) 
        AND pojazd_id = $1
      `, [dbVehicleId]);
      
      console.log(`🔍 Usunięto ${result.rowCount} duplikatów`);

      // Usuń puste raporty (bez punktów GPS)
      const emptyReportsResult = await db.query(`
        DELETE FROM RaportGPS 
        WHERE id_samochodu = $1 
        AND id NOT IN (
          SELECT DISTINCT raport_id 
          FROM punktgps 
          WHERE pojazd_id = $1
        )
      `, [dbVehicleId]);

      res.json({
        success: true,
        message: `Usunięto duplikaty dla pojazdu ${vehicleId}`,
        removedDuplicates: result.rowCount,
        removedEmptyReports: emptyReportsResult.rowCount,
        totalRemoved: result.rowCount + emptyReportsResult.rowCount
      });
    } else {
      res.status(400).json({ error: 'Nieobsługiwana strategia deduplikacji' });
    }
  } catch (error) {
    console.error('Błąd podczas deduplikacji bazy danych:', error);
    res.status(500).json({ 
      error: 'Błąd serwera podczas deduplikacji', 
      details: error.message 
    });
  }
});

// Endpoint do usuwania pustych raportów
app.post('/api/clean-empty-reports', async (req, res) => {
  try {
    const { vehicleId } = req.body;
    
    if (!vehicleId) {
      return res.status(400).json({ error: 'Brak ID pojazdu' });
    }

    // Znajdź pojazd w bazie
    const vehicleResult = await db.query(
      'SELECT id FROM samochod WHERE vehicle_id = $1',
      [vehicleId]
    );

    if (vehicleResult.rows.length === 0) {
      return res.status(400).json({ error: 'Pojazd nie istnieje w bazie danych' });
    }

    const dbVehicleId = vehicleResult.rows[0].id;

    // Usuń puste raporty (bez punktów GPS)
    const result = await db.query(`
      DELETE FROM RaportGPS 
      WHERE id_samochodu = $1 
      AND id NOT IN (
        SELECT DISTINCT raport_id 
        FROM punktgps 
        WHERE pojazd_id = $1
      )
    `, [dbVehicleId]);

    res.json({
      success: true,
      message: `Usunięto puste raporty dla pojazdu ${vehicleId}`,
      removedCount: result.rowCount
    });
  } catch (error) {
    console.error('Błąd podczas usuwania pustych raportów:', error);
    res.status(500).json({ 
      error: 'Błąd serwera podczas usuwania pustych raportów', 
      details: error.message 
    });
  }
});

// Endpoint do parsowania pliku CSV (bez importu do bazy) - nowy system z wieloma parserami
app.post('/api/parse-csv', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Brak pliku CSV' });
  }

  const filePath = req.file.path;
  const fileBuffer = fs.readFileSync(filePath);
  fs.unlinkSync(filePath);
  let fileContent = tryConvertToUtf8(fileBuffer);

  try {
    // Użyj nowego systemu parserów
    const parserManager = new ParserManager();
    const result = await parserManager.parseFile(fileContent);
    
    if (result.success) {
      res.json({
        ...result.data,
        parser: result.parser,
        success: true
      });
    } else {
      res.status(400).json({
        error: result.error.message,
        details: result.error.details,
        triedParsers: result.error.triedParsers,
        success: false
      });
    }
  } catch (error) {
    console.error('Błąd podczas parsowania CSV:', error);
    res.status(500).json({ 
      error: 'Błąd serwera podczas parsowania CSV', 
      details: error.message 
    });
  }
});

// Endpoint logowania
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email i hasło są wymagane.' });
  }
  try {
    const result = await db.query('SELECT * FROM pracownik WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Nieprawidłowy email lub hasło.' });
    }
    const user = result.rows[0];
    if (!user.haslo_hash) {
      return res.status(401).json({ error: 'Brak hasła dla użytkownika.' });
    }
    const isMatch = await bcrypt.compare(password, user.haslo_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Nieprawidłowy email lub hasło.' });
    }
    // Generuj token JWT
    const token = jwt.sign({ id: user.id, imie: user.imie, nazwisko: user.nazwisko, email: user.email, rola: user.rola }, JWT_SECRET, { expiresIn: '12h' });
    res.json({
      token,
      user: {
        id: user.id,
        imie: user.imie,
        nazwisko: user.nazwisko,
        email: user.email,
        rola: user.rola
      }
    });
  } catch (err) {
    console.error('Błąd logowania:', err);
    res.status(500).json({ error: 'Błąd serwera podczas logowania.' });
  }
});

// Middleware do autoryzacji JWT
function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Brak tokena autoryzacyjnego.' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Nieprawidłowy token.' });
  }
}

// Endpoint zmiany hasła
app.post('/api/change-password', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ error: 'Stare i nowe hasło są wymagane.' });
  }
  try {
    const result = await db.query('SELECT haslo_hash FROM pracownik WHERE id = $1', [userId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Użytkownik nie znaleziony.' });
    }
    const user = result.rows[0];
    const isMatch = await bcrypt.compare(oldPassword, user.haslo_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Stare hasło jest nieprawidłowe.' });
    }
    const newHash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE pracownik SET haslo_hash = $1 WHERE id = $2', [newHash, userId]);
    res.json({ success: true, message: 'Hasło zostało zmienione.' });
  } catch (err) {
    console.error('Błąd zmiany hasła:', err);
    res.status(500).json({ error: 'Błąd serwera podczas zmiany hasła.' });
  }
});

// Endpoint do geokodowania adresu
app.post('/api/geocode', async (req, res) => {
  console.log('🔍 Otrzymano żądanie geokodowania:', req.body);
  try {
    const { address } = req.body;
    
    if (!address) {
      console.log('❌ Brak adresu w żądaniu');
      return res.status(400).json({ error: 'Adres jest wymagany' });
    }
    
    console.log('📍 Geokodowanie adresu:', address);
    const coords = await geocodeAddress(address);
    
    if (coords) {
      console.log('✅ Geokodowanie udane:', coords);
      res.json({ 
        success: true, 
        latitude: coords.lat, 
        longitude: coords.lon,
        address: address
      });
    } else {
      console.log('❌ Geokodowanie nieudane dla adresu:', address);
      res.status(404).json({ 
        success: false, 
        error: 'Nie udało się geokodować adresu',
        address: address
      });
    }
  } catch (err) {
    console.error('❌ Błąd podczas geokodowania:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas geokodowania adresu' });
  }
});

// Test endpoint do sprawdzenia czy serwer działa
app.get('/api/test', (req, res) => {
  console.log('🧪 Test endpoint został wywołany');
  res.json({ message: 'Serwer działa poprawnie!', timestamp: new Date().toISOString() });
});

app.post('/api/klienci', async (req, res) => {
  try {
    const {
      nazwa_firmy,
      nip,
      regon,
      ulica,
      kod_pocztowy,
      miasto,
      kraj = 'Polska',
      telefon,
      email,
      indeks,
      status,
      latitude,
      longitude
    } = req.body;

    // Walidacja wymaganych pól
    if (!nazwa_firmy || !email) {
      return res.status(400).json({ error: 'Pole nazwa_firmy i email są wymagane.' });
    }

    // Zapis do bazy
    const insertQuery = `
      INSERT INTO klient (nazwa_firmy, nip, regon, ulica, kod_pocztowy, miasto, kraj, telefon, email, indeks, status, latitude, longitude)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING id
    `;
    const params = [
      nazwa_firmy,
      nip || null,
      regon || null,
      ulica || null,
      kod_pocztowy || null,
      miasto || null,
      kraj || 'Polska',
      telefon || null,
      email,
      indeks ? parseInt(indeks) : null,
      status || 'aktywny',
      latitude || null,
      longitude || null
    ];
    const result = await db.query(insertQuery, params);
    res.status(201).json({ success: true, id: result.rows[0].id });
  } catch (err) {
    console.error('Błąd podczas dodawania klienta:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas dodawania klienta.' });
  }
}); 

// GET szczegóły klienta
app.get('/api/klienci/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query(`
      SELECT 
        id,
        nazwa_firmy,
        nip,
        regon,
        ulica,
        kod_pocztowy,
        miasto,
        kraj,
        telefon,
        email,
        indeks,
        status,
        latitude,
        longitude
      FROM klient 
      WHERE id = $1
    `, [id]);
    
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Nie znaleziono klienta' });
    }
    
    const klient = result.rows[0];
    const mappedKlient = {
      ...klient,
      nazwa: klient.nazwa_firmy, // alias dla kompatybilności
      status: klient.status || 'aktywny', // status z bazy danych lub domyślny
      adres: `${klient.ulica}, ${klient.kod_pocztowy} ${klient.miasto}`,
      data_utworzenia: new Date().toISOString() // domyślna data
    };
    
    res.json(mappedKlient);
  } catch (err) {
    console.error('Błąd podczas pobierania szczegółów klienta:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania szczegółów klienta.' });
  }
});

// DELETE klienta
app.delete('/api/klienci/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query('DELETE FROM klient WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Nie znaleziono klienta' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Błąd podczas usuwania klienta:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas usuwania klienta.' });
  }
});

// PUT (edycja) klienta
app.put('/api/klienci/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      nazwa_firmy,
      nip,
      regon,
      ulica,
      kod_pocztowy,
      miasto,
      kraj = 'Polska',
      telefon,
      email,
      indeks,
      status,
      latitude,
      longitude,
      _snapshot // Zrzut danych przed edycją
    } = req.body;
    
    // Walidacja wymaganych pól
    if (!nazwa_firmy || !email) {
      return res.status(400).json({ error: 'Pole nazwa_firmy i email są wymagane.' });
    }
    
    // Pobierz stare dane klienta
    const oldDataResult = await db.query('SELECT * FROM klient WHERE id = $1', [id]);
    if (oldDataResult.rows.length === 0) {
      return res.status(404).json({ error: 'Nie znaleziono klienta' });
    }
    
    const oldData = oldDataResult.rows[0];
    
    const updateQuery = `
      UPDATE klient SET
        nazwa_firmy = $1,
        nip = $2,
        regon = $3,
        ulica = $4,
        kod_pocztowy = $5,
        miasto = $6,
        kraj = $7,
        telefon = $8,
        email = $9,
        indeks = $10,
        status = $11,
        latitude = $12,
        longitude = $13
      WHERE id = $14
      RETURNING *
    `;
    const params = [
      nazwa_firmy,
      nip || null,
      regon || null,
      ulica || null,
      kod_pocztowy || null,
      miasto || null,
      kraj || 'Polska',
      telefon || null,
      email,
      indeks ? parseInt(indeks) : null,
      status || 'aktywny',
      latitude || null,
      longitude || null,
      id
    ];
    const result = await db.query(updateQuery, params);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Nie znaleziono klienta' });
    }
    
    const newData = result.rows[0];
    
    // Loguj zmiany do historii edycji
    const changes = {};
    if (oldData.nazwa_firmy !== newData.nazwa_firmy) {
      changes.nazwa_firmy = { old: oldData.nazwa_firmy, new: newData.nazwa_firmy };
    }
    if (oldData.nip !== newData.nip) {
      changes.nip = { old: oldData.nip, new: newData.nip };
    }
    if (oldData.regon !== newData.regon) {
      changes.regon = { old: oldData.regon, new: newData.regon };
    }
    if (oldData.ulica !== newData.ulica) {
      changes.ulica = { old: oldData.ulica, new: newData.ulica };
    }
    if (oldData.kod_pocztowy !== newData.kod_pocztowy) {
      changes.kod_pocztowy = { old: oldData.kod_pocztowy, new: newData.kod_pocztowy };
    }
    if (oldData.miasto !== newData.miasto) {
      changes.miasto = { old: oldData.miasto, new: newData.miasto };
    }
    if (oldData.kraj !== newData.kraj) {
      changes.kraj = { old: oldData.kraj, new: newData.kraj };
    }
    if (oldData.telefon !== newData.telefon) {
      changes.telefon = { old: oldData.telefon, new: newData.telefon };
    }
    if (oldData.email !== newData.email) {
      changes.email = { old: oldData.email, new: newData.email };
    }
    if (oldData.indeks !== newData.indeks) {
      changes.indeks = { old: oldData.indeks, new: newData.indeks };
    }
    if (oldData.status !== newData.status) {
      changes.status = { old: oldData.status, new: newData.status };
    }
    if (oldData.latitude !== newData.latitude) {
      changes.latitude = { old: oldData.latitude, new: newData.latitude };
    }
    if (oldData.longitude !== newData.longitude) {
      changes.longitude = { old: oldData.longitude, new: newData.longitude };
    }
    
    // Utwórz czynność edycji jeśli jakieś zmiany
    if (Object.keys(changes).length > 0) {
      const userId = req.user.id; // ID zalogowanego pracownika
      
      // Przygotuj dodatkowe informacje o edycji
      const additionalInfo = {
        action: 'Edycja klienta',
        klient_id: parseInt(id),
        klient_nazwa: newData.nazwa_firmy,
        snapshot_data: _snapshot // Dodaj zrzut danych do czynności
      };
      
      await createEditActivity(db, 'klient', parseInt(id), changes, userId, additionalInfo);
    }
    
    res.json({ success: true });
  } catch (err) {
    console.error('Błąd podczas edycji klienta:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas edycji klienta.' });
  }
});

// --- Adnotacje klienta ---
// Pobierz adnotacje klienta
app.get('/api/klienci/:id/adnotacje', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query('SELECT * FROM adnotacja WHERE id_klienta = $1 ORDER BY data_dodania DESC', [id]);
    res.json(result.rows);
  } catch (err) {
    console.error('Błąd pobierania adnotacji:', err);
    res.status(500).json({ error: 'Błąd pobierania adnotacji' });
  }
});

// Pobierz przypisanych pracowników do klienta
app.get('/api/klienci/:id/pracownicy', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Najpierw pobierz informacje o kliencie, żeby sprawdzić indeks
    const klientResult = await db.query(`
      SELECT indeks FROM klient WHERE id = $1
    `, [id]);
    
    if (klientResult.rows.length === 0) {
      return res.status(404).json({ error: 'Nie znaleziono klienta' });
    }
    
    const klientIndeks = klientResult.rows[0].indeks;
    
    // Pobierz pracowników na podstawie czynności
    const pracownicyZCzynnosci = await db.query(`
      SELECT DISTINCT 
        p.id,
        p.imie,
        p.nazwisko,
        p.email,
        p.rola,
        COUNT(c.id) as liczba_czynnosci,
        MAX(c.czas_start) as ostatnia_czynnosc,
        'czynnosci' as zrodlo
      FROM pracownik p
      INNER JOIN czynnosc c ON p.id = c.id_pracownika
      WHERE c.id_klienta = $1
      GROUP BY p.id, p.imie, p.nazwisko, p.email, p.rola
    `, [id]);
    
    let pracownicyZIndeksu = [];
    
    // Jeśli klient ma indeks, sprawdź czy istnieje pracownik o takim ID
    if (klientIndeks !== null && klientIndeks !== undefined) {
      const indeksAsNumber = parseInt(klientIndeks);
      if (!isNaN(indeksAsNumber)) {
        const pracownikZIndeksu = await db.query(`
          SELECT 
            p.id,
            p.imie,
            p.nazwisko,
            p.email,
            p.rola,
            0 as liczba_czynnosci,
            NULL as ostatnia_czynnosc,
            'indeks' as zrodlo
          FROM pracownik p
          WHERE p.id = $1
        `, [indeksAsNumber]);
        
        if (pracownikZIndeksu.rows.length > 0) {
          pracownicyZIndeksu = pracownikZIndeksu.rows;
        }
      }
    }
    
    // Połącz wyniki i usuń duplikaty
    const wszystkiePracownicy = [...pracownicyZCzynnosci.rows, ...pracownicyZIndeksu];
    const unikalniPracownicy = wszystkiePracownicy.filter((pracownik, index, self) => 
      index === self.findIndex(p => p.id === pracownik.id)
    );
    
    // Dla pracowników z indeksu, dodaj informacje o czynnościach jeśli istnieją
    for (let pracownik of unikalniPracownicy) {
      if (pracownik.zrodlo === 'indeks') {
        const czynnosciResult = await db.query(`
          SELECT COUNT(*) as liczba_czynnosci, MAX(c.czas_start) as ostatnia_czynnosc
          FROM czynnosc c
          WHERE c.id_pracownika = $1 AND c.id_klienta = $2
        `, [pracownik.id, id]);
        
        if (czynnosciResult.rows[0].liczba_czynnosci > 0) {
          pracownik.liczba_czynnosci = parseInt(czynnosciResult.rows[0].liczba_czynnosci);
          pracownik.ostatnia_czynnosc = czynnosciResult.rows[0].ostatnia_czynnosc;
        }
      }
    }
    
    // Sortuj po liczbie czynności i nazwisku
    unikalniPracownicy.sort((a, b) => {
      if (b.liczba_czynnosci !== a.liczba_czynnosci) {
        return b.liczba_czynnosci - a.liczba_czynnosci;
      }
      return `${a.imie} ${a.nazwisko}`.localeCompare(`${b.imie} ${b.nazwisko}`);
    });
    
    res.json(unikalniPracownicy);
  } catch (err) {
    console.error('Błąd pobierania pracowników klienta:', err);
    res.status(500).json({ error: 'Błąd pobierania pracowników klienta' });
  }
});
// Dodaj adnotację do klienta
app.post('/api/klienci/:id/adnotacje', async (req, res) => {
  try {
    const { id } = req.params;
    const { tresc, id_pracownika } = req.body;
    if (!tresc) return res.status(400).json({ error: 'Treść adnotacji jest wymagana' });
    const result = await db.query(
      'INSERT INTO adnotacja (id_klienta, id_pracownika, tresc, data_dodania) VALUES ($1, $2, $3, NOW()) RETURNING *',
      [id, id_pracownika || null, tresc]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Błąd dodawania adnotacji:', err);
    res.status(500).json({ error: 'Błąd dodawania adnotacji' });
  }
});
// Usuń adnotację
app.delete('/api/klienci/:id/adnotacje/:adnotacjaId', async (req, res) => {
  try {
    const { adnotacjaId } = req.params;
    const result = await db.query('DELETE FROM adnotacja WHERE id = $1 RETURNING id', [adnotacjaId]);
    if (result.rowCount === 0) return res.status(404).json({ error: 'Nie znaleziono adnotacji' });
    res.json({ success: true });
  } catch (err) {
    console.error('Błąd usuwania adnotacji:', err);
    res.status(500).json({ error: 'Błąd usuwania adnotacji' });
  }
});

// --- Przypisane produkty klienta ---
// Pobierz produkty klienta
app.get('/api/klienci/:id/produkty', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query('SELECT * FROM klientprodukt WHERE id_klienta = $1', [id]);
    res.json(result.rows);
  } catch (err) {
    console.error('Błąd pobierania produktów klienta:', err);
    res.status(500).json({ error: 'Błąd pobierania produktów klienta' });
  }
});
// Dodaj produkt do klienta
app.post('/api/klienci/:id/produkty', async (req, res) => {
  try {
    const { id } = req.params;
    const { id_produktu, kategoria } = req.body;
    if (!id_produktu) return res.status(400).json({ error: 'id_produktu jest wymagane' });
    const result = await db.query(
      'INSERT INTO klientprodukt (id_klienta, id_produktu, kategoria) VALUES ($1, $2, $3) RETURNING *',
      [id, id_produktu, kategoria || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Błąd dodawania produktu do klienta:', err);
    res.status(500).json({ error: 'Błąd dodawania produktu do klienta' });
  }
});
// Usuń produkt klienta
app.delete('/api/klienci/:id/produkty/:produktId', async (req, res) => {
  try {
    const { produktId } = req.params;
    const result = await db.query('DELETE FROM klientprodukt WHERE id = $1 RETURNING id', [produktId]);
    if (result.rowCount === 0) return res.status(404).json({ error: 'Nie znaleziono produktu przypisanego do klienta' });
    res.json({ success: true });
  } catch (err) {
    console.error('Błąd usuwania produktu klienta:', err);
    res.status(500).json({ error: 'Błąd usuwania produktu klienta' });
  }
});

// --- ZAMÓWIENIA ---
// GET zamówienia
app.get('/api/zamowienia', async (req, res) => {
  try {
    const { id_pracownika, status } = req.query;
    let query = `
      SELECT z.*, 
             p.imie AS pracownik_imie, p.nazwisko AS pracownik_nazwisko, p.email AS pracownik_email,
             k.nazwa_firmy AS klient_nazwa, k.ulica AS klient_ulica, k.kod_pocztowy AS klient_kod_pocztowy, 
             k.miasto AS klient_miasto, k.email AS klient_email, k.telefon AS klient_telefon
      FROM zamowienie z
      LEFT JOIN pracownik p ON z.id_pracownika = p.id
      LEFT JOIN klient k ON z.id_klienta = k.id
    `;
    let params = [];
    let whereConditions = [];
    
    if (id_pracownika) {
      whereConditions.push(`z.id_pracownika = $${params.length + 1}`);
      params.push(id_pracownika);
    }
    
    if (status) {
      whereConditions.push(`z.status = $${params.length + 1}`);
      params.push(status);
    }
    
    if (whereConditions.length > 0) {
      query += ' WHERE ' + whereConditions.join(' AND ');
    }
    
    query += ' ORDER BY z.data_utworzenia DESC';
    
    const zamowieniaRes = await db.query(query, params);
    const zamowienia = zamowieniaRes.rows;

    // Pobierz pozycje zamówienia dla każdego zamówienia
    const zamowieniaIds = zamowienia.map(z => z.id);
    let pozycjeMap = {};
    
    if (zamowieniaIds.length > 0) {
      const pozycjeQuery = `
        SELECT pz.id_zamowienia, pz.ilosc, pz.cena_jednostkowa,
               p.id AS produkt_id, p.nazwa AS produkt_nazwa, p.kategoria AS produkt_kategoria, p.opis AS produkt_opis
        FROM pozycja_zamowienia pz
        JOIN produkt p ON pz.id_produktu = p.id
        WHERE pz.id_zamowienia = ANY($1)
      `;
      const pozycjeRes = await db.query(pozycjeQuery, [zamowieniaIds]);
      pozycjeMap = pozycjeRes.rows.reduce((acc, row) => {
        if (!acc[row.id_zamowienia]) acc[row.id_zamowienia] = [];
        acc[row.id_zamowienia].push({
          id: row.id,
          id_produktu: row.produkt_id,
          ilosc: row.ilosc,
          cena_jednostkowa: row.cena_jednostkowa,
          produkt: {
            id: row.produkt_id,
            nazwa: row.produkt_nazwa,
            kategoria: row.produkt_kategoria,
            opis: row.produkt_opis
          }
        });
        return acc;
      }, {});
    }

    // Mapuj dane do formatu kompatybilnego z frontendem
    const zamowieniaWithDetails = zamowienia.map(z => ({
      ...z,
      pracownik: {
        id: z.id_pracownika,
        imie: z.pracownik_imie,
        nazwisko: z.pracownik_nazwisko,
        email: z.pracownik_email
      },
      klient: z.klient_nazwa ? {
        id: z.id_klienta,
        nazwa_firmy: z.klient_nazwa,
        ulica: z.klient_ulica,
        kod_pocztowy: z.klient_kod_pocztowy,
        miasto: z.klient_miasto,
        email: z.klient_email,
        telefon: z.klient_telefon
      } : null,
      pozycje_zamowienia: pozycjeMap[z.id] || []
    }));

    console.log('🔍 Debug zamówień:');
    console.log('Parametry:', { id_pracownika, status });
    console.log('Liczba zamówień:', zamowieniaWithDetails.length);
    console.log('Przykładowe zamówienie:', zamowieniaWithDetails[0]);
    
    // Sprawdź czy filtrowanie po pracowniku działa
    if (id_pracownika) {
      const pracownicyWZamowieniach = [...new Set(zamowieniaWithDetails.map(z => z.id_pracownika))];
      console.log('🔍 Filtrowanie po pracowniku:');
      console.log('Oczekiwany pracownik:', id_pracownika);
      console.log('Pracownicy w wynikach:', pracownicyWZamowieniach);
      console.log('Czy wszystkie zamówienia są dla właściwego pracownika:', pracownicyWZamowieniach.every(p => p == id_pracownika));
    }
    
    res.json(zamowieniaWithDetails);
  } catch (err) {
    console.error('Błąd podczas pobierania zamówień:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania zamówień' });
  }
});

// GET debug zamówień - sprawdź wszystkie zamówienia w bazie
app.get('/api/zamowienia/debug', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT z.id, z.id_pracownika, z.status, z.data_utworzenia, z.wartosc_calkowita,
             p.imie, p.nazwisko,
             COUNT(pz.id) as liczba_pozycji
      FROM zamowienie z
      LEFT JOIN pracownik p ON z.id_pracownika = p.id
      LEFT JOIN pozycja_zamowienia pz ON z.id = pz.id_zamowienia
      GROUP BY z.id, z.id_pracownika, z.status, z.data_utworzenia, z.wartosc_calkowita, p.imie, p.nazwisko
      ORDER BY z.data_utworzenia DESC
    `);
    
    console.log('🔍 Debug - wszystkie zamówienia w bazie:');
    console.log('Liczba zamówień:', result.rows.length);
    console.log('Zamówienia:', result.rows);
    
    // Analiza pracowników w zamówieniach
    const pracownicyMap = {};
    result.rows.forEach(z => {
      const pracownikKey = `${z.id_pracownika}_${z.imie}_${z.nazwisko}`;
      if (!pracownicyMap[pracownikKey]) {
        pracownicyMap[pracownikKey] = {
          id_pracownika: z.id_pracownika,
          imie: z.imie,
          nazwisko: z.nazwisko,
          liczba_zamowien: 0,
          statusy: {}
        };
      }
      pracownicyMap[pracownikKey].liczba_zamowien++;
      pracownicyMap[pracownikKey].statusy[z.status] = (pracownicyMap[pracownikKey].statusy[z.status] || 0) + 1;
    });
    
    console.log('🔍 Analiza pracowników w zamówieniach:');
    console.log('Pracownicy:', Object.values(pracownicyMap));
    
    res.json({
      liczba_zamowien: result.rows.length,
      zamowienia: result.rows,
      pracownicy: Object.values(pracownicyMap)
    });
  } catch (err) {
    console.error('Błąd podczas debugowania zamówień:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas debugowania zamówień' });
  }
});

// GET statystyki zamówień (MUSI BYĆ PRZED /:id)
app.get('/api/zamowienia/stats', async (req, res) => {
  try {
    const { id_pracownika } = req.query;
    
    let statsQuery = `
      SELECT 
        COUNT(*) FILTER (WHERE status = 'wysłany') as wysłany,
        COUNT(*) FILTER (WHERE status = 'w realizacji') as w_realizacji,
        COUNT(*) FILTER (WHERE status = 'oczekujace') as oczekujace,
        COUNT(*) FILTER (WHERE status = 'zatwierdzone') as zatwierdzone,
        COUNT(*) FILTER (WHERE status = 'zrealizowane') as zrealizowane,
        COUNT(*) FILTER (WHERE data_utworzenia >= DATE_TRUNC('month', CURRENT_DATE)) as w_tym_miesiacu,
        COALESCE(SUM(wartosc_calkowita), 0) as wartosc_ogolem
      FROM zamowienie
    `;
    
    let params = [];
    if (id_pracownika) {
      statsQuery += ' WHERE id_pracownika = $1';
      params.push(id_pracownika);
    }
    
    const statsRes = await db.query(statsQuery, params);
    res.json(statsRes.rows[0]);
  } catch (err) {
    console.error('Błąd podczas pobierania statystyk zamówień:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania statystyk zamówień' });
  }
});

// GET pojedyncze zamówienie
app.get('/api/zamowienia/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const query = `
      SELECT z.*, 
             p.imie AS pracownik_imie, p.nazwisko AS pracownik_nazwisko, p.email AS pracownik_email,
             k.nazwa_firmy AS klient_nazwa, k.ulica AS klient_ulica, k.kod_pocztowy AS klient_kod_pocztowy, 
             k.miasto AS klient_miasto, k.email AS klient_email, k.telefon AS klient_telefon
      FROM zamowienie z
      LEFT JOIN pracownik p ON z.id_pracownika = p.id
      LEFT JOIN klient k ON z.id_klienta = k.id
      WHERE z.id = $1
    `;
    const zamowienieRes = await db.query(query, [id]);
    
    if (zamowienieRes.rows.length === 0) {
      return res.status(404).json({ error: 'Nie znaleziono zamówienia' });
    }
    
    const z = zamowienieRes.rows[0];

    // Pobierz pozycje zamówienia
    const pozycjeQuery = `
      SELECT pz.id, pz.ilosc, pz.cena_jednostkowa,
             p.id AS produkt_id, p.nazwa AS produkt_nazwa, p.kategoria AS produkt_kategoria, p.opis AS produkt_opis
      FROM pozycja_zamowienia pz
      JOIN produkt p ON pz.id_produktu = p.id
      WHERE pz.id_zamowienia = $1
    `;
    const pozycjeRes = await db.query(pozycjeQuery, [id]);
    const pozycje = pozycjeRes.rows.map(row => ({
      id: row.id,
      id_produktu: row.produkt_id,
      ilosc: row.ilosc,
      cena_jednostkowa: row.cena_jednostkowa,
      produkt: {
        id: row.produkt_id,
        nazwa: row.produkt_nazwa,
        kategoria: row.produkt_kategoria,
        opis: row.produkt_opis
      }
    }));

    const zamowienie = {
      ...z,
      pracownik: {
        id: z.id_pracownika,
        imie: z.pracownik_imie,
        nazwisko: z.pracownik_nazwisko,
        email: z.pracownik_email
      },
      klient: z.klient_nazwa ? {
        id: z.id_klienta,
        nazwa_firmy: z.klient_nazwa,
        ulica: z.klient_ulica,
        kod_pocztowy: z.klient_kod_pocztowy,
        miasto: z.klient_miasto,
        email: z.klient_email,
        telefon: z.klient_telefon
      } : null,
      pozycje_zamowienia: pozycje
    };

    res.json(zamowienie);
  } catch (err) {
    console.error('Błąd podczas pobierania zamówienia:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania zamówienia' });
  }
});

// POST nowe zamówienie (z czynności lub ręcznie)
app.post('/api/zamowienia', async (req, res) => {
  const client = await db.pool.connect();
  try {
    const { id_czynnosc, id_pracownika, id_klienta, notatki, pozycje } = req.body;
    
    if (!id_pracownika) {
      return res.status(400).json({ error: 'id_pracownika jest wymagane' });
    }

    await client.query('BEGIN');

    let produkty = [];
    let wartoscCalkowita = 0;

    // Jeśli podano id_czynnosc, pobierz produkty z czynności
    if (id_czynnosc) {
      const produktyQuery = `
        SELECT cp.id_produktu, cp.ilosc, p.cena
        FROM czynnoscprodukt cp
        JOIN produkt p ON cp.id_produktu = p.id
        WHERE cp.id_czynnosc = $1
      `;
      const produktyRes = await client.query(produktyQuery, [id_czynnosc]);
      produkty = produktyRes.rows;

      if (produkty.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Brak produktów w czynności' });
      }

      // Oblicz wartość całkowitą
      wartoscCalkowita = produkty.reduce((total, prod) => {
        return total + (prod.cena || 0) * prod.ilosc;
      }, 0);
    } 
    // Jeśli podano pozycje, użyj ich
    else if (pozycje && Array.isArray(pozycje) && pozycje.length > 0) {
      // Pobierz ceny produktów
      const produktIds = pozycje.map(p => p.id_produktu);
      const cenyQuery = `
        SELECT id, cena FROM produkt WHERE id = ANY($1)
      `;
      const cenyRes = await client.query(cenyQuery, [produktIds]);
      const cenyMap = cenyRes.rows.reduce((acc, row) => {
        acc[row.id] = row.cena;
        return acc;
      }, {});

      produkty = pozycje.map(p => ({
        id_produktu: p.id_produktu,
        ilosc: p.ilosc,
        cena: cenyMap[p.id_produktu] || 0
      }));

      // Oblicz wartość całkowitą
      wartoscCalkowita = produkty.reduce((total, prod) => {
        return total + (prod.cena || 0) * prod.ilosc;
      }, 0);
    } else {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Brak produktów w zamówieniu' });
    }

    // Utwórz zamówienie
    const zamowienieRes = await client.query(
      `INSERT INTO zamowienie (id_pracownika, id_klienta, id_czynnosc, status, notatki, wartosc_calkowita)
       VALUES ($1, $2, $3, 'robocze', $4, $5) RETURNING id`,
      [id_pracownika, id_klienta || null, id_czynnosc || null, notatki || null, wartoscCalkowita]
    );
    const idZamowienia = zamowienieRes.rows[0].id;

    // Dodaj pozycje zamówienia
    for (const prod of produkty) {
      await client.query(
        `INSERT INTO pozycja_zamowienia (id_zamowienia, id_produktu, ilosc, cena_jednostkowa)
         VALUES ($1, $2, $3, $4)`,
        [idZamowienia, prod.id_produktu, prod.ilosc, prod.cena || 0]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, id: idZamowienia });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Błąd podczas tworzenia zamówienia:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas tworzenia zamówienia' });
  } finally {
    client.release();
  }
});

// PUT aktualizacja statusu zamówienia
app.put('/api/zamowienia/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    
    if (!status) {
      return res.status(400).json({ error: 'Status jest wymagany' });
    }

    const validStatuses = ['robocze', 'wysłany', 'w realizacji', 'oczekujace', 'zatwierdzone', 'odrzucone', 'zrealizowane'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Nieprawidłowy status' });
    }

    let query = 'UPDATE zamowienie SET status = $1';
    let params = [status, id];

    // Jeśli status to 'zatwierdzone', dodaj datę zatwierdzenia
    if (status === 'zatwierdzone') {
      query += ', data_zatwierdzenia = NOW()';
    }

    query += ' WHERE id = $2 RETURNING *';
    
    const result = await db.query(query, params);
    
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Nie znaleziono zamówienia' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Błąd podczas aktualizacji statusu zamówienia:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas aktualizacji statusu zamówienia' });
  }
});

// PUT edycja zamówienia
app.put('/api/zamowienia/:id', async (req, res) => {
  const client = await db.pool.connect();
  try {
    const { id } = req.params;
    const { id_klienta, notatki, pozycje } = req.body;
    
    // Sprawdź czy zamówienie istnieje i ma status 'robocze'
    const checkQuery = 'SELECT status FROM zamowienie WHERE id = $1';
    const checkResult = await client.query(checkQuery, [id]);
    
    if (checkResult.rowCount === 0) {
      return res.status(404).json({ error: 'Nie znaleziono zamówienia' });
    }
    
    if (checkResult.rows[0].status !== 'robocze' && checkResult.rows[0].status !== 'wysłany') {
      return res.status(400).json({ error: 'Można edytować tylko zamówienia w statusie "robocze" lub "wysłany"' });
    }

    await client.query('BEGIN');

    // Aktualizuj podstawowe dane zamówienia
    const updateQuery = `
      UPDATE zamowienie 
      SET id_klienta = $1, notatki = $2
      WHERE id = $3
    `;
    await client.query(updateQuery, [id_klienta || null, notatki || null, id]);

    // Usuń wszystkie pozycje zamówienia
    await client.query('DELETE FROM pozycja_zamowienia WHERE id_zamowienia = $1', [id]);

    // Dodaj nowe pozycje
    if (pozycje && Array.isArray(pozycje) && pozycje.length > 0) {
      // Pobierz ceny produktów
      const produktIds = pozycje.map(p => p.id_produktu);
      const cenyQuery = `
        SELECT id, cena FROM produkt WHERE id = ANY($1)
      `;
      const cenyRes = await client.query(cenyQuery, [produktIds]);
      const cenyMap = cenyRes.rows.reduce((acc, row) => {
        acc[row.id] = row.cena;
        return acc;
      }, {});

      // Dodaj pozycje
      for (const pozycja of pozycje) {
        await client.query(
          `INSERT INTO pozycja_zamowienia (id_zamowienia, id_produktu, ilosc, cena_jednostkowa)
           VALUES ($1, $2, $3, $4)`,
          [id, pozycja.id_produktu, pozycja.ilosc, cenyMap[pozycja.id_produktu] || 0]
        );
      }

      // Oblicz i zaktualizuj wartość całkowitą
      const wartoscCalkowita = pozycje.reduce((total, pozycja) => {
        return total + (cenyMap[pozycja.id_produktu] || 0) * pozycja.ilosc;
      }, 0);

      await client.query(
        'UPDATE zamowienie SET wartosc_calkowita = $1 WHERE id = $2',
        [wartoscCalkowita, id]
      );
    } else {
      // Jeśli brak pozycji, ustaw wartość na 0
      await client.query(
        'UPDATE zamowienie SET wartosc_calkowita = 0 WHERE id = $1',
        [id]
      );
    }

    await client.query('COMMIT');
    res.json({ success: true, message: 'Zamówienie zostało zaktualizowane' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Błąd podczas edycji zamówienia:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas edycji zamówienia' });
  } finally {
    client.release();
  }
});

// GET czynnosci dla konkretnej daty - zoptymalizowane zapytanie
app.get('/api/czynnosci/date', checkRateLimit, async (req, res) => {
  try {
    const { id_pracownika, date, page = 1, limit = 20 } = req.query;
    
    // Walidacja daty
    if (!date) {
      return res.status(400).json({ error: 'Parametr date jest wymagany' });
    }
    
    // Dodajemy zabezpieczenia przed zbyt dużymi wartościami
    const pageNum = Math.max(1, Math.min(parseInt(page) || 1, 25)); // Maksymalnie 25 stron
    const limitNum = Math.max(1, Math.min(parseInt(limit) || 20, 50)); // Maksymalnie 50 rekordów na stronę
    const offset = (pageNum - 1) * limitNum;
    
    let query = `
      SELECT c.*, 
             k.nazwa_firmy AS klient_nazwa, k.ulica AS klient_ulica, k.kod_pocztowy AS klient_kod_pocztowy, k.miasto AS klient_miasto, k.email AS klient_email, k.telefon AS klient_telefon,
             p.imie AS pracownik_imie, p.nazwisko AS pracownik_nazwisko, p.email AS pracownik_email,
             c.czas_koniec, c.data_dnia
      FROM czynnosc c
      LEFT JOIN klient k ON c.id_klienta = k.id
      LEFT JOIN pracownik p ON c.id_pracownika = p.id
      WHERE DATE(c.data_dnia) = $1
    `;
    let params = [date];
    let paramIndex = 2;
    
    if (id_pracownika) {
      query += ` AND c.id_pracownika = $${paramIndex}`;
      params.push(id_pracownika);
      paramIndex++;
    }
    
    query += ` ORDER BY c.czas_koniec DESC NULLS LAST, c.id DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limitNum, offset);
    
    const czynnosciRes = await db.query(query, params);
    const czynnosci = czynnosciRes.rows;

    // Pobierz produkty powiązane z czynnościami
    const czynnosciIds = czynnosci.map(c => c.id);
    let produktyMap = {};
    if (czynnosciIds.length > 0) {
      const produktyQuery = `
        SELECT cp.id_czynnosc, p.nazwa, p.kategoria, p.opis, cp.ilosc
        FROM czynnoscprodukt cp
        JOIN produkt p ON cp.id_produktu = p.id
        WHERE cp.id_czynnosc = ANY($1)
      `;
      const produktyRes = await db.query(produktyQuery, [czynnosciIds]);
      produktyMap = produktyRes.rows.reduce((acc, row) => {
        if (!acc[row.id_czynnosc]) acc[row.id_czynnosc] = [];
        acc[row.id_czynnosc].push({
          nazwa: row.nazwa,
          kategoria: row.kategoria,
          opis: row.opis,
          ilosc: row.ilosc
        });
        return acc;
      }, {});
    }

    // Mapuj dane do formatu kompatybilnego z frontendem
    const czynnosciWithDetails = czynnosci.map(c => {
      // Oblicz czas trwania jeśli są dane czasowe
      let czas_trwania = null;
      if (c.czas_start && c.czas_koniec) {
        const start = new Date(c.czas_start);
        const end = new Date(c.czas_koniec);
        czas_trwania = Math.round((end.getTime() - start.getTime()) / (1000 * 60)); // w minutach
      }

      return {
        ...c,
        klient: c.klient_nazwa ? {
          nazwa: c.klient_nazwa,
          ulica: c.klient_ulica,
          kod_pocztowy: c.klient_kod_pocztowy,
          miasto: c.klient_miasto,
          email: c.klient_email,
          telefon: c.klient_telefon
        } : null,
        pracownik: {
          imie: c.pracownik_imie || `Pracownik`,
          nazwisko: c.pracownik_nazwisko || `#${c.id_pracownika}`,
          email: c.pracownik_email || `pracownik${c.id_pracownika}@scanvet.pl`
        },
        produkty: produktyMap[c.id] || [],
        // Aliases for component compatibility
        typ: c.typ_czynnosci,
        data_start: c.czas_start,
        opis: c.notatka,
        pracownik_id: c.id_pracownika,
        data_dnia: c.data_dnia,
        czas_trwania: czas_trwania
      };
    });

    // Pobierz całkowitą liczbę rekordów dla paginacji
    let countQuery = 'SELECT COUNT(*) as total FROM czynnosc c WHERE DATE(c.data_dnia) = $1';
    let countParams = [date];
    if (id_pracownika) {
      countQuery += ' AND c.id_pracownika = $2';
      countParams.push(id_pracownika);
    }
    const countRes = await db.query(countQuery, countParams);
    const totalRecords = parseInt(countRes.rows[0].total);

    res.json({
      data: czynnosciWithDetails,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalRecords,
        totalPages: Math.ceil(totalRecords / limitNum),
        hasMore: pageNum * limitNum < totalRecords
      }
    });
  } catch (err) {
    console.error('Błąd podczas pobierania czynności dla daty:', err);
    res.status(500).json({ error: 'Wystąpił błąd podczas pobierania czynności dla daty' });
  }
});

// Endpoint do analizy czasu z GPS
app.post('/api/analiza-czasu-gps', async (req, res) => {
  try {
    const { id_pracownika, data_od, data_do, id_samochodu } = req.body;
    
    if (!id_pracownika || !data_od || !data_do || !id_samochodu) {
      return res.status(400).json({ error: 'Brak wymaganych parametrów' });
    }

    console.log(`🔍 Analiza czasu z GPS: pracownik=${id_pracownika}, samochód=${id_samochodu}, okres=${data_od} - ${data_do}`);

    // Pobierz punkty GPS z samochodu w danym okresie
    const gpsQuery = `
      SELECT id, zdarzenie, lat, lon, data, czas, okres_komentarz, okolice, przebieg_km
      FROM punktgps
      WHERE pojazd_id = $1 
        AND data >= $2 
        AND data <= $3
      ORDER BY data, czas
    `;
    
    const gpsResult = await db.query(gpsQuery, [id_samochodu, data_od, data_do]);
    const gpsPoints = gpsResult.rows;
    
    console.log(`Pobrano ${gpsPoints.length} punktów GPS dla analizy czasu`);

    if (gpsPoints.length === 0) {
      return res.status(404).json({ 
        error: 'Brak danych GPS w wybranym okresie',
        message: 'Nie znaleziono punktów GPS dla wybranego samochodu w podanym okresie.'
      });
    }

    // Funkcja do kategoryzacji zdarzeń GPS
    const categorizeEvent = (zdarzenie) => {
      const event = zdarzenie.toLowerCase();
      
      // Rozruch
      if (event.includes('rozruch') || event.includes('włączenie') || event.includes('we.')) {
        return 'rozruch';
      }
      
      // Wyłączenie
      if (event.includes('wyłączony') || event.includes('wyłączenie') || event.includes('wyłączone')) {
        return 'wylaczenie';
      }
      
      // Jazda
      if (event.includes('jazda') || event.includes('pryw')) {
        return 'jazda';
      }
      
      // Postój
      if (event.includes('postój') || event.includes('postoj')) {
        return 'postoj';
      }
      
      // Pozycja (domyślnie)
      return 'pozycja';
    };

    // Funkcja do konwersji czasu na minuty
    const convertTimeToMinutes = (timeStr) => {
      if (!timeStr) return 0;
      
      try {
        // Jeśli to format HH:MM:SS
        if (/^\d{1,2}:\d{2}:\d{2}$/.test(timeStr)) {
          const [hours, minutes, seconds] = timeStr.split(':').map(Number);
          return hours * 60 + minutes + seconds / 60;
        }
        
        // Jeśli to format HH:MM
        if (/^\d{1,2}:\d{2}$/.test(timeStr)) {
          const [hours, minutes] = timeStr.split(':').map(Number);
          return hours * 60 + minutes;
        }
        
        return 0;
      } catch (error) {
        console.error('Błąd konwersji czasu:', timeStr, error);
        return 0;
      }
    };

    // Funkcja do obliczania różnicy czasowej w minutach
    const calculateTimeDifference = (time1, time2) => {
      if (!time1 || !time2) return 0;
      
      try {
        const t1 = convertTimeToMinutes(time1);
        const t2 = convertTimeToMinutes(time2);
        return Math.abs(t2 - t1);
      } catch (error) {
        return 0;
      }
    };

    // Analiza zdarzeń GPS
    const categorizedEvents = gpsPoints.map((point, index) => {
      const kategoria = categorizeEvent(point.zdarzenie);
      let czas_trwania = null;
      
      // Oblicz czas trwania jeśli jest następny punkt
      if (index < gpsPoints.length - 1) {
        const nextPoint = gpsPoints[index + 1];
        if (point.data === nextPoint.data) {
          czas_trwania = calculateTimeDifference(point.czas, nextPoint.czas);
        }
      }
      
      return {
        id: point.id,
        zdarzenie: point.zdarzenie,
        data: point.data,
        czas: point.czas,
        kategoria,
        czas_trwania
      };
    });

    // Oblicz statystyki czasowe
    const statystyki = {
      laczny_czas_analizy: 0,
      czas_z_silnikiem: 0,
      czas_bez_silnika: 0,
      czas_jazdy: 0,
      czas_postojow: 0,
      liczba_rozruchow: 0,
      liczba_wylaczen: 0,
      liczba_pozycji: 0
    };

    // Grupuj zdarzenia po dniach
    const eventsByDay = {};
    categorizedEvents.forEach(event => {
      if (!eventsByDay[event.data]) {
        eventsByDay[event.data] = [];
      }
      eventsByDay[event.data].push(event);
    });

    // Analiza dzienna
    const analiza_dzienna = {};
    let totalWorkTime = 0;
    let totalEngineTime = 0;
    let totalDrivingTime = 0;
    let totalStoppedTime = 0;
    let totalRozruchow = 0;
    let totalWylaczen = 0;

    Object.entries(eventsByDay).forEach(([data, events]) => {
      if (events.length === 0) return;

      // Sortuj zdarzenia po czasie
      events.sort((a, b) => convertTimeToMinutes(a.czas) - convertTimeToMinutes(b.czas));

      const startTime = events[0].czas;
      const endTime = events[events.length - 1].czas;
      const workTime = calculateTimeDifference(startTime, endTime);

      let engineTime = 0;
      let drivingTime = 0;
      let stoppedTime = 0;
      let rozruchow = 0;
      let wylaczen = 0;

      events.forEach(event => {
        if (event.kategoria === 'rozruch') rozruchow++;
        if (event.kategoria === 'wylaczenie') wylaczen++;
        
        if (event.czas_trwania) {
          if (event.kategoria === 'jazda') {
            drivingTime += event.czas_trwania;
            engineTime += event.czas_trwania;
          } else if (event.kategoria === 'postoj') {
            stoppedTime += event.czas_trwania;
            engineTime += event.czas_trwania;
          }
        }
      });

      analiza_dzienna[data] = {
        data,
        start_pracy: startTime,
        koniec_pracy: endTime,
        czas_pracy: workTime,
        czas_z_silnikiem: engineTime,
        czas_bez_silnika: workTime - engineTime,
        czas_jazdy: drivingTime,
        czas_postojow: stoppedTime,
        liczba_rozruchow: rozruchow,
        liczba_wylaczen: wylaczen,
        wydajnosc: engineTime > 0 ? (drivingTime / engineTime) * 100 : 0
      };

      totalWorkTime += workTime;
      totalEngineTime += engineTime;
      totalDrivingTime += drivingTime;
      totalStoppedTime += stoppedTime;
      totalRozruchow += rozruchow;
      totalWylaczen += wylaczen;
    });

    // Oblicz wzorce pracy
    const startTimes = Object.values(analiza_dzienna).map(day => day.start_pracy);
    const endTimes = Object.values(analiza_dzienna).map(day => day.koniec_pracy);
    
    const mostCommonStart = startTimes.sort((a, b) => 
      startTimes.filter(v => v === a).length - startTimes.filter(v => v === b).length
    ).pop();
    
    const mostCommonEnd = endTimes.sort((a, b) => 
      endTimes.filter(v => v === a).length - endTimes.filter(v => v === b).length
    ).pop();

    const daysCount = Object.keys(analiza_dzienna).length;
    const wzorce_pracy = {
      najczesciej_start: mostCommonStart || 'N/A',
      najczesciej_koniec: mostCommonEnd || 'N/A',
      sredni_czas_pracy: daysCount > 0 ? Math.round(totalWorkTime / daysCount) : 0,
      sredni_czas_jazdy: daysCount > 0 ? Math.round(totalDrivingTime / daysCount) : 0,
      sredni_czas_postojow: daysCount > 0 ? Math.round(totalStoppedTime / daysCount) : 0
    };

    // Aktualizuj statystyki
    statystyki.laczny_czas_analizy = totalWorkTime;
    statystyki.czas_z_silnikiem = totalEngineTime;
    statystyki.czas_bez_silnika = totalWorkTime - totalEngineTime;
    statystyki.czas_jazdy = totalDrivingTime;
    statystyki.czas_postojow = totalStoppedTime;
    statystyki.liczba_rozruchow = totalRozruchow;
    statystyki.liczba_wylaczen = totalWylaczen;
    statystyki.liczba_pozycji = categorizedEvents.filter(e => e.kategoria === 'pozycja').length;

    const result = {
      id: 1,
      id_pracownika: parseInt(id_pracownika),
      data_analizy: new Date().toISOString(),
      okres_analizy: {
        data_od: data_od,
        data_do: data_do
      },
      statystyki_czasu: statystyki,
      analiza_dzienna,
      wzorce_pracy,
      szczegolowe_zdarzenia: categorizedEvents
    };

    console.log(`✅ Analiza czasu z GPS zakończona pomyślnie`);
    console.log(`   Czas pracy: ${Math.floor(statystyki.laczny_czas_analizy / 60)}h ${statystyki.laczny_czas_analizy % 60}m`);
    console.log(`   Czas z silnikiem: ${Math.floor(statystyki.czas_z_silnikiem / 60)}h ${statystyki.czas_z_silnikiem % 60}m`);
    console.log(`   Rozruchy: ${statystyki.liczba_rozruchow}, Wyłączenia: ${statystyki.liczba_wylaczen}`);

    res.json(result);

  } catch (error) {
    console.error('❌ Błąd podczas analizy czasu z GPS:', error);
    res.status(500).json({ 
      error: 'Wystąpił błąd podczas analizy czasu z GPS',
      details: error.message 
    });
  }
});



// Endpoint do analizy samochodu
app.post('/api/analiza-samochodu', async (req, res) => {
  try {
    const { id_samochodu, data_od, data_do } = req.body;
    
    if (!id_samochodu || !data_od || !data_do) {
      return res.status(400).json({ error: 'Brak wymaganych parametrów' });
    }

    console.log(`🚗 Analiza samochodu: samochód=${id_samochodu}, okres=${data_od} - ${data_do}`);

    // Pobierz punkty GPS z samochodu w danym okresie
    const gpsQuery = `
      SELECT id, zdarzenie, lat, lon, data, czas, okres_komentarz, okolice, przebieg_km
      FROM punktgps
      WHERE pojazd_id = $1 
        AND data >= $2 
        AND data <= $3
      ORDER BY data, czas
    `;
    
    const gpsResult = await db.query(gpsQuery, [id_samochodu, data_od, data_do]);
    const gpsPoints = gpsResult.rows;
    
    console.log(`Pobrano ${gpsPoints.length} punktów GPS dla analizy samochodu`);

    // Funkcja pomocnicza do obliczania czasu w garażu dla wielodniowych analiz
    const obliczCzasWGarazuWielodniowy = (data, we2Sessions, dayEvents, roznicaDniParam) => {
      let czasWGarazu = 0;
      
      // Sprawdź czy to pierwszy dzień analizy
      const currentDate = new Date(data);
      const isFirstDay = currentDate.getTime() === dataOd.getTime();
      
      // Sprawdź czy to ostatni dzień analizy
      const isLastDay = currentDate.getTime() === dataDo.getTime();
      
      if (isFirstDay) {
        // Pierwszy dzień: od 00:00 do pierwszego we2_wlaczenie
        if (we2Sessions.length > 0 && we2Sessions[0].start) {
          const pierwszyWe2 = we2Sessions[0].start;
          const czasOdPolnocy = convertTimeToMinutes(pierwszyWe2);
          czasWGarazu = czasOdPolnocy;
        } else {
          // Jeśli nie ma we2_wlaczenie, cały dzień to czas w garażu
          czasWGarazu = 24 * 60;
        }
      } else if (isLastDay) {
        // Ostatni dzień: od ostatniego we2_wylaczenie do 23:59
        if (we2Sessions.length > 0) {
          const ostatniWe2 = we2Sessions[we2Sessions.length - 1];
          if (ostatniWe2.end) {
            const czasDoKoncadnia = 24 * 60 - convertTimeToMinutes(ostatniWe2.end);
            czasWGarazu = czasDoKoncadnia;
          } else {
            // Jeśli nie ma we2_wylaczenie, cały dzień to czas w garażu
            czasWGarazu = 24 * 60;
          }
        } else {
          // Jeśli nie ma sesji we2, cały dzień to czas w garażu
          czasWGarazu = 24 * 60;
        }
      } else {
        // Dni środkowe: czas między ostatnim we2_wylaczenie a we2_wlaczenie kolejnego dnia
        // Ten czas będzie obliczany przy analizie między dniami
        czasWGarazu = 0;
      }
      
      return czasWGarazu;
    };

    if (gpsPoints.length === 0) {
      return res.status(200).json({ 
        id: 1,
        id_samochodu: parseInt(id_samochodu),
        data_analizy: new Date().toISOString(),
        okres_analizy: {
          data_od: data_od,
          data_do: data_do
        },
        statystyki_ogolne: {
          laczny_czas_analizy: 0,
          czas_z_silnikiem: 0,
          czas_bez_silnika: 0,
          czas_jazdy: 0,
          czas_postojow: 0,
          liczba_rozruchow: 0,
          liczba_wylaczen: 0,
          liczba_pozycji: 0,
          przebieg_calkowity: 0,
          srednia_predkosc: 0,
          maksymalna_predkosc: 0
        },
        analiza_dzienna: {},
        wzorce_pracy: {
          najczesciej_start: 'N/A',
          najczesciej_koniec: 'N/A',
          sredni_czas_pracy: 0,
          sredni_czas_jazdy: 0,
          sredni_czas_postojow: 0,
          sredni_przebieg_dzienny: 0
        },
        szczegolowe_zdarzenia: [],
        analiza_efektywnosci: {
          czas_aktywnej_jazdy: 0,
          czas_postojow_z_silnikiem: 0,
          czas_postojow_bez_silnika: 0,
          procent_czasu_jazdy: 0,
          procent_czasu_postojow: 0,
          sredni_czas_postoju: 0,
          liczba_postojow: 0
        },
        analiza_geograficzna: {
          liczba_roznych_lokalizacji: 0,
          najczesciej_odwiedzane_miejsca: [],
          sredni_dystans_dzienny: 0,
          maksymalny_dystans_dzienny: 0
        }
      });
    }

    // Ulepszona funkcja do kategoryzacji zdarzeń GPS
    const categorizeEvent = (zdarzenie) => {
      const event = zdarzenie.toLowerCase();
      
      // Rozpoznawanie różnych wariantów we2 włączenie/wyłączenie
      if (
        event.includes('we2 wlaczenie') || event.includes('we2 włączenie') ||
        event.includes('we.2: wlaczenie') || event.includes('we.2: włączenie') ||
        event.includes('we 2 wlaczenie') || event.includes('we 2 włączenie') ||
        event.includes('we2: wlaczenie') || event.includes('we2: włączenie')
      ) {
        return 'we2_wlaczenie';
      }
      if (
        event.includes('we2 wylaczenie') || event.includes('we2 wyłączenie') ||
        event.includes('we.2: wylaczenie') || event.includes('we.2: wyłączenie') ||
        event.includes('we 2 wylaczenie') || event.includes('we 2 wyłączenie') ||
        event.includes('we2: wylaczenie') || event.includes('we2: wyłączenie')
      ) {
        return 'we2_wylaczenie';
      }
      
      // Rozruch silnika (stare oznaczenia)
      if (event.includes('rozruch') || event.includes('start silnika') || event.includes('uruchomienie')) {
        return 'rozruch';
      }
      
      // Włączenie silnika/zapłonu (stare oznaczenia)
      if (event.includes('włączenie') || event.includes('wlaczenie') || event.includes('zapłon')) {
        return 'wlaczenie';
      }
      
      // Wyłączenie silnika/zapłonu (stare oznaczenia)
      if (event.includes('wyłączenie') || event.includes('wylaczenie') || event.includes('stop silnika')) {
        return 'wylaczenie';
      }
      
      // Jazda - różne warianty (ignoruj "Jazda Pryw. (cz)")
      if ((event.includes('jazda') || event.includes('pryw') || event.includes('ruch') || event.includes('przemieszczenie')) && 
          !event.includes('jazda pryw. (cz)')) {
        return 'jazda';
      }
      
      // Postój - różne warianty
      if (event.includes('postój') || event.includes('postoj') || event.includes('stój') || event.includes('stoj')) {
        return 'postoj';
      }
      
      // Prędkość - różne warianty
      if (event.includes('prędkość') || event.includes('predkosc') || event.includes('km/h') || event.includes('szybkość')) {
        return 'predkosc';
      }
      
      // Pozycja (lokalizacja na mapie)
      return 'pozycja';
    };

    // Funkcja do konwersji czasu na minuty
    const convertTimeToMinutes = (timeStr) => {
      if (!timeStr) return 0;
      const parts = timeStr.split(':');
      if (parts.length >= 2) {
        const hours = parseInt(parts[0]) || 0;
        const minutes = parseInt(parts[1]) || 0;
        const seconds = parts.length > 2 ? parseInt(parts[2]) || 0 : 0;
        return hours * 60 + minutes + seconds / 60;
      }
      return 0;
    };

    // Funkcja do obliczania różnicy czasowej w minutach
    const calculateTimeDifference = (time1, time2) => {
      const minutes1 = convertTimeToMinutes(time1);
      const minutes2 = convertTimeToMinutes(time2);
      return Math.abs(minutes1 - minutes2);
    };

    // Funkcja do wyciągania prędkości ze zdarzenia
    const extractSpeed = (zdarzenie) => {
      // Szukaj prędkości w formacie "X km/h", "X kmh", "X km/h" lub po prostu liczby
      const match = zdarzenie.match(/(\d+(?:\.\d+)?)\s*(?:km\/h|kmh|km\/h)/i);
      if (match) {
        return parseFloat(match[1]);
      }
      
      // Jeśli nie ma jednostek, szukaj samej liczby (może być prędkość)
      const numberMatch = zdarzenie.match(/(\d+(?:\.\d+)?)/);
      if (numberMatch) {
        const value = parseFloat(numberMatch[1]);
        // Jeśli liczba jest rozsądna dla prędkości (1-200 km/h)
        if (value >= 1 && value <= 200) {
          return value;
        }
      }
      
      return 0;
    };

    // Kategoryzuj zdarzenia z dodatkowymi informacjami
    const categorizedEvents = gpsPoints.map(point => ({
      id: point.id,
      zdarzenie: point.zdarzenie,
      data: point.data,
      czas: point.czas,
      kategoria: categorizeEvent(point.zdarzenie),
      przebieg: parseFloat(point.przebieg_km) || 0,
      predkosc: categorizeEvent(point.zdarzenie) === 'jazda' ? extractSpeed(point.okolice || point.zdarzenie) : 0, // Prędkość tylko dla jazdy
      lokalizacja: point.okolice || 'Nieznana lokalizacja',
      lat: point.lat,
      lon: point.lon
    }));

    // Grupuj zdarzenia według daty
    const eventsByDate = {};
    categorizedEvents.forEach(event => {
      if (!eventsByDate[event.data]) {
        eventsByDate[event.data] = [];
      }
      eventsByDate[event.data].push(event);
    });

    // Analiza dzienna
    const analiza_dzienna = {};
    let totalWorkTime = 0;
    let totalEngineTime = 0;
    let totalDrivingTime = 0;
    let totalStoppedTime = 0;
    let totalSpotkaniaTime = 0;
    let totalSamochodWGarazu = 0;
    let totalRozruchow = 0;
    let totalWylaczen = 0;
    let totalPrzebieg = 0;
    let maxPredkosc = 0;
    let predkosci = [];
    let wszystkiePredkosci = [];
    
    // Zmienne do śledzenia sesji między dniami
    let wszystkieSesjeWe2 = [];
    let ostatniaSesjaPoprzedniegoDnia = null;
    
    // Zmienne do analizy efektywności
    let wszystkieCzasyJazdy = [];
    let wszystkieCzasySpotkan = [];
    
    // Oblicz różnicę dni między datą początkową a końcową
    const dataOd = new Date(data_od);
    const dataDo = new Date(data_do);
    const roznicaDni = Math.ceil((dataDo - dataOd) / (1000 * 60 * 60 * 24));

    Object.keys(eventsByDate).forEach(data => {
      const dayEvents = eventsByDate[data].sort((a, b) => convertTimeToMinutes(a.czas) - convertTimeToMinutes(b.czas));
      
      if (dayEvents.length === 0) return;

      // Znajdź pierwszy we2_wlaczenie i ostatni we2_wylaczenie
      const we2Wlaczenia = dayEvents.filter(e => e.kategoria === 'we2_wlaczenie');
      const we2Wylaczenia = dayEvents.filter(e => e.kategoria === 'we2_wylaczenie');
      
      let workTime = 0;
      let startTime = dayEvents[0].czas;
      let endTime = dayEvents[dayEvents.length - 1].czas;
      
      if (we2Wlaczenia.length > 0 && we2Wylaczenia.length > 0) {
        startTime = we2Wlaczenia[0].czas;
        endTime = we2Wylaczenia[we2Wylaczenia.length - 1].czas;
        workTime = calculateTimeDifference(startTime, endTime);
      }
      
      let engineTime = 0;
      let drivingTime = 0;
      let stoppedTime = 0;
      let rozruchow = 0;
      let wylaczen = 0;
      let przebiegDzienny = 0;
      let predkosciDzienne = [];
      let silnikWlaczony = false;
      let ostatniCzasSilnika = null;

      // Analizuj sekwencje we2 w ciągu dnia
      let we2Sessions = [];
      let currentSession = null;
      
      for (let i = 0; i < dayEvents.length; i++) {
        const event = dayEvents[i];
        
        // Znajdź we2 włączenie - początek sesji
        if (event.kategoria === 'we2_wlaczenie') {
          if (currentSession) {
            // Zakończ poprzednią sesję jeśli nie ma wyłączenia
            we2Sessions.push(currentSession);
          }
          currentSession = {
            start: event.czas,
            startEvent: event,
            end: null,
            endEvent: null,
            duration: 0
          };
          rozruchow++;
        }
        
        // Znajdź we2 wyłączenie - koniec sesji
        if (event.kategoria === 'we2_wylaczenie' && currentSession) {
          currentSession.end = event.czas;
          currentSession.endEvent = event;
          currentSession.duration = calculateTimeDifference(currentSession.start, currentSession.end);
          we2Sessions.push(currentSession);
          currentSession = null;
          wylaczen++;
        }
        
        // Aktualizuj przebieg
        if (event.przebieg > przebiegDzienny) {
          przebiegDzienny = event.przebieg;
        }
        
        // Zbierz prędkości
        if (event.predkosc > 0) {
          predkosciDzienne.push(event.predkosc);
          wszystkiePredkosci.push(event.predkosc);
        }
      }
      
      // Dodaj ostatnią sesję jeśli nie ma wyłączenia
      if (currentSession) {
        we2Sessions.push(currentSession);
      }
      
      // Oblicz czasy na podstawie sesji we2
      we2Sessions.forEach(session => {
        if (session.duration > 0) {
          engineTime += session.duration;
          drivingTime += session.duration; // Cały czas między we2_wlaczenie a we2_wylaczenie to czas aktywnej jazdy
        }
      });
      
      // W nowej logice nie ma postojów - wszystko to jazda lub spotkania
      stoppedTime = 0;

      // Oblicz czas spotkań (czas między we2_wylaczenie a we2_wlaczenie, bez pierwszego wlaczenie i ostatniego wylaczenie)
      let spotkaniaTime = 0;
      if (we2Sessions.length > 1) {
        // Ignoruj pierwszy we2_wlaczenie i ostatni we2_wylaczenie
        // Zbierz czasy od drugiego wlaczenie do przedostatniego wylaczenie
        for (let i = 1; i < we2Sessions.length - 1; i++) {
          const currentSession = we2Sessions[i];
          const nextSession = we2Sessions[i + 1];
          
          if (currentSession.end && nextSession.start) {
            const czasSpotkania = calculateTimeDifference(currentSession.end, nextSession.start);
            spotkaniaTime += czasSpotkania;
          }
        }
      }

      // Oblicz czas samochodu w garażu
      let samochodWGarazu = 0;
      
      // Sprawdź czy to analiza jednodniowa czy dłuższy okres
      const dataOd = new Date(data_od);
      const dataDo = new Date(data_do);
      const roznicaDni = Math.ceil((dataDo - dataOd) / (1000 * 60 * 60 * 24));
      
      if (roznicaDni === 0) {
        // Analiza jednodniowa - pozostały czas do 24h
        const czasPracy = drivingTime + spotkaniaTime;
        samochodWGarazu = 24 * 60 - czasPracy; // 24 godziny w minutach minus czas pracy
        
        // Jeśli czas pracy przekracza 24h, ustaw na 0
        if (samochodWGarazu < 0) {
          samochodWGarazu = 0;
        }
      } else {
        // Analiza wielodniowa - oblicz czas w garażu dla tego dnia
        samochodWGarazu = obliczCzasWGarazuWielodniowy(data, we2Sessions, dayEvents, roznicaDni);
      }

      // Oblicz średnią prędkość dzienną
      const sredniaPredkoscDzienna = predkosciDzienne.length > 0 
        ? predkosciDzienne.reduce((a, b) => a + b, 0) / predkosciDzienne.length 
        : 0;

      analiza_dzienna[data] = {
        data,
        start_pracy: startTime,
        koniec_pracy: endTime,
        czas_pracy: workTime,
        czas_z_silnikiem: engineTime,
        czas_bez_silnikiem: workTime - engineTime,
        czas_jazdy: drivingTime,
        czas_spotkan: spotkaniaTime,
        samochod_w_garazu: samochodWGarazu,
        liczba_rozruchow: rozruchow,
        liczba_wylaczen: wylaczen,
        przebieg_dzienny: przebiegDzienny,
        wydajnosc: engineTime > 0 ? (drivingTime / engineTime) * 100 : 0,
        srednia_predkosc_dzienna: sredniaPredkoscDzienna,
        max_predkosc_dzienna: predkosciDzienne.length > 0 ? Math.max(...predkosciDzienne) : 0
      };

      totalWorkTime += workTime;
      totalEngineTime += engineTime;
      totalDrivingTime += drivingTime;
      totalStoppedTime += stoppedTime;
      totalSpotkaniaTime += spotkaniaTime;
      totalSamochodWGarazu += samochodWGarazu;
      totalRozruchow += rozruchow;
      totalWylaczen += wylaczen;
      totalPrzebieg += przebiegDzienny;
      predkosci.push(...predkosciDzienne);
      
      // Zbierz sesje we2 do analizy między dniami
      we2Sessions.forEach(session => {
        wszystkieSesjeWe2.push({
          data: data,
          session: session
        });
        
        // Zbierz czasy jazdy (czas od we2_wlaczenie do we2_wylaczenie)
        if (session.duration > 0) {
          wszystkieCzasyJazdy.push(session.duration);
        }
      });
      
      // Zbierz czasy spotkań (czas między we2_wylaczenie a we2_wlaczenie, bez pierwszego wlaczenie i ostatniego wylaczenie)
      if (we2Sessions.length > 1) {
        // Ignoruj pierwszy we2_wlaczenie i ostatni we2_wylaczenie
        // Zbierz czasy od drugiego wlaczenie do przedostatniego wylaczenie
        for (let i = 1; i < we2Sessions.length - 1; i++) {
          const currentSession = we2Sessions[i];
          const nextSession = we2Sessions[i + 1];
          
          if (currentSession.end && nextSession.start) {
            const czasSpotkania = calculateTimeDifference(currentSession.end, nextSession.start);
            wszystkieCzasySpotkan.push(czasSpotkania);
          }
        }
      }
    });
    
    // Oblicz dodatkowy czas w garażu między dniami (dla wielodniowych analiz)
    if (roznicaDni > 0 && wszystkieSesjeWe2.length > 1) {
      let dodatkowyCzasWGarazu = 0;
      
      // Sortuj sesje po dacie i czasie
      wszystkieSesjeWe2.sort((a, b) => {
        if (a.data !== b.data) {
          return new Date(a.data) - new Date(b.data);
        }
        return convertTimeToMinutes(a.session.start || '00:00') - convertTimeToMinutes(b.session.start || '00:00');
      });
      
      // Oblicz czas między ostatnim we2_wylaczenie a we2_wlaczenie kolejnego dnia
      for (let i = 0; i < wszystkieSesjeWe2.length - 1; i++) {
        const currentSession = wszystkieSesjeWe2[i];
        const nextSession = wszystkieSesjeWe2[i + 1];
        
        if (currentSession.session.end && nextSession.session.start) {
          const currentDate = new Date(currentSession.data);
          const nextDate = new Date(nextSession.data);
          
          // Jeśli to różne dni
          if (currentDate.getTime() !== nextDate.getTime()) {
            // Oblicz czas od końca ostatniej sesji do początku następnej
            const czasMiedzyDniami = calculateTimeDifference(currentSession.session.end, nextSession.session.start);
            dodatkowyCzasWGarazu += czasMiedzyDniami;
          }
        }
      }
      
      // Dodaj dodatkowy czas do całkowitego czasu w garażu
      totalSamochodWGarazu += dodatkowyCzasWGarazu;
    }

    // Oblicz wzorce pracy
    const startTimes = Object.values(analiza_dzienna).map(day => day.start_pracy);
    const endTimes = Object.values(analiza_dzienna).map(day => day.koniec_pracy);
    
    const mostCommonStart = startTimes.sort((a, b) => 
      startTimes.filter(v => v === a).length - startTimes.filter(v => v === b).length
    ).pop();
    
    const mostCommonEnd = endTimes.sort((a, b) => 
      endTimes.filter(v => v === a).length - endTimes.filter(v => v === b).length
    ).pop();

    const daysCount = Object.keys(analiza_dzienna).length;
    const wzorce_pracy = {
      najczesciej_start: mostCommonStart || 'N/A',
      najczesciej_koniec: mostCommonEnd || 'N/A',
      sredni_czas_pracy: daysCount > 0 ? Math.round(totalWorkTime / daysCount) : 0,
      sredni_czas_jazdy: daysCount > 0 ? Math.round(totalDrivingTime / daysCount) : 0,
      sredni_czas_postojow: daysCount > 0 ? Math.round(totalStoppedTime / daysCount) : 0,
      sredni_przebieg_dzienny: daysCount > 0 ? Math.round(totalPrzebieg / daysCount * 100) / 100 : 0
    };

    // Analiza efektywności
    const analiza_efektywnosci = {
      czas_aktywnej_jazdy: totalDrivingTime,
      czas_postojow_z_silnikiem: totalStoppedTime,
      czas_postojow_bez_silnikiem: totalWorkTime - totalEngineTime,
      procent_czasu_jazdy: totalEngineTime > 0 ? (totalDrivingTime / totalEngineTime) * 100 : 0,
      procent_czasu_postojow: totalEngineTime > 0 ? (totalStoppedTime / totalEngineTime) * 100 : 0,
      sredni_czas_jazdy: wszystkieCzasyJazdy.length > 0 ? Math.round(wszystkieCzasyJazdy.reduce((a, b) => a + b, 0) / wszystkieCzasyJazdy.length) : 0,
      sredni_czas_spotkania: wszystkieCzasySpotkan.length > 0 ? Math.round(wszystkieCzasySpotkan.reduce((a, b) => a + b, 0) / wszystkieCzasySpotkan.length) : 0
    };

    // Analiza geograficzna
    const lokalizacje = {};
    categorizedEvents.forEach(event => {
      const lok = event.lokalizacja || 'Nieznana lokalizacja';
      if (!lokalizacje[lok]) {
        lokalizacje[lok] = { liczba_wizyt: 0, czas_spedzony: 0, ostatnia_wizyta: null };
      }
      lokalizacje[lok].liczba_wizyt++;
      lokalizacje[lok].czas_spedzony += 5; // Przybliżony czas na punkt GPS
      lokalizacje[lok].ostatnia_wizyta = event.data;
    });

    const najczesciej_odwiedzane_miejsca = Object.entries(lokalizacje)
      .map(([lokalizacja, dane]) => ({
        lokalizacja,
        liczba_wizyt: dane.liczba_wizyt,
        czas_spedzony: dane.czas_spedzony,
        ostatnia_wizyta: dane.ostatnia_wizyta
      }))
      .sort((a, b) => b.liczba_wizyt - a.liczba_wizyt)
      .slice(0, 10);

    const analiza_geograficzna = {
      liczba_roznych_lokalizacji: Object.keys(lokalizacje).length,
      najczesciej_odwiedzane_miejsca,
      sredni_dystans_dzienny: daysCount > 0 ? Math.round(totalPrzebieg / daysCount * 100) / 100 : 0,
      maksymalny_dystans_dzienny: Math.max(...Object.values(analiza_dzienna).map(d => d.przebieg_dzienny))
    };

    // Statystyki ogólne
    const statystyki_ogolne = {
      laczny_czas_pracy: totalWorkTime,
      czas_z_silnikiem: totalEngineTime,
      czas_bez_silnikiem: totalWorkTime - totalEngineTime,
      czas_jazdy: totalDrivingTime,
      czas_spotkan: totalSpotkaniaTime,
      samochod_w_garazu: totalSamochodWGarazu,
      liczba_rozruchow: totalRozruchow,
      liczba_wylaczen: totalWylaczen,
      liczba_pozycji: categorizedEvents.filter(e => e.kategoria === 'pozycja').length,
      przebieg_calkowity: totalPrzebieg,
      srednia_predkosc: wszystkiePredkosci.length > 0 ? Math.round(wszystkiePredkosci.reduce((a, b) => a + b, 0) / wszystkiePredkosci.length) : 0,
      maksymalna_predkosc: wszystkiePredkosci.length > 0 ? Math.max(...wszystkiePredkosci) : 0
    };

    const result = {
      id: 1,
      id_samochodu: parseInt(id_samochodu),
      data_analizy: new Date().toISOString(),
      okres_analizy: {
        data_od: data_od,
        data_do: data_do
      },
      statystyki_ogolne,
      analiza_dzienna,
      wzorce_pracy,
      szczegolowe_zdarzenia: categorizedEvents,
      analiza_efektywnosci,
      analiza_geograficzna
    };

    console.log(`✅ Analiza samochodu zakończona pomyślnie`);
    console.log(`   Czas pracy: ${Math.floor(statystyki_ogolne.laczny_czas_pracy / 60)}h ${statystyki_ogolne.laczny_czas_pracy % 60}m`);
    console.log(`   Przebieg: ${statystyki_ogolne.przebieg_calkowity}km`);
    console.log(`   Rozruchy: ${statystyki_ogolne.liczba_rozruchow}, Wyłączenia: ${statystyki_ogolne.liczba_wylaczen}`);
    console.log(`   Średnia prędkość: ${statystyki_ogolne.srednia_predkosc} km/h, Max: ${statystyki_ogolne.maksymalna_predkosc} km/h`);

    res.json(result);

  } catch (error) {
    console.error('❌ Błąd podczas analizy samochodu:', error);
    res.status(500).json({ 
      error: 'Wystąpił błąd podczas analizy samochodu',
      details: error.message 
    });
  }
});

// Uruchom serwer
app.listen(port, () => {
  console.log(`Serwer działa na porcie ${port}`);
});

