import {
  AchievementDef,
  ArenaThemeDef,
  ArenaThemeId,
  FoodDef,
  GameModeDef,
  GridPos,
  LevelDef,
  MovingObstacleSpec,
  SnakeSkinDef,
} from './types';

export const SNAKE_SKINS: SnakeSkinDef[] = [
  {
    id: 'sunny_kid',
    name: 'Sunny Arcade Snake',
    tagline: 'Bright lime-emerald & sunny yellow stripes with big cute eyes',
    cost: 0,
    primaryHex: '#22d366',
    secondaryHex: '#facc15',
    bellyHex: '#fef08a',
    glowHex: '#4ade80',
    eyeHex: '#0f172a',
    emissiveIntensity: 0.28,
    metalness: 0.12,
    roughness: 0.3,
    clearcoat: 0.85,
    pattern: 'striped',
  },
  {
    id: 'obsidian_black',
    name: 'Shadow Black Snake',
    tagline: 'Glossy obsidian jet-black scales with luminous silver trim',
    cost: 0,
    primaryHex: '#0b0f17',
    secondaryHex: '#1e293b',
    bellyHex: '#94a3b8',
    glowHex: '#38bdf8',
    eyeHex: '#34d399',
    emissiveIntensity: 0.18,
    metalness: 0.45,
    roughness: 0.22,
    clearcoat: 0.95,
    pattern: 'striped',
  },
  {
    id: 'classic_green',
    name: 'Classic Green Snake',
    tagline: 'Heritage emerald scales with bright chartreuse belly',
    cost: 0,
    primaryHex: '#10b981',
    secondaryHex: '#047857',
    bellyHex: '#a7f3d0',
    glowHex: '#34d399',
    eyeHex: '#111827',
    emissiveIntensity: 0.14,
    metalness: 0.15,
    roughness: 0.35,
    clearcoat: 0.65,
    pattern: 'striped',
  },
  {
    id: 'red_fire',
    name: 'Red Fire Snake',
    tagline: 'Molten crimson armor forged with glowing ember seams',
    cost: 100,
    primaryHex: '#ef4444',
    secondaryHex: '#f97316',
    bellyHex: '#fde047',
    glowHex: '#ff5722',
    eyeHex: '#fef08a',
    emissiveIntensity: 0.45,
    metalness: 0.25,
    roughness: 0.28,
    clearcoat: 0.7,
    pattern: 'gradient',
  },
  {
    id: 'blue_ice',
    name: 'Blue Ice Snake',
    tagline: 'Glacial sapphire crystal scales with frost shimmer',
    cost: 150,
    primaryHex: '#38bdf8',
    secondaryHex: '#0284c7',
    bellyHex: '#e0f2fe',
    glowHex: '#7dd3fc',
    eyeHex: '#0c4a6e',
    emissiveIntensity: 0.32,
    metalness: 0.35,
    roughness: 0.15,
    clearcoat: 0.95,
    pattern: 'gradient',
  },
  {
    id: 'golden',
    name: 'Golden Snake',
    tagline: '24-karat brushed sovereign gold with mirror gleam',
    cost: 250,
    primaryHex: '#fbbf24',
    secondaryHex: '#d97706',
    bellyHex: '#fef3c7',
    glowHex: '#fcd34d',
    eyeHex: '#451a03',
    emissiveIntensity: 0.22,
    metalness: 0.9,
    roughness: 0.18,
    clearcoat: 0.85,
    pattern: 'striped',
  },
  {
    id: 'rainbow',
    name: 'Rainbow Snake',
    tagline: 'Prismatic full-spectrum wave rippling tail to head',
    cost: 350,
    primaryHex: '#ec4899',
    secondaryHex: '#8b5cf6',
    bellyHex: '#ffffff',
    glowHex: '#f472b6',
    eyeHex: '#0f172a',
    emissiveIntensity: 0.35,
    metalness: 0.3,
    roughness: 0.25,
    clearcoat: 0.85,
    pattern: 'rainbow',
  },
  {
    id: 'neon',
    name: 'Neon Snake',
    tagline: 'Obsidian cyber-chassis lit with electric cyan rails',
    cost: 400,
    primaryHex: '#06b6d4',
    secondaryHex: '#1e1b4b',
    bellyHex: '#22d3ee',
    glowHex: '#00f5ff',
    eyeHex: '#22d3ee',
    emissiveIntensity: 0.8,
    metalness: 0.55,
    roughness: 0.2,
    clearcoat: 0.9,
    pattern: 'neon_trim',
  },
  {
    id: 'purple',
    name: 'Purple Snake',
    tagline: 'Royal amethyst plates with luminous violet aura',
    cost: 450,
    primaryHex: '#a855f7',
    secondaryHex: '#6b21a8',
    bellyHex: '#f3e8ff',
    glowHex: '#c084fc',
    eyeHex: '#fef08a',
    emissiveIntensity: 0.35,
    metalness: 0.4,
    roughness: 0.24,
    clearcoat: 0.8,
    pattern: 'striped',
  },
  {
    id: 'electric',
    name: 'Electric Snake',
    tagline: 'High-voltage cobalt & lightning-bolt yellow surge',
    cost: 550,
    primaryHex: '#facc15',
    secondaryHex: '#2563eb',
    bellyHex: '#fef9c3',
    glowHex: '#fde047',
    eyeHex: '#1e3a8a',
    emissiveIntensity: 0.65,
    metalness: 0.45,
    roughness: 0.22,
    clearcoat: 0.75,
    pattern: 'striped',
  },
  {
    id: 'cartoon',
    name: 'Cartoon Snake',
    tagline: 'Playful lime-and-tangerine arcade toon silhouette',
    cost: 650,
    primaryHex: '#84cc16',
    secondaryHex: '#fb923c',
    bellyHex: '#fef08a',
    glowHex: '#bef264',
    eyeHex: '#09090b',
    emissiveIntensity: 0.15,
    metalness: 0.05,
    roughness: 0.55,
    clearcoat: 0.2,
    pattern: 'striped',
  },
  {
    id: 'diamond',
    name: 'Diamond Snake',
    tagline: 'Faceted crystalline diamond hull with radiant brilliance',
    cost: 1000,
    primaryHex: '#e0f2fe',
    secondaryHex: '#67e8f9',
    bellyHex: '#ffffff',
    glowHex: '#bae6fd',
    eyeHex: '#0284c7',
    emissiveIntensity: 0.5,
    metalness: 0.85,
    roughness: 0.08,
    clearcoat: 1.0,
    pattern: 'faceted',
  },
];

