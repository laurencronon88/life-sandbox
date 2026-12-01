# Litter Watch

A dashboard showing when each cat last used the Litter-Robot 4, how often they go, and their weight at each visit.

Live page: https://laurencronon88.github.io/life-sandbox/litter-watch/

## How it works

1. A scheduled GitHub Action (`.github/workflows/litter-watch-collect.yml`) signs in to the Whisker account every 15 minutes and reads the robot's weight events and each pet profile's weight history.
2. `collector/attribution.py` turns those into visits. A visit Whisker assigned to a pet keeps that cat. Any other visit goes to the cat whose typical weight is nearest, and is marked "best guess" when two cats are within 0.5 lb of fitting.
3. The result is pushed to the `litter-watch-data` branch as `visits.json`, which the page reads. Until that branch exists, the page shows `data/sample.json` with a "Sample data" banner.

Tapping a visit in the log changes whose it was. Corrections are stored in that browser only.

## Setup

1. Merge this folder and the workflow into `main` (scheduled Actions only run from the default branch).
2. In the repository's Settings → Secrets and variables → Actions, add `WHISKER_EMAIL` and `WHISKER_PASSWORD`.
3. In the Actions tab, run "Litter Watch collector" once by hand and check its log line, e.g. `1 robot(s), 2 cat(s), 41 robot weight events, ...`.

## Things to know

- **The page and its data are public.** This repository is public, so anyone with the link can see cat names, weights and visit times. Robot serial numbers and Whisker pet ids are not published.
- **Whisker has no official API.** The collector uses the community `pylitterbot` library, which can break when Whisker changes its service. The page shows a warning when data is more than 90 minutes old.
- **AirTags are not connected.** Apple gives outside apps no access to AirTag location, and location could not tell which of two cats at home is in the box anyway. Identification rests on weight.
- Visits are kept for 120 days.

## Tests

    cd litter-watch/collector && python3 -m unittest
