// DOM Elements
const dropZone = document.getElementById('dropZone');
const selectBtn = document.getElementById('selectBtn');
const photoGrid = document.getElementById('photoGrid');
const processBtn = document.getElementById('processBtn');
const photoCount = document.getElementById('photoCount');
const queueStatus = document.getElementById('queueStatus');
const settingsBtn = document.getElementById('settingsBtn');
const clearQueueBtn = document.getElementById('clearQueueBtn');
const settingsModal = document.getElementById('settingsModal');

// State
let photos = [];
let processing = false;

// Initialize
async function init() {
  await loadPhotos();
  setupEventListeners();
  setupProgressListeners();
}

// Event Listeners
function setupEventListeners() {
  // Drag and drop
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
  });

  dropZone.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    
    const files = Array.from(e.dataTransfer.files);
    const imagePaths = files
      .filter(file => /\.(jpg|jpeg|png|gif|webp|heic)$/i.test(file.name))
      .map(file => file.path);
    
    if (imagePaths.length > 0) {
      await importPhotos(imagePaths);
    }
  });

  // Select button
  selectBtn.addEventListener('click', async () => {
    const paths = await window.fotoflip.selectPhotos();
    if (paths.length > 0) {
      await importPhotos(paths);
    }
  });

  // Process button
  processBtn.addEventListener('click', async () => {
    if (processing || photos.length === 0) return;
    
    processing = true;
    processBtn.disabled = true;
    processBtn.textContent = 'Making your 📸 beautiful... ✨';
    
    const pendingPhotos = photos.filter(p => p.status === 'pending');
    const photoIds = pendingPhotos.map(p => p.id);
    
    const result = await window.fotoflip.processPhotos(photoIds);
    
    if (!result.success) {
      alert(`😔 Oops! Something went wrong: ${result.error}`);
      processing = false;
      updateUI();
    }
  });

  // Settings button
  settingsBtn.addEventListener('click', () => {
    showSettings();
  });

  // Clear queue button
  clearQueueBtn.addEventListener('click', async () => {
    if (confirm('📸 Ready to start over? This will clear all your 📸 so you can add new ones! 💕')) {
      try {
        const result = await window.fotoflip.clearQueue();
        console.log('Clear queue result:', result);
        if (result && result.success) {
          await loadPhotos();
        } else {
          console.error('Failed to clear queue:', result);
          alert('Failed to clear queue. Please try again.');
        }
      } catch (error) {
        console.error('Error clearing queue:', error);
        alert('Error clearing queue: ' + error.message);
      }
    }
  });

  // Settings modal
  document.getElementById('saveSettings').addEventListener('click', async () => {
    const settings = {
      apiKey: document.getElementById('apiKey').value,
      outputDir: document.getElementById('outputDir').value,
      watermarkStyle: document.getElementById('watermarkStyle').value,
      bottomText: document.getElementById('bottomText').value,
      addTopText: document.getElementById('addTopText').checked,
      topTextValue: document.getElementById('topTextValue').value
    };
    
    await window.fotoflip.saveSettings(settings);
    settingsModal.classList.remove('show');
  });

  document.getElementById('cancelSettings').addEventListener('click', () => {
    settingsModal.classList.remove('show');
  });

  // Watermark style change
  document.getElementById('watermarkStyle').addEventListener('change', (e) => {
    const bottomTextGroup = document.getElementById('bottomTextGroup');
    if (e.target.value === 'recueo') {
      bottomTextGroup.style.display = 'none';
    } else {
      bottomTextGroup.style.display = 'block';
    }
  });

  // Top text checkbox
  document.getElementById('addTopText').addEventListener('change', (e) => {
    const topTextGroup = document.getElementById('topTextGroup');
    topTextGroup.style.display = e.target.checked ? 'block' : 'none';
  });

  // Preferences shortcut
  window.fotoflip.onOpenPreferences(() => {
    showSettings();
  });
}

