# Loaf

A phone-first wellness app for the cats, built on their Litter-Robot 4, PETLIBRO feeders and PETLIBRO fountain.

- **Today:** a photo of the boys with a one-line story of their day, then a card per cat with his wellness score ring drawn around his face, any birthday or gotcha day coming up, time since the last litter box visit, visits against the usual, weight trend, household water and food, anything that needs attention, the last 24 hours and upcoming reminders.
- **Trends:** per-cat weight over two months, litter box visits per day, household water per day, and the full visit log.
- **Care:** vet visits, vaccines, medications and reminders, and everything you have logged.
- **Ask:** a conversation with Claude about the boys (see below).
- **Log:** the green Log button records play (minutes), brushing, cuddles, treats, a hairball or vomit, not eating, or a note, for one cat or both. Two hairballs in a week, or not eating, show up under Worth a look.
- **Devices:** the Litter-Robot, feeders and fountain, with supply levels and recent meals. Feeder cards show today's feeding schedule (matched against the meals actually served), the next meal, portions per bowl on two-bowl feeders, and whether it is a camera feeder. Live video, photos, feeding now and schedule changes stay in the PETLIBRO app: PETLIBRO gives outside apps no camera access, and its feeding controls are unofficial and untested here.

On a phone, open the page and choose Add to Home Screen (Safari's Share menu, or Chrome's menu) to get an app icon. The app refreshes when it is reopened and every 5 minutes while open; the data itself updates about every 15 minutes.

Live page: https://laurencronon88.github.io/life-sandbox/loaf/ (the old `/cats/` and `/litter-watch/` addresses forward here)

Try Loaf, for anyone's cats: https://laurencronon88.github.io/life-sandbox/loaf/try/ (see "Try Loaf" below).

Demo, with sample numbers and its own separate saved data: https://laurencronon88.github.io/life-sandbox/loaf/demo/ (built by `python3 build-preview.py demo/index.html`; rebuild it after changing the app).

## How it works

1. A scheduled GitHub Action (`.github/workflows/loaf-collect.yml`) runs every 15 minutes. It signs in to Whisker and PETLIBRO and reads the devices. It only reads; it never changes a setting or dispenses food.
2. `collector/attribution.py` turns the robot's weight events into visits. A visit Whisker assigned to a pet keeps that cat. Any other visit goes to the cat whose typical weight is nearest, and is marked "best guess" when two cats are within 0.5 lb of fitting.
3. `collector/petlibro.py` reads each feeder's dispensed meals and food level, and the fountain's water drunk today, water level, and filter and cleaning countdowns. One totals row is kept per day.
4. The result is pushed to the `loaf-data` branch as `visits.json`, which the page reads. Until that branch exists, the page shows `data/sample.json` with sample numbers and a note saying so.

Tapping a visit in the log changes whose it was. Corrections are stored in that browser only.

## Health records

The Care tab keeps a health record per cat, on the device only (never published, not even encrypted):

- **Profile:** shelter names (so old paperwork maps to the right cat), sex, neutered, description, the birthday shown plus any other birthday a document gives, adoption date and organisation, each with its sources.
- **Last vet visit:** the latest visit on record; when its exact date is unknown, the date note shows instead, with the latest exactly dated visit underneath.
- **Due:** what the clinic last listed as due, tied to the reminder it came from, plus your own reminders. An item stays open until a visit is recorded after that reminder, and past-due items show once per cat under Worth a look.
- **Vaccines:** the latest date for each vaccine, with the clinic's due date when one is listed.
- **History:** every event, newest or oldest first, typed as vet visit, procedure, vaccine, test, test result, symptom, appointment, clinic reminder, adoption or note, with its certainty (documented, exact date unknown, attendance unverified, owner report, reported by others, estimate) and its sources (name and date; links are not kept). Missing dates, results and clinical details stay blank.

Records are added and edited in the app, or imported from a records file (`{"profiles": {...}, "records": [...]}`) with Import; importing the same file again updates entries by id. Export includes them. The Ask tab sees them; the daily note does not.

## Brand

