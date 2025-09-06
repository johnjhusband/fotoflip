#!/usr/bin/env node
const fs = require('fs').promises;
const path = require('path');

async function testSolution(solutionNumber) {
  if (!solutionNumber || solutionNumber < 1 || solutionNumber > 10) {
    console.log('Usage: node test-solution-quick.js [1-10]');
    console.log('Example: node test-solution-quick.js 3');
    return;
  }
  
  const testDir = path.join(__dirname, 'test-results-hermes');
  const processorPath = path.join(__dirname, 'src', 'processor.js');
  const solutionProcessorPath = path.join(testDir, `processor-solution-${solutionNumber}.js`);
  
  try {
    // Check if solution file exists
    await fs.access(solutionProcessorPath);
    
    // Copy solution processor to src
    const solutionCode = await fs.readFile(solutionProcessorPath, 'utf8');
    await fs.writeFile(processorPath, solutionCode);
    
    // Read solution info
    const infoPath = path.join(testDir, `solution-${solutionNumber}-info.json`);
    const info = JSON.parse(await fs.readFile(infoPath, 'utf8'));
    
    console.log(`✅ Activated Solution ${solutionNumber}: ${info.name}`);
    console.log('\n📝 Prompt:');
    console.log(info.prompt);
    console.log('\n🚀 Next steps:');
    console.log('1. Restart the fotoflip app');
    console.log('2. Process your test images');
    console.log(`3. Save results to: test-results-hermes/solution-${solutionNumber}-result.png`);
    
  } catch (error) {
    console.error(`❌ Error: ${error.message}`);
    console.log('\n💡 Run "node test-solutions-auto.js" first to set up test files');
  }
}

// Get solution number from command line
const solutionNumber = parseInt(process.argv[2]);
testSolution(solutionNumber);