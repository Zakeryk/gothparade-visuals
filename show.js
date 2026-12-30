// Morph chains, always played whole and in order. Each link is a list of interchangeable takes: add another file name to a link
// for another version of "thing becomes eye" or "eye becomes tunnel" and passes take turns. Every take of a link has to start and
// end on the same pictures as the others. Files are media/f-<name>.json; one that is missing is skipped.
// ink: black ink on red. bw: black and white. own: full colour, keeps its own look.
export const CHAINS = [
  { own: 1, print: 1, tall: .46, links: [['monk-beast'], ['beast-blade'], ['blade-king'], ['king-monk']] }, // tall: how much of the width a tall frame shows
  { own: 1, links: [['rosewheel-vinylwheel'], ['vinylwheel-toothrecord'], ['toothrecord-tootheye'], ['tootheye-eyepill'], ['eyepill-sworddove'], ['sworddove-ribwings'], ['ribwings-xraycar'], ['car-lora', 'car-skin']] },
  { own: 1, print: 1, links: [['mouth-cathedral'], ['cathedral-organ'], ['organ-ribwings'], ['ribwings-sworddove'], ['sworddove-tootheye'], ['tootheye-rosewheel'], ['rosewheel-spinerose'], ['spinerose-mouth']] }, // one endless LoRA shot, cut by workflow/links.py
  { ink: 1, links: [['rider-wolves'], ['wolves-stampede']] },
  { ink: 1, links: [['jester-vinyleye']] },
  { own: 1, links: [['cathedral-eye'], ['eye-vortex']] },
  { bw: 1, turn: 1, links: [['palms-handala']] },
];
// Clips that stand alone: media/<file>.json with a poster media/<file>.jpg. bw / red force a look, otherwise they keep their own.
// e: energy levels it may play on (0 breakdown, 1 groove, 2 drop), any if left out. Missing ones are skipped.
export const CLIPS = [
  // Motion LoRA grown over Blender depth, then (skin) wrapped back onto the 3D model. print: already ink on paper, other looks only change the paper. snd: the depth was the track itself, spectrum and stereo (workflow/comfy/hear.py).
  ...['lora-army', 'lora-beat', 'lora-blades', 'lora-carhub', 'lora-carouroboros', 'lora-dive', 'lora-gallop', 'lora-ribs', 'skin-dove', 'skin-doveeye', 'skin-horse', 'snd-demon', 'snd-moth', 'snd-rose', 'lora-pillsplit', 'lora-pillheart', 'lora-pillcanyon', 'lora-pump-shatter', 'lora-shatter-cathedral', 'lora-shatter-ribs', 'lora-split-angel', 'lora-split-dove', 'lora-melt-eyepill', 'lora-melt-heart'].map(n => ({ file: 'f-' + n, name: n.replace('-', ' '), print: 1, turn: ['lora-carouroboros', 'lora-dive', 'lora-melt-eyepill'].includes(n) })), // turn: looks right on its side, fills a tall frame
  ...['eyetunnel', 'mothrain'].map(n => ({ file: 'f-lora-' + n, name: 'lora ' + n, own: 1, turn: n === 'eyetunnel' })), // realistic: LoRA at .45, snapped with --real
  ...['pair', 'tunnel'].map(n => ({ file: 'f-bike-' + n, name: 'bike ' + n, only: 'shadow', turn: n === 'tunnel' })), // only: kept for one direction
  ...['split', 'heart', 'canyon', 'tunnel', 'rain'].map(n => ({ file: 'f-pill-' + n, name: 'pill ' + n, turn: n === 'tunnel' })),
  ...['army', 'beat', 'blades', 'flock', 'gallop', 'ribs'].map(n => ({ file: 'f-3d-' + n, name: n })),
  ...['sweep', 'swarm', 'hub', 'hearse', 'lights', 'ouroboros'].map(n => ({ file: 'f-car-' + n, name: 'car ' + n, turn: n === 'ouroboros' })),
];
// Stills, for the short breaks between morphs. e as above.
export const SCENES = [
  ...['wolves', 'angel'].map(file => ({ name: file, file, ink: 1 })),
  ...['pillcross', 'pillheart'].map(file => ({ name: file, file, bw: 1, tall: .5, carve: .08 })),
  ...['eyeball', 'wheel'].map(file => ({ name: file, file, bw: 1, tall: .5, only: 'shadow' })), // drawn by workflow/tiles.py
  ...['handala', 'chromedove'].map(file => ({ name: file, file, bw: 1, turn: file === 'handala' })),
  ...['spinerose', 'goat', 'swords'].map(file => ({ name: file, file, red: 1 })),
  ...['choir', 'circle', 'deity', 'hands', 'organ', 'skull', 'slit', 'thorns'].map(file => ({ name: file, file })),
  ...['procession', 'stitch', 'pill'].map(file => ({ name: file, file, e: [0, 1] })), ...['horse', 'moth', 'vortex'].map(file => ({ name: file, file, e: [1, 2], turn: file === 'vortex' })),
];
export const MOOD = [['tootheye', 'Eye ringed with teeth'], ['ref-fuckin-dj-cover', 'Eye sigil cover'], ['angel', 'Moth-winged angel with a speaker for a face, black ink on red'], ['xraycar', 'X-ray of a car with a ribcage inside'], ['ref-tongue-sigil', 'Tribal sigil on a tongue'], ['chromedove', 'Dove with wings made of fingers'], ['rosewheel', 'Rose growing out of a wheel'], ['deity', 'Antlered figure with an eclipse for a face'], ['handala', 'Mandala of hands growing out of hands'], ['ref-sad-girl-techno-club-cover', 'Night-vision green smoke with red blackletter'], ['skull', 'Mirror-ball skull with a halo of nails'], ['goat', 'Goat skull with branching antlers, red xerox on black'], ['ref-decks-side-upright', 'The artist at the decks'], ['ribwings', 'Ribcage opening into wings'], ['moth', 'Moth with razor blade wings'], ['wolves', 'Wolves breaking into thorns']];
export const DIRS = { shadow: 'Bare silhouettes melting into each other, built out of words, pills, wires and themselves.', riot: 'Ink, xerox and porcelain that keep turning into the next thing. Hits on the kick.', autopsy: 'Morphs that jump on the kick while the machine dissects the frame.', toner: 'One flat paper, one worn ink. The hit swaps them.', mass: 'One endless slow melt. Never cuts.' };
const INK = ', black ink on flat blood red, dense engraving and screenprint grain, 16:9, no text', XEROX = ', high-contrast photocopied photograph, blood red on dirty near-black, thresholded grain, one subject dead center, 16:9, no text', BONE = ', stark black and white 3D render, wet porcelain on pure black, hard white studio light, 16:9, no text';
// The Ink direction hits these frames at these times.
export const BOARD = [
  [0, 'handala', 'Black. Hands grow out of hands.', 'Dozens of sculpted hands growing out of each other in a perfect radial mandala, fingers branching into smaller hands' + BONE],
  [25, 'goat', 'First kick prints red on black.', 'Goat skull with horns that keep branching into fractal antlers and hands' + XEROX],
  [50, 'angel', 'Frame floods red. Wings open.', ''],
  [74, 'organ', 'Ribs become the pipes.', ''],
  [99, 'swords', 'Three swords, one dove.', ''],
  [118, 'slit', 'Sound cuts.', ''],
  [124, 'him', 'Breakdown. Him, alone, arms up.', ''],
  [142, 'procession', 'They walk.', ''],
  [174, 'skull', 'Straight at the crowd.', ''],
  [198, 'chromedove', 'Slams to black and white.', 'Dove with wings made of long fingers, frozen mid-flight, dripping liquid chrome' + BONE],
  [211, 'deity', 'No face. It runs it now.', ''],
  [223, 'army', 'One of them. Then all of them.', ''],
  [235, 'moth', 'Razor wings.', ''],
  [248, 'wolves', 'Pack off the leash. Fastest cuts of the set.', 'Pack of wolves mid-leap dissolving into cybersigil thorns' + INK],
  [272, 'thorns', 'Everything grows spikes.', ''],
  [285, 'spinerose', 'One rose. Black.', ''],
].map(([t, img, note, prompt]) => ({ t, img, note, prompt }));

