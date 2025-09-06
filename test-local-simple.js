#!/usr/bin/env node

/**
 * Simple test to show what photos look like with LOCAL processing only
 * No OpenAI, no DALL-E 2, just basic image processing
 */

const sharp = require('sharp');
const fs = require('fs').promises;
const path = require('path');

async function processLocalOnly(inputPath) {
    console.log('\n🖼️  LOCAL-ONLY PROCESSING TEST');
    console.log('================================\n');
    
    const outputDir = path.join(__dirname, 'local-test-output');
    await fs.mkdir(outputDir, { recursive: true });
    
    const filename = path.basename(inputPath, path.extname(inputPath));
    
    try {
        // Read the original image
        console.log('1️⃣  Reading image:', inputPath);
        let image = sharp(inputPath);
        const metadata = await image.metadata();
        console.log(`   Size: ${metadata.width}x${metadata.height}`);
        console.log(`   Format: ${metadata.format}`);
        
        // Step 1: Auto-rotate based on EXIF
        console.log('\n2️⃣  Auto-rotating based on EXIF data...');
        image = sharp(inputPath).rotate();
        
        // Step 2: Resize to 1024x1024 with white background
        console.log('3️⃣  Resizing to 1024x1024 (maintaining aspect ratio)...');
        const step2 = await image
            .resize(1024, 1024, {
                fit: 'contain',
                background: { r: 255, g: 255, b: 255, alpha: 1 }
            })
            .png()
            .toBuffer();
        
        await fs.writeFile(
            path.join(outputDir, `${filename}_step2_resized.png`),
            step2
        );
        
        // Step 3: Apply basic enhancements
        console.log('4️⃣  Applying basic enhancements...');
        const step3 = await sharp(step2)
            .modulate({
                brightness: 1.05,  // 5% brighter
                saturation: 1.1    // 10% more colorful
            })
            .sharpen({
                sigma: 1,
                flat: 0.5,
                jagged: 0.5
            })
            .toBuffer();
            
        await fs.writeFile(
            path.join(outputDir, `${filename}_step3_enhanced.png`),
            step3
        );
        
        // Step 4: Add Hermès cream background (#FAF6F1)
        console.log('5️⃣  Adding brand background color (#FAF6F1)...');
        
        // First, create the cream background
        const background = await sharp({
            create: {
                width: 1024,
                height: 1024,
                channels: 3,
                background: { r: 250, g: 246, b: 241 } // #FAF6F1
            }
        }).png().toBuffer();
        
        // Since we don't have background removal, we'll just use the white-background version
        const step4 = await sharp(background)
            .composite([{
                input: step3,
                blend: 'over'
            }])
            .toBuffer();
            
        await fs.writeFile(
            path.join(outputDir, `${filename}_step4_background.png`),
            step4
        );
        
        // Step 5: Add watermark
        console.log('6️⃣  Adding watermark...');
        const watermark = Buffer.from(
            `<svg width="300" height="80">
                <text x="20" y="50" font-family="Arial, sans-serif" font-size="32" fill="#888888" opacity="0.65">
                    flippi.ai ♻️
                </text>
            </svg>`
        );
        
        const final = await sharp(step4)
            .composite([{
                input: watermark,
                gravity: 'southeast',
                blend: 'over'
            }])
            .toBuffer();
            
        const finalPath = path.join(outputDir, `${filename}_final_local_only.png`);
        await fs.writeFile(finalPath, final);
        
        // Create a comparison image showing all steps
        console.log('\n7️⃣  Creating comparison image...');
        const original = await sharp(inputPath)
            .resize(341, 341, { fit: 'contain', background: '#ffffff' })
            .toBuffer();
        const resized = await sharp(step2)
            .resize(341, 341)
            .toBuffer();
        const enhanced = await sharp(step3)
            .resize(341, 341)
            .toBuffer();
        const finalSmall = await sharp(final)
            .resize(342, 341)
            .toBuffer();
            
        // Create labels
        const makeLabel = (text) => Buffer.from(
            `<svg width="341" height="40">
                <rect width="341" height="40" fill="#333333"/>
                <text x="170" y="25" font-family="Arial" font-size="16" fill="white" text-anchor="middle">
                    ${text}
                </text>
            </svg>`
        );
        
        const comparison = await sharp({
            create: {
                width: 684,
                height: 422,
                channels: 3,
                background: '#f0f0f0'
            }
        })
        .composite([
            { input: makeLabel('ORIGINAL'), top: 0, left: 0 },
            { input: original, top: 40, left: 0 },
            { input: makeLabel('RESIZED + ENHANCED'), top: 0, left: 342 },
            { input: enhanced, top: 40, left: 342 },
            { input: makeLabel('WITH BACKGROUND'), top: 381, left: 0 },
            { input: await sharp(step4).resize(341, 341).toBuffer(), top: 421, left: 0 },
            { input: makeLabel('FINAL (WITH WATERMARK)'), top: 381, left: 342 },
            { input: finalSmall, top: 421, left: 342 }
        ])
        .png()
        .toBuffer();
        
        const comparisonPath = path.join(outputDir, `${filename}_comparison.png`);
        await fs.writeFile(comparisonPath, comparison);
        
        console.log('\n✅ LOCAL PROCESSING COMPLETE!\n');
        console.log('📊 WHAT HAPPENED:');
        console.log('   ✅ Auto-rotation (EXIF orientation fix)');
        console.log('   ✅ Resize to 1024x1024');
        console.log('   ✅ Basic enhancements (brightness +5%, saturation +10%, sharpening)');
        console.log('   ❌ NO background removal (would need local AI model)');
        console.log('   ✅ Brand background color added');
        console.log('   ✅ Watermark added');
        console.log('   ❌ NO AI beautification (no DALL-E 2)');
        console.log('   ❌ NO metadata extraction (no GPT-4)');
        
        console.log('\n💰 COST COMPARISON:');
        console.log('   Local-only: $0.00');
        console.log('   With OpenAI: ~$0.02 per image');
        console.log('   Your current cost: ~$0.10 (likely due to retries)\n');
        
        console.log('📁 OUTPUT FILES:');
        console.log(`   Final: ${finalPath}`);
        console.log(`   Comparison: ${comparisonPath}`);
        console.log(`   All steps: ${outputDir}/\n`);
        
    } catch (error) {
        console.error('❌ Error:', error.message);
    }
}

// Get input photo
const inputPhoto = process.argv[2];
if (!inputPhoto) {
    console.error('Usage: node test-local-simple.js <photo.jpg>');
    console.error('Example: node test-local-simple.js test.jpg');
    process.exit(1);
}

// Run the test
processLocalOnly(inputPhoto);