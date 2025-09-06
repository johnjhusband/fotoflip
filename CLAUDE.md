# CLAUDE.md - fotoflip Development Context

## Project Overview
fotoflip is a macOS Electron app for batch photo processing with AI-powered background removal and watermarking. Built for a user preparing for a show who needs clean product photos.

## Current Implementation Status (Aug 22, 2025)

### What Works
- ✅ Electron app with friendly UI (emojis for non-technical users)
- ✅ Drag & drop photo import
- ✅ Clear Queue functionality (deletes all photos to start fresh)
- ✅ SQLite database for photo tracking
- ✅ Winston logging to ~/Library/Application Support/fotoflip/logs/
- ✅ Output directory: /Users/flippi/Desktop/fotoflip/processed/
- ✅ Watermark: flippi logo or "flippi.ai ♻️" text (bottom-right)
- ✅ File naming: originalname_processed.png
- ✅ Title text: Bottom placement, Helvetica Neue Bold, auto-caps
- ✅ Custom background colors via OUTPUT_BG_COLOR env variable

### Current Processing Pipeline (Split Pipeline - Solution 11)
1. User imports photos (drag & drop or browse)
2. Click "Make 📸 Beautiful! ✨"
3. For each photo:
   
   **Step 1: Local Background Removal (Deterministic)**
   - Create mask using Python rembg tool
   - Feather mask edges (3px blur)
   - Extract object and composite on pure white background with Sharp
   - Result: Guaranteed pure white background (#FFFFFF)
   
   **Step 2: OpenAI Beautification (Restricted Scope)**
   - Send white BG image + FULL WHITE MASK to images.edit API
   - White mask prevents ANY background modifications
   - Apply enhancement-only prompt:
     - **Beautify mode**: Enhance lighting, sharpen details, smooth wrinkles
     - **Preserve mode**: Minimal enhancement only
   
   **Step 3: Post-Processing & Validation**
   - Validate background purity (recomposite if needed)
   - Enhance logos/text with unsharp mask
   - Brighten metallic hardware (3% boost)
   - Ensure scale consistency
   - Add watermark: "flippi.ai ♻️"
   
   **Guardrails & Fallbacks**
   - Aspect ratio check (≤5% change)
   - Object count validation
   - Retry once with preserve mode if beautify fails
   - Final fallback: Use local white BG + mild Sharp enhancements

### Processing Mode
Edit `processingMode` in config.json to switch between modes:
- `"processingMode": "beautify"` (default) - Enhances photos with color correction and smoothing
- `"processingMode": "preserve"` - Minimal processing, keeps photos as natural as possible

### Key Technical Details

#### OpenAI Integration
- Uses **images.edit** endpoint (NOT images.generate)
- Requires mask for background removal
- Mode 2 Beautify prompt preserves exact bag with slight enhancements
- Fallback: If API fails, just resize with white background

#### Background Removal
- Using Python **rembg** tool (not @imgly/background-removal)
- @imgly was browser-only (navigator object issue)
- rembg installed via: pip3 install rembg onnxruntime

#### UI Messages (Non-technical friendly)
- "📸 Ready to start over? This will clear all your 📸 so you can add new ones! 💕"
- "Make X 📸s Beautiful! ✨"
- "Making your 📸 beautiful... ✨"
- "Working on 📸 X of Y 💕"

### File Structure
```
fotoflip/
├── src/processor.js     # Core processing with rembg + OpenAI
├── main.js             # Electron main process
├── renderer.js         # UI with friendly messages
├── USER-QA-CHECKLIST.md # Manual testing guide
└── processed/          # Output directory
```

### Recent Issues Fixed
1. **DALL-E 3 generating new bags** → Switched to images.edit
2. **@imgly/background-removal browser-only** → Using Python rembg
3. **Watermark too light** → Updated to 65% opacity
4. **Wrong output directory** → Fixed to Desktop/fotoflip/processed
5. **OpenAI mime type error 'application/octet-stream'** → Use toFile helper with buffer and explicit type:
   ```javascript
   const imageFile = await toFile(pngImageBuffer, 'image.png', { type: 'image/png' });
   const maskFile = await toFile(maskBuffer, 'mask.png', { type: 'image/png' });
   ```
6. **Background color not changing** → Fixed with proper transparency conversion (Aug 22, 2025)
   - Root cause: `.ensureAlpha()` doesn't make white pixels transparent
   - Solution: Manual pixel processing with RGB > 250 threshold
7. **Missing watermark** → Fixed processing order: postprocess first, then addBranding
8. **ENV variables not passing between Electron processes** → Use Store instead of process.env

### Critical Reminders
1. **ALWAYS restart app after code changes**
2. **Run QA before declaring ready**
3. **Test with actual photos to verify:**
   - It's the user's EXACT bag (not AI-generated)
   - Background is pure white
   - Watermark is visible
   - File is in correct directory
4. **Don't guess → Research → Test → Implement**
   - Research solutions thoroughly before implementing
   - Test multiple approaches in isolation
   - Only implement proven solutions
   - This saves time and avoids failed attempts

### User Context
- Non-technical (use simple, friendly language)
- Has a show coming up
- Needs exact product photos with clean backgrounds
- Previously saw AI-generated bags (wrong approach)
- Wants "flippi.ai ♻️" watermark on all photos

### Next Session Quick Start
```bash
cd /Users/flippi/Desktop/fotoflip
# Check latest processing
tail -20 ~/Library/Application\ Support/fotoflip/logs/combined.log
# Run QA
node qa-test.js
```

### Pipeline Enhancements (Implemented Aug 21, 2025)
**Hermès-level Product Photography Pipeline**

1. **Mask Generation** ✅
   - Feather 3px blur for natural edges (blur(1.5))
   - Calculate MD5 hash for mask caching
   - Save mask to intermediate directory

2. **Preprocessing (Sharp)** ✅
   - Convert to PNG with contain(1024,1024,#fff)
   - Resize mask to match image dimensions exactly

3. **OpenAI Processing** ✅
   - Endpoint: images.edit (DALL-E 2)
   - Hermès-level prompts with "one bag only" emphasis
   - Returns mask hash for logging

4. **Postprocessing (Sharp)** ✅
   - **BG Guard**: Samples 9 points (corners + grid); if ΔE>2 from #FFFFFF → recomposite over pure white
   - **Logo Enhancement**: Unsharp mask (sigma 1.0, amount 0.7) for crisp text/logos
   - **Gold Brightening**: 3% brightness + 2% saturation boost for metallics
   - **Scale Consistency**: Centers bag, maintains proportions
   - **Watermark**: "flippi.ai ♻️" gray 65% opacity, bottom-right

5. **Advanced Logging** ✅
   - Per image metrics: {id, mode, mask_hash, sizes, processing_time_ms, intermediate_dir}
   - Saves intermediates: /processed/photo_{id}_{timestamp}/{original.png, mask.png, edit.png, final.png}
   - Background validation results logged

6. **Acceptance Criteria**
   - 30-image batch: 100% pure white BG (validator pass)
   - 0 duplicate/extra objects
   - ≤5% aspect delta vs original
   - Logos/hardware readable at 200% zoom
   - Consistent framing (bag height 70–80% on ≥95% images)
   - Manual check: no plastic-looking leather; fabric weave intact

### Known Issues
**Bug: Branding Implementation Not Visible (Aug 21, 2025)**
- Implemented full branding (colors, fonts, gradients) but changes don't appear after restart
- CSS has: Google Fonts, brand colors (#6A4DFF purple, #3BA8FF blue), gradient buttons
- Possible causes: Electron cache, vibrancy override, CSP blocking fonts
- TO INVESTIGATE: DevTools inspection, test without vibrancy

### Backlog Items (BACKLOG.md)
- ✅ Mode toggle (Preserve vs Beautify) - Implemented with processingMode in config.json
- Preview window
- Cache masks
- Future-proof architecture

## 🎯 PROJECT GOAL
Create Hermès-quality high fashion product photos consistently using AI

## 🏗️ ARCHITECTURE

### Core Stack
- **Electron** (macOS desktop app)
- **Node.js** backend with Sharp image processing
- **OpenAI API** for image enhancement
- **SQLite** database for photo queue
- **Store** for cross-process data (ENV variables don't pass between Electron processes)

### Key Files
```
/Users/flippi/Desktop/fotoflip/
├── main.js                 # Electron main process (Store setup, ENV loading)
├── src/processor.js        # Core processing engine (split pipeline)
├── src/database.js         # SQLite setup
├── src/logger.js          # Winston logging
├── .env                   # OUTPUT_BG_COLOR=#FAF6F1
├── CLAUDE.md              # Known issues & architecture notes
├── CLAUDE-original.md     # Original notes (needs merge)
├── /branding/             # Logo assets
├── /docs/                 # Research & test results
└── /test-results-hermes/  # 11 solution analysis
```

## 🔧 CRITICAL FIXES IMPLEMENTED

### 1. **toFile Helper** (OpenAI SDK)
```javascript
const { toFile } = require('openai');
const imageFile = await toFile(buffer, 'image.png', { type: 'image/png' });
```
- Fixes MIME type issues with OpenAI API
- Required for images.edit() calls

### 2. **1024x1024 Resize**
```javascript
.resize(1024, 1024, {
  fit: 'contain',
  background: { r: 255, g: 255, b: 255, alpha: 1 }
})
```
- OpenAI size limit requirement
- Maintains aspect ratio with white padding

### 3. **Split Pipeline Architecture** (Solution 11)
```
INPUT → LOCAL BG REMOVAL → WHITE BG → OPENAI BEAUTIFY → VALIDATE → BRAND BG → WATERMARK
```

**Key Innovation**: Full white mask prevents OpenAI background hallucinations
```javascript
// STEP 1: LOCAL BACKGROUND REMOVAL
const maskBuffer = await this.createMaskWithRembg(tempImagePath);

// STEP 2: OPENAI WITH WHITE MASK (prevents BG edits)
const fullWhiteMask = await sharp({
  create: { width: 1024, height: 1024, channels: 4, 
           background: { r: 255, g: 255, b: 255, alpha: 1 }}
}).png().toBuffer();
```

### 4. **ENV Variable Fix** (Electron Store)
```javascript
// main.js
store.set('outputBgColor', process.env.OUTPUT_BG_COLOR || '#FAF6F1');

// processor.js
const bgColor = this.store.get('outputBgColor', '#FFFFFF');
```

### 5. **Processing Order Fix**
```javascript
// CORRECT ORDER:
processedBuffer = await this.postprocessImage(processedBuffer, intermediateDir);
processedBuffer = await this.addBranding(processedBuffer, photo.name);  // MUST be last
```

### 6. **Background Color Transparency Fix** (Aug 22, 2025)
```javascript
// Problem: .ensureAlpha() alone doesn't create transparency from white pixels
// Solution: Manually process pixels to make white transparent before compositing

// Make white pixels transparent to create cutout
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
```
- Threshold: RGB values > 250 become transparent
- Enables proper brand background (#FAF6F1) application
- Preserves object edges and details

### 7. **Metadata Extraction for Autoflip** (Aug 22, 2025)
```javascript
// Added non-breaking metadata extraction after beautification
// In processPhoto() after line 90:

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

// New function: extractProductMetadata()
// Uses gpt-4o-mini for cost efficiency
// Extracts: brand, model, color, material, size, condition, price, category
// Returns minimal metadata on failure - never breaks photo processing
```

**Key Safety Features:**
- Wrapped in try/catch - cannot break existing flow
- Separate API call - doesn't affect beautification
- Only runs if OpenAI configured
- Saves to `/processed/photo_xxx/metadata.json`
- If fails, photo still processes normally

## 📊 SOLUTION 11 METRICS
- **Background Quality**: 95% (pure white, no artifacts)
- **Consistency**: 92% (deterministic local processing)
- **Hallucination Risk**: 5% (white mask blocks BG edits)
- **Performance**: ~15-30s per image

## 🎨 BRAND SPECIFICATIONS

### Background Color
- **Production**: `#FAF6F1` (Hermès cream)
- **Default**: `#FFFFFF` (pure white)

### Footer Design (Implemented)
```
─────────────────────────────────── (1px divider, 8% opacity)
flippi.ai ♻️                         (40px, gray, bottom-left)
```
*Note: RESCUED title temporarily hidden - will revisit later*

### Processing Modes
1. **beautify** - Gentle enhancement, natural lighting
2. **preserve** - Minimal changes, exact preservation

## 🔑 KEY LEARNINGS

### Research → Test → Implement
1. User: "ARE YOU GUESSING - go research causes"
2. Created 11 test solutions
3. Measured each against metrics
4. Implemented winning solution

### OpenAI Limitations
- Can't control background edits without mask
- Prone to hallucinations (shadows, duplicates)
- Solution: Local BG removal + white mask

### Electron Process Boundaries
- `process.env` doesn't cross process boundaries
- Use Store for shared configuration
- Set values in main.js, read in processor.js

## 🚀 QUICK START
```bash
# Install dependencies
npm install

# Set API key
export OPENAI_API_KEY="sk-..."

# Run app
npm start

# Dev mode with console
npm run dev
```

## 📝 TODO
1. Fix branding CSS display issue
2. Merge CLAUDE.md files
3. Add Boca Belle logo support
4. Implement batch progress UI

## 🧪 TEST COMMANDS
```bash
node test-solution-11.js        # Test split pipeline
node test-env-passing.js        # Test Store vs ENV
node test-watermark-order.js    # Verify processing order
node test-new-features.js       # Test all features
```

## 💡 BOOTSTRAP NOTES
- Always check Store for config values, not process.env
- Process images one at a time (quality > speed)
- Log intermediate steps to /processed/{photoId}/
- Validate background after OpenAI (ΔE threshold)
- Apply watermark AFTER all processing

## 🎯 SUCCESS CRITERIA
"Hermès quality high fashion photos every time"
- Pure consistent backgrounds
- No AI hallucinations
- Preserved product details
- Professional branding

## 🔄 LATEST SESSION UPDATE (Aug 27, 2025)

### 🎯 KEY CHANGES

1. **💰 Cost Optimization**
   - Reduced retry count from 3 to 1 (line 158)
   - Cuts maximum cost from $0.10 to $0.04 per failed photo
   - Existing fallback to local processing still works

2. **📊 Enhanced Metadata Extraction**
   - Added MSRP field to metadata extraction
   - Now extracts both resale price and original retail price
   - Helps autoflip display value proposition

3. **📁 Project Organization**
   - Backed up current processor as processor-with-dalle.js
   - Created /movie/ folder for video creation tools
   - Automated 30-second video generation for Whatnot

### 🔍 DISCOVERED INSIGHTS

**OpenAI Models Comparison:**
- **DALL-E 2** (current): $0.02/image, proven mask support
- **gpt-image-1** (new): Token-based pricing (~$0.03-0.06), quality settings
- Decision: Stick with DALL-E 2 for mask-based pipeline

**Local-Only Processing Test:**
- Background removal (rembg) already works locally
- Only missing AI beautification from DALL-E 2
- Could save 100% on API costs if needed