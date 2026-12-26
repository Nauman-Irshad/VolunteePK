"""Build the public SQLite catalogue and its GitHub Pages read model."""
from pathlib import Path
import hashlib
import json
import sqlite3
import sys
import tempfile
from urllib.parse import urlsplit

folder = Path(__file__).resolve().parent

def build(output):
    db = sqlite3.connect(output)
    db.row_factory = sqlite3.Row
    with db:
        db.executescript((folder / 'catalog.sql').read_text(encoding='utf-8'))
        if db.execute("PRAGMA integrity_check").fetchone()[0] != 'ok' or db.execute('PRAGMA foreign_key_check').fetchall():
            raise ValueError('Invalid SQLite catalogue')
        rows = []
        for project in db.execute('SELECT * FROM opportunities ORDER BY rank'):
            item = dict(project)
            item['skills'] = [s[0] for s in db.execute('SELECT name FROM skills WHERE project = ? ORDER BY position', (item['id'],))]
            link = urlsplit(item['url'])
            if len(item['skills']) != 2 or not link.hostname or link.username or not item['id'].replace('-','').isalnum():
                raise ValueError(item['id'])
            rows.append(item)
    db.close()
    fingerprint = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()[:16]
    return json.dumps(dict(version=fingerprint, opportunities=rows), ensure_ascii=False, indent=2) + '\n'

if __name__ == '__main__':
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path = Path(tmp) / 'catalog.sqlite'
        public = build(path)
        target = folder / 'catalog.json'
        if '--check' in sys.argv:
            if public != target.read_text(encoding='utf-8'):
                sys.exit('Run python3 db/build.py and commit the regenerated catalogue')
            def dump(file):
                db = sqlite3.connect(file.as_uri() + '?mode=ro', uri=True)
                result = list(db.iterdump())
                db.close()
                return result
            if dump(path) != dump(folder / 'catalog.sqlite'):
                sys.exit('Outdated SQLite catalogue')
        else:
            path.replace(folder / 'catalog.sqlite')
            target.write_text(public, encoding='utf-8')
        print(len(json.loads(public)['opportunities']), 'public opportunities, validated.')
