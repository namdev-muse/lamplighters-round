# Devlog — The Lamplighter's Round

## v0.3.0 — M3: the full twelve rounds (2026-12-27)

The parish is whole: twelve rounds on the sign. Gale Green
(VII, seven lamps, ribbons in the east wind lane), Chimney
Court (VIII, three sooty lamps), Measure Lane (IX, six lamps
against the measure), St Swithun's Ring (X, eight lamps round
the ring), Soot Lane (XI, the long spike — seven lamps, par
74) and The Lamplighter's Crown (XII, eight lamps, ribbons
and soot together). The depth rules stay sealed for one more
milestone, but every new round is already solver-verified
under the rules that will unseal in it — wind on VII, soot on
VIII, the short can on IX, combined on X–XII — so unsealing
is a flip, not a redesign. Greedy-nearest, farthest-first and
left-to-right walking dawn on every new round, sealed and
unsealed alike; random walks still win 0/300. The solver got
a hundredfold faster along the way (integer-encoded BFS), so
the sign paints without the old two-second pause. The menu
sign now carries all twelve rounds in four columns.

## v0.2.1 — sign fixes (2026-12-27)

Live playtest of Millpond Walk and St Cuthbert's Close (both
won at par, rank S, first attempt) spotted two sign defects:
a round carrying a brass seal could still show locked if the
round before it was unwalked, and the signs counted only
plain lamps, under-reporting rounds with ribboned or sooty
lamps. Both fixed; a sealed round is always open, and the
signs count every lamp.

## v0.2.0 — M2: six rounds on the sign (2026-12-27)

The parish grows to six rounds. Millpond Walk (IV) is the
rest after Chapel Green — five lamps, ten turns of slack, and
the first ribbons and sooty glass showing on the lamps.
Ropewalk Rows (V) is the spike: six lamps against four turns
of slack, spend the can where the walk is longest. St
Cuthbert's Close (VI) is the climax — seven lamps across a
fifteen-wide close, par 72, and the round turns on which side
of the parish your oil belongs to before you spend a measure
of it. Every new round is solver-certified; greedy-nearest,
farthest-first and left-to-right walking all dawn on IV–VI
(greedy wastes 18 / 12 / 32 turns against par), random walks
win 0/300 everywhere. The depth rules stay sealed on the
sign — their tells are drawn and waiting.

## v0.1.0 — M1: first lighting (2026-12-27)

Dusk falls on the parish. The lamplighter walks three rounds —
Marrow Lane, The Tannery Rows, Chapel Green — lighting lamps
from a measured oil can and racing the pale east home to the
oil store. One verb, walk the round; the depth is in the
order: the can will not stretch to every lamp, the refill is
part of the route, and dawn spends a turn with every step.
Every round is solver-certified (pars 18 / 36 / 46 against
dawns 24 / 42 / 49); greedy-nearest walking dawns on Rounds
II and III, random walks never come home. Wind gusts, sooty
wicks and the short can are bound in the sim and sealed on
the sign, waiting for their rounds. Enamel street signs,
brick house fronts, cobbles and puddles, a moon over the
rooftops — the parish is drawn for this game alone.
