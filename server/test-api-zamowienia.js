const fetch = require('node-fetch');

async function testApiZamowienia() {
  try {
    console.log('Testowanie endpointu API zamówień...');
    
    // Test GET /api/zamowienia
    const response = await fetch('http://localhost:3001/api/zamowienia');
    console.log('Status:', response.status);
    
    if (response.ok) {
      const data = await response.json();
      console.log('Dane z API:', JSON.stringify(data, null, 2));
    } else {
      const error = await response.text();
      console.log('Błąd:', error);
    }
    
  } catch (error) {
    console.error('Błąd połączenia:', error.message);
  }
}

testApiZamowienia(); 