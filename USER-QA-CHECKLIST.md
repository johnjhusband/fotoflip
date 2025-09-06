# fotoflip User QA Checklist 📸

## Quick Test (2 minutes)

### 1. Launch the App
- [ ] Double-click the fotoflip shortcut on your desktop
- [ ] App window opens (ignore any GPU warnings)

### 2. Process a Test Photo
- [ ] Click "Clear Queue" button
- [ ] Click OK on "📸 Ready to start over?" message
- [ ] Drag ONE bag photo into the app
- [ ] Click "Make 1 📸 Beautiful! ✨"
- [ ] Wait about 15 seconds

### 3. Check Results
- [ ] Open Finder
- [ ] Go to: Desktop → fotoflip → processed
- [ ] Find your photo: `bagname_processed.png`
- [ ] Verify:
  - [ ] It's YOUR bag (not AI-generated)
  - [ ] White background
  - [ ] Square shape
  - [ ] "flippi.ai ♻️" visible in bottom-right

✅ **If all checked, the app is ready for your show!**

---

## Full Test (5 minutes) - Recommended

### 1. Settings Check
- [ ] In fotoflip, click ⚙️ button
- [ ] Verify OpenAI API key shows as •••••••
- [ ] Verify output folder: `/Users/flippi/Desktop/fotoflip/processed`
- [ ] Click Cancel to close

### 2. Batch Processing
- [ ] Click "Clear Queue"
- [ ] Drag 3-5 bag photos
- [ ] All photos appear in grid
- [ ] Button shows "Make 5 📸s Beautiful! ✨"
- [ ] Click to process
- [ ] Progress shows "Working on 📸 1 of 5 💕"

### 3. Quality Check
For EACH processed photo verify:
- [ ] Original bag design preserved
- [ ] Clean white background (no shadows/sheets)
- [ ] Slight enhancement (better clarity)
- [ ] 1024×1024 pixels
- [ ] Clear "flippi.ai ♻️" watermark

### 4. File Management
- [ ] All files in: `Desktop/fotoflip/processed/`
- [ ] Named: `original-name_processed.png`
- [ ] PNG format (not JPG)

---

## Troubleshooting

**Photos not processing?**
- Check ⚙️ settings for API key
- Try restarting the app

**Wrong output folder?**
- Settings → Change output directory
- Select: Desktop → fotoflip → processed

**Watermark not visible?**
- Should be gray "flippi.ai ♻️" in bottom-right
- If missing, restart app (new code not loaded)

**Still showing AI-generated bags?**
- You're seeing old results
- Must restart app after code updates
- Clear queue and try again

---

## Ready for Show Checklist

Before your show:
- [ ] Process all product photos
- [ ] Review each for quality
- [ ] Backup processed folder
- [ ] Test on actual platform/website

💕 Good luck with your show!