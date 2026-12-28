# Lorewalk: Game Design Document

This document records every game design decision for the Lorewalk PWA. Keep it current as the design changes. The design for the Unity and Android game lives in the CLAUDE.md of the parent project.

---

## POI System

### Two modes
- **Offline mode**: the map shows the 148 curated landmarks at once, and needs no GPS. A tap on a pin checks in. This mode serves local development and testing.
- **Online mode**: the `get_pois_near` RPC fetches the landmarks from Supabase for the full island. The bundled list shows until the fetch returns rows. The player checks in by GPS.
- Both modes add the imported places from `public/pois/sg-places.json`. See "POI tiers".

### POI tiers
The goal: a player in any part of Singapore finds something to do within a 5-minute walk. A 5-minute walk is about 400 m on foot, or about 300 m in a straight line. The first 117 landmarks put only 6% of the bus stops in Singapore within 300 m of a POI. Three tiers fill the map.

| Tier | What it is | Count | XP | Egg chance | Pin |
|---|---|---|---|---|---|
| Landmark | A curated place with a written description | 148 | 5 to 10 | Always | Full size, always on the map |
| Marker | A small heritage site: an NHB historic site, a national monument, a heritage tree, a memorial, a public artwork, a place with a Wikipedia article, or an NEA hawker centre | About 1,550 | 3 | 35% | 62% of full size |
| Spot | A local place: a park, a garden, a place of worship, a library, a community club, a food court, or a kopitiam | About 1,850 | 2 | 10% | 50% of full size |

- **Coverage**: with all three tiers, 70% of the bus stops have a POI within 300 m, and 80% within 400 m. The daily finds cover the rest. See "Daily Activities".
- **Pins**: a marker or a spot shows only within 1.3 km of the middle of the screen, and only from zoom 14. The map draws the nearest 160 of them. `poisInView()` in `src/lib/places.ts` holds the rule.
- **Heartland landmarks**: the first 117 landmarks stood mostly in the city centre, so a player in a housing town had one landmark or none. On 2026-12-11, 31 more landmarks (sg-118 to sg-148) went into towns such as Sengkang, Yishun, Serangoon, and Choa Chu Kang. Every housing town except Tengah now has at least two landmarks. Each one is a known town park, a hawker centre, a place of worship, or a heritage site, so the town gets a mix of types. When a new town grows, give it landmarks too.
- **Squads**: a squad goes on an expedition to a landmark only. A player cannot claim a marker or a spot. Lost Lore stands at landmarks only, and never at a Religious landmark. See "Lost Lore".
- **Progress**: a check-in at any tier counts for the streak, the achievements, and the visit history.
- **Credit**: the panel names the publisher of an imported place, such as "Source: National Heritage Board". A place with a Wikipedia article shows the first lines of the article.
- **Why the egg chance is low**: a street can hold ten markers. With an egg for each check-in, the egg slots fill in one street.

### Where the imported places come from
`tools/poi-import/build_places.py` builds `public/pois/sg-places.json` from open data. Run it again to refresh the data. `tools/poi-import/README.md` holds the steps and the licenses.

- **data.gov.sg**: NHB historic sites and national monuments, NParks heritage trees and parks, STB tourist attractions, URA conserved buildings, NLB libraries, PA community clubs, and NEA hawker centres.
- **Wikidata**: each place in Singapore that has coordinates and an English Wikipedia article.
- **OpenStreetMap**: historic sites, memorials, history and nature boards, public artworks, museums, places of worship, parks, bus stops, playgrounds, food courts, and kopitiams.

The script drops an imported place that lies within 40 m of a place it already has. It also drops a place with the same name within 500 m. The curated landmarks go first, so no imported place sits on a landmark. The OpenStreetMap food courts and kopitiams go last, so a coffee shop never takes the ground of a temple or a monument. The filters are heuristics. Read the file before a public launch, and remove what does not fit.

### Categories, changed 2026-11-29
There are 6 categories: Heritage, Landmark, Museums & Arts, Religious, Nature, and Food.

- **Museums & Arts**: Museum and Arts were two categories before. Museum held only 62 places, mostly in the city centre. Only 5% of bus stops had one within 400 m, so a Museum squad almost never got its affinity bonus. The merged category keeps the id `arts`, and its label names both. `normalizeProfile()` moves each egg, creature, visit, and node of an older save from `museum` to `arts`. The icon is a framed picture, and the map pin is an easel.
- **Balance**: Nature holds about 28% of the places, Food 18%, Religious 16%, Landmark 14%, Heritage 13%, and Museums & Arts 11%. Nature is the largest because Singapore is a city of parks.

### The Food category, added 2026-11-29
Hawker food is a large part of daily life in Singapore, and a hawker centre or a kopitiam stands in almost every HDB estate.

- **Places**: an NEA hawker centre is a marker. A food court or a kopitiam from OpenStreetMap is a spot. The Wikipedia hawker centres, such as Maxwell and Newton, are Food markers. They were Heritage before.
- **Landmarks**: Lau Pa Sat and Tekka Centre are Food landmarks. They were Heritage before.
- **Food nodes stay**: a hawker centre still gives food for the pantry. A check-in and a food node are two separate rewards at one place.
- **Creatures**: a Food egg hatches a hawker cat, a myna, or a sparrow. See "Creatures by category".
- **Lost Lore**: a Food landmark holds lore, like every landmark that is not Religious.

### POI types
- **Permanent POIs**: fixed places. The pin takes the colour of its category.
- **Temporary POIs**: event POIs with an expiry time. The pin is purple. The stops of the trail of the week are temporary POIs.

### Marker visual states
| State | Appearance |
|---|---|
| Default | Coloured ring + category icon |
| Hovered | Scaled up (1.2×) + name tooltip above |
| Visited | Green ring + 😊 emoji |

---

## Check-in Mechanic

Geocaching inspires this mechanic. A player checks in at a POI to mark it as visited and to earn points.

### Offline mode
- The POI detail panel always shows the "Check in" button.
- The check-in needs no GPS proximity. This helps testing, and it lets a player log a visit after the fact.
- `localStorage` holds the visited state, under the key `lorewalk_visited_pois`.

### Online mode
- The player can check in only within **50 metres** of the POI.
- The detail panel shows the current distance and updates it as the player moves.
- Past 50 m, the panel shows "Get within 50m to check in (currently Xm away)".
- The visited state will sync to Supabase per player later. Nobody has built that yet.

### After the check-in
- The marker turns to a green ring with 😊 at once. The page does not reload.
- The detail panel switches to the confirmation state: "😊 You visited this place!".
- The reward screen shows the XP and, when an egg slot is free, the new egg.
- Places can stand within 50 m of each other. One arrival then shows one reward screen, with each place by name and the sum of the XP. A check-in that comes while the screen is open joins it.
- The player receives points. These points will feed the creature planter slots later.

---

## Daily Activities

Each of these changes with the day, so a street that the player knows still holds something new. All of them use Singapore time, and all of them are the same for every player.

### Food at hawker centres
- A food node shows at a hawker centre, a food court, or a kopitiam. The places file holds about 710 of these food spots. Each food spot is also a Food place where the player can check in. See "The Food category".
- Up to 5 idle food nodes show near the player. The game takes the 10 nearest food spots within 1.5 km, and the date selects which of them hold food. The date also selects the dish.
- A food spot gives one node in a day. After the creatures bring its food home, the spot stays empty until the next day.
- A node with creatures on the way stays on the map, wherever the player goes.
- **Food tiers**, added 2026-12-07: the XP of a dish sets the creature power that a trip needs. A creature has 5 power for each level, and a node takes 2 creatures at most. `foodPowerRequirement()` in `src/data/foods.ts` holds the table.

  | Tier | XP | Power | Share | Dishes |
  |---|---|---|---|---|
  | Snack | 10 | 5 | 42% | Curry Bun, Kacang Puteh, Ice Cream Sandwich, Muah Chee, Kueh Tutu |
  | Basic | 20 | 8 | 31% | Kaya Toast, Roti Prata, Satay, BBQ Chicken Wing, Lontong, and 8 more |
  | Main | 35 | 10 | 23% | Nasi Lemak, Chicken Rice, Mee Rebus, Laksa, and 6 more |
  | Premium | 50 | 14 | 4% | Chilli Crab, Durian Pengat |

  A snack is the only food that one level 1 creature gets alone. Before this change, the Basic tier needed 6 power, so it needed the same team as the Main tier. On 2026-12-09, Satay moved from Main to Basic.
