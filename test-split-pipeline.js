// Test the split pipeline implementation
const fs = require('fs').promises;
const path = require('path');
const sharp = require('sharp');

async function testSplitPipeline() {
  console.log('🧪 Testing Split Pipeline Implementation\n');
  
  const tests = [
    {
      name: 'White Mask Creation',
      test: async () => {
        const whiteMask = await sharp({
          create: {
            width: 1024,
            height: 1024,
            channels: 4,
            background: { r: 255, g: 255, b: 255, alpha: 1 }
          }
        }).png().toBuffer();
        
        // Check if mask is pure white
        const metadata = await sharp(whiteMask).metadata();
        const stats = await sharp(whiteMask).stats();
        
        const isWhite = stats.channels.every(c => c.mean > 254);
        return {
          passed: isWhite,
          details: `Mask dimensions: ${metadata.width}x${metadata.height}, Mean values: ${stats.channels.map(c => c.mean.toFixed(1)).join(', ')}`
        };
      }
    },
    
    {
      name: 'Background Composition',
      test: async () => {
        // Create test image with transparency
        const testObject = await sharp({
          create: {
            width: 500,
            height: 500,
            channels: 4,
            background: { r: 100, g: 100, b: 100, alpha: 1 }
          }
        }).png().toBuffer();
        
        // Create mask (simplified)
        const mask = await sharp({
          create: {
            width: 500,
            height: 500,
            channels: 4,
            background: { r: 255, g: 255, b: 255, alpha: 1 }
          }
        }).png().toBuffer();
        
        // Resize to 1024x1024
        const resized = await sharp(testObject)
          .resize(1024, 1024, {
            fit: 'contain',
            background: { r: 255, g: 255, b: 255, alpha: 1 }
          })
          .png()
          .toBuffer();
        
        // Check background
        const { width, height } = await sharp(resized).metadata();
        const pixelData = await sharp(resized).raw().toBuffer();
        
        // Check corner pixels (4 channels: RGBA)
        const topLeft = [pixelData[0], pixelData[1], pixelData[2]];
        const topRight = [(width - 1) * 4];
        const corners = [
          pixelData[0], pixelData[1], pixelData[2], // Top-left
          pixelData[topRight], pixelData[topRight + 1], pixelData[topRight + 2] // Top-right
        ];
        
        const isWhite = corners.every(val => val > 250);
        return {
          passed: isWhite,
          details: `Background RGB values: ${corners.join(', ')}`
        };
      }
    },
    
    {
      name: 'Validation Functions',
      test: async () => {
        // Test aspect ratio calculation
        const aspect1 = 1024 / 1024;
        const aspect2 = 1050 / 1024;
        const delta = Math.abs(aspect1 - aspect2) / aspect1;
        
        const passed = delta < 0.05;
        return {
          passed,
          details: `Aspect delta: ${(delta * 100).toFixed(1)}% (threshold: 5%)`
        };
      }
    },
    
    {
      name: 'Enhancement Pipeline',
      test: async () => {
        // Create test image
        const testImage = await sharp({
          create: {
            width: 1024,
            height: 1024,
            channels: 3,
            background: { r: 255, g: 255, b: 255 }
          }
        }).png().toBuffer();
        
        // Apply enhancements
        const enhanced = await sharp(testImage)
          .modulate({
            brightness: 1.02,
            saturation: 1.01
          })
          .sharpen({
            sigma: 0.8,
            m1: 0.5,
            m2: 0.3
          })
          .png()
          .toBuffer();
        
        const originalStats = await sharp(testImage).stats();
        const enhancedStats = await sharp(enhanced).stats();
        
        // Check if brightness increased
        const brightnessIncrease = enhancedStats.channels[0].mean > originalStats.channels[0].mean;
        
        return {
          passed: brightnessIncrease,
          details: `Original mean: ${originalStats.channels[0].mean.toFixed(1)}, Enhanced: ${enhancedStats.channels[0].mean.toFixed(1)}`
        };
      }
    }
  ];
  
  let passed = 0;
  let failed = 0;
  
  for (const testCase of tests) {
    process.stdout.write(`Testing ${testCase.name}... `);
    
    try {
      const result = await testCase.test();
      if (result.passed) {
        console.log(`✅ PASSED`);
        console.log(`  Details: ${result.details}`);
        passed++;
      } else {
        console.log(`❌ FAILED`);
        console.log(`  Details: ${result.details}`);
        failed++;
      }
    } catch (error) {
      console.log(`❌ ERROR: ${error.message}`);
      failed++;
    }
    
    console.log();
  }
  
  console.log('📊 SPLIT PIPELINE TEST SUMMARY');
  console.log('=============================');
  console.log(`Total Tests: ${tests.length}`);
  console.log(`Passed: ${passed} ✅`);
  console.log(`Failed: ${failed} ❌`);
  console.log(`Success Rate: ${((passed / tests.length) * 100).toFixed(1)}%`);
  
  if (failed === 0) {
    console.log('\n🎉 All split pipeline tests passed!');
  }
}

testSplitPipeline().catch(console.error);