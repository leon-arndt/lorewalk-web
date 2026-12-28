import type * as T3 from 'three'

type Three = typeof T3

// Singapore critters built from three.js shapes: the kampung chicken and the red
// junglefowl, the Asian koel, the myna, the sparrow, the hornbill, the parakeet,
// the kingfisher, the cicada, the otter, the civet, the squirrel, the macaque,
// the pangolin, the tortoise, the bullfrog, the gecko, the water monitor, and the snail. A creature with a `body` in
// data/creatures.ts uses one of these instead of the rigged cat. Each model faces
// +z, stands on y = 0, and has named parts that animateAnimal() moves:
// Legs (LegL, LegR, Leg*), wings (WingL, WingR), Head, Tail, and Body.

export type AnimalBody = 'chicken' | 'cicada' | 'koel' | 'myna' | 'sparrow' | 'otter' | 'tortoise' | 'gecko' | 'monitor' | 'hornbill' | 'parakeet'
  | 'civet' | 'frog' | 'squirrel' | 'macaque' | 'kingfisher' | 'pangolin' | 'snail'

// Height of each animal next to the cat, which creaturePreview and the map fit
// to MODEL_FIT_HEIGHT. A real cicada is tiny; this one is toy-sized to read.
const FIT: Record<AnimalBody, number> = { chicken: 0.85, koel: 0.75, myna: 0.65, sparrow: 0.5, cicada: 0.55, otter: 0.55, tortoise: 0.45, gecko: 0.26, monitor: 0.34, hornbill: 0.95, parakeet: 0.7,
  civet: 0.5, frog: 0.3, squirrel: 0.45, macaque: 0.8, kingfisher: 0.6, pangolin: 0.4, snail: 0.42 }

interface Palette { main: number; second: number; shiny: boolean }

function makeMat(THREE: Three, color: number, opts: { rough?: number; opacity?: number; emissive?: number } = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: opts.rough ?? 0.6, metalness: 0,
    transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1,
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissive ? 0.25 : 0,
  })
}

function mesh(THREE: Three, geo: T3.BufferGeometry, mat: T3.Material, pos: [number, number, number], name?: string) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(...pos)
  if (name) m.name = name
  return m
}

// A leg that swings from the hip: the group sits at the hip, the mesh hangs below.
function leg(THREE: Three, name: string, mat: T3.Material, hip: [number, number, number], length: number, radius: number) {
  const g = new THREE.Group()
  g.name = name
  g.position.set(...hip)
  g.add(mesh(THREE, new THREE.CylinderGeometry(radius, radius, length, 6), mat, [0, -length / 2, 0]))
  const foot = mesh(THREE, new THREE.BoxGeometry(radius * 5, radius * 1.2, radius * 6), mat, [0, -length, radius * 2])
  g.add(foot)
  return g
}

function eyes(THREE: Three, parent: T3.Object3D, color: number, y: number, z: number, x: number, r: number) {
  for (const side of [-1, 1]) {
    parent.add(mesh(THREE, new THREE.SphereGeometry(r, 10, 8), makeMat(THREE, color, { rough: 0.2 }), [side * x, y, z], 'Eye'))
  }
}

function buildChicken(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { emissive: p.shiny ? 0xfacc15 : undefined })
  const second = makeMat(THREE, p.second)
  const red = makeMat(THREE, 0xdc2626, { rough: 0.5 })
  const yellow = makeMat(THREE, 0xf59e0b, { rough: 0.5 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.32, 18, 14), main, [0, 0.58, 0])
  torso.scale.set(0.9, 0.85, 1.12)
  body.add(torso)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.68, -0.28)
  for (const [i, tilt] of [[-1, 0.5], [0, 0.85], [1, 0.5]] as const) {
    const feather = mesh(THREE, new THREE.BoxGeometry(0.07, 0.42, 0.14), second, [i * 0.08, 0.16, -0.04])
    feather.rotation.x = -tilt
    feather.rotation.z = i * 0.25
    tail.add(feather)
  }
  body.add(tail)

  for (const side of [-1, 1]) {
    const wing = mesh(THREE, new THREE.SphereGeometry(0.2, 12, 8), second, [side * 0.27, 0.6, -0.02], side < 0 ? 'WingL' : 'WingR')
    wing.scale.set(0.35, 0.75, 1.15)
    body.add(wing)
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.86, 0.24)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.15, 16, 12), main, [0, 0.06, 0]))
  for (const [z, y, r] of [[-0.05, 0.22, 0.05], [0.01, 0.24, 0.06], [0.07, 0.22, 0.05]] as const) {
    head.add(mesh(THREE, new THREE.SphereGeometry(r, 8, 6), red, [0, y, z]))
  }
  const beak = mesh(THREE, new THREE.ConeGeometry(0.045, 0.12, 6), yellow, [0, 0.04, 0.17])
  beak.rotation.x = Math.PI / 2
  head.add(beak)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.04, 8, 6), red, [0, -0.04, 0.13]))
  eyes(THREE, head, 0x111827, 0.09, 0.1, 0.1, 0.03)
  body.add(head)

  g.add(body)
  g.add(leg(THREE, 'LegL', yellow, [-0.1, 0.32, 0.02], 0.3, 0.025))
  g.add(leg(THREE, 'LegR', yellow, [0.1, 0.32, 0.02], 0.3, 0.025))
  return g
}

function buildKoel(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.35, emissive: p.shiny ? 0xfacc15 : undefined })
  const spots = makeMat(THREE, p.second, { rough: 0.6 })
  const beakMat = makeMat(THREE, 0xc8d6a0, { rough: 0.4 })
  const legMat = makeMat(THREE, 0x475569)

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.24, 18, 14), main, [0, 0.5, 0])
  torso.scale.set(0.8, 0.8, 1.35)
  torso.rotation.x = -0.25
  body.add(torso)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.46, -0.28)
  const feathers = mesh(THREE, new THREE.BoxGeometry(0.14, 0.04, 0.6), main, [0, -0.06, -0.26])
  feathers.rotation.x = 0.3
  tail.add(feathers)
  body.add(tail)

  for (const side of [-1, 1]) {
    const wing = mesh(THREE, new THREE.SphereGeometry(0.18, 12, 8), main, [side * 0.18, 0.52, -0.04], side < 0 ? 'WingL' : 'WingR')
    wing.scale.set(0.3, 0.65, 1.45)
    body.add(wing)
  }

  // The female koel is brown with pale spots. The male is all black.
  if (p.second !== p.main) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const dot = mesh(THREE, new THREE.SphereGeometry(0.025, 6, 4), spots, [Math.cos(a) * 0.16, 0.6 + Math.sin(a * 2) * 0.05, -0.1 + Math.sin(a) * 0.18])
      body.add(dot)
    }
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.74, 0.26)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.15, 16, 12), main, [0, 0, 0]))
  const beak = mesh(THREE, new THREE.ConeGeometry(0.045, 0.16, 6), beakMat, [0, -0.02, 0.18])
  beak.rotation.x = Math.PI / 2
  head.add(beak)
  // The koel's eye is a bright red ring.
  eyes(THREE, head, 0xdc2626, 0.03, 0.09, 0.1, 0.035)
  body.add(head)

  g.add(body)
  g.add(leg(THREE, 'LegL', legMat, [-0.08, 0.3, 0.04], 0.28, 0.02))
  g.add(leg(THREE, 'LegR', legMat, [0.08, 0.3, 0.04], 0.28, 0.02))
  return g
}

