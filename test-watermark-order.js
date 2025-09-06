// Test watermark order in pipeline
console.log('🧪 Testing Watermark Order in Pipeline\n');

// Current order in processPhoto():
console.log('CURRENT ORDER:');
console.log('1. processWithOpenAI() - returns beautified image');
console.log('2. postprocessImage() - validates, enhances, AND recomposites on brand BG');
console.log('3. addBranding() - adds watermark');
console.log('4. saveProcessedImage()');

console.log('\nPROBLEM:');
console.log('- postprocessImage() creates a NEW image with brand background');
console.log('- This happens AFTER addBranding()');
console.log('- So the watermark gets lost when recompositing');

console.log('\nSOLUTION:');
console.log('Move addBranding() to AFTER postprocessImage()');
console.log('New order should be:');
console.log('1. processWithOpenAI()');
console.log('2. postprocessImage() - includes brand BG');
console.log('3. addBranding() - adds watermark LAST');
console.log('4. saveProcessedImage()');

// Check current line numbers
const fs = require('fs');
const processorCode = fs.readFileSync('./src/processor.js', 'utf8');
const lines = processorCode.split('\n');

// Find the order
const postprocessLine = lines.findIndex(line => line.includes('postprocessImage(processedBuffer'));
const brandingLine = lines.findIndex(line => line.includes('addBranding(processedBuffer'));

console.log('\nCURRENT LINE NUMBERS:');
console.log(`postprocessImage: line ${postprocessLine + 1}`);
console.log(`addBranding: line ${brandingLine + 1}`);

if (brandingLine < postprocessLine) {
  console.log('\n✅ CONFIRMED: addBranding is called BEFORE postprocessImage');
  console.log('This explains why the watermark disappears!');
}