export const FOOD_ITEMS: Record<string, FoodDef> = {
  apple: {
    id: 'apple',
    name: 'Red Apple',
    points: 10,
    growth: 1,
    bonusCoins: 2,
    colorHex: '#ef4444',
    accentHex: '#22c55e',
    spawnWeight: 38,
  },
  banana: {
    id: 'banana',
    name: 'Banana',
    points: 15,
    growth: 1,
    bonusCoins: 3,
    colorHex: '#facc15',
    accentHex: '#a16207',
    spawnWeight: 22,
  },
  strawberry: {
    id: 'strawberry',
    name: 'Strawberry',
    points: 20,
    growth: 1,
    bonusCoins: 4,
    colorHex: '#f43f5e',
    accentHex: '#4ade80',
    spawnWeight: 18,
  },
  orange: {
    id: 'orange',
    name: 'Orange',
    points: 25,
    growth: 1,
    bonusCoins: 5,
    colorHex: '#f97316',
    accentHex: '#16a34a',
    spawnWeight: 14,
  },
  watermelon: {
    id: 'watermelon',
    name: 'Watermelon',
    points: 35,
    growth: 2,
    bonusCoins: 8,
    colorHex: '#16a34a',
    accentHex: '#f43f5e',
    spawnWeight: 8,
  },
  golden_apple: {
    id: 'golden_apple',
    name: 'Golden Apple',
    points: 75,
    growth: 2,
    bonusCoins: 18,
    colorHex: '#fbbf24',
    accentHex: '#fef08a',
    spawnWeight: 0,
    isTimedBonus: true,
    durationSec: 9,
  },
  energy_fruit: {
    id: 'energy_fruit',
    name: 'Special Energy Fruit',
    points: 50,
    growth: 1,
    bonusCoins: 12,
    colorHex: '#06b6d4',
    accentHex: '#a855f7',
    spawnWeight: 0,
    isTimedBonus: true,
    durationSec: 10,
    grantsPowerup: true,
  },
  mega_bomb: {
    id: 'mega_bomb',
    name: 'Mega Score Bomb',
    points: 120,
    growth: 2,
    bonusCoins: 25,
    colorHex: '#f97316',
    accentHex: '#facc15',
    spawnWeight: 0,
    isTimedBonus: true,
    durationSec: 11,
  },
};

