export interface FoodDef {
  id: string
  name: string
  emoji: string
  xp: number
}

export const FOODS: FoodDef[] = [
  { id: 'nasi_lemak',      name: 'Nasi Lemak',       emoji: '🍛', xp: 35 },
  { id: 'kaya_toast',      name: 'Kaya Toast',        emoji: '🍞', xp: 20 },
  { id: 'chicken_rice',    name: 'Chicken Rice',      emoji: '🍗', xp: 35 },
  { id: 'min_jiang_kueh',  name: 'Min Jiang Kueh',   emoji: '🥞', xp: 20 },
  { id: 'ban_mian',        name: 'Ban Mian',          emoji: '🍜', xp: 35 },
  { id: 'char_kway_teow',  name: 'Char Kway Teow',   emoji: '🥘', xp: 35 },
  { id: 'laksa',           name: 'Laksa',             emoji: '🍲', xp: 35 },
  { id: 'satay',           name: 'Satay',             emoji: '🍢', xp: 20 },
  { id: 'roti_prata',      name: 'Roti Prata',        emoji: '🫓', xp: 20 },
  { id: 'chilli_crab',     name: 'Chilli Crab',       emoji: '🦀', xp: 50 },
  { id: 'bak_kut_teh',     name: 'Bak Kut Teh',       emoji: '🫕', xp: 35 },
  { id: 'popiah',          name: 'Popiah',            emoji: '🌯', xp: 20 },
  { id: 'hokkien_mee',     name: 'Hokkien Mee',       emoji: '🍝', xp: 35 },
  { id: 'rojak',           name: 'Rojak',             emoji: '🥗', xp: 20 },
  { id: 'ice_kachang',     name: 'Ice Kachang',       emoji: '🧊', xp: 20 },
  { id: 'kueh_lapis',      name: 'Kueh Lapis',        emoji: '🎂', xp: 20 },
  { id: 'ondeh_ondeh',     name: 'Ondeh Ondeh',       emoji: '🍡', xp: 20 },
  { id: 'tau_huay',        name: 'Tau Huay',          emoji: '🍮', xp: 20 },
  { id: 'mee_rebus',       name: 'Mee Rebus',         emoji: '🍜', xp: 35 },
  { id: 'ayam_rendang',    name: 'Ayam Rendang',      emoji: '🍖', xp: 35 },
  { id: 'beef_rendang',    name: 'Beef Rendang',      emoji: '🥩', xp: 35 },
  { id: 'kueh_salat',      name: 'Kueh Salat',        emoji: '🍰', xp: 20 },
  { id: 'durian_pengat',   name: 'Durian Pengat',     emoji: '🍈', xp: 50 },
  { id: 'curry_bun',       name: 'Curry Bun',         emoji: '🥯', xp: 10 },
  { id: 'kacang_puteh',    name: 'Kacang Puteh',      emoji: '🥜', xp: 10 },
  { id: 'ice_cream_sandwich', name: 'Ice Cream Sandwich', emoji: '🍦', xp: 10 },
  { id: 'muah_chee',       name: 'Muah Chee',         emoji: '🍡', xp: 10 },
  { id: 'kueh_tutu',       name: 'Kueh Tutu',         emoji: '🧁', xp: 10 },
  { id: 'bbq_chicken_wing', name: 'BBQ Chicken Wing', emoji: '🍗', xp: 20 },
  { id: 'lontong',         name: 'Lontong',           emoji: '🍛', xp: 20 },
]

export function getFoodDef(id: string): FoodDef | undefined {
  return FOODS.find((f) => f.id === id)
}

export const SNACK_XP = 10

export function isSnack(foodId: string): boolean {
  return getFoodDef(foodId)?.xp === SNACK_XP
}

// Total creature power needed to send creatures to a food, by the food's XP tier.
// A creature has 5 power per level, so a snack (5) is the only food that one
// fresh creature clears alone.
const POWER_BY_XP: Record<number, number> = { [SNACK_XP]: 5, 20: 8, 35: 10, 50: 14 }

export function foodPowerRequirement(foodId: string): number {
  const def = getFoodDef(foodId)
  if (!def) return 0
  return POWER_BY_XP[def.xp] ?? Math.round(def.xp / 3.5)
}

// The share of picks, out of 100, that go to each tier. The dishes of a tier split
// its share equally, so a new dish does not make its tier more common.
const SHARE_BY_XP: Record<number, number> = { [SNACK_XP]: 42, 20: 31, 35: 23, 50: 4 }
const DISHES_BY_XP = FOODS.reduce<Record<number, number>>((n, f) => ({ ...n, [f.xp]: (n[f.xp] ?? 0) + 1 }), {})
const foodWeight = (f: FoodDef) => (SHARE_BY_XP[f.xp] ?? 1) / DISHES_BY_XP[f.xp]
const TOTAL_WEIGHT = FOODS.reduce((sum, f) => sum + foodWeight(f), 0)
const ROLL_STEPS = 1 << 20

// A weighted dish for a whole number, such as a hash. The same number gives the
// same dish, so a hash of the date gives every player the same food.
export function pickFood(roll: number, pool: FoodDef[] = FOODS): FoodDef {
  const total = pool === FOODS ? TOTAL_WEIGHT : pool.reduce((sum, f) => sum + foodWeight(f), 0)
  let r = ((Math.abs(Math.floor(roll)) % ROLL_STEPS) / ROLL_STEPS) * total
  for (const f of pool) {
    r -= foodWeight(f)
    if (r < 0) return f
  }
  return pool[pool.length - 1]
}

export function randomFood(): FoodDef {
  return pickFood(Math.random() * 2 ** 32)
}
