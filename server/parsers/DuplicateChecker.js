const db = require('../config/db');

// Funkcja konwersji daty z formatu polskiego na ISO
function convertDatePLtoISO(dateStr) {
  if (!dateStr) return null;
  
  // Sprawdź czy data jest już w formacie ISO
  if (dateStr.includes('T') || dateStr.includes('-')) {
    return dateStr;
  }
  
  // Konwertuj z formatu DD.MM.YYYY na YYYY-MM-DD
  const parts = dateStr.split('.');
  if (parts.length === 3) {
    const [day, month, year] = parts;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  
  return dateStr; // Zwróć oryginalną wartość jeśli nie można przekonwertować
}

class DuplicateChecker {
  constructor() {
    this.tolerance = 0.0001; // ~10m tolerancja dla współrzędnych
  }

  /**
   * Sprawdza duplikaty dla listy punktów GPS
   * @param {Array} points - lista punktów do sprawdzenia
   * @param {string} vehicleId - ID pojazdu
   * @returns {Object} - wynik sprawdzenia z duplikatami
   */
  async checkDuplicates(points, vehicleId) {
    const duplicates = [];
    const uniquePoints = [];
    let totalDuplicates = 0;

    for (const point of points) {
      const isDuplicate = await this.isDuplicate(point, vehicleId);
      
      if (isDuplicate) {
        duplicates.push({
          point: point,
          reason: 'Istnieje w bazie danych',
          existingRecord: isDuplicate
        });
        totalDuplicates++;
      } else {
        uniquePoints.push(point);
      }
    }

    return {
      totalPoints: points.length,
      uniquePoints: uniquePoints,
      duplicatePoints: duplicates,
      totalDuplicates: totalDuplicates,
      hasDuplicates: totalDuplicates > 0
    };
  }

  /**
   * Sprawdza czy punkt jest duplikatem
   * @param {Object} point - punkt do sprawdzenia
   * @param {string} vehicleId - ID pojazdu
   * @returns {Object|null} - istniejący rekord lub null
   */
  async isDuplicate(point, vehicleId) {
    try {
      // Najpierw znajdź pojazd w bazie po vehicle_id
      const vehicleResult = await db.query(
        'SELECT id FROM samochod WHERE vehicle_id = $1',
        [vehicleId]
      );

      if (vehicleResult.rows.length === 0) {
        return null; // Pojazd nie istnieje, nie ma duplikatów
      }

      const dbVehicleId = vehicleResult.rows[0].id;

      // Sprawdź duplikaty - dokładne dopasowanie wszystkich pól
      const result = await db.query(`
        SELECT id, zdarzenie, lat, lon, data, czas, okolice, okres_komentarz, przebieg_km
        FROM punktgps 
        WHERE pojazd_id = $1 
          AND zdarzenie = $2
          AND lat = $3
          AND lon = $4
          AND data = $5
          AND czas = $6
          AND COALESCE(okolice, '') = COALESCE($7, '')
          AND COALESCE(okres_komentarz, '') = COALESCE($8, '')
          AND COALESCE(przebieg_km, 0) = COALESCE($9, 0)
        LIMIT 1
      `, [
        dbVehicleId,
        point.Zdarzenie,
        point.LAT,
        point.LON,
        convertDatePLtoISO(point.Data),
        point.Czas,
        point.Okolice || '',
        point['Okres (komentarz)'] || '',
        point['Przebieg (km)'] || 0
      ]);

      return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error) {
      console.error('Błąd podczas sprawdzania duplikatów:', error);
      return null;
    }
  }

  /**
   * Usuwa duplikaty z listy punktów (filtruje)
   * @param {Array} points - lista punktów
   * @param {string} vehicleId - ID pojazdu
   * @returns {Array} - lista punktów bez duplikatów
   */
  async removeDuplicates(points, vehicleId) {
    const result = await this.checkDuplicates(points, vehicleId);
    return result.uniquePoints;
  }

  /**
   * Zastępuje istniejące rekordy nowymi
   * @param {Array} points - lista punktów do zastąpienia
   * @param {string} vehicleId - ID pojazdu
   * @returns {Object} - wynik operacji
   */
  async replaceDuplicates(points, vehicleId) {
    const client = await db.pool.connect();
    let replacedCount = 0;

    try {
      await client.query('BEGIN');

      // Znajdź pojazd w bazie
      const vehicleResult = await client.query(
        'SELECT id FROM samochod WHERE vehicle_id = $1',
        [vehicleId]
      );

      if (vehicleResult.rows.length === 0) {
        throw new Error('Pojazd nie istnieje w bazie danych');
      }

      const dbVehicleId = vehicleResult.rows[0].id;

      for (const point of points) {
        // Usuń istniejący rekord
        const deleteResult = await client.query(`
          DELETE FROM punktgps 
          WHERE pojazd_id = $1 
            AND zdarzenie = $2
            AND lat = $3
            AND lon = $4
            AND data = $5
            AND czas = $6
            AND COALESCE(okolice, '') = COALESCE($7, '')
            AND COALESCE(okres_komentarz, '') = COALESCE($8, '')
            AND COALESCE(przebieg_km, 0) = COALESCE($9, 0)
        `, [
          dbVehicleId,
          point.Zdarzenie,
          point.LAT,
          point.LON,
          convertDatePLtoISO(point.Data),
          point.Czas,
          point.Okolice || '',
          point['Okres (komentarz)'] || '',
          point['Przebieg (km)'] || 0
        ]);

        if (deleteResult.rowCount > 0) {
          replacedCount++;
        }
      }

      await client.query('COMMIT');
      return { replacedCount, totalPoints: points.length };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Generuje raport duplikatów
   * @param {Object} duplicateResult - wynik sprawdzenia duplikatów
   * @returns {Object} - raport dla użytkownika
   */
  generateReport(duplicateResult) {
    const { totalPoints, uniquePoints, duplicatePoints, totalDuplicates } = duplicateResult;

    return {
      summary: {
        totalPoints,
        uniquePoints: uniquePoints.length,
        duplicatePoints: totalDuplicates,
        percentageDuplicates: totalPoints > 0 ? Math.round((totalDuplicates / totalPoints) * 100) : 0
      },
      details: duplicatePoints.map(dup => ({
        zdarzenie: dup.point.Zdarzenie,
        data: dup.point.Data,
        czas: dup.point.Czas,
        okolice: dup.point.Okolice,
        existingId: dup.existingRecord?.id
      })),
      recommendations: this.getRecommendations(duplicateResult)
    };
  }

  /**
   * Generuje rekomendacje na podstawie duplikatów
   * @param {Object} duplicateResult - wynik sprawdzenia duplikatów
   * @returns {Array} - lista rekomendacji
   */
  getRecommendations(duplicateResult) {
    const { totalPoints, totalDuplicates } = duplicateResult;
    const percentage = totalPoints > 0 ? (totalDuplicates / totalPoints) * 100 : 0;

    const recommendations = [];

    if (percentage > 50) {
      recommendations.push('Wysoki procent duplikatów - rozważ zastąpienie istniejących rekordów');
    } else if (percentage > 20) {
      recommendations.push('Średni procent duplikatów - rozważ ręczne sprawdzenie');
    } else if (percentage > 0) {
      recommendations.push('Niski procent duplikatów - bezpiecznie pomiń duplikaty');
    } else {
      recommendations.push('Brak duplikatów - bezpieczny import');
    }

    if (totalDuplicates > 0) {
      recommendations.push(`Znaleziono ${totalDuplicates} duplikatów z ${totalPoints} punktów`);
    }

    return recommendations;
  }
}

module.exports = DuplicateChecker; 