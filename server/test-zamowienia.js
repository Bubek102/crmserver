const db = require('./config/db');

async function testZamowienia() {
  try {
    console.log('Sprawdzanie zamówień w bazie...');
    
    const result = await db.query('SELECT * FROM zamowienie');
    console.log('Wszystkie zamówienia:', result.rows);
    
    if (result.rows.length > 0) {
      console.log('\nSzczegóły zamówień:');
      for (const zamowienie of result.rows) {
        console.log(`\nZamówienie #${zamowienie.id}:`);
        console.log(`- Status: ${zamowienie.status}`);
        console.log(`- Pracownik ID: ${zamowienie.id_pracownika}`);
        console.log(`- Klient ID: ${zamowienie.id_klienta}`);
        console.log(`- Czynność ID: ${zamowienie.id_czynnosc}`);
        console.log(`- Wartość: ${zamowienie.wartosc_calkowita}`);
        console.log(`- Data utworzenia: ${zamowienie.data_utworzenia}`);
        
        // Pobierz pozycje zamówienia
        const pozycje = await db.query('SELECT * FROM pozycja_zamowienia WHERE id_zamowienia = $1', [zamowienie.id]);
        console.log(`- Pozycje: ${pozycje.rows.length}`);
      }
    } else {
      console.log('Brak zamówień w bazie.');
    }
    
  } catch (error) {
    console.error('Błąd:', error);
  } finally {
    process.exit(0);
  }
}

testZamowienia(); 