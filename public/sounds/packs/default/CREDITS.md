# UI sound effects

Both CC0 (Public Domain) from [freesound.org](https://freesound.org), by
[Breviceps](https://freesound.org/people/Breviceps/) ("Clicks, Buttons & UI
sounds" pack). No attribution required, credited here anyway.

- `click.mp3` - default button click, every interactive element.
  [Wet Click](https://freesound.org/people/Breviceps/sounds/448080/)
- `close.mp3` - close/back buttons only, played a touch pitched-down for a
  "settling down" feel distinct from the open click.
  [Plop!](https://freesound.org/people/Breviceps/sounds/447910/)

## Music

- `town-theme.mp3` - the background music loop, played by the `music/town-theme`
  event. The source and the license of this track are not recorded. Confirm both
  before any public release.

## Level-up chimes

Both made for Lorewalk and released as CC0. `tools/sfx-synth/make_chimes.py`
synthesizes them from sine tones, so no outside source applies. Change the
script and run it again to change a chime.

- `creature-level-up.mp3` - a creature levels up on the reward screen. The
  `reward/creature-level-up` event plays it once for each creature, a whole tone
  higher each time.
- `level-up.mp3` - the player levels up. The `reward/level-up` event plays it
  when the level stamp lands.
