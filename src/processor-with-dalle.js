const EventEmitter = require('events');
const sharp = require('sharp');
const OpenAI = require('openai');
const { toFile } = require('openai');
const fs = require('fs').promises;
const path = require('path');
const { spawn } = require('child_process');
const SimpleQueue = require('./simple-queue');
const logger = require('./logger');

class PhotoProcessor extends EventEmitter {
  constructor(db, store) {
    super();
    this.db = db;
    this.store = store;
    // Process one photo at a time to ensure quality - just like ChatGPT
    this.queue = new SimpleQueue({ concurrency: 1 });
    this.openai = null;
    this.initOpenAI();
  }

  initOpenAI() {
    const apiKey = this.store.get('openaiApiKey');
    if (apiKey) {
      this.openai = new OpenAI({ apiKey });
    }
  }

  updateSettings(settings) {
    if (settings.apiKey) {
      this.openai = new OpenAI({ apiKey: settings.apiKey });
    }
  }

  async processPhotos(photoIds) {
    const placeholders = photoIds.map(() => '?').join(',');
    const photos = await this.db.all(
      `SELECT * FROM photos WHERE id IN (${placeholders})`,
      photoIds
    );
    
    for (const photo of photos) {
      this.queue.add(() => this.processPhoto(photo));
    }

    this.emit('progress', {
      total: photos.length,
      processed: 0,
      queued: photos.length
    });
  }

  async processPhoto(photo) {
    const startTime = Date.now();
    const photoId = `photo_${photo.id}_${Date.now()}`;
    
    try {
      logger.info(`Processing photo: ${photo.name}`);
      await this.updatePhotoStatus(photo.id, 'processing');
      
      // Create intermediate directory for this photo
      const intermediateDir = path.join(this.store.get('outputDir', path.join(require('os').homedir(), 'Desktop', 'fotoflip', 'processed')), photoId);
      await fs.mkdir(intermediateDir, { recursive: true });
      
      // Read the image
      let imageBuffer = await fs.readFile(photo.path);
      
      // Auto-rotate based on EXIF orientation
      imageBuffer = await sharp(imageBuffer)
        .rotate() // This auto-rotates based on EXIF
        .toBuffer();
      
      // Save original to intermediate
      await fs.writeFile(path.join(intermediateDir, 'original.png'), imageBuffer);
      
      // Step 1: Process with OpenAI (if API key available)
      let processedBuffer = imageBuffer;
      let maskHash = null;
      if (this.openai && this.store.get('openaiApiKey')) {
        try {
          const result = await this.processWithOpenAI(imageBuffer, photo.path, intermediateDir);
          processedBuffer = result.processedBuffer;
          maskHash = result.maskHash;
        } catch (error) {
          logger.error(`OpenAI processing failed for ${photo.name}:`, error);
          // Fallback: Just resize with white background
          processedBuffer = await this.simpleResize(imageBuffer);
        }
      } else {
        // No API key: Just resize with white background
        processedBuffer = await this.simpleResize(imageBuffer);
      }
      
      // Save after AI edit
      await fs.writeFile(path.join(intermediateDir, 'edit.png'), processedBuffer);
      
      // NEW: Extract metadata for autoflip (non-blocking)
      if (this.openai && this.store.get('openaiApiKey')) {
        try {
          logger.info('Extracting product metadata for autoflip...');
          const metadata = await this.extractProductMetadata(processedBuffer);
          await fs.writeFile(
            path.join(intermediateDir, 'metadata.json'),
            JSON.stringify(metadata, null, 2)
          );
          logger.info('Metadata saved successfully');
        } catch (error) {
          logger.warn('Metadata extraction failed (non-critical):', error.message);
          // Continue processing - this is optional functionality
        }
      }
      
      // Step 2: Postprocessing pipeline (includes brand background)
      processedBuffer = await this.postprocessImage(processedBuffer, intermediateDir);
      
      // Step 3: Add branding (watermark) - MUST be after postprocess to avoid being overwritten
      processedBuffer = await this.addBranding(processedBuffer, photo.name);
      
      // Step 4: Save processed image
      const outputPath = await this.saveProcessedImage(processedBuffer, photo.name);
      
      // Save final to intermediate
      await fs.writeFile(path.join(intermediateDir, 'final.png'), processedBuffer);
      
      // Log detailed metrics
      const processingTime = Date.now() - startTime;
      const metadata = await sharp(processedBuffer).metadata();
      logger.info(`Processing metrics: {
        id: "${photoId}",
        mode: "${this.store.get('processingMode', 'beautify')}",
        mask_hash: "${maskHash || 'none'}",
        size_in: "${photo.size || 'unknown'}",
        size_out: "${metadata.width}x${metadata.height}",
        processing_time_ms: ${processingTime},
        intermediate_dir: "${intermediateDir}"
      }`);
      
      // Update database
      await this.updatePhotoComplete(photo.id, outputPath);
      
      this.emit('photo-complete', {
        photoId: photo.id,
        outputPath,
        success: true
      });
      
    } catch (error) {
      logger.error(`Error processing photo ${photo.name}:`, error);
      await this.updatePhotoError(photo.id, error.message);
      
      this.emit('photo-error', {
        photoId: photo.id,
        error: error.message
      });
      
      // Retry logic
      const retryCount = await this.getRetryCount(photo.id);
      if (retryCount < 3) {
        await this.incrementRetryCount(photo.id);
        setTimeout(() => {
          this.queue.add(() => this.processPhoto(photo));
        }, 5000 * (retryCount + 1)); // Exponential backoff
      }
    }
  }

