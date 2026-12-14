import type { AnimalBody } from '@/lib/animalModels'
import type { Translations } from '@/i18n/types'

// 'mythic' has no species left, but old saves can still hold one.
export type CreatureType = 'stray' | 'community' | 'wild' | 'critter' | 'mythic'
export type CreatureRarity = 'common' | 'rare' | 'epic' | 'legendary'

export interface CreatureDef {
  id: string
  species: string
  emoji: string
  /** Coat tint applied to the shared cat.glb mesh's Cat_Main/Cat_Secondary/Ears materials. */
  color: number
  type: CreatureType
  rarity: CreatureRarity
  poiCategory: string
  /** One accessory, or several. */
  hat?: CatHat | CatHat[]
  /** A Singapore critter model from lib/animalModels.ts instead of the cat. */
  body?: AnimalBody
  /** The critter's second colour: tail and wings, bands, or spots. */
  color2?: number
  /** More POI categories whose eggs can hatch this species, next to poiCategory. */
  alsoIn?: string[]
  /** A short field-guide text for the detail view: the real species and its story. */
  about?: keyof Translations
}

export type CatHat = 'party' | 'sunglasses' | 'beads' | 'eyepatch' | 'bobtail' | 'kaya_toast' | 'teh_tarik' | 'brochure'

