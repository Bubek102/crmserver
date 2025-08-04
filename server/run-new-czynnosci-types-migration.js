const fs = require('fs');
const path = require('path');
const db = require('./config/db');

async function runMigration() {
  console.log('Uruchamiam migrację nowych typów czynności...');
  
  try {
    // Wczytaj plik migracji
    const migrationPath = path.join(__dirname, 'migrations', 'add_new_czynnosci_types.sql');
    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    
    // Wykonaj migrację
    await db.query(migrationSQL);
    
    console.log('✅ Migracja nowych typów czynności zakończona pomyślnie!');
    console.log('');
    console.log('Dodane typy czynności:');
    console.log('- Start pracy');
    console.log('- Koniec pracy');
    console.log('- Praca niewiązana');
    console.log('');
    console.log('Nowe typy są teraz dostępne w aplikacji.');
    
  } catch (error) {
    console.error('❌ Błąd podczas migracji:', error);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

// Uruchom migrację jeśli skrypt jest wywołany bezpośrednio
if (require.main === module) {
  runMigration();
}

module.exports = { runMigration }; 