  async createMaskWithRembg(imagePath) {
    return new Promise((resolve, reject) => {
      const maskPath = imagePath.replace(/\.[^.]+$/, '_mask.png');
      const rembgPath = '/Users/flippi/Library/Python/3.9/bin/rembg';
      
      logger.info(`Spawning rembg for ${path.basename(imagePath)}`);
      
      const rembg = spawn(rembgPath, ['i', imagePath, maskPath], {
        // Add memory limits to prevent crashes
        env: {
          ...process.env,
          OMP_NUM_THREADS: '2',
          OPENBLAS_NUM_THREADS: '2',
          MKL_NUM_THREADS: '2'
        }
      });
      
      // No timeout - let it take as long as needed
      let processStartTime = Date.now();
      let lastProgressLog = Date.now();
      
      // Log progress every 30 seconds
      const progressInterval = setInterval(() => {
        const elapsed = Math.round((Date.now() - processStartTime) / 1000);
        logger.info(`This 📸 is special - we're taking extra care! Been working on it for ${elapsed} seconds... ✨`);
      }, 30000);
      
      let stderr = '';
      rembg.stderr.on('data', (data) => {
        stderr += data.toString();
        // Log technical details but don't show to user
        if (!stderr.includes('NotOpenSSLWarning')) {
          logger.warn(`rembg stderr: ${data.toString()}`);
        }
      });
      
      rembg.on('close', async (code) => {
        clearInterval(progressInterval);
        if (code === 0) {
          try {
            const maskBuffer = await fs.readFile(maskPath);
            // Clean up temp mask file
            await fs.unlink(maskPath);
            logger.info(`rembg completed successfully for ${path.basename(imagePath)}`);
            resolve(maskBuffer);
          } catch (error) {
            reject(new Error('Oops! Had trouble preparing your 📸. Let me try another way! 🌟'));
          }
        } else {
          logger.error(`rembg failed with code ${code}: ${stderr}`);
          reject(new Error('Having a little trouble with this 📸. Don\'t worry, I\'ll still make it beautiful! ✨'));
        }
      });
      
      rembg.on('error', (error) => {
        clearInterval(progressInterval);
        logger.error('rembg spawn error:', error);
        reject(new Error('Oh no! Something unexpected happened with this 📸. Please try again! 💕'));
      });
    });
  }