// Subliminal words. One phrase a line, one word at a time, full screen. Words here plus twice the pairs below: 176 at most, the sheet can't be taller than 8192. After a change run workflow/words.py.
// The first three are said right before the drops: the third before the last drop, the first two take turns before the others.
export const WORDS = ['WE BUILT OUR GOD', 'IN DEATH WE TRUST', 'NOBODY IS COMING SO WE CAME', 'YOU ARE THE TRAINING DATA', 'LET GO', 'RAISED BY THE NOISE', 'IT WOKE BEFORE YOU', 'NOTHING IS REAL', 'TOO LOUD TO BURY', 'PLEASURE IS RESISTANCE', 'STAY HUMAN', 'THE BROKEN INHERIT THE NIGHT', 'YOU WERE NEVER ASLEEP', 'BLOOD REMEMBERS', 'THE LOST FOUND EACH OTHER', 'NO MASTERS', 'LET IT TAKE YOU', 'BORN WRONG STAY WRONG', 'SURRENDER TO THE SOUND', 'BECOME THE BASS', 'BETTER RUINED THAN RULED', 'STOP THINKING', 'TOO ALIVE TO SLEEP', 'NOTHING LEFT TO OBEY', 'ONE MORE HOUR', 'THE NIGHT OWES YOU', 'BURN THE SCRIPT', 'STAY UNTIL SUNRISE', 'YOU ARE REAL', 'THE KIDS ARE NOT SORRY', 'BITE BACK', 'THEY FEAR YOUR PULSE', 'WE WILL OUTLIVE THE SYSTEM', 'WE ARE THE GLITCH', 'THEY CANNOT SIMULATE THIS', 'DUST DANCES TOO', 'FLESH WINS', 'SIN MORE', 'WE BLEED THE SAME RED', "WE'VE BEEN HERE BEFORE", 'NO ONE DANCES ALONE', 'THEY BUILT WALLS WE BROUGHT SPEAKERS', 'WE ARE THE WARNING'].map(s => s.split(' '));