// ponytail: legendary excluded from hatch pool; add special event system when needed
export const CREATURES: CreatureDef[] = [
  // Stray - Common
  { id: 'orange_cat',       species: 'Orange Cat',       emoji: '🐈',   color: 0xf2984a, type: 'stray',     rarity: 'common',    poiCategory: 'landmark' },
  { id: 'grey_cat',         species: 'Grey Cat',         emoji: '🐱',   color: 0x9aa0ab, type: 'stray',     rarity: 'common',    poiCategory: 'heritage' },
  { id: 'black_cat',        species: 'Black Cat',        emoji: '🐈‍⬛', color: 0x2b2b2e, type: 'stray',     rarity: 'common',    poiCategory: 'religious' },
  { id: 'white_cat',        species: 'White Cat',        emoji: '🐱',   color: 0xf5f2ea, type: 'stray',     rarity: 'common',    poiCategory: 'arts' },
  { id: 'brown_cat',        species: 'Brown Cat',        emoji: '🐱',   color: 0x8a5a35, type: 'stray',     rarity: 'common',    poiCategory: 'heritage' },
  { id: 'cream_cat',        species: 'Cream Cat',        emoji: '🐱',   color: 0xf0dcb0, type: 'stray',     rarity: 'common',    poiCategory: 'arts' },
  { id: 'tabby_cat',        species: 'Tabby Cat',        emoji: '🐈',   color: 0xc98f4e, type: 'stray',     rarity: 'common',    poiCategory: 'landmark' },
  { id: 'tuxedo_cat',       species: 'Tuxedo Cat',       emoji: '🐱',   color: 0x232323, type: 'stray',     rarity: 'common',    poiCategory: 'arts' },
  { id: 'calico_cat',       species: 'Calico Cat',       emoji: '🐈',   color: 0xe8b774, type: 'stray',     rarity: 'common',    poiCategory: 'religious' },
  { id: 'tortoiseshell_cat',species: 'Tortoiseshell Cat',emoji: '🐈',   color: 0x6b4a30, type: 'stray',     rarity: 'common',    poiCategory: 'nature' },
  { id: 'siamese_cat',      species: 'Siamese Cat',      emoji: '🐱',   color: 0xe9dcc3, type: 'stray',     rarity: 'common',    poiCategory: 'religious' },
  { id: 'striped_cat',      species: 'Striped Cat',      emoji: '🐈',   color: 0xb0895a, type: 'stray',     rarity: 'common',    poiCategory: 'nature' },

  // Community Cat - Rare
  { id: 'ear_tipped_cat',   species: 'Ear-tipped Cat',   emoji: '🐱',   color: 0x9aa0ab, type: 'community', rarity: 'rare',      poiCategory: 'landmark' },
  { id: 'bobtail_cat',      species: 'Bobtail Cat',      emoji: '🐈',   color: 0xc9a26a, type: 'community', rarity: 'rare',      poiCategory: 'heritage', hat: 'bobtail' },
  { id: 'polydactyl_cat',   species: 'Polydactyl Cat',   emoji: '🐾',   color: 0x8a5a35, type: 'community', rarity: 'rare',      poiCategory: 'arts' },
  { id: 'one_eyed_cat',     species: 'One-eyed Cat',     emoji: '🐱',   color: 0x707070, type: 'community', rarity: 'rare',      poiCategory: 'heritage', hat: 'eyepatch' },
  { id: 'longhaired_cat',   species: 'Long-haired Cat',  emoji: '🐱',   color: 0xede0c8, type: 'community', rarity: 'rare',      poiCategory: 'arts' },
  { id: 'fat_cat',          species: 'Fat Cat',          emoji: '🐈',   color: 0xe0a95c, type: 'community', rarity: 'rare',      poiCategory: 'landmark' },
  { id: 'singapura_cat',    species: 'Singapura Cat',    emoji: '🐱',   color: 0xb98456, type: 'community', rarity: 'rare',      poiCategory: 'landmark' },
  { id: 'party_cat',        species: 'Party Cat',        emoji: '🥳',   color: 0xf2984a, type: 'community', rarity: 'rare',      poiCategory: 'arts', hat: 'party' },

  // Wild Cat - Epic
  { id: 'clouded_leopard',  species: 'Clouded Leopard',  emoji: '🐆',   color: 0xc9a15a, type: 'wild',      rarity: 'epic',      poiCategory: 'nature' },
  { id: 'malayan_tiger',    species: 'Malayan Tiger',    emoji: '🐯',   color: 0xe07a2c, type: 'wild',      rarity: 'epic',      poiCategory: 'nature' },
  { id: 'fishing_cat',      species: 'Fishing Cat',      emoji: '🐱',   color: 0x8f8f7a, type: 'wild',      rarity: 'epic',      poiCategory: 'nature' },
  { id: 'flat_headed_cat',  species: 'Flat-headed Cat',  emoji: '🐱',   color: 0x6b5a4a, type: 'wild',      rarity: 'epic',      poiCategory: 'nature' },
  { id: 'leopard_cat',      species: 'Leopard Cat',      emoji: '🐆',   color: 0xd1a662, type: 'wild',      rarity: 'epic',      poiCategory: 'nature' },

  // Singapore critters: the backyard and park animals every Singaporean hears.
  { id: 'cicada',           species: 'Cicada',           emoji: '🦗',   color: 0x4d6b2f, color2: 0x1f2a14, type: 'critter',   rarity: 'common',    poiCategory: 'nature',    body: 'cicada' },
  { id: 'kampung_chicken',  species: 'Kampung Chicken',  emoji: '🐔',   color: 0xb45309, color2: 0x7c2d12, type: 'critter',   rarity: 'common',    poiCategory: 'heritage',  body: 'chicken' },
  // The Asian koel, which every Singaporean knows as the uwu bird after its
  // call. The brown, spotted female is common. The black male, whose call
  // wakes the whole block at dawn, is the rarer find.
  { id: 'asian_koel_female', species: 'Uwu-bird ♀',      emoji: '🐦',   color: 0x7c5a3a, color2: 0xf5f0e1, type: 'critter',   rarity: 'common',    poiCategory: 'landmark',  body: 'koel' },
  { id: 'red_junglefowl',   species: 'Red Junglefowl',   emoji: '🐓',   color: 0xd9631e, color2: 0x14532d, type: 'critter',   rarity: 'rare',      poiCategory: 'nature',    body: 'chicken' },
  { id: 'asian_koel_male',  species: 'Uwu-bird ♂',       emoji: '🐦',   color: 0x1f2937, color2: 0x1f2937, type: 'critter',   rarity: 'rare',      poiCategory: 'landmark',  body: 'koel' },
  // The gecko: the cicak chirps on every HDB wall and ceiling. The tokay is
  // the big blue-grey one with orange spots, heard more than seen.
  { id: 'cicak',            species: 'Cicak',            emoji: '🦎',   color: 0xd9c4a6, color2: 0xd9c4a6, type: 'critter',   rarity: 'common',    poiCategory: 'heritage',  body: 'gecko' },
  { id: 'tokay_gecko',      species: 'Tokay Gecko',      emoji: '🦎',   color: 0x7f93ad, color2: 0xf28c38, type: 'critter',   rarity: 'rare',      poiCategory: 'nature',    body: 'gecko' },
  // The Malayan water monitor, the big lizard that swims the canals and suns
  // itself on the banks of Sungei Buloh and the Botanic Gardens.
  { id: 'water_monitor',    species: 'Water Monitor',    emoji: '🦎',   color: 0x3b3a2c, color2: 0xd8c25e, type: 'critter',   rarity: 'rare',      poiCategory: 'nature',    body: 'monitor' },
  // The small-clawed otter, the smallest otter in Asia, along the mangroves of
  // Pulau Ubin: darker, with a pale throat.
  { id: 'small_clawed_otter', species: 'Small-clawed Otter', emoji: '🦦', color: 0x4a3428, color2: 0xe0cfb2, type: 'critter', rarity: 'rare',      poiCategory: 'nature',    body: 'otter' },
  // The Green Parrot is the long-tailed parakeet that flocks over the rain trees
  // of the city. The Hornbill is the oriental pied hornbill, the big black-and-white
  // bird with the ivory casque that many Singaporeans call a toucan. The `about`
  // text names the real species.
  { id: 'long_tailed_parakeet', species: 'Green Parrot', emoji: '🦜', color: 0x4c9a2a, color2: 0x2f8f8a, type: 'critter',   rarity: 'common',    poiCategory: 'landmark',  body: 'parakeet', about: 'creature_about_green_parrot' },
  { id: 'pied_hornbill',    species: 'Hornbill',         emoji: '🐦',   color: 0x1c1c1f, color2: 0xf5f2ea, type: 'critter',   rarity: 'epic',      poiCategory: 'nature',    body: 'hornbill', alsoIn: ['landmark'], about: 'creature_about_hornbill' },
  // More neighbourhood animals. Each one reuses a model above with its own
  // colours: the dove, the pigeon, the crow, and the oriole use the koel, the
  // sunbird uses the myna, and the changeable lizard uses the gecko.
  { id: 'zebra_dove',       species: 'Zebra Dove',       emoji: '🕊️',   color: 0xa89a8c, color2: 0x4b403a, type: 'critter',   rarity: 'common',    poiCategory: 'heritage',  body: 'koel' },
  { id: 'rock_pigeon',      species: 'Rock Pigeon',      emoji: '🐦',   color: 0x8a8f99, color2: 0x8a8f99, type: 'critter',   rarity: 'common',    poiCategory: 'religious', body: 'koel' },
  { id: 'house_crow',       species: 'House Crow',       emoji: '🐦‍⬛', color: 0x1f1f22, color2: 0x6b6b72, type: 'critter',   rarity: 'common',    poiCategory: 'food',      body: 'koel' },
  { id: 'black_naped_oriole', species: 'Black-naped Oriole', emoji: '🐦', color: 0xf2c81c, color2: 0xf2c81c, type: 'critter', rarity: 'common',    poiCategory: 'nature',    body: 'koel' },
  { id: 'olive_backed_sunbird', species: 'Olive-backed Sunbird', emoji: '🐦', color: 0x7a7a2e, color2: 0xf2d335, type: 'critter', rarity: 'common', poiCategory: 'arts',      body: 'myna' },
  { id: 'changeable_lizard', species: 'Changeable Lizard', emoji: '🦎',  color: 0x8a8550, color2: 0x5d5a33, type: 'critter',   rarity: 'common',    poiCategory: 'nature',    body: 'gecko' },
  // Mammals, a frog, and a kingfisher, each on its own model.
  { id: 'palm_civet',       species: 'Common Palm Civet', emoji: '🦝',  color: 0x6b6158, color2: 0x2a2522, type: 'critter',   rarity: 'rare',      poiCategory: 'heritage',  body: 'civet' },
  { id: 'banded_bullfrog',  species: 'Banded Bullfrog',  emoji: '🐸',   color: 0x5a3b2a, color2: 0xc9925a, type: 'critter',   rarity: 'common',    poiCategory: 'nature',    body: 'frog' },
  { id: 'plantain_squirrel', species: 'Plantain Squirrel', emoji: '🐿️', color: 0x7a5230, color2: 0xc0562a, type: 'critter',   rarity: 'common',    poiCategory: 'landmark',  body: 'squirrel' },
  { id: 'long_tailed_macaque', species: 'Long-tailed Macaque', emoji: '🐒', color: 0x8a7a62, color2: 0xd9b8a3, type: 'critter', rarity: 'rare',      poiCategory: 'nature',    body: 'macaque' },
  { id: 'collared_kingfisher', species: 'Collared Kingfisher', emoji: '🐦', color: 0x2a8fb8, color2: 0xf5f2ea, type: 'critter', rarity: 'rare',      poiCategory: 'nature',    body: 'kingfisher' },
  { id: 'sunda_pangolin',   species: 'Sunda Pangolin',   emoji: '🦔',   color: 0x7a6248, color2: 0xc9a98a, type: 'critter',   rarity: 'epic',      poiCategory: 'nature',    body: 'pangolin' },
  { id: 'emperor_cicada',  species: 'Emperor Cicada',   emoji: '🦗',   color: 0x5b4636, color2: 0x1c1917, type: 'critter',   rarity: 'epic',      poiCategory: 'nature',    body: 'cicada' },

  // The rarer finds of each type, so that every type can hatch every tier.
  { id: 'temple_cat',       species: 'Temple Cat',       emoji: '🐱',   color: 0xeadcc0, type: 'community', rarity: 'rare',      poiCategory: 'religious', hat: 'beads' },
  { id: 'temple_tortoise',  species: 'Temple Tortoise',  emoji: '🐢',   color: 0x5f6b3a, color2: 0x9a9670, type: 'critter',   rarity: 'epic',      poiCategory: 'religious', body: 'tortoise' },
  { id: 'shophouse_cat',    species: 'Shophouse Cat',    emoji: '🐈',   color: 0x9c6b4e, type: 'community', rarity: 'epic',      poiCategory: 'heritage', hat: ['sunglasses', 'kaya_toast'] },
  { id: 'museum_cat',       species: 'Museum Cat',       emoji: '🐈‍⬛', color: 0x6b7a8f, type: 'community', rarity: 'epic',      poiCategory: 'arts', hat: 'brochure' },
  // The otter families of Marina Bay, Bishan, and Kallang. They stay the epic
  // of landmarks, and nature eggs can hatch them too, by the rivers and parks.
  { id: 'smooth_otter',     species: 'Smooth-coated Otter', emoji: '🦦', color: 0x6b4f3a, color2: 0xcdb89c, type: 'critter',  rarity: 'epic',      poiCategory: 'landmark',  body: 'otter', alsoIn: ['nature'] },

  // Food: the hawker centre and the kopitiam. The cats wait for scraps under the
  // tables, and the mynas and the sparrows pick at the trays.
  { id: 'kopi_cat',         species: 'Kopi Cat',         emoji: '☕',   color: 0x6f4a2e, type: 'stray',     rarity: 'common',    poiCategory: 'food' },
  { id: 'javan_myna',       species: 'Javan Myna',       emoji: '🐦',   color: 0x2a2a2e, color2: 0xf5f5f4, type: 'critter',   rarity: 'common',    poiCategory: 'food',      body: 'myna' },
  { id: 'tree_sparrow',     species: 'Tree Sparrow',     emoji: '🐦',   color: 0x8a5a33, color2: 0xd8cdb8, type: 'critter',   rarity: 'common',    poiCategory: 'food',      body: 'sparrow' },
  { id: 'teh_tarik_cat',    species: 'Teh Tarik Cat',    emoji: '🐱',   color: 0xd6b08a, type: 'community', rarity: 'rare',      poiCategory: 'food', hat: 'teh_tarik' },
  { id: 'common_myna',      species: 'Common Myna',      emoji: '🐦',   color: 0x6b4a2f, color2: 0xf5f5f4, type: 'critter',   rarity: 'rare',      poiCategory: 'food',      body: 'myna' },
  { id: 'durian_cat',       species: 'Durian Cat',       emoji: '🐈',   color: 0xc9b04a, type: 'community', rarity: 'epic',      poiCategory: 'food' },
]