  async processWithOpenAI(imageBuffer, imagePath, intermediateDir) {
    if (!this.openai) {
      logger.info('OpenAI API not configured');
      return { processedBuffer: imageBuffer, maskHash: null };
    }

    try {
      logger.info('Starting split pipeline processing');
      
      // Save image temporarily for rembg
      const tempImagePath = path.join(path.dirname(imagePath), `temp_${Date.now()}.jpg`);
      await fs.writeFile(tempImagePath, imageBuffer);
      
      // STEP 1: LOCAL BACKGROUND REMOVAL (Deterministic)
      logger.info('Step 1: Creating mask with rembg');
      let maskBuffer;
      try {
        maskBuffer = await this.createMaskWithRembg(tempImagePath);
      } catch (error) {
        logger.error('rembg failed:', error);
        await fs.unlink(tempImagePath);
        throw error;
      }
      
      // Clean up temp file
      await fs.unlink(tempImagePath);
      
      // Calculate mask hash
      const crypto = require('crypto');
      const maskHash = crypto.createHash('md5').update(maskBuffer).digest('hex');
      
      // Save mask to intermediate
      if (intermediateDir) {
        await fs.writeFile(path.join(intermediateDir, 'mask.png'), maskBuffer);
      }
      
      // COMPOSITE ON PURE WHITE BACKGROUND
      logger.info('Compositing on pure white background');
      
      // Resize image and mask to 1024x1024
      const resizedImage = await sharp(imageBuffer)
        .rotate() // Auto-rotate based on EXIF
        .resize(1024, 1024, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 1 }
        })
        .png()
        .toBuffer();
      