- **Food weights**, added 2026-12-08: the hash of the date picks a dish by weight, not with an equal chance for each dish. Low tier food is common and premium food is rare. The weights apply to a food node, a daily find, and the streak chest. `pickFood()` in `src/data/foods.ts` holds them. The "Share" column shows how often a tier comes up. The dishes of a tier split the share of the tier equally, so a new dish does not make its tier more common. Before 2026-12-09, each dish had a fixed weight, and a tier with more dishes came up more often.
- **A snack for a new player**: a new player can have creatures that clear only a snack, such as the starter creature alone. If no idle node near this player holds a snack, the nearest idle node becomes a snack. The rule stops when the two strongest creatures together clear a Basic dish. `onlySnacksInReach()` in `src/lib/profile.ts` holds the test.
- **The creatures bring the food home by themselves.** When a food trip ends, the food goes to the pantry and the creatures get its XP, with no tap on the map. One reward screen shows every food that came home together. A trip that ended while the app was closed pays out when the app opens. Before 2026-11-29, the player had to tap the node and then Collect. `collectReturnedFood()` in `src/lib/profile.ts` holds the rule. A Lost Lore search and a squad expedition still need a tap.
- Without a GPS fix, the middle of the map takes the place of the player.
- 85% of the bus stops in Singapore have a POI or a food spot within 400 m.
- `spawnFoodNodes()` in `src/lib/profile.ts` holds the rules. Before this change, 15 food nodes stood at landmarks across the island, so a player far from a landmark saw none.

### Daily finds
- A find is a small pickup: coins, and sometimes a dish. The player walks within 50 m, and the game picks it up and shows a toast. In offline mode a tap picks it up.
- Finds lie at public spots: bus stops, playgrounds, and fitness corners. The places file holds about 6,400 of these, at most one in each 120 m square. Each bus stop in Singapore has one within 300 m.
- The map splits into cells of about 440 m. On each day, 65% of the cells hold a find. The date selects the cells and the spot in each cell.
- **Night finds** show only at night, in 30% of the cells. They give more coins.
- **Rain finds** show only while it rains near the player, in 40% of the cells. They always give a dish.
- A find shows within 900 m of the player. `dailyFinds()` in `src/lib/places.ts` holds the rules.

| Find | Shows | Coins | Dish |
|---|---|---|---|
| Find (✨) | All day | 4 to 10 | 20% |
| Night find (🌙) | At night | 12 to 20 | 35% |
| Rain find (☔) | In the rain | 8 to 14 | Always |

### Trail of the week
- Each week, from Monday to Sunday, one planning area holds a trail of 5 stops. The week selects the area and the stops. An area needs at least 10 markers.
- A stop is a temporary POI with its own id. A player can therefore check in at a stop that stands on a marker they visited before. The stop takes the place of that marker for the week.
- A stop gives 8 XP and always an egg, if a slot is free. The fifth stop also gives 60 coins.
- A purple chip on the map names the area and the count of visited stops. A tap shows the nearest open stop.
- `trailOfTheWeek()` in `src/lib/places.ts` holds the rules. The trail needs no server. A hand-made event still goes in the `temporary_pois` table.

---

## Map

- **Default zoom**: 14. The wider view fits more POIs on screen.
- **Default centre**: Singapore (1.3521, 103.8198), used when the browser has no GPS fix.
- **Player marker**: an indigo dot with a soft halo ring.
- **Tile source**: OpenFreeMap "Liberty" vector tiles. They are free, need no key, and carry 3D buildings and transit POIs. The map tilts 45 degrees for depth. The community funds the tiles, so self-host them or move to a paid provider for high-volume production.
- **Next stop bar**, added 2026-11-27: a slim line near the bottom of the map, above the Weekly Walk and News buttons, shows the one most useful thing to do. The whole bar is one button. `pickNextGoal()` in `src/lib/nextGoal.ts` holds the order. A reward that is ready comes first: an egg to hatch, a squad that is back, then the streak chest. The button opens the tab that holds it. After that comes the nearest landmark that the player has not visited and that is not locked, with its distance. A tap moves the camera there and opens the panel of the landmark. It does not check in. The bar hides while a panel is open, and it does not show when nothing is ready and every nearby landmark is visited. The action sits in a red cap at the end of the bar. For a landmark, the map also draws a dashed red line from the player to it. The line runs straight: it shows the direction, not a route. The bar changes no game rule.
- **Week strip**: the row of step rings for this week sits on the Profile page, below the explorer card. It was on the map until 2026-11-27. A tap opens the journal. On the map, a tap on the step counter opens the journal too.
- **Parchment**: the map is drawn in sepia tones, like a map in the journal. `mapAmbience.ts` moves each colour of the Liberty style onto a sepia ramp and keeps a share of its hue, so water stays blue-grey and a park stays sage. Labels are ink on paper by day.
- **Day, night, and weather**: the map follows the Singapore clock and the real weather from data.gov.sg. The map turns blue at night, and building windows stay lit until people go to bed. Clouds and rain show when the nearest forecast and rain gauge report them. These effects are visual only and change no game rule.

---

## Creature System (built in the PWA)

### Core loop
1. **Check in at a POI.** The player receives an egg that carries the category of that POI.
2. **Walk.** Steps accumulate and advance every incubating egg. While the app is open, it counts steps from the motion sensor and estimates them from GPS at about 0.76 m per step, on every tab. On Android, the phone's step sensor and Health Connect also give the steps of the hours with the app closed.
3. **The egg becomes ready** once it reaches its step requirement.
4. **A toast appears** on any tab. A tap on the toast opens the Creatures tab. The player taps the egg there to hatch it.

### Hatch animation, added 2026-12-19
A tap on "Tap to hatch!" does not show the creature at once. `HatchRewardScreen.tsx` first plays a short scene.

- **Egg**: the egg pops in, wobbles three times, and each wobble is bigger than the last. Three cracks open in turn, each with a click and a short vibration. Then the egg squashes and breaks: a flash, a ring, and pieces of shell.
- **Length**: the scene takes 1.5 seconds for a common creature, 1.9 seconds for an uncommon one, 2.3 seconds for a rare one, and 3 seconds for an epic one. A tap on the screen breaks the egg at once.
- **Uncommon**: a blue "Uncommon find!" stamp lands on the card, a few stars burst out, and the card gets a blue frame. No rays and no confetti.
- **Rare**: gold rays turn behind the egg and the card, stars twinkle, stars and confetti burst out, and a gold "Rare find!" stamp lands on the card. The card gets a gold frame.
- **Epic**: red and gold rays turn in opposite directions, the screen shakes, the flash comes twice, and a second wave of confetti follows. The stamp says "Epic find!" in red.
- **Shiny**: a shiny creature of any rarity also gets the stars.
- **Rarity**: the creature's own rarity sets the scene, not the egg tier.
- **Save**: the save waits until the egg breaks, so the collection behind the scene does not show the creature early. If the player leaves during the scene, the egg stays ready.
- **Reduced motion**: when the phone asks for reduced motion, the screen opens on the card and plays no scene.
- **Sound**: the reveal reuses the two level-up chimes. The sound bank has no hatch event yet.

### Egg slots
- The player starts with **3 egg slots**. All slots incubate at the same time.
- Each check-in awards one egg, as long as a slot is free.
- When all 3 slots hold an egg, a check-in awards nothing. Walking still advances the eggs already held.

### Egg tiers and step requirements
| Tier | Steps to hatch |
|---|---|
| Common | 100 |
| Uncommon | 1,000 |
| Rare | 5,000 |
| Epic | 10,000 |

Each category can give each tier. `TIER_WEIGHTS` in `src/data/creatures.ts` holds the odds. Nature gives the most epic eggs (12%).

**Uncommon**, added 2026-12-26: before, a rare egg needed 1,000 steps and an epic egg 5,000. The uncommon tier took the 1,000 steps, and it took about two thirds of the old odds of a rare egg. The odds of a common egg and an epic egg did not change. An egg from an older save keeps the step count that it came with, so no egg gets a longer walk.

### Starter egg, added 2026-12-07
Every new profile starts with one free common egg. It hatches after 100 steps, so a player far from any place still gets a first creature on the first walk.

- **Origin**: the egg card shows "Starter egg", and the creature shows "From your starter egg". The egg uses the id `starter` (`STARTER_EGG_ID` in `profile.ts`). It takes the first of the 3 egg slots.
- **Category**: the egg gives a common creature of the Landmark category, such as the Orange Cat, the Uwu-bird ♀, or the Plantain Squirrel.
- **One time only**: only `loadProfile()` adds the egg, for a profile that does not exist yet. A deleted account starts again as a new guest and gets a new starter egg.
- **Cloud save**: the egg is not progress. A device that holds only the starter egg still takes the cloud save without a question on the first sign-in.

### First steps guide, added 2026-12-17
A new player meets the game one part at a time, so the map is not full of icons on the first day. Each step shows one short card over the map, with a picture, two lines, and a "Got it" button. The next stop bar below the card points to the thing that the card is about.

