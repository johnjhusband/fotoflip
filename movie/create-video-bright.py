#!/usr/bin/env python3
"""
Create a BRIGHT 30-second Whatnot video from selected photos
Adds brightness and contrast enhancement for better video appearance
"""

import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageEnhance

def create_bright_whatnot_video():
    # Settings
    photo_dir = "/Users/flippi/Desktop/fotoflip/OLD PROCESSED/MOVIE824"
    output_path = os.path.join(photo_dir, "movie831_bright.mp4")
    
    # Video settings
    fps = 30
    duration_per_image = 1  # 1 second per image
    video_width = 1080
    video_height = 1920
    
    # Brightness settings
    BRIGHTNESS_BOOST = 1.3  # 30% brighter
    CONTRAST_BOOST = 1.1    # 10% more contrast
    
    # Get all images in order
    all_images = sorted([f for f in os.listdir(photo_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg'))])
    
    if not all_images:
        print("❌ No images found!")
        return
    
    # Take first 30 images
    selected_images = all_images[:30]
    print(f"✅ Selected {len(selected_images)} images with brightness boost")
    
    # Create video writer
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    video_writer = cv2.VideoWriter(output_path, fourcc, fps, (video_width, video_height))
    
    print("🎬 Creating BRIGHT video...")
    print(f"   🔆 Brightness: +{int((BRIGHTNESS_BOOST-1)*100)}%")
    print(f"   🎨 Contrast: +{int((CONTRAST_BOOST-1)*100)}%")
    
    for idx, image_file in enumerate(selected_images):
        if idx % 5 == 0:
            print(f"Processing image {idx + 1}/{len(selected_images)}...")
        
        # Load image
        img_path = os.path.join(photo_dir, image_file)
        img = Image.open(img_path).convert('RGB')
        
        # APPLY BRIGHTNESS BOOST
        enhancer = ImageEnhance.Brightness(img)
        img = enhancer.enhance(BRIGHTNESS_BOOST)
        
        # APPLY CONTRAST BOOST
        enhancer = ImageEnhance.Contrast(img)
        img = enhancer.enhance(CONTRAST_BOOST)
        
        # Calculate dimensions to fit video frame
        img_ratio = img.width / img.height
        video_ratio = video_width / video_height
        
        if img_ratio > video_ratio:
            # Image is wider - fit by width
            new_width = video_width
            new_height = int(video_width / img_ratio)
        else:
            # Image is taller - fit by height
            new_height = video_height
            new_width = int(video_height * img_ratio)
        
        # Resize image
        img_resized = img.resize((new_width, new_height), Image.Resampling.LANCZOS)
        
        # Create frame with black background
        frame = Image.new('RGB', (video_width, video_height), 'black')
        
        # Center the image
        x_offset = (video_width - new_width) // 2
        y_offset = (video_height - new_height) // 2
        frame.paste(img_resized, (x_offset, y_offset))
        
        # Add branding overlay with higher contrast
        draw = ImageDraw.Draw(frame)
        text = "Boca Belle • flippi.ai"
        
        # Try to use a nice font
        try:
            font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 48)
        except:
            font = ImageFont.load_default()
        
        # Get text size
        bbox = draw.textbbox((0, 0), text, font=font)
        text_width = bbox[2] - bbox[0]
        text_height = bbox[3] - bbox[1]
        
        # Position at bottom center with extra contrast background
        text_x = (video_width - text_width) // 2
        text_y = video_height - text_height - 60
        
        # Add strong semi-transparent background for text (darker for better contrast)
        padding = 20
        draw.rectangle(
            [text_x - padding, text_y - padding, 
             text_x + text_width + padding, text_y + text_height + padding],
            fill=(0, 0, 0, 200)  # Darker background
        )
        
        # Draw white text
        draw.text((text_x, text_y), text, fill='white', font=font)
        
        # Convert to OpenCV format
        frame_cv = cv2.cvtColor(np.array(frame), cv2.COLOR_RGB2BGR)
        
        # Write frame for the duration
        frames_to_write = int(fps * duration_per_image)
        for _ in range(frames_to_write):
            video_writer.write(frame_cv)
    
    # Release video writer
    video_writer.release()
    cv2.destroyAllWindows()
    
    # Get file size
    file_size = os.path.getsize(output_path) / (1024 * 1024)  # MB
    
    print("\n✅ BRIGHT video created: " + output_path)
    print(f"📱 Ready for Whatnot upload!")
    print(f"   Duration: {len(selected_images)}s | Images: {len(selected_images)} | Size: {file_size:.1f}MB")
    print(f"   🔆 Brightness boosted for better video appearance!")

if __name__ == "__main__":
    create_bright_whatnot_video()