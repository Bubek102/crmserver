const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Konfiguracja
const DB_HOST = process.env.DB_HOST;
const DB_PORT = process.env.DB_PORT;
const DB_NAME = process.env.DB_NAME;
const DB_USER = process.env.DB_USER;
const DB_PASSWORD = process.env.DB_PASSWORD;

// Katalog na backup
const BACKUP_DIR = path.join(__dirname, 'backups');

// Upewnij się, że katalog backup istnieje
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function createBackup() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
  const backupFileName = `backup_${DB_NAME}_${timestamp}.sql`;
  const backupPath = path.join(BACKUP_DIR, backupFileName);

  // Komenda pg_dump
  const command = `PGPASSWORD="${DB_PASSWORD}" pg_dump -h ${DB_HOST} -p ${DB_PORT} -U ${DB_USER} -d ${DB_NAME} -f "${backupPath}"`;

  console.log(`Rozpoczynam backup bazy danych: ${DB_NAME}`);
  console.log(`Plik backup: ${backupPath}`);

  exec(command, (error, stdout, stderr) => {
    if (error) {
      console.error('Błąd podczas tworzenia backupu:', error);
      return;
    }
    if (stderr) {
      console.error('Stderr:', stderr);
    }
    
    console.log(`Backup zakończony pomyślnie: ${backupPath}`);
    
    // Sprawdź rozmiar pliku
    const stats = fs.statSync(backupPath);
    const fileSizeInMB = (stats.size / (1024 * 1024)).toFixed(2);
    console.log(`Rozmiar pliku backup: ${fileSizeInMB} MB`);
    
    // Usuń stare backupy (starsze niż 30 dni)
    cleanupOldBackups();
  });
}

function cleanupOldBackups() {
  const maxAge = 30 * 24 * 60 * 60 * 1000; // 30 dni w milisekundach
  const now = Date.now();

  fs.readdir(BACKUP_DIR, (err, files) => {
    if (err) {
      console.error('Błąd podczas czytania katalogu backup:', err);
      return;
    }

    files.forEach(file => {
      const filePath = path.join(BACKUP_DIR, file);
      const stats = fs.statSync(filePath);
      
      if (now - stats.mtime.getTime() > maxAge) {
        fs.unlinkSync(filePath);
        console.log(`Usunięto stary backup: ${file}`);
      }
    });
  });
}

// Jeśli skrypt jest uruchamiany bezpośrednio
if (require.main === module) {
  createBackup();
}

module.exports = { createBackup, cleanupOldBackups }; 