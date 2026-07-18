#!/usr/bin/env python3
"""
UMA Flowers & Decoration - Static API Generator
Generates static JSON databases to replace Flask dynamic endpoints.
"""

import os
import json

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
API_DIR = os.path.join(BASE_DIR, 'api')
GALLERY_API_DIR = os.path.join(API_DIR, 'gallery')

GALLERY_FOLDERS = {
    'bouquet': {
        'path': os.path.join(BASE_DIR, 'bouquet'),
        'name': 'Bouquets',
        'description': 'Handcrafted flower bouquets for every occasion'
    },
    'decoration': {
        'path': os.path.join(BASE_DIR, 'decoration'),
        'name': 'Decorations',
        'description': 'Stunning floral decorations for events & celebrations',
        'subcategories': {
            '1.stage decoration': 'Stage Decoration',
            '2.Baby Shower Decoration': 'Baby Shower Decoration',
            '3.Home Decoration': 'Home Decoration',
            '4.Vehicle Flower Decoration': 'Vehicle Flower Decoration',
            '5.Corporate Event Flower Decoration': 'Corporate Event Decoration'
        }
    },
    'malai': {
        'path': os.path.join(BASE_DIR, 'malai'),
        'name': 'Malai & Garlands',
        'description': 'Traditional garlands & floral accessories',
        'subcategories': {
            '1.wedding malai': 'Wedding Malai',
            '2.vaasakal malai': 'Vaasakal Malai',
            '3.samy malai': 'Samy Malai',
            '4.artificial malai': 'Artificial Malai',
            '5.veni': 'Veni',
            '6.jadai': 'Jadai'
        }
    }
}

SUPPORTED_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif', '.heic'}


def get_images_from_folder(folder_path):
    """Recursively get all image files from a folder."""
    images = []
    if not os.path.exists(folder_path):
        return images
    
    for root, dirs, files in os.walk(folder_path):
        for file in sorted(files):
            ext = os.path.splitext(file)[1].lower()
            if ext in SUPPORTED_EXTENSIONS:
                # Get relative path from the gallery base
                rel_path = os.path.relpath(os.path.join(root, file), BASE_DIR)
                images.append({
                    'filename': file,
                    'path': rel_path.replace('\\', '/'),
                    'subfolder': os.path.relpath(root, folder_path).replace('\\', '/')
                })
    
    return images


def main():
    print("🌸 Generating Static Gallery API Data...")
    
    # Ensure api directories exist
    os.makedirs(GALLERY_API_DIR, exist_ok=True)
    
    categories = []
    
    # Generate individual category data
    for category_id, config in GALLERY_FOLDERS.items():
        folder_path = config['path']
        print(f"Processing category '{category_id}' in {folder_path}...")
        
        # Calculate totals for categories.json
        total_images = len(get_images_from_folder(folder_path))
        categories.append({
            'id': category_id,
            'name': config['name'],
            'description': config['description'],
            'totalImages': total_images,
            'hasSubcategories': 'subcategories' in config
        })
        
        # Build detailed category payload
        subcategories = config.get('subcategories', {})
        category_payload = {
            'name': config['name'],
            'description': config['description']
        }
        
        if subcategories:
            category_payload['subcategories'] = []
            for folder_name, display_name in subcategories.items():
                sub_path = os.path.join(folder_path, folder_name)
                images = get_images_from_folder(sub_path)
                if images:
                    category_payload['subcategories'].append({
                        'name': display_name,
                        'folder': folder_name,
                        'images': images,
                        'count': len(images)
                    })
        else:
            category_payload['images'] = get_images_from_folder(folder_path)
            category_payload['count'] = len(category_payload['images'])
            
        # Save individual category JSON file
        category_file = os.path.join(GALLERY_API_DIR, f"{category_id}.json")
        with open(category_file, 'w', encoding='utf-8') as f:
            json.dump(category_payload, f, indent=2, ensure_ascii=False)
        print(f"  Saved {category_file} ({total_images} images)")

    # Save master categories JSON file
    categories_file = os.path.join(API_DIR, 'gallery.json')
    with open(categories_file, 'w', encoding='utf-8') as f:
        json.dump(categories, f, indent=2, ensure_ascii=False)
    print(f"Saved master categories list to {categories_file}")
    print("✨ Static Gallery API Data Generation Complete!")


if __name__ == '__main__':
    main()
