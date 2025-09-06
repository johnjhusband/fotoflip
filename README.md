# fotoflip

A macOS desktop application for batch photo processing with automatic branding. Built for local-only operation with no cloud dependencies (except OpenAI API for background removal).

## Architecture

### Technology Stack
- **Framework**: Electron 28.0.0 (Cross-platform desktop apps with web technologies)
- **Language**: JavaScript/Node.js
- **Database**: SQLite3 (Local file-based database)
- **Image Processing**: Sharp.js (High-performance image manipulation)
- **AI Integration**: OpenAI API (GPT-4 Vision + DALL-E 3 for photo enhancement)
- **Process Management**: Custom SimpleQueue (Concurrent task processing)
- **Logging**: Winston (File-based logging)
- **Storage**: electron-store (Settings persistence)

### Architectural Pattern
**Main-Renderer Process Architecture** (Electron's security model)
- Main process handles system operations, file access, database
- Renderer process handles UI, isolated from system
- IPC (Inter-Process Communication) bridge for secure communication
- Context isolation enabled for security

### Key Design Decisions
1. **Local-First**: All data stored locally, no cloud sync
2. **Queue-Based Processing**: Handles large batches without blocking UI
3. **Offline Resilient**: Works without internet (except AI features)
4. **Auto-Retry**: Failed operations retry with exponential backoff
5. **Native Integration**: Direct access to macOS Photos library

## Features

- ✅ Drag & drop photo import
- ✅ macOS Photos library integration  
- ✅ Batch processing queue (3 concurrent)
- ✅ SQLite database for photo tracking
- ✅ Automatic image processing:
  - AI-powered photo enhancement using GPT-4 Vision + DALL-E 3
  - Professional e-commerce style product photography
  - Resize to 1024×1024 square
  - Center with white background
  - Add "flippi.ai ♻️" watermark (bottom-right)
  - Optional "RESCUED" header
- ✅ Export to `~/Desktop/fotoflip/processed/`
- ✅ Retry failed operations (3 attempts)
- ✅ Comprehensive logging with Winston
- ✅ OpenAI integration for photo processing

## Installation

```bash
# Clone or navigate to fotoflip directory
cd ~/fotoflip

# Install dependencies
npm install

# Start the application
npm start
```

## Usage

1. **Launch fotoflip** - Run `npm start` or double-click the built app
2. **Add Photos** - Drag & drop or click "browse" to select photos
3. **Configure** (Optional) - Click ⚙️ to set OpenAI API key and preferences
4. **Process** - Click "Process Photos" button
5. **Find Results** - Processed images saved to `~/fotoflip/processed/`

## Configuration

Access settings via the ⚙️ button:
- **OpenAI API Key**: For background removal (optional)
- **Output Directory**: Where processed photos are saved
- **Add Top Text**: Enable "RESCUE/D" header
- **Bottom Text**: Customize watermark (default: "flippi.ai ♻️")

## Development

```bash
# Run in development mode with DevTools
npm run dev

# Build for macOS
npm run dist
```

## Logging

fotoflip uses **Winston** for comprehensive logging to help track operations and debug issues.

### Log Files Location
- **macOS**: `~/Library/Application Support/fotoflip/logs/`
- **combined.log**: All application activity
- **error.log**: Error messages only

### Log Features
- **Automatic rotation**: Logs rotate when they reach 5MB
- **JSON format**: Structured logs for easy parsing
- **Timestamps**: Every log entry includes precise timing
- **Error stack traces**: Full error details for debugging
- **Console output**: Colorized logs in development mode

### What Gets Logged
- App startup/shutdown
- Photo import operations
- Processing status for each photo
- OpenAI API calls and responses
- Error details with stack traces
- File save operations

### Viewing Logs
```bash
# View recent logs
tail -f ~/Library/Application\ Support/fotoflip/logs/combined.log

# View errors only
tail -f ~/Library/Application\ Support/fotoflip/logs/error.log

# Search for specific operations
grep "Processing photo" ~/Library/Application\ Support/fotoflip/logs/combined.log
```

## File Structure

```
fotoflip/
├── main.js              # Electron main process
├── preload.js           # Secure IPC bridge
├── renderer.js          # UI logic
├── index.html           # Main window
├── styles.css           # Dark theme styling
├── package.json         # Dependencies & scripts
├── src/
│   ├── database.js      # SQLite schema & setup
│   ├── processor.js     # Photo processing engine
│   ├── logger.js        # Winston logging config
│   ├── simple-queue.js  # Custom queue implementation
│   └── db-wrapper.js    # Promise-based SQLite wrapper
├── assets/
│   └── icon.png         # App icon
├── docs/
│   └── ARCHITECTURE.md  # Detailed architecture
└── README.md            # This file
```

## Requirements

- macOS 13+ (Apple Silicon optimized)
- Node.js 18+
- OpenAI API key (optional, for background removal)

## License

MIT