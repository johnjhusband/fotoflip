# CLAUDE.md - Whatnot Video Creator

## Overview
Automated tool for creating 30-second branded videos for Whatnot shows. Randomly selects 30 photos and creates a fast-paced vertical video with branding.

## Architecture

```
/movie/
├── create-whatnot-video.py     # Main automation script
├── create-video-fast.py        # Fast video generation (1s/photo)
├── create-video-python.py      # Original 2s/photo version
├── start-video-creator.html    # GUI launcher
├── MOVIE824/                   # Example project folder
│   └── *.png                   # Selected photos
│   └── movie824_fast.mp4       # Generated video
└── movie_YYYYMMDD_HHMM/       # Auto-created project folders
```

## How It Works

### 1. Photo Selection
- User selects source:
  - OLD PROCESSED photos
  - Recently processed photos
  - Autoflip completed
  - Custom path
- Script randomly selects 30 photos
- Creates timestamped project folder
- Copies selected photos

### 2. Video Generation
- Uses OpenCV (cv2) and PIL
- 1080x1920 vertical format (9:16)
- 1 second per photo (30s total)
- Black letterbox for non-square photos
- "Boca Belle • flippi.ai" branding overlay

### 3. Output
- MP4 format optimized for Whatnot
- ~20MB file size
- Located in project folder
- Ready for immediate upload

## Usage

### Method 1: Command Line
```bash
cd /Users/flippi/Desktop/fotoflip/movie
python3 create-whatnot-video.py
```

### Method 2: GUI Launcher
```bash
open /Users/flippi/Desktop/fotoflip/movie/start-video-creator.html
```

### Method 3: Direct Creation
For manual photo selection:
```bash
# Copy photos to a folder
# Then run:
cd /path/to/photos
python3 /Users/flippi/Desktop/fotoflip/movie/create-video-fast.py
```

## Features

### Auto-Selection Logic
- Randomly picks from available photos
- Ensures variety across batches
- No duplicates within single video
- Handles any number of source photos

### Branding
- Text: "Boca Belle • flippi.ai"
- Position: Bottom center
- Style: White text on semi-transparent black
- Font: Helvetica (fallback to default)

### Performance
- ~30 seconds to generate video
- No external dependencies (ffmpeg not required)
- Pure Python implementation
- Efficient memory usage

## Configuration

### Change Source Directories
Edit `SOURCE_OPTIONS` in create-whatnot-video.py:
```python
SOURCE_OPTIONS = {
    '1': {
        'path': '/Users/flippi/Desktop/fotoflip/OLD PROCESSED',
        'name': 'Old Processed Photos'
    },
    # Add more sources...
}
```

### Adjust Video Settings
In create-video-fast.py:
```python
fps = 30                    # Frames per second
duration_per_image = 1      # Seconds per photo
video_width = 1080         # Width in pixels
video_height = 1920        # Height in pixels
```

### Music Support
Uncomment music section in scripts:
1. Add .mp3 file to project folder
2. Requires ffmpeg installation
3. Auto-mixes at 25% volume

## Troubleshooting

### "No photos found"
- Check source directory path
- Ensure photos are .png, .jpg, or .jpeg
- Verify read permissions

### Video won't play
- Ensure 30 photos selected
- Check disk space
- Try different video player

### Branding not visible
- Font may be missing
- Try increasing font size
- Check text position values

## Project Structure Example

```
movie_20250827_1430/
├── 000_IMG_8205_processed.png
├── 001_IMG_8212_processed.png
├── ... (27 more photos)
├── 029_IMG_8381_processed.png
└── movie_fast.mp4          # Final video
```

## Technical Details

### Dependencies
- Python 3.x
- OpenCV (cv2): `pip3 install opencv-python`
- Pillow (PIL): `pip3 install pillow`
- NumPy: Installed with OpenCV

### Video Codec
- MP4 container
- mp4v codec
- 30 fps
- No audio track (unless added)

### Memory Usage
- Processes one frame at a time
- ~100MB peak memory usage
- No full video buffering

## Future Enhancements
- [ ] Transition effects between photos
- [ ] Multiple aspect ratio support
- [ ] Batch video creation
- [ ] Auto-upload to Whatnot
- [ ] Custom branding templates
- [ ] Analytics on which photos perform best

## Known Issues
- Font rendering varies by system
- Large photos (>10MB) may slow processing
- Some video players show first frame as thumbnail

## Tips for Best Results
1. Use processed photos (already beautified)
2. Mix variety of products in each video
3. Create fresh videos for each show
4. Test on phone before uploading
5. Keep under 25MB for smooth upload