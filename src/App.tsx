import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Gauge,
  Gift,
  Layers,
  Minus,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  ActiveModal,
  AchievementsModal,
  DailyRewardsModal,
  ModeLevelModal,
  SettingsModal,
  SkinShopModal,
} from './components/GameModals';
import { soundEngine } from './game/audio';
import { ACHIEVEMENTS, ARENA_THEMES, GAME_MODES, LEVELS, SNAKE_SKINS } from './game/catalog';
import { SnakeEngine3D } from './game/SnakeEngine3D';
import {
  canClaimDailyReward,
  claimDailyReward,
  getBestOverallScore,
  getModeHighScore,
  loadProgress,
  purchaseOrSelectSkin,
  saveProgress,
} from './game/storage';
import {
  ArenaThemeId,
  Direction,
  FoodDef,
  GameModeId,
  LiveHudState,
  PersistentProgress,
  ScreenState,
  SnakeSkinId,
} from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnakeEngine3D | null>(null);

  const [progress, setProgress] = useState<PersistentProgress>(() => loadProgress());
  const progressRef = useRef<PersistentProgress>(progress);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  const [screen, setScreen] = useState<ScreenState>('title');
  const screenRef = useRef<ScreenState>('title');
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const activeModalRef = useRef<ActiveModal>(null);
  useEffect(() => {
    activeModalRef.current = activeModal;
  }, [activeModal]);

  const [skinNotice, setSkinNotice] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const [hud, setHud] = useState<LiveHudState>({
    score: 0,
    highScore: 0,
    length: 4,
    coinsThisRun: 0,
    fruitsThisRun: 0,
    level: 1,
    targetScore: 80,
    mode: 'classic',
    arena: 'classic',
    timeRemainingSec: null,
    energyBoostRemainingSec: 0,
    comboCount: 0,
    speedMultiplier: 1,
    newRecord: false,
  });

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2600);
  }, []);

  // Sync audio configuration
  useEffect(() => {
    soundEngine.configure({
      sfxEnabled: progress.settings.sfxEnabled,
      musicEnabled: progress.settings.musicEnabled,
      sfxVolume: progress.settings.sfxVolume,
      musicVolume: progress.settings.musicVolume,
    });
  }, [progress.settings]);

  // Detect touch / small screen for adaptive D-Pad
  useEffect(() => {
    const checkTouch = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setIsTouchDevice(coarse || window.innerWidth < 768);
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    return () => window.removeEventListener('resize', checkTouch);
  }, []);

  const evaluateAchievements = useCallback(
    (
      nextProgress: PersistentProgress,
      opts: {
        score?: number;
        length?: number;
        clearedLevel?: number;
        triggeredEnergy?: boolean;
      },
    ): PersistentProgress => {
      const unlocked = new Set(nextProgress.unlockedAchievements);
      let bonusCoins = 0;
      const newlyUnlocked: string[] = [];

      const tryUnlock = (id: string, condition: boolean) => {
        if (!condition || unlocked.has(id)) return;
        const def = ACHIEVEMENTS.find((a) => a.id === id);
        if (!def) return;
        unlocked.add(id);
        bonusCoins += def.rewardCoins;
        newlyUnlocked.push(def.title);
      };

      tryUnlock('first_bite', nextProgress.totalFruitsEaten >= 1);
      tryUnlock('length_15', (opts.length ?? nextProgress.bestLength) >= 15);
      tryUnlock('length_30', (opts.length ?? nextProgress.bestLength) >= 30);
      tryUnlock('score_250', (opts.score ?? 0) >= 250);
      tryUnlock('score_750', (opts.score ?? 0) >= 750);
      tryUnlock('coin_collector', nextProgress.totalCoinsEarned >= 250);
      tryUnlock('fruit_gourmet', nextProgress.totalFruitsEaten >= 50);
      tryUnlock('level_5', (opts.clearedLevel ?? 0) >= 5);
      tryUnlock('level_10', (opts.clearedLevel ?? 0) >= 10);
      tryUnlock('level_20', (opts.clearedLevel ?? 0) >= 20);
      tryUnlock('skin_collector', nextProgress.unlockedSkins.length >= 3);
      tryUnlock('energy_rush', Boolean(opts.triggeredEnergy));

      if (newlyUnlocked.length === 0) return nextProgress;

      showToast(`Achievement Unlocked: ${newlyUnlocked[0]} (+${bonusCoins} coins)`);
      return {
        ...nextProgress,
        coins: nextProgress.coins + bonusCoins,
        totalCoinsEarned: nextProgress.totalCoinsEarned + bonusCoins,
        unlockedAchievements: Array.from(unlocked),
      };
    },
    [showToast],
  );

  // Mount Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SnakeEngine3D(mount, {
      onHudUpdate: (nextHud) => {
        setHud(nextHud);
      },
      onFoodEaten: (food: FoodDef, pointsEarned: number, coinsEarned: number) => {
        setProgress((prev) => {
          const updated: PersistentProgress = {
            ...prev,
            coins: prev.coins + coinsEarned,
            totalCoinsEarned: prev.totalCoinsEarned + coinsEarned,
            totalFruitsEaten: prev.totalFruitsEaten + 1,
          };
          const checked = evaluateAchievements(updated, {
            triggeredEnergy: Boolean(food.grantsPowerup),
          });
          saveProgress(checked);
          return checked;
        });
        if (food.isTimedBonus) {
          showToast(`${food.name}! +${pointsEarned} pts · +${coinsEarned} coins`);
        }
      },
      onCoinCollected: (coins: number) => {
        setProgress((prev) => {
          const updated: PersistentProgress = {
            ...prev,
            coins: prev.coins + coins,
            totalCoinsEarned: prev.totalCoinsEarned + coins,
          };
          const checked = evaluateAchievements(updated, {});
          saveProgress(checked);
          return checked;
        });
      },
      onGameOver: (finalHud) => {
        setHud(finalHud);
        setScreen('gameover');
        setProgress((prev) => {
          const prevModeBest = prev.highScores[finalHud.mode] ?? 0;
          const updated: PersistentProgress = {
            ...prev,
            totalGamesPlayed: prev.totalGamesPlayed + 1,
            bestLength: Math.max(prev.bestLength, finalHud.length),
            highScores: {
              ...prev.highScores,
              [finalHud.mode]: Math.max(prevModeBest, finalHud.score),
            },
          };
          const checked = evaluateAchievements(updated, {
            score: finalHud.score,
            length: finalHud.length,
          });
          saveProgress(checked);
          return checked;
        });
      },
      onVictory: (finalHud) => {
        setHud(finalHud);
        setScreen('victory');
        setProgress((prev) => {
          const levelDef = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, finalHud.level - 1))];
          const levelReward = finalHud.mode === 'classic' ? levelDef.rewardCoins : 35;
          const nextUnlocked =
            finalHud.mode === 'classic'
              ? Math.min(20, Math.max(prev.highestUnlockedLevel, finalHud.level + 1))
              : prev.highestUnlockedLevel;
          const prevModeBest = prev.highScores[finalHud.mode] ?? 0;

          const updated: PersistentProgress = {
            ...prev,
            coins: prev.coins + levelReward,
            totalCoinsEarned: prev.totalCoinsEarned + levelReward,
            totalGamesPlayed: prev.totalGamesPlayed + 1,
            bestLength: Math.max(prev.bestLength, finalHud.length),
            highestUnlockedLevel: nextUnlocked,
            highScores: {
              ...prev.highScores,
              [finalHud.mode]: Math.max(prevModeBest, finalHud.score),
            },
          };
          const checked = evaluateAchievements(updated, {
            score: finalHud.score,
            length: finalHud.length,
            clearedLevel: finalHud.mode === 'classic' ? finalHud.level : undefined,
          });
          saveProgress(checked);
          return checked;
        });
      },
    });

    engineRef.current = engine;
    const init = progressRef.current;
    const initArena =
      init.selectedMode === 'classic'
        ? LEVELS[Math.max(0, Math.min(19, init.currentLevel - 1))].arena
        : init.selectedArena;
    engine.previewArenaAndSkin(initArena, init.selectedSkin);
    engine.setSpeedFactor(init.settings.speedFactor ?? 1.0);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [evaluateAchievements, showToast]);

  const startPlay = useCallback((overrideLevel?: number) => {
    soundEngine.unlock();
    soundEngine.playClick();
    const p = progressRef.current;
    const lvl = overrideLevel ?? p.currentLevel;
    const modeToUse = overrideLevel !== undefined ? 'classic' : p.selectedMode;
    const levelDef = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, lvl - 1))];
    const arena = modeToUse === 'classic' ? levelDef.arena : p.selectedArena;

    if (overrideLevel !== undefined && (overrideLevel !== p.currentLevel || p.selectedMode !== 'classic')) {
      const updated: PersistentProgress = {
        ...p,
        selectedMode: 'classic',
        currentLevel: overrideLevel,
      };
      setProgress(updated);
      saveProgress(updated);
    }

    setActiveModal(null);
    setScreen('playing');
    engineRef.current?.startRun({
      mode: modeToUse,
      level: lvl,
      arena,
      skin: p.selectedSkin,
      highScore: getModeHighScore(p, modeToUse),
      cameraPreset: p.settings.cameraPreset,
      speedFactor: p.settings.speedFactor ?? 1.0,
    });
  }, []);

  const togglePause = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    if (screenRef.current === 'playing') {
      engineRef.current?.setPaused(true);
      setScreen('paused');
    } else if (screenRef.current === 'paused') {
      engineRef.current?.setPaused(false);
      setScreen('playing');
    }
  }, []);

  const returnToMenu = useCallback(() => {
    soundEngine.playClick();
    setActiveModal(null);
    setScreen('title');
    const p = progressRef.current;
    const previewArena =
      p.selectedMode === 'classic'
        ? LEVELS[Math.max(0, Math.min(19, p.currentLevel - 1))].arena
        : p.selectedArena;
    engineRef.current?.startDemo(previewArena, p.selectedSkin);
  }, []);

  const toggleSoundQuick = useCallback(() => {
    soundEngine.unlock();
    setProgress((prev) => {
      const nextSfx = !prev.settings.sfxEnabled;
      const updated: PersistentProgress = {
        ...prev,
        settings: {
          ...prev.settings,
          sfxEnabled: nextSfx,
          musicEnabled: nextSfx ? prev.settings.musicEnabled : false,
        },
      };
      saveProgress(updated);
      return updated;
    });
  }, []);

  // Keyboard shortcuts (Spacebar Pause/Resume, Esc, M)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        if (activeModalRef.current) return;
        if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          e.preventDefault();
          togglePause();
        } else if (screenRef.current === 'title') {
          e.preventDefault();
          startPlay();
        }
      } else if (e.code === 'Escape') {
        if (activeModalRef.current) {
          setActiveModal(null);
        } else if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          togglePause();
        }
      } else if (e.code === 'KeyM') {
        toggleSoundQuick();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startPlay, togglePause, toggleSoundQuick]);

  const handleSelectMode = (mode: GameModeId) => {
    soundEngine.playClick();
    setProgress((prev) => {
      const updated = { ...prev, selectedMode: mode };
      saveProgress(updated);
      const previewArena =
        mode === 'classic'
          ? LEVELS[Math.max(0, Math.min(19, updated.currentLevel - 1))].arena
          : updated.selectedArena;
      engineRef.current?.previewArenaAndSkin(previewArena, updated.selectedSkin);
      return updated;
    });
  };

  const handleSelectArena = (arena: ArenaThemeId) => {
    soundEngine.playClick();
    setProgress((prev) => {
      const updated = { ...prev, selectedArena: arena };
      saveProgress(updated);
      engineRef.current?.previewArenaAndSkin(arena, updated.selectedSkin);
      return updated;
    });
  };

  const handleSelectLevel = (level: number) => {
    soundEngine.playClick();
    setProgress((prev) => {
      const updated = { ...prev, currentLevel: level };
      saveProgress(updated);
      const lvlDef = LEVELS[Math.max(0, Math.min(19, level - 1))];
      engineRef.current?.previewArenaAndSkin(lvlDef.arena, updated.selectedSkin);
      return updated;
    });
  };

  const handleSelectOrUnlockSkin = (skinId: SnakeSkinId) => {
    soundEngine.unlock();
    const res = purchaseOrSelectSkin(progress, skinId);
    if (res.error) {
      soundEngine.playClick();
      setSkinNotice(res.error);
      return;
    }
    setSkinNotice(null);
    if (res.purchased) {
      soundEngine.playVictory();
      showToast(`Unlocked ${SNAKE_SKINS.find((s) => s.id === skinId)?.name ?? 'Skin'}!`);
    } else {
      soundEngine.playClick();
    }
    const checked = evaluateAchievements(res.updated, {});
    saveProgress(checked);
    setProgress(checked);
    engineRef.current?.setSkin(skinId);
  };

  const handleClaimDaily = () => {
    soundEngine.unlock();
    const { updated, rewardCoins, streakDay } = claimDailyReward(progress);
    if (rewardCoins > 0) {
      soundEngine.playCoin();
      const checked = evaluateAchievements(updated, {});
      saveProgress(checked);
      setProgress(checked);
      showToast(`Day ${streakDay} Reward Claimed: +${rewardCoins} Coins!`);
    }
  };

  const handleUpdateSettings = (patch: Partial<PersistentProgress['settings']>) => {
    soundEngine.unlock();
    setProgress((prev) => {
      const updated: PersistentProgress = {
        ...prev,
        settings: { ...prev.settings, ...patch },
      };
      saveProgress(updated);
      if (patch.cameraPreset) {
        engineRef.current?.setCameraPreset(patch.cameraPreset);
      }
      if (patch.speedFactor !== undefined) {
        engineRef.current?.setSpeedFactor(patch.speedFactor);
      }
      return updated;
    });
  };

  const adjustSpeedQuick = useCallback((delta: number) => {
    soundEngine.unlock();
    soundEngine.playClick();
    setProgress((prev) => {
      const cur = prev.settings.speedFactor ?? 1.0;
      const next = Math.max(0.5, Math.min(2.0, Number((cur + delta).toFixed(1))));
      const updated: PersistentProgress = {
        ...prev,
        settings: { ...prev.settings, speedFactor: next },
      };
      saveProgress(updated);
      engineRef.current?.setSpeedFactor(next);
      return updated;
    });
  }, []);

  const handleDpadPress = (dir: Direction) => {
    soundEngine.unlock();
    engineRef.current?.queueDirection(dir);
  };

  const bestOverall = getBestOverallScore(progress);
  const currentModeDef = GAME_MODES.find((m) => m.id === progress.selectedMode) ?? GAME_MODES[0];
  const currentLevelDef = LEVELS[Math.max(0, Math.min(19, progress.currentLevel - 1))];
  const activeArenaDef =
    progress.selectedMode === 'classic'
      ? ARENA_THEMES[currentLevelDef.arena]
      : ARENA_THEMES[progress.selectedArena];
  const dailyAvailable = canClaimDailyReward(progress);

  const showDpad =
    screen === 'playing' &&
    (progress.settings.showTouchControls === 'always' ||
      (progress.settings.showTouchControls === 'auto' && isTouchDevice));

  const targetProgressPct =
    hud.mode === 'classic' && hud.targetScore > 0
      ? Math.min(100, Math.round((hud.score / hud.targetScore) * 100))
      : 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#060b12]">
      {/* Isolated Three.js WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Toast Notification Banner */}
      {toastMsg && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-emerald-400/40 bg-[#0b131e]/95 px-4 py-2 text-center text-xs font-semibold text-emerald-200 shadow-lg sm:text-sm">
          {toastMsg}
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {screen === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between bg-gradient-to-r from-[#060b12]/90 via-[#060b12]/45 to-transparent p-5 sm:p-10">
          {/* Top Bar: Best Score, Coins, Sound Toggle */}
          <div className="pointer-events-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-5 text-sm">
              <div className="flex items-center gap-2 text-slate-200">
                <Trophy className="h-4 w-4 text-emerald-400" />
                <span className="text-slate-400">Best</span>
                <span className="font-mono-num font-bold text-white">{bestOverall}</span>
              </div>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <div className="flex items-center gap-1.5 text-amber-300">
                <Coins className="h-4 w-4" />
                <span className="font-mono-num font-bold">{progress.coins.toLocaleString()}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleSoundQuick}
              aria-label={progress.settings.sfxEnabled ? 'Mute sound' : 'Unmute sound'}
              className="flex h-11 items-center gap-2 rounded-xl border border-white/12 bg-[#0b121c]/90 px-4 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white"
            >
              {progress.settings.sfxEnabled ? (
                <>
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                  <span>Sound On</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4 text-slate-400" />
                  <span>Sound Off</span>
                </>
              )}
            </button>
          </div>

          {/* Center-Left Hero Lockup & Main Menu Actions */}
          <div className="custom-scroll pointer-events-auto my-auto max-h-[82vh] max-w-lg space-y-3.5 overflow-y-auto pr-1 sm:space-y-5">
            {/* Bespoke Inline SVG Title Lockup */}
            <div>
              <svg
                viewBox="0 0 420 94"
                className="h-auto w-full max-w-[260px] sm:max-w-[360px]"
                role="img"
                aria-label="Snake Master 3D"
              >
                <defs>
                  <linearGradient id="snakeTitleGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="55%" stopColor="#22d3ee" />
                    <stop offset="100%" stopColor="#a7f3d0" />
                  </linearGradient>
                </defs>
                {/* Stylized geometric serpent emblem */}
                <path
                  d="M14 58 C14 34, 42 34, 42 54 C42 70, 68 70, 68 46 C68 24, 92 24, 102 36"
                  fill="none"
                  stroke="url(#snakeTitleGrad)"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <circle cx="104" cy="36" r="9" fill="#34d399" />
                <circle cx="107" cy="34" r="2.2" fill="#06120e" />
                <path d="M113 36 L122 36 L126 32 M122 36 L126 40" stroke="#f43f5e" strokeWidth="2.5" strokeLinecap="round" fill="none" />
                <text
                  x="136"
                  y="46"
                  fill="#ffffff"
                  fontFamily="Chakra Petch, sans-serif"
                  fontWeight="700"
                  fontSize="36"
                  letterSpacing="-0.5"
                >
                  SNAKE
                </text>
                <text
                  x="136"
                  y="80"
                  fill="url(#snakeTitleGrad)"
                  fontFamily="Chakra Petch, sans-serif"
                  fontWeight="700"
                  fontSize="30"
                  letterSpacing="2"
                >
                  MASTER 3D
                </text>
              </svg>

              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="font-semibold text-emerald-400">{currentModeDef.name}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {progress.selectedMode === 'classic'
                    ? `Stage ${progress.currentLevel}: ${currentLevelDef.name}`
                    : activeArenaDef.name}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {SNAKE_SKINS.find((s) => s.id === progress.selectedSkin)?.name}
                </span>
              </div>
            </div>

            {/* Primary CTA */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => startPlay()}
                className="flex h-12 items-center gap-2.5 rounded-xl bg-emerald-500 px-7 font-display text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition-transform hover:scale-[1.02] hover:bg-emerald-400 active:scale-[0.98] whitespace-nowrap shrink-0 sm:h-13 sm:px-8"
              >
                <Play className="h-5 w-5 fill-current" />
                Play Now
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playClick();
                  setActiveModal('modes');
                }}
                className="flex h-12 items-center gap-2 rounded-xl border border-white/15 bg-[#0b121c]/90 px-4 font-display text-sm font-bold text-white transition-colors hover:border-white/30 hover:bg-[#131e2e] whitespace-nowrap shrink-0 sm:h-13 sm:px-5"
              >
                <Layers className="h-4 w-4 text-cyan-400" />
                Modes & Stages
              </button>
            </div>

            {/* Direct Stages 1 - 10 Selector (Tap any Stage to Open & Play) */}
            <div className="max-w-md rounded-xl border border-white/10 bg-[#0b121c]/90 p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-display font-bold text-white">Stages (1 – 10)</span>
                <span className="text-[11px] text-emerald-300">Tap any stage to play</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {LEVELS.slice(0, 10).map((lvl) => {
                  const active =
                    progress.selectedMode === 'classic' && progress.currentLevel === lvl.level;
                  const arenaDot = ARENA_THEMES[lvl.arena].accentUiHex;
                  return (
                    <button
                      key={lvl.level}
                      type="button"
                      onClick={() => startPlay(lvl.level)}
                      title={`Stage ${lvl.level}: ${lvl.name}`}
                      className={`flex h-9 items-center justify-center gap-1 rounded-lg border font-mono-num text-xs font-bold transition-colors ${
                        active
                          ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                          : 'border-white/10 bg-white/6 text-slate-100 hover:border-emerald-400/60 hover:bg-white/14'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: active ? '#064e3b' : arenaDot }}
                      />
                      <span>{lvl.level}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Speed Selector (Slow <-> Fast) */}
            <div className="flex max-w-md flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0b121c]/90 px-3.5 py-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Gauge className="h-4 w-4 text-emerald-400" />
                <span>Speed</span>
                <span className="font-mono-num text-emerald-300">
                  {(progress.settings.speedFactor ?? 1.0).toFixed(1)}x
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {[
                  { label: 'Slow', val: 0.6 },
                  { label: 'Normal', val: 1.0 },
                  { label: 'Fast', val: 1.4 },
                  { label: 'Turbo', val: 1.8 },
                ].map((opt) => {
                  const active = Math.abs((progress.settings.speedFactor ?? 1.0) - opt.val) < 0.08;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => handleUpdateSettings({ speedFactor: opt.val })}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        active
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-white/8 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Secondary Menu Navigation */}
            <div className="grid max-w-md grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playClick();
                  setSkinNotice(null);
                  setActiveModal('skins');
                }}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0b121c]/90 px-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap sm:h-11 sm:px-3"
              >
                <Palette className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Skins</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playClick();
                  setActiveModal('daily');
                }}
                className="relative flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0b121c]/90 px-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap sm:h-11 sm:px-3"
              >
                <Gift className="h-4 w-4 text-amber-400 shrink-0" />
                <span>Daily</span>
                {dailyAvailable && (
                  <span className="ml-0.5 text-[10px] font-bold text-amber-300">!</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playClick();
                  setActiveModal('achievements');
                }}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0b121c]/90 px-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap sm:h-11 sm:px-3"
              >
                <Award className="h-4 w-4 text-purple-400 shrink-0" />
                <span>Badges</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playClick();
                  setActiveModal('settings');
                }}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0b121c]/90 px-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap sm:h-11 sm:px-3"
              >
                <Settings className="h-4 w-4 text-slate-300 shrink-0" />
                <span>Settings</span>
              </button>
            </div>
          </div>

          {/* Flat Bottom Control Hint Line */}
          <div className="text-xs text-slate-400">
            WASD / Arrows Move · Space Start or Pause · Swipe or D-Pad on Mobile
          </div>
        </div>
      )}

      {/* LIVE GAMEPLAY HUD (pointer-events: none wrapper, unobstructed center) */}
      {(screen === 'playing' || screen === 'paused') && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Perimeter Bar */}
          <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
            {/* Left Stats Cluster */}
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0a1019]/90 px-3 py-1.5 text-xs sm:gap-6 sm:px-4 sm:py-2.5 sm:text-sm">
              <div>
                <div className="text-[10px] text-slate-400 sm:text-[11px]">Score</div>
                <div className="font-mono-num text-sm font-bold text-white sm:text-lg">
                  {hud.score}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 sm:text-[11px]">Best</div>
                <div className="font-mono-num text-sm font-bold text-emerald-400 sm:text-lg">
                  {hud.highScore}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 sm:text-[11px]">Length</div>
                <div className="font-mono-num text-sm font-bold text-cyan-300 sm:text-lg">
                  {hud.length}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 sm:text-[11px]">Coins</div>
                <div className="font-mono-num flex items-center gap-1 text-sm font-bold text-amber-400 sm:text-lg">
                  <Coins className="h-3.5 w-3.5" />
                  {progress.coins.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Right Mode/Level & Pause Cluster */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="rounded-xl border border-white/10 bg-[#0a1019]/90 px-2.5 py-1.5 text-right sm:px-3.5 sm:py-2">
                <div className="text-[11px] font-bold text-white sm:text-xs">
                  {hud.mode === 'classic'
                    ? `Stage ${hud.level} · ${LEVELS[Math.max(0, hud.level - 1)].name}`
                    : GAME_MODES.find((m) => m.id === hud.mode)?.name}
                </div>
                {hud.mode === 'classic' && hud.targetScore > 0 ? (
                  <div className="mt-0.5 flex items-center gap-2 sm:mt-1">
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/10 sm:w-24">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-200"
                        style={{ width: `${targetProgressPct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-300 sm:text-[11px]">
                      {hud.score}/{hud.targetScore}
                    </span>
                  </div>
                ) : hud.timeRemainingSec !== null ? (
                  <div
                    className={`font-mono-num mt-0.5 text-xs font-bold sm:text-sm ${
                      hud.timeRemainingSec <= 15 ? 'text-rose-400' : 'text-amber-300'
                    }`}
                  >
                    {hud.timeRemainingSec}s left
                  </div>
                ) : (
                  <div className="font-mono-num mt-0.5 text-[10px] text-slate-400 sm:text-[11px]">
                    Speed {hud.speedMultiplier.toFixed(1)}x
                    {hud.comboCount > 1 ? ` · Combo x${hud.comboCount}` : ''}
                  </div>
                )}
              </div>

              <div className="pointer-events-auto flex h-11 items-center gap-1 rounded-xl border border-white/12 bg-[#0a1019]/90 px-1.5 text-xs font-bold text-white">
                <button
                  type="button"
                  onClick={() => adjustSpeedQuick(-0.2)}
                  aria-label="Slower snake speed"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/8 text-slate-200 transition-colors hover:bg-white/20 active:bg-emerald-500 active:text-slate-950"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span
                  className="font-mono-num min-w-[38px] text-center text-[11px] text-emerald-300"
                  title="Snake Speed"
                >
                  {(progress.settings.speedFactor ?? 1.0).toFixed(1)}x
                </span>
                <button
                  type="button"
                  onClick={() => adjustSpeedQuick(0.2)}
                  aria-label="Faster snake speed"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/8 text-slate-200 transition-colors hover:bg-white/20 active:bg-emerald-500 active:text-slate-950"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={toggleSoundQuick}
                aria-label="Toggle sound"
                className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0a1019]/90 text-slate-200 transition-colors hover:border-white/30 hover:text-white"
              >
                {progress.settings.sfxEnabled ? (
                  <Volume2 className="h-5 w-5 text-emerald-400" />
                ) : (
                  <VolumeX className="h-5 w-5 text-slate-400" />
                )}
              </button>

              <button
                type="button"
                onClick={togglePause}
                aria-label="Pause game"
                className="pointer-events-auto flex h-11 items-center gap-1.5 rounded-xl border border-white/12 bg-[#0a1019]/90 px-3.5 text-xs font-bold text-white transition-colors hover:border-white/30"
              >
                <Pause className="h-4 w-4" />
                <span className="hidden sm:inline">Pause</span>
              </button>
            </div>
          </div>

          {/* Active Hyper Energy Boost Indicator */}
          {hud.energyBoostRemainingSec > 0 && (
            <div className="mx-auto flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-[#0a1019]/90 px-4 py-1.5 text-xs font-bold text-cyan-300">
              <Zap className="h-4 w-4 text-cyan-400" />
              <span>2x Score & Coin Magnet</span>
              <span className="font-mono-num text-white">
                {hud.energyBoostRemainingSec.toFixed(1)}s
              </span>
            </div>
          )}

          {/* Mobile & Desktop 4-Button Directional Pad (Up / Down / Left / Right) */}
          {showDpad ? (
            <div className="pointer-events-none mb-1 flex w-full flex-col items-center gap-1.5 sm:mb-2 sm:items-end sm:pr-3">
              <div className="pointer-events-auto grid grid-cols-3 gap-1.5 rounded-2xl border border-white/12 bg-[#0a1019]/90 p-2 shadow-xl touch-none sm:gap-2 sm:p-2.5">
                <div />
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDpadPress('UP');
                  }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDpadPress('UP');
                  }}
                  aria-label="Move Up"
                  className="flex h-12 w-12 flex-col items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors touch-none select-none hover:bg-white/20 active:bg-emerald-500 active:text-slate-950 sm:h-14 sm:w-14"
                >
                  <ChevronUp className="h-5 w-5 sm:h-6 sm:w-6" />
                  <span className="text-[9px] font-bold tracking-wide uppercase sm:text-[10px]">
                    Up
                  </span>
                </button>
                <div />
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDpadPress('LEFT');
                  }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDpadPress('LEFT');
                  }}
                  aria-label="Move Left"
                  className="flex h-12 w-12 flex-col items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors touch-none select-none hover:bg-white/20 active:bg-emerald-500 active:text-slate-950 sm:h-14 sm:w-14"
                >
                  <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" />
                  <span className="text-[9px] font-bold tracking-wide uppercase sm:text-[10px]">
                    Left
                  </span>
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDpadPress('DOWN');
                  }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDpadPress('DOWN');
                  }}
                  aria-label="Move Down"
                  className="flex h-12 w-12 flex-col items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors touch-none select-none hover:bg-white/20 active:bg-emerald-500 active:text-slate-950 sm:h-14 sm:w-14"
                >
                  <ChevronDown className="h-5 w-5 sm:h-6 sm:w-6" />
                  <span className="text-[9px] font-bold tracking-wide uppercase sm:text-[10px]">
                    Down
                  </span>
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDpadPress('RIGHT');
                  }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDpadPress('RIGHT');
                  }}
                  aria-label="Move Right"
                  className="flex h-12 w-12 flex-col items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors touch-none select-none hover:bg-white/20 active:bg-emerald-500 active:text-slate-950 sm:h-14 sm:w-14"
                >
                  <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" />
                  <span className="text-[9px] font-bold tracking-wide uppercase sm:text-[10px]">
                    Right
                  </span>
                </button>
              </div>
              <div className="text-center text-[10px] text-slate-400/90 sm:text-[11px]">
                Tap / Swipe screen or use 4 buttons · Space Pause
              </div>
            </div>
          ) : (
            <div className="text-center text-[11px] text-slate-400/80">
              WASD / Arrows Move · Tap or Swipe on Touch · Space Pause
            </div>
          )}
        </div>
      )}

      {/* PAUSE MODAL */}
      {screen === 'paused' && !activeModal && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#0b121c] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Game Paused</h2>
            <p className="mt-1 text-sm text-slate-400">
              Score <span className="font-mono-num font-bold text-white">{hud.score}</span> · Length{' '}
              <span className="font-mono-num font-bold text-cyan-300">{hud.length}</span>
            </p>

            {/* Quick Speed Adjustment inside Pause */}
            <div className="mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-300">Snake Speed</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustSpeedQuick(-0.2)}
                  aria-label="Slow down snake"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono-num min-w-[44px] text-xs font-bold text-emerald-300">
                  {(progress.settings.speedFactor ?? 1.0).toFixed(1)}x
                </span>
                <button
                  type="button"
                  onClick={() => adjustSpeedQuick(0.2)}
                  aria-label="Speed up snake"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume Game
              </button>
              <button
                type="button"
                onClick={() => startPlay(hud.level)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <RotateCcw className="h-4 w-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10"
              >
                <Settings className="h-4 w-4" />
                Settings
              </button>
              <button
                type="button"
                onClick={returnToMenu}
                className="flex h-11 w-full items-center justify-center rounded-xl border border-white/10 bg-transparent text-sm font-semibold text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {screen === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#0b121c] p-6 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-white">Game Over</h2>
            {hud.deathReason && (
              <p className="mt-1 text-sm text-rose-300">{hud.deathReason}</p>
            )}
            {hud.newRecord && (
              <div className="mt-3 inline-block rounded-lg bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-300">
                New High Score Record!
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3 text-left">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Final Score</div>
                <div className="font-mono-num mt-0.5 text-2xl font-bold text-white">
                  {hud.score}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Best Score</div>
                <div className="font-mono-num mt-0.5 text-2xl font-bold text-emerald-400">
                  {hud.highScore}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Snake Length</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-cyan-300">
                  {hud.length}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Coins Earned</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-amber-400">
                  +{hud.coinsThisRun}
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => startPlay(hud.level)}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400"
              >
                <RotateCcw className="h-4 w-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={() => startPlay(hud.level)}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/8 font-display text-sm font-bold text-white transition-colors hover:bg-white/15"
              >
                Restart
              </button>
            </div>
            <button
              type="button"
              onClick={returnToMenu}
              className="mt-3 flex h-11 w-full items-center justify-center rounded-xl border border-white/10 text-sm font-semibold text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
            >
              Main Menu
            </button>
          </div>
        </div>
      )}

      {/* VICTORY / LEVEL CLEAR MODAL */}
      {screen === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-emerald-400/40 bg-[#0b121c] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <Trophy className="h-7 w-7" />
            </div>
            <h2 className="font-display text-3xl font-bold text-white">
              {hud.mode === 'classic'
                ? hud.level === 20
                  ? 'Campaign Complete!'
                  : `Stage ${hud.level} Cleared!`
                : 'Time Challenge Complete!'}
            </h2>
            <p className="mt-1 text-sm text-emerald-300">
              {hud.mode === 'classic'
                ? LEVELS[Math.max(0, hud.level - 1)].name
                : 'Outstanding speed and precision!'}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 text-left">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Final Score</div>
                <div className="font-mono-num mt-0.5 text-2xl font-bold text-white">
                  {hud.score}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Best Score</div>
                <div className="font-mono-num mt-0.5 text-2xl font-bold text-emerald-400">
                  {hud.highScore}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Fruits Eaten</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-cyan-300">
                  {hud.fruitsThisRun}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Total Bonus Coins</div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-amber-400">
                  +
                  {hud.coinsThisRun +
                    (hud.mode === 'classic'
                      ? LEVELS[Math.max(0, hud.level - 1)].rewardCoins
                      : 35)}
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              {hud.mode === 'classic' && hud.level < 20 ? (
                <button
                  type="button"
                  onClick={() => startPlay(hud.level + 1)}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Next Stage (Stage {hud.level + 1})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startPlay(hud.level)}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  Play Again
                </button>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => startPlay(hud.level)}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <RotateCcw className="h-4 w-4" />
                  Replay
                </button>
                <button
                  type="button"
                  onClick={returnToMenu}
                  className="flex h-11 items-center justify-center rounded-xl border border-white/10 text-sm font-semibold text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
                >
                  Main Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {activeModal === 'modes' && (
        <ModeLevelModal
          progress={progress}
          onSelectMode={handleSelectMode}
          onSelectArena={handleSelectArena}
          onSelectLevel={handleSelectLevel}
          onPlayLevel={(lvl) => startPlay(lvl)}
          onStartPlay={() => startPlay()}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'skins' && (
        <SkinShopModal
          progress={progress}
          skinNotice={skinNotice}
          onSelectOrUnlockSkin={handleSelectOrUnlockSkin}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'daily' && (
        <DailyRewardsModal
          progress={progress}
          onClaim={handleClaimDaily}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'achievements' && (
        <AchievementsModal progress={progress} onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          progress={progress}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
}
