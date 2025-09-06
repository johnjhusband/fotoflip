#!/usr/bin/env python3
"""
Automated Whatnot Video Creator
Randomly selects 30 photos and creates a branded 30-second video
"""

import os
import sys
import random
import shutil
from datetime import datetime
from pathlib import Path

# Import the fast video creator
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
# Import the function from the other script
exec(open('create-video-fast.py').read())

def select_random_photos(source_dir, num_photos=30):
    """
    Select random photos from source directory
    """
    # Define source directory - can be changed based on user preference
    if not os.path.exists(source_dir):
        print(f"❌ Source directory not found: {source_dir}")
        return None
    
    # Find all processed photos
    photo_extensions = ['.png', '.jpg', '.jpeg']
    all_photos = []
    
    for ext in photo_extensions:
        all_photos.extend(Path(source_dir).glob(f'*{ext}'))
    
    if len(all_photos) == 0:
        print(f"❌ No photos found in {source_dir}")
        return None
    
    print(f"📸 Found {len(all_photos)} photos in source directory")
    
    # Select random photos
    selected_count = min(num_photos, len(all_photos))
    selected_photos = random.sample(all_photos, selected_count)
    
    return selected_photos

def create_video_project():
    """
    Main function to create a new video project
    """
    print("\n🎬 WHATNOT VIDEO CREATOR")
    print("========================\n")
    
    # Configuration
    SOURCE_OPTIONS = {
        '1': {
            'path': '/Users/flippi/Desktop/fotoflip/OLD PROCESSED',
            'name': 'Old Processed Photos'
        },
        '2': {
            'path': '/Users/flippi/Desktop/fotoflip/processed',
            'name': 'Recently Processed Photos'
        },
        '3': {
            'path': '/Users/flippi/Desktop/autoflip/completed',
            'name': 'Autoflip Completed Photos'
        }
    }
    
    # Ask user for source
    print("Select photo source:")
    for key, value in SOURCE_OPTIONS.items():
        print(f"  {key}. {value['name']}")
    print("  4. Custom path")
    
    choice = input("\nYour choice (1-4): ").strip()
    
    if choice in SOURCE_OPTIONS:
        source_dir = SOURCE_OPTIONS[choice]['path']
    elif choice == '4':
        source_dir = input("Enter custom path: ").strip()
    else:
        print("❌ Invalid choice")
        return
    
    # Create new project folder with timestamp
    timestamp = datetime.now().strftime("%Y%m%d_%H%M")
    project_name = f"movie_{timestamp}"
    project_dir = os.path.join(os.path.dirname(__file__), project_name)
    
    print(f"\n📁 Creating project: {project_name}")
    os.makedirs(project_dir, exist_ok=True)
    
    # Select random photos
    print("\n🎲 Selecting 30 random photos...")
    selected_photos = select_random_photos(source_dir, 30)
    
    if not selected_photos:
        shutil.rmtree(project_dir)
        return
    
    # Copy selected photos to project folder
    print(f"📋 Copying {len(selected_photos)} photos to project folder...")
    for i, photo in enumerate(selected_photos):
        dest = os.path.join(project_dir, f"{i:03d}_{photo.name}")
        shutil.copy2(photo, dest)
        if (i + 1) % 10 == 0:
            print(f"   Copied {i + 1}/{len(selected_photos)}...")
    
    print(f"✅ Photos copied to {project_dir}")
    
    # Change to project directory and create video
    original_dir = os.getcwd()
    try:
        os.chdir(project_dir)
        print("\n🎬 Creating video...")
        create_whatnot_video()
        
        # Find the created video
        video_files = list(Path('.').glob('*.mp4'))
        if video_files:
            video_name = video_files[0].name
            print(f"\n✅ VIDEO CREATED SUCCESSFULLY!")
            print(f"📹 Location: {os.path.join(project_dir, video_name)}")
            print(f"📱 Ready for Whatnot upload!")
            
            # Option to open the folder
            if sys.platform == "darwin":  # macOS
                open_folder = input("\nOpen folder in Finder? (y/n): ").strip().lower()
                if open_folder == 'y':
                    os.system(f'open "{project_dir}"')
        
    finally:
        os.chdir(original_dir)

def main():
    """
    Entry point with menu
    """
    while True:
        print("\n🎬 WHATNOT VIDEO AUTOMATION")
        print("===========================")
        print("1. Create new 30-second video (auto-select 30 photos)")
        print("2. View recent videos")
        print("3. Exit")
        
        choice = input("\nYour choice: ").strip()
        
        if choice == '1':
            create_video_project()
        elif choice == '2':
            movie_dir = os.path.dirname(__file__)
            projects = sorted([d for d in os.listdir(movie_dir) 
                             if d.startswith('movie_') and os.path.isdir(os.path.join(movie_dir, d))])
            if projects:
                print("\n📹 Recent video projects:")
                for project in projects[-10:]:  # Show last 10
                    project_path = os.path.join(movie_dir, project)
                    videos = list(Path(project_path).glob('*.mp4'))
                    if videos:
                        print(f"  - {project}: {videos[0].name}")
            else:
                print("\n  No video projects found")
        elif choice == '3':
            print("\n👋 Goodbye!")
            break
        else:
            print("❌ Invalid choice")

if __name__ == "__main__":
    main()