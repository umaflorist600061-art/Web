#!/usr/bin/env python3
"""
UMA Flowers & Decoration - Static Site Builder

Scans the photo folders (bouquet/, decoration/, malai/) and generates:

  * static/img/gallery/...       optimised WebP copies of every photo
                                 (600px "sm" for grids, up to 1600px "lg"
                                 for the full-screen viewer). Originals are
                                 never modified.
  * static/gallery_data.js       gallery database loaded by the website
  * api/gallery.json             category summary   (same shape as before)
  * api/gallery/<category>.json  per-category data  (same shape as before)
  * api/gallery/inspiration.json licensed stock "inspiration" photos
  * sitemap.xml, robots.txt

Run:  python3 build_static.py            (full build, incremental images)
      python3 build_static.py --no-images (data only, skip WebP generation)

To add photos: drop them into the right folder and run this script
(push.sh runs it automatically). Optional titles / filter tags live in
gallery_meta.json.
"""

import hashlib
import html
import json
import os
import re
import subprocess
import sys
import tempfile
from datetime import date

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
API_DIR = os.path.join(BASE_DIR, 'api')
GALLERY_API_DIR = os.path.join(API_DIR, 'gallery')
OUT_IMG_DIR = os.path.join(BASE_DIR, 'static', 'img', 'gallery')
INSPIRATION_DIR = os.path.join(BASE_DIR, 'static', 'img', 'inspiration')
META_FILE = os.path.join(BASE_DIR, 'gallery_meta.json')
SITE_URL = 'https://umaflowershop.com'

SM_WIDTH = 600          # grid thumbnails
LG_BOX = 1600           # full-screen viewer / hero (longest edge)

# ---------------------------------------------------------------------------
# Gallery configuration (folder name -> display information)
# ---------------------------------------------------------------------------
GALLERY_FOLDERS = {
    'bouquet': {
        'path': os.path.join(BASE_DIR, 'bouquet'),
        'name': 'Bouquets',
        'noun': 'bouquet',
        'code': 'BQ',
        'description': 'Handcrafted flower bouquets for every occasion',
        'alt': 'flower bouquet',
    },
    'decoration': {
        'path': os.path.join(BASE_DIR, 'decoration'),
        'name': 'Decorations',
        'noun': 'decoration',
        'description': 'Stunning floral decorations for events & celebrations',
        'subcategories': {
            '1.stage decoration': {
                'name': 'Wedding Stage Decoration', 'slug': 'stage', 'code': 'ST',
                'alt': 'wedding stage flower decoration'},
            '2.Baby Shower Decoration': {
                'name': 'Seemantham & Baby Shower', 'slug': 'baby-shower', 'code': 'BS',
                'alt': 'seemantham and baby shower decoration'},
            '3.Home Decoration': {
                'name': 'Home Decoration', 'slug': 'home', 'code': 'HD',
                'alt': 'home flower decoration'},
            '4.Vehicle Flower Decoration': {
                'name': 'Wedding Car Decoration', 'slug': 'car', 'code': 'CR',
                'alt': 'wedding car flower decoration'},
            '5.Corporate Event Flower Decoration': {
                'name': 'Corporate Event Decoration', 'slug': 'corporate', 'code': 'CE',
                'alt': 'corporate event flower decoration'},
        }
    },
    'malai': {
        'path': os.path.join(BASE_DIR, 'malai'),
        'name': 'Malai & Garlands',
        'noun': 'malai',
        'description': 'Traditional garlands & floral accessories',
        'subcategories': {
            '1.wedding malai': {
                'name': 'Wedding Malai', 'slug': 'wedding-malai', 'code': 'WM',
                'alt': 'wedding malai bridal flower garland'},
            '2.vaasakal malai': {
                'name': 'Vaasakal Malai', 'slug': 'vaasakal', 'code': 'VM',
                'alt': 'vaasakal entrance door flower garland'},
            '3.samy malai': {
                'name': 'Samy Malai', 'slug': 'samy', 'code': 'SM',
                'alt': 'samy malai temple deity flower garland'},
            '4.artificial malai': {
                'name': 'Artificial Malai', 'slug': 'artificial', 'code': 'AM',
                'alt': 'artificial garland'},
            '5.veni': {
                'name': 'Veni', 'slug': 'veni', 'code': 'VN',
                'alt': 'veni flower hair garland'},
            '6.jadai': {
                'name': 'Jadai', 'slug': 'jadai', 'code': 'JD',
                'alt': 'bridal jadai flower hair braid'},
        }
    }
}

