#!/usr/bin/env python3
"""
Create a 30-second Whatnot video from selected photos
No ffmpeg required - uses Python libraries
"""

import os
import sys
import random
from PIL import Image, ImageDraw, ImageFont
import numpy as np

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
    output_path = os.path.join(photo_dir, "movie824_branded.mp4")
    
    # Video settings
    fps = 30
    duration_per_image = 2  # seconds
    video_width = 1080
    video_height = 1920
    
    # Get all images
    images = [f for f in os.listdir(photo_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg'))]
    
    if not images:
        print("❌ No images found in MOVIE824 folder!")
        return
    
    # Select 15 random images
    selected_images = random.sample(images, min(15, len(images)))
    print(f"✅ Selected {len(selected_images)} images")
    
    # Create video writer
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    video_writer = cv2.VideoWriter(output_path, fourcc, fps, (video_width, video_height))
    
    print("🎬 Creating video...")
    
    for idx, image_file in enumerate(selected_images):
        print(f"Processing image {idx + 1}/{len(selected_images)}...")
        
        # Load and resize image
        img_path = os.path.join(photo_dir, image_file)
        img = Image.open(img_path)
        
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
    
    print(f"✅ Video created: {output_path}")
    print("📱 Ready for Whatnot upload!")
    
    # Show file size
    file_size = os.path.getsize(output_path) / (1024 * 1024)  # MB
    print(f"   Duration: 30s | Size: {file_size:.1f}MB | Format: 1080x1920 MP4")

if __name__ == "__main__":
    create_whatnot_video()