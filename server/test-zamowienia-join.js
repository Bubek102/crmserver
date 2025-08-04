const db = require('./config/db');

async function testZamowieniaJoin() {
  try {
    console.log('Testowanie JOIN-ów dla zamówień...');
    
    // Test zapytania z endpointu
    const query = `
      SELECT z.*, 
             p.imie AS pracownik_imie, p.nazwisko AS pracownik_nazwisko, p.email AS pracownik_email,
             k.nazwa_firmy AS klient_nazwa, k.ulica AS klient_ulica, k.kod_pocztowy AS klient_kod_pocztowy, 
             k.miasto AS klient_miasto, k.email AS klient_email, k.telefon AS klient_telefon
      FROM zamowienie z
      LEFT JOIN pracownik p ON z.id_pracownika = p.id
      LEFT JOIN klient k ON z.id_klienta = k.id
      ORDER BY z.data_utworzenia DESC
    `;
    
    const result = await db.query(query);
    console.log('Wynik JOIN-a:', JSON.stringify(result.rows, null, 2));
    
    // Sprawdź czy pracownik istnieje
    const pracownik = await db.query('SELECT * FROM pracownik WHERE id = 1');
    console.log('\nPracownik ID 1:', pracownik.rows[0]);
    
    // Sprawdź czy klient istnieje
    const klient = await db.query('SELECT * FROM klient WHERE id = 9598');
    console.log('\nKlient ID 9598:', klient.rows[0]);
    
  } catch (error) {
    console.error('Błąd:', error);
  } finally {
    process.exit(0);
  }
}

testZamowieniaJoin(); 