# fotoflip API Documentation

## IPC API Reference

fotoflip uses Electron's IPC (Inter-Process Communication) for secure communication between the main and renderer processes.

## Renderer → Main APIs

### `fotoflip.selectPhotos()`
Opens native file picker dialog for photo selection.

**Returns**: `Promise<string[]>` - Array of selected file paths

**Example**:
```javascript
const paths = await window.fotoflip.selectPhotos();
// Returns: ['/Users/name/Pictures/photo1.jpg', '/Users/name/Pictures/photo2.jpg']
```

### `fotoflip.importPhotos(filePaths)`
Imports photos into the database and prepares them for processing.

**Parameters**:
- `filePaths` (string[]) - Array of absolute file paths

**Returns**: `Promise<Photo[]>` - Array of imported photo objects

**Photo Object**:
```javascript
{
  id: 1,
  path: '/Users/name/Pictures/photo.jpg',
  name: 'photo.jpg',
  size: 2048576,
  status: 'pending',
  created_at: '2024-01-20T10:30:00.000Z'
}
```

### `fotoflip.processPhotos(photoIds)`
Starts batch processing of selected photos.

**Parameters**:
- `photoIds` (number[]) - Array of photo IDs to process

**Returns**: `Promise<{success: boolean, error?: string}>`

**Example**:
```javascript
const result = await window.fotoflip.processPhotos([1, 2, 3]);
if (!result.success) {
  console.error('Processing failed:', result.error);
}
```

### `fotoflip.getPhotos()`
Retrieves all photos from the database.

**Returns**: `Promise<Photo[]>` - Array of all photos

**Photo Statuses**:
- `pending` - Waiting to be processed
- `processing` - Currently being processed
- `complete` - Successfully processed
- `error` - Processing failed
- `cancelled` - Removed from queue

### `fotoflip.getSettings()`
Retrieves current application settings.

**Returns**: `Promise<Settings>`

**Settings Object**:
```javascript
{
  apiKey: 'sk-...',           // OpenAI API key (masked)
  outputDir: '/Users/name/fotoflip/processed',
  addTopText: false,          // Add RESCUE/D header
  bottomText: 'flippi.ai ♻️'   // Watermark text
}
```

### `fotoflip.saveSettings(settings)`
Updates application settings.

**Parameters**:
- `settings` (Settings) - Settings object to save

**Returns**: `Promise<{success: boolean}>`

### `fotoflip.clearQueue()`
Cancels all pending photos in the processing queue.

**Returns**: `Promise<{success: boolean}>`

## Main → Renderer Events

### `fotoflip.onProgress(callback)`
Listens for processing progress updates.

**Callback Parameters**:
```javascript
{
  total: 10,      // Total photos to process
  processed: 3,   // Photos completed
  queued: 7       // Photos remaining
}
```

**Example**:
```javascript
window.fotoflip.onProgress((data) => {
  console.log(`Processing: ${data.processed}/${data.total}`);
});
```

### `fotoflip.onPhotoComplete(callback)`
Fired when a photo is successfully processed.

**Callback Parameters**:
```javascript
{
  photoId: 1,
  outputPath: '/Users/name/fotoflip/processed/photo_processed_2024-01-20T10-30-00.jpg',
  success: true
}
```

### `fotoflip.onPhotoError(callback)`
Fired when photo processing fails.

**Callback Parameters**:
```javascript
{
  photoId: 1,
  error: 'Failed to process image: Invalid format'
}
```

### `fotoflip.onOpenPreferences(callback)`
Fired when user selects Preferences from menu (Cmd+,).

**Example**:
```javascript
window.fotoflip.onOpenPreferences(() => {
  showSettingsModal();
});
```

## Internal APIs (Main Process)

### PhotoProcessor Class

```javascript
class PhotoProcessor extends EventEmitter {
  constructor(db, store)
  processPhotos(photoIds)
  updateSettings(settings)
  clearQueue()
}
```

**Events Emitted**:
- `progress` - Processing progress
- `photo-complete` - Photo processed successfully  
- `photo-error` - Photo processing failed

### Database Functions

```javascript
// Setup database with required tables
setupDatabase(db)

// Photo operations (via better-sqlite3)
db.prepare('INSERT INTO photos...').run(photo)
db.prepare('SELECT * FROM photos').all()
db.prepare('UPDATE photos SET status = ?').run(status)
```

### Image Processing Pipeline

```javascript
// Main processing steps
async processPhoto(photo) {
  1. Read image file
  2. Remove background (OpenAI API - optional)
  3. Resize to 1024×1024
  4. Add white background padding
  5. Add watermark text
  6. Save to output directory
  7. Update database
}
```

## Error Codes

| Code | Description | User Action |
|------|-------------|-------------|
| `INVALID_FORMAT` | Unsupported image format | Use JPG, PNG, HEIC, WebP |
| `FILE_NOT_FOUND` | Source file missing | Re-import the photo |
| `API_ERROR` | OpenAI API failed | Check API key and credits |
| `WRITE_ERROR` | Can't save processed file | Check disk space/permissions |
| `QUEUE_FULL` | Processing queue full | Wait for current batch |

## Configuration Files

### electron-store (~/Library/Application Support/fotoflip/config.json)
```json
{
  "openaiApiKey": "sk-...",
  "outputDir": "/Users/name/fotoflip/processed",
  "addTopText": false,
  "bottomText": "flippi.ai ♻️"
}
```

### Winston Logs (~/Library/Application Support/fotoflip/logs/)
- `combined.log` - All application logs
- `error.log` - Error logs only

## Performance Limits

- **Max concurrent processing**: 3 photos
- **Max image size**: 20MB (configurable)
- **Retry attempts**: 3 with exponential backoff
- **Queue size**: Unlimited (limited by memory)
- **Output format**: JPEG at 90% quality