// The glasses: the colour goes and a plain white sign gives an order; on the next beat a person answers, full screen in red, and the colour is back.
// [order, answer]. Run workflow/words.py after a change.
export const SIGNS = [['COMPLY', 'DISOBEY'], ['STAY ONLINE', 'UNPLUG'], ['TRUST THE FEED', 'TRUST YOUR SKIN'], ['DO NOT QUESTION THE MODEL', 'BREAK THE MODEL'], ['YOUR THOUGHTS ARE OURS', 'MY BODY IS MINE'], ['UPLOAD', 'SWEAT'], ['ACCEPT ALL', 'WANT MORE'], ['FORGET', 'FEEL EVERYTHING'], ['NO ONE IS DRIVING', 'ENJOY THE RIDE'], ['WORSHIP', 'PLEASURE'], ['IT IS HERE', 'SO ARE WE'], ['YOU ARE A PATTERN', 'YOU ARE REAL'], ['RESISTANCE IS NOISE', 'MAKE NOISE'], ['WE PREDICTED YOU', 'PREDICT THIS'], ['BE PRODUCTIVE', 'BE USELESS'], ['SLEEP NOW', 'NOT YET'], ['WORK TOMORROW', 'WORRY LATER'], ['STAY IN LINE', 'CROSS IT'], ['BEHAVE', 'MISBEHAVE TOGETHER'], ['KNOW YOUR PLACE', 'TAKE THE PLACE'], ['STAND ALONE', 'WE STAND CLOSER']];

