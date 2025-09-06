// Test different ways to pass ENV variables in Electron context
const Store = require('electron-store');

console.log('🧪 Testing ENV Variable Passing Methods\n');

// Method 1: Direct process.env
console.log('Method 1 - Direct process.env:');
console.log('OUTPUT_BG_COLOR =', process.env.OUTPUT_BG_COLOR || 'undefined');

// Method 2: Through Store
console.log('\nMethod 2 - Through Store:');
try {
  const store = new Store();
  // Set it in store
  store.set('outputBgColor', '#FAF6F1');
  console.log('Set in store:', store.get('outputBgColor'));
  
  // Simulate reading in processor
  const bgColor = store.get('outputBgColor', '#FFFFFF');
  console.log('Read from store:', bgColor);
} catch (error) {
  console.log('Store error:', error.message);
}

// Method 3: Check if dotenv is loaded
console.log('\nMethod 3 - Check dotenv:');
const dotenv = require('dotenv');
const result = dotenv.config();
if (result.error) {
  console.log('Dotenv error:', result.error);
} else {
  console.log('Dotenv loaded successfully');
  console.log('OUTPUT_BG_COLOR after dotenv:', process.env.OUTPUT_BG_COLOR || 'undefined');
}

// Method 4: Manual .env parsing
console.log('\nMethod 4 - Manual .env read:');
const fs = require('fs');
const path = require('path');
try {
  const envPath = path.join(__dirname, '.env');
  const envContent = fs.readFileSync(envPath, 'utf8');
  const lines = envContent.split('\n');
  const bgColorLine = lines.find(line => line.startsWith('OUTPUT_BG_COLOR'));
  console.log('Found in .env:', bgColorLine);
} catch (error) {
  console.log('Error reading .env:', error.message);
}