| Step | Opens when | What opens | Next stop bar |
|---|---|---|---|
| Egg | A new profile | The starter egg card. Only landmarks within 1 km show. | The nearest such landmark, else the steps that the egg needs |
| Food | The first creature hatches | Food nodes at hawker centres | The nearest dish that the creatures can fetch, such as a snack |
| Places | The first food trip goes out, or a day after the food step began | Every pin, the daily finds, and the trail of the week | The nearest place to check in at |
| Lore | A creature has 25 power, which is level 5 | Lost Lore scrolls | The nearest lore scroll |
| Shop | The first lore card comes home | A card that says what coins buy in the shop | As usual |

- **Check-in works from the start**, at every step. A player who stands near a place checks in, also when its pin does not show yet. A landmark within 1 km shows from the start, so a player who makes an account near one can go there at once.
- **One step at a time**: the guide moves on only after the player closed the card of the step, so no card is skipped. A player who hatches a creature before closing the egg card first sees the egg card, then the food card.
- **Feed tip**: when the first food arrives in the pantry, one more card shows after its reward screen closes. It tells the player to feed the food to the creature. Its "Feed now" button opens the first creature on the Creatures tab, where the player drags the food onto it. The card shows one time. A player who closes it, or who feeds a creature first, does not see it again. The `guide.fed` flag holds this, and an older save starts with it set.
- **The day rule** stops a player with no food nearby from waiting for ever. The places open a day after the food step began.
- **Older saves**: a save from before the guide skips it. The profile field is `guide`, and `normalizeProfile()` sets an old save to `done`.
- **Coins**: the coins from lore buy creature slots and egg slots in the shop. Avatar items stay free. A later change can give some of them a price in coins.
- **Code**: `src/lib/guide.ts` holds the steps and the rules, `src/components/UI/GuideCard.tsx` holds the card, and `MapPage.tsx` hides what the guide has not opened. `e2e/guide.spec.ts` covers each step.

### Creatures by category
`src/data/creatures.ts` holds the roster. The cats are strays (common), community cats (uncommon and rare), and wild cats (epic), each tied to a POI category. Each category has one common cat: the Orange Cat (Landmark), the Grey Cat (Heritage), the Black Cat (Religious), the White Cat (Museums & Arts), the Striped Cat (Nature), and the Kopi Cat (Food). The common cats share one model and differ only in colour. On 2026-12-14 they went from 13 to 6, because a long list of cats in near colours crowded the collection. `normalizeProfile()` turns each cut cat into the kept cat closest to its colour, such as the Tuxedo Cat into the Black Cat, and the creature keeps its level and XP. The **Singapore critters** are the animals that every Singaporean hears in the neighbourhood:

| Species | Model | Category | Tier |
|---|---|---|---|
| Cicada | cicada | Nature | Common |
| Kampung Chicken | chicken | Heritage | Common |
| Uwu-bird ♀, the Asian koel (brown and spotted) | koel | Landmark | Common |
| Red Junglefowl | chicken | Nature | Rare |
| Uwu-bird ♂, the Asian koel (black, with a red eye) | koel | Landmark | Rare |
| Green Parrot, the long-tailed parakeet that flocks over the rain trees (green, with a rose cheek, a red bill, and a long blue-green tail) | parakeet | Landmark | Common |
| Hornbill, the oriental pied hornbill that many Singaporeans call a toucan (black and white, with an ivory bill and a yellow casque) | hornbill | Nature, and Landmark too | Epic |
| Emperor Cicada | cicada | Nature | Epic |
| Zebra Dove, the merbok of the old bird-singing corners (grey-brown, with dark bars) | koel | Heritage | Common |
| Rock Pigeon, as in the temple forecourts (grey) | koel | Religious | Common |
| House Crow, the raider of the hawker trays (black, with a grey collar) | koel | Food | Common |
| Black-naped Oriole (bright yellow) | koel | Nature | Common |
| Olive-backed Sunbird, in the gardens around the museums (olive, with a yellow belly) | myna | Museums & Arts | Common |
| Changeable Lizard, the garden lizard (olive, with dark spots) | gecko | Nature | Common |
| Common Palm Civet, the musang in the roofs of old shophouses (grey-brown, with a dark mask and three back stripes) | civet | Heritage | Rare |
| Banded Bullfrog, which moos from the drains after rain (round and brown, with a tan band on each side) | frog | Nature | Common |
| Plantain Squirrel (brown, with a rusty belly and a bushy tail) | squirrel | Landmark | Common |
| Long-tailed Macaque, as at MacRitchie and Bukit Timah (grey-brown, with a pale pink face) | macaque | Nature | Uncommon |
| Collared Kingfisher, by the canals and the mangroves (turquoise above, white below, with a long black bill) | kingfisher | Nature | Uncommon |
| Sunda Pangolin, in the nature reserves (brown scales, with a pale face) | pangolin | Nature | Epic |
| Cicak, the house gecko on every HDB wall | gecko | Heritage | Common |
| Tokay Gecko (blue-grey with orange spots) | gecko | Nature | Rare |
| Water Monitor, the Malayan water monitor of Sungei Buloh and the canals (dark, with bands of pale yellow spots) | monitor | Nature | Uncommon |
| Javan Myna (black, with white wing patches) | myna | Food | Common |
| Common Myna (brown, with white wing patches) | myna | Food | Uncommon |
| Tree Sparrow (Eurasian tree sparrow, with a chestnut cap and a black cheek spot) | sparrow | Food | Common |
| Smooth-coated Otter, as at Marina Bay | otter | Landmark, and Nature too | Epic |
| Small-clawed Otter, along the mangroves of Pulau Ubin | otter | Nature | Rare |
| Temple Tortoise, as in the temple ponds | tortoise | Religious | Epic |
| African Land Snail, the giant snail on the footpath after rain (a tall shell with dark streaks, and eyes on stalks) | snail | Nature | Common |

The Food cats wait for scraps under the hawker tables: the Kopi Cat (common), the Teh Tarik Cat (rare), and the Durian Cat (epic). The Durian Cat holds a durian by its stem in its mouth. In the same way, the Fishing Cat of Nature holds a fish across its mouth. `src/lib/catModel.ts` builds both. The mynas and the sparrows pick at the trays. A myna or a sparrow hops with both feet together.

A species can hatch in more than one category: `alsoIn` in `src/data/creatures.ts` lists the extra ones. The Smooth-coated Otter uses it, so a nature egg can hatch it too. The Hornbill uses it the other way, so a landmark egg can hatch it too. The Ear-tipped Cat of the landmarks also hatches from a religious egg, as the uncommon find of that type.

**Every category has a species of every tier**, added 2026-11-29. Before, only Nature and Food had an epic, and Religious had no rare. An epic egg from such a category hatched a random epic, which was mostly a Nature wild cat. The new species fill the gaps: the Temple Cat (Religious, rare), the Shophouse Cat (Heritage, epic), and the Museum Cat (Museums & Arts, epic), next to the otter and the tortoise above. Keep at least one species of each tier in each category. `e2e/hatch.spec.ts` checks it.

**The uncommon species** were all rare before 2026-12-26: the Ear-tipped Cat and the Fat Cat (Landmark), the Bobtail Cat (Heritage), the Long-haired Cat (Museums & Arts), the Water Monitor, the Long-tailed Macaque, and the Collared Kingfisher (Nature), and the Common Myna (Food). A creature that a player already holds stays in the collection.

A species can carry an `about` text, a short field-guide entry that the detail view shows. The text names the real species and its Latin name, so a short game name such as "Hornbill" or "Green Parrot" still tells the player which bird it is. The Hornbill, the Green Parrot, and the African Land Snail have one. The text of the snail also tells the player not to touch a real one, because it can carry a parasite. The text is an i18n key, so it needs a translation in each language.

A critter has its own procedural model in `src/lib/animalModels.ts`. The civet, the squirrel, the macaque, and the pangolin walk like the otter, and the pangolin walks at half its pace. The bullfrog hops, and at rest it puffs out its throat. The snail glides on its foot, and at rest it pulls in its eye stalks now and then. Two species can share one model in different colours: the dove, the pigeon, the crow, and the oriole use the koel model. The cats share the rigged cat model. The first critter build named the male koel "Asian Koel" and the female "Speckled Koel". The next build named them "Asian Koel ♂" and "Asian Koel ♀". On 2026-12-11 the koels took the name "Uwu-bird", after the call. Many players do not know the official name, but every Singaporean knows the uwu bird. `normalizeProfile()` renames all four older names, and the creature keeps its level and XP.

An older roster held species such as the Stonewarden (a statue) and the Luminary. `normalizeProfile()` turns each creature of a species that no longer exists into the critter of its POI category, and the creature keeps its level and XP. The four legendaries (Merlion, Stone Lion, White Tiger, Singa) are gone as well. None of them could hatch.

