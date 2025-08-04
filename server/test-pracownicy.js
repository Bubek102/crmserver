const db = require('./config/db');

async function testPracownicy() {
  try {
    console.log('Sprawdzanie pracowników w bazie...');
    
    const result = await db.query('SELECT * FROM pracownik');
    console.log('Wszyscy pracownicy:', result.rows);
    
    if (result.rows.length === 0) {
      console.log('Brak pracowników w bazie! Dodaję przykładowych...');
      
      // Dodaj przykładowych pracowników
      await db.query(`
        INSERT INTO pracownik (imie, nazwisko, email, haslo_hash, rola) VALUES
        ('Jan', 'Kowalski', 'jan.kowalski@scanvet.pl', '$2b$10$adminhash', 'ADMIN'),
        ('Anna', 'Nowak', 'anna.nowak@scanvet.pl', '$2b$10$userhash', 'PRACOWNIK'),
        ('Piotr', 'Wiśniewski', 'piotr.wisniewski@scanvet.pl', '$2b$10$userhash', 'PRACOWNIK')
      `);
      
      console.log('Dodano przykładowych pracowników!');
      
      const newResult = await db.query('SELECT * FROM pracownik');
      console.log('Pracownicy po dodaniu:', newResult.rows);
    }
    
  } catch (error) {
    console.error('Błąd:', error);
  } finally {
    process.exit(0);
  }
}

testPracownicy(); 