// The myna that picks at hawker-centre tables: a stocky bird with a white
// patch on each wing, a short tail, and a yellow bill and legs.
function buildMyna(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.5, emissive: p.shiny ? 0xfacc15 : undefined })
  const patch = makeMat(THREE, p.second, { rough: 0.6 })
  const yellow = makeMat(THREE, 0xf2b705, { rough: 0.45 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.25, 18, 14), main, [0, 0.5, 0])
  torso.scale.set(0.88, 0.88, 1.15)
  torso.rotation.x = -0.15
  body.add(torso)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.5, -0.26)
  const feathers = mesh(THREE, new THREE.BoxGeometry(0.16, 0.04, 0.24), main, [0, -0.03, -0.1])
  feathers.rotation.x = 0.35
  tail.add(feathers)
  tail.add(mesh(THREE, new THREE.BoxGeometry(0.16, 0.042, 0.05), patch, [0, -0.07, -0.21]))
  body.add(tail)

  for (const side of [-1, 1]) {
    const wing = new THREE.Group()
    wing.name = side < 0 ? 'WingL' : 'WingR'
    wing.position.set(side * 0.19, 0.53, -0.03)
    const blade = mesh(THREE, new THREE.SphereGeometry(0.17, 12, 8), main, [0, 0, 0])
    blade.scale.set(0.3, 0.65, 1.3)
    wing.add(blade)
    const spot = mesh(THREE, new THREE.SphereGeometry(0.06, 8, 6), patch, [side * 0.035, -0.02, -0.1])
    spot.scale.set(0.5, 0.8, 1.2)
    wing.add(spot)
    body.add(wing)
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.76, 0.22)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.14, 16, 12), main, [0, 0, 0]))
  // A small tuft of feathers on the forehead.
  const tuft = mesh(THREE, new THREE.ConeGeometry(0.04, 0.09, 6), main, [0, 0.13, 0.09])
  tuft.rotation.x = 0.6
  head.add(tuft)
  const beak = mesh(THREE, new THREE.ConeGeometry(0.04, 0.12, 6), yellow, [0, -0.02, 0.17])
  beak.rotation.x = Math.PI / 2
  head.add(beak)
  eyes(THREE, head, 0xf59e0b, 0.03, 0.09, 0.095, 0.03)
  body.add(head)

  g.add(body)
  g.add(leg(THREE, 'LegL', yellow, [-0.08, 0.3, 0.03], 0.28, 0.022))
  g.add(leg(THREE, 'LegR', yellow, [0.08, 0.3, 0.03], 0.28, 0.022))
  return g
}

// The Eurasian tree sparrow of the HDB estates and the hawker centres: a plump,
// round bird with a chestnut cap, a white cheek with a black spot, a black bib,
// a brown back with a white wing bar, and a short dark beak.
function buildSparrow(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.6, emissive: p.shiny ? 0xfacc15 : undefined })
  const belly = makeMat(THREE, p.second, { rough: 0.7 })
  const cap = makeMat(THREE, 0x7a3416, { rough: 0.6 })
  const white = makeMat(THREE, 0xf5f2ea, { rough: 0.7 })
  const black = makeMat(THREE, 0x1c1917, { rough: 0.5 })
  const legMat = makeMat(THREE, 0xb08468, { rough: 0.6 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.24, 18, 14), main, [0, 0.42, 0])
  torso.scale.set(0.95, 0.9, 1.1)
  body.add(torso)
  const front = mesh(THREE, new THREE.SphereGeometry(0.2, 16, 12), belly, [0, 0.37, 0.07])
  front.scale.set(0.95, 0.95, 1)
  body.add(front)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.44, -0.24)
  const feathers = mesh(THREE, new THREE.BoxGeometry(0.13, 0.035, 0.2), main, [0, 0.01, -0.08])
  feathers.rotation.x = -0.25
  tail.add(feathers)
  body.add(tail)

  for (const side of [-1, 1]) {
    const wing = new THREE.Group()
    wing.name = side < 0 ? 'WingL' : 'WingR'
    wing.position.set(side * 0.19, 0.46, -0.04)
    const blade = mesh(THREE, new THREE.SphereGeometry(0.16, 12, 8), main, [0, 0, 0])
    blade.scale.set(0.3, 0.62, 1.25)
    wing.add(blade)
    const bar = mesh(THREE, new THREE.BoxGeometry(0.02, 0.022, 0.12), white, [side * 0.04, 0.04, 0.03])
    bar.rotation.x = 0.25
    wing.add(bar)
    body.add(wing)
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.66, 0.17)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.135, 16, 12), white, [0, 0, 0]))
  const crown = mesh(THREE, new THREE.SphereGeometry(0.14, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, [0, 0.01, -0.005])
  crown.rotation.x = -0.35
  head.add(crown)
  for (const side of [-1, 1]) {
    const spot = mesh(THREE, new THREE.SphereGeometry(0.03, 8, 6), black, [side * 0.122, -0.035, 0.0])
    spot.scale.set(0.4, 1, 1)
    head.add(spot)
  }
  const bib = mesh(THREE, new THREE.SphereGeometry(0.06, 10, 8), black, [0, -0.09, 0.08])
  bib.scale.set(1, 0.8, 0.6)
  head.add(bib)
  const beak = mesh(THREE, new THREE.ConeGeometry(0.035, 0.07, 6), black, [0, -0.02, 0.15])
  beak.rotation.x = Math.PI / 2
  head.add(beak)
  eyes(THREE, head, 0x111827, 0.025, 0.1, 0.085, 0.025)
  body.add(head)

  g.add(body)
  g.add(leg(THREE, 'LegL', legMat, [-0.07, 0.24, 0.03], 0.22, 0.018))
  g.add(leg(THREE, 'LegR', legMat, [0.07, 0.24, 0.03], 0.22, 0.018))
  return g
}

function buildCicada(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.45, emissive: p.shiny ? 0xfacc15 : undefined })
  const dark = makeMat(THREE, p.second, { rough: 0.5 })
  const wingMat = makeMat(THREE, 0xe0f2fe, { rough: 0.15, opacity: 0.55 })
  const veinMat = makeMat(THREE, 0x334155)

  const body = new THREE.Group()
  body.name = 'Body'
  const abdomen = mesh(THREE, new THREE.CapsuleGeometry(0.16, 0.36, 6, 12), main, [0, 0.3, -0.06])
  abdomen.rotation.x = Math.PI / 2
  body.add(abdomen)
  for (let i = 0; i < 4; i++) {
    const band = mesh(THREE, new THREE.TorusGeometry(0.155, 0.012, 6, 18), dark, [0, 0.3, -0.24 + i * 0.08])
    body.add(band)
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.32, 0.26)
  const face = mesh(THREE, new THREE.SphereGeometry(0.15, 16, 12), dark, [0, 0, 0])
  face.scale.set(1.35, 0.8, 0.8)
  head.add(face)
  eyes(THREE, head, 0x7f1d1d, 0.04, 0.03, 0.19, 0.06)
  body.add(head)

  // Clear wings fold like a tent over the back.
  for (const side of [-1, 1]) {
    const wing = new THREE.Group()
    wing.name = side < 0 ? 'WingL' : 'WingR'
    wing.position.set(side * 0.06, 0.44, 0.12)
    wing.rotation.z = side * 0.55
    const blade = mesh(THREE, new THREE.SphereGeometry(0.2, 12, 8), wingMat, [side * 0.02, 0, -0.32])
    blade.scale.set(0.7, 0.08, 2.1)
    wing.add(blade)
    const vein = mesh(THREE, new THREE.BoxGeometry(0.012, 0.012, 0.7), veinMat, [side * 0.02, 0.012, -0.3])
    wing.add(vein)
    body.add(wing)
  }

  g.add(body)
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const l = leg(THREE, `Leg${side < 0 ? 'L' : 'R'}${i}`, dark, [side * 0.12, 0.22, 0.12 - i * 0.12], 0.2, 0.014)
      l.rotation.z = side * 0.5
      g.add(l)
    }
  }
  return g
}

// Four short legs, named Leg0 to Leg3: front left, front right, back left, back right.
function fourLegs(THREE: Three, g: T3.Group, mat: T3.Material, x: number, front: number, back: number, hip: number, length: number, radius: number) {
  const spots: Array<[number, number]> = [[-x, front], [x, front], [-x, back], [x, back]]
  spots.forEach(([lx, lz], i) => g.add(leg(THREE, `Leg${i}`, mat, [lx, hip, lz], length, radius)))
}