### Creature storage cap (from Pikmin Bloom)
- A cap limits the collection: `creatureCap = 20 + (level − 1) × 3 + shopBonus`. A level 1 player holds 20 creatures, and a level 10 player holds 47. Before 2026-12-26 the formula was `6 + (level − 1) × 2`. Eggs hatch quickly, so 6 spaces filled in the first days. The Creatures tab shows it as **"Collection X / Y"**.
- When an egg reaches its hatch threshold and storage is full, it **stays a ready egg** and holds its egg slot. It hatches once the player makes room.
- To free a slot, **release** a creature through the ✕ on its card and confirm. To raise the cap instead, level up or buy storage in the shop. This creates curation decisions and a coin sink.

### Design rationale
Pikmin Bloom grows seedlings from pedometer steps. Lorewalk splits the progress in two. A **visit** to a place gives the egg, because a visit is the core action. **Steps** hatch the egg and count toward the Monthly Step Goal. A web page cannot read the phone's own step count, and it gets no motion events in the background. In a browser, the app therefore counts steps from the motion sensor and from GPS only while it is open. On Android, `src/lib/stepSensor.ts` reads the hardware step counter of the phone, and `src/lib/health.ts` reads the steps that Health Connect holds. Both give the steps of the hours with the app closed.

### Future creature features
- **Bonding XP**: a visit to a POI with a creature equipped raises the bond level.
- **Evolution**: a bond level unlocks a new visual form.
- **Expeditions**: send creatures on timed away missions for extra rewards.
- **Storage cap**: limit the collection size to create curation decisions.
- **Duplicate handling**: a second copy of a species could merge its bond XP into the first.

---

## UI and UX Decisions

- **Theme: a field journal**, decided 2026-11-27. The app looks like the scrapbook of an explorer on smooth cream paper: hairline edges, strips of striped tape, sticker outlines, and red stamps. There is no dark mode. This look replaced the frosted glass and the quiet green accent that the app had before. The first version of the look had ruled paper, heavy ink outlines, and index tabs. The "Vellum and Scrapbook" mix replaced it on the same day.
- **Colour tokens live in `src/lib/theme.ts`.** Import them. Do not hardcode a hex value.
  - `paper`, `paperLight`, `paperCard`, and `paperShade` are the paper tones.
  - `line` is the hairline of a card. `edge` is the hairline of a tag, a button, or a panel.
  - `ink`, `inkSoft`, and `inkHint` are the text colours. All three pass the contrast check on paper.
  - `stamp` is red ink. It marks stamps, alerts, destructive actions, reward moments, and the open tab.
  - `forest` shows progress and success. `ochre` shows coins, tokens, and Premium. `indigo` shows links.
  - `accent` equals `ink`. Headings, selection, and filled buttons use it.
  - `categoryColors` and `categoryCss(category)` hold one colour per creature type (POI category). The colours are muted, like watercolour washes. The 3D map pins, the map companions, and the collection grid all read them.
- **Surfaces live in `src/lib/paper.ts`.** `paperPage` is the page. `paperPanel` and `paperSheet` are the panel and the sheet over the map. `paperTag` is a tag. `paperCardStyle` is a card. `SCRIM` is the dark veil behind a sheet. Do not add a colour gradient or a soft drop shadow.
- **Tracing paper over the map**: `hudTag` and `vellum()` in `paper.ts` are the one place that uses a blur. The controls that float over the map and the tab bar are about 72 percent solid, with a light blur of the map behind them. Tune `HUD_ALPHA` and `HUD_BLUR` there. Cards, panels, and pages stay solid.
- **Building blocks live in `src/components/UI/Journal.tsx`**: `PageHeader`, `SectionTitle`, `NoteCard`, `Stamp`, `Postmark`, `InkButton`, `Mono`, `Chip`, `BackButton`, and `CloseButton`. Use them before you write a new inline style.
- **One close button and one back button**, decided 2026-11-27. Both are a 36 px white paper tag in a 44 px touch area. `CloseButton` shows a cross and puts a sheet, a panel, or an overlay away. `BackButton` shows an arrow to the left and goes from a page to its parent page. The app had six different drawings of these two buttons before.
- **The back button of the phone**, decided 2026-12-23. A press closes the top sheet, dialog, or overlay. With nothing open, Settings and the character designer go to the Profile tab, and every other tab goes to the map. On the map, the first press shows the toast "Press back again to exit", and a second press within 4 seconds leaves the game.
- **Line icons live in `src/components/UI/Icons.tsx`.** A control or a label uses a line icon in the pen of the tab bar. A reward or an item keeps its 3D render. Each creature type has its own icon: a temple front for Heritage, a map pin for Landmark, a framed picture for Museums & Arts, a dome for Religious, a leaf for Nature, and a bowl with chopsticks for Food. The Food pin on the map is a round hawker table with two stools and no dish, so it does not look like a food node. `CategoryBadge` shows the icon as a round sticker on a wash of the type colour.
- **Chips**: a `Chip` is a small paper tag with an icon and a short typed word. It shows one fact about a thing.
- **No flavour text**, decided 2026-11-27. A page shows its title and no line above or below it that only sets a mood or says the title again. The "Field journal, Singapore" line above each title and the one-line subtitles of the shop, the news, and the journal are gone. A line that explains a rule stays, such as the squad explanation.
- **Edit marks sit on the thing that they edit.** On the Profile tab, a pencil sticker on the corner of the avatar photo opens the character designer. The name is a button that renames the player, with a small pencil after it. No other icon stands next to the name.
- **Fonts**: Fredoka is the display font and the body font. DM Mono is the typewriter font for captions, counters, and labels. The app uses the weights 400, 500, and 600 only. Text uses seven sizes: 11, 12, 13, 15, 19, 24, and 28 px (`TYPE` in `paper.ts`). An ESLint rule rejects any other `fontSize`. An emoji that stands in for an icon can be 48 or 64 px. The level number on the level-up stamp is larger, because it is part of the stamp art.
- **Shapes**: every button, tag, and map marker has a 10 px corner (`RADIUS` in `paper.ts`), so no control is rounder than another. A card has 6 px and a note panel has 12 px. A circle is only for an avatar, a ring, a dot, a level sticker, or a colour swatch. An edge is a 1 px hairline. A strong ink outline is only for a selected item. A feature card can sit a little crooked.
- **Tape and stickers**: `tape` and `TAPES` in `paper.ts` give striped washi tape in mint, mustard, and coral. A note has at most one strip. A creature or an egg has a white edge, like a die-cut sticker (`STICKER`). A shiny creature has an ochre edge.
- **Pages cover the map.** The map stays mounted under every tab, and its 3D layers stop their frame loop while a page covers it. A page is opaque paper, so the map does not show through.
- **Creature collection is a specimen album.** Each creature sits on a card with a wash of its type colour, in a 3-column grid. The card shows the name and the field-guide number. The level is a red sticker on the edge of the card, and every second card has a strip of tape. A round postmark at the top shows how many species are recorded. A row of round type stickers, each with the icon of its type, filters the grid. Below it, the "Field guide" section shows each species that the player has not hatched yet as a grey outline with its number. A species counts as recorded while the player holds one creature of it.
- **The Field view**, added 2026-12-21 as a first test. A "Cards" and "Field" switch above the collection changes the view, and the device keeps the choice. The Field view shows the creatures at home on a small meadow, as live 3D models. A creature on a trip is away and does not show, and a line below the meadow counts the creatures that are away. A tap on a creature makes it hop and opens its detail view, where the player feeds it. The type stickers filter the meadow too. The view is part of the Creatures tab, not a fifth tab, so the bottom navigation keeps 4 tabs. The meadow holds 12 creatures at most, the newest first.
- **Reward and Premium moments use red stamp ink and ochre**, not the ink accent. The contrast marks a reward as different from ordinary navigation. This covers the reward screen, the level-up screen, the hatch reveal, and the purchase buttons.
- **Bottom navigation**: 4 tabs. Map, Creatures, Squads, Profile. Squads replaced the old Expeditions tab. The tabs sit in one floating bar of tracing paper. The open tab has a lighter patch and a red line below it. See "Squad against expedition" below.
- **POI detail**: a paper panel that slides up from the bottom, with a drag handle. A row of chips at the top shows the type, the tier, the points, and the distance when online. Each chip has an icon. Below the chips, the panel shows the name, the description, a learn-more link, and the check-in button.
- **Mode toggle**: an "Online mode" switch in Settings, under Connection. `localStorage` keeps the choice. Online mode is the default. A player who never touched the switch starts online. Offline mode is a test mode: a tap on a landmark checks in, and purchases are simulated. The switch stays off the map, so a player does not see a test tool on the main screen.
- **Feedback**: the app uses two patterns only.
  - The **reward screen** (`showReward`) shows a real payout: a check-in, an expedition, a Lost Lore search, a food node, a Step Token, or a chest.
  - The **toast** (`showToast`) shows a small update: held-landmark coins, a purchase message, a locked landmark, or a ready egg. A toast can carry a route, and a tap on it opens that route.
  - Do not add a local flash message or a one-off toast.
  - A tap during the reveal skips to its end. The card then shows every reward in its final state, with no animation. Before 2026-12-24 the tap played the reveal again at a higher speed, so the big icon bounced in a second time, and the reward looked like it opened twice.
  - A reward screen never scrolls as a page. A long list of rewards sits in a window inside the card, and the window follows each reward as it shows.

