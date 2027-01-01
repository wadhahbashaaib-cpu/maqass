# مقص (Maqass): notes for every coding agent

An Arabic video editor and anime studio that runs fully in the browser. Free, no ads, no accounts, phone and laptop.
Several agents work on this repository in turns. Read this file before touching anything.

Live: https://wadhahbashaaib-cpu.github.io/maqass/ (workshop: `/studio/`)

## Talking to the owner
- Reply in simple, short Arabic. The owner is not a programmer and mostly uses a phone.
- Never say "done" or give a percentage before the owner has tried it. State what was not tested.
- After every change say: what changed, why, what was not touched, and how to test it on a phone step by step.

## Rules that must not be broken
1. Surgical edits only. Never rewrite a whole file, never reformat, never touch a working feature that was not part of the request. Earlier broad rewrites broke features.
2. Run the feature and look at it before changing it, and again after.
3. Characters in `heroes/` are the owner's own drawings. Never redraw, restyle or "improve" them. Hidden faces stay hidden.
4. People, houses, streets and movement are never drawn with code. Places are pictures in `places/`.
5. No ads, trackers, analytics, paid services or login walls. Family friendly content only.
6. Never put an API key, token, email or personal name in the repository. User keys live only in the browser (localStorage).
7. Do not work around the limits of free services. When a quota ends, fall back to the on-device path and say so.
8. No copyrighted songs or shows without permission. No cloning of real people's voices.

## Licence
Code is MIT (`LICENSE`). Hero artwork is all rights reserved (`heroes/LICENSE.md`). Third-party code, models and characters keep their own licences: check the licence before adding anything.

## Working in turns
- `git pull` first. One agent works at a time; push before handing over.
- Small commits, one topic each, with a message that says what changed and why.
- `main` is the source and `gh-pages` is the live site. Publish with `git push origin main main:gh-pages`. Never force-push.
- On every publish raise the number in `sw.js` (`maqass-33` and so on), then compare the live files with the local ones. Pages takes 1 to 4 minutes.

## Run
```bash
python3 -m http.server 8124
```
No build step and no npm install: plain ES modules. Open http://localhost:8124/ .

## Test
Needs Playwright with Chromium. Use `ph` for phone size and `pc` for laptop size. Every line must start with `OK`.
```bash
node tests/studio-draw.cjs ph
node tests/studio-pro.cjs ph
node tests/studio-roundtrip.cjs ph
```
A second argument is the address to test, for example the live site. The export check runs only with `pc` and is slow without a graphics card.

## Map
| Path | What it does |
|---|---|
| `js/core.js` | project state `S`, undo, IndexedDB `maqass` (`kv`, `assets`) |
| `js/ui.js` | all panels and buttons (very large: search, do not rewrite) |
| `js/timeline.js`, `js/media.js` | timeline, importing and decoding files |
| `js/gl.js` | WebGL2 preview and export compositor |
| `js/export.js` | MP4 export with WebCodecs (mediabunny in `vendor/`) |
| `js/maker.js`, `js/move.js`, `js/alive.js` | shot generator, free online movement, on-device living picture |
| `js/hand.js` | opens `studio/` inside the editor and takes the result back |
| `js/cast.js`, `js/places.js` | list of heroes and ready places |
| `js/voice.js`, `js/mt.js`, `js/lab.js` | voices, translation, on-device picture tools |
| `studio/core.js` | workshop state, keyframes, easing, undo, IndexedDB `maqass-studio` |
| `studio/render.js` | layer position, parenting, camera depth, masks, blending (screen and export use the same code) |
| `studio/fx.js`, `studio/puppet.js`, `studio/pro.js` | colour and effects shader, joint pins, professional panels |
| `studio/draw.js`, `studio/timeline.js`, `studio/export.js`, `studio/app.js` | drawing, timeline, export, interface |

## Traps
- The page is right-to-left. Anything positioned needs an explicit `left`; the timeline is `dir="ltr"`.
- The service worker can serve an old `index.html` with a new `ui.js`: guard new elements with `?.`.
- Files passed between the editor and the workshop iframe must be wrapped again with `new File([f], ...)`, otherwise export fails.
- Hero items have no `id`; the key is `cast || name`.
- GitHub Pages refuses files over 100 MB and cannot set custom headers.

## Known problems
- Heavy projects freeze for about 3 seconds on the first scrub. Measured without a graphics card; cause not found.
- Free full movement is about 3 shots a day per person.
- Not yet tested on a real iPhone.
- Google: needs the owner's Search Console tag in the head of `index.html`.
