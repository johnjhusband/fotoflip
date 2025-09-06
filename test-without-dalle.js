#!/usr/bin/env node

/**
 * Test what fotoflip produces WITHOUT DALL-E 2
 * But WITH background removal (rembg) which you already have
 */

const sharp = require('sharp');
const fs = require('fs').promises;
const path = require('path');
const { spawn } = require('child_process');

async function removeBackgroundWithRembg(imagePath) {
    console.log('🔄 Removing background with rembg...');
    
    return new Promise((resolve, reject) => {
        const maskPath = imagePath.replace(/\.[^.]+$/, '_mask.png');
        const rembgPath = '/Users/flippi/Library/Python/3.9/bin/rembg';
        
        const rembg = spawn(rembgPath, ['i', imagePath, maskPath]);
        
        rembg.on('close', async (code) => {
            if (code === 0) {
                try {
                    const maskBuffer = await fs.readFile(maskPath);
                    await fs.unlink(maskPath); // Clean up
                    resolve(maskBuffer);
                } catch (error) {
                    reject(error);
                }
            } else {
                reject(new Error('rembg failed'));
            }
        });
        
        rembg.on('error', reject);
    });
}

async function processWithoutDALLE(inputPath) {
    console.log('\n🧪 TESTING: Fotoflip WITHOUT DALL-E 2');
    console.log('=====================================\n');
    console.log('This shows what you get with:');
    console.log('✅ Background removal (rembg)');
    console.log('✅ Local enhancements');
    console.log('❌ NO DALL-E 2 beautification\n');
    
    const outputDir = path.join(__dirname, 'no-dalle-output');
    await fs.mkdir(outputDir, { recursive: true });
    
    const filename = path.basename(inputPath, path.extname(inputPath));
    
    try {
        // Read original
        console.log('1️⃣  Reading image:', inputPath);
        let imageBuffer = await fs.readFile(inputPath);
        const metadata = await sharp(imageBuffer).metadata();
        console.log(`   Size: ${metadata.width}x${metadata.height}`);
        
        // Auto-rotate
        console.log('2️⃣  Auto-rotating...');
        imageBuffer = await sharp(imageBuffer).rotate().toBuffer();
        
        // Create temp file for rembg
        const tempPath = path.join(outputDir, 'temp_input.png');
        await fs.writeFile(tempPath, imageBuffer);
        
        // Background removal
        console.log('3️⃣  Removing background with rembg...');
        let maskBuffer;
        try {
            maskBuffer = await removeBackgroundWithRembg(tempPath);
            console.log('   ✅ Background removed successfully');
        } catch (error) {
            console.log('   ❌ rembg not available - continuing without background removal');
            maskBuffer = null;
        }
        
        // Resize to 1024x1024
        console.log('4️⃣  Resizing to 1024x1024...');
        const resized = await sharp(imageBuffer)
            .resize(1024, 1024, {
                fit: 'contain',
                background: { r: 255, g: 255, b: 255 }
            })
            .png()
            .toBuffer();
            
        // If we have a mask, apply it
        let whiteBackground;
        if (maskBuffer) {
            // Resize mask to match
            const resizedMask = await sharp(maskBuffer)
                .resize(1024, 1024, { fit: 'contain' })
                .toBuffer();
                
            // Feather the mask edges (3px blur)
            const featheredMask = await sharp(resizedMask)
                .blur(1.5)
                .toBuffer();
            
            // Extract object using mask
            const cutout = await sharp(resized)
                .composite([{
                    input: featheredMask,
                    blend: 'dest-in'
                }])
                .toBuffer();
                
            // Composite on white
            whiteBackground = await sharp({
                create: {
                    width: 1024,
                    height: 1024,
                    channels: 4,
                    background: { r: 255, g: 255, b: 255, alpha: 1 }
                }
            })
            .composite([{ input: cutout }])
            .png()
            .toBuffer();
            
            console.log('5️⃣  Applied background removal - pure white background');
        } else {
            whiteBackground = resized;
        }
        
        await fs.writeFile(
            path.join(outputDir, `${filename}_step1_white_bg.png`),
            whiteBackground
        );
        
        // Local enhancements (instead of DALL-E)
        console.log('6️⃣  Applying LOCAL enhancements (no DALL-E)...');
        const enhanced = await sharp(whiteBackground)
            .modulate({
                brightness: 1.03,  // 3% brighter
                saturation: 1.02   // 2% more vibrant
            })
            .sharpen({
                sigma: 1.0,
                flat: 0.5,
                jagged: 0.5
            })
            .toBuffer();
            
        await fs.writeFile(
            path.join(outputDir, `${filename}_step2_enhanced.png`),
            enhanced
        );
        
        // Add brand background
        console.log('7️⃣  Adding brand background (#FAF6F1)...');
        const brandBg = await sharp({
            create: {
                width: 1024,
                height: 1024,
                channels: 3,
                background: { r: 250, g: 246, b: 241 } // #FAF6F1
            }
        })
        .composite([{ input: enhanced }])
        .png()
        .toBuffer();
        
        // Add watermark
        console.log('8️⃣  Adding watermark...');
        const watermark = Buffer.from(
            `<svg width="300" height="60">
                <text x="20" y="40" font-family="Arial" font-size="28" fill="#888888" opacity="0.65">
                    flippi.ai ♻️
                </text>
            </svg>`
        );
        
        const final = await sharp(brandBg)
            .composite([{
                input: watermark,
                gravity: 'southeast'
            }])
            .toBuffer();
            
        const finalPath = path.join(outputDir, `${filename}_final_no_dalle.png`);
        await fs.writeFile(finalPath, final);
        
        // Clean up
        await fs.unlink(tempPath).catch(() => {});
        
        console.log('\n✅ PROCESSING COMPLETE!\n');
        console.log('📊 WHAT YOU GET WITHOUT DALL-E 2:');
        console.log('   ✅ Background removal (rembg) - $0.00');
        console.log('   ✅ White background - $0.00');
        console.log('   ✅ Basic local enhancements - $0.00');
        console.log('   ✅ Brand background color - $0.00');
        console.log('   ✅ Watermark - $0.00');
        console.log('   ❌ NO AI beautification');
        console.log('   ❌ NO advanced lighting fixes');
        console.log('   ❌ NO texture smoothing\n');
        
        console.log('💰 COST SAVINGS:');
        console.log('   With DALL-E 2: ~$0.02 per image');
        console.log('   Without DALL-E 2: $0.00 per image');
        console.log('   Savings: 100%\n');
        
        console.log('📁 OUTPUT:');
        console.log(`   ${finalPath}\n`);
        
        console.log('💡 RECOMMENDATION:');
        console.log('   Since you already remove backgrounds locally,');
        console.log('   you could skip DALL-E 2 for most photos and');
        console.log('   only use it for "hero" products or problem photos.\n');
        
    } catch (error) {
        console.error('❌ Error:', error.message);
    }
}

// Get input
const input = process.argv[2];
if (!input) {
    console.error('Usage: node test-without-dalle.js <photo>');
    process.exit(1);
}

processWithoutDALLE(input);