The brand kit (v2: the Loaf Loop symbol and hand-traced rounded wordmark; "Better days for cats.") lives in `brand/`: symbol, wordmark, horizontal and stacked lockups, each with a reverse version, and the app tile. The header uses the horizontal lockup; the splash, lock and setup screens use the stacked lockup; the favicon is the symbol (`icon.svg`); the home-screen icons (`icon-180.png`, `icon-512.png`) are the lavender tile extended to the square edges so phones can apply their own mask. Colours: oat `#F7F0E2` surfaces, blackberry `#302338` text, lavender `#D0B6F2` for the icon and selected states, persimmon `#FF815E` for emphasis, always with a text label. System sans, semibold headings, tabular figures for numbers. Play mode stays on blackberry so the toys stand out.

Voice: Today leads with each cat's daily read (what was observed and where it came from: connected devices, your log, records) and one small next step with an easy way to log how it went. The score is a **Routine** score (on track, some changes, worth a look), because device numbers describe routines, not mood. Gaps in the data are named. Claude's chat and daily note follow the same voice.

## Try Loaf (proof of concept for everyone)

`/loaf/try/` runs the same app for anyone's cats, with nothing to install and no account:

- A short setup adds each cat: name, photo (cropped and kept small on the phone), boy or girl (or neither), and birthday if known. "Cats" in the bottom bar adds or removes cats, or starts over.
- No devices: the ring shows how much of today's Happy Cat goals are done (15 minutes of play, snuggles, and a litter check), and weight comes from weigh-ins logged by hand. Trends, the Chonk Chart, milestones (minus the two that need devices), health records and the Ask tab all work.
- Wording follows each cat: he, she or they, and "the boys", "the girls" or "your cats".
- Everything is kept on that phone under its own names, separate from the personal app and the demo. Nothing is uploaded, except Ask conversations sent to Anthropic with the user's own key.

`build-try.py` writes `try/index.html` and `try/manifest.webmanifest` from the main page; run it after changing `index.html`.