// The smooth-coated otter, the family of otters that every Singaporean has seen
// at Marina Bay: a long body, a pale throat, and a thick tail that tapers.
function buildOtter(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.4, emissive: p.shiny ? 0xfacc15 : undefined })
  const pale = makeMat(THREE, p.second, { rough: 0.6 })
  const dark = makeMat(THREE, 0x1c1917, { rough: 0.3 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.CapsuleGeometry(0.17, 0.5, 6, 14), main, [0, 0.3, -0.02])
  torso.rotation.x = Math.PI / 2
  body.add(torso)
  const belly = mesh(THREE, new THREE.CapsuleGeometry(0.12, 0.3, 4, 10), pale, [0, 0.24, 0.12])
  belly.rotation.x = Math.PI / 2
  body.add(belly)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.28, -0.42)
  const taper = mesh(THREE, new THREE.ConeGeometry(0.1, 0.5, 10), main, [0, -0.04, -0.22])
  taper.rotation.x = -Math.PI / 2 - 0.2
  tail.add(taper)
  body.add(tail)

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.42, 0.38)
  const skull = mesh(THREE, new THREE.SphereGeometry(0.14, 16, 12), main, [0, 0, 0])
  skull.scale.set(1.05, 0.9, 1.1)
  head.add(skull)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.085, 12, 8), pale, [0, -0.04, 0.09]))
  head.add(mesh(THREE, new THREE.SphereGeometry(0.035, 8, 6), dark, [0, 0, 0.16], 'Nose'))
  for (const side of [-1, 1]) {
    head.add(mesh(THREE, new THREE.SphereGeometry(0.03, 6, 4), main, [side * 0.11, 0.08, -0.02]))
  }
  eyes(THREE, head, 0x111827, 0.04, 0.1, 0.07, 0.025)
  body.add(head)

  g.add(body)
  fourLegs(THREE, g, main, 0.1, 0.2, -0.24, 0.16, 0.14, 0.04)
  return g
}

// A temple tortoise, as in the tortoise ponds of Singapore's temples: a domed
// shell over a pale body, a slow head, and four stubby legs.
function buildTortoise(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const shell = makeMat(THREE, p.main, { rough: 0.5, emissive: p.shiny ? 0xfacc15 : undefined })
  const skin = makeMat(THREE, p.second, { rough: 0.7 })
  const rim = makeMat(THREE, 0x3f3a22, { rough: 0.6 })

  const body = new THREE.Group()
  body.name = 'Body'
  const dome = mesh(THREE, new THREE.SphereGeometry(0.34, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), shell, [0, 0.16, 0])
  dome.scale.set(1, 0.75, 1.15)
  body.add(dome)
  const edge = mesh(THREE, new THREE.TorusGeometry(0.33, 0.03, 6, 24), rim, [0, 0.16, 0])
  edge.rotation.x = Math.PI / 2
  edge.scale.set(1, 1.15, 1)
  body.add(edge)
  // Raised plates on the dome.
  for (const [x, z] of [[0, 0], [-0.14, 0.12], [0.14, 0.12], [-0.14, -0.12], [0.14, -0.12]] as const) {
    const plate = mesh(THREE, new THREE.CylinderGeometry(0.07, 0.08, 0.03, 6), rim, [x, 0.4 - Math.hypot(x, z) * 0.5, z * 1.1])
    plate.rotation.set(z * 1.6, 0, -x * 1.6)
    body.add(plate)
  }
  body.add(mesh(THREE, new THREE.CylinderGeometry(0.3, 0.3, 0.06, 18), skin, [0, 0.14, 0]))

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.15, -0.38)
  const point = mesh(THREE, new THREE.ConeGeometry(0.035, 0.1, 6), skin, [0, 0, -0.03])
  point.rotation.x = -Math.PI / 2
  tail.add(point)
  body.add(tail)

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.2, 0.4)
  head.add(mesh(THREE, new THREE.CylinderGeometry(0.06, 0.07, 0.14, 8), skin, [0, -0.02, -0.06]))
  head.add(mesh(THREE, new THREE.SphereGeometry(0.09, 14, 10), skin, [0, 0.03, 0.03]))
  eyes(THREE, head, 0x111827, 0.06, 0.08, 0.06, 0.018)
  head.add(ancientCoin(THREE))
  body.add(head)

  g.add(body)
  fourLegs(THREE, g, skin, 0.22, 0.2, -0.2, 0.12, 0.1, 0.05)
  return g
}

// An old Chinese cash coin with a square hole, held flat in the tortoise's beak,
// face up. Its back edge tucks into the front of the head sphere (radius 0.09 at
// y 0.03, z 0.03), at the height of the mouth.
function ancientCoin(THREE: Three): T3.Mesh {
  const r = 0.085
  const hole = 0.026
  const shape = new THREE.Shape()
  shape.absarc(0, 0, r, 0, Math.PI * 2, false)
  const square = new THREE.Path()
  square.moveTo(-hole, -hole)
  square.lineTo(-hole, hole)
  square.lineTo(hole, hole)
  square.lineTo(hole, -hole)
  square.lineTo(-hole, -hole)
  shape.holes.push(square)
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 24 })
  geo.translate(0, 0, -0.004)
  const mat = new THREE.MeshStandardMaterial({ color: 0xc9a043, roughness: 0.35, metalness: 0.65, emissive: 0x3a2a08, emissiveIntensity: 0.3 })
  const coin = mesh(THREE, geo, mat, [0, 0, 0.16], 'Coin')
  coin.rotation.x = -Math.PI / 2
  return coin
}

// The gecko: the cicak on every HDB wall, and the louder tokay. A flat body on
// legs that splay to the sides, gold eyes with a slit, and a long tail in two
// parts so that it can curl. A gecko has no eyelids, so the eyes carry no "Eye"
// name and do not blink. Legs Leg0 to Leg3: front left, front right, back left,
// back right.
function buildGecko(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const skin = makeMat(THREE, p.main, { rough: 0.45, emissive: p.shiny ? 0xfacc15 : undefined })
  const spot = makeMat(THREE, p.second, { rough: 0.5 })
  const gold = makeMat(THREE, 0xd4a017, { rough: 0.2 })
  const pupil = makeMat(THREE, 0x111827, { rough: 0.3 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.16, 18, 12), skin, [0, 0.12, 0])
  torso.scale.set(1, 0.5, 2.1)
  body.add(torso)
  // The tokay is spotted. The cicak is plain.
  if (p.second !== p.main) {
    for (let i = 0; i < 9; i++) {
      const dot = mesh(THREE, new THREE.SphereGeometry(0.032, 8, 6), spot, [((i % 3) - 1) * 0.06, 0.19, -0.24 + Math.floor(i / 3) * 0.2 + (i % 2) * 0.05])
      dot.scale.y = 0.4
      body.add(dot)
    }
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.14, 0.38)
  const skull = mesh(THREE, new THREE.SphereGeometry(0.12, 16, 12), skin, [0, 0, 0])
  skull.scale.set(1.15, 0.65, 1.25)
  head.add(skull)
  for (const side of [-1, 1]) {
    head.add(mesh(THREE, new THREE.SphereGeometry(0.045, 12, 10), gold, [side * 0.09, 0.04, 0.03]))
    head.add(mesh(THREE, new THREE.BoxGeometry(0.008, 0.05, 0.01), pupil, [side * 0.134, 0.04, 0.03]))
  }
  body.add(head)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.11, -0.3)
  const base = mesh(THREE, new THREE.CylinderGeometry(0.05, 0.08, 0.32, 10), skin, [0, 0, -0.16])
  base.rotation.x = Math.PI / 2
  tail.add(base)
  const tip = new THREE.Group()
  tip.name = 'TailTip'
  tip.position.z = -0.32
  const point = mesh(THREE, new THREE.ConeGeometry(0.05, 0.36, 10), skin, [0, 0, -0.18])
  point.rotation.x = -Math.PI / 2
  tip.add(point)
  tail.add(tip)
  body.add(tail)

  const spots: Array<[number, number]> = [[-1, 0.18], [1, 0.18], [-1, -0.18], [1, -0.18]]
  spots.forEach(([side, z], i) => {
    const l = new THREE.Group()
    l.name = `Leg${i}`
    l.position.set(side * 0.12, 0.1, z)
    const upper = mesh(THREE, new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), skin, [side * 0.08, 0, 0])
    upper.rotation.z = Math.PI / 2
    l.add(upper)
    l.add(mesh(THREE, new THREE.CylinderGeometry(0.022, 0.022, 0.1, 6), skin, [side * 0.16, -0.05, 0]))
    // The sticky toe pads, spread like a hand.
    for (let k = 0; k < 4; k++) {
      const a = (k - 1.5) * 0.5
      l.add(mesh(THREE, new THREE.SphereGeometry(0.02, 8, 6), skin, [side * 0.16 + Math.sin(a) * side * 0.04, -0.1, Math.cos(a) * 0.04]))
    }
    body.add(l)
  })

  g.add(body)
  return g
}

