export type GameModeId = 'classic' | 'time' | 'endless' | 'obstacle' | 'speed';

export type ArenaThemeId = 'classic' | 'neon' | 'jungle' | 'candy' | 'space';

export type SnakeSkinId =
  | 'sunny_kid'
  | 'obsidian_black'
  | 'classic_green'
  | 'red_fire'
  | 'blue_ice'
  | 'golden'
  | 'rainbow'
  | 'neon'
  | 'purple'
  | 'electric'
  | 'cartoon'
  | 'diamond';

export type FoodTypeId =
  | 'apple'
  | 'banana'
  | 'strawberry'
  | 'orange'
  | 'watermelon'
  | 'golden_apple'
  | 'energy_fruit'
  | 'mega_bomb';

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type ScreenState = 'title' | 'playing' | 'paused' | 'gameover' | 'victory';

export type CameraPreset = 'angled' | 'overhead';

export interface GridPos {
  x: number;
  z: number;
}

export interface MovingObstacleSpec {
  id: string;
  start: GridPos;
  end: GridPos;
  speedCellsPerSec: number;
}

export interface MovingObstacleRuntime {
  id: string;
  start: GridPos;
  end: GridPos;
  speedCellsPerSec: number;
  progress: number; // 0..1 ping-pong
  dir: 1 | -1;
  currentCell: GridPos;
  worldX: number;
  worldZ: number;
}

export interface SnakeSkinDef {
  id: SnakeSkinId;
  name: string;
  tagline: string;
  cost: number;
  primaryHex: string;
  secondaryHex: string;
  bellyHex: string;
  glowHex: string;
  eyeHex: string;
  emissiveIntensity: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
  pattern: 'solid' | 'gradient' | 'striped' | 'rainbow' | 'neon_trim' | 'faceted';
}

export interface FoodDef {
  id: FoodTypeId;
  name: string;
  points: number;
  growth: number;
  bonusCoins: number;
  colorHex: string;
  accentHex: string;
  spawnWeight: number;
  isTimedBonus?: boolean;
  durationSec?: number;
  grantsPowerup?: boolean;
}

export interface GameModeDef {
  id: GameModeId;
  name: string;
  subtitle: string;
  description: string;
  accentHex: string;
  badgeText: string;
}

export interface ArenaThemeDef {
  id: ArenaThemeId;
  name: string;
  description: string;
  skyHex: string;
  fogHex: string;
  groundHex: string;
  tileAHex: string;
  tileBHex: string;
  borderHex: string;
  borderGlowHex: string;
  ambientSkyHex: string;
  ambientGroundHex: string;
  keyLightHex: string;
  accentUiHex: string;
}

export interface LevelDef {
  level: number;
  name: string;
  arena: ArenaThemeId;
  gridSize: number;
  baseSpeed: number; // cells per second
  speedRampPerFood: number;
  targetScore: number;
  staticObstacles: GridPos[];
  movingObstacles: MovingObstacleSpec[];
  rewardCoins: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  iconName: string;
}

export interface GameSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number;
  musicVolume: number;
  showTouchControls: 'auto' | 'always' | 'off';
  cameraPreset: CameraPreset;
  speedFactor: number;
}

export interface PersistentProgress {
  coins: number;
  totalCoinsEarned: number;
  totalFruitsEaten: number;
  totalGamesPlayed: number;
  bestLength: number;
  unlockedSkins: SnakeSkinId[];
  selectedSkin: SnakeSkinId;
  selectedArena: ArenaThemeId;
  selectedMode: GameModeId;
  highestUnlockedLevel: number;
  currentLevel: number;
  highScores: Record<GameModeId, number>;
  unlockedAchievements: string[];
  dailyStreak: number;
  lastDailyClaimDate: string | null; // YYYY-MM-DD
  settings: GameSettings;
}

export interface LiveHudState {
  score: number;
  highScore: number;
  length: number;
  coinsThisRun: number;
  fruitsThisRun: number;
  level: number;
  targetScore: number;
  mode: GameModeId;
  arena: ArenaThemeId;
  timeRemainingSec: number | null;
  energyBoostRemainingSec: number;
  comboCount: number;
  speedMultiplier: number;
  newRecord: boolean;
  deathReason?: string;
}
