# QA Automation Guide for fotoflip

## Overview

This document outlines all automated tests that MUST be run before declaring the app ready for production use. These tests ensure the photo processing pipeline works correctly end-to-end.

## Automated Test Suite

### 1. Core Dependencies Test (`qa-test.js`)
Tests all critical dependencies and infrastructure:
- Node.js version compatibility
- OpenAI API key validation
- Required npm modules
- File structure integrity
- Database operations
- Logging system
- Queue processing

**Run with:**
```bash
node qa-test.js
```

### 2. Image Processing Test
Validates the image processing pipeline:
- Background removal module loading
- Mask generation
- Image resizing to 1024x1024
- Watermark application
- PNG output format

**Test includes:**
- Creating test images
- Running background removal
- Applying watermarks
- Verifying output quality

### 3. OpenAI Integration Test
Confirms API connectivity:
- API key validation
- Images.edit endpoint availability
- Error handling for API failures
- Fallback to local processing

### 4. End-to-End Processing Test
Full workflow validation:
- Photo import
- Database tracking
- Processing with OpenAI
- Watermark application
- File saved to correct directory
- Proper file naming

## Required Test Results

Before declaring "app ready", ALL tests must show:
- ✅ 100% pass rate for core dependencies
- ✅ Background removal working
- ✅ Watermark visible and correctly positioned
- ✅ Files saved to `/Users/flippi/Desktop/fotoflip/processed/`
- ✅ Correct naming format: `originalname_processed.png`

## Adding New Tests

When adding features, create tests for:
1. New dependencies
2. New processing steps
3. New file operations
4. New API integrations

## Manual QA Checklist for Users

### Pre-Launch Checklist
1. **App Launch**
   - [ ] Double-click desktop shortcut
   - [ ] App window opens without errors
   - [ ] No GPU errors blocking functionality

2. **Settings Verification**
   - [ ] Click ⚙️ settings
   - [ ] OpenAI API key is saved
   - [ ] Output directory shows: `/Users/flippi/Desktop/fotoflip/processed`

3. **Photo Processing Test**
   - [ ] Click "Clear Queue" 
   - [ ] Confirmation shows: "📸 Ready to start over?"
   - [ ] Add 1-2 test photos via drag & drop
   - [ ] Photos appear in grid
   - [ ] "Make X 📸s Beautiful! ✨" button is enabled
   - [ ] Click process button
   - [ ] See "Making your 📸 beautiful... ✨" message
   - [ ] Wait 10-15 seconds per photo

4. **Results Verification**
   - [ ] Check `/Users/flippi/Desktop/fotoflip/processed/`
   - [ ] Files named: `originalname_processed.png`
   - [ ] Images have:
     - [ ] White background
     - [ ] Original bag preserved
     - [ ] 1024x1024 dimensions
     - [ ] "flippi.ai ♻️" watermark in bottom-right
     - [ ] Slight clarity enhancement

5. **Error Handling**
   - [ ] Process photo without API key → Falls back to local processing
   - [ ] Process multiple photos → Queue works correctly
   - [ ] Clear queue during processing → Stops gracefully

### Quick Smoke Test (2 minutes)
1. Launch app
2. Clear queue
3. Add 1 photo
4. Process it
5. Verify output in processed folder

### Full Test (10 minutes)
1. Complete all items in Pre-Launch Checklist
2. Process 5-10 photos in batch
3. Test with different photo formats (JPG, PNG, HEIC)
4. Verify all outputs

## Automation Run Command

Before any release, run:
```bash
# Run all automated tests
npm test

# Or individually:
node qa-test.js
node test-processor.js
```

## Test Results Documentation

Always document:
- Test date/time
- Pass/fail status
- Any errors encountered
- Performance metrics (processing time)
- Output quality assessment