// The Malayan water monitor: a long, low body with rows of pale yellow spots, a
// long neck and snout, a thick tail, and a forked tongue that flicks. It has the
// part names of the gecko, so it walks the same way, and a Tongue too.
function buildMonitor(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const skin = makeMat(THREE, p.main, { rough: 0.55, emissive: p.shiny ? 0xfacc15 : undefined })
  const spot = makeMat(THREE, p.second, { rough: 0.6 })
  const pupil = makeMat(THREE, 0x111827, { rough: 0.2 })
  const claw = makeMat(THREE, 0x1c1917, { rough: 0.4 })
  const tongueMat = makeMat(THREE, 0xdb5a8a, { rough: 0.3 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.16, 20, 14), skin, [0, 0.12, 0])
  torso.scale.set(1.05, 0.55, 2.4)
  body.add(torso)
  // The pale spots run in bands across the back.
  for (let row = 0; row < 5; row++) {
    for (const x of [-0.08, 0, 0.08]) {
      const dot = mesh(THREE, new THREE.SphereGeometry(0.026, 8, 6), spot, [x, 0.2 - Math.abs(x) * 0.25, -0.26 + row * 0.13])
      dot.scale.y = 0.35
      body.add(dot)
    }
  }

  const neck = mesh(THREE, new THREE.SphereGeometry(0.07, 14, 10), skin, [0, 0.135, 0.38])
  neck.scale.set(1, 0.8, 2)
  body.add(neck)

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.15, 0.5)
  const skull = mesh(THREE, new THREE.SphereGeometry(0.08, 16, 12), skin, [0, 0, 0.04])
  skull.scale.set(1, 0.7, 1.7)
  head.add(skull)
  const snout = mesh(THREE, new THREE.SphereGeometry(0.05, 12, 8), skin, [0, -0.01, 0.15])
  snout.scale.set(0.9, 0.6, 1.4)
  head.add(snout)
  for (const side of [-1, 1]) {
    head.add(mesh(THREE, new THREE.SphereGeometry(0.018, 8, 6), pupil, [side * 0.062, 0.022, 0.06], 'Eye'))
  }
  const tongue = new THREE.Group()
  tongue.name = 'Tongue'
  tongue.position.set(0, -0.015, 0.21)
  for (const side of [-1, 1]) {
    const fork = mesh(THREE, new THREE.CylinderGeometry(0.006, 0.006, 0.09, 5), tongueMat, [side * 0.012, 0, 0.045])
    fork.rotation.x = Math.PI / 2
    fork.rotation.z = side * 0.25
    tongue.add(fork)
  }
  tongue.scale.z = 0.01
  head.add(tongue)
  body.add(head)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.11, -0.34)
  const base = mesh(THREE, new THREE.CylinderGeometry(0.05, 0.085, 0.42, 14), skin, [0, 0, -0.21])
  base.rotation.x = Math.PI / 2
  tail.add(base)
  tail.add(mesh(THREE, new THREE.SphereGeometry(0.05, 12, 8), skin, [0, 0, -0.42]))
  const tip = new THREE.Group()
  tip.name = 'TailTip'
  tip.position.z = -0.42
  const point = mesh(THREE, new THREE.ConeGeometry(0.05, 0.6, 14), skin, [0, 0, -0.3])
  point.rotation.x = -Math.PI / 2
  tip.add(point)
  for (let k = 0; k < 3; k++) {
    const band = mesh(THREE, new THREE.SphereGeometry(0.022, 8, 6), spot, [0, 0.042 - k * 0.012, -0.1 - k * 0.15])
    band.scale.set(1, 0.4, 1.6)
    tip.add(band)
  }
  tail.add(tip)
  body.add(tail)

  const spots: Array<[number, number]> = [[-1, 0.22], [1, 0.22], [-1, -0.22], [1, -0.22]]
  spots.forEach(([side, z], i) => {
    const l = new THREE.Group()
    l.name = `Leg${i}`
    // The legs sprawl out to the side, so the belly stays low.
    l.position.set(side * 0.13, 0.1, z)
    const upper = mesh(THREE, new THREE.CapsuleGeometry(0.035, 0.12, 4, 8), skin, [side * 0.07, 0, 0])
    upper.rotation.z = Math.PI / 2
    l.add(upper)
    l.add(mesh(THREE, new THREE.CapsuleGeometry(0.03, 0.06, 4, 8), skin, [side * 0.14, -0.05, 0]))
    // Four clawed toes that point forward.
    for (let k = 0; k < 4; k++) {
      const a = (k - 1.5) * 0.35
      const toe = mesh(THREE, new THREE.ConeGeometry(0.012, 0.06, 5), claw, [side * 0.14 + Math.sin(a) * 0.04, -0.09, Math.cos(a) * 0.04])
      toe.rotation.x = Math.PI / 2
      toe.rotation.y = a
      l.add(toe)
    }
    body.add(l)
  })

  g.add(body)
  return g
}

// The oriental pied hornbill, the "toucan" of Pulau Ubin, Changi, and Punggol:
// a black bird with a white belly, white tips on a long tail, and a huge ivory
// bill with a casque on top.
function buildHornbill(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.45, emissive: p.shiny ? 0xfacc15 : undefined })
  const white = makeMat(THREE, p.second, { rough: 0.6 })
  const ivory = makeMat(THREE, 0xf3e6b0, { rough: 0.35 })
  const yellow = makeMat(THREE, 0xf0c64a, { rough: 0.35 })
  const legMat = makeMat(THREE, 0x334155)

  const body = new THREE.Group()
  body.name = 'Body'
  // The hornbill stands low on short legs.
  body.position.y = -0.12
  const torso = mesh(THREE, new THREE.SphereGeometry(0.26, 18, 14), main, [0, 0.55, 0])
  torso.scale.set(0.85, 0.85, 1.3)
  torso.rotation.x = -0.2
  body.add(torso)
  const belly = mesh(THREE, new THREE.SphereGeometry(0.2, 16, 12), white, [0, 0.46, 0.08])
  belly.scale.set(0.9, 0.7, 1.1)
  body.add(belly)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.52, -0.3)
  const feathers = mesh(THREE, new THREE.BoxGeometry(0.18, 0.04, 0.56), main, [0, -0.093, -0.254])
  feathers.rotation.x = -0.35
  tail.add(feathers)
  const tip = mesh(THREE, new THREE.BoxGeometry(0.182, 0.042, 0.14), white, [0, -0.171, -0.47])
  tip.rotation.x = -0.35
  tail.add(tip)
  body.add(tail)

  for (const side of [-1, 1]) {
    const wing = new THREE.Group()
    wing.name = side < 0 ? 'WingL' : 'WingR'
    wing.position.set(side * 0.2, 0.58, -0.04)
    const blade = mesh(THREE, new THREE.SphereGeometry(0.19, 12, 8), main, [0, 0, 0])
    blade.scale.set(0.3, 0.65, 1.4)
    wing.add(blade)
    // The white edge shows as a band at the back of the folded wing.
    const edge = mesh(THREE, new THREE.SphereGeometry(0.08, 8, 6), white, [side * 0.03, -0.04, -0.17])
    edge.scale.set(0.5, 0.6, 1.3)
    wing.add(edge)
    body.add(wing)
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.84, 0.27)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.14, 16, 12), main, [0, 0, 0]))
  const bill = mesh(THREE, new THREE.ConeGeometry(0.08, 0.42, 10), ivory, [0, -0.07, 0.3])
  bill.rotation.x = Math.PI / 2 + 0.3
  head.add(bill)
  // The casque rides on top of the bill, as long as half of it.
  const casque = mesh(THREE, new THREE.SphereGeometry(0.07, 12, 8), yellow, [0, 0.04, 0.2])
  casque.scale.set(0.85, 0.85, 2.3)
  casque.rotation.x = 0.15
  head.add(casque)
  // A pale blue ring of bare skin around each eye.
  const ring = makeMat(THREE, 0xb7d3e8, { rough: 0.5 })
  for (const side of [-1, 1]) head.add(mesh(THREE, new THREE.SphereGeometry(0.04, 10, 8), ring, [side * 0.1, 0.035, 0.08]))
  eyes(THREE, head, 0x111827, 0.035, 0.105, 0.115, 0.022)
  body.add(head)

  g.add(body)
  g.add(leg(THREE, 'LegL', legMat, [-0.09, 0.2, 0.03], 0.18, 0.028))
  g.add(leg(THREE, 'LegR', legMat, [0.09, 0.2, 0.03], 0.18, 0.028))
  return g
}

