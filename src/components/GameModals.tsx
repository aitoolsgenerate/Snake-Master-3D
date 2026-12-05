import React from 'react';
import {
  Award,
  Check,
  Coins,
  Compass,
  Crown,
  Flame,
  Gift,
  Lock,
  Palette,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  ARENA_THEMES,
  DAILY_REWARD_COINS,
  FOOD_ITEMS,
  GAME_MODES,
  LEVELS,
  SNAKE_SKINS,
} from '../game/catalog';
import {
  ArenaThemeId,
  CameraPreset,
  GameModeId,
  PersistentProgress,
  SnakeSkinDef,
  SnakeSkinId,
} from '../game/types';
import { canClaimDailyReward } from '../game/storage';

export type ActiveModal = 'modes' | 'skins' | 'daily' | 'achievements' | 'settings' | null;

interface ModalShellProps {
  title: string;
  subtitle?: string;
  coins: number;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({ title, subtitle, coins, onClose, children }) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
    onClick={onClose}
  >
    <div
      className="relative flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0b121c] shadow-2xl"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-400">
            <Coins className="h-4 w-4" />
            <span className="font-mono-num">{coins.toLocaleString()}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
      <div className="custom-scroll flex-1 overflow-y-auto p-6">{children}</div>
    </div>
  </div>
);

interface ModeLevelModalProps {
  progress: PersistentProgress;
  onSelectMode: (mode: GameModeId) => void;
  onSelectArena: (arena: ArenaThemeId) => void;
  onSelectLevel: (level: number) => void;
  onPlayLevel: (level: number) => void;
  onStartPlay: () => void;
  onClose: () => void;
}