SUPPORTED_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif', '.heic'}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def natural_key(name):
    """Sort '2.jpg' before '10.jpg'."""
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r'(\d+)', name)]


def slugify(text):
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-') or 'img'


def load_meta():
    if not os.path.exists(META_FILE):
        return {'items': {}, 'filters': {}}
    with open(META_FILE, encoding='utf-8') as f:
        meta = json.load(f)
    meta.setdefault('items', {})
    meta.setdefault('filters', {})
    return meta


def get_images_from_folder(folder_path):
    """Recursively get all image files from a folder (natural order)."""
    images = []
    if not os.path.exists(folder_path):
        return images
    for root, dirs, files in os.walk(folder_path):
        dirs.sort(key=natural_key)
        for file in sorted(files, key=natural_key):
            ext = os.path.splitext(file)[1].lower()
            if ext in SUPPORTED_EXTENSIONS:
                rel_path = os.path.relpath(os.path.join(root, file), BASE_DIR)
                images.append({
                    'filename': file,
                    'path': rel_path.replace('\\', '/'),
                    'subfolder': os.path.relpath(root, folder_path).replace('\\', '/')
                })
    return images


def open_image(src):
    """Open any supported image with Pillow (ImageMagick fallback for AVIF/HEIC)."""
    from PIL import Image, ImageOps
    try:
        im = Image.open(src)
        im.load()
    except Exception:
        tmp = tempfile.NamedTemporaryFile(suffix='.png', delete=False)
        tmp.close()
        try:
            subprocess.run(['convert', src + '[0]', tmp.name], check=True,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            im = Image.open(tmp.name)
            im.load()
        finally:
            os.unlink(tmp.name)
    im = ImageOps.exif_transpose(im)
    if im.mode not in ('RGB', 'RGBA'):
        im = im.convert('RGBA' if 'A' in im.getbands() else 'RGB')
    return im


def derivative_paths(category, sub_slug, rel_path):
    stem, ext = os.path.splitext(os.path.basename(rel_path))
    name = f"{slugify(stem)}-{ext.lstrip('.').lower()}"
    folder = os.path.join('static', 'img', 'gallery', category, *( [sub_slug] if sub_slug else [] ))
    return (os.path.join(folder, f'{name}-sm.webp').replace('\\', '/'),
            os.path.join(folder, f'{name}-lg.webp').replace('\\', '/'))


_info_cache = {}


def process_image(rel_path, sm_rel, lg_rel, make_images):
    """Create WebP derivatives (if needed) and return (w, h, colour, sm, lg)."""
    src = os.path.join(BASE_DIR, rel_path)
    sm_abs = os.path.join(BASE_DIR, sm_rel)
    lg_abs = os.path.join(BASE_DIR, lg_rel)
    cache_file = os.path.join(OUT_IMG_DIR, '.cache.json')
    if not _info_cache and os.path.exists(cache_file):
        try:
            with open(cache_file, encoding='utf-8') as f:
                _info_cache.update(json.load(f))
        except Exception:
            pass

    with open(src, 'rb') as f:          # content hash: survives git checkouts
        sig = hashlib.sha1(f.read()).hexdigest()
    cached = _info_cache.get(rel_path)
    fresh = (cached and cached.get('sig') == sig and os.path.exists(sm_abs)
             and (cached.get('lg_same') or os.path.exists(lg_abs)))

    if not fresh and make_images:
        from PIL import Image
        try:
            im = open_image(src)
        except Exception as e:  # unreadable file: serve original as-is
            print(f'  ! could not read {rel_path}: {e}')
            return None
        w, h = im.size
        rgb = im.convert('RGB')
        colour = '#%02x%02x%02x' % rgb.resize((1, 1), Image.LANCZOS).getpixel((0, 0))
        os.makedirs(os.path.dirname(sm_abs), exist_ok=True)

        sm = rgb.copy()
        if sm.width > SM_WIDTH:
            sm = sm.resize((SM_WIDTH, round(sm.height * SM_WIDTH / sm.width)), Image.LANCZOS)
        sm.save(sm_abs, 'WEBP', quality=78, method=6)

        lg = rgb.copy()
        lg.thumbnail((LG_BOX, LG_BOX), Image.LANCZOS)
        lg_same = lg.width <= SM_WIDTH and sm.size == lg.size
        if not lg_same:
            lg.save(lg_abs, 'WEBP', quality=82, method=6)
        elif os.path.exists(lg_abs):
            os.remove(lg_abs)
        cached = {'sig': sig, 'w': w, 'h': h, 'c': colour, 'lg_same': lg_same}
        _info_cache[rel_path] = cached
        fresh = True

    if not fresh:
        return None
    return (cached['w'], cached['h'], cached['c'], sm_rel,
            sm_rel if cached.get('lg_same') else lg_rel)


def save_cache():
    if _info_cache:
        os.makedirs(OUT_IMG_DIR, exist_ok=True)
        live = {p: v for p, v in _info_cache.items() if os.path.exists(os.path.join(BASE_DIR, p))}
        with open(os.path.join(OUT_IMG_DIR, '.cache.json'), 'w', encoding='utf-8') as f:
            json.dump(live, f, indent=0, sort_keys=True)


def build_item(img, category_id, config, sub_folder, sub_conf, meta, make_images):
    code = (sub_conf or config).get('code', 'UMA')
    stem = os.path.splitext(img['filename'])[0]
    ref = f"{code}-{slugify(stem).upper()}"
    m = meta['items'].get(img['path'], {})
    sub_name = sub_conf['name'] if sub_conf else config['name']
    title = m.get('title') or (sub_name if sub_conf else f"{config['name'][:-1]} {ref}")
    alt_kind = (sub_conf or config).get('alt', config['noun'])
    if m.get('alt'):
        alt = m['alt']
    elif m.get('title'):
        alt = f"{title} - {alt_kind} by UMA Flowers & Decoration, Nanganallur, Chennai"
    else:
        alt = f"{alt_kind[:1].upper() + alt_kind[1:]} design {ref} by UMA Flowers & Decoration, Nanganallur, Chennai"

    item = dict(img)
    item.update({
        'title': title,
        'ref': ref,
        'alt': alt,
        'category': category_id,
        'sub': sub_name,
        'filters': ([sub_conf['slug']] if sub_conf else []) + list(m.get('tags', [])),
    })
    if m.get('featured'):
        item['featured'] = True

    sm_rel, lg_rel = derivative_paths(category_id, sub_conf['slug'] if sub_conf else '', img['path'])
    info = process_image(img['path'], sm_rel, lg_rel, make_images)
    if info:
        item['w'], item['h'], item['color'], item['thumb'], item['large'] = info
    else:  # derivatives not generated yet: fall back to the original file
        item['thumb'] = item['large'] = img['path']
    return item


def build_category(category_id, meta, make_images=True):
    """Return (summary, payload) for one category - shared with server.py."""
    config = GALLERY_FOLDERS[category_id]
    folder_path = config['path']
    subcategories = config.get('subcategories', {})
    payload = {'name': config['name'], 'description': config['description'],
               'noun': config['noun']}
    total = 0

    if subcategories:
        payload['subcategories'] = []
        for folder_name, sub_conf in subcategories.items():
            images = get_images_from_folder(os.path.join(folder_path, folder_name))
            if not images:
                continue
            items = [build_item(i, category_id, config, folder_name, sub_conf, meta, make_images)
                     for i in images]
            total += len(items)
            payload['subcategories'].append({
                'name': sub_conf['name'], 'folder': folder_name, 'slug': sub_conf['slug'],
                'images': items, 'count': len(items)})
    else:
        images = get_images_from_folder(folder_path)
        payload['images'] = [build_item(i, category_id, config, None, None, meta, make_images)
                             for i in images]
        payload['count'] = total = len(payload['images'])

    # Filter buttons: sub-collections first, extra tag filters inserted after their anchor
    filters = [{'id': s['slug'], 'label': s['name']} for s in payload.get('subcategories', [])]
    for f in meta['filters'].get(category_id, []):
        entry = {'id': f['id'], 'label': f['label']}
        anchor = f.get('after')
        idx = next((i for i, x in enumerate(filters) if x['id'] == anchor), None)
        if idx is None:
            filters.append(entry)
        else:
            filters.insert(idx + 1, entry)
    all_items = payload.get('images') or [i for s in payload.get('subcategories', []) for i in s['images']]
    used = {t for i in all_items for t in i['filters']}
    payload['filters'] = [f for f in filters if f['id'] in used]

    summary = {'id': category_id, 'name': config['name'], 'description': config['description'],
               'totalImages': total, 'hasSubcategories': bool(subcategories)}
    return summary, payload


def load_inspiration():
    """Licensed stock photos (kept separate from UMA's own work)."""
    credits = os.path.join(INSPIRATION_DIR, 'credits.json')
    if not os.path.exists(credits):
        return []
    with open(credits, encoding='utf-8') as f:
        items = json.load(f)
    out = []
    for it in items:
        if not os.path.exists(os.path.join(BASE_DIR, it['large'])):
            print(f"  ! missing inspiration image {it['large']}")
            continue
        it = dict(it)
        it.setdefault('category', 'inspiration')
        it.setdefault('sub', 'Inspiration')
        it.setdefault('filters', ['inspiration'])
        it['inspiration'] = True
        out.append(it)
    return out


def clean_stale(expected):
    if not os.path.isdir(OUT_IMG_DIR):
        return
    for root, _, files in os.walk(OUT_IMG_DIR):
        for f in files:
            if not f.endswith('.webp'):
                continue
            rel = os.path.relpath(os.path.join(root, f), BASE_DIR).replace('\\', '/')
            if rel not in expected:
                os.remove(os.path.join(root, f))
                print(f'  - removed stale {rel}')


def write_seo_files():
    today = date.today().isoformat()
    pages = ['', 'bouquet/', 'decoration/', 'malai/']
    urls = '\n'.join(
        f'  <url><loc>{SITE_URL}/{p}</loc><lastmod>{today}</lastmod>'
        f'<priority>{"1.0" if not p else "0.8"}</priority></url>' for p in pages)
    with open(os.path.join(BASE_DIR, 'sitemap.xml'), 'w', encoding='utf-8') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                f'{urls}\n</urlset>\n')
    with open(os.path.join(BASE_DIR, 'robots.txt'), 'w', encoding='utf-8') as f:
        f.write(f'User-agent: *\nAllow: /\n\nSitemap: {SITE_URL}/sitemap.xml\n')


