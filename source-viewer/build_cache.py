"""Make the local cache of the source viewer: a list of the files on this machine, and small thumbnails.

    python3 -I source-viewer/build_cache.py

It writes source-viewer/cache/ (git ignores it: the thumbnails come from copyrighted files):
- files.json: each file under primary-sources/ and secondary-sources/ (with local/), with its size.
  The viewer uses it to find the files of an item and the page scans of the book.
- thumbs/<path>.jpg: a JPEG of at most 480 px for each image (made with macOS sips; TIFF too).
Run it again after new files arrive: it makes only the missing thumbnails. The viewer works without
the cache, but then it loads the full images (slow) and cannot show TIFF files.
"""
import concurrent.futures
import json
import os
import subprocess
import sys
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
CACHE = os.path.join(ROOT, 'source-viewer', 'cache')
THUMBS = os.path.join(CACHE, 'thumbs')
SKIP_DIRS = {'.venv', 'pipeline', 'node_modules', '__pycache__', 'draft-v1', 'sample', '.git'}
IMAGE = ('.jpg', '.jpeg', '.png', '.gif', '.webp', '.tif', '.tiff')


def walk():
    out = {}
    for tree in ('primary-sources', 'secondary-sources'):
        for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, tree)):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for name in filenames:
                if name.startswith('.'):
                    continue
                p = os.path.join(dirpath, name)
                out[os.path.relpath(p, ROOT)] = os.path.getsize(p)
    return out


def thumb(rel):
    src = os.path.join(ROOT, rel)
    dst = os.path.join(THUMBS, rel + '.jpg')
    if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
        return 'kept'
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    r = subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '70', '-Z', '480', src, '--out', dst],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return 'made' if r.returncode == 0 and os.path.exists(dst) else 'failed'


def main():
    t0 = time.time()
    files = walk()
    images = [p for p in files if p.lower().endswith(IMAGE)]
    os.makedirs(CACHE, exist_ok=True)
    counts = {'made': 0, 'kept': 0, 'failed': 0}
    thumbs = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=os.cpu_count() or 4) as pool:
        for i, (rel, res) in enumerate(zip(images, pool.map(thumb, images)), 1):
            counts[res] += 1
            if res != 'failed':
                thumbs.append(rel)
            if i % 200 == 0:
                print(f'{i}/{len(images)} images', file=sys.stderr)
    with open(os.path.join(CACHE, 'files.json'), 'w', encoding='utf-8') as f:
        json.dump({'generated': time.strftime('%Y-%m-%d %H:%M'), 'files': files, 'thumbs': sorted(thumbs)}, f, ensure_ascii=False)
    print(f'{len(files)} files, {len(images)} images: {counts}; {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