export const ModeLevelModal: React.FC<ModeLevelModalProps> = ({
  progress,
  onSelectMode,
  onSelectArena,
  onSelectLevel: _onSelectLevel,
  onPlayLevel,
  onStartPlay,
  onClose,
}) => {
  const selectedMode = progress.selectedMode;
  const arenaList = Object.values(ARENA_THEMES);

  return (
    <ModalShell
      title="Game Modes & Arenas"
      subtitle="Choose a gameplay mode, arena environment, or campaign level"
      coins={progress.coins}
      onClose={onClose}
    >
      <div className="space-y-7">
        {/* 5 Modes */}
        <div>
          <h3 className="mb-3 text-xs font-semibold tracking-wider text-slate-400 uppercase">
            Select Mode
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {GAME_MODES.map((m) => {
              const active = m.id === selectedMode;
              const best = progress.highScores[m.id] ?? 0;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMode(m.id)}
                  className={`flex flex-col items-start rounded-xl border p-4 text-left transition-all ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/12'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-display text-base font-bold text-white">{m.name}</span>
                    <span
                      className="text-xs font-semibold"
                      style={{ color: m.accentHex }}
                    >
                      {m.badgeText}
                    </span>
                  </div>
                  <span className="mt-1 text-xs font-medium text-slate-300">{m.subtitle}</span>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{m.description}</p>
                  <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                    <span>Best Score:</span>
                    <span className="font-mono-num font-semibold text-white">{best}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Classic Mode -> Stages 1 to 10 (All Open) + Master Stages 11-20 */}
        {selectedMode === 'classic' ? (
          <div className="space-y-5">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  Stages 1 – 10 (Click any Stage to Open & Play)
                </h3>
                <span className="text-xs font-semibold text-emerald-400">
                  All 10 Stages Open
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {LEVELS.slice(0, 10).map((lvl) => {
                  const selected = lvl.level === progress.currentLevel;
                  const theme = ARENA_THEMES[lvl.arena];
                  return (
                    <button
                      key={lvl.level}
                      type="button"
                      onClick={() => onPlayLevel(lvl.level)}
                      className={`flex flex-col rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? 'border-emerald-400 bg-emerald-500/18'
                          : 'border-white/10 bg-white/[0.03] hover:border-emerald-400/60 hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-white">
                          Stage {lvl.level}
                        </span>
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: theme.accentUiHex }}
                        />
                      </div>
                      <span className="mt-1 truncate text-xs font-medium text-slate-200">
                        {lvl.name}
                      </span>
                      <span className="mt-1 font-mono-num text-[11px] text-emerald-300">
                        Target {lvl.targetScore}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  Master Bonus Stages (11 – 20)
                </h3>
                <span className="text-xs text-slate-400">
                  Unlocked {progress.highestUnlockedLevel} / 20
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {LEVELS.slice(10).map((lvl) => {
                  const unlocked = lvl.level <= progress.highestUnlockedLevel;
                  const selected = lvl.level === progress.currentLevel;
                  const theme = ARENA_THEMES[lvl.arena];
                  return (
                    <button
                      key={lvl.level}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onPlayLevel(lvl.level)}
                      className={`flex flex-col rounded-xl border p-3 text-left transition-all ${
                        !unlocked
                          ? 'cursor-not-allowed border-white/5 bg-white/[0.015] opacity-45'
                          : selected
                            ? 'border-emerald-400 bg-emerald-500/15'
                            : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-white">
                          Stage {lvl.level}
                        </span>
                        {unlocked ? (
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: theme.accentUiHex }}
                          />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-slate-500" />
                        )}
                      </div>
                      <span className="mt-1 truncate text-xs font-medium text-slate-200">
                        {lvl.name}
                      </span>
                      <span className="mt-1 font-mono-num text-[11px] text-slate-400">
                        Target {lvl.targetScore}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Arena Theme Picker for Free-Play Modes */
          <div>
            <h3 className="mb-3 text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Select 3D Arena Environment
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {arenaList.map((arena) => {
                const active = arena.id === progress.selectedArena;
                return (
                  <button
                    key={arena.id}
                    type="button"
                    onClick={() => onSelectArena(arena.id)}
                    className={`flex flex-col rounded-xl border p-4 text-left transition-all ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/12'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        {arena.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <span
                          className="h-3.5 w-3.5 rounded-sm border border-white/20"
                          style={{ backgroundColor: arena.tileAHex }}
                        />
                        <span
                          className="h-3.5 w-3.5 rounded-sm border border-white/20"
                          style={{ backgroundColor: arena.borderGlowHex }}
                        />
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {arena.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Food & Rewards Reference */}
        <div className="border-t border-white/10 pt-5">
          <h3 className="mb-3 text-xs font-semibold tracking-wider text-slate-400 uppercase">
            Food & Rewards Guide
          </h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {Object.values(FOOD_ITEMS).map((f) => (
              <div
                key={f.id}
                className="flex flex-col rounded-xl border border-white/8 bg-white/[0.02] p-2.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: f.colorHex }}
                  />
                  <span className="truncate text-xs font-semibold text-white">{f.name}</span>
                </div>
                <span className="mt-1.5 font-mono-num text-[11px] text-emerald-400">
                  +{f.points} pts · +{f.bonusCoins}c
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onStartPlay}
            className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            Start Selected Game
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

interface SkinShopModalProps {
  progress: PersistentProgress;
  skinNotice: string | null;
  onSelectOrUnlockSkin: (skinId: SnakeSkinId) => void;
  onClose: () => void;
}

const SnakeSkinSwatch: React.FC<{ skin: SnakeSkinDef }> = ({ skin }) => (
  <svg viewBox="0 0 120 38" className="h-9 w-28 shrink-0" aria-hidden="true">
    <circle cx="16" cy="19" r="9" fill={skin.secondaryHex} stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
    <circle cx="34" cy="19" r="10.5" fill={skin.primaryHex} stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
    <circle cx="52" cy="19" r="11" fill={skin.secondaryHex} stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
    <circle cx="70" cy="19" r="11.5" fill={skin.primaryHex} stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
    <rect x="78" y="6" width="26" height="26" rx="12" fill={skin.primaryHex} stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
    <circle cx="96" cy="13" r="3.4" fill="#ffffff" />
    <circle cx="97.2" cy="13" r="1.7" fill={skin.eyeHex} />
    <circle cx="96" cy="25" r="3.4" fill="#ffffff" />
    <circle cx="97.2" cy="25" r="1.7" fill={skin.eyeHex} />
    <path d="M104 19 L115 19 L118 16 M115 19 L118 22" stroke="#f43f5e" strokeWidth="2" fill="none" />
  </svg>
);

export const SkinShopModal: React.FC<SkinShopModalProps> = ({
  progress,
  skinNotice,
  onSelectOrUnlockSkin,
  onClose,
}) => (
  <ModalShell
    title="Snake Skins Armory"
    subtitle={`Unlock all ${SNAKE_SKINS.length} custom 3D snake skins using your collected coins`}
    coins={progress.coins}
    onClose={onClose}
  >
    {skinNotice && (
      <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-sm font-medium text-amber-200">
        {skinNotice}
      </div>
    )}
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      {SNAKE_SKINS.map((skin) => {
        const unlocked = progress.unlockedSkins.includes(skin.id);
        const equipped = progress.selectedSkin === skin.id;
        const canAfford = progress.coins >= skin.cost;

        return (
          <div
            key={skin.id}
            className={`flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${
              equipped
                ? 'border-emerald-400 bg-emerald-500/12'
                : 'border-white/10 bg-white/[0.03]'
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <SnakeSkinSwatch skin={skin} />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-white truncate">
                  {skin.name}
                </div>
                <p className="mt-0.5 text-xs text-slate-400 line-clamp-2">{skin.tagline}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectOrUnlockSkin(skin.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                equipped
                  ? 'bg-emerald-500 text-slate-950'
                  : unlocked
                    ? 'bg-white/10 text-white hover:bg-white/20'
                    : canAfford
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'border border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
              }`}
            >
              {equipped ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Equipped
                </>
              ) : unlocked ? (
                'Equip'
              ) : (
                <>
                  <Coins className="h-3.5 w-3.5" />
                  <span className="font-mono-num">{skin.cost}</span>
                </>
              )}
            </button>
          </div>
        );
      })}
    </div>
  </ModalShell>
);

interface DailyRewardsModalProps {
  progress: PersistentProgress;
  onClaim: () => void;
  onClose: () => void;
}

export const DailyRewardsModal: React.FC<DailyRewardsModalProps> = ({
  progress,
  onClaim,
  onClose,
}) => {
  const claimable = canClaimDailyReward(progress);
  const currentDay = claimable
    ? (progress.dailyStreak % DAILY_REWARD_COINS.length) + 1
    : progress.dailyStreak;

  return (
    <ModalShell
      title="Daily Rewards"
      subtitle="Return daily to build your coin streak and unlock legendary snake skins"
      coins={progress.coins}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {DAILY_REWARD_COINS.map((amount, idx) => {
          const dayNum = idx + 1;
          const claimed = claimable ? dayNum < currentDay : dayNum <= progress.dailyStreak;
          const isToday = claimable && dayNum === currentDay;

          return (
            <div
              key={dayNum}
              className={`flex flex-col items-center justify-between rounded-xl border p-4 text-center ${
                isToday
                  ? 'border-amber-400 bg-amber-500/15'
                  : claimed
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <span className="text-xs font-semibold text-slate-300">Day {dayNum}</span>
              <div className="my-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-400/15 text-amber-400">
                {claimed ? <Check className="h-5 w-5 text-emerald-400" /> : <Gift className="h-5 w-5" />}
              </div>
              <span className="font-mono-num text-sm font-bold text-amber-300">+{amount}</span>
              <span className="mt-1 text-[11px] text-slate-400">
                {claimed ? 'Claimed' : isToday ? 'Ready' : 'Locked'}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-5">
        <div className="text-sm text-slate-300">
          Current Streak: <span className="font-mono-num font-bold text-white">{progress.dailyStreak} days</span>
        </div>
        <button
          type="button"
          disabled={!claimable}
          onClick={onClaim}
          className={`flex items-center gap-2 rounded-xl px-6 py-3 font-display text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
            claimable
              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
              : 'cursor-not-allowed bg-white/10 text-slate-400'
          }`}
        >
          <Gift className="h-4 w-4" />
          {claimable ? `Claim +${DAILY_REWARD_COINS[currentDay - 1]} Coins` : 'Already Claimed Today'}
        </button>
      </div>
    </ModalShell>
  );
};

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Apple: Sparkles,
  TrendingUp,
  Crown,
  Award,
  Trophy,
  Coins,
  Sparkles,
  Zap,
  Compass,
  ShieldCheck,
  Palette,
  Flame,
};

interface AchievementsModalProps {
  progress: PersistentProgress;
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({ progress, onClose }) => {
  const unlockedSet = new Set(progress.unlockedAchievements);

  return (
    <ModalShell
      title="Achievements"
      subtitle={`Unlocked ${progress.unlockedAchievements.length} of ${ACHIEVEMENTS.length} mastery badges`}
      coins={progress.coins}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {ACHIEVEMENTS.map((ach) => {
          const unlocked = unlockedSet.has(ach.id);
          const IconComp = ICON_MAP[ach.iconName] ?? Trophy;
          return (
            <div
              key={ach.id}
              className={`flex items-center gap-3.5 rounded-xl border p-4 ${
                unlocked
                  ? 'border-emerald-400/50 bg-emerald-500/10'
                  : 'border-white/10 bg-white/[0.025] opacity-70'
              }`}
            >
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  unlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-slate-400'
                }`}
              >
                <IconComp className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-white truncate">
                    {ach.title}
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-amber-400 shrink-0">
                    +{ach.rewardCoins}c
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{ach.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
};

interface SettingsModalProps {
  progress: PersistentProgress;
  onUpdateSettings: (patch: Partial<PersistentProgress['settings']>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  progress,
  onUpdateSettings,
  onClose,
}) => {
  const s = progress.settings;
  return (
    <ModalShell
      title="Settings"
      subtitle="Configure audio, camera perspective, and touch controls"
      coins={progress.coins}
      onClose={onClose}
    >
      <div className="space-y-6">
        {/* Audio */}
        <div className="space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-display text-sm font-bold text-white">Sound Effects</div>
              <div className="text-xs text-slate-400">Eating chimes, coins, turns, and collisions</div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ sfxEnabled: !s.sfxEnabled })}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                s.sfxEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'
              }`}
            >
              {s.sfxEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {s.sfxEnabled ? 'On' : 'Off'}
            </button>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs text-slate-400">
              <span>SFX Volume</span>
              <span className="font-mono-num">{Math.round(s.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.sfxVolume}
              onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </div>

          <div className="border-t border-white/10 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-display text-sm font-bold text-white">Background Music</div>
                <div className="text-xs text-slate-400">Procedural synthwave arcade soundtrack</div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ musicEnabled: !s.musicEnabled })}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                  s.musicEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'
                }`}
              >
                {s.musicEnabled ? 'On' : 'Off'}
              </button>
            </div>
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-xs text-slate-400">
                <span>Music Volume</span>
                <span className="font-mono-num">{Math.round(s.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.musicVolume}
                onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
                className="w-full accent-emerald-400"
              />
            </div>
          </div>
        </div>

        {/* Snake Speed Control (Slow / Fast) */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-display text-sm font-bold text-white">Snake Speed</div>
              <p className="mt-0.5 text-xs text-slate-400">
                Make the snake move slower for relaxed play or faster for extra challenge
              </p>
            </div>
            <span className="font-mono-num rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
              {s.speedFactor.toFixed(1)}x
            </span>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2">
            {[
              { label: 'Slow', value: 0.6 },
              { label: 'Normal', value: 1.0 },
              { label: 'Fast', value: 1.4 },
              { label: 'Turbo', value: 1.8 },
            ].map((preset) => {
              const active = Math.abs(s.speedFactor - preset.value) < 0.08;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onUpdateSettings({ speedFactor: preset.value })}
                  className={`rounded-lg py-2 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-white/10 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[11px] text-slate-400">
              <span>Slower (0.5x)</span>
              <span>Faster (2.0x)</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={s.speedFactor}
              onChange={(e) => onUpdateSettings({ speedFactor: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </div>
        </div>

        {/* Camera & Touch Controls */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
            <div className="font-display text-sm font-bold text-white">Camera Perspective</div>
            <p className="mt-0.5 text-xs text-slate-400">Choose 3D depth angle or classic top-down</p>
            <div className="mt-3 flex gap-2">
              {(['angled', 'overhead'] as CameraPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateSettings({ cameraPreset: preset })}
                  className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                    s.cameraPreset === preset
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-white/10 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {preset === 'angled' ? '3D Angled' : 'Classic Top'}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
            <div className="font-display text-sm font-bold text-white">On-Screen D-Pad</div>
            <p className="mt-0.5 text-xs text-slate-400">Large touch buttons alongside swipe controls</p>
            <div className="mt-3 flex gap-2">
              {(['auto', 'always', 'off'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onUpdateSettings({ showTouchControls: opt })}
                  className={`flex-1 rounded-lg py-2 text-xs font-bold capitalize transition-colors ${
                    s.showTouchControls === opt
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-white/10 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ModalShell>
  );
};
