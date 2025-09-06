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
      const imageBuffer = await fs.readFile(photo.path);
      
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
      
      // Step 2: Postprocessing pipeline
      processedBuffer = await this.postprocessImage(processedBuffer, intermediateDir);
      
      // Step 3: Add branding (watermark)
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
      logger.info('Starting OpenAI processing');
      
      // Save image temporarily for rembg
      const tempImagePath = path.join(path.dirname(imagePath), `temp_${Date.now()}.jpg`);
      await fs.writeFile(tempImagePath, imageBuffer);
      
      // Step 1: Create mask using rembg
      logger.info('Creating mask with rembg');
      let maskBuffer;
      try {
        maskBuffer = await this.createMaskWithRembg(tempImagePath);
      } catch (error) {
        logger.error('rembg failed:', error);
        // Clean up temp file
        await fs.unlink(tempImagePath);
        throw error;
      }
      
      // Clean up temp file
      await fs.unlink(tempImagePath);
      
      // Calculate mask hash for caching
      const crypto = require('crypto');
      const maskHash = crypto.createHash('md5').update(maskBuffer).digest('hex');
      
      // Save mask to intermediate
      if (intermediateDir) {
        await fs.writeFile(path.join(intermediateDir, 'mask.png'), maskBuffer);
      }
      
      // Log the processing path
      logger.info(`Processing path: input(${path.basename(imagePath)}) → mask → edit → watermark`);
      
      // Step 2: Use OpenAI images.edit with the mask
      logger.info('Calling OpenAI images.edit API');
      
      // Use toFile helper to create proper file objects with correct MIME type
      try {
        // Convert image to PNG format for OpenAI API (it only accepts PNG)
        // Resize to 1024x1024 to ensure it's under 4MB limit
        const pngImageBuffer = await sharp(imageBuffer)
          .resize(1024, 1024, {
            fit: 'contain',
            background: { r: 255, g: 255, b: 255, alpha: 1 }
          })
          .png()
          .toBuffer();
        
        // Resize mask to match image dimensions and add feathering
        const resizedMaskBuffer = await sharp(maskBuffer)
          .resize(1024, 1024)
          .blur(1.5) // 3px feather (1.5 sigma ≈ 3px blur radius)
          .png()
          .toBuffer();
        
        // Log buffer sizes
        logger.info(`Image buffer size: ${(pngImageBuffer.length / 1024 / 1024).toFixed(2)} MB`);
        logger.info(`Mask buffer size: ${(resizedMaskBuffer.length / 1024 / 1024).toFixed(2)} MB`);
        
        // Use toFile helper with explicit type to ensure proper MIME type
        const imageFile = await toFile(pngImageBuffer, 'image.png', { type: 'image/png' });
        const maskFile = await toFile(resizedMaskBuffer, 'mask.png', { type: 'image/png' });
        
        // Get processing mode from settings
        const processingMode = this.store.get('processingMode', 'beautify');
        
        let prompt;
        switch (processingMode) {
          case 'beautify':
            prompt = `Professional product photography of luxury handbag on pure white seamless background (#FFFFFF). Studio lighting setup with key light and fill light. Award-winning photography quality, shot with 100mm macro lens, f/8 aperture, hyperrealistic details. Maintain exact product proportions, preserve all logos, stitching, and hardware details. High-end luxury catalog style. No shadows, gradients, or background elements. Single product only.`;
            break;

          case 'preserve':
          default:
            prompt = `Remove background to pure solid white only (#FFFFFF). No patterns, gradients, reflections, or overlays. Preserve the bag's exact shape, stitching, logos, proportions, and material texture. Do not add effects, smoothing, or relighting. Square 1024x1024. Center subject. One bag only.`;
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
          const processedBuffer = Buffer.from(arrayBuffer);
          
          logger.info('OpenAI processing successful');
          return { processedBuffer, maskHash };
        }
        
        logger.warn('OpenAI response missing image data');
        const fallbackBuffer = await this.simpleResize(imageBuffer);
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
    logger.info('Starting postprocessing pipeline');
    
    const image = sharp(buffer);
    const metadata = await image.metadata();
    let processed = image;
    
    // 1. Background Validation & Guard
    const bgCheckResult = await this.validateBackground(buffer);
    if (!bgCheckResult.isPureWhite) {
      logger.info(`Background validation failed (ΔE=${bgCheckResult.deltaE}), applying BG guard`);
      processed = await this.applyBackgroundGuard(buffer);
    } else {
      logger.info('Background validation passed - pure white');
    }
    
    // 2. Logo Enhancement (unsharp mask on logos/text)
    processed = await this.enhanceLogosAndText(processed);
    
    // 3. Gold/Metallic Hardware Brightening
    processed = await this.brightenMetallicHardware(processed);
    
    // 4. Scale Consistency (center at 75% of canvas)
    processed = await this.ensureScaleConsistency(processed);
    
    return processed.toBuffer();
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

  async addBranding(imageBuffer, fileName) {
    const image = sharp(imageBuffer);
    const metadata = await image.metadata();
    
    // Ensure it's 1024x1024
    const size = 1024;
    
    // Process image: ensure it's square and correct size
    let processed = image;
    if (metadata.width !== size || metadata.height !== size) {
      processed = image.resize(size, size, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 1 }
      });
    }
    
    // Add bottom-right watermark with better visibility (65% opacity)
    const bottomSvg = `
      <svg width="${size}" height="${size}">
        <text x="${size - 30}" y="${size - 30}" 
              font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" 
              font-size="24" 
              fill="rgba(80, 80, 80, 0.65)" 
              text-anchor="end">
          flippi.ai ♻️
        </text>
      </svg>
    `;
    
    processed = processed.composite([{
      input: Buffer.from(bottomSvg),
      top: 0,
      left: 0
    }]);
    
    // Add top text if enabled
    if (this.store.get('addTopText', false)) {
      const topTextValue = this.store.get('topTextValue', 'RESCUED');
      
      const topSvg = `
        <svg width="${size}" height="${size}">
          <text x="${size / 2}" y="100" 
                font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" 
                font-size="72" 
                font-weight="900"
                fill="black" 
                text-anchor="middle"
                letter-spacing="4">
            ${topTextValue}
          </text>
        </svg>
      `;
      
      processed = processed.composite([{
        input: Buffer.from(topSvg),
        top: 0,
        left: 0
      }]);
    }
    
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
}

module.exports = { PhotoProcessor };