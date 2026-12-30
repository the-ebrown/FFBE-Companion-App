# Team Lab

A personal copy of [FFBE Companion](https://github.com/bigboss00snake/FFBE-Companion-App) (MIT, see `LICENSE` and `NOTICE.md`), with a turn
planner and a gear picker that counts more of what makes a limit burst hit hard. Work is on the branch `team-lab`.

## Run it
    python3 tools/lab-serve.py          # this computer only: http://localhost:8820/#/turns
    python3 tools/lab-serve.py --lan    # also a tablet on the same Wi-Fi

## What is different
**Gear picker (Team Builder)**
- Counts the chain cap: 4x, up to 6x from passives, 8x with two weapons on Lasswell, Rhus and Daisy.
- Counts the party's weapon-type debuffs, ATK, MAG and LB damage buffs, and the leader skill.
- The bonus that needs a unit's own TMR or STMR only counts when one is worn. (577 Neo Vision units; 142 whose names differ still count it always.)
- A planned Neo Vision unit is NV+, level 130, fully enhanced, with pots and doors full. It was plain NV with a 400% cap.
- The fifth materia slot takes EX Abilities only, and the same Tenet counts once.
- Passive % counts on the vision card's stats too. Settled 2026-12-27 from the game's own stats page (Fina with She Who Harbors Darkness, ATK 170 and MAG 170): ATK +380% gave 1,597 and MAG +600% gave 5,788, more than the unit alone can reach with every pot and door full (1,204 and 5,022). `tools/lab-restat.mjs` works out the prepared sets' numbers again after such a change; `units-gear.json` (only for the deep search's quick rounds) still has the older ones.
- Clash of Wills gear is its own choice, "Best + Clash of Wills".
- Neo Vision units are geared for their limit burst. Each card lists other weapons and the next best piece for each slot, with the difference in damage.
- Killers: "Boss race" in the Team Builder (the event's own, any race, or one race) goes with the party to and from the Turn planner.
  Any race, or an event whose race isn't known, counts killers at their average over the twelve races. They were ignored before.

**Wearing two of the same item** (checked in the game's own code, `libgame.so` v0.2.13)
- Allowed: the equip check has no rule against it, for weapons or accessories. Each needs its own copy.
- A passive counts again only if the ability table lets it (`F_ABILITY_MST` column `z1q8AIXD` = 1). `data/lab/nostack.json` lists the
  items with a passive that counts once; the picker and the stats page both follow it.
- One-only materia: the companion's list, once per unit.

**Turn planner** (`#/turns`): any party of up to six Neo Vision+ units (172), and any of them twice.
The six it started with have prepared gear and turns. For any other party the gear is picked (5 to 10 seconds a unit) and the turns searched when you open it.
Each unit has a job: attacks, supports, tanks physical or magic, heals. All but attackers wear gear for that job and need not join the burst. Each card says whether the leader skill boosts that unit, and how many each possible leader would cover.
Units, gear and boss are changed in the Team Builder; "Copy as text" copies the party with every source.

## Files
| File | What |
|---|---|
| `site/app/lab.js` | the planner page |
| `site/app/lab-sim.js`, `lab-worker.js` | the turn simulator and the search |
| `site/app/lab-party.js` | what a party brings, read from skill text |
| `site/games/ffbe/data/lab/` | the six units' moves, gear sets, prepared plans, trust bonuses |
| `site/app/lab-units.js` | the other units: their data, and gear for any party |
| `site/app/lab-deep.js`, `lab-team.js`, `lab-boss.js`, `lab-why.js` | the deep search, the fight's data, the reasons |
| `tools/lab-export/units.py`, `unit-ids.json` | reads every NV+ unit's moves from the game tables; prints any difference from the six checked by hand |
| `tools/lab-gear.mjs` | adds chain cap lines and EX marks to `gear-fx.json`; run again after taking a newer one from upstream |
| `tools/lab-sets.mjs` | picks the prepared gear sets and the pull order from the whole game, never from a save (about 20 minutes); then run `lab-plans.mjs`, `lab-plans-share.mjs`, `lab-plans-fill.mjs` |
| `tools/lab-plans.mjs` | searches for better prepared plans |
| `tools/lab-plans-share.mjs`, `lab-plans-fill.mjs`, `lab-mp.mjs` | later passes on the prepared plans: share between races, fill slots, correct MP |
| `tools/lab-export/` | the Python that made the data and the reference results. It reads the exvius-offline-beta project and gear files from an older work folder, so it is kept for reference |

Changes to the companion's own files are marked `Team Lab`.

## Checks
    node tools/check-lab.mjs     # the simulator against 138 reference plans, and the search against the rules
    node tools/check-gear.mjs    # the companion's own gear check

## Not settled: check in game
- The damage is worked out from skill data, not measured. Compare plans with it; don't expect the exact number.
- Rain & Lasswell's LB refill: five turns in the game files, three on the companion's unit page.
- Soul Blood reaching a sixth unit, and event rules on who can join.
- Damage of moves other than limit bursts isn't counted.
- MP counts EX+3, pots and doors as full. Where no legal move fits a slot it stays empty, and the page lists it under Weak spots.

## Gear choices and what to pull

- Signature: everything with a known source except Clash of Wills gear. That includes crafted, quest and shop pieces. Trust rewards may repeat, other pieces count once.
- No extra pulls: one copy each of crafted, quest and shop pieces and of the six units' own trust rewards. Pieces bought with Summon Coins or given by step-up summons count as pulls, so they are left out.
- Clash of Wills: the same as Signature, with Celestite gear.
- Vision cards are chosen with the gear, per unit and boss race. LB damage over the 300% cap counts for nothing.
- What to pull starts from the No extra pulls sets. Each unit adds one TMR and one STMR to whoever gains most, their other gear may change to suit, and the next unit is measured with the earlier ones already pulled.

- In the Team Builder, Deep search and "Equip this party" choose gear with the same function (`lab-units.js`, `oneByOne`): each unit is geared for the buffs and debuffs the whole party brings, so the same party gets the same gear.
- "Least HP for each unit" (default 30,000) is part of the score in `gearpick.js`. Below it a set loses far more than damage can win back. Leader skill HP isn't counted.
- A friend you chose yourself is equipped too and shares the one-of-a-kind pieces, unless it already wears gear of its own.
- `tools/check-lab.mjs` needs `tools/lab-export/presets-reference.json`, which is kept out of the repository.

## Build my team
- One panel under the unit boxes, above the results: Safe, Balanced or Max damage and the button. The friend, Quick or Thorough, units, gear, least HP and must-haves fold away under More options. The fight has its own line above the units, because it also changes the results and who can join. The button finds the party, puts the best one in with its gear, and works out its results. "Put my old party back" puts back what was there.
- Safe: 40,000 least HP, and every job the fight asks for judged as strictly as the results card grades it. Balanced: 30,000 and the fight's jobs. Max damage: no least HP and no jobs asked for. The least HP and the must-haves can still be changed under More options.
- Both lengths play whole parties turn by turn (`lab-deep.js`, `lab-team.js`). Quick (`fast`) improves one starting party and gears one, about two minutes; Thorough works on up to four and gears up to three, about seven minutes.
- **Keep**, under each unit box, holds a unit in the party. Units added by hand start kept; units the app picked don't. The button says what it will do (Build, Fill, Find a stronger team, Find the best friend), and the line under it names who stays and who may go. When fewer than five of the units to pick from are Neo Vision+, it falls back to Auto-pick, which is still under More options.

## Results card and comparison
- `lab-score.js` (numbers) and `lab-card.js` (page), under the party in the Team Builder. The party is played with the gear it wears, 8 turns with the burst on turn 3, on the turns the planner keeps for those units, jobs and fight. "Check this party" runs four searches side by side and four more from the best two (about 20 seconds), then keeps the best. Plans that haven't had this search are searched before they are scored, so both sides of a comparison get the same effort. Nothing searches by itself.
- "See the turns" and "Plan the turns" hand over the leader, jobs and turns, so the Turn planner shows the same burst.
- A unit under the least HP you set (20,000 when there is no minimum) is called fragile. A suggested friend isn't counted, only a chosen one.
- Any saved party, saved team, or other gear these units still have can be compared, in the same fight. Bursts within 10% count as the same: repeated searches for one party differ by about that much. One party is called better only when it is behind in none of burst, weak spots and fragile units.
- Boss DEF and SPR aren't in the data, so there are no turns to kill. With an event chosen, the card says how high the boss's DEF or SPR may be for the first burst to take all its HP.

## How to fix this
- `lab-fix.js` tries fixes for what the results card calls weak, partly good or fragile: another leader, safer turns, sturdier gear on the fragile units, and one other unit in place of the one the party misses least (never a kept unit or the chosen leader). Each is played on its own with real gear and the same search as the card. Only fixes that make the party safer without adding weak spots are listed, with their price in burst. It takes a minute or two and runs only when asked.
- Replacements come from the units "Pick units from" allows. Up to 40 are looked at quickly, in two places; the best two get real gear and the full search.
- "Try it" puts a fix in with the turns it was played on, and "Undo this fix" puts gear, units and turns back. What a party's turns were asked to look after is kept (`lab.wants`), so "Look for better turns" doesn't drop it.

## How a plan is judged
- Setup, burst, recover, burst again. The first full burst (turn 3 unless you choose 2 or 4) counts most: every attacker's limit burst in one turn. Then how strong and how soon the next full bursts are.
- Damage outside those turns hardly counts. A turn where the party takes less than 50% off the damage costs up to a fifth. Once-per-battle moves cost a little, so they aren't wasted.
- A unit marked "Supports" need not burst.
- Boss attacks are not simulated: the planner checks that protection is up, not that the party survives.
- Limit bursts of a turn are tapped together. The chain comes from the hit frames in F_LIMITBURST_MST (`tools/lab-export/chain.py`) and the rules in the companion's Chaining guide. Rhus, Lasswell and Taivas share the same frames, Rain & Lasswell hit on those and halfway between, and Daisy and Fina share theirs.
- To check in game: whether real taps line up that well, and how long Torrent Footwork lasts (taken as four turns from the data).
- `kits.json` with `classic: 1` gives the older rules, which `check-lab.mjs` compares with the reference plans.
- Other units' moves are read by a program, not checked by hand. 165 of 172 limit bursts match the companion's text. Not counted: esper (evoke) limit bursts, Tifa's second form, Neo Exdeath's second form; morale counts as 100%.
- A tank that isn't covering costs 3% a turn, a healer that isn't healing 1.5%.
- Team Builder: "Add to my box" (one unit) and "Add party to my box" keep units with the form, level and gear they have there.
- Two pages, one job each. **Team Builder**: who, which gear, which boss. **Turn planner**: how to play that party (damage, strengths and weaknesses, turns). `#/turns` without a party opens the one in the Team Builder.
- Team Builder, "How to pick": **Quick** is the companion's own auto-pick, unchanged. **Deep** (`lab-deep.js`, search in `lab-team.js`; without the page: `node tools/lab-team.mjs 5 T,H`) plays whole fights: up to 60 starting parties, then replaces the member that matters least in the best few. About four minutes. It is the best party found, not a proof. Kept units stay, at most one unit (the friend) may come from outside your units, and your party stays until you choose one from the list. "Keep these five, find the best sixth" is the same search with five units locked. Two forms or copies of one unit never join together.
- Must-haves (physical cover, magic cover, healing, auto-revive) come from the event's data and can be changed. They count the turns each is done, whoever does it; "Find the best turns" afterwards does not keep to them.
- Bosses (`site/app/lab-boss.js`, from `data/team-events/`): race, element resistances and break immunities count in the damage and the plan; fixed damage, attacks that can't be covered, dispels and ailments are listed as warnings. With several bosses the resistances are averaged. Boss DEF and SPR aren't in the data, so the damage compares parties and can't say on which turn a boss falls.
- Reasons (`site/app/lab-why.js`): every move and every piece of gear is taken out in turn and the fight played again; what gets worse is its reason. Gear cards also list each bonus with a condition ("with two weapons") as working or not used. "Strengths and weaknesses" grades burst, next burst, leader, physical and magic hits, healing, revive, boss breaks.
- `shore()` in the same file runs after every long search: slots that add nothing go to protection, healing and breaks, repeats are taken out, and the burst stays within 0.2%.