// Progress Listeners
function setupProgressListeners() {
  window.fotoflip.onProgress((data) => {
    queueStatus.textContent = `Working on 📸 ${data.processed} of ${data.total} 💕`;
  });

  window.fotoflip.onPhotoComplete((data) => {
    updatePhotoStatus(data.photoId, 'complete');
    checkProcessingComplete();
  });

  window.fotoflip.onPhotoError((data) => {
    updatePhotoStatus(data.photoId, 'error');
    checkProcessingComplete();
  });
}

// Photo Management
async function importPhotos(paths) {
  const newPhotos = await window.fotoflip.importPhotos(paths);
  photos = [...photos, ...newPhotos];
  renderPhotos();
  updateUI();
}

async function loadPhotos() {
  photos = await window.fotoflip.getPhotos();
  renderPhotos();
  updateUI();
}

function renderPhotos() {
  photoGrid.innerHTML = photos.map(photo => `
    <div class="photo-item" data-id="${photo.id}">
      <img src="file://${photo.path}" alt="${photo.name}" loading="lazy">
      <div class="photo-info">
        <div class="photo-name" title="${photo.name}">${photo.name}</div>
        <span class="photo-status status-${photo.status}">${getStatusText(photo.status)}</span>
      </div>
      ${photo.status === 'processing' ? '<div class="progress-overlay"><div class="progress-spinner"></div></div>' : ''}
    </div>
  `).join('');
}

function updatePhotoStatus(photoId, status) {
  const photo = photos.find(p => p.id === photoId);
  if (photo) {
    photo.status = status;
    renderPhotos();
    updateUI();
  }
}

function getStatusText(status) {
  const statusMap = {
    pending: 'Pending',
    processing: 'Processing',
    complete: 'Complete',
    error: 'Error',
    cancelled: 'Cancelled'
  };
  return statusMap[status] || status;
}

// UI Updates
function updateUI() {
  const pendingCount = photos.filter(p => p.status === 'pending').length;
  const totalCount = photos.length;
  
  photoCount.textContent = `${totalCount} 📸${totalCount !== 1 ? 's' : ''}`;
  processBtn.disabled = pendingCount === 0 || processing;
  
  if (!processing) {
    processBtn.textContent = pendingCount > 0 ? `Make ${pendingCount} 📸${pendingCount !== 1 ? 's' : ''} Beautiful! ✨` : 'Make 📸 Beautiful! ✨';
    queueStatus.textContent = '';
  }
}

function checkProcessingComplete() {
  const pendingOrProcessing = photos.filter(p => 
    p.status === 'pending' || p.status === 'processing'
  ).length;
  
  if (pendingOrProcessing === 0) {
    processing = false;
    updateUI();
  }
}

// Settings
async function showSettings() {
  const settings = await window.fotoflip.getSettings();
  
  document.getElementById('apiKey').value = settings.apiKey || '';
  document.getElementById('outputDir').value = settings.outputDir;
  document.getElementById('watermarkStyle').value = settings.watermarkStyle || 'flippi';
  document.getElementById('bottomText').value = settings.bottomText || 'flippi.ai';
  document.getElementById('addTopText').checked = settings.addTopText || false;
  // Set the dropdown value or default to RESCUED
  const topTextSelect = document.getElementById('topTextValue');
  if (settings.topTextValue && Array.from(topTextSelect.options).some(opt => opt.value === settings.topTextValue)) {
    topTextSelect.value = settings.topTextValue;
  } else {
    topTextSelect.value = 'RESCUED';
  }
  
  // Show/hide fields based on current settings
  const bottomTextGroup = document.getElementById('bottomTextGroup');
  const topTextGroup = document.getElementById('topTextGroup');
  
  bottomTextGroup.style.display = settings.watermarkStyle === 'recueo' ? 'none' : 'block';
  topTextGroup.style.display = settings.addTopText ? 'block' : 'none';
  
  settingsModal.classList.add('show');
}

// Initialize app
init();