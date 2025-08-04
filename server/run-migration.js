const fs = require('fs');
const path = require('path');
const db = require('./config/db');

async function runMigration() {
  try {
    const migrationFile = process.argv[2];
    if (!migrationFile) {
      console.error('❌ Podaj nazwę pliku migracji jako argument');
      console.log('Przykład: node run-migration.js add_zamowienia.sql');
      process.exit(1);
    }
    
    console.log(`Uruchamianie migracji: ${migrationFile}...`);
    
    const migrationPath = path.join(__dirname, 'migrations', migrationFile);
    if (!fs.existsSync(migrationPath)) {
      console.error(`❌ Plik migracji nie istnieje: ${migrationPath}`);
      process.exit(1);
    }
    
    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    
    await db.query(migrationSQL);
    
    console.log('✅ Migracja zakończona pomyślnie!');
    console.log(`Plik ${migrationFile} został wykonany.`);
    
  } catch (error) {
    console.error('❌ Błąd podczas migracji:', error);
  } finally {
    process.exit(0);
  }
}

runMigration(); 