// The long-tailed parakeet, the green parrot that screeches in flocks over the
// rain trees: green all over, a rose cheek, a black chin stripe, a red bill,
// and a long, thin blue-green tail.
function buildParakeet(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.4, emissive: p.shiny ? 0xfacc15 : undefined })
  const tailMat = makeMat(THREE, p.second, { rough: 0.45 })
  const rose = makeMat(THREE, 0xe8899a, { rough: 0.5 })
  const black = makeMat(THREE, 0x1c1917, { rough: 0.5 })
  const red = makeMat(THREE, 0xc0262d, { rough: 0.35 })
  const legMat = makeMat(THREE, 0x8b8f98)

  const body = new THREE.Group()
  body.name = 'Body'
  body.position.y = -0.08
  const torso = mesh(THREE, new THREE.SphereGeometry(0.22, 18, 14), main, [0, 0.48, 0])
  torso.scale.set(0.85, 1, 1.05)
  torso.rotation.x = -0.4
  body.add(torso)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.4, -0.16)
  const feathers = mesh(THREE, new THREE.BoxGeometry(0.08, 0.03, 0.85), tailMat, [0, -0.14, -0.4])
  feathers.rotation.x = -0.35
  tail.add(feathers)
  body.add(tail)

  for (const side of [-1, 1]) {
    const wing = mesh(THREE, new THREE.SphereGeometry(0.17, 12, 8), main, [side * 0.16, 0.5, -0.04], side < 0 ? 'WingL' : 'WingR')
    wing.scale.set(0.3, 0.75, 1.35)
    wing.rotation.x = -0.4
    body.add(wing)
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.76, 0.13)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.13, 16, 12), main, [0, 0, 0]))
  for (const side of [-1, 1]) {
    const cheek = mesh(THREE, new THREE.SphereGeometry(0.06, 10, 8), rose, [side * 0.09, -0.02, 0.03])
    cheek.scale.set(0.5, 0.9, 1.2)
    head.add(cheek)
  }
  const chin = mesh(THREE, new THREE.BoxGeometry(0.12, 0.03, 0.05), black, [0, -0.1, 0.07])
  chin.rotation.x = 0.4
  head.add(chin)
  // A short, hooked bill that curves down.
  const bill = mesh(THREE, new THREE.ConeGeometry(0.05, 0.12, 8), red, [0, -0.03, 0.14])
  bill.rotation.x = Math.PI / 2 + 0.7
  head.add(bill)
  eyes(THREE, head, 0x111827, 0.03, 0.08, 0.09, 0.028)
  body.add(head)

  g.add(body)
  g.add(leg(THREE, 'LegL', legMat, [-0.07, 0.22, 0.03], 0.2, 0.02))
  g.add(leg(THREE, 'LegR', legMat, [0.07, 0.22, 0.03], 0.2, 0.02))
  return g
}

// The common palm civet, the musang that lives in the roofs of old shophouses:
// a long grey-brown body, dark legs and tail, three dark stripes down the back,
// and a dark mask with pale spots above and below each eye.
function buildCivet(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.6, emissive: p.shiny ? 0xfacc15 : undefined })
  const dark = makeMat(THREE, p.second, { rough: 0.6 })
  const pale = makeMat(THREE, 0xe8e2d6, { rough: 0.6 })
  const nose = makeMat(THREE, 0x1c1917, { rough: 0.3 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.CapsuleGeometry(0.15, 0.5, 6, 14), main, [0, 0.33, -0.02])
  torso.rotation.x = Math.PI / 2
  body.add(torso)
  for (const x of [-0.07, 0, 0.07]) {
    const stripe = mesh(THREE, new THREE.BoxGeometry(0.025, 0.02, 0.5), dark, [x, 0.475 - Math.abs(x) * 0.35, -0.04])
    body.add(stripe)
  }

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.32, -0.4)
  const taper = mesh(THREE, new THREE.ConeGeometry(0.07, 0.7, 10), dark, [0, -0.17, -0.3])
  taper.rotation.x = -Math.PI / 2 - 0.5
  tail.add(taper)
  body.add(tail)

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.43, 0.38)
  const skull = mesh(THREE, new THREE.SphereGeometry(0.12, 16, 12), main, [0, 0, 0])
  skull.scale.set(1, 0.9, 1.1)
  head.add(skull)
  const snout = mesh(THREE, new THREE.ConeGeometry(0.07, 0.16, 12), dark, [0, -0.03, 0.15])
  snout.rotation.x = Math.PI / 2
  head.add(snout)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.025, 8, 6), nose, [0, -0.03, 0.23], 'Nose'))
  const mask = mesh(THREE, new THREE.SphereGeometry(0.11, 14, 10), dark, [0, 0.02, 0.03])
  mask.scale.set(1.08, 0.45, 1)
  head.add(mask)
  for (const side of [-1, 1]) {
    head.add(mesh(THREE, new THREE.SphereGeometry(0.022, 8, 6), pale, [side * 0.06, 0.07, 0.09]))
    head.add(mesh(THREE, new THREE.SphereGeometry(0.022, 8, 6), pale, [side * 0.06, -0.035, 0.1]))
    head.add(mesh(THREE, new THREE.SphereGeometry(0.035, 8, 6), dark, [side * 0.08, 0.1, -0.03]))
  }
  eyes(THREE, head, 0x111827, 0.025, 0.105, 0.055, 0.022)
  body.add(head)

  g.add(body)
  fourLegs(THREE, g, dark, 0.09, 0.22, -0.24, 0.2, 0.18, 0.035)
  return g
}

// The banded bullfrog, which moos like a cow from the drains after rain: a round,
// fat brown body with a broad tan band down each side, and a small head.
function buildFrog(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.35, emissive: p.shiny ? 0xfacc15 : undefined })
  const band = makeMat(THREE, p.second, { rough: 0.45 })
  const belly = makeMat(THREE, 0xd8c8a8, { rough: 0.6 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.25, 20, 14), main, [0, 0.2, -0.02])
  torso.scale.set(1.1, 0.75, 1)
  body.add(torso)
  const under = mesh(THREE, new THREE.SphereGeometry(0.22, 16, 12), belly, [0, 0.15, 0.02])
  under.scale.set(1, 0.55, 0.95)
  body.add(under)
  for (const side of [-1, 1]) {
    const stripe = mesh(THREE, new THREE.SphereGeometry(0.06, 10, 8), band, [side * 0.2, 0.25, 0])
    stripe.scale.set(0.5, 0.5, 3.6)
    stripe.rotation.y = side * 0.25
    body.add(stripe)
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.24, 0.2)
  const skull = mesh(THREE, new THREE.SphereGeometry(0.13, 16, 12), main, [0, 0, 0])
  skull.scale.set(1.2, 0.7, 0.9)
  head.add(skull)
  const throat = mesh(THREE, new THREE.SphereGeometry(0.07, 12, 8), band, [0, -0.07, 0.04], 'Throat')
  throat.scale.set(1.2, 0.6, 1)
  head.add(throat)
  eyes(THREE, head, 0x111827, 0.05, 0.07, 0.08, 0.03)
  body.add(head)

  // The back legs fold beside the body. They push off on a hop.
  for (const side of [-1, 1]) {
    const back = new THREE.Group()
    back.name = side < 0 ? 'LegL' : 'LegR'
    back.position.set(side * 0.2, 0.12, -0.12)
    const thigh = mesh(THREE, new THREE.SphereGeometry(0.08, 10, 8), main, [0, 0, 0.02])
    thigh.scale.set(0.7, 0.6, 1.4)
    back.add(thigh)
    back.add(mesh(THREE, new THREE.BoxGeometry(0.1, 0.025, 0.16), main, [side * 0.02, -0.1, 0.06]))
    body.add(back)
    const front = mesh(THREE, new THREE.CylinderGeometry(0.025, 0.025, 0.13, 6), main, [side * 0.13, 0.07, 0.16])
    front.rotation.z = side * 0.3
    body.add(front)
    body.add(mesh(THREE, new THREE.BoxGeometry(0.06, 0.02, 0.07), main, [side * 0.15, 0.01, 0.19]))
  }

  g.add(body)
  return g
}

