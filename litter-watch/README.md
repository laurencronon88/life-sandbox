# Cat Check-in

A phone-first wellness app for the cats, built on their Litter-Robot 4, PETLIBRO feeders and PETLIBRO fountain. (The folder is still called `litter-watch`, so the link has not changed.)

- **Today:** a photo of the boys with a one-line story of their day, then a card per cat with his wellness score ring drawn around his face, any birthday or gotcha day coming up, time since the last litter box visit, visits against the usual, weight trend, household water and food, anything that needs attention, the last 24 hours and upcoming reminders.
- **Trends:** per-cat weight over two months, litter box visits per day, household water per day, and the full visit log.
- **Care:** vet visits, vaccines, medications and reminders.
- **Devices:** the Litter-Robot, feeders and fountain, with supply levels and recent meals.

On a phone, open the page and choose Add to Home Screen (Safari's Share menu, or Chrome's menu) to get an app icon. The app refreshes when it is reopened and every 5 minutes while open; the data itself updates about every 15 minutes.

Live page: https://laurencronon88.github.io/life-sandbox/litter-watch/

## How it works

1. A scheduled GitHub Action (`.github/workflows/litter-watch-collect.yml`) runs every 15 minutes. It signs in to Whisker and PETLIBRO and reads the devices. It only reads; it never changes a setting or dispenses food.
2. `collector/attribution.py` turns the robot's weight events into visits. A visit Whisker assigned to a pet keeps that cat. Any other visit goes to the cat whose typical weight is nearest, and is marked "best guess" when two cats are within 0.5 lb of fitting.
3. `collector/petlibro.py` reads each feeder's dispensed meals and food level, and the fountain's water drunk today, water level, and filter and cleaning countdowns. One totals row is kept per day.
4. The result is pushed to the `litter-watch-data` branch as `visits.json`, which the page reads. Until that branch exists, the page shows `data/sample.json` with sample numbers and a note saying so.

Tapping a visit in the log changes whose it was. Corrections are stored in that browser only.

## Photos

`assets/walter-and-wylie.jpg` is the photo at the top of Today, and `assets/walter.jpg` and `assets/wylie.jpg` are the faces inside the rings. `PHOTOS` at the top of `app.js` matches photos to cats by first name. Birthdays and gotcha days come from the Whisker pet profiles when they are filled in.

## Wellness score

Each cat gets a 0–100 score each day, coloured green (67 and up), yellow (34–66) or red (below 34):

- **Litter routine, 40%:** visits in the last 24 hours against the cat's usual daily count, allowing one visit either way. A day with no visit scores zero.
- **Weight, 40%:** this week's weight against about a month earlier. A change of 1% or less scores full; 5% scores zero.
- **Hydration, 20%:** household water on the last full day against the week before. Within 20% scores full; 60% off scores zero. The fountain cannot tell cats apart, so both cats share this part.

Parts without enough data are left out and the rest re-weighted. It summarises these signals; it is not a medical score.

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
3. On the Variables tab of the same page, add `TIMEZONE` (for example `America/Chicago`) so daily totals roll over at your midnight. Without it, US Eastern time is used.
4. In the Actions tab, run "Litter Watch collector" once by hand and read its log. It prints one line per service, e.g. `Whisker: 1 robot(s), 2 cat(s), ...` and `PETLIBRO: 3 device(s), ...`.

Until the Whisker secrets are added, the scheduled job finishes straight away with a notice instead of failing, and the page shows sample data. Without the PETLIBRO secrets the page still works and simply leaves out the food and water section.

## Things to know

- **The page and its data are public.** This repository is public, so anyone with the link can see cat names, weights, visit times, meal times and water intake. Device serial numbers and account ids are not published.
- **Neither Whisker nor PETLIBRO has an official API.** The collector uses the community `pylitterbot` library for Whisker and, for PETLIBRO, the same calls as the community Home Assistant integration. Either can break when the company changes its service. The page shows a warning when a service has not updated for 90 minutes, and one service failing does not stop the other.
- **Which cat ate or drank is mostly not available.** Standard PETLIBRO feeders and fountains record that food was dispensed and how much water was drunk, not which cat was there. If a model reports a pet name with a meal, it is shown beside that meal. The PETLIBRO log line lists the field names each feeder returns, which shows what a given model offers.
- **AirTags are not connected.** Apple gives outside apps no access to AirTag location.
- History is kept for 120 days.

## Tests

    cd litter-watch/collector && python3 -m unittest

`python3 make_sample.py` in the same folder regenerates the sample data.
