# Pair

A daily practice for designers learning to work with AI: five-minute lessons, a playbook of prompts for design tasks, and a place to keep your own rules and notes.

Live (once merged to `main`): https://laurencronon88.github.io/life-sandbox/pair/

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page shell and navigation. |
| `styles.css` | All styling. |
| `app.js` | Screens, progress, notes, rules, backup and restore. |
| `lessons.js` | **All lesson content**: 4 tracks, 6 lessons each. |
| `recipes.js` | **All playbook content**: 18 prompts grouped by stage. |

## Adding or editing content

Add a lesson by adding an object to `lessons.js`, or a recipe to `recipes.js`. Counts and the suggested order update themselves. Text in `[square brackets]` inside a prompt is highlighted as a part to fill in. Keep a lesson's `id` unchanged once you have used it, because progress is stored against it.

## How it works

- Today suggests the next unfinished lesson, taking the first lesson of each track, then the second, and so on.
- Progress, notes, saved recipes and rules are stored in the browser on that device only. My practice has a backup download and restore for moving between devices.
- The app never calls an AI service. Prompts are copied into whichever AI tool you use.