---

## Monetisation (from the Unity game, and it applies to the PWA too)

- **Free tier**: a limited POI set, starter creatures only, and basic evolution.
- **Premium**: all POIs, unlimited creatures, the full evolution tree, exclusive landmark creatures, and the physical **Step Tokens** below.
- **Coin shop (IAP)**: cosmetics, extra planter and expedition slots, and convenience items. Never pay-to-win.

### Premium pricing (decided 2026-07-17, figures in SGD, Singapore is the first market)

Geocaching Premium anchors the price. It costs USD 39.99 per year, about SGD 54 per year or SGD 4.50 per month. Its standalone monthly plan costs USD 6.99, about SGD 9.50 per month.

The Geocaching tier is digital only, so its price covers no physical fulfillment. Lorewalk Premium does cover fulfillment once the Step Tokens ship. The price therefore needs headroom over the digital-only SGD 15 per year figure that this document used before.

The exact price waits on a real supplier quote. CLAUDE.md's "Monetisation costs" section holds the landed-cost numbers that any price point has to clear. A coin costs about SGD 13.50 at 30 pieces and about SGD 1.70 at 500 pieces, per the supplier pages of 2026-11.

### Step Tokens (the flagship Premium perk), monthly since 2026-12-20

Lorewalk rewards a walk at any place. A player in Bedok who walks to work must earn the same reward as a player who goes to a landmark. The reward therefore counts steps, not places.

- **Monthly Step Goal.** A player who walks 200,000 steps in a calendar month reaches the goal. That is about 6,500 steps each day. `MONTHLY_STEP_GOAL` in `src/lib/stepTokens.ts` holds the number.
- **Goal month.** A month counts only if the player has Premium in that month. A free player sees the same progress bar, and the month counts when the player subscribes before the month closes.
- **One token for each goal month.** Each goal month earns a **real metal token** with the design of that month. The January token is different from the February token, so a player collects a set over the year.
- **Pickup in the next 3 months.** A month's steps are final only when the month ends. The player takes the pickup code of a goal month from the first day of the next month, and picks the token up at a Community Walk in one of the 3 months after the goal month. A player who walks the goal in January can pick the January token up at the walk in February, March, or April. After that the token is gone. The window caps the spare stock of each design at 3 months.
- **Missed walks.** A player who misses a walk keeps every token that is still in its window, and can pick up two or three at one walk.
- **No Premium needed at the pickup.** The goal month already needed Premium. A player who stops Premium keeps the tokens of the months that they paid for.
- **A coin, not a medal.** The item is a die-cast challenge coin with two sides and no ribbon. A walk is not a race, and a ribbon medal is too much for it. The app says "token", because "coins" is the name of the soft currency.

Why the goal is a month, and why only Premium months count:

- **Income.** A token costs real money. If free months counted, a player could walk for a year and subscribe for one month to collect. A goal month with Premium means that each token has a paid month behind it.
- **A moment.** A goal for each month gives the player something to reach, and it lines up with the monthly bill and the monthly event.
- **Faked steps.** The phone reports the steps, and the server cannot check them. The server can check the calendar and the entitlement. A player who fakes steps still needs a paid month for each token, and still comes to the event in person. Faked steps are then a fairness problem, not a cost.

The cost of the goal: a month with 190,000 steps counts as nothing. The player sees the bar and knows the number, so the rule is clear.

The cost of the design: a player can get 12 tokens in a year, not 4 as with the ladder of 2026-11-28. Each month needs its own production run, with its own dies. CLAUDE.md "Monetisation costs" holds the numbers.

The app side:

- `profile.stepGoalMonths` holds each goal month as `YYYY-MM`. `withStepGoalMonths()` adds a month. It runs when the steps change, when Premium starts, and when the app loads a save.
- A month can still count in the first 7 days of the next month. The phone gives the steps of the last 7 days, so a goal that the player reached on the last day is not lost.
- `profile.stepTokens` holds a pickup code for each goal month that the player claimed. `tokenState()` in `stepTokens.ts` gives the state of a goal month: earning while the month runs, ready or claimed in the 3 months after it, and missed after that.
- `StepTokensSection.tsx` shows the steps of the month, a row for each token that is ready, and the tokens of the last 6 months on the profile page. The detail sheet of a claimed token shows the pickup code as a QR code, with the `qrcode` package that the friend invite already uses.
- **Designs**: `StepTokenSvg.tsx` draws the token of a month. A month in `TOKEN_ART_MONTHS` (`src/data/stepTokenDesigns.ts`) shows the picture at `public/tokens/<YYYY-MM>.png`. Any other month shows a drawn placeholder with the month and the year. Add the picture of each design before its month starts.
- The server keeps its own list of goal months. The `record_step_goal` RPC adds an open month for a player with an active entitlement. The `claim_monthly_token` RPC checks that list and the window of 3 months, then returns a pickup code. Staff scan the code with `redeem_monthly_token`, and the answer names the month, so staff hand over the right design. `supabase/migrations/20261220000000_monthly_step_tokens.sql` holds both functions.
- A goal month that the player reached without a connection does not reach the server after the month closes. The app then shows a token that the server refuses.

Still open: the supplier and the 12 designs. `monthly-physical-reward.md` holds the design brief. No staff tool calls `redeem_monthly_token` yet. The app shows no reward screen at the moment a month reaches the goal.

### Designs that came before, 2026-11-28

Four designs came before the monthly Step Tokens. They are here so that nobody builds them again without a reason.

- **A token for a count of goal months**, from 2026-11-28 to 2026-12-20: a token at 1, 3, 6, and 12 goal months, then every 6 months, with one design for every player. It cost 4 tokens in the first year and one production run. The owner chose a token for each month instead, with its own design, so that every goal month has its own reward. The `step_token_claims` table and the `claim_step_token` and `redeem_step_token` functions are still in the Supabase project. Nothing calls them.
- **A new medal each month**, each with a Singapore dish and a festival. It needed 12 production runs each year, and festivals such as Hari Raya move to a different month. The monthly Step Token brings back the 12 runs. A design can still avoid a festival with a moving date.
- **A medal for a count of finished trails of the week.** A trail is in one area of Singapore, so a player far from that area got nothing for a week of walks.
- **A medal for a sum of steps over a lifetime.** It gave no goal to reach and no reason to stay subscribed between two medals.

The app also had a drawn medal for 100,000 steps in a month, next to the physical one. One set of rewards is enough, so its code and its 12 drawings left the app. The `medal_claims` table and the `claim_medal` and `redeem_medal` functions are still in the Supabase project. Nothing calls them.

### Community Walk (the monthly event)

Lorewalk does **not** mail tokens. A player picks a Step Token up in person at the Community Walk, a monthly event in Singapore that is listed on Meetup:

1. **Community 5k walk.** The walk is open to anyone and is not gated behind Premium. The walk itself draws the community. The token is the Premium hook.
2. **Free drinks** afterwards.
3. **Token pickup.** A player shows the QR code of each token that is in its pickup window. Staff scan it, and the scan names the month, so the player takes the token with the design of that month. **parkrun** uses the same model: the app tracks the achievement, and the player claims the physical reward face to face at a recurring meetup, not by mail.

In-person pickup removes shipping and customs completely. There is no address to collect, no courier, and no international fulfillment. It trades all of that for **event ops**: a monthly Meetup listing, a venue and a walk route, and a drinks budget in Singapore. Token ordering is **still unbuilt** and needs a chosen supplier before it can go live.

### Shop (built, coins only so far)

The shop has one entry point: the coin capsule. The map HUD and the Squads tab both show it, and it opens `ShopPage` as a bottom sheet. The shop has no route. It spends the soft **coin** currency, which the player earns from expeditions and held landmarks.

- **+3 creature slots**: costs `60 + 60 × (bonus / 3)`, which climbs with each purchase.
- **+1 egg slot**: costs `120 × (slotsBought + 1)`, capped at `MAX_EGG_SLOTS_CAP` (6).