def write_credits(inspiration):
    """Attribution record for the licensed stock photos (HTML page + Markdown)."""
    rows_html, rows_md = [], []
    for it in inspiration:
        c = it['credit']
        e = lambda v: html.escape(str(v or ''))
        rows_html.append(
            f'<li><img src="{e(it["thumb"])}" alt="" loading="lazy" width="120" height="{round(120 * it["h"] / it["w"])}">'
            f'<div><h2>{e(it["title"])}</h2><p>Photo by {e(c["author"])} · '
            f'<a href="{e(c["license_url"])}" rel="license noopener" target="_blank">{e(c["license"])}</a> · '
            f'<a href="{e(c["source_url"])}" rel="noopener" target="_blank">{e(c["source"])}</a></p>'
            f'<p class="muted">Original title: {e(c["original_title"])}. Resized and converted to WebP'
            f'{"; this adapted copy is shared under the same licence" if "SA" in c["license"].upper() else ""}.</p></div></li>')
        rows_md.append(f'| {it["title"]} | {c["author"]} | [{c["license"]}]({c["license_url"]}) | [{c["source"]}]({c["source_url"]}) | `{it["large"]}` |')
    page = CREDITS_TEMPLATE.replace('{{ROWS}}', '\n'.join(rows_html)).replace('{{COUNT}}', str(len(inspiration)))
    with open(os.path.join(BASE_DIR, 'credits.html'), 'w', encoding='utf-8') as f:
        f.write(page)
    if inspiration:
        md = ('# Inspiration image credits\n\n'
              'Licensed stock photos used as clearly-labelled *inspiration* on the website.\n'
              'They are **not** photos of UMA Flowers & Decoration\'s own work. Every licence below permits\n'
              'commercial use; licences were checked on the source page when downloaded.\n'
              'Files were resized and converted to WebP (an adaptation; CC BY-SA copies keep the same licence).\n\n'
              '| Title | Author | Licence | Source | File |\n|---|---|---|---|---|\n' + '\n'.join(rows_md) + '\n')
        with open(os.path.join(INSPIRATION_DIR, 'CREDITS.md'), 'w', encoding='utf-8') as f:
            f.write(md)