// The plantain squirrel of every park: a brown back, a rusty belly, a buff and
// black stripe down each side, and a bushy tail that curls up behind it.
function buildSquirrel(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.6, emissive: p.shiny ? 0xfacc15 : undefined })
  const belly = makeMat(THREE, p.second, { rough: 0.6 })
  const buff = makeMat(THREE, 0xd9c08f, { rough: 0.6 })
  const black = makeMat(THREE, 0x1c1917, { rough: 0.5 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.16, 18, 14), main, [0, 0.27, 0])
  torso.scale.set(0.85, 0.9, 1.3)
  torso.rotation.x = -0.3
  body.add(torso)
  const front = mesh(THREE, new THREE.SphereGeometry(0.13, 14, 10), belly, [0, 0.23, 0.05])
  front.scale.set(0.85, 0.85, 1.2)
  front.rotation.x = -0.3
  body.add(front)
  for (const side of [-1, 1]) {
    const light = mesh(THREE, new THREE.BoxGeometry(0.012, 0.03, 0.26), buff, [side * 0.135, 0.25, 0])
    light.rotation.x = -0.3
    body.add(light)
    const dark = mesh(THREE, new THREE.BoxGeometry(0.012, 0.025, 0.26), black, [side * 0.13, 0.22, -0.01])
    dark.rotation.x = -0.3
    body.add(dark)
  }

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.22, -0.18)
  for (const [y, z, r] of [[0.03, -0.08, 0.075], [0.15, -0.15, 0.095], [0.29, -0.14, 0.1], [0.4, -0.06, 0.085]] as const) {
    tail.add(mesh(THREE, new THREE.SphereGeometry(r, 12, 10), main, [0, y, z]))
  }
  body.add(tail)

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.42, 0.19)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.1, 16, 12), main, [0, 0, 0]))
  const snout = mesh(THREE, new THREE.SphereGeometry(0.055, 12, 8), main, [0, -0.025, 0.08])
  snout.scale.set(0.9, 0.8, 1)
  head.add(snout)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.018, 8, 6), black, [0, -0.01, 0.13], 'Nose'))
  for (const side of [-1, 1]) {
    const ear = mesh(THREE, new THREE.ConeGeometry(0.03, 0.06, 6), main, [side * 0.06, 0.09, -0.02])
    ear.rotation.z = -side * 0.3
    head.add(ear)
  }
  eyes(THREE, head, 0x111827, 0.025, 0.06, 0.07, 0.024)
  body.add(head)

  g.add(body)
  fourLegs(THREE, g, main, 0.07, 0.12, -0.1, 0.14, 0.12, 0.025)
  return g
}

// The long-tailed macaque of MacRitchie and Bukit Timah: grey-brown fur, a pale
// pink face with a short muzzle, a tuft of hair on the crown, and a long tail.
function buildMacaque(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.7, emissive: p.shiny ? 0xfacc15 : undefined })
  const face = makeMat(THREE, p.second, { rough: 0.6 })

  const body = new THREE.Group()
  body.name = 'Body'
  body.position.y = -0.08
  const torso = mesh(THREE, new THREE.CapsuleGeometry(0.15, 0.32, 6, 14), main, [0, 0.46, -0.02])
  torso.rotation.x = Math.PI / 2 - 0.15
  body.add(torso)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.48, -0.3)
  const rope = mesh(THREE, new THREE.CylinderGeometry(0.018, 0.03, 0.6, 8), main, [0, -0.144, -0.264])
  rope.rotation.x = -Math.PI / 2 - 0.5
  tail.add(rope)
  body.add(tail)

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.6, 0.3)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.13, 16, 12), main, [0, 0, 0]))
  const disk = mesh(THREE, new THREE.SphereGeometry(0.1, 14, 10), face, [0, -0.01, 0.07])
  disk.scale.set(0.85, 0.9, 0.6)
  head.add(disk)
  const muzzle = mesh(THREE, new THREE.SphereGeometry(0.05, 10, 8), face, [0, -0.05, 0.13])
  muzzle.scale.set(1.1, 0.8, 0.9)
  head.add(muzzle)
  const tuft = mesh(THREE, new THREE.ConeGeometry(0.05, 0.08, 8), main, [0, 0.13, -0.01])
  tuft.rotation.x = -0.3
  head.add(tuft)
  for (const side of [-1, 1]) {
    const ear = mesh(THREE, new THREE.SphereGeometry(0.035, 8, 6), face, [side * 0.13, 0.01, 0])
    ear.scale.set(0.5, 1, 1)
    head.add(ear)
  }
  eyes(THREE, head, 0x5a3a1a, 0.025, 0.12, 0.04, 0.022)
  body.add(head)

  g.add(body)
  fourLegs(THREE, g, main, 0.1, 0.18, -0.18, 0.32, 0.3, 0.035)
  return g
}

// The collared kingfisher of the canals and the mangroves: turquoise-blue above,
// white below with a white collar, a big head, and a long black bill.
function buildKingfisher(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.3, emissive: p.shiny ? 0xfacc15 : undefined })
  const white = makeMat(THREE, p.second, { rough: 0.6 })
  const billMat = makeMat(THREE, 0x1c1917, { rough: 0.35 })
  const legMat = makeMat(THREE, 0x3f3f46)

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.2, 18, 14), main, [0, 0.42, 0])
  torso.scale.set(0.85, 0.95, 1.15)
  torso.rotation.x = -0.5
  body.add(torso)
  const front = mesh(THREE, new THREE.SphereGeometry(0.17, 16, 12), white, [0, 0.4, 0.06])
  front.scale.set(0.85, 1, 0.9)
  front.rotation.x = -0.5
  body.add(front)

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.32, -0.18)
  const feathers = mesh(THREE, new THREE.BoxGeometry(0.11, 0.03, 0.24), main, [0, -0.07, -0.09])
  feathers.rotation.x = -0.65
  tail.add(feathers)
  body.add(tail)

  for (const side of [-1, 1]) {
    const wing = mesh(THREE, new THREE.SphereGeometry(0.16, 12, 8), main, [side * 0.15, 0.45, -0.04], side < 0 ? 'WingL' : 'WingR')
    wing.scale.set(0.3, 0.75, 1.3)
    wing.rotation.x = -0.5
    body.add(wing)
  }

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.66, 0.1)
  head.add(mesh(THREE, new THREE.SphereGeometry(0.15, 16, 12), main, [0, 0, 0]))
  const collar = mesh(THREE, new THREE.SphereGeometry(0.14, 16, 10), white, [0, -0.1, -0.01])
  collar.scale.set(1, 0.4, 1)
  head.add(collar)
  for (const side of [-1, 1]) {
    head.add(mesh(THREE, new THREE.SphereGeometry(0.025, 8, 6), white, [side * 0.07, 0.02, 0.13]))
  }
  const bill = mesh(THREE, new THREE.ConeGeometry(0.045, 0.27, 8), billMat, [0, -0.02, 0.25])
  bill.rotation.x = Math.PI / 2
  head.add(bill)
  eyes(THREE, head, 0x111827, 0.02, 0.09, 0.11, 0.028)
  body.add(head)

  g.add(body)
  g.add(leg(THREE, 'LegL', legMat, [-0.06, 0.22, 0.02], 0.2, 0.018))
  g.add(leg(THREE, 'LegR', legMat, [0.06, 0.22, 0.02], 0.2, 0.018))
  return g
}