Each coin pack has its own icon, so a bigger pack looks bigger: a few coins, stacks of coins, a pouch, and a chest. Coin packs for real money have code, but no store product exists yet. The server records each verified purchase in `coin_grants`, and the client adds the coins from that record. A coins-only shop already closes the earn-and-spend loop. The current costs are tuned for development. Rebalance them together with the duration and rate constants before launch.

### Premium entitlement (payment integration scaffolded, not live yet)

`PlayerProfile.isPremium` in `src/types/index.ts` gates the `Poi.premiumOnly` landmarks through `isPoiLocked()` in `src/lib/profile.ts`. A locked POI shows a lock badge in `PoiDetailPanel`. Both the online auto-check-in effect and the offline tap-to-check-in handler in `MapPage.tsx` skip it.

Real money runs through **Google Play Billing, wrapped by RevenueCat's Capacitor SDK** (`@revenuecat/purchases-capacitor`, `src/lib/billing.ts`). Two reasons decided this over a bare Play Billing integration or a Trusted Web Activity with the Digital Goods API. The app already ships as a Capacitor-wrapped native Android app in `android/`. RevenueCat verifies receipts server-side, so Lorewalk does not have to host its own Google Play Developer API integration.

`PremiumModal.tsx` drives the purchase and offers a Monthly and Yearly plan picker, but only when the app runs natively and online. In offline mode the same modal stays a local test-purchase toggle for development and demos.

A RevenueCat webhook (`supabase/functions/revenuecat-webhook`) verifies each purchase server-side and upserts `premium_entitlements` in Supabase. `ProfileContext.tsx` reconciles `isPremium` against that table once online. Once this is live, the table is the trusted source, not the client flag. The TODO.md WIP entry lists the exact Play Console, RevenueCat, and Supabase setup that remains before a real purchase can complete.

---

## Player Profile

### Guest profile
`localStorage` holds the profile under `lorewalk_profile`. The app creates it on first launch with the name "Explorer". The player can edit the name in-app. No sign-in is needed to play.

### Account and cloud save
A guest profile lives on one device. A player who signs in with Google in Settings gets a cloud save, and can then move to a new phone or play on two devices.

- **Optional**: sign-in never blocks play. A guest keeps every feature except the cloud save.
- **Google only**: one tap, and no password to forget. The sign-in keeps the player id of the guest, so the friends, the Premium entitlement, and the token claims stay.
- **Automatic**: the app uploads a change a few seconds after the player makes it. It downloads a newer save when the player opens the app.
- **Second device**: a device with no progress takes the cloud save without a question.
- **Two saves**: when the device and the account each hold progress that the other lacks, the app asks the player which save to keep. It does not merge them, because a merge of two full profiles can duplicate creatures or coins. The player can put the choice off, and Settings then shows it again.
- **Sign-out**: the profile stays on the device, so a failed upload loses nothing. Settings always shows the "Sign out" button. For a guest the button is off, with a hint to sign in with Google first, because a guest has no login to come back to.
- **Steps**: each device counts its own steps, and the day's total is the sum across devices.
- **Not in the cloud save**: the journal photos. They stay on the device.
- **Delete account**: Settings has a "Delete account" button for every player, guest or signed in, online or offline. After one confirmation the server deletes the save, the friends, the public stats, the token claims, and the account itself. The device then deletes its profile and its journal photos and starts again as a new guest. The player cannot undo this. In offline mode the app uses the session that it stored before. A guest that never went online has no server rows, so only the device copy goes. A player who has server rows but no session gets an error, and nothing changes. A Premium subscription does not end with the account, so the dialog tells a subscriber to cancel it in Google Play first.

### Level system
- Each POI check-in awards XP equal to `poi.points`, which is 5 to 10 XP.
- The XP needed for the next level is `currentLevel × 100`. Level 1 to 2 costs 100 XP, level 2 to 3 costs 200 XP, and so on.
- A level-up resets the XP inside the level. `totalXp` accumulates and never resets.
- **The Weekly Walk**: the player spends a ticket and walks for one week, alone or in a party. Both walks pay 75 XP, 80 to 120 coins, and a rare egg. Before 2026-12-26 the egg had a random tier, although the panel said "Rare egg". Only the steps after the join count: the walk adds up `profile.dailySteps` for each day since the join, less the steps of the join day before the join. A new walk starts each Monday at 00:00 UTC.
- **Solo walk and the Lone badges**, since 2026-12-23: a solo walk asks 30,000 steps. It also earns the Lone badge of the month, one time for each month. Each calendar month has its own animal, an animal that lives alone: Wolf, Tiger, Pangolin, Leopard Cat, Slow Loris, Colugo, Civet, Sea Eagle, Heron, Owl, Crocodile, and Sea Turtle, from January to December. January is the Lone Wolf, after the saying. `src/data/loneBadges.ts` holds the list, and `profile.loneBadges` holds the months with a badge. The Profile tab shows a page of 12 months for each year.
- **Party walk**, since 2026-12-23: up to 4 friends walk 60,000 steps together. The goal is easy on purpose, so a walk with friends feels generous. No member needs a minimum share, and each member who joined claims the reward one time. A party walk earns no Lone badge. A member invites a friend from the friend list, and an invite takes a place in the party until the friend says no. The friend spends a ticket to join. A player is in one walk each week. A party walk needs online mode, because the server carries the steps of each member. `src/lib/walkParty.ts` holds the client calls.
- **Before 2026-12-23** the walk was a "party walk" with four placeholder members, whose steps grew with the clock. `normalizeWeeklyWalk()` in `profile.ts` removes that party from an older save.
- **The Weekly Walk opens at level 5**, added 2026-11-27 (`WEEKLY_WALK_UNLOCK_LEVEL` in `profile.ts`). Below that level the map button shows a lock, and a tap shows a toast with the level. A player who already has a walk keeps it. Level 5 needs 1,000 XP in total.

### Daily streak
- The streak rises when the player checks in on consecutive calendar days.
- It resets to 1 after a skipped day.
- The profile stores it as `streakDays` and `lastVisitDate`.

### Achievements
A check-in unlocks an achievement as soon as its condition holds. The current set:

| ID | Name | Condition |
|---|---|---|
| first_step | First Step | 1 landmark visited |
| explorer | Explorer | 5 visited |
| history_buff | History Buff | 10 visited |
| wanderer | Wanderer | 25 visited |
| legend | Legend of Singapore | 50 visited |
| complete | Complete Explorer | All 100 visited |
| nature_lover | Nature Lover | 5 nature sites |
| heritage_hunter | Heritage Hunter | 10 heritage sites |
| devout | Devout | 5 religious sites |
| museum_goer | Museum Goer | 3 museum or arts places |
| streak_3 | On a Roll | 3-day streak |
| streak_7 | Week Warrior | 7-day streak |
| level_5 | Rising Explorer | Reach level 5 |
| level_10 | Seasoned Explorer | Reach level 10 |
| steps_day | Ten Thousand | 10,000 steps in one day |
| steps_week | Steady Stride | 10,000 steps a day, 7 days in a row |
| steps_month | Month of Miles | 100,000 steps in one calendar month |

The three step achievements, added 2026-12-20, are free for every player. The app checks them each time it applies new steps, not only at a check-in. They are badges in the app, with no physical item, so they do not change the decision of the "Step Tokens" section: the physical token stays the only step reward of Premium, and the 100,000 steps of the month badge are half the Monthly Step Goal. A save from an older build gets each new achievement when it loads, and it keeps its unlock dates.

### Visit history
Each check-in appends a `VisitRecord`: `poiId`, `poiName`, `category`, the `visitedAt` ISO timestamp, and `xpEarned`. The profile page shows these records as a feed in date order.

---

## Missing next to Pikmin Bloom (build later)

| Feature | Priority | Notes |
|---|---|---|
| Memory cards | Done | The passport stamps each visit. See "Passport" |
| Category completion | Done | The passport has one page for each type. See "Passport" |
| Push notifications | Partly done | Trips home and a daily nudge, planned on the device. A notice from the server, such as an invite, waits for a push service |
| Friends / social feed | Medium | See where friends have explored. "Meet me there" covers part of it |
| Weekly challenges | Medium | "Visit 3 new landmarks this week" |
| Step counting | Low | The web cannot do this reliably. Check-ins are the Lorewalk equivalent |
| Events calendar | Low | Tied to temporary POIs and Singapore public holidays |

---

## Squad System

### Concept
A player assembles **squads**, small teams built from creatures the player has already hatched, and stations them on the map. The value of a squad comes from **type affinity**. When the types of its members match the kind of place the player visits, the squad amplifies the rewards of that check-in. There is **no combat**. A squad never fights, and a player can never lose one. The system asks one question: which team fits where I explore today?

### Characters are creatures
A squad slot holds one existing `HatchedCreature` of the player. The **type of a creature is its `poiCategory`**: Heritage, Landmark, Museums & Arts, Religious, Nature, or Food. The design adds no separate character entity and no separate type table. The 6 categories that already drive eggs and creatures *are* the type system.

