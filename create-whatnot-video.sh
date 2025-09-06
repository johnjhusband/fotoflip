#!/bin/bash

# Whatnot 30-second branded video creator
# Usage: ./create-whatnot-video.sh

cd "/Users/flippi/Desktop/fotoflip/OLD PROCESSED/MOVIE824"

echo "🎬 Creating 30s Whatnot video..."

# 1) Pick 15 random JPG/PNG (2s each = 30s)
echo "📸 Selecting 15 random images..."
ls -1 *.jpg *.jpeg *.png 2>/dev/null | sort -R | head -n 15 \
| awk '{printf "file '"'"'%s'"'"'\n" , $0; print "duration 2"}' > files.txt

if [ ! -s files.txt ]; then
    echo "❌ No images found in movie824 folder!"
    exit 1
fi

IMAGE_COUNT=$(grep -c "^file" files.txt)
echo "✅ Found $IMAGE_COUNT images"

# 2) Build vertical 1080x1920 base video
echo "🔨 Creating base video (1080x1920 vertical)..."
ffmpeg -y -f concat -safe 0 -i files.txt \
-vf "scale=1080:1920:force_original_aspect_ratio=decrease,\
pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black,format=yuv420p" \
-r 30 -loglevel error -stats base.mp4

# 3) Add branding (logo optional)
echo "✨ Adding branding..."
LOGO=~/Desktop/fotoflip/logo.png
if [ -f "$LOGO" ]; then
  echo "   - Adding logo and text"
  ffmpeg -y -i base.mp4 -i "$LOGO" -filter_complex \
  "[1]scale=200:-1[lg];[0][lg]overlay=20:20,drawtext=fontfile=/System/Library/Fonts/Supplemental/Arial.ttf:\
text='Boca Belle  •  flippi.ai':fontsize=46:fontcolor=white:box=1:boxcolor=black@0.35:boxborderw=12:x=40:y=h-120" \
  -movflags +faststart -loglevel error -stats movie824_branded.mp4
else
  echo "   - Adding text only (no logo found)"
  ffmpeg -y -i base.mp4 -vf "drawtext=fontfile=/System/Library/Fonts/Supplemental/Arial.ttf:\
text='Boca Belle  •  flippi.ai':fontsize=46:fontcolor=white:box=1:boxcolor=black@0.35:boxborderw=12:x=40:y=h-120" \
  -movflags +faststart -loglevel error -stats movie824_branded.mp4
fi

# Clean up
rm -f base.mp4 files.txt

echo "✅ Video created: movie824_branded.mp4"
echo "📱 Ready for Whatnot upload!"

# Show video info
if command -v ffprobe &> /dev/null; then
    DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 movie824_branded.mp4 | cut -d. -f1)
    SIZE=$(ls -lh movie824_branded.mp4 | awk '{print $5}')
    echo "   Duration: ${DURATION}s | Size: $SIZE | Format: 1080x1920 MP4"
fi