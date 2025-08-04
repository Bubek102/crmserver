import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({
  user: 'postgres',
  password: 'Bodzio1',
  host: 'localhost',
  port: 5432,
  database: 'scanvet',
});

export default pool; 