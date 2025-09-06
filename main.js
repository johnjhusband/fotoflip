const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs').promises;
const sqlite3 = require('sqlite3').verbose();
const Store = require('electron-store');
const { setupDatabase } = require('./src/database');
const { PhotoProcessor } = require('./src/processor');
const { DatabaseWrapper } = require('./src/db-wrapper');
const logger = require('./src/logger');

// Load environment variables
require('dotenv').config();

const store = new Store();

// Debug: Check if env loaded
console.log('ENV OUTPUT_BG_COLOR:', process.env.OUTPUT_BG_COLOR);

// Set output background color from env to store
if (process.env.OUTPUT_BG_COLOR) {
  store.set('outputBgColor', process.env.OUTPUT_BG_COLOR);
  console.log('Set output background color in store:', process.env.OUTPUT_BG_COLOR);
} else {
  // Fallback: Set it directly if env not loading
  store.set('outputBgColor', '#FAF6F1');
  console.log('ENV not loaded, setting fallback color: #FAF6F1');
}
const isDev = process.argv.includes('--dev');

let mainWindow;
let db;
let processor;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    titleBarStyle: 'hiddenInset',
    vibrancy: 'sidebar',
    visualEffectState: 'active'
  });

  mainWindow.loadFile('index.html');

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  createMenu();
}

function createMenu() {
  const template = [
    {
      label: 'fotoflip',
      submenu: [
        { label: 'About fotoflip', role: 'about' },
        { type: 'separator' },
        { label: 'Preferences...', accelerator: 'Cmd+,', click: () => {
          mainWindow.webContents.send('open-preferences');
        }},
        { type: 'separator' },
        { label: 'Quit', accelerator: 'Cmd+Q', role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'Cmd+Z', role: 'undo' },
        { label: 'Redo', accelerator: 'Shift+Cmd+Z', role: 'redo' },
        { type: 'separator' },
        { label: 'Cut', accelerator: 'Cmd+X', role: 'cut' },
        { label: 'Copy', accelerator: 'Cmd+C', role: 'copy' },
        { label: 'Paste', accelerator: 'Cmd+V', role: 'paste' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { label: 'Reload', accelerator: 'Cmd+R', role: 'reload' },
        { label: 'Toggle Developer Tools', accelerator: 'Cmd+Option+I', role: 'toggleDevTools' }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

app.whenReady().then(async () => {
  logger.info('fotoflip starting...');
  
  // Initialize database
  const dbPath = path.join(app.getPath('userData'), 'fotoflip.db');
  const sqliteDb = new sqlite3.Database(dbPath);
  db = new DatabaseWrapper(sqliteDb);
  
  await setupDatabase(db);
  
  // Initialize processor
  processor = new PhotoProcessor(db, store);
  setupProcessorListeners();
  
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', async () => {
  if (db) {
    await db.close();
  }
});

// IPC Handlers
ipcMain.handle('select-photos', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'] }
    ]
  });
  
  if (!result.canceled) {
    return result.filePaths;
  }
  return [];
});

ipcMain.handle('import-photos', async (event, filePaths) => {
  try {
    const photos = [];
    for (const filePath of filePaths) {
      const stats = await fs.stat(filePath);
      const photo = {
        path: filePath,
        name: path.basename(filePath),
        size: stats.size,
        status: 'pending',
        created_at: new Date().toISOString()
      };
      
      // Add to database
      const result = await db.run(`
        INSERT INTO photos (path, name, size, status, created_at)
        VALUES (?, ?, ?, ?, ?)
      `, [photo.path, photo.name, photo.size, photo.status, photo.created_at]);
      
      photo.id = result.lastID;
      photos.push(photo);
    }
    
    logger.info(`Imported ${photos.length} photos`);
    return photos;
  } catch (error) {
    logger.error('Error importing photos:', error);
    throw error;
  }
});

ipcMain.handle('process-photos', async (event, photoIds) => {
  try {
    await processor.processPhotos(photoIds);
    return { success: true };
  } catch (error) {
    logger.error('Error processing photos:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-photos', async () => {
  try {
    return await db.all('SELECT * FROM photos ORDER BY created_at DESC');
  } catch (error) {
    logger.error('Error getting photos:', error);
    return [];
  }
});

ipcMain.handle('get-settings', async () => {
  return {
    apiKey: store.get('openaiApiKey', ''),
    outputDir: store.get('outputDir', path.join(app.getPath('home'), 'fotoflip', 'processed')),
    watermarkStyle: store.get('watermarkStyle', 'flippi'),
    bottomText: store.get('bottomText', 'flippi.ai'),
    addTopText: store.get('addTopText', false),
    topTextValue: store.get('topTextValue', 'RESCUED')
  };
});

ipcMain.handle('save-settings', async (event, settings) => {
  store.set('openaiApiKey', settings.apiKey);
  store.set('outputDir', settings.outputDir);
  store.set('watermarkStyle', settings.watermarkStyle);
  store.set('bottomText', settings.bottomText);
  store.set('addTopText', settings.addTopText);
  store.set('topTextValue', settings.topTextValue);
  
  // Update processor with new settings
  processor.updateSettings(settings);
  
  return { success: true };
});

ipcMain.handle('clear-queue', async () => {
  logger.info('Clear queue request received');
  try {
    // Delete all photos from the database to allow fresh imports
    const deleteResult = await db.run("DELETE FROM photos");
    logger.info('Database delete result:', deleteResult);
    processor.clearQueue();
    logger.info('Queue cleared successfully');
    return { success: true };
  } catch (error) {
    logger.error('Error clearing queue:', error);
    return { success: false, error: error.message };
  }
});

// Setup processor event listeners
function setupProcessorListeners() {
  if (!processor) return;
  
  processor.on('progress', (data) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('processing-progress', data);
    }
  });

  processor.on('photo-complete', (data) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('photo-complete', data);
    }
  });

  processor.on('photo-error', (data) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('photo-error', data);
    }
  });
}