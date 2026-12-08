/**
 * Easy / Medium / Hard presets — tuned for feel, not just numeric scaling.
 */
export const DIFFICULTY_MODES = {
  easy: {
    id: 'easy',
    label: 'Easy',
    startingLives: 5,
    // Same swipe speed on every difficulty: harder = more fruit, not
    // a faster arm
    sliceVelocityThreshold: 1000,
    speedMultiplierBase: 0.85,
    speedMultiplierPerWave: 0.03,
    speedMultiplierMax: 1.15,
    volleyMin: 1,
    volleyMax: 4,
    volleyGapMs: 1700,
    minVolleyGapMs: 1000,
    baseFruitsPerWave: 3,
    maxFruitsPerWave: 14,
    bombChanceBase: 0.04,
    bombChanceMax: 0.1,
    waveBreakMs: 1600,
    spawnSpread: 0.82,
    minRiseRatio: 0.50,
    minHorizontalSpeed: 170,
    maxHorizontalDrift: 0.45,
    angleUpRight: [42, 65],
    angleUpLeft: [115, 145],
    scoreMultiplier: 0.85,
    hitboxPadding: 14,
    modelComplexity: 0,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    startingLives: 3,
    sliceVelocityThreshold: 1000,
    speedMultiplierBase: 1,
    speedMultiplierPerWave: 0.04,
    speedMultiplierMax: 1.35,
    volleyMin: 2,
    volleyMax: 5,
    volleyGapMs: 1500,
    minVolleyGapMs: 800,
    baseFruitsPerWave: 4,
    maxFruitsPerWave: 20,
    bombChanceBase: 0.07,
    bombChanceMax: 0.16,
    waveBreakMs: 1300,
    spawnSpread: 0.88,
    minRiseRatio: 0.46,
    minHorizontalSpeed: 200,
    maxHorizontalDrift: 0.5,
    angleUpRight: [40, 68],
    angleUpLeft: [112, 148],
    scoreMultiplier: 1,
    hitboxPadding: 10,
    modelComplexity: 1,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    startingLives: 3,
    sliceVelocityThreshold: 1000,
    speedMultiplierBase: 1.12,
    speedMultiplierPerWave: 0.05,
    speedMultiplierMax: 1.55,
    volleyMin: 2,
    volleyMax: 6,
    volleyGapMs: 1250,
    minVolleyGapMs: 650,
    baseFruitsPerWave: 5,
    maxFruitsPerWave: 26,
    bombChanceBase: 0.1,
    bombChanceMax: 0.22,
    waveBreakMs: 1000,
    spawnSpread: 0.92,
    minRiseRatio: 0.42,
    minHorizontalSpeed: 240,
    maxHorizontalDrift: 0.55,
    angleUpRight: [38, 72],
    angleUpLeft: [108, 152],
    scoreMultiplier: 1.3,
    hitboxPadding: 8,
    modelComplexity: 1,
  },
};

export const DEFAULT_DIFFICULTY = 'medium';
export const DIFFICULTY_STORAGE_KEY = 'fruitBlade_difficulty';

export function getDifficulty(id) {
  return DIFFICULTY_MODES[id] || DIFFICULTY_MODES[DEFAULT_DIFFICULTY];
}

export function loadSavedDifficulty() {
  try {
    const saved = localStorage.getItem(DIFFICULTY_STORAGE_KEY);
    if (saved && DIFFICULTY_MODES[saved]) return saved;
  } catch { /* ignore */ }
  return DEFAULT_DIFFICULTY;
}

export function saveDifficulty(id) {
  localStorage.setItem(DIFFICULTY_STORAGE_KEY, id);
}