### Structure
- There are **3 squads**, each with **4 slots**, so 12 slots in total.
- A creature can hold **at most one slot across all squads**. An assignment elsewhere moves it.
- A slot may stay empty.
- One squad is the **active squad**, the equipped party. Only the affinity of the active squad applies to a check-in.

### Affinity, and the home-or-away tradeoff
The value of a squad is type affinity, but a squad holds only one of two states at a time.

- **Home (active):** the active squad boosts the *live* check-ins of the player. On a check-in at a POI of category `C`, count the active-squad members whose type equals `C`. Call that count `m`, from 0 to 4. The check-in multiplies its XP by **`1 + 0.25 × m`**, so a full 4-of-a-kind squad doubles the XP. A member that does not match costs nothing.
- **Away (on expedition):** the squad travels to a place and earns an idle reward over time. While away it gives **no live check-in boost**, even as the active squad.

This is the core decision of the system. Keep the squad home and amplify my own walking, or send it away for hands-off rewards?

### Expeditions (the "away" loop)
- The player sends a squad to a **visited POI**, because the map already knows its coordinates. The expedition stores `startedAt` and `returnsAt`.
- **Duration scales with distance** from the current position of the player to the target. With GPS off, the centre of Singapore acts as the fallback position. `expeditionDurationMs = BASE (20s) + 8s/km`, capped at 6 minutes. These values are tuned for development, so a nearby trip finishes in about half a minute. Raise them for production, where the reward should idle across hours. The picker shows the distance and the ETA of each destination up front.
- **Rewards on collect.** Affinity to the category of the *target* scales all of them, so a Heritage-heavy squad sent to a Heritage site pays more.
  - **XP**: `EXPEDITION_BASE_XP` (25) × affinity.
  - **Coins**: `(10 + random 0 to 10)` × affinity. Coins are the soft currency in `profile.coins`. The coin shop under Monetisation spends them.
  - **Egg**: `EXPEDITION_EGG_CHANCE` (40%) to also return an egg of the target category, but **only when an egg slot is free**.
- **Lifecycle:** *Send*, then a live countdown, then **Collect** once the squad returns. Collect awards the rewards and brings the squad home. **Recall** ends the expedition early for nothing. Roster editing stays locked while the squad is away.
- An expedition is **not** combat, and it cannot fail.

### Squad against expedition
A **squad** is the team, a noun. An **expedition** is what a squad does, a verb. They are the same entities in two states. The squad you build is the thing you send. This is why **Squads** replaced the old standalone "Expeditions" tab. The squad drives an expedition now, not a lone creature.

### Companions on the map (from Pikmin Bloom)
- The app renders the **creatures of the active squad** as 3D characters that idle and wander around the position of the player. This makes the party physical. An empty slot means one companion fewer.
- While the active squad is **away on an expedition**, no companion follows. Its creatures walk the trip. See "Trips on the map" below.
- The companions are always the player's own creatures. When the active squad is empty, away on an expedition, or busy on trips, the next squad with members at home walks with the player. Without one, up to 4 creatures at home walk with the player. Nobody walks with the player only when no creature is at home. Made-up "ambient" wanderers showed here before, and players took them for the wrong squad.
- Each cat companion is the same rigged Quaternius cat (`public/models/cat.glb`) that the collection thumbnails use. A critter companion uses its model from `animalModels.ts`, with legs, wings, and head moved in code. It plays the Idle and Walk clips of the model. The coat colour comes from the species in `src/data/creatures.ts`, and a shiny creature gets a gold tint. A companion on the map therefore matches its card in the collection. If the model does not load, a procedural shape per POI category replaces it.
- **Sizing**: the characters hold a roughly constant on-screen size, in the Pikmin Bloom style, instead of true-to-life metres. This keeps them visible at normal play zoom, about 15 and above. At the whole-island offline view they stay tiny. Zoom to street level to see them.

### Player avatar
- The avatar is a chibi cube character from the same Quaternius cube family as the creature cat. It replaced the procedural capsule figure on 2026-09-13. The user chose the cube style over realistic modular humans, so the player and the companions read as one world and stay legible at map zoom.
- There are six hairstyles: short hair, long hair, spiky hair, a bob, a ponytail, and pigtails. The picker names the hairstyle, not a gender. Only the first two are models. The code makes the other four from them: spikes on top of the short hair, and the long hair cut at the chin, with one or two strands for the ponytail and the pigtails. A hat hides the spikes.
- Every colour option tints the model directly: skin, hair, eyes, top, and bottom.
- An item with a different shape gets a blocky add-on built in code: the hoodie hood, the placket, buttons, and collar of the button-up shirt, the legs of jeans, cargo trousers, and slacks, the belt and creases of the slacks, the skirt, every pair of shoes, the cap, beanie, and sun hat, and the round and square glasses. Cosmetics stay CC0 only, so the hats are not downloaded models.
- A player can give each item a colour of its own. An item tab shows a row of colour dots below the item cards: the first dot is the original colour of the item, then eight fixed colours. The colour belongs to the item, not to the slot, so the jeans stay blue while the slacks are red. `appearance.itemColors` in the profile holds the choices.
- On the map, the avatar walks while the GPS position moves and faces the direction of travel. It idles when the player stops. The customization preview waves after each change.
- The customization screen never scrolls, in any direction. The character fills the middle. A fixed panel below it holds eight icon tabs of one width: skin, hair, eyes, glasses, top, bottom, shoes, and head item. The hair tab holds the six hairstyles in one row and the hair colours below them. A hairstyle card is too narrow for a name, so it shows the picture only. An item tab holds five cards in one row. Each item is a card with a 3D close-up of the avatar with that item on, so a player sees the shape of cargo trousers and not only their colour. Every tab has the height of an item tab, so the character does not jump when the player changes the tab. The camera moves in to the head for hair, eyes, glasses, and head items, to the legs for bottoms, and to the feet for shoes. The player drags to turn the character. After a drag, it eases back to face the front.
- Player icons (the profile header, the friend list, friends on a landmark) show a rendered head-and-shoulders portrait of the same avatar, so a friend looks the same as on the map. A blocky SVG face in the same style shows while the portrait renders.

### Trips on the map (from Pikmin Bloom), added 2026-11-27
A creature that is away walks its trip on the map as a 3D character. This applies to a food node, a Lost Lore search, and a squad expedition. Before this change, small creature icons turned in a circle around the marker of a food node or a shrine.

- A trip has three legs. The creatures walk out for the first 45% of the time. They stay at the place for 10%. They walk back for the last 45%.
- The walk out starts where the player stood at the send. The walk back ends at the player, wherever the player is then.
- The creatures of one trip walk side by side.
- A dashed ink line on a strip of paper shows the leg that the creatures are on. The line runs straight, like the red line to the next stop.
- After the return time, the creatures wait near the player. The reward stays at the marker of the place, as before, and the player collects it there.
- The trip changes no game rule. The duration, the reward, and the collect step are the same as before.
- A save from an older build holds no start position. Its creatures start at the player.
- `tripProgress()` in `src/lib/mapCharacters.ts` holds the legs. `MapPage.tsx` builds the list of trips, and `MapView.tsx` draws the line.

### The Squads tab, changed 2026-11-27
The user found the tab hard to understand, so each squad card now says what the squad does.

- The squad that walks with the player carries the stamp "With you". Each other squad shows a "Walk with me" button. The game rules still call this squad the active squad.
- Below the slots, one line says what the squad does now: it walks with the player, or it waits at home.
- Below that line, a chip for each type in the squad shows the bonus of that type as a percentage, such as "Heritage +25%". The number is the affinity of the squad, so a creature of a higher level raises it.
- A tap on a free slot opens the creature list. A tap on a creature in a slot opens the same list with a "Remove from squad" button above it. Before this change, a tap removed the creature at once.
- A creature that is on a trip to a food node shows the note "On a trip" in its slot.
- A squad without a creature shows no send button. Its status line tells the player to add a creature.
- The send button of the squad that walks with the player has a note below it: the check-in bonus stops while the squad is away.
- The list of destinations starts with one line that says what an expedition gives.

### Squads on the map
- A squad on an expedition shows a marker at the target POI: a 2×2 cluster of the emojis of its members.
- The marker of the **active** squad carries an indigo ring. A **returned** expedition carries a 🎁 badge.
- A tap on a squad marker opens the Squads tab.

### Claimed landmarks: light areas of control (Pokemon gym, solo)
A finished expedition **claims** that landmark for the player. **Holdings** lists the held landmarks, and the map flags each one with 🚩. The hook is collect and hold the map, not combat.

