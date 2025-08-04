# System Backupu Bazy Danych

## Opis
System automatycznego backupu bazy danych PostgreSQL dla aplikacji ScanVet.

## Pliki
- `backup.js` - Skrypt tworzący backup bazy danych
- `scheduler.js` - Harmonogram automatycznego backupu
- `restore.js` - Skrypt do przywracania backupu
- `backups/` - Katalog z plikami backup

## Instalacja

1. Zainstaluj zależności:
```bash
npm install
```

2. Upewnij się, że masz zainstalowane narzędzia PostgreSQL:
   - `pg_dump` - do tworzenia backupu
   - `psql` - do przywracania backupu

## Konfiguracja

Upewnij się, że plik `.env` zawiera poprawne dane dostępowe do bazy:
```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=scanvet
DB_USER=your_username
DB_PASSWORD=your_password
```

## Użycie

### Ręczny backup
```bash
npm run backup
```

### Uruchomienie harmonogramu
```bash
npm run scheduler
```

### Przywracanie backupu
```bash
# Lista dostępnych backupów
node restore.js

# Przywracanie konkretnego backupu
node restore.js backup_scanvet_2024-01-15.sql
```

## Harmonogram

- **Codzienny backup**: 23:00 (11 PM)
- **Tygodniowy backup**: Niedziela 22:00 (10 PM)
- **Strefa czasowa**: Europe/Warsaw

## Automatyzacja

### Opcja 1: Uruchomienie jako usługa systemowa

#### Windows (Task Scheduler)
1. Otwórz Task Scheduler
2. Utwórz nowe zadanie
3. Ustaw trigger: codziennie o 23:00
4. Akcja: uruchom `npm run backup` w katalogu server

#### Linux (systemd)
Utwórz plik `/etc/systemd/system/scanvet-backup.service`:
```ini
[Unit]
Description=ScanVet Database Backup
After=network.target

[Service]
Type=oneshot
User=your_user
WorkingDirectory=/path/to/scanvet/server
ExecStart=/usr/bin/node backup.js
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

Utwórz plik `/etc/systemd/system/scanvet-backup.timer`:
```ini
[Unit]
Description=Run ScanVet backup daily at 23:00
Requires=scanvet-backup.service

[Timer]
OnCalendar=*-*-* 23:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

Aktywuj timer:
```bash
sudo systemctl enable scanvet-backup.timer
sudo systemctl start scanvet-backup.timer
```

### Opcja 2: Cron (Linux/Mac)
```bash
# Edytuj crontab
crontab -e

# Dodaj linię (codziennie o 23:00)
0 23 * * * cd /path/to/scanvet/server && node backup.js >> backup.log 2>&1
```

### Opcja 3: Uruchomienie w tle z aplikacją
Dodaj do `index.js`:
```javascript
// Na końcu pliku
if (process.env.NODE_ENV === 'production') {
  require('./scheduler');
}
```

## Zarządzanie backupami

### Automatyczne czyszczenie
- Backupy starsze niż 30 dni są automatycznie usuwane
- Można zmienić ten okres w `backup.js`

### Ręczne zarządzanie
```bash
# Sprawdź rozmiar katalogu backup
du -sh backups/

# Usuń stare backupy
find backups/ -name "*.sql" -mtime +30 -delete
```

## Bezpieczeństwo

1. **Szyfrowanie**: Rozważ szyfrowanie plików backup
2. **Kopia zapasowa**: Kopiuj backupy na zewnętrzny dysk/cloud
3. **Testowanie**: Regularnie testuj przywracanie backupów
4. **Monitoring**: Sprawdzaj logi backupów

## Rozwiązywanie problemów

### Błąd: pg_dump command not found
Zainstaluj PostgreSQL client tools:
- Windows: Pobierz z https://www.postgresql.org/download/windows/
- Linux: `sudo apt-get install postgresql-client`
- Mac: `brew install postgresql`

### Błąd: Permission denied
Sprawdź uprawnienia użytkownika do bazy danych i katalogu backup.

### Błąd: Connection refused
Sprawdź czy PostgreSQL jest uruchomiony i czy dane w `.env` są poprawne.

## Monitoring

Sprawdź logi:
```bash
# Jeśli używasz cron
tail -f backup.log

# Jeśli uruchamiasz jako usługa
journalctl -u scanvet-backup.service -f
``` 