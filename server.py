"""
UMA Flowers & Decoration - Web Server
Dynamically serves gallery images from local folders.
"""

from flask import Flask, jsonify, send_from_directory, send_file
import os
import json

app = Flask(__name__, static_folder='static')

# Base directory where image folders are located
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Gallery folder configurations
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


@app.route('/')
def index():
    """Serve the main HTML page."""
    return send_file(os.path.join(BASE_DIR, 'static', 'index.html'))


@app.route('/api/gallery/<category>')
def get_gallery(category):
    """API endpoint to get images for a specific gallery category."""
    if category not in GALLERY_FOLDERS:
        return jsonify({'error': 'Category not found'}), 404
    
    config = GALLERY_FOLDERS[category]
    folder_path = config['path']
    
    # Check if category has subcategories
    subcategories = config.get('subcategories', {})
    
    if subcategories:
        result = {
            'name': config['name'],
            'description': config['description'],
            'subcategories': []
        }
        for folder_name, display_name in subcategories.items():
            sub_path = os.path.join(folder_path, folder_name)
            images = get_images_from_folder(sub_path)
            if images:
                result['subcategories'].append({
                    'name': display_name,
                    'folder': folder_name,
                    'images': images,
                    'count': len(images)
                })
        return jsonify(result)
    else:
        images = get_images_from_folder(folder_path)
        return jsonify({
            'name': config['name'],
            'description': config['description'],
            'images': images,
            'count': len(images)
        })


@app.route('/api/gallery')
def get_all_categories():
    """API endpoint to get all gallery category info."""
    categories = []
    for key, config in GALLERY_FOLDERS.items():
        folder_path = config['path']
        total_images = len(get_images_from_folder(folder_path))
        categories.append({
            'id': key,
            'name': config['name'],
            'description': config['description'],
            'totalImages': total_images,
            'hasSubcategories': 'subcategories' in config
        })
    return jsonify(categories)


@app.route('/images/<path:filepath>')
def serve_image(filepath):
    """Serve image files from the base directory."""
    return send_from_directory(BASE_DIR, filepath)


@app.route('/logo.jpeg')
def serve_logo():
    """Serve the logo file."""
    return send_from_directory(BASE_DIR, 'logo.jpeg')


@app.route('/static/<path:filepath>')
def serve_static(filepath):
    """Serve static files."""
    return send_from_directory(os.path.join(BASE_DIR, 'static'), filepath)


if __name__ == '__main__':
    print("\n🌸 UMA Flowers & Decoration - Web Server")
    print("=" * 50)
    print(f"📁 Serving images from: {BASE_DIR}")
    print(f"🌐 Open http://localhost:5000 in your browser")
    print("=" * 50 + "\n")
    app.run(debug=True, port=5000, host='0.0.0.0')
