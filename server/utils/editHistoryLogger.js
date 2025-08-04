/**
 * Moduł do tworzenia czynności typu "Edycja" z opisem zmian
 */

/**
 * Mapuje nazwy tabel na nazwy wyświetlane
 * @param {string} tableName - Nazwa tabeli w bazie danych
 * @returns {string} Nazwa wyświetlana
 */
function getTableDisplayName(tableName) {
  const tableMap = {
    'czynnosc': 'czynności',
    'klient': 'klienta',
    'produkt': 'produktu',
    'pracownik': 'pracownika',
    'zamowienie': 'zamówienia',
    'pozycja_zamowienia': 'pozycji zamówienia'
  };
  
  return tableMap[tableName] || tableName;
}

/**
 * Mapuje nazwy pól na nazwy wyświetlane
 * @param {string} fieldName - Nazwa pola w bazie danych
 * @returns {string} Nazwa wyświetlana
 */
function getFieldDisplayName(fieldName) {
  const fieldMap = {
    'typ_czynnosci': 'Typ czynności',
    'notatka': 'Notatka',
    'id_klienta': 'Klient',
    'czas_start': 'Czas rozpoczęcia',
    'czas_koniec': 'Czas zakończenia',
    'nazwa': 'Nazwa',
    'opis': 'Opis',
    'kategoria': 'Kategoria',
    'cena': 'Cena',
    'aktywny': 'Status aktywny',
    'imie': 'Imię',
    'nazwisko': 'Nazwisko',
    'email': 'Email',
    'telefon': 'Telefon',
    'ulica': 'Ulica',
    'miasto': 'Miasto',
    'kod_pocztowy': 'Kod pocztowy',
    'nazwa_firmy': 'Nazwa firmy',
    'nip': 'NIP',
    'status': 'Status',
    'wartosc_calkowita': 'Wartość całkowita',
    'ilosc': 'Ilość',
    'cena_jednostkowa': 'Cena jednostkowa'
  };
  
  return fieldMap[fieldName] || fieldName;
}

/**
 * Tworzy czynność typu "Edycja" z opisem zmian
 * @param {Object} db - Obiekt bazy danych
 * @param {string} tableName - Nazwa tabeli
 * @param {number} recordId - ID rekordu
 * @param {Object} changes - Obiekt ze zmianami { fieldName: { old: value, new: value } }
 * @param {number} editedBy - ID pracownika
 * @param {Object} additionalInfo - Dodatkowe informacje
 */
async function createEditActivity(db, tableName, recordId, changes, editedBy, additionalInfo = null) {
  try {
    const now = new Date();
    const currentDateTime = now.toISOString();
    const currentDate = now.toISOString().slice(0, 10);

    // Przygotuj opis zmian
    const changeDescriptions = [];
    for (const [fieldName, change] of Object.entries(changes)) {
      const fieldDisplayName = getFieldDisplayName(fieldName);
      const oldValue = change.old !== null && change.old !== undefined ? String(change.old) : 'brak';
      const newValue = change.new !== null && change.new !== undefined ? String(change.new) : 'brak';
      
      changeDescriptions.push(`${fieldDisplayName}: "${oldValue}" → "${newValue}"`);
    }

    const editDescription = changeDescriptions.join(', ');
    const tableDisplayName = getTableDisplayName(tableName);
    
    let notatka = `Edycja ${tableDisplayName} (ID: ${recordId}): ${editDescription}`;

    // Dodaj dodatkowe informacje jeśli są
    if (additionalInfo && additionalInfo.action) {
      notatka = `${additionalInfo.action}: ${notatka}`;
    }

    // Dodaj informacje o zrzucie danych jeśli są dostępne
    if (additionalInfo && additionalInfo.snapshot_data) {
      const snapshot = additionalInfo.snapshot_data;
      console.log('🔍 Debug - Zrzut danych dla', tableName, ':', snapshot);
      notatka += `\n\n📸 Zrzut danych przed edycją:`;
      
      if (tableName === 'klient') {
        notatka += `\n- Nazwa firmy: ${snapshot.nazwa_firmy || 'brak'}`;
        notatka += `\n- Email: ${snapshot.email || 'brak'}`;
        notatka += `\n- Telefon: ${snapshot.telefon || 'brak'}`;
        notatka += `\n- Adres: ${snapshot.ulica || 'brak'}, ${snapshot.kod_pocztowy || 'brak'} ${snapshot.miasto || 'brak'}`;
        notatka += `\n- NIP: ${snapshot.nip || 'brak'}`;
        notatka += `\n- REGON: ${snapshot.regon || 'brak'}`;
        notatka += `\n- Status: ${snapshot.status || 'brak'}`;
        if (snapshot.latitude && snapshot.longitude) {
          notatka += `\n- Współrzędne: ${snapshot.latitude}, ${snapshot.longitude}`;
        }
      } else if (tableName === 'produkt') {
        console.log('🔍 Debug - Dodawanie zrzutu danych produktu do notatki');
        notatka += `\n- Nazwa produktu: ${snapshot.nazwa || 'brak'}`;
        notatka += `\n- Kategoria: ${snapshot.kategoria || 'brak'}`;
        notatka += `\n- Cena: ${snapshot.cena ? `${snapshot.cena.toLocaleString('pl-PL')} zł` : 'brak'}`;
        notatka += `\n- Opis: ${snapshot.opis || 'brak'}`;
        notatka += `\n- Status aktywny: ${snapshot.aktywny ? 'Tak' : 'Nie'}`;
      }
    } else {
      console.log('⚠️ Debug - Brak zrzutu danych dla', tableName);
    }

    // Wstaw czynność edycji
    const insertQuery = `
      INSERT INTO czynnosc (id_pracownika, typ_czynnosci, notatka, czas_start, data_dnia, id_klienta)
      VALUES ($1, $2, $3, $4, $5, $6)
    `;

    await db.query(insertQuery, [
      editedBy,
      'Edycja',
      notatka,
      currentDateTime,
      currentDate,
      null // id_klienta - edycje nie są związane z klientami
    ]);

    console.log(`📝 Utworzono czynność edycji: ${notatka}`);
  } catch (error) {
    console.error('❌ Błąd podczas tworzenia czynności edycji:', error);
    // Nie rzucamy błędu, żeby nie przerwać głównej operacji
  }
}

module.exports = {
  createEditActivity
}; 