const BY_SPECIES = new Map(CREATURES.map((c) => [c.species, c]))

export function creatureDefBySpecies(species: string): CreatureDef | undefined {
  return BY_SPECIES.get(species)
}

// Tier probability weights [common, rare, epic] per POI category
const TIER_WEIGHTS: Record<string, [number, number, number]> = {
  heritage: [70, 25, 5],
  landmark: [65, 28, 7],
  arts:     [65, 30, 5],
  religious:[70, 25, 5],
  nature:   [55, 33, 12],
  food:     [70, 25, 5],
}

function weightedTier(category: string): 'common' | 'rare' | 'epic' {
  const [wC, wR] = TIER_WEIGHTS[category] ?? [70, 25, 5]
  const roll = Math.random() * 100
  if (roll < wC) return 'common'
  if (roll < wC + wR) return 'rare'
  return 'epic'
}

export function rollEggTier(poiCategory: string): 'common' | 'rare' | 'epic' {
  return weightedTier(poiCategory)
}

const HATCH_POOL = CREATURES.filter((c) => c.rarity !== 'legendary')

export function drawCreature(poiCategory: string, tier: string): CreatureDef {
  const pool = HATCH_POOL.filter((c) => (c.poiCategory === poiCategory || c.alsoIn?.includes(poiCategory)) && c.rarity === tier)
  if (pool.length > 0) return pool[Math.floor(Math.random() * pool.length)]
  // fallback: any creature of this tier
  const byTier = HATCH_POOL.filter((c) => c.rarity === tier)
  if (byTier.length > 0) return byTier[Math.floor(Math.random() * byTier.length)]
  return HATCH_POOL[0]
}
