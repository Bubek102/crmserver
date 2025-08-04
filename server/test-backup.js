const backupService = require('./backup-service');
const { listBackups } = require('./restore');
const fs = require('fs');
const path = require('path');

async function testBackupSystem() {
  console.log('=== Test Systemu Backupu ===\n');

  // Test 1: Sprawdź status serwisu
  console.log('1. Status Backup Service:');
  const status = backupService.getStatus();
  console.log(status);
  console.log('');

  // Test 2: Ręczny backup
  console.log('2. Test ręcznego backupu:');
  try {
    await backupService.performBackup('test');
    console.log('✅ Ręczny backup zakończony pomyślnie');
  } catch (error) {
    console.log('❌ Błąd podczas ręcznego backupu:', error.message);
  }
  console.log('');

  // Test 3: Sprawdź utworzone backupy
  console.log('3. Lista dostępnych backupów:');
  const backups = listBackups();
  if (backups.length > 0) {
    backups.slice(0, 5).forEach((file, index) => {
      const filePath = path.join(__dirname, 'backups', file);
      const stats = fs.statSync(filePath);
      const fileSizeInMB = (stats.size / (1024 * 1024)).toFixed(2);
      console.log(`   ${index + 1}. ${file} (${fileSizeInMB} MB) - ${stats.mtime.toLocaleString('pl-PL')}`);
    });
  } else {
    console.log('   Brak dostępnych backupów');
  }
  console.log('');

  // Test 4: Sprawdź katalog backup
  console.log('4. Informacje o katalogu backup:');
  const backupDir = path.join(__dirname, 'backups');
  if (fs.existsSync(backupDir)) {
    const stats = fs.statSync(backupDir);
    console.log(`   Katalog: ${backupDir}`);
    console.log(`   Utworzony: ${stats.birthtime.toLocaleString('pl-PL')}`);
    
    const files = fs.readdirSync(backupDir);
    const totalSize = files.reduce((total, file) => {
      const filePath = path.join(backupDir, file);
      const fileStats = fs.statSync(filePath);
      return total + fileStats.size;
    }, 0);
    
    console.log(`   Liczba plików: ${files.length}`);
    console.log(`   Całkowity rozmiar: ${(totalSize / (1024 * 1024)).toFixed(2)} MB`);
  } else {
    console.log('   Katalog backup nie istnieje');
  }
  console.log('');

  // Test 5: Sprawdź konfigurację bazy danych
  console.log('5. Konfiguracja bazy danych:');
  require('dotenv').config();
  const config = {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD ? '********' : 'undefined'
  };
  console.log(config);
  console.log('');

  console.log('=== Test zakończony ===');
}

// Uruchom test jeśli skrypt jest wywołany bezpośrednio
if (require.main === module) {
  testBackupSystem().catch(console.error);
}

module.exports = { testBackupSystem }; 