**What a full product would add beyond this proof of concept:** accounts and sync across devices (a small backend, with encrypted storage), device connections that do not depend on a personal GitHub setup (ideally through official partner APIs from Whisker and PETLIBRO, since today's connections are unofficial), Claude without users needing their own API key (calls made by the backend, with usage limits), and app-store packaging plus notifications.

## Security

This repository is public, so the setup assumes anyone can read the code, the site and the Actions logs.

- **No camera, microphone or video anywhere.** The app never asks for camera, microphone or location, and the collector never calls PETLIBRO's camera, video or photo functions; it only notes whether a feeder has a camera. Live video stays inside the PETLIBRO app. Nothing in Loaf opens a port on your home network: the devices talk only to their makers' clouds, and the collector reads from those clouds on a schedule.
- **Data is only ever published encrypted.** The collector refuses to run without `DATA_PASSWORD`. Published fields are limited to counts, levels, statuses, names and weights: no serial numbers, MAC addresses or Wi-Fi names.
- **Health records, logs and the Claude key stay on the device** and are never uploaded, except that the Ask tab sends a summary to Anthropic when you use it.
- **Content Security Policy.** The app may load only its own files and talk only to its own site, `raw.githubusercontent.com` (the encrypted data) and `api.anthropic.com`; it cannot load outside scripts, frames or media. The demo cannot make any network request.
- **Links** from records open only if they are ordinary `http(s)` links. Everything shown is inserted as text, never as HTML.
- **Public logs** print counts and field names only, and error lines are cut short with URL parameters removed. GitHub hides secret values in logs.
- **The workflow** runs only on its schedule or by hand, never for pull requests, so other people's changes cannot reach the secrets.
- **Accounts.** The PETLIBRO account the collector uses can see the camera in the PETLIBRO app because the feeder is shared with it, so give it a strong, unique password. Turn on two-factor sign-in for Whisker, PETLIBRO, GitHub and Anthropic wherever they offer it.

## Password

Add a `DATA_PASSWORD` repository secret and the collector encrypts everything it publishes (AES-256-GCM with a key from PBKDF2-SHA256, see `collector/storage.py`). The app then opens on a lock screen and decrypts in the browser once you enter the password; "Remember on this device" keeps it unlocked there, and "Lock on this device" on the Care tab forgets it. The collector will not publish without this secret, so the data on the public data branch is always encrypted.

What the password does not cover: the app's code and the photos in `assets/` are in this public repository, so the boys' names and faces are visible to anyone who looks at the repository itself.

## Happy Cat

Each day a cat has three goals: **Zoomies** (15 minutes of logged play), **Snuggles** (cuddles or brushing) and **Feeling good** (a wellness score of 67 or more). Hitting all three makes him a Happy Cat for the day, with a little celebration; days in a row build a streak.

**Levels.** Purr points come from logged play and snuggles (10 a day each), Happy Cat days (15) and milestones (25). They only ever go up. Levels: Kitten, Tabby (100), House Panther (250), Couch Lion (500), Purr Royalty (900), Legendary Loaf (1500).

**Milestones**, each celebrated once when unlocked: First Purr, Happy Cat, On a Roll (3-day streak), Happy Week (7-day streak), Zoomies Certified (60 min of play in a week), Snuggle Bug (cuddles on 5 days of a week), Spa Day Regular (brushed 3 times in a week), Best Buds (both boys Happy Cats the same day), Steady Paws (weight steady for a month), Hydration Hero (a week of normal drinking), Century Club (100 litter box visits) and Birthday Boy. Sample data never unlocks the ones that depend on device data. Progress is kept per device, like the log.

Treats are logged but never a goal; more than 5 in a day gets a gentle note.

## Claude

- **Daily note.** With the `ANTHROPIC_API_KEY` repository secret set, the collector asks Claude (`claude-opus-5-5`) once a day after 7am for a short check-in on the boys, shown at the top of Today. It sees the litter box, weight, water, meal and device data, not your log. See `collector/ai_note.py`.
- **Ask.** The Ask tab is a conversation with Claude that sees all of the app's data, including your log and reminders. Tell it what happened ("Walter played 15 minutes") and it logs it; ask for a reminder and it sets one. It runs in the browser with your own Anthropic API key, which you paste once per device; the key stays in that browser and is sent only to Anthropic. The Claude JavaScript library is bundled in `vendor/` (Apache-2.0).
- Both are told they are not vets, and to send you to one for emergencies, including urinary blockage in male cats.

Logs, reminders and the API key live in each browser's storage, so they don't sync between devices. Use Export and Import on the Care tab to move them.

## Photos

The app icon (`icon.svg`, with `icon-512.png` and `icon-180.png` for phones) is an abstract mark: two rings with cat ears, one for each boy. `assets/walter-and-wylie.jpg` is the photo at the top of Today, and `assets/walter.jpg` and `assets/wylie.jpg` are the faces inside the rings. `PHOTOS` at the top of `app.js` matches photos to cats by first name. Birthdays and gotcha days come from the Whisker pet profiles when they are filled in.

## Interactions

- **Boop:** tap a cat's face in his ring. He wiggles, hearts float up, the phone gives a short buzz, and his card counts today's boops.
- **Play mode:** "▶ Play mode" on a cat's card turns the screen into a chase game: a mouse, bug, fish or feather moves in stop-and-go bursts. A paw or finger that lands on it counts a catch, with a squeak. The screen stays awake while it runs, and "Done, log it" logs the minutes as Zoomies.
- **Charts:** drag or tap along the weight chart to read any day; tap a bar to see its number.
- The wellness rings fill and the scores count up when the app opens. Motion is reduced for people who ask their device for less.

## Chonk Chart

On Trends, each cat has a Chonk Chart: Smol Noodle, A Fine Boi, He Chomnk, A Heckin' Chonker, Hefty Chonk, Mega Chonker and Oh Lawd He Comin', with silhouettes drawn for this app. It sits on top of the 1–9 body condition score (BCS) vets use, where 4–5 is ideal. A 30-second chonk check (ribs, waist, belly) sets the score and, with this week's Litter-Robot weight, an ideal weight, or you can enter the ideal weight your vet gave. After that the weigh-ins move him along the chart, at about one BCS point per 10% over or under ideal. The current tier shows as a chip on his card; under ideal shows up under Worth a look. It is kept per device.

## Wellness score

Each cat gets a 0–100 score each day, coloured green (67 and up), yellow (34–66) or red (below 34):

- **Litter routine, 40%:** visits in the last 24 hours against the cat's usual daily count, allowing one visit either way. A day with no visit scores zero.
- **Weight, 40%:** this week's weight against about a month earlier. A change of 1% or less scores full; 5% scores zero.
- **Hydration, 20%:** household water on the last full day against the week before. Within 20% scores full; 60% off scores zero. The fountain cannot tell cats apart, so both cats share this part.

Parts without enough data are left out and the rest re-weighted. For a cat whose Whisker profile says indoor/outdoor, a quiet litter box day scores 40% instead of zero, and the no-visit alert says he may be going outside, since he can also go in the garden. Breed and indoor/outdoor come from the Whisker profile and show under each cat's name. It summarises these signals; it is not a medical score.

## Health check

The page flags:

- a cat with no litter box visit in over 24 hours, or about twice its usual number today
- a cat's weight moving 5% or more in about a month
- water intake on the last full day 50% above or 40% below the previous week
- a feeder low on food, a fountain at 20% water or less, a filter, cleaning or desiccant that is due, a full waste drawer, and any device offline

These are prompts to look closer, not a diagnosis.

## Vet records and reminders

The page has a section for vet visits, vaccines, medications, notes and reminders. A reminder that is overdue or due within 7 days appears in the health check, and marking a repeating reminder done moves it to its next date. These entries are stored only in the browser they were typed into; they are not uploaded and are not part of the public data. Export saves them to a file and Import loads that file on another device.

## Setup

1. In the repository's Settings → Secrets and variables → Actions, add the secrets `WHISKER_EMAIL` and `WHISKER_PASSWORD`.
2. For the feeders and fountain, add `PETLIBRO_EMAIL` and `PETLIBRO_PASSWORD`. **Use a second PETLIBRO account**, not the one on your phone: PETLIBRO allows one sign-in per account, so the collector would log your phone out every 15 minutes. Create a second account with another email address, then share each device with it from the PETLIBRO app.
3. Optional: add `ANTHROPIC_API_KEY` for Claude's daily note.
4. Required: add `DATA_PASSWORD`. The data is only ever published encrypted (see Password above).
5. On the Variables tab of the same page, add `TIMEZONE` (for example `America/Chicago`) so daily totals roll over at your midnight. Without it, US Eastern time is used.
6. In the Actions tab, run "Loaf collector" once by hand and read its log. It prints one line per service, e.g. `Whisker: 1 robot(s), 2 cat(s), ...` and `PETLIBRO: 3 device(s), ...`.

Until the Whisker secrets are added, the scheduled job finishes straight away with a notice instead of failing, and the page shows sample data. Without the PETLIBRO secrets the page still works and simply leaves out the food and water section.

## Things to know

- **The page and its data are public.** This repository is public, so anyone with the link can see cat names, weights, visit times, meal times and water intake. Device serial numbers and account ids are not published.
- **Neither Whisker nor PETLIBRO has an official API.** The collector uses the community `pylitterbot` library for Whisker and, for PETLIBRO, the same calls as the community Home Assistant integration. Either can break when the company changes its service. The page shows a warning when a service has not updated for 90 minutes, and one service failing does not stop the other.
- **Which cat ate or drank is mostly not available.** Standard PETLIBRO feeders and fountains record that food was dispensed and how much water was drunk, not which cat was there. If a model reports a pet name with a meal, it is shown beside that meal. The PETLIBRO log line lists the field names each feeder returns, which shows what a given model offers.
- **AirTags are not connected.** Apple gives outside apps no access to AirTag location.
- History is kept for 120 days.

## Tests

    cd loaf/collector && python3 -m unittest

The tests include Claude's daily note against a local fake of the API, so they need no key. `python3 make_sample.py` in the same folder regenerates the sample data.
