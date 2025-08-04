import { testConnection, createTables } from './db/queries';

async function test() {
  const isConnected = await testConnection();
  if (isConnected) {
    await createTables();
  }
}

test(); 