export const GAME_MODES: GameModeDef[] = [
  {
    id: 'classic',
    name: 'Classic Stages',
    subtitle: 'Stages 1 – 10 & Master Levels',
    description: 'Pick any Stage from 1 to 10 to jump straight into progressive 3D arenas, obstacles, and target scores.',
    accentHex: '#10b981',
    badgeText: 'Stages 1–10',
  },
  {
    id: 'time',
    name: 'Time Challenge',
    subtitle: '90-Second Blitz',
    description: 'Score as many points as possible before the 90s clock expires. Bonus fruits add +3s.',
    accentHex: '#f59e0b',
    badgeText: 'Timed',
  },
  {
    id: 'endless',
    name: 'Endless Mode',
    subtitle: 'Pure Survival',
    description: 'No level cap—survive as long as you can while speed and bonus spawns steadily escalate.',
    accentHex: '#06b6d4',
    badgeText: 'Survival',
  },
  {
    id: 'obstacle',
    name: 'Obstacle Mode',
    subtitle: 'Static & Moving Hazards',
    description: 'Navigate around stone barriers and patrolling dynamic hazard blocks with telegraphed paths.',
    accentHex: '#f43f5e',
    badgeText: 'Tactical',
  },
  {
    id: 'speed',
    name: 'Speed Challenge',
    subtitle: 'Continuous Acceleration',
    description: 'Velocity climbs relentlessly every second and with every fruit eaten. Built for razor reflexes.',
    accentHex: '#a855f7',
    badgeText: 'Extreme',
  },
];

export const ARENA_THEMES: Record<ArenaThemeId, ArenaThemeDef> = {
  classic: {
    id: 'classic',
    name: 'Classic Green Grid',
    description: 'Sleek black arena floor framed by sunny meadow, trees, flowers, and cheering kids',
    skyHex: '#5eb3d6',
    fogHex: '#8bd0eb',
    groundHex: '#2f7a49',
    tileAHex: '#0c1017',
    tileBHex: '#161c28',
    borderHex: '#1e293b',
    borderGlowHex: '#38bdf8',
    ambientSkyHex: '#e0f2fe',
    ambientGroundHex: '#1b4332',
    keyLightHex: '#fffbeb',
    accentUiHex: '#10b981',
  },
  neon: {
    id: 'neon',
    name: 'Neon Cyber Arena',
    description: 'Electric twilight circuit deck edged with glowing cyan plasma rails',
    skyHex: '#0b1026',
    fogHex: '#10193a',
    groundHex: '#070b1a',
    tileAHex: '#0f1629',
    tileBHex: '#141e38',
    borderHex: '#1e293b',
    borderGlowHex: '#22d3ee',
    ambientSkyHex: '#67e8f9',
    ambientGroundHex: '#311042',
    keyLightHex: '#e0f2fe',
    accentUiHex: '#06b6d4',
  },
  jungle: {
    id: 'jungle',
    name: 'Jungle Theme',
    description: 'Golden-hour tropical sanctuary with mossy stones and wild blossoms',
    skyHex: '#3f7d75',
    fogHex: '#5ca394',
    groundHex: '#214728',
    tileAHex: '#2f4b28',
    tileBHex: '#3b5e32',
    borderHex: '#6b5b4b',
    borderGlowHex: '#a3e635',
    ambientSkyHex: '#ecfccb',
    ambientGroundHex: '#1a2e05',
    keyLightHex: '#fef3c7',
    accentUiHex: '#84cc16',
  },
  candy: {
    id: 'candy',
    name: 'Candy World',
    description: 'Pastel berry-sky kingdom with glazed wafer tiles and sugar blossoms',
    skyHex: '#743b78',
    fogHex: '#9f5ea3',
    groundHex: '#4f1d45',
    tileAHex: '#612553',
    tileBHex: '#782f67',
    borderHex: '#f472b6',
    borderGlowHex: '#fbcfe8',
    ambientSkyHex: '#fce7f3',
    ambientGroundHex: '#701a75',
    keyLightHex: '#fff1f2',
    accentUiHex: '#ec4899',
  },
  space: {
    id: 'space',
    name: 'Space Theme',
    description: 'Orbital titanium star-deck floating inside a luminous cosmic nebula',
    skyHex: '#060918',
    fogHex: '#0c122b',
    groundHex: '#040611',
    tileAHex: '#111827',
    tileBHex: '#1a233a',
    borderHex: '#334155',
    borderGlowHex: '#818cf8',
    ambientSkyHex: '#c7d2fe',
    ambientGroundHex: '#1e1b4b',
    keyLightHex: '#e0e7ff',
    accentUiHex: '#818cf8',
  },
};

