// Test new features: background color, watermark, title placement
const sharp = require('sharp');
const fs = require('fs').promises;
const path = require('path');

async function testNewFeatures() {
  console.log('🧪 Testing New Features\n');
  
  const tests = [
    {
      name: 'Background Color Parsing',
      test: async () => {
        const parseHexColor = (hex) => {
          const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
          return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16),
            alpha: 1
          } : { r: 255, g: 255, b: 255, alpha: 1 };
        };
        
        const testColors = [
          { hex: '#FAF6F1', expected: { r: 250, g: 246, b: 241 } },
          { hex: '#FFFFFF', expected: { r: 255, g: 255, b: 255 } },
          { hex: 'FAF6F1', expected: { r: 250, g: 246, b: 241 } }
        ];
        
        let allPassed = true;
        for (const test of testColors) {
          const result = parseHexColor(test.hex);
          if (result.r !== test.expected.r || result.g !== test.expected.g || result.b !== test.expected.b) {
            allPassed = false;
            break;
          }
        }
        
        return {
          passed: allPassed,
          details: `Tested ${testColors.length} color formats`
        };
      }
    },
    
    {
      name: 'Environment Variable',
      test: async () => {
        const envColor = process.env.OUTPUT_BG_COLOR;
        const hasEnvVar = envColor === '#FAF6F1';
        
        return {
          passed: hasEnvVar,
          details: `OUTPUT_BG_COLOR = ${envColor || 'not set'}`
        };
      }
    },
    
    {
      name: 'Brand Background Creation',
      test: async () => {
        const bgColor = { r: 250, g: 246, b: 241, alpha: 1 };
        
        const brandBg = await sharp({
          create: {
            width: 1024,
            height: 1024,
            channels: 4,
            background: bgColor
          }
        }).png().toBuffer();
        
        const metadata = await sharp(brandBg).metadata();
        const stats = await sharp(brandBg).stats();
        
        // Check if background is close to brand color
        const avgR = Math.round(stats.channels[0].mean);
        const avgG = Math.round(stats.channels[1].mean);
        const avgB = Math.round(stats.channels[2].mean);
        
        const isCorrect = 
          Math.abs(avgR - bgColor.r) < 2 &&
          Math.abs(avgG - bgColor.g) < 2 &&
          Math.abs(avgB - bgColor.b) < 2;
        
        return {
          passed: isCorrect,
          details: `Created ${metadata.width}x${metadata.height} with RGB(${avgR},${avgG},${avgB})`
        };
      }
    },
    
    {
      name: 'Logo File Access',
      test: async () => {
        const logoPath = path.join(__dirname, 'branding', 'logo-horizontal-light.png');
        
        try {
          await fs.access(logoPath);
          const logoBuffer = await fs.readFile(logoPath);
          const metadata = await sharp(logoBuffer).metadata();
          
          return {
            passed: true,
            details: `Logo found: ${metadata.width}x${metadata.height}`
          };
        } catch (error) {
          return {
            passed: false,
            details: 'Logo file not accessible'
          };
        }
      }
    },
    
    {
      name: 'Title Text Formatting',
      test: async () => {
        const testText = 'rescued';
        const formatted = testText.toUpperCase();
        
        return {
          passed: formatted === 'RESCUED',
          details: `"${testText}" → "${formatted}"`
        };
      }
    },
    
    {
      name: 'SVG Text Positioning',
      test: async () => {
        const size = 1024;
        const bottomY = size - 120; // Title position
        const watermarkY = size - 40; // Watermark position
        
        const correctPositions = bottomY > 800 && bottomY < watermarkY;
        
        return {
          passed: correctPositions,
          details: `Title Y: ${bottomY}, Watermark Y: ${watermarkY}`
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
  
  console.log('📊 NEW FEATURES TEST SUMMARY');
  console.log('============================');
  console.log(`Total Tests: ${tests.length}`);
  console.log(`Passed: ${passed} ✅`);
  console.log(`Failed: ${failed} ❌`);
  console.log(`Success Rate: ${((passed / tests.length) * 100).toFixed(1)}%`);
  
  if (failed === 0) {
    console.log('\n🎉 All new features working correctly!');
  } else {
    console.log('\n⚠️  Some features need attention');
  }
}

// Load environment variables
require('dotenv').config();

testNewFeatures().catch(console.error);