- A held landmark **accrues coins over time**, scaled by the affinity captured at the moment of the claim. The rate is `CLAIM_COINS_PER_MIN`, currently 3 per minute for testing, capped at 150. Raise both for production.
- A second expedition to the same landmark refreshes the claim and the affinity snapshot.
- There is **no PvP, no defending, and no losing**. Accumulation is purely solo. Competitive territory, such as taking the landmarks of others or a leaderboard, waits. It needs auth and a real backend.
- Coins are the soft currency in `profile.coins`. The future coin shop spends them.

### Lost Lore, added 2026-12-11
Creatures search a landmark for its story, and they bring the story home as a **lore card**. Lost Lore replaced the Guardian Shrine. The shrine was a boss fight that a weak team could lose, and it put a "guardian" to defeat at real mosques, temples, and churches. That broke the rule of the game: no combat, and no way to lose.

- **Where**: at every landmark except a Religious one. A Religious landmark holds no lore, because the game sends no creatures to search a real place of worship. Until 2026-12-11 only Heritage and Museums & Arts held lore. 38 of those 63 landmarks stand within 4 km of the CBD, so a player in a housing town found almost none. With Nature, Food, and Landmark too, 121 landmarks hold lore, and every housing town has 5 to 13 of them within 5 km.
- **The map**: up to 8 lore nodes show at the landmarks nearest the player, within 5 km (`LORE_RADIUS_M`), and at least 300 m apart. A landmark whose card the player lacks comes first. An idle node more than 5 km from the player goes away, so the lore moves with the player. The sync follows the focus in steps of about 500 m. Each node is an open scroll that floats and turns in a soft glow, under a beam of gold light. No other icon on the map moves like this, so a search reads as something to find.
- **Power**: a Museums & Arts or a Food search needs 20 power, a Nature or a Landmark search needs 25, and a Heritage search needs 30. A creature has 5 power for each level, and a team holds up to 4 creatures. The Search button stays off until the team has the power. A search cannot fail. For a new player, the lore scrolls show only when one creature has 25 power. See "First steps guide".
- **The search**: it takes 2 hours, or 1 minute in a dev build. The creatures walk there and back on the map, as on every trip.
- **The reward**: every search that returns pays 40 to 80 coins, 50 XP, 20 creature XP for each member, and a 60% chance of an egg if an egg slot is free. The first search at a landmark also adds its lore card.
- **After the search**: the node shows as found for 24 hours, then it goes away. The next sync puts a new node at another landmark.
- **Lore cards**: the Profile page lists them, with a count of the cards against every landmark that holds lore. Each landmark gives one card. A card holds a short story of its own: a piece of Singapore history or legend that the landmark's description does not tell, such as the Singapore Stone at the National Museum. The story shows on the reward screen, in the panel of the found scroll, and on the card, with a link to read more. `src/data/lore.ts` holds the 121 stories, in English only, like the landmark descriptions.
- **Older saves**: the save keeps the field name `shrineNodes`, and the code still calls a node a shrine. A search from an older build pays in full, also when its team had too little power. An old node at a Religious landmark goes away, unless creatures are on the way to it.
- **Code**: `src/components/UI/LorePanel.tsx` holds the panel, `src/components/UI/LoreSection.tsx` holds the cards, and the "Lost Lore" block of `src/lib/profile.ts` holds the rules.

### Passport, added 2026-12-18
The passport is the keepsake of the places that a player visited. It replaced the postcards, which a player sent to a friend from a visited place. A postcard paid 10 XP to the receiver and nothing to the sender, and nothing in the loop sent a player to a place for it.

- **Pages**: one page for each type: Heritage, Landmark, Museums & Arts, Religious, Nature, and Food. Each check-in stamps the page of its type, at a landmark, a marker, or a spot. A stamp shows the name of the place and the date.
- **Goals**: each page pays out at 3, 10, 25, 50, and 100 stamps (`PASSPORT_GOALS`). Each goal gives an egg of the type of the page, and 20, 40, 80, 150, or 300 coins. The egg is at least rare from the goal of 25, and epic at 100. It comes from the place of the stamp that reached the goal.
- **Claim**: the player claims a goal on the page in the Profile tab. A page with a goal to claim shows a red "Reward" stamp. A claim waits while every egg slot is full, so the player loses no egg.
- **Why**: the passport turns the visit history into a goal for each type. It rewards what the game asks for, a walk to a new place. It needs no server.
- **Code**: `src/lib/passport.ts` holds the rules, and `src/components/UI/PassportSection.tsx` holds the pages. `profile.passportClaims` holds how many goals of each page paid out. The stamps come from `profile.visitHistory`.

### Meet me there, added 2026-12-18
A player asks a friend to a place that the player visited. The friend gets a reason to walk there, and both players get a reward.

- **Invite**: the panel of a visited place has a "Meet me here" button. The player picks a friend from the friend list. A player has at most 3 open invites, and one open invite for each friend and place.
- **Lead**: the invite shows on the friend's map as the next stop, with the dashed red line. It comes after a reward to collect and after the target of the first steps guide, and before the nearest open place. The panel of the place says who asked.
- **Meeting**: the friend comes within 50 m of the place before the invite ends. An invite stays open for 7 days (`INVITE_DAYS`). A check-in at the place meets the invite in the same save. At a place that the friend visited before, the next GPS fix meets it. Offline, a tap on the pin stands in for the walk.
- **Reward**: both players get 30 coins and an egg of the type of the place, if an egg slot is free. The friend gets it at the meeting. The sender claims it in the "Meet me there" list on the Profile tab.
- **Server**: the `place_invites` table carries the invite between friends. The `send_place_invite` RPC checks the friendship and the limits. The `meet_place_invite` RPC records the meeting. The server cannot see the position of the friend, so the client reports the meeting, as it reports check-ins. Offline, the friends are test friends, and an invite stays on the device.
- **Code**: `src/lib/invites.ts` holds the rules and the server calls, `src/components/UI/InvitesSection.tsx` holds the list, and `supabase/migrations/20261218000000_place_invites.sql` holds the table and the functions.

### Block, report, and remove a friend, added 2026-12-23
A player can end a friendship, block a player, and report a player. The friend sheet on the Profile tab holds three buttons: "Remove friend", "Block", and "Report". The buttons show only online, because the offline friends are test friends.

- **Remove friend**: the friendship ends for both players. A friend code adds the friend again.
- **Block**: the friendship ends, and the open invites between the two players go: "Meet me there" invites, and party invites that would put them in one party. Neither player can add the other by friend code until the blocker unblocks. The blocked player gets no message. The code lookup answers "not found", so a block does not show.
- **Unblock**: the Friends section lists the blocked players, each with an "Unblock" button. An unblock does not bring back the friendship.
- **Report**: the player picks a reason (offensive name, harassment or spam, cheating, or something else) and can add a note of up to 500 characters. "Also block" is on by default. A player reports a friend or a player that they blocked, one time a day for each player, and at most 10 reports a day.
- **Review**: only the Lorewalk team reads the reports, in the `player_reports` table of the Supabase dashboard. Each report has a `status` of `open` or `done`. The game has no ban yet. A ban would be weak, because a banned player can start a new anonymous account.
- **Code**: `src/lib/safety.ts` holds the server calls, `src/components/UI/ReportDialog.tsx` the report form, and `supabase/migrations/20261224000000_blocks_reports.sql` the tables and the functions.

### Persistence
Squads live on `PlayerProfile` in `localStorage`, next to the creatures. The app creates three empty squads on first load. It migrates an older saved profile without a `squads` field to three empty squads. This follows the same defensive pattern as `eggs` and `maxEggSlots`. A `VisitRecord` now also stores `lat` and `lon`, so a visited POI can serve as an expedition target.

### Monetisation hook
The player starts with 3 squads of 4 slots. An extra squad or slot fits the **coin shop** naturally, next to the existing "extra planter/expedition slots" line. It stays clear of pay-to-win, because affinity only amplifies the rewards that the player already earns by walking.

### Phasing
- **Phase 1 (done, 2D):** the squad data model, the builder UI, active-squad affinity on check-in, the home-and-away expedition loop (send, countdown, collect or recall), and the expedition markers on the map. Emoji and 2D presentation only.
- **Phase 2 (later):** a 3D character viewer. It renders a single Quaternius `.glb` in an isolated `<canvas>` on the squad and creature detail screen, through Three.js. The assets are CC0. The app lazy-loads them and excludes them from the PWA precache.
- **Phase 3 (later, gated on a Phase 2 perf check):** 3D squad models on the map itself, through the deck.gl `ScenegraphLayer`. This ships only when it benchmarks acceptably on a mid-range Android device.

---

## Future PWA Features (not designed yet)

- A loop that connects points to creature growth through check-ins.
- Push notifications for expedition returns and daily discovery POIs.
- A share card for a visited POI (social).
- A leaderboard by POIs visited and points earned.
