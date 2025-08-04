const fetch = require('node-fetch');

async function testAPI() {
  const baseUrl = 'http://localhost:3000';
  
  try {
    console.log('=== Test API Produktów ===\n');
    
    // Test 1: Wszystkie produkty
    console.log('1. Wszystkie produkty:');
    const allProducts = await fetch(`${baseUrl}/api/produkty`);
    const allData = await allProducts.json();
    console.log(`   Liczba produktów: ${allData.length}`);
    console.log(`   Przykładowe produkty:`, allData.slice(0, 2).map(p => ({ id: p.id, nazwa: p.nazwa, aktywny: p.aktywny })));
    
    // Test 2: Tylko aktywne produkty
    console.log('\n2. Tylko aktywne produkty:');
    const activeProducts = await fetch(`${baseUrl}/api/produkty?aktywny=true`);
    const activeData = await activeProducts.json();
    console.log(`   Liczba aktywnych produktów: ${activeData.length}`);
    console.log(`   Przykładowe aktywne:`, activeData.slice(0, 2).map(p => ({ id: p.id, nazwa: p.nazwa, aktywny: p.aktywny })));
    
    // Test 3: Tylko nieaktywne produkty
    console.log('\n3. Tylko nieaktywne produkty:');
    const inactiveProducts = await fetch(`${baseUrl}/api/produkty?aktywny=false`);
    const inactiveData = await inactiveProducts.json();
    console.log(`   Liczba nieaktywnych produktów: ${inactiveData.length}`);
    console.log(`   Nieaktywne produkty:`, inactiveData.map(p => ({ id: p.id, nazwa: p.nazwa, aktywny: p.aktywny })));
    
    // Test 4: Produkt o ID 77
    console.log('\n4. Produkt o ID 77:');
    const product77 = await fetch(`${baseUrl}/api/produkty/77`);
    if (product77.ok) {
      const productData = await product77.json();
      console.log(`   Produkt 77:`, { id: productData.id, nazwa: productData.nazwa, aktywny: productData.aktywny });
    } else {
      console.log(`   Błąd: ${product77.status}`);
    }
    
  } catch (error) {
    console.error('Błąd podczas testu API:', error.message);
  }
}

testAPI(); 