// The Sunda pangolin of the nature reserves: an arched body and a long tail
// covered in rows of brown scales, a small pale face, and a pointed snout.
function buildPangolin(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const main = makeMat(THREE, p.main, { rough: 0.5, emissive: p.shiny ? 0xfacc15 : undefined })
  const skin = makeMat(THREE, p.second, { rough: 0.7 })
  const scaleMat = makeMat(THREE, 0x5e4a36, { rough: 0.45 })

  const body = new THREE.Group()
  body.name = 'Body'
  const torso = mesh(THREE, new THREE.SphereGeometry(0.2, 20, 14), main, [0, 0.28, 0])
  torso.scale.set(0.9, 0.85, 1.7)
  body.add(torso)
  // Rows of scales overlap down the back, each one a flat dome.
  for (let row = 0; row < 6; row++) {
    const z = 0.24 - row * 0.095
    const spread = Math.sqrt(Math.max(0, 1 - (z / 0.34) ** 2))
    for (const x of [-0.1, 0, 0.1]) {
      const sx = x * spread
      const y = 0.28 + 0.17 * spread - Math.abs(sx) * 0.4
      const plate = mesh(THREE, new THREE.SphereGeometry(0.06, 10, 6), scaleMat, [sx, y, z])
      plate.scale.set(1, 0.35, 0.9)
      plate.rotation.x = -0.25
      body.add(plate)
    }
  }

  const tail = new THREE.Group()
  tail.name = 'Tail'
  tail.position.set(0, 0.26, -0.3)
  const taper = mesh(THREE, new THREE.ConeGeometry(0.12, 0.55, 12), main, [0, -0.094, -0.26])
  taper.rotation.x = -Math.PI / 2 - 0.35
  tail.add(taper)
  for (let i = 0; i < 4; i++) {
    // Each plate sits on the top of the cone, which narrows toward the tip.
    const d = 0.08 + i * 0.12
    const r = 0.12 * (1 - d / 0.55) + 0.005
    const plate = mesh(THREE, new THREE.SphereGeometry(0.06 - i * 0.01, 10, 6), scaleMat, [0, -d * 0.34 + r * 0.94, -d * 0.94 - r * 0.34])
    plate.scale.set(1, 0.4, 0.9)
    plate.rotation.x = 0.1
    tail.add(plate)
  }
  body.add(tail)

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.25, 0.36)
  const skull = mesh(THREE, new THREE.SphereGeometry(0.085, 14, 10), skin, [0, 0, 0])
  skull.scale.set(0.9, 0.8, 1.2)
  head.add(skull)
  const snout = mesh(THREE, new THREE.ConeGeometry(0.05, 0.16, 10), skin, [0, -0.02, 0.12])
  snout.rotation.x = Math.PI / 2
  head.add(snout)
  const cap = mesh(THREE, new THREE.SphereGeometry(0.07, 10, 6), scaleMat, [0, 0.05, -0.02])
  cap.scale.set(1, 0.4, 1)
  head.add(cap)
  eyes(THREE, head, 0x111827, 0.02, 0.05, 0.06, 0.016)
  body.add(head)

  g.add(body)
  fourLegs(THREE, g, skin, 0.12, 0.2, -0.18, 0.16, 0.14, 0.04)
  return g
}