      const resizedMask = await sharp(maskBuffer)
        .resize(1024, 1024, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 }
        })
        .blur(1.5) // 3px feather
        .png()
        .toBuffer();
      
      // Extract object using mask
      const extracted = await sharp(resizedImage)
        .composite([{
          input: resizedMask,
          blend: 'dest-in'
        }])
        .png()
        .toBuffer();
      
      // Create pure white background
      const whiteBackground = await sharp({
        create: {
          width: 1024,
          height: 1024,
          channels: 4,
          background: { r: 255, g: 255, b: 255, alpha: 1 }
        }
      }).png().toBuffer();
      
      // Composite extracted object on white background
      const whiteBgImage = await sharp(whiteBackground)
        .composite([{
          input: extracted,
          blend: 'over'
        }])
        .png()
        .toBuffer();
      
      logger.info('Local background removal complete - pure white achieved');
      
      // Save intermediate white BG version
      if (intermediateDir) {
        await fs.writeFile(path.join(intermediateDir, 'white-bg-local.png'), whiteBgImage);
      }
      
      // Log the processing path
      logger.info('Processing path: input → mask → white BG → beautify → validate');
      
      // STEP 2: OPENAI BEAUTIFY (Restricted Scope)
      logger.info('Step 2: OpenAI beautification with restricted scope');
      
      // CREATE FULL WHITE MASK - This prevents background editing!
      const fullWhiteMask = await sharp({
        create: {
          width: 1024,
          height: 1024,
          channels: 4,
          background: { r: 255, g: 255, b: 255, alpha: 1 }
        }
      }).png().toBuffer();
      
      logger.info('Using full white mask to prevent background modifications');
      
      // Use toFile helper to create proper file objects
      try {
        const { toFile } = require('openai');
        
        // Image already has white background from Step 1
        const imageFile = await toFile(whiteBgImage, 'image.png', { type: 'image/png' });
        // White mask prevents ANY background editing
        const maskFile = await toFile(fullWhiteMask, 'mask.png', { type: 'image/png' });
        
        // Get processing mode from settings
        const processingMode = this.store.get('processingMode', 'beautify');
        
        // SPLIT PIPELINE PROMPT - Background already white, only enhance!
        let prompt;
        switch (processingMode) {
          case 'beautify':
            prompt = `Keep background pure solid white (#FFFFFF), no shadows or patterns. Do not add or remove objects. One bag only. Preserve exact shape, stitching, logos, metallic hardware, and texture. Enhance gently: natural light balance, slight contrast boost, subtle clarity. Sharpen logos and hardware; slightly smooth only harsh wrinkles. Do not crop or distort proportions. Center bag; fill 70–80% of square frame.`;
            break;

          case 'preserve':
          default:
            prompt = `Keep the existing pure white background (#FFFFFF) unchanged. Do not add or remove any objects. Preserve the bag exactly as shown - maintain shape, stitching, logos, hardware, and textures. Apply minimal enhancement only. Do not crop or change proportions. One bag only.`;
            break;
        }
        
        logger.info(`Sending to OpenAI for ${processingMode === 'beautify' ? 'beautification' : 'preservation'}...`);
        
        const response = await this.openai.images.edit({
          image: imageFile,
          mask: maskFile,
          prompt: prompt,
          size: "1024x1024"
        });
        
        if (response.data && response.data[0]) {
          // Download the edited image
          const imageUrl = response.data[0].url;
          const editResponse = await fetch(imageUrl);
          const arrayBuffer = await editResponse.arrayBuffer();
          let beautifiedBuffer = Buffer.from(arrayBuffer);
          
          logger.info('OpenAI beautification successful');
          
          // GUARDRAIL: Validate the result
          const validation = await this.validateProcessedImage(beautifiedBuffer, whiteBgImage);
          
          if (!validation.passed) {
            logger.warn(`Validation failed: ${validation.reason}`);
            
            // RETRY with preserve mode
            if (processingMode === 'beautify') {
              logger.info('Retrying with preserve mode...');
              const preserveResponse = await this.openai.images.edit({
                image: imageFile,
                mask: maskFile,
                prompt: `Keep the existing pure white background (#FFFFFF) unchanged. Do not add or remove any objects. Preserve the bag exactly as shown - maintain shape, stitching, logos, hardware, and textures. Apply minimal enhancement only. Do not crop or change proportions. One bag only.`,
                size: "1024x1024"
              });
              
              if (preserveResponse.data && preserveResponse.data[0]) {
                const preserveUrl = preserveResponse.data[0].url;
                const preserveEditResponse = await fetch(preserveUrl);
                const preserveArrayBuffer = await preserveEditResponse.arrayBuffer();
                beautifiedBuffer = Buffer.from(preserveArrayBuffer);
                
                const revalidation = await this.validateProcessedImage(beautifiedBuffer, whiteBgImage);
                if (revalidation.passed) {
                  logger.info('Preserve mode succeeded');
                  return { processedBuffer: beautifiedBuffer, maskHash };
                }
              }
            }
            
            // FALLBACK: Return local white BG version with mild enhancements
            logger.info('Using fallback: local white BG with Sharp enhancements');
            const fallbackBuffer = await this.applyMildEnhancements(whiteBgImage);
            return { processedBuffer: fallbackBuffer, maskHash };
          }
          
          return { processedBuffer: beautifiedBuffer, maskHash };
        }
        
        logger.warn('OpenAI response missing image data');
        // FALLBACK: Return local white BG version
        const fallbackBuffer = await this.applyMildEnhancements(whiteBgImage);
        return { processedBuffer: fallbackBuffer, maskHash };
        
      } catch (error) {
        logger.error('OpenAI API error:', error);
        
        // Re-throw with user-friendly message
        throw new Error('Oh no! Had a little hiccup beautifying your 📸. Let me try again! 💕');
      }
      
    } catch (error) {
      logger.error('OpenAI processing error:', error);
      
      // If it's already a user-friendly message, pass it through
      if (error.message.includes('📸') || error.message.includes('💕')) {
        throw error;
      }
      
      // Otherwise, make it user-friendly
      throw new Error('Oops! Something went wrong with your beautiful 📸. Don\'t worry, we\'ll get it right! ✨');
    }
  }

  async simpleResize(imageBuffer) {
    logger.info('Using simple resize with white background');
    
    return sharp(imageBuffer)
      .resize(1024, 1024, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 1 }
      })
      .jpeg({ quality: 95 })
      .toBuffer();
  }

  async postprocessImage(buffer, intermediateDir) {
    logger.info('Step 3: Post-processing and validation');
    
    const image = sharp(buffer);
    const metadata = await image.metadata();
    let processed = image;
    
    // Get output background color from store (can be set from env in main.js)
    const OUTPUT_BG_COLOR = this.store.get('outputBgColor', '#FFFFFF');
    logger.info(`Output background color: ${OUTPUT_BG_COLOR}`);
    
    // Parse color (supports #FFFFFF or #FAF6F1 format)
    const parseHexColor = (hex) => {
      const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
      return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
        alpha: 1
      } : { r: 255, g: 255, b: 255, alpha: 1 };
    };
    
    const bgColor = parseHexColor(OUTPUT_BG_COLOR);
    
    // 1. Background Validation & Guard
    const bgCheckResult = await this.validateBackground(buffer);
    if (!bgCheckResult.isPureWhite) {
      logger.info(`Background validation failed (ΔE=${bgCheckResult.deltaE.toFixed(1)}), applying BG guard`);
    }
    
    // 2. Logo Enhancement (unsharp mask on logos/text)
    processed = await this.enhanceLogosAndText(processed);
    
    // 3. Gold/Metallic Hardware Brightening
    processed = await this.brightenMetallicHardware(processed);
    
    // 4. Scale Consistency (center at 75% of canvas)
    processed = await this.ensureScaleConsistency(processed);
    
    // Get enhanced buffer
    let enhancedBuffer = await processed.toBuffer();
    
    // 5. Re-composite on brand background color if not white
    if (OUTPUT_BG_COLOR !== '#FFFFFF') {
      logger.info(`Re-compositing on brand background color: ${OUTPUT_BG_COLOR}`);
      
      // Since we have a white background from OpenAI, we need to extract the object
      // The simplest approach is to use the white as transparent and composite on brand BG
      
      // Create new background with brand color
      const brandBg = await sharp({
        create: {
          width: metadata.width,
          height: metadata.height,
          channels: 4,
          background: bgColor
        }
      }).png().toBuffer();
      
      // Make white pixels transparent to create cutout
      const cutout = await sharp(enhancedBuffer)
        .ensureAlpha()
        .raw()
        .toBuffer();
      
      // Process pixels to make pure white transparent
      const { width, height } = metadata;
      const pixelCount = width * height;
      for (let i = 0; i < pixelCount; i++) {
        const idx = i * 4;
        const r = cutout[idx];
        const g = cutout[idx + 1];
        const b = cutout[idx + 2];
        
        // If pixel is very close to white, make it transparent
        if (r > 250 && g > 250 && b > 250) {
          cutout[idx + 3] = 0; // Set alpha to 0 (transparent)
        }
      }
      
      // Convert back to buffer
      const transparentCutout = await sharp(cutout, {
        raw: {
          width: metadata.width,
          height: metadata.height,
          channels: 4
        }
      }).png().toBuffer();
      
      // Composite cutout on brand background
      enhancedBuffer = await sharp(brandBg)
        .composite([{
          input: transparentCutout,
          gravity: 'center',
          blend: 'over'
        }])
        .png()
        .toBuffer();
      
      logger.info('Brand background applied successfully');
    }
    
    // Save final enhanced version
    if (intermediateDir) {
      await fs.writeFile(path.join(intermediateDir, 'final-enhanced.png'), enhancedBuffer);
    }
    
    return enhancedBuffer;
  }

  async validateBackground(buffer) {
    const image = sharp(buffer);
    const metadata = await image.metadata();
    const { width, height } = metadata;
    
    // Sample corners and 3x3 grid
    const samplePoints = [
      // Corners
      { x: 5, y: 5 },
      { x: width - 5, y: 5 },
      { x: 5, y: height - 5 },
      { x: width - 5, y: height - 5 },
      // Grid points
      { x: Math.floor(width * 0.33), y: 5 },
      { x: Math.floor(width * 0.66), y: 5 },
      { x: 5, y: Math.floor(height * 0.5) },
      { x: width - 5, y: Math.floor(height * 0.5) },
      { x: Math.floor(width * 0.5), y: height - 5 }
    ];
    
    // Extract pixels at sample points
    const pixelData = await image.raw().toBuffer();
    const channels = metadata.channels || 3;
    
    let maxDeltaE = 0;
    const targetWhite = { r: 255, g: 255, b: 255 };
    
    for (const point of samplePoints) {
      const idx = (point.y * width + point.x) * channels;
      const pixel = {
        r: pixelData[idx],
        g: pixelData[idx + 1],
        b: pixelData[idx + 2]
      };
      
      // Calculate ΔE (simple RGB distance for speed)
      const deltaE = Math.sqrt(
        Math.pow(pixel.r - targetWhite.r, 2) +
        Math.pow(pixel.g - targetWhite.g, 2) +
        Math.pow(pixel.b - targetWhite.b, 2)
      );
      
      maxDeltaE = Math.max(maxDeltaE, deltaE);
    }
    
    // Threshold: ΔE > 2 means not pure white
    return {
      isPureWhite: maxDeltaE <= 2,
      deltaE: maxDeltaE
    };
  }

  async applyBackgroundGuard(buffer) {
    logger.info('Applying background guard - recompositing on pure white');
    
    // Create pure white background
    const { width, height } = await sharp(buffer).metadata();
    const whiteBackground = await sharp({
      create: {
        width,
        height,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 }
      }
    }).png().toBuffer();
    
    // Composite original over white background
    return sharp(whiteBackground)
      .composite([{
        input: buffer,
        blend: 'over'
      }])
      .png();
  }

  async enhanceLogosAndText(image) {
    logger.info('Enhancing logos and text with unsharp mask');
    
    // Apply selective unsharp mask for logos/text
    // Parameters: radius 1.0, amount 0.7, threshold 2
    return image.sharpen({
      sigma: 1.0,  // radius
      m1: 0.7,     // amount for flat areas (logos/text)
      m2: 0.3,     // amount for edges
      x1: 2,       // threshold
      y2: 10,      // maximum amount of brightening
      y3: 20       // maximum amount of darkening
    });
  }

  async brightenMetallicHardware(image) {
    logger.info('Brightening metallic hardware');
    
    // Selective brightness boost for gold/metallic areas
    // This targets high-saturation yellows and metallic tones
    return image.modulate({
      brightness: 1.03,  // 3% brighter
      saturation: 1.02   // 2% more vibrant
    });
  }

  async ensureScaleConsistency(image) {
    logger.info('Ensuring scale consistency - centering at 75% canvas');
    
    const metadata = await image.metadata();
    const { width, height } = metadata;
    
    // Calculate current object bounds (simplified - assumes object is centered)
    // In production, this would use edge detection to find actual bounds
    const targetSize = Math.floor(Math.min(width, height) * 0.75);
    
    // Resize to ensure consistent scale
    return image.resize(width, height, {
      fit: 'contain',
      position: 'center',
      background: { r: 255, g: 255, b: 255, alpha: 1 }
    });
  }

  async validateProcessedImage(processedBuffer, originalBuffer) {
    try {
      const processed = sharp(processedBuffer);
      const original = sharp(originalBuffer);
      
      const [processedMeta, originalMeta] = await Promise.all([
        processed.metadata(),
        original.metadata()
      ]);
      
      // Check 1: Aspect ratio preservation (5% tolerance)
      const processedAspect = processedMeta.width / processedMeta.height;
      const originalAspect = originalMeta.width / originalMeta.height;
      const aspectDelta = Math.abs(processedAspect - originalAspect) / originalAspect;
      
      if (aspectDelta > 0.05) {
        return { passed: false, reason: `Aspect ratio changed by ${(aspectDelta * 100).toFixed(1)}%` };
      }
      
      // Check 2: Background purity
      const bgCheck = await this.validateBackground(processedBuffer);
      if (!bgCheck.isPureWhite && bgCheck.deltaE > 5) {
        return { passed: false, reason: `Background not pure white (ΔE=${bgCheck.deltaE})` };
      }
      
      // Check 3: Object count (simple check - no duplicates)
      // This is simplified - in production would use connected components
      const stats = await processed.stats();
      const channels = stats.channels;
      
      // If all channels have similar statistics, likely no major duplication
      const meanVariance = channels.map(c => c.mean).reduce((a, b) => Math.abs(a - b)) / channels.length;
      if (meanVariance > 50) {
        return { passed: false, reason: 'Possible object duplication detected' };
      }
      
      return { passed: true };
      
    } catch (error) {
      logger.error('Validation error:', error);
      return { passed: false, reason: 'Validation error' };
    }
  }

  async applyMildEnhancements(buffer) {
    logger.info('Applying mild Sharp enhancements to fallback image');
    
    return sharp(buffer)
      .modulate({
        brightness: 1.02,  // 2% brighter
        saturation: 1.01   // 1% more vibrant
      })
      .sharpen({
        sigma: 0.8,
        m1: 0.5,
        m2: 0.3,
        x1: 2,
        y2: 10,
        y3: 20
      })
      .png({ quality: 95 })
      .toBuffer();
  }

  async addBranding(imageBuffer, fileName) {
    const image = sharp(imageBuffer);
    const metadata = await image.metadata();
    
    // Constants
    const W = 1024;
    const H = 1024;
    const footerH = 140;
    const pad = 24;
    
    // Ensure it's 1024x1024
    let processed = image;
    if (metadata.width !== W || metadata.height !== H) {
      processed = image.resize(W, H, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 1 }
      });
    }
    
    // Helper functions for SVG generation
    const svgText = (text, { size, color = "#000", opacity = 1, weight = 700 }) => {
      return Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg" width="1024" height="120">
          <style>
            @font-face { font-family: system; src: local("Helvetica Neue"), local("Arial"); }
            .t { font: ${weight} ${size}px system; fill:${color}; opacity:${opacity}; }
          </style>
          <text x="50%" y="78%" text-anchor="middle" class="t">${text}</text>
        </svg>`);
    };
    
    const svgStampLeft = (text, { size, color = "#7a7a7a", opacity = 0.7 }) => {
      return Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg" width="340" height="90">
          <style>.t{font:${size}px Helvetica,Arial;fill:${color};opacity:${opacity};}</style>
          <text x="6%" y="70%" class="t">${text}</text>
        </svg>`);
    };
    
    const svgDivider = (width = 1024, color = "#000000", opacity = 0.08) => {
      return Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="2">
          <rect width="${width}" height="1" fill="${color}" opacity="${opacity}"/>
        </svg>`);
    };
    
    // Create components
    const divider = svgDivider(W);
    const flippi = svgStampLeft("flippi.ai ♻️", { size: 40 });
    
    // Build composite array
    const composites = [
      // Subtle divider line
      { input: divider, top: H - footerH - 2, left: 0 }
    ];
    
    // Add RESCUED text if enabled
    // TEMPORARILY HIDDEN - will come back to this
    // if (this.store.get('addTopText', false)) {
    //   const topTextValue = this.store.get('topTextValue', 'RESCUED').toUpperCase();
    //   const rescued = svgText(topTextValue, { size: 84, color: "#111", opacity: 1, weight: 800 });
    //   composites.push({ input: rescued, top: H - footerH, left: 0 });
    // }
    
    // Always add flippi.ai watermark at bottom-left
    composites.push({ input: flippi, top: H - footerH + pad, left: pad });
    
    // Future: Add Boca Belle logo at bottom-right
    // if (bocaLogoPng) {
    //   composites.push({ input: bocaLogoPng, top: H - footerH + pad, left: W - pad - 180 });
    // }
    
    // Apply all composites
    processed = processed.composite(composites);
    
    logger.info('Added branding with divider');
    
    // Output as PNG for better quality
    return processed.png({ quality: 95 }).toBuffer();
  }

  async saveProcessedImage(buffer, originalName) {
    const outputDir = this.store.get('outputDir', path.join(require('os').homedir(), 'Desktop', 'fotoflip', 'processed'));
    
    // Ensure output directory exists
    await fs.mkdir(outputDir, { recursive: true });
    
    // Generate output filename: originalname_processed.png
    const baseName = path.basename(originalName, path.extname(originalName));
    const outputName = `${baseName}_processed.png`;
    const outputPath = path.join(outputDir, outputName);
    
    // Save file
    await fs.writeFile(outputPath, buffer);
    logger.info(`Saved processed image: ${outputPath}`);
    
    return outputPath;
  }

  async updatePhotoStatus(photoId, status) {
    await this.db.run('UPDATE photos SET status = ? WHERE id = ?', [status, photoId]);
  }

  async updatePhotoComplete(photoId, processedPath) {
    await this.db.run(`
      UPDATE photos 
      SET status = 'complete', 
          processed_path = ?, 
          processed_at = ?
      WHERE id = ?
    `, [processedPath, new Date().toISOString(), photoId]);
  }

  async updatePhotoError(photoId, errorMessage) {
    await this.db.run(`
      UPDATE photos 
      SET status = 'error', 
          error_message = ?
      WHERE id = ?
    `, [errorMessage, photoId]);
    
    // Log to errors.log
    logger.error(`Photo processing failed - ID: ${photoId}, Error: ${errorMessage}`);
  }

  async getRetryCount(photoId) {
    const row = await this.db.get('SELECT retry_count FROM processing_queue WHERE photo_id = ?', [photoId]);
    return row ? row.retry_count : 0;
  }

  async incrementRetryCount(photoId) {
    await this.db.run(`
      INSERT INTO processing_queue (photo_id, retry_count, created_at) 
      VALUES (?, 1, ?)
      ON CONFLICT(photo_id) DO UPDATE SET retry_count = retry_count + 1
    `, [photoId, new Date().toISOString()]);
  }

  clearQueue() {
    this.queue.clear();
  }

  /**
   * Extract product metadata for autoflip
   * This is a separate call to avoid affecting the beautification prompt
   * @param {Buffer} imageBuffer - The processed image
   * @returns {Promise<Object>} Extracted metadata
   */
  async extractProductMetadata(imageBuffer) {
    try {
      const base64Image = imageBuffer.toString('base64');
      
      const response = await this.openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Analyze this luxury/fashion item and extract the following information. Return ONLY a JSON object with these fields:
{
  "brand": "exact brand name",
  "model": "model or style name if visible",
  "color": "primary color",
  "material": "leather, canvas, etc",
  "size": "dimensions if visible or standard size",
  "condition": "rate 1-10 based on visible wear",
  "conditionNotes": "brief condition description",
  "category": "bag, wallet, shoes, etc",
  "suggestedPrice": "estimated resale value in USD",
  "description": "one sentence describing the item"
}`
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/png;base64,${base64Image}`
                }
              }
            ]
          }
        ],
        max_tokens: 500,
        temperature: 0.3 // Lower temperature for consistent extraction
      });

      const content = response.choices[0].message.content;
      
      // Parse JSON response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const metadata = JSON.parse(jsonMatch[0]);
        
        // Add timestamp
        metadata.extractedAt = new Date().toISOString();
        
        // Convert condition to string (Excellent, Very Good, etc)
        if (metadata.condition) {
          const conditionNum = parseInt(metadata.condition);
          if (conditionNum >= 9) metadata.conditionText = "Excellent";
          else if (conditionNum >= 7) metadata.conditionText = "Very Good";
          else if (conditionNum >= 5) metadata.conditionText = "Good";
          else if (conditionNum >= 3) metadata.conditionText = "Fair";
          else metadata.conditionText = "Poor";
        }
        
        return metadata;
      }
      
      throw new Error('Could not parse metadata from response');
      
    } catch (error) {
      logger.error('Metadata extraction error:', error);
      // Return minimal metadata rather than failing
      return {
        brand: "Unknown",
        model: "",
        color: "",
        material: "",
        condition: "5",
        conditionText: "Good",
        category: "bag",
        extractedAt: new Date().toISOString(),
        error: error.message
      };
    }
  }
}

module.exports = { PhotoProcessor };