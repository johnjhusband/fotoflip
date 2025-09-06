#!/usr/bin/env python3
"""
Create a 30-second Whatnot video with 30 photos (1 second each)
Includes background music support
"""

import os
import sys
import random
from PIL import Image, ImageDraw, ImageFont
import numpy as np
import subprocess

# Check if we need to install dependencies
try:
    import cv2
except ImportError:
    print("Installing required library: opencv-python...")
    os.system("pip3 install opencv-python pillow")
    import cv2

def create_whatnot_video():
    # Settings
    photo_dir = "/Users/flippi/Desktop/fotoflip/OLD PROCESSED/MOVIE824"
    output_path = os.path.join(photo_dir, "movie824_fast.mp4")
    temp_video = os.path.join(photo_dir, "temp_video.mp4")
    
    # Video settings
    fps = 30
    duration_per_image = 1  # 1 second per image
    video_width = 1080
    video_height = 1920
    
    # Get all images
    all_images = [f for f in os.listdir(photo_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg'))]
    
    if not all_images:
        print("❌ No images found in MOVIE824 folder!")
        return
    
    # Select 30 images (or all if less than 30)
    num_images = min(30, len(all_images))
    selected_images = random.sample(all_images, num_images)
    print(f"✅ Selected {len(selected_images)} images (1 second each)")
    
    # Create video writer
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    video_writer = cv2.VideoWriter(temp_video, fourcc, fps, (video_width, video_height))
    
    print("🎬 Creating fast-paced video...")
    
    for idx, image_file in enumerate(selected_images):
        if (idx + 1) % 5 == 0:
            print(f"Processing image {idx + 1}/{len(selected_images)}...")
        
        # Load and resize image
        img_path = os.path.join(photo_dir, image_file)
        img = Image.open(img_path)
        
        # APPLY BRIGHTNESS AND CONTRAST BOOST
        from PIL import ImageEnhance
        # Brightness boost
        enhancer = ImageEnhance.Brightness(img)
        img = enhancer.enhance(1.3)  # 30% brighter
        # Contrast boost
        enhancer = ImageEnhance.Contrast(img)
        img = enhancer.enhance(1.1)  # 10% more contrast
        
        # Create a black background
        frame = Image.new('RGB', (video_width, video_height), color='black')
        
        # Calculate scaling to fit within frame while maintaining aspect ratio
        img_ratio = img.width / img.height
        frame_ratio = video_width / video_height
        
        if img_ratio > frame_ratio:
            # Image is wider
            new_width = video_width
            new_height = int(video_width / img_ratio)
        else:
            # Image is taller
            new_height = video_height
            new_width = int(video_height * img_ratio)
        
        # Resize image
        img_resized = img.resize((new_width, new_height), Image.Resampling.LANCZOS)
        
        # Center image on frame
        x = (video_width - new_width) // 2
        y = (video_height - new_height) // 2
        frame.paste(img_resized, (x, y))
        
        # Add text overlay
        draw = ImageDraw.Draw(frame)
        text = "Boca Belle  •  flippi.ai"
        
        # Try to use a nice font, fallback to default if not available
        try:
            font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 46)
        except:
            font = ImageFont.load_default()
        
        # Draw text with background
        text_x = 40
        text_y = video_height - 120
        
        # Get text bbox
        bbox = draw.textbbox((text_x, text_y), text, font=font)
        padding = 12
        
        # Draw semi-transparent background
        draw.rectangle(
            [bbox[0] - padding, bbox[1] - padding, bbox[2] + padding, bbox[3] + padding],
            fill=(0, 0, 0, 90)
        )
        
        # Draw text
        draw.text((text_x, text_y), text, fill='white', font=font)
        
        # Convert to OpenCV format
        frame_cv = cv2.cvtColor(np.array(frame), cv2.COLOR_RGB2BGR)
        
        # Write frames for duration
        frames_to_write = fps * duration_per_image
        for _ in range(frames_to_write):
            video_writer.write(frame_cv)
    
    # Release video writer
    video_writer.release()
    cv2.destroyAllWindows()
    
    print("✅ Video frames created")
    
    # Check for music files
    music_files = []
    music_extensions = ['.mp3', '.m4a', '.wav', '.aac']
    
    # Check in the MOVIE824 folder
    for file in os.listdir(photo_dir):
        if any(file.lower().endswith(ext) for ext in music_extensions):
            music_files.append(os.path.join(photo_dir, file))
    
    # Check in fotoflip/music folder
    music_dir = "/Users/flippi/Desktop/fotoflip/music"
    if os.path.exists(music_dir):
        for file in os.listdir(music_dir):
            if any(file.lower().endswith(ext) for ext in music_extensions):
                music_files.append(os.path.join(music_dir, file))
    
    if music_files:
        print(f"🎵 Found {len(music_files)} music file(s)")
        music_file = music_files[0]  # Use first music file found
        print(f"   Using: {os.path.basename(music_file)}")
        
        # Try to add music using ffmpeg if available
        try:
            # Check if ffmpeg exists
            result = subprocess.run(['which', 'ffmpeg'], capture_output=True, text=True)
            if result.returncode == 0:
                print("   Adding music with ffmpeg...")
                cmd = [
                    'ffmpeg', '-y',
                    '-i', temp_video,
                    '-i', music_file,
                    '-shortest',
                    '-c:v', 'copy',
                    '-c:a', 'aac',
                    '-filter_complex', '[1:a]volume=0.3[a]',
                    '-map', '0:v:0',
                    '-map', '[a]',
                    output_path
                ]
                subprocess.run(cmd, capture_output=True)
                os.remove(temp_video)
                print("   ✅ Music added!")
            else:
                # No ffmpeg, just rename temp to final
                os.rename(temp_video, output_path)
                print("   ⚠️  Music found but ffmpeg not available - created video without music")
        except:
            os.rename(temp_video, output_path)
            print("   ⚠️  Could not add music - created video without audio")
    else:
        # No music files found
        os.rename(temp_video, output_path)
        print("   ℹ️  No music files found - created silent video")
        print("   💡 Tip: Add an .mp3 file to MOVIE824 or create a 'music' folder")
    
    print(f"\n✅ Video created: {output_path}")
    print("📱 Ready for Whatnot upload!")
    
    # Show file info
    file_size = os.path.getsize(output_path) / (1024 * 1024)  # MB
    total_duration = len(selected_images) * duration_per_image
    print(f"   Duration: {total_duration}s | Images: {len(selected_images)} | Size: {file_size:.1f}MB")

if __name__ == "__main__":
    create_whatnot_video()