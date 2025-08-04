const cron = require('node-cron');
const { createBackup } = require('./backup');

console.log('Uruchamiam harmonogram backupu bazy danych...');

// Backup codziennie o 23:00 (11 PM)
cron.schedule('0 23 * * *', () => {
  console.log('=== Rozpoczynam codzienny backup bazy danych ===');
  console.log('Data:', new Date().toLocaleString('pl-PL'));
  createBackup();
}, {
  scheduled: true,
  timezone: "Europe/Warsaw"
});

// Backup co tydzień w niedzielę o 22:00 (10 PM)
cron.schedule('0 22 * * 0', () => {
  console.log('=== Rozpoczynam tygodniowy backup bazy danych ===');
  console.log('Data:', new Date().toLocaleString('pl-PL'));
  createBackup();
}, {
  scheduled: true,
  timezone: "Europe/Warsaw"
});

console.log('Harmonogram backupu został skonfigurowany:');
console.log('- Codzienny backup: 23:00');
console.log('- Tygodniowy backup: Niedziela 22:00');
console.log('Strefa czasowa: Europe/Warsaw');

// Uruchom backup testowy przy starcie (opcjonalnie)
// createBackup(); 