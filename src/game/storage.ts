import { DAILY_REWARD_COINS, SNAKE_SKINS } from './catalog';
import { GameModeId, PersistentProgress, SnakeSkinId } from './types';

const STORAGE_KEY = 'snake_master_3d_progress_v3';
const PREV_STORAGE_KEY = 'snake_master_3d_progress_v2';

export const DEFAULT_PROGRESS: PersistentProgress = {
  coins: 120, // Enough starter coins so players can try unlocking a skin quickly after 1-2 games
  totalCoinsEarned: 120,
  totalFruitsEaten: 0,
  totalGamesPlayed: 0,
  bestLength: 4,
  unlockedSkins: ['sunny_kid', 'obsidian_black', 'classic_green'],
  selectedSkin: 'sunny_kid',
  selectedArena: 'classic',
  selectedMode: 'classic',
  highestUnlockedLevel: 10,
  currentLevel: 1,
  highScores: {
    classic: 0,
    time: 0,
    endless: 0,
    obstacle: 0,
    speed: 0,
  },
  unlockedAchievements: [],
  dailyStreak: 0,
  lastDailyClaimDate: null,
  settings: {
    sfxEnabled: true,
    musicEnabled: false,
    sfxVolume: 0.75,
    musicVolume: 0.35,
    showTouchControls: 'always',
    cameraPreset: 'angled',
    speedFactor: 1.0,
  },
};

export function loadProgress(): PersistentProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(PREV_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const isMigrating = !localStorage.getItem(STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<PersistentProgress>;
    const merged: PersistentProgress = {
      ...structuredClone(DEFAULT_PROGRESS),
      ...parsed,
      highScores: {
        ...DEFAULT_PROGRESS.highScores,
        ...(parsed.highScores ?? {}),
      },
      settings: {
        ...DEFAULT_PROGRESS.settings,
        ...(parsed.settings ?? {}),
      },
    };
    for (const freeId of ['sunny_kid', 'obsidian_black', 'classic_green'] as const) {
      if (!merged.unlockedSkins.includes(freeId)) {
        merged.unlockedSkins.unshift(freeId);
      }
    }
    merged.highestUnlockedLevel = Math.max(10, merged.highestUnlockedLevel ?? 10);
    if (isMigrating) {
      merged.selectedSkin = 'sunny_kid';
      merged.settings.showTouchControls = 'always';
      saveProgress(merged);
    }
    return merged;
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function saveProgress(progress: PersistentProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function canClaimDailyReward(progress: PersistentProgress): boolean {
  const today = getTodayDateStr();
  return progress.lastDailyClaimDate !== today;
}

export function claimDailyReward(progress: PersistentProgress): {
  updated: PersistentProgress;
  rewardCoins: number;
  streakDay: number;
} {
  const today = getTodayDateStr();
  if (progress.lastDailyClaimDate === today) {
    return { updated: progress, rewardCoins: 0, streakDay: progress.dailyStreak };
  }

  let nextStreak = 1;
  if (progress.lastDailyClaimDate) {
    const prev = new Date(progress.lastDailyClaimDate + 'T00:00:00');
    const cur = new Date(today + 'T00:00:00');
    const diffDays = Math.round((cur.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      nextStreak = (progress.dailyStreak % DAILY_REWARD_COINS.length) + 1;
    }
  }

  const rewardCoins = DAILY_REWARD_COINS[(nextStreak - 1) % DAILY_REWARD_COINS.length];
  const updated: PersistentProgress = {
    ...progress,
    coins: progress.coins + rewardCoins,
    totalCoinsEarned: progress.totalCoinsEarned + rewardCoins,
    dailyStreak: nextStreak,
    lastDailyClaimDate: today,
  };
  saveProgress(updated);
  return { updated, rewardCoins, streakDay: nextStreak };
}

export function purchaseOrSelectSkin(
  progress: PersistentProgress,
  skinId: SnakeSkinId,
): { updated: PersistentProgress; purchased: boolean; error?: string } {
  if (progress.unlockedSkins.includes(skinId)) {
    const updated = { ...progress, selectedSkin: skinId };
    saveProgress(updated);
    return { updated, purchased: false };
  }
  const skin = SNAKE_SKINS.find((s) => s.id === skinId);
  if (!skin) return { updated: progress, purchased: false, error: 'Skin not found' };
  if (progress.coins < skin.cost) {
    return {
      updated: progress,
      purchased: false,
      error: `Need ${skin.cost - progress.coins} more coins`,
    };
  }
  const updated: PersistentProgress = {
    ...progress,
    coins: progress.coins - skin.cost,
    unlockedSkins: [...progress.unlockedSkins, skinId],
    selectedSkin: skinId,
  };
  saveProgress(updated);
  return { updated, purchased: true };
}

export function getBestOverallScore(progress: PersistentProgress): number {
  const vals = Object.values(progress.highScores) as number[];
  return vals.reduce((a, b) => Math.max(a, b), 0);
}

export function getModeHighScore(progress: PersistentProgress, mode: GameModeId): number {
  return progress.highScores[mode] ?? 0;
}
