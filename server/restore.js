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

// Katalog z backupami
const BACKUP_DIR = path.join(__dirname, 'backups');

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) {
    console.log('Katalog backup nie istnieje.');
    return [];
  }

  const files = fs.readdirSync(BACKUP_DIR)
    .filter(file => file.endsWith('.sql'))
    .sort((a, b) => {
      const statsA = fs.statSync(path.join(BACKUP_DIR, a));
      const statsB = fs.statSync(path.join(BACKUP_DIR, b));
      return statsB.mtime - statsA.mtime;
    });

  return files;
}

function restoreBackup(backupFileName) {
  const backupPath = path.join(BACKUP_DIR, backupFileName);
  
  if (!fs.existsSync(backupPath)) {
    console.error(`Plik backup nie istnieje: ${backupPath}`);
    return;
  }

  console.log(`Rozpoczynam przywracanie z backupu: ${backupFileName}`);
  console.log('UWAGA: To operacja destrukcyjna! Wszystkie dane zostaną zastąpione.');

  // Komenda psql do przywracania
  const command = `PGPASSWORD="${DB_PASSWORD}" psql -h ${DB_HOST} -p ${DB_PORT} -U ${DB_USER} -d ${DB_NAME} -f "${backupPath}"`;

  exec(command, (error, stdout, stderr) => {
    if (error) {
      console.error('Błąd podczas przywracania backupu:', error);
      return;
    }
    if (stderr) {
      console.error('Stderr:', stderr);
    }
    
    console.log('Przywracanie zakończone pomyślnie!');
    console.log('Stdout:', stdout);
  });
}

// Główna logika
if (require.main === module) {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('Dostępne backupy:');
    const backups = listBackups();
    
    if (backups.length === 0) {
      console.log('Brak dostępnych backupów.');
    } else {
      backups.forEach((file, index) => {
        const filePath = path.join(BACKUP_DIR, file);
        const stats = fs.statSync(filePath);
        const fileSizeInMB = (stats.size / (1024 * 1024)).toFixed(2);
        console.log(`${index + 1}. ${file} (${fileSizeInMB} MB) - ${stats.mtime.toLocaleString('pl-PL')}`);
      });
      console.log('\nUżycie: node restore.js <nazwa_pliku_backup>');
      console.log('Przykład: node restore.js backup_scanvet_2024-01-15.sql');
    }
  } else {
    const backupFileName = args[0];
    restoreBackup(backupFileName);
  }
}

module.exports = { listBackups, restoreBackup }; 