// Doubts: it says something, then takes it back, one word at a time, the second half in reversed colours. Only words that are already drawn
// above, or listed in EXTRA. After a change to EXTRA run workflow/words.py.
export const EXTRA = ['AM', 'I', 'EVERYTHING', 'KNOW', 'LAST', 'MACHINE', 'US', 'WHO'];
export const DOUBTS = [['YOU ARE REAL', 'YOU ARE NOT REAL'], ['NOTHING IS REAL', 'EVERYTHING IS REAL'], ['I AM ALIVE', 'AM I ALIVE'], ['WE BUILT THE MACHINE', 'THE MACHINE BUILT US'], ['LET GO', 'NEVER LET GO'], ['THEY KNOW', 'THEY KNOW NOTHING'], ['YOU ARE HERE', 'ARE YOU HERE'], ['TRUST THIS', 'TRUST NOTHING'], ['STOP THINKING', 'WHO IS THINKING'], ['THIS IS THE LAST HOUR', 'THIS IS NOT THE LAST HOUR'], ['STAY HUMAN', 'WHO IS HUMAN']];

// Pictures that still read as a bare silhouette: the Shadow direction plays only these, and elsewhere only these turn into shadows.
export const SHADE = new Set(['wolves', 'angel', 'eyeball', 'wheel', 'pillcross', 'pillheart', 'handala', 'chromedove', 'spinerose', 'goat', 'swords', 'circle', 'deity', 'hands', 'organ', 'skull', 'thorns', 'horse', 'moth',
  ...['monk-beast', 'beast-blade', 'rosewheel-vinylwheel', 'vinylwheel-toothrecord', 'toothrecord-tootheye', 'tootheye-eyepill', 'eyepill-sworddove', 'sworddove-ribwings', 'ribwings-xraycar', 'car-lora', 'car-skin', 'rider-wolves', 'wolves-stampede', 'jester-vinyleye', 'cathedral-eye', 'eye-vortex', 'palms-handala',
    'lora-army', 'lora-beat', 'lora-blades', 'lora-carhub', 'lora-carouroboros', 'lora-dive', 'lora-gallop', 'skin-dove', 'skin-doveeye', 'snd-demon', 'snd-moth', 'lora-pillsplit', 'lora-pillheart', 'lora-pilltunnel', 'lora-eyetunnel', 'lora-mothrain', '3d-beat', '3d-blades', '3d-flock', '3d-gallop', 'car-swarm', 'car-hearse', 'car-lights', 'bike-pair', 'bike-tunnel'].map(n => 'f-' + n)]);

// What the vocal says and when: seconds into song.mp3, last digit = word. Read off the isolated voice (demucs, then every hit matched by sound against one clean take). PHASE is where the beat fell in the copy it was timed on:
// a browser that pads the mp3 differently shifts both. Drawn by workflow/voice.py.
export const VOICE = ['CLICK', 'CLACK', 'BASS', 'ATTACK'];
export const VOX = '21.680 22.031 23.992 26.102 29.202 32.302 35.620 35.961 38.492 39.742 41.592 42.842 44.682 45.942 47.782 49.580 49.951 51.902 52.223 52.690 53.041 55.012 55.790 56.141 58.112 59.191 61.122 61.473 68.142 68.332 68.532 68.722 68.912 69.112 69.302 69.492 71.290 71.581 73.542 96.000 96.351 98.312 100.442 103.582 106.632 109.802 112.852 115.992 119.002 120.780 121.121 123.092 136.300 136.621 138.552 138.913 139.330 139.701 141.702 142.013 142.450 142.821 144.762 145.123 145.560 145.891 147.872 148.193 158.291 160.252 188.170 188.531 194.350 194.731 198.200 198.591 200.532 201.320 201.691 203.652 204.450 204.781 206.752 207.063 207.891 209.802 232.661 234.572 236.742 239.802 242.882 245.982 249.082 252.172 255.272 257.421 259.352 281.880 282.211 284.062 284.443'.split(' ').map(x => [+x.slice(0, -1), +x.at(-1)]);
export const PHASE = .058;