// The spiral of a land snail's shell as one mesh: a tube that winds around the y
// axis from the mouth at the bottom to the tip at the top, and shrinks on the way.
// The vertex colours hold the dark streaks, which run along the axis.
function snailShell(THREE: Three, p: Palette): T3.Mesh {
  const TURNS = 5
  const STEPS = TURNS * 56
  const SIDES = 12
  const pale = new THREE.Color(p.main).lerp(new THREE.Color(0xf3dfb5), 0.5)
  const dark = new THREE.Color(p.main).lerp(new THREE.Color(0x1c0f06), 0.45)
  const positions: number[] = []
  const colors: number[] = []
  const index: number[] = []
  const c = new THREE.Color()
  for (let i = 0; i <= STEPS; i++) {
    const turn = (i / STEPS) * TURNS
    const a = turn * Math.PI * 2
    const s = Math.pow(0.62, turn)
    c.copy(pale).lerp(dark, Math.sin(a * 9 + Math.sin(a * 2)) > 0.1 ? 1 : 0.1)
    for (let j = 0; j <= SIDES; j++) {
      const b = Math.PI + (j / SIDES) * Math.PI * 2
      const r = s * (0.1 + 0.14 * Math.cos(b))
      positions.push(Math.cos(a) * r, 0.56 * (1 - s) + s * 0.24 * Math.sin(b), Math.sin(a) * r)
      colors.push(c.r, c.g, c.b)
      if (i < STEPS && j < SIDES) {
        const k = i * (SIDES + 1) + j
        index.push(k, k + 1, k + SIDES + 1, k + 1, k + SIDES + 2, k + SIDES + 1)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const mat = makeMat(THREE, 0xffffff, { rough: 0.4, emissive: p.shiny ? 0xfacc15 : undefined })
  mat.vertexColors = true
  mat.side = THREE.DoubleSide
  return mesh(THREE, geo, mat, [0, 0, 0])
}

// The giant African land snail of every garden bed: a tall streaked shell that
// points back, on a soft grey-brown foot. The eyes sit on the tips of the two long
// stalks. A snail has no eyelids, so they carry no "Eye" name and do not blink.
function buildSnail(THREE: Three, p: Palette): T3.Group {
  const g = new THREE.Group()
  const skin = makeMat(THREE, p.second, { rough: 0.5 })
  const black = makeMat(THREE, 0x111827, { rough: 0.2 })

  const body = new THREE.Group()
  body.name = 'Body'
  const foot = mesh(THREE, new THREE.SphereGeometry(0.14, 20, 12), skin, [0, 0.056, -0.04])
  foot.scale.set(1, 0.4, 3.4)
  body.add(foot)
  const back = mesh(THREE, new THREE.SphereGeometry(0.13, 16, 12), skin, [0, 0.1, 0])
  back.scale.set(0.95, 0.85, 2)
  body.add(back)

  const shell = snailShell(THREE, p)
  shell.position.set(0, 0.245, 0.04)
  shell.rotation.x = -Math.PI / 2 + 0.3
  body.add(shell)

  const head = new THREE.Group()
  head.name = 'Head'
  head.position.set(0, 0.12, 0.26)
  const neck = mesh(THREE, new THREE.CapsuleGeometry(0.085, 0.14, 6, 14), skin, [0, 0.03, 0.07])
  neck.rotation.x = 1.05
  head.add(neck)
  const face = mesh(THREE, new THREE.SphereGeometry(0.1, 16, 12), skin, [0, 0.08, 0.16])
  face.scale.set(1, 0.9, 1)
  head.add(face)
  for (const side of [-1, 1]) {
    const stalk = new THREE.Group()
    stalk.name = side < 0 ? 'StalkL' : 'StalkR'
    stalk.position.set(side * 0.05, 0.14, 0.18)
    stalk.rotation.set(0.35, 0, -side * 0.3)
    stalk.add(mesh(THREE, new THREE.CylinderGeometry(0.014, 0.024, 0.22, 8), skin, [0, 0.11, 0]))
    stalk.add(mesh(THREE, new THREE.SphereGeometry(0.034, 12, 10), black, [0, 0.23, 0]))
    head.add(stalk)
    const feeler = mesh(THREE, new THREE.CapsuleGeometry(0.014, 0.06, 4, 8), skin, [side * 0.05, 0.05, 0.27])
    feeler.rotation.set(1.8, 0, -side * 0.4)
    head.add(feeler)
  }
  body.add(head)

  g.add(body)
  return g
}

const BUILDERS: Record<AnimalBody, (THREE: Three, p: Palette) => T3.Group> = {
  chicken: buildChicken,
  koel: buildKoel,
  myna: buildMyna,
  sparrow: buildSparrow,
  otter: buildOtter,
  tortoise: buildTortoise,
  cicada: buildCicada,
  gecko: buildGecko,
  monitor: buildMonitor,
  hornbill: buildHornbill,
  parakeet: buildParakeet,
  civet: buildCivet,
  frog: buildFrog,
  squirrel: buildSquirrel,
  macaque: buildMacaque,
  kingfisher: buildKingfisher,
  pangolin: buildPangolin,
  snail: buildSnail,
}

// Returns a root whose child holds the model, scaled to its FIT height. The root
// is free for the caller to place, turn, and scale.
export function buildAnimal(THREE: Three, body: AnimalBody, color: number, color2: number | undefined, shiny = false): T3.Group {
  const model = BUILDERS[body](THREE, { main: color, second: color2 ?? color, shiny })
  model.updateMatrixWorld(true)
  const height = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y
  if (height > 0) model.scale.setScalar(FIT[body] / height)
  const root = new THREE.Group()
  root.add(model)
  root.userData.animal = body
  return root
}

// Moves the named parts for one frame. `t` is a running time in seconds. The
// caller keeps the root's own position and turn.
export function animateAnimal(root: T3.Object3D, walking: boolean, t: number) {
  const body = root.userData.animal as AnimalBody | undefined
  if (!body) return
  const part = (name: string) => root.getObjectByName(name)
  const swing = walking ? Math.sin(t * 14) * 0.6 : 0

  if (body === 'cicada') {
    // A cicada flits: it hovers with buzzing wings while it moves.
    const buzz = walking ? Math.sin(t * 60) * 0.35 : 0
    const wingL = part('WingL')
    const wingR = part('WingR')
    if (wingL) wingL.rotation.z = -0.55 - (walking ? 0.6 : 0) + buzz
    if (wingR) wingR.rotation.z = 0.55 + (walking ? 0.6 : 0) - buzz
    const b = part('Body')
    if (b) b.position.y = walking ? 0.12 + Math.sin(t * 6) * 0.03 : 0
    for (let i = 0; i < 3; i++) {
      for (const s of ['L', 'R']) {
        const l = part(`Leg${s}${i}`)
        if (l) l.rotation.x = walking ? 0.6 : Math.sin(t * 2 + i) * 0.05
      }
    }
    return
  }

  if (body === 'gecko' || body === 'monitor') {
    // Diagonal legs swing forward together, and the body and the tail sway
    // against them. At rest the gecko looks around and curls its tail. The
    // monitor takes slower steps and flicks its tongue now and then.
    const s = walking ? Math.sin(t * (body === 'monitor' ? 9 : 14)) : 0
    const tongue = part('Tongue')
    if (tongue) tongue.scale.z = Math.max(0.01, Math.sin(t * 2.3) * 3 - 2)
    for (let i = 0; i < 4; i++) {
      const l = part(`Leg${i}`)
      if (l) l.rotation.y = (i === 0 || i === 3 ? s : -s) * 0.6
    }
    const b = part('Body')
    const head = part('Head')
    const tail = part('Tail')
    const tip = part('TailTip')
    if (b) b.rotation.y = s * 0.12
    if (head) head.rotation.y = walking ? 0 : Math.sin(t * 0.6) * 0.35
    if (tail) tail.rotation.y = walking ? -s * 0.3 : Math.sin(t * 1.2) * 0.15
    if (tip) tip.rotation.y = walking ? -s * 0.4 : Math.sin(t * 1.2 + 1) * 0.3
    return
  }

  if (body === 'otter' || body === 'tortoise' || body === 'civet' || body === 'squirrel' || body === 'macaque' || body === 'pangolin') {
    // Diagonal legs move together. The otter and the other mammals bound and look
    // around, and the pangolin at half the pace. The tortoise plods and pushes
    // its head out and back.
    const slow = body === 'tortoise'
    const rate = slow ? 4 : body === 'pangolin' ? 6 : 12
    const step = walking ? Math.sin(t * rate) * (slow ? 0.35 : 0.7) : 0
    for (let i = 0; i < 4; i++) {
      const l = part(`Leg${i}`)
      if (l) l.rotation.x = i === 0 || i === 3 ? step : -step
    }
    const b = part('Body')
    const head = part('Head')
    const tail = part('Tail')
    if (slow) {
      if (head) head.position.z = 0.4 + Math.sin(t * (walking ? 4 : 0.8)) * 0.04
      if (tail) tail.rotation.y = Math.sin(t * 1.5) * 0.2
    } else {
      if (b) b.rotation.x = walking ? Math.sin(t * rate) * 0.08 : 0
      if (head) head.rotation.y = walking ? 0 : Math.sin(t * 0.8) * 0.6
      if (tail) tail.rotation.y = Math.sin(t * (walking ? rate : 2)) * 0.25
    }
    return
  }

  if (body === 'snail') {
    // The snail glides: the foot stretches and gathers in slow waves. The stalks
    // wave, and at rest they pull in now and then.
    const wave = walking ? Math.sin(t * 5) : 0
    const b = part('Body')
    if (b) b.scale.z = 1 + wave * 0.06
    const head = part('Head')
    if (head) head.rotation.y = walking ? 0 : Math.sin(t * 0.5) * 0.35
    const pull = walking ? 0 : Math.max(0, Math.sin(t * 0.9) - 0.85) * 4
    for (const [name, side] of [['StalkL', -1], ['StalkR', 1]] as const) {
      const stalk = part(name)
      if (!stalk) continue
      stalk.rotation.x = 0.35 + Math.sin(t * 1.7 + side) * 0.15
      stalk.scale.y = 1 - pull
    }
    return
  }

  if (body === 'frog') {
    // The bullfrog hops on its back legs. At rest it puffs out its throat.
    const hop = walking ? Math.max(0, Math.sin(t * 7)) : 0
    const b = part('Body')
    if (b) b.position.y = hop * 0.18
    for (const name of ['LegL', 'LegR']) {
      const l = part(name)
      if (l) l.rotation.x = -hop * 0.9
    }
    const throat = part('Throat')
    if (throat) throat.scale.y = 0.6 * (walking ? 1 : 1 + Math.max(0, Math.sin(t * 2.5)) * 0.8)
    return
  }

  const legL = part('LegL')
  const legR = part('LegR')
  if (body === 'myna' || body === 'sparrow' || body === 'hornbill') {
    // A myna, a sparrow, or a hornbill hops with both feet together, and pecks at crumbs when idle.
    const hop = walking ? Math.abs(Math.sin(t * 9)) : 0
    const b = part('Body')
    if (b) b.position.y = hop * 0.12
    if (legL) legL.rotation.x = hop * 0.4
    if (legR) legR.rotation.x = hop * 0.4
    const head = part('Head')
    const peck = walking ? 0 : Math.max(0, Math.sin(t * 1.6) - 0.8) * 5
    if (head) {
      head.rotation.x = peck
      head.rotation.y = walking ? 0 : Math.sin(t * 0.9) * 0.4
    }
    const tail = part('Tail')
    if (tail) tail.rotation.x = Math.sin(t * (walking ? 9 : 2)) * 0.12
    return
  }

  if (legL) legL.rotation.x = swing
  if (legR) legR.rotation.x = -swing

  const head = part('Head')
  const tail = part('Tail')
  if (body === 'chicken') {
    // Walk: the head bobs forward and back. Idle: a peck now and then.
    const peck = Math.max(0, Math.sin(t * 1.3) - 0.85) * 6
    if (head) {
      head.rotation.x = walking ? 0 : peck * 0.9
      head.position.z = 0.24 + (walking ? Math.sin(t * 14) * 0.04 : 0)
    }
    if (tail) tail.rotation.x = Math.sin(t * 3) * 0.05
  } else {
    // The koel and the parakeet pump their long tails and look around.
    if (tail) tail.rotation.x = Math.sin(t * (walking ? 10 : 2.2)) * 0.18
    if (head) head.rotation.y = walking ? 0 : Math.sin(t * 0.7) * 0.5
  }
  const flap = walking ? Math.abs(Math.sin(t * 7)) * 0.3 : 0
  const wingL = part('WingL')
  const wingR = part('WingR')
  if (wingL) wingL.rotation.z = flap
  if (wingR) wingR.rotation.z = -flap
}
