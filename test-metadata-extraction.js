// Test metadata extraction without running full fotoflip
const fs = require('fs').promises;
const path = require('path');

async function testMetadataExtraction() {
  console.log('🧪 Testing metadata extraction...\n');
  
  try {
    // Look for a recent processed folder with metadata
    const processedDir = '/Users/flippi/Desktop/fotoflip/processed';
    const dirs = await fs.readdir(processedDir);
    
    // Find photo directories
    const photoDirs = dirs.filter(d => d.startsWith('photo_'));
    
    if (photoDirs.length === 0) {
      console.log('No photo directories found. Process a photo first.');
      return;
    }
    
    // Check last 3 directories for metadata
    const recentDirs = photoDirs.slice(-3);
    
    for (const dir of recentDirs) {
      const metadataPath = path.join(processedDir, dir, 'metadata.json');
      
      try {
        const metadata = await fs.readFile(metadataPath, 'utf8');
        console.log(`✅ Found metadata in ${dir}:`);
        console.log(JSON.parse(metadata));
        console.log('\n---\n');
      } catch (error) {
        console.log(`❌ No metadata in ${dir} (this is normal for older photos)`);
      }
    }
    
    console.log('💡 Process a new photo to see metadata extraction in action!');
    
  } catch (error) {
    console.error('Error:', error);
  }
}

testMetadataExtraction();