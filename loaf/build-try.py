"""Build try/index.html, the "Try Loaf" page anyone can use with their own cats.

It runs the same app.js in local mode (no devices, nothing uploaded, data kept on the
phone under its own names). Run after changing index.html: python3 build-try.py
"""

import json
from pathlib import Path

here = Path(__file__).parent
out = here / "try"
out.mkdir(exist_ok=True)

html = (here / "index.html").read_text()
for old, new in [
    ('href="manifest.webmanifest"', 'href="manifest.webmanifest"'),  # its own, below
    ('href="icon.svg"', 'href="../icon.svg"'),
    ('href="icon-180.png"', 'href="../icon-180.png"'),
    ('href="styles.css"', 'href="../styles.css"'),
    ('src="app.js"', 'src="../app.js"'),
    ("<title>Loaf</title>", "<title>Try Loaf</title>"),
]:
    assert old in html, old
    html = html.replace(old, new)
(out / "index.html").write_text(html)

manifest = json.loads((here / "manifest.webmanifest").read_text())
manifest.update(start_url="./", scope="./", name="Loaf", short_name="Loaf")
manifest["icons"] = [{**icon, "src": f"../{icon['src']}"} for icon in manifest["icons"]]
(out / "manifest.webmanifest").write_text(json.dumps(manifest, indent=2) + "\n")
print("Wrote try/index.html")
