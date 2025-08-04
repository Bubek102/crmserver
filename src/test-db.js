import pg from 'pg';
const { Pool } = pg;

const pool = new Pool({
  user: 'postgres',
  password: 'Bodzio1',
  host: 'localhost',
  port: 5432,
  database: 'scanvet',
});

async function testConnection() {
  try {
    const client = await pool.connect();
    console.log('Połączenie z bazą danych udane!');
    
    // Test zapytania
    const result = await client.query('SELECT NOW()');
    console.log('Aktualny czas w bazie danych:', result.rows[0].now);
    
    client.release();
    await pool.end();
  } catch (error) {
    console.error('Błąd połączenia z bazą danych:', error);
  }
}

testConnection(); 