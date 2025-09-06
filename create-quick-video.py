#!/usr/bin/env python3
"""Quick script to create Whatnot video from processed photos"""
import os
import sys
import shutil
import random
from datetime import datetime

# Add movie directory to path
sys.path.append('/Users/flippi/Desktop/fotoflip/movie')

# Source directory with your processed photos
SOURCE_DIR = '/Users/flippi/Desktop/fotoflip/processed'

# Create project folder
timestamp = datetime.now().strftime('%Y%m%d_%H%M')
project_dir = f'/Users/flippi/Desktop/fotoflip/movie/movie_{timestamp}'
os.makedirs(project_dir, exist_ok=True)

print(f"✨ Creating Whatnot video from your processed photos...")
print(f"📁 Project folder: {project_dir}")

# Get all images
all_images = [f for f in os.listdir(SOURCE_DIR) if f.lower().endswith(('.png', '.jpg', '.jpeg'))]
print(f"📸 Found {len(all_images)} photos in processed folder")

# Select 30 random photos
selected = random.sample(all_images, min(30, len(all_images)))
print(f"🎬 Selected {len(selected)} photos for video")

# COPY selected photos (not move!)
print("📋 COPYING photos to video project folder...")
for i, img in enumerate(selected):
    src = os.path.join(SOURCE_DIR, img)
    dst = os.path.join(project_dir, f"{i:03d}_{img}")
    shutil.copy2(src, dst)  # This COPIES, doesn't move!

print("✅ Photos copied (originals still in processed folder)")

# Change to project directory
os.chdir(project_dir)

# Import and run video creator
from create_video_fast import create_whatnot_video
print("🎥 Creating video...")
create_whatnot_video()

print(f"\n✅ Video created: {project_dir}/movie_fast.mp4")
print("📂 Your original photos are still in: /Users/flippi/Desktop/fotoflip/processed")
print("🚀 Ready to upload to Whatnot!")