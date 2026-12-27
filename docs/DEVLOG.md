# Devlog — The Lamplighter's Round

## v1.0.0 — release: home before dawn (2026-12-27)

The round is complete: twelve solver-certified parishes, from
Marrow Lane's first three lamps to The Lamplighter's Crown,
where wind gusts, sooty wicks and the short can all bind at
once. The can is always smaller than the parish, so the refill
trip is the route; sheltered lamps go first, ribboned lamps
after a gust, soot is trimmed on the visit, and dawn pales the
sky with every step. Greedy, farthest-first and left-to-right
walking dawn on the late rounds, random walks win 0/300
everywhere — the parish rewards a planned round and a brass
seal for walking it at par. Same playtested build as v0.5.0,
released.

## v0.5.0 — M5: the parish at its best (2026-12-27)

The PEAK pass. The street behind the board is now two rooftop
ridges with chimney pots, drifting smoke and a clock-lit church
spire; every lamp stands on a brass medallion set in the cobbles
so its tile reads at a glance, and its lantern head stays visible
over the lamplighter's shoulder when he stands on that tile.
Wind ribbons are double-tailed and readable across the parish,
sooty glass blooms brown under its streaks, houses wear slate
roofs with ridge rows and chimney stacks so no wall cell reads
as walkable street, doors and curtained windows spill lamplight
down the brick, and the cobbles vary stone by stone — moss at
the walls, iron drains, puddles holding the moon. Gusts rake
visible wind streaks east; the lamplighter's scarf flutters and
his breath puffs in the cold air. The menu board lets the live
lit street show around it. Same twelve rounds, same pars — the
round is unchanged, the parish glows harder.

## v0.4.0 — M4: the depth systems unseal (2026-12-27)

The ribbons and sooty glass finally mean something. Wind
gusts bind on Gale Green (VII): every 14 turns a gust blows
out the lit ribboned lamps, the job sheet counts the gust
down, and waiting (.) is a real move — sheltered lanes
first, ribboned lamps after a gust passes. Sooty wicks bind
on Chimney Court (VIII): a sooty lamp will not light until
trimmed (T, one turn, lights on the same visit if the can
has oil), with a floater naming the trim at first contact.
The short can binds on Measure Lane (IX): two measures
instead of three, a crossed pip on the job sheet, refill
trips as the round itself. Then they combine — wind and
soot on St Swithun's Ring (X), soot and the short can on
Soot Lane (XI, par 87), all three on The Lamplighter's
Crown (XII). Pars under the live rules: 55 / 59 / 72 / 62 /
87 / 76, dawns set from them; ablation with every system
sealed solves strictly easier on all six, so the systems
bind. One layout fix along the way: left-to-right walking
won Measure Lane at par under the short can, so one lamp
moved a lane north — par unchanged at 72, and now every
one-strategy bot dawns there like everywhere else. Ribbons
are pennants now, soot streaks the glass, and the menu
chips show the three systems live with the round that
teaches each.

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
