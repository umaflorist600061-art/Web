"""
UMA Flowers & Decoration - Local development server

Serves the site exactly as GitHub Pages does (same files, same paths), plus a
live gallery: photos dropped into bouquet/, decoration/ or malai/ appear on
refresh without rebuilding (they use the original file until you run
build_static.py, which creates the optimised WebP copies).

    pip install flask
    python3 server.py          ->  http://localhost:5000
"""

import json
import os

from flask import Flask, Response, abort, jsonify, send_from_directory

from build_static import (BASE_DIR, GALLERY_FOLDERS, build_category,
                          load_inspiration, load_meta)

app = Flask(__name__, static_folder=None)

BLOCKED_EXT = {'.py', '.pyc', '.sh', '.md'}


def live_gallery():
    meta = load_meta()
    categories, data = [], {}
    for cid in GALLERY_FOLDERS:
        summary, payload = build_category(cid, meta, make_images=False)
        categories.append(summary)
        data[cid] = payload
    return categories, data


# --- Gallery API (same shape as the static api/*.json files) -----------------
@app.route('/api/gallery')
def get_all_categories():
    return jsonify(live_gallery()[0])


@app.route('/api/gallery/<category>')
def get_gallery(category):
    if category.endswith('.json'):          # static file URLs work too
        category = category[:-5]
    if category == 'inspiration':
        return jsonify(load_inspiration())
    if category not in GALLERY_FOLDERS:
        return jsonify({'error': 'Category not found'}), 404
    return jsonify(build_category(category, load_meta(), make_images=False)[1])


@app.route('/static/gallery_data.js')
def gallery_data_js():
    """Live version of the generated database, so new photos show immediately."""
    categories, data = live_gallery()
    compact = dict(ensure_ascii=False, separators=(',', ':'))
    js = ('// Live gallery data from server.py\n'
          f'const GALLERY_CATEGORIES = {json.dumps(categories, **compact)};\n'
          f'const GALLERY_DATA = {json.dumps(data, **compact)};\n'
          f'const GALLERY_INSPIRATION = {json.dumps(load_inspiration(), **compact)};\n')
    return Response(js, mimetype='application/javascript')


# --- Backwards-compatible image route ------------------------------------------
@app.route('/images/<path:filepath>')
def serve_image(filepath):
    return send_from_directory(BASE_DIR, filepath)


# --- Everything else: plain static files, like GitHub Pages ---------------------
@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def static_site(path):
    parts = [p for p in path.split('/') if p]
    if any(p.startswith('.') for p in parts):
        abort(404)
    full = os.path.join(BASE_DIR, *parts)
    if os.path.isdir(full):
        if path and not path.endswith('/'):
            return '', 301, {'Location': '/' + path + '/'}
        full = os.path.join(full, 'index.html')
        path = (path + 'index.html') if path else 'index.html'
    if os.path.splitext(full)[1].lower() in BLOCKED_EXT or not os.path.isfile(full):
        abort(404)
    return send_from_directory(BASE_DIR, path)


if __name__ == '__main__':
    print("\n🌸 UMA Flowers & Decoration - Local Server")
    print("=" * 50)
    print(f"📁 Serving: {BASE_DIR}")
    print("🌐 Open http://localhost:5000 in your browser")
    print("=" * 50 + "\n")
    app.run(debug=True, port=5000, host='0.0.0.0')
