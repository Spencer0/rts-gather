# Status report

**The game is complete enough to play start to finish, but it does not meet the brief's definition of done.** Several balance targets are missed, the frame-rate floor is unverified, and no person has played or heard it.

## Balance (§13)

Final sweep: 8 seeds × 13 profiles = 104 runs, capped at 9 game-hours. Raw data in `bots/report.json`.
"Not finished" means still alive at 9 hours, not lost.

| Target | Actual | Verdict |
|---|---|---|
| Competent median ~5 h, most 4–6 | 8.5 h among winners, half did not finish | **Missed** |
| Optimiser no faster than 2.5 h | median 6.5 h | Met, but only because the game runs long |
| Completionist 8 h+ | no completionist profile | **Not measured** |
| Competent wins without full loss 75–90% | 50% (0 losses, 50% unfinished) | **Missed** |
| Newcomer eventually wins >90% | 75% | **Missed** |
| Neglectful loses | 6 of 8 lose; 2 win | **Partly** |
| Nearly all competent winners face a serious crisis | 0% | **Missed: far too gentle for a careful player** |
| Strategy win rates within 10 points | flame 50, glow 50, sky 50, stone 38, gear 38 | **Missed (12)** |
| Strategy completion times within 15% | 5.4 h to 8.4 h | **Missed** |
| No building or lesson at 0% in winning runs | none | Met |
| None at 100% outside the basics | 58 buildings and 74 lessons are in every win | **Missed** |
| No decision-free stretch over 60 s | the measure in the suite is too weak to trust | **Not measured** |
| New unlock or event within 8 min | median worst gap 7–10 min; worst 13 min | **Missed** |
| One bottleneck for about 20 min at most | up to 2.9 h | **Missed** |
| No crashes or negative stock | 0 and 0 | Met |
| No softlocks or infinite loops | none seen, but unfinished runs were not all explained | **Not proven** |

The specialists differ only in which forks they take and which branch they favour. Turtle wins 0% and greedy 38%. There is no dedicated exploiter profile; only random orders were fuzzed.

**How far to trust this.** Much of the unfinished rate traced to weaknesses in the bot players (they stopped building, or never started a study needing a new good). Those found were fixed. Others probably remain, so the numbers mix bot skill with game balance. Real players are needed to separate them.

## Performance (§12)

Measured in a cloud container with **no GPU**, not on the reference laptop.

| Measure | Result |
|---|---|
| Simulation step, 333 buildings, 73 Wicks | median 0.8 ms, p99 3.5 ms, p99.9 6 ms |
| Worst step | 48–63 ms on the first step after loading; next worst 14 ms |
| Autosave | 4 ms, 359 kB |
| Game's main-thread code per frame, software rendering | median 9–12 ms, worst 33–39 ms |
| Draw calls, late game | about 290 (about 150 on Low) |
| Title screen ready from a local file | 3.7 s |

**The 33.3 ms floor is not verified.** Software rendering took 250–830 ms per frame, which says nothing about a real GPU. To check: Settings → Show frame times, on a late save. No five-hour soak or memory test was run.

## Definition of done (§16)

1. Stranger plays to an ending unaided — **untested**. A bot can; no person has.
2. Frame floor measured — **no**, see above.
3. Bot targets — **reported above, mostly missed**.
4. Counts — 51 goods (12 raw, 39 refined), 112 lessons, 5 biomes, 30 discoveries, 6 system secrets: **met**. That every discovery is worthwhile is not verified.
5. Screenshots — opening, middle, late, night, winter, autumn and the five biomes were looked at and several faults fixed. Not every time of day in every season. Chalk and flats are plain.
6. Almost no UI early — **met**. The late interface is crowded, with about 50 resource chips.
7. Each loss triggered and avoidable — **yes, in tests**. The tests set up the state directly, so they do not show how a player arrives there.
8. Lexicon — `LEXICON.md`, self-assessed.
9. No console errors in the browser runs. **Audio has never been listened to.** The ending and loss screens and save-as-text were checked; saving to and loading from a file, and most other buttons, were not.

## What to do next, in order

1. Play it on a real laptop with the frame-time readout on, with sound.
2. Make the middle and late game shorter and sharper: cheaper chains, harsher crises.
3. Improve the bots until an unfinished run means the game's fault.
4. Strengthen the walls-and-defence style, which loses to every other.
