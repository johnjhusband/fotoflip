# fotoflip Architecture Documentation

## Overview

fotoflip is built using Electron's multi-process architecture with a clear separation between system operations (main process) and user interface (renderer process). This ensures security, performance, and maintainability.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                       fotoflip App                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────────┐         ┌─────────────────┐          │
│  │   Main Process  │   IPC   │ Renderer Process│          │
│  │                 │◄────────►│                 │          │
│  │  - File System  │         │  - User Interface│          │
│  │  - Database     │         │  - Photo Grid    │          │
│  │  - Processing   │         │  - Drag & Drop   │          │
│  │  - API Calls    │         │  - Settings UI   │          │
│  └────────┬────────┘         └─────────────────┘          │
│           │                                                 │
│           ▼                                                 │
│  ┌─────────────────────────────────────────────┐          │
│  │           Core Components                     │          │
│  ├─────────────────┬───────────────┬───────────┤          │
│  │   SQLite DB     │  Image Queue  │  Logger   │          │
│  │                 │               │           │          │
│  │ - Photos table  │ - p-queue     │ - Winston │          │
│  │ - Queue table   │ - Concurrency │ - Rotating│          │
│  │ - Settings      │ - Retry logic │   logs    │          │
│  └─────────────────┴───────────────┴───────────┘          │
│                                                             │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
                    ┌─────────────────┐
                    │ External APIs   │
                    │                 │
                    │ - OpenAI API    │
                    │ - File System   │
                    └─────────────────┘
```

## Core Architecture Components

### 1. Process Architecture

**Main Process (`main.js`)**
- Manages application lifecycle
- Handles file system operations
- Controls database access
- Manages window creation
- Processes images
- Makes API calls

**Renderer Process (`renderer.js` + `index.html`)**
- Renders the user interface
- Handles user interactions
- Displays photo grid
- Manages drag & drop
- Shows processing status

**Preload Script (`preload.js`)**
- Secure bridge between processes
- Exposes limited API to renderer
- Prevents direct system access
- Uses contextBridge API

### 2. Data Flow Architecture

```
User Action → Renderer → IPC → Main Process → Database/FileSystem
                ↑                    ↓
                └────── IPC ─────────┘
```

1. User drops photos or clicks browse
2. Renderer sends IPC message to main
3. Main process validates and imports photos
4. Database records created
5. Processing queue initiated
6. Sharp.js processes images
7. Results saved to filesystem
8. Status updates sent back to renderer

### 3. Database Schema

**Photos Table**
```sql
CREATE TABLE photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,          -- Original file path
  name TEXT NOT NULL,          -- File name
  size INTEGER,                -- File size in bytes
  status TEXT DEFAULT 'pending', -- pending|processing|complete|error
  error_message TEXT,          -- Error details if failed
  processed_path TEXT,         -- Output file path
  created_at TEXT,             -- Import timestamp
  processed_at TEXT,           -- Completion timestamp
  metadata TEXT                -- JSON metadata
);
```

**Processing Queue Table**
```sql
CREATE TABLE processing_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  photo_id INTEGER NOT NULL,
  priority INTEGER DEFAULT 0,
  retry_count INTEGER DEFAULT 0,
  created_at TEXT,
  FOREIGN KEY (photo_id) REFERENCES photos(id)
);
```

### 4. Image Processing Pipeline

```
Input Photo
    ↓
[Queue Manager] ← Retry on failure (3x)
    ↓
[Background Removal] (Optional - OpenAI API)
    ↓
[Image Processor - Sharp.js]
    ├── Resize to 1024×1024
    ├── Center on white background
    ├── Add bottom watermark
    └── Add top text (optional)
    ↓
[File Writer]
    ↓
Output: ~/fotoflip/processed/[name]_processed_[timestamp].jpg
```

### 5. Component Responsibilities

**PhotoProcessor Class** (`src/processor.js`)
- Manages processing queue
- Handles image transformations
- Integrates with OpenAI API
- Implements retry logic
- Emits progress events

**Database Module** (`src/database.js`)
- Initializes SQLite schema
- Creates required tables
- Sets up indices
- Handles migrations

**Logger Module** (`src/logger.js`)
- Winston configuration
- Rotating log files
- Error tracking
- Debug information

### 6. Security Architecture

1. **Context Isolation**: Renderer can't access Node.js APIs directly
2. **IPC Validation**: All IPC messages validated in main process
3. **Path Sanitization**: File paths validated before access
4. **API Key Storage**: Stored in electron-store (encrypted on macOS)
5. **No Network Access**: Except OpenAI API calls

### 7. Performance Optimizations

1. **Concurrent Processing**: p-queue with concurrency of 3
2. **Lazy Loading**: Photos loaded on demand in UI
3. **Image Optimization**: Sharp.js for efficient processing
4. **Database Indices**: Fast queries on status and priority
5. **Debounced Updates**: UI updates batched

### 8. Error Handling Strategy

```
Try Operation
    ↓
Success? → Complete
    ↓ No
Log Error
    ↓
Retry Count < 3? → Wait (exponential backoff) → Retry
    ↓ No
Mark as Failed → Notify User
```

### 9. Storage Locations

- **Application Data**: `~/Library/Application Support/fotoflip/`
  - `photoflip.db` - SQLite database
  - `config.json` - electron-store settings
- **Logs**: `~/Library/Application Support/fotoflip/logs/`
  - `combined.log` - All logs
  - `error.log` - Errors only
- **Processed Photos**: `~/fotoflip/processed/` (configurable)

### 10. Build & Distribution

**Development**:
```bash
npm start    # Run locally
npm run dev  # Run with DevTools
```

**Production Build**:
```bash
npm run dist # Creates fotoflip.app in dist/
```

**Build Configuration** (electron-builder):
- Target: macOS (Universal - Intel + Apple Silicon)
- Code signing: Required for distribution
- Auto-update: Not implemented
- Package format: .app bundle

## Design Principles

1. **Offline-First**: Core features work without internet
2. **User Privacy**: No data leaves the device (except OpenAI API)
3. **Fault Tolerant**: Graceful handling of errors
4. **Performance**: Non-blocking UI during processing
5. **Simplicity**: Minimal configuration required