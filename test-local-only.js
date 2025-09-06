#!/usr/bin/env node

/**
 * Test local-only processing (no OpenAI) for cost comparison
 * This will process one photo using only local tools
 */

const path = require('path');
const fs = require('fs').promises;
const sharp = require('sharp');
// We'll use Sharp directly to avoid Electron dependencies
// const { PhotoProcessor } = require('./src/processor');
// const { createStore } = require('./src/store');

async function testLocalOnly() {
    console.log('🧪 Testing LOCAL-ONLY processing (no OpenAI)...\n');
    
    // Simulate store settings
    const settings = {
        outputBgColor: '#FAF6F1',
        processingMode: 'preserve'
    };
    
    // Test photo path - adjust this to your test photo
    const testPhoto = process.argv[2];
    if (!testPhoto) {
        console.error('❌ Please provide a test photo path');
        console.error('Usage: node test-local-only.js /path/to/photo.jpg');
        process.exit(1);
    }
    
    // Check if file exists
    try {
        await fs.access(testPhoto);
    } catch (error) {
        console.error('❌ Photo not found:', testPhoto);
        process.exit(1);
    }
    
    console.log('📸 Processing:', testPhoto);
    console.log('🔧 Mode: LOCAL-ONLY (no OpenAI API calls)');
    console.log('🎨 Background:', settings.outputBgColor);
    
    // Create output directory
    const outputDir = path.join(__dirname, 'test-output');
    await fs.mkdir(outputDir, { recursive: true });
    
    // Process the photo
    const startTime = Date.now();
    
    try {
        // Read the photo
        const photoBuffer = await fs.readFile(testPhoto);
        const photoName = path.basename(testPhoto);
        
        // Since processor expects a photo object from database
        const mockPhoto = {
            id: 'test-1',
            name: photoName,
            path: testPhoto,
            status: 'pending'
        };
        
        // Create intermediate directory for this photo
        const intermediateDir = path.join(outputDir, `test_${Date.now()}`);
        await fs.mkdir(intermediateDir, { recursive: true });
        
        // Process using the simpleResize method (no OpenAI)
        console.log('\n🔄 Processing steps:');
        console.log('1. Reading and auto-rotating image...');
        
        let processedBuffer = await sharp(photoBuffer)
            .rotate() // Auto-rotate based on EXIF
            .toBuffer();
        
        console.log('2. Resizing to 1024x1024 with white background...');
        processedBuffer = await sharp(processedBuffer)
            .resize(1024, 1024, {
                fit: 'contain',
                background: { r: 255, g: 255, b: 255, alpha: 1 }
            })
            .png()
            .toBuffer();
        
        console.log('3. Applying local enhancements...');
        // Apply mild local enhancements
        processedBuffer = await sharp(processedBuffer)
            .modulate({
                brightness: 1.05,  // Slight brightness boost
                saturation: 1.1    // Slight saturation boost
            })
            .sharpen({
                sigma: 1,
                flat: 0.5,
                jagged: 0.5
            })
            .toBuffer();
        
        console.log('4. Adding brand background color...');
        // Convert background to brand color
        const { data, info } = await sharp(processedBuffer)
            .raw()
            .toBuffer({ resolveWithObject: true });
        
        // Create transparent cutout
        const pixels = new Uint8ClampedArray(data);
        const pixelCount = info.width * info.height;
        
        for (let i = 0; i < pixelCount; i++) {
            const idx = i * 4;
            const r = pixels[idx];
            const g = pixels[idx + 1];
            const b = pixels[idx + 2];
            
            // If pixel is very white, make it transparent
            if (r > 250 && g > 250 && b > 250) {
                pixels[idx + 3] = 0; // Set alpha to 0
            }
        }
        
        // Create cutout image
        const cutoutBuffer = await sharp(pixels, {
            raw: {
                width: info.width,
                height: info.height,
                channels: 4
            }
        }).png().toBuffer();
        
        // Create background with brand color
        const bgColor = settings.outputBgColor;
        const rgb = {
            r: parseInt(bgColor.slice(1, 3), 16),
            g: parseInt(bgColor.slice(3, 5), 16),
            b: parseInt(bgColor.slice(5, 7), 16)
        };
        
        const background = await sharp({
            create: {
                width: 1024,
                height: 1024,
                channels: 3,
                background: rgb
            }
        }).png().toBuffer();
        
        // Composite
        processedBuffer = await sharp(background)
            .composite([{ input: cutoutBuffer }])
            .toBuffer();
        
        console.log('5. Adding watermark...');
        // Add watermark
        const watermarkText = Buffer.from(
            `<svg width="200" height="50">
                <text x="10" y="35" font-family="Arial" font-size="24" fill="#888888" opacity="0.65">
                    flippi.ai ♻️
                </text>
            </svg>`
        );
        
        processedBuffer = await sharp(processedBuffer)
            .composite([{
                input: watermarkText,
                gravity: 'southeast'
            }])
            .toBuffer();
        
        // Save outputs
        const outputPath = path.join(outputDir, `${path.parse(photoName).name}_local_processed.png`);
        await fs.writeFile(outputPath, processedBuffer);
        
        // Also save intermediate steps for comparison
        await fs.writeFile(path.join(intermediateDir, '1_original.png'), photoBuffer);
        await fs.writeFile(path.join(intermediateDir, '2_resized.png'), 
            await sharp(photoBuffer).resize(1024, 1024, {
                fit: 'contain',
                background: { r: 255, g: 255, b: 255 }
            }).toBuffer()
        );
        await fs.writeFile(path.join(intermediateDir, '3_final.png'), processedBuffer);
        
        const processingTime = ((Date.now() - startTime) / 1000).toFixed(2);
        
        console.log('\n✅ Processing complete!');
        console.log(`⏱️  Time: ${processingTime}s`);
        console.log(`📁 Output: ${outputPath}`);
        console.log(`📊 File size: ${(processedBuffer.length / 1024 / 1024).toFixed(2)}MB`);
        console.log('\n💰 Cost Analysis:');
        console.log('   - OpenAI API calls: $0.00 (none)');
        console.log('   - Local processing: $0.00');
        console.log('   - Total cost: $0.00');
        
        console.log('\n📝 What was processed:');
        console.log('   ✅ Background removal: No (requires rembg)');
        console.log('   ✅ Basic enhancements: Yes (brightness, sharpness)');
        console.log('   ✅ Brand background: Yes (#FAF6F1)');
        console.log('   ✅ Watermark: Yes (flippi.ai ♻️)');
        console.log('   ❌ AI beautification: No');
        console.log('   ❌ Metadata extraction: No');
        
    } catch (error) {
        console.error('\n❌ Error:', error.message);
    }
}

// Check API usage for comparison
async function checkAPIUsage() {
    console.log('\n🔍 Checking current OpenAI settings...');
    
    const configPath = path.join(__dirname, '.env');
    try {
        const envContent = await fs.readFile(configPath, 'utf8');
        const hasAPIKey = envContent.includes('OPENAI_API_KEY=sk-');
        
        if (hasAPIKey) {
            console.log('⚠️  WARNING: You have an API key configured');
            console.log('   Normal processing WOULD make these API calls:');
            console.log('   1. images.edit (DALL-E 2): ~$0.018 per image');
            console.log('   2. chat.completions (GPT-4o-mini): ~$0.00015 per image');
            console.log('   Total: ~$0.02 per image\n');
            
            console.log('🤔 If you\'re seeing $0.10 per image, possible causes:');
            console.log('   1. Multiple retries on failed images');
            console.log('   2. Larger image sizes being sent');
            console.log('   3. Additional API calls in the workflow');
            console.log('   4. Different OpenAI model being used');
        }
    } catch (error) {
        // .env doesn't exist
    }
}

// Run test
testLocalOnly().then(() => checkAPIUsage());