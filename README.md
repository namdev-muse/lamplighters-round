# The Lamplighter's Round

A 2D dusk street puzzle. Pole over your shoulder, oil can in
hand: walk the cobbled lanes, light every lamp from your
measure of oil, and be home at the oil store before dawn.

**Play:** https://namdev-muse.github.io/lamplighters-round/

![The enamel parish sign over the dusk street](docs/screenshots/menu-1280x720.png)

## How to play

One verb: **walk the round**. **WASD** / arrows step one cobble
(or click a neighbouring square); stepping to a lamp lights it
from your can, one measure per lamp. The can holds only so
much — walk back to the **oil store** to refill — and the sky
pales a little with every turn: be home with every lamp lit
before **dawn**, or the round is lost to the morning. **T**
trims a sooty wick, **.** waits, **R** walks the round anew,
**P** pauses, **M** mutes.

Every refusal is named and free — a house wall, a dry can at a
dark lamp, a wick already trimmed — and rank is a brass seal
graded on turns against par: **S** at par, **A** near it, **B**
home at all. The job sheet shows where things stand — turns,
par, dawn, oil, lamps lit — never the route that walks it.

![Mid-round on Marrow Lane](docs/screenshots/round1-mid-1280x720.png)

## Rounds

| Round | Name | Lamps | Can | Par | Dawn |
| --- | --- | --- | --- | --- | --- |
| I | Marrow Lane | 3 | 3 | 18 | 24 |
| II | The Tannery Rows | 4 | 3 | 36 | 42 |
| III | Chapel Green | 5 | 2 | 46 | 49 |
| IV | Millpond Walk | 5 | 3 | 44 | 54 |
| V | Ropewalk Rows | 6 | 3 | 48 | 52 |
| VI | St Cuthbert's Close | 7 | 3 | 72 | 78 |
| VII | Gale Green | 7 | 3 | 54 | 62 |
| VIII | Chimney Court | 6 | 3 | 56 | 65 |
| IX | Measure Lane | 6 | 3 | 58 | 64 |
| X | St Swithun's Ring | 8 | 3 | 56 | 64 |
| XI | Soot Lane | 7 | 3 | 74 | 81 |
| XII | The Lamplighter's Crown | 8 | 3 | 62 | 69 |

Marrow Lane teaches the walk. The Tannery Rows makes the can
bind — four lamps, three measures, so the refill is part of
the route, and walking to the nearest lamp every time dawns
you. Chapel Green shortens the can to two round a green of
five lamps with three turns of slack: the round must be
planned, not itched. Millpond Walk is the rest after it — a
longer parish with ten turns of slack, though nearest-first
walking still dawns. Ropewalk Rows is the spike: six lamps,
four turns of slack. St Cuthbert's Close is the climax so
far — seven lamps across a fifteen-wide close, and the whole
round turns on deciding which side of the parish your oil
belongs to before you spend it. Ribbons on the wind-lane
lamps and sooty glass are visible from Millpond Walk on,
waiting for the rules that will make them matter. Gale Green
(VII) puts three ribboned lamps in the east wind lane;
Chimney Court (VIII) wears soot on three lamps; Measure Lane
(IX) is six lamps against the measure with six turns of
slack; St Swithun's Ring (X) walks eight lamps round the
ring; Soot Lane (XI) is the long spike, par 74; and The
Lamplighter's Crown (XII) closes the parish with eight
lamps, ribbons and soot together.

Sealed for later rounds, defined in the sim and waiting on
the sign: **wind gusts** that blow out exposed lamps on a
schedule, **sooty wicks** that must be trimmed before they
will light, and the **short can** as a standing rule. The
chips on the sign say which rules bind.

## Tech

- Vanilla Canvas 2D, no build step — static files on GitHub
  Pages. Desktop-first 1920×1080, mouse + keyboard; discrete
  taps only.
- Pure deterministic sim in `physics.js` (no DOM, no
  randomness): movement, lighting, oil, named denials, dawn,
  ranks, and the depth systems behind per-round rules flags
  (sealed in the shipped rounds).
- Every round is BFS solver-certified in `tests/bot.js`
  (pars 18 / 36 / 46 / 44 / 48 / 72 / 54 / 56 / 58 / 56 / 74 /
  62); greedy-nearest fails Rounds II–XII, farthest-first
  fails all twelve, left-to-right fails IV–XII, seeded random
  walks win 0/300 on every round, no-input dawns. Rounds
  VII–XII are also certified under their unsealed depth rules
  (pars 55 / 59 / 72 / 62 / 87 / 76).
- Web Audio synth SFX (boots on cobbles, lamp catch, can
  refill, parish bells), settings for volume / reduce shake /
  reduce flashing, progress in localStorage.
- Tests: `npm test` (smoke + bot + tail-check),
  `npm run render-check` (headless browser playthrough + size
  sweep), `npm run screenshots`.

## License

MIT — see [LICENSE](LICENSE).