function makeSymmetricPillars(gridSize: number, offsets: Array<[number, number]>): GridPos[] {
  const half = Math.floor(gridSize / 2);
  const res: GridPos[] = [];
  const seen = new Set<string>();
  const add = (x: number, z: number) => {
    if (x <= 1 || z <= 1 || x >= gridSize - 2 || z >= gridSize - 2) return;
    // Keep center spawn lane clear (center row & col around start)
    if (Math.abs(x - half) <= 2 && Math.abs(z - half) <= 2) return;
    const key = `${x},${z}`;
    if (!seen.has(key)) {
      seen.add(key);
      res.push({ x, z });
    }
  };
  for (const [ox, oz] of offsets) {
    add(half + ox, half + oz);
    add(half - ox, half + oz);
    add(half + ox, half - oz);
    add(half - ox, half - oz);
  }
  return res;
}

const LEVEL_NAMES = [
  'Emerald Awakening',
  'Garden Footpath',
  'Neon Entryway',
  'Circuit Crossroad',
  'Mossy Sanctuary',
  'Temple Ruins',
  'Sugar Rush Plaza',
  'Wafer Labyrinth',
  'Orbital Dock',
  'Nebula Bastion',
  'Timber Courtyard',
  'Twin Pillars',
  'Laser Corridor',
  'Cyber Patrol',
  'Canopy Gauntlet',
  'Ancient Sentinel',
  'Caramel Crossroads',
  'Frosting Fortress',
  'Asteroid Corridor',
  'Master Singularity',
];

const ARENA_CYCLE: ArenaThemeId[] = ['classic', 'neon', 'jungle', 'candy', 'space'];

