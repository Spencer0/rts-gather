# GLOAMTIDE

*Night rises like a flood, and your candle-folk must keep their town above it.*

A single-player, browser-based strategy game about gathering, logistics and a large tech tree. The sun sets a little lower each day. The night (the Gloam) floods in from the edges of the valley over anything lower than the tide, unless light or walls hold it. You tie a town together until it can light the Dawnwell and call the sun home.

## Play

Open `dist/gloamtide.html` in a current desktop browser with WebGL2. It is one self-contained file: no install, account, server or network needed.

Left click to choose or gather, drag to select, right click to send, WASD or right drag to move the view, Q/E or middle drag to turn it (Alt + drag on a trackpad), wheel to zoom. Space pauses. Esc opens the menu. Keys can be remapped in Settings.

## Develop

    npm install                      # one build-time dependency: esbuild
    npm run build                    # -> dist/gloamtide.html
    node tools/validate.mjs          # every good and lesson reachable under every fork
    node --test test/sim.test.mjs    # determinism, saves, stock, the three ways to lose
    node bots/run.mjs --seeds 8      # the balance sweep -> bots/report.json

| Path | What lives there |
|---|---|
| `src/data` | goods, recipes, buildings, lessons, discoveries |
| `src/sim` | the deterministic simulation (no DOM; the bots run the same code) |
| `src/render` | WebGL2 renderer and every model, built in code |
| `src/audio` | synthesised score, effects and voices |
| `src/ui` | interface |
| `bots` | automated players and the sweep |
| `docs` | decision log, Lexicon ledger, status report |