CREDITS_TEMPLATE = """<!DOCTYPE html>
<html lang="en" data-root="./">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Image Credits | UMA Flowers &amp; Decoration</title>
  <meta name="robots" content="noindex, follow">
  <link rel="icon" href="favicon.ico" sizes="any">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&amp;family=Manrope:wght@400;600&amp;display=swap">
  <link rel="stylesheet" href="static/css/tokens.css">
  <link rel="stylesheet" href="static/css/base.css">
  <link rel="stylesheet" href="static/css/layout.css">
  <style>
    .credits { list-style: none; margin: 2.5rem 0 0; padding: 0; border-top: 1px solid var(--line); }
    .credits li { display: grid; grid-template-columns: 120px 1fr; gap: 1.4rem; padding: 1.4rem 0; border-bottom: 1px solid var(--line); align-items: start; }
    .credits img { width: 120px; height: auto; }
    .credits h2 { font-size: 1.5rem; margin: 0 0 .3rem; }
    .credits p { margin: 0 0 .3rem; font-size: .9rem; }
    .credits a { color: var(--burgundy); text-decoration: underline; text-underline-offset: 2px; }
  </style>
</head>
<body>
  <header class="nav nav--solid">
    <div class="container nav__inner">
      <a class="brand" href="./" aria-label="UMA Flowers &amp; Decoration — home">
        <img class="brand__logo" src="static/img/logo-192.webp" width="52" height="52" alt="">
        <span class="brand__text"><span class="brand__name">UMA</span><span class="brand__sub">Flowers &amp; Decoration</span></span>
      </a>
      <a class="link-gold" href="./" style="margin-left:auto">Back to home</a>
    </div>
  </header>
  <main class="section" style="padding-top:calc(var(--nav-h) + 3rem)">
    <div class="container" style="max-width:900px">
      <p class="eyebrow">Image credits</p>
      <h1 style="font-size:var(--fs-h2)">Inspiration photo <em>credits</em></h1>
      <p class="lead">All bouquets, garlands and decorations in our collections are UMA Flowers &amp; Decoration's own work.
      In addition, the {{COUNT}} licensed stock photographs below appear on the site as clearly-labelled <strong>inspiration</strong> —
      they are not our completed projects. Each licence permits commercial use. Photos were resized and converted to WebP.</p>
      <ul class="credits">
{{ROWS}}
      </ul>
    </div>
  </main>
</body>
</html>
"""


