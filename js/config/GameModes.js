/**
 * Classic / Arcade / Zen — Fruit Blade mode rules (webcam only).
 */
export const GAME_MODES = {
  classic: {
    id: 'classic',
    label: 'Classic',
    description: 'Waves of fruit — dropping one or slicing a bomb costs a life',
    // Lives come from the difficulty (Easy 5, Medium 3, Hard 3 + bombs end the game)
    livesOverride: null,
    hasTimer: false,
    timerSeconds: 0,
    spawnBombs: true,
    missPenalty: true,
    bombOnSlice: 'strike',
    bombPointPenalty: 0,
    endsOnLives: true,
    endsOnTimer: false,
    showLives: true,
    waveBreaks: true,
    spawnIntervalMult: 1,
    maxActiveEntities: 14,
    powerUpChance: 0.02,
    spawnBaskets: true,
  },
  arcade: {
    id: 'arcade',
    label: 'Arcade',
    description: '60 seconds — rack up the highest score',
    livesOverride: null,
    hasTimer: true,
    timerSeconds: 60,
    spawnBombs: true,
    missPenalty: false,
    bombOnSlice: 'points',
    bombPointPenalty: 50,
    endsOnLives: false,
    endsOnTimer: true,
    showLives: false,
    waveBreaks: false,
    // Starts gentle and ramps up to full intensity at the 60s mark
    volleyGapMult: 0.85,
    maxActiveEntities: 14,
    powerUpChance: 0.05,
    spawnBaskets: true,
  },
  zen: {
    id: 'zen',
    label: 'Zen',
    description: '90 seconds, no bombs, no lives — relax and slice',
    livesOverride: null,
    hasTimer: true,
    timerSeconds: 90,
    spawnBombs: false,
    missPenalty: false,
    bombOnSlice: 'none',
    bombPointPenalty: 0,
    endsOnLives: false,
    endsOnTimer: true,
    showLives: false,
    waveBreaks: false,
    volleyGapMult: 1.2,
    speedMult: 0.9,
    maxActiveEntities: 10,
    // Gentler, wider arcs for relaxed slicing
    spawnSpread: 0.96,
    maxHorizontalDrift: 0.62,
    angleUpRight: [36, 74],
    angleUpLeft: [106, 154],
    powerUpChance: 0,
    spawnBaskets: false,
  },
};

export const DEFAULT_GAME_MODE = 'classic';
export const GAME_MODE_STORAGE_KEY = 'fruitBlade_gameMode';

export function getGameMode(id) {
  return GAME_MODES[id] || GAME_MODES[DEFAULT_GAME_MODE];
}

export function loadSavedGameMode() {
  try {
    const saved = localStorage.getItem(GAME_MODE_STORAGE_KEY);
    if (saved && GAME_MODES[saved]) return saved;
  } catch { /* ignore */ }
  return DEFAULT_GAME_MODE;
}

export function saveGameMode(id) {
  localStorage.setItem(GAME_MODE_STORAGE_KEY, id);
}

/**
 * Hard difficulty: bombs are instant death (except Zen).
 */
export function resolveBombOnSlice(gameMode, difficulty) {
  if (!gameMode.spawnBombs) return 'none';
  if (difficulty.id === 'hard') return 'instant';
  return gameMode.bombOnSlice;
}
