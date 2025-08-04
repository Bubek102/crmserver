const { createBackup, cleanupOldBackups } = require('./backup');
const cron = require('node-cron');

class BackupService {
  constructor() {
    this.isRunning = false;
    this.schedules = [];
  }

  start() {
    if (this.isRunning) {
      console.log('Backup service już jest uruchomiony');
      return;
    }

    console.log('Uruchamiam Backup Service...');

    // Codzienny backup o 23:00
    const dailySchedule = cron.schedule('0 23 * * *', () => {
      console.log('=== Rozpoczynam codzienny backup bazy danych ===');
      console.log('Data:', new Date().toLocaleString('pl-PL'));
      this.performBackup('daily');
    }, {
      scheduled: true,
      timezone: "Europe/Warsaw"
    });

    // Tygodniowy backup w niedzielę o 22:00
    const weeklySchedule = cron.schedule('0 22 * * 0', () => {
      console.log('=== Rozpoczynam tygodniowy backup bazy danych ===');
      console.log('Data:', new Date().toLocaleString('pl-PL'));
      this.performBackup('weekly');
    }, {
      scheduled: true,
      timezone: "Europe/Warsaw"
    });

    this.schedules.push(dailySchedule, weeklySchedule);
    this.isRunning = true;

    console.log('Backup Service uruchomiony pomyślnie');
    console.log('- Codzienny backup: 23:00');
    console.log('- Tygodniowy backup: Niedziela 22:00');
    console.log('- Strefa czasowa: Europe/Warsaw');
  }

  stop() {
    if (!this.isRunning) {
      console.log('Backup service nie jest uruchomiony');
      return;
    }

    console.log('Zatrzymuję Backup Service...');
    
    this.schedules.forEach(schedule => {
      schedule.stop();
    });
    
    this.schedules = [];
    this.isRunning = false;
    
    console.log('Backup Service zatrzymany');
  }

  async performBackup(type = 'manual') {
    try {
      console.log(`Rozpoczynam backup typu: ${type}`);
      const startTime = Date.now();
      
      await createBackup();
      
      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      console.log(`Backup typu ${type} zakończony pomyślnie w ${duration}s`);
      
      // Czyszczenie starych backupów po każdym backupie
      cleanupOldBackups();
      
    } catch (error) {
      console.error(`Błąd podczas backupu typu ${type}:`, error);
    }
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      schedules: this.schedules.length,
      nextDailyBackup: this.getNextBackupTime('0 23 * * *'),
      nextWeeklyBackup: this.getNextBackupTime('0 22 * * 0')
    };
  }

  getNextBackupTime(cronExpression) {
    const parser = require('cron-parser');
    const interval = parser.parseExpression(cronExpression, {
      tz: 'Europe/Warsaw'
    });
    return interval.next().toDate();
  }
}

// Singleton instance
const backupService = new BackupService();

// Auto-start jeśli NODE_ENV=production
if (process.env.NODE_ENV === 'production') {
  backupService.start();
}

module.exports = backupService; 