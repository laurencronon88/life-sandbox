"""Build one self-contained preview page with made-up data.

Usage: python3 build-preview.py output.html
The page needs no server or logins, and its dates are shifted to "now" each
time it is opened, so it never looks out of date.
"""

import json
import re
import sys
from pathlib import Path

here = Path(__file__).parent
sample = json.dumps(json.loads((here / "data/sample.json").read_text()), separators=(",", ":"))

BOOT = """
(() => {
  const d = %s;
  const shift = Date.now() - new Date(d.updated).getTime();
  const move = (t) => new Date(new Date(t).getTime() + shift).toISOString();
  const day = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  d.updated = move(d.updated);
  for (const k in d.sources) d.sources[k] = move(d.sources[k]);
  for (const v of d.visits) v.t = move(v.t);
  for (const m of d.feeding.meals) m.t = move(m.t);
  const rows = Object.values(d.feeding.daily);
  d.feeding.daily = Object.fromEntries(rows.map((row, i) => [day(new Date(Date.now() - (rows.length - 1 - i) * 864e5)), row]));
  d.note = true;
  window.LITTER_WATCH_PREVIEW = d;
  // Starting reminders and chonk checks for the demo; the app applies them only where nothing is saved yet.
  const at = (n) => day(new Date(Date.now() + n * 864e5));
  window.LITTER_WATCH_SEED = {
    'litter-watch-care': [
      { id: 'p1', type: 'reminder', cat: 'all', text: 'Flea and tick treatment', date: at(3), repeat: 1 },
      { id: 'p5', type: 'reminder', cat: d.cats[0].id, name: d.cats[0].name, text: 'Nail trim', date: at(9) },
      { id: 'p2', type: 'reminder', cat: d.cats[1].id, name: d.cats[1].name, text: 'Annual checkup', date: at(40), repeat: 12 },
      { id: 'p3', type: 'Vaccine', cat: d.cats[0].id, name: d.cats[0].name, text: 'Rabies booster', date: at(-95) },
      { id: 'p4', type: 'Vet visit', cat: d.cats[0].id, name: d.cats[0].name, text: 'Dental cleaning, no extractions', date: at(-210) },
    ],
    'litter-watch-chonk': Object.fromEntries(d.cats.map((c) => [c.name, { bcs: 5, date: at(-3), weight: c.weight, ideal: c.weight, vet: false }])),
    // Made-up records so the Care tab has something to show. None of this is real.
    'litter-watch-profiles': Object.fromEntries(d.cats.map((c) => [c.name, { aliases: ['Sample shelter name'], sex: 'Male', neutered: true, description: 'Sample profile for the demo',
      birthday: '2022-05-01', adopted: '2022-09-10', adoptedFrom: 'Sample Rescue', notes: 'These are made-up demo records.' }])),
    'litter-watch-records': d.cats.flatMap((c, i) => [
      { id: `demo-${i}-adopt`, cats: [c.name], kind: 'adoption', title: 'Adopted from Sample Rescue', date: '2022-09-10', certainty: 'documented', sources: [{ label: 'Sample adoption form' }] },
      { id: `demo-${i}-annual`, cats: [c.name], kind: 'visit', title: 'Annual exam', date: at(-300), certainty: 'documented', clinic: 'Sample Animal Clinic', weightLb: c.weight, vaccines: ['FVRCP', 'Rabies'], tests: ['Fecal test'], sources: [{ label: 'Sample invoice' }] },
      { id: `demo-${i}-result`, cats: [c.name], kind: 'result', title: 'Fecal test result', date: at(-297), certainty: 'documented', clinic: 'Sample Animal Clinic', results: 'No parasites seen', sources: [{ label: 'Sample lab email' }] },
      ...(i === 1 ? [{ id: 'demo-1-symptom', cats: [c.name], kind: 'symptom', title: 'Scratching his chin', date: at(-40), certainty: 'owner-report', details: 'Noticed at home. Sample entry.' }] : []),
    ]).concat([{ id: 'demo-reminder', cats: d.cats.map((c) => c.name), kind: 'reminder', title: 'Sample clinic reminder', date: at(-20), certainty: 'documented', clinic: 'Sample Animal Clinic', historical: false,
      due: [{ date: at(65), item: 'Annual exam' }, { date: at(65), item: 'Rabies vaccine' }], sources: [{ label: 'Sample reminder email' }] }]),
  };
})();
""" % sample.replace("</", "<\\/")

import base64
html = (here / "index.html").read_text()
icon = base64.b64encode((here / "icon.svg").read_bytes()).decode()
for tag in ('<link rel="manifest" href="manifest.webmanifest">\n', '<link rel="apple-touch-icon" href="icon-180.png">\n'):
    assert tag in html
    html = html.replace(tag, "")
html = html.replace('href="icon.svg" type="image/svg+xml"', f'href="data:image/svg+xml;base64,{icon}" type="image/svg+xml"')
# Photos go in as data URIs so the single file works anywhere.
script = (here / "app.js").read_text()
for photo in sorted((here / "assets").glob("*.jpg")):
    uri = "data:image/jpeg;base64," + base64.b64encode(photo.read_bytes()).decode()
    script = script.replace(f"'assets/{photo.name}'", f"'{uri}'")
html = html.replace('<link rel="stylesheet" href="styles.css">', f"<style>\n{(here / 'styles.css').read_text()}</style>")
html = html.replace('<script src="app.js"></script>',
                    f"<script>{BOOT}</script>\n<script>\n{script}</script>")
html = html.replace("<title>Loaf</title>", "<title>Loaf preview</title>")
# The demo makes no network requests at all.
html = re.sub(r'<meta http-equiv="Content-Security-Policy" content="[^"]*">',
              '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; connect-src \'none\'; media-src \'none\'; object-src \'none\'; frame-src \'none\'; base-uri \'none\'; form-action \'none\'">', html)
assert "connect-src 'none'" in html
assert "styles.css" not in html and 'src="app.js"' not in html
Path(sys.argv[1]).write_text(html)
print(f"Wrote {sys.argv[1]} ({len(html) // 1024} KB)")
