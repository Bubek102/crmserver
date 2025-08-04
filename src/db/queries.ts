import pool from '../config/database';

// Przykładowa funkcja do testowania połączenia
export const testConnection = async () => {
  try {
    const client = await pool.connect();
    console.log('Połączenie z bazą danych udane!');
    client.release();
    return true;
  } catch (error) {
    console.error('Błąd połączenia z bazą danych:', error);
    return false;
  }
};

// Przykładowa funkcja do tworzenia tabeli
export const createTables = async () => {
  try {
    const client = await pool.connect();
    
    // Przykładowa tabela
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    
    console.log('Tabele zostały utworzone pomyślnie!');
    client.release();
    return true;
  } catch (error) {
    console.error('Błąd podczas tworzenia tabel:', error);
    return false;
  }
}; 