ASSET_PAGES = ['index.html', 'bouquet/index.html', 'decoration/index.html', 'malai/index.html', 'credits.html']
ASSET_RE = re.compile(r'(static/(?:css|js)/[\w.-]+\.(?:css|js)|static/gallery_data\.js)(?:\?v=\w+)?')


def stamp_assets():
    """Append ?v=<content hash> to CSS/JS links so browsers fetch fresh files after each change."""
    hashes = {}

    def version(rel):
        if rel not in hashes:
            try:
                with open(os.path.join(BASE_DIR, rel), 'rb') as f:
                    hashes[rel] = hashlib.sha1(f.read()).hexdigest()[:8]
            except OSError:
                hashes[rel] = None
        return hashes[rel]

    def repl(m):
        v = version(m.group(1))
        return f'{m.group(1)}?v={v}' if v else m.group(0)

    for page in ASSET_PAGES:
        path = os.path.join(BASE_DIR, page)
        if not os.path.exists(path):
            continue
        with open(path, encoding='utf-8') as f:
            html = f.read()
        new = ASSET_RE.sub(repl, html)
        if new != html:
            with open(path, 'w', encoding='utf-8') as f:
                f.write(new)


def main():
    make_images = '--no-images' not in sys.argv
    if make_images:
        try:
            import PIL  # noqa: F401
        except ImportError:
            print('Pillow is not installed (pip install Pillow); building data without WebP images.')
            make_images = False

    print('🌸 Building UMA Flowers gallery...')
    meta = load_meta()
    categories, gallery_data = [], {}
    for category_id in GALLERY_FOLDERS:
        summary, payload = build_category(category_id, meta, make_images)
        categories.append(summary)
        gallery_data[category_id] = payload
        print(f"  {category_id}: {summary['totalImages']} images")
    save_cache()

    inspiration = load_inspiration()
    print(f'  inspiration (stock): {len(inspiration)} images')

    if make_images:
        expected = set()
        for payload in gallery_data.values():
            for it in payload.get('images') or [i for s in payload['subcategories'] for i in s['images']]:
                expected.update({it['thumb'], it['large']})
        clean_stale(expected)

    # --- static/gallery_data.js (used by the website) ---
    compact = dict(ensure_ascii=False, separators=(',', ':'))
    js = ('// Automatically generated by build_static.py. Do not edit manually.\n'
          f'const GALLERY_CATEGORIES = {json.dumps(categories, **compact)};\n'
          f'const GALLERY_DATA = {json.dumps(gallery_data, **compact)};\n'
          f'const GALLERY_INSPIRATION = {json.dumps(inspiration, **compact)};\n')
    with open(os.path.join(BASE_DIR, 'static', 'gallery_data.js'), 'w', encoding='utf-8') as f:
        f.write(js)

    # --- api/*.json (static JSON API, same shape as server.py) ---
    os.makedirs(GALLERY_API_DIR, exist_ok=True)
    with open(os.path.join(API_DIR, 'gallery.json'), 'w', encoding='utf-8') as f:
        json.dump(categories, f, indent=2, ensure_ascii=False)
    for cid, payload in gallery_data.items():
        with open(os.path.join(GALLERY_API_DIR, f'{cid}.json'), 'w', encoding='utf-8') as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
    with open(os.path.join(GALLERY_API_DIR, 'inspiration.json'), 'w', encoding='utf-8') as f:
        json.dump(inspiration, f, indent=2, ensure_ascii=False)

    write_credits(inspiration)
    write_seo_files()
    stamp_assets()
    print('✨ Done: static/gallery_data.js, api/*.json, sitemap.xml, robots.txt')


if __name__ == '__main__':
    main()
