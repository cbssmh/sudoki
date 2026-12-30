# Sudoki Development Log

An ad-free, offline-first sudoku PWA. Live at https://cbssmh.github.io/sudoki/

**Stack:** HTML, CSS and vanilla JavaScript. No dependencies, no build step, hosted on GitHub Pages.

## Product principles

- Open it any time, solve without instructions, and just leave.
- No timer, ranking, account or ads.
- No features nobody asked for.

## Decisions

| Area | Decision | Why |
|---|---|---|
| Platform | Web PWA | Add to Home Screen, no store release |
| Difficulty | Graded by the solving technique required | Every puzzle has one solution and needs no guessing |
| Mistakes | Shown only when Check is pressed | Keeps the solving flow uninterrupted |
| Hosting | GitHub Pages | Static files only, no login or server |
| Visual design | Lavender → pink and mint → layered depth | Matches the 2.5D artwork of Kiki, the cat |
| Saved games | One unfinished puzzle per level | Switching level loses nothing; no extra tools or database |
| Something that builds up | Each solved puzzle uncovers one of nine pieces of a cat picture, listed under My cats | No server, dates or streaks, so skipping days loses nothing |
| Plain cat portraits, one accessory each; confetti fades after the new piece lands | Busy scenes looked dated, and confetti that stayed on screen covered the title and the picture | A calm finished screen that still celebrates |
| Completion feedback | A short mint ripple, then back to white; a tick on a finished digit's key | Visible but restrained, and the selection colours stay readable |

## Troubleshooting

### Blinking looked jarring
- **Cause:** two frames swapped at a fixed interval.
- **Fix:** added a half-closed frame and randomised the pause.

### Offline launch could serve old files after an update
- **Cause:** old caches were never deleted, and `caches.match` searches the oldest cache first.
- **Fix:** delete old caches on activate and read only from the current one.
- **Verified:** `tests/sw.test.py`

### Slow to open on a weak signal
- **Cause:** network-first strategy with no timeout.
- **Fix:** switched to cache-first.
- **Trade-off:** an update appears on the next launch, and `CACHE` in `sw.js` must be bumped on every deploy.
- **Verified:** `tests/sw.test.py`

### The level label looked like a button
- **Tried:** plain text, which left the corner looking empty.
- **Fix:** made it a real button that opens the level picker. New game now asks for confirmation and keeps the current level.

### iOS status bar changed colour when a popup closed
- **Cause:** iOS 26 can take the status bar colour from fixed elements, including a coloured dialog backdrop.
- **Fix:** transparent `<dialog>` and `::backdrop`; the dim lives in a child layer with an empty `backdrop-filter`.
- **Status:** not yet confirmed on an iPhone for this app. The workaround rests on observed behaviour, not on Apple documentation.
- **References:** [WebKit bug 302272](https://bugs.webkit.org/show_bug.cgi?id=302272), [Ben Frain's write-up](https://benfrain.com/ios26-safari-theme-color-tab-tinting-with-fixed-position-elements/)

### Popups vanished abruptly and only closed from a button
- **Cause:** the dialog was closed at once, with an animation only on the way in.
- **Fix:** the sheet slides down before the dialog closes; a tap outside it now closes it too.
- **Verified:** `tests/ui.test.py`

### A popup jumped up for a moment as it opened on iPhone
- **Cause:** the dialog focused its first button while the sheet was still below the screen, and scrolled itself to show it.
- **Fix:** `overflow: clip` on the dialog, so it cannot scroll.
- **Verified:** reproduced in Chromium (`scrollTop` above zero) and checked in `tests/ui.test.py`; not yet confirmed on an iPhone.

### The board could be zoomed and left cut off
- **Fix:** `touch-action: pan-x pan-y`, a `gesturestart` handler for iOS and `user-scalable=no`.
- **Trade-off:** the page can no longer be magnified in the app; the iOS system Zoom still works.
- **Status:** not yet confirmed on an iPhone.

## Open items

- [ ] Confirm offline launch on an iPhone
- [ ] Confirm the status bar fix on an iPhone
- [ ] Validate saved data more thoroughly
- [ ] Decide whether to say something when the board is full but wrong
- [ ] Word search, as a separate app
- [ ] New pictures and notes for the collection (puzzles solved after it is complete are not counted)
- [ ] Later candidate: a puzzle of the day seeded by the date, with a share button (left out to keep the menu quiet)
