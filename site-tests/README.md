# ScoreAtlas site-tests (Playwright, mock API)

Run from a working copy of the site:

```
mkdir -p /home/claude/repo2 && cp <Scoreatlas>/index.html /home/claude/repo2/index.html
cd site-tests && for t in st pf anl cv nav2 th hj; do node $t.js fb; done   # every line must show ERR []
node spd.js <old index.html> ; node spd.js <new index.html>              # ms until timeline, lower = faster
node nlscan.js tr                                                         # Dutch leftovers scan
```
Playwright: /opt/npm-tools/node_modules/playwright, Chrome: /usr/bin/google-chrome.

Echte API (dagwissel, Maç önü, Analiz, teampagina; tijden in ms, -1 = mislukt): `node live.js <map voor screenshots>` → ERR [] en BAD [].