export const LEVELS: LevelDef[] = Array.from({ length: 20 }, (_, idx) => {
  const levelNum = idx + 1;
  const arena = ARENA_CYCLE[Math.floor(idx / 2) % ARENA_CYCLE.length];
  const gridSize = levelNum <= 4 ? 16 : levelNum <= 10 ? 18 : 20;
  const half = Math.floor(gridSize / 2);

  let staticObstacles: GridPos[] = [];
  if (levelNum >= 2 && levelNum <= 3) {
    staticObstacles = makeSymmetricPillars(gridSize, [[4, 4]]);
  } else if (levelNum >= 4 && levelNum <= 6) {
    staticObstacles = makeSymmetricPillars(gridSize, [
      [4, 4],
      [4, 3],
    ]);
  } else if (levelNum >= 7 && levelNum <= 10) {
    staticObstacles = makeSymmetricPillars(gridSize, [
      [5, 4],
      [5, 3],
      [3, 5],
    ]);
  } else if (levelNum >= 11 && levelNum <= 15) {
    staticObstacles = makeSymmetricPillars(gridSize, [
      [6, 5],
      [6, 4],
      [5, 6],
      [3, 4],
    ]);
  } else if (levelNum >= 16) {
    staticObstacles = makeSymmetricPillars(gridSize, [
      [6, 6],
      [6, 5],
      [5, 6],
      [4, 3],
      [3, 5],
    ]);
  }

  const movingObstacles: MovingObstacleSpec[] = [];
  if (levelNum >= 4) {
    movingObstacles.push({
      id: `lvl_${levelNum}_m1`,
      start: { x: 2, z: 3 },
      end: { x: gridSize - 3, z: 3 },
      speedCellsPerSec: 1.35 + levelNum * 0.08,
    });
  }
  if (levelNum >= 7) {
    movingObstacles.push({
      id: `lvl_${levelNum}_m2`,
      start: { x: 2, z: gridSize - 4 },
      end: { x: gridSize - 3, z: gridSize - 4 },
      speedCellsPerSec: 1.55 + levelNum * 0.09,
    });
  }
  if (levelNum >= 14) {
    movingObstacles.push({
      id: `lvl_${levelNum}_m3`,
      start: { x: half - 4, z: 2 },
      end: { x: half - 4, z: gridSize - 3 },
      speedCellsPerSec: 1.85 + levelNum * 0.08,
    });
  }

  return {
    level: levelNum,
    name: LEVEL_NAMES[idx],
    arena,
    gridSize,
    baseSpeed: Number((5.2 + idx * 0.32).toFixed(2)),
    speedRampPerFood: 0.1 + idx * 0.01,
    targetScore: 80 + idx * 55,
    staticObstacles,
    movingObstacles,
    rewardCoins: 25 + idx * 10,
  };
});

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_bite',
    title: 'First Harvest',
    description: 'Eat your very first fruit in Snake Master 3D.',
    rewardCoins: 25,
    iconName: 'Apple',
  },
  {
    id: 'length_15',
    title: 'Growing Serpent',
    description: 'Reach a snake length of 15 segments in any mode.',
    rewardCoins: 50,
    iconName: 'TrendingUp',
  },
  {
    id: 'length_30',
    title: 'Leviathan Class',
    description: 'Reach a snake length of 30 segments in any mode.',
    rewardCoins: 120,
    iconName: 'Crown',
  },
  {
    id: 'score_250',
    title: 'Arcade Contender',
    description: 'Score 250+ points in a single run.',
    rewardCoins: 60,
    iconName: 'Award',
  },
  {
    id: 'score_750',
    title: 'Grandmaster Slither',
    description: 'Score 750+ points in a single run.',
    rewardCoins: 150,
    iconName: 'Trophy',
  },
  {
    id: 'coin_collector',
    title: 'Treasure Hunter',
    description: 'Collect 250 lifetime coins across all runs.',
    rewardCoins: 75,
    iconName: 'Coins',
  },
  {
    id: 'fruit_gourmet',
    title: 'Orchard Gourmet',
    description: 'Eat 50 total fruits across your career.',
    rewardCoins: 80,
    iconName: 'Sparkles',
  },
  {
    id: 'level_5',
    title: 'Neon Initiate',
    description: 'Clear Level 5 in Classic Campaign.',
    rewardCoins: 100,
    iconName: 'Zap',
  },
  {
    id: 'level_10',
    title: 'Jungle Pathfinder',
    description: 'Clear Level 10 in Classic Campaign.',
    rewardCoins: 180,
    iconName: 'Compass',
  },
  {
    id: 'level_20',
    title: 'Snake Master 3D',
    description: 'Conquer all 20 levels of the campaign.',
    rewardCoins: 500,
    iconName: 'ShieldCheck',
  },
  {
    id: 'skin_collector',
    title: 'Style Icon',
    description: 'Unlock 3 different snake skins in the shop.',
    rewardCoins: 100,
    iconName: 'Palette',
  },
  {
    id: 'energy_rush',
    title: 'Hypercharged',
    description: 'Trigger a Special Energy Fruit 2x power-up.',
    rewardCoins: 50,
    iconName: 'Flame',
  },
];

export const DAILY_REWARD_COINS = [40, 60, 85, 110, 150, 200, 350];
