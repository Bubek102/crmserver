const db = require('./config/db');

async function testConnection() {
  try {
    // Test zapytania
    const result = await db.query('SELECT NOW()');
    console.log('Test zapytania udany:', result.rows[0]);
    
    // Sprawdź tabele w bazie
    const tables = await db.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
    `);
    console.log('Dostępne tabele:', tables.rows.map(row => row.table_name));
    
    // Sprawdź strukturę tabeli produkt
    const produktColumns = await db.query(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns 
      WHERE table_name = 'produkt'
      ORDER BY ordinal_position
    `);
    console.log('Struktura tabeli produkt:', produktColumns.rows);
    
    // Sprawdź przykładowe dane z tabeli produkt
    const produktData = await db.query('SELECT * FROM produkt LIMIT 3');
    console.log('Przykładowe produkty:', produktData.rows);
    
    // Sprawdź produkty z różnymi statusami aktywny
    const aktywneProdukty = await db.query('SELECT COUNT(*) as count FROM produkt WHERE aktywny = true');
    const nieaktywneProdukty = await db.query('SELECT COUNT(*) as count FROM produkt WHERE aktywny = false');
    console.log('Aktywne produkty:', aktywneProdukty.rows[0].count);
    console.log('Nieaktywne produkty:', nieaktywneProdukty.rows[0].count);
    
    // Test filtrowania przez API
    console.log('\n--- Test filtrowania API ---');
    const testAktywne = await db.query('SELECT * FROM produkt WHERE aktywny = true LIMIT 2');
    console.log('Aktywne produkty (test):', testAktywne.rows);
    
    const testNieaktywne = await db.query('SELECT * FROM produkt WHERE aktywny = false LIMIT 2');
    console.log('Nieaktywne produkty (test):', testNieaktywne.rows);
    
    // Sprawdź konkretny produkt o ID 6
    console.log('\n--- Test produktu ID 6 ---');
    const produkt6 = await db.query('SELECT * FROM produkt WHERE id = 6');
    console.log('Produkt ID 6:', produkt6.rows[0]);
    
    // Sprawdź wszystkie nieaktywne produkty
    console.log('\n--- Wszystkie nieaktywne produkty ---');
    const wszystkieNieaktywne = await db.query('SELECT id, nazwa, aktywny FROM produkt WHERE aktywny = false');
    console.log('Nieaktywne produkty:', wszystkieNieaktywne.rows);
    
  } catch (err) {
    console.error('Błąd podczas testu:', err);
  } finally {
    // Zamknij pulę połączeń
    await db.pool.end();
  }
}

testConnection(); 