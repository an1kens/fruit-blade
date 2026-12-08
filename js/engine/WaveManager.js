import { CONFIG } from '../config.js';
import { getDifficulty } from '../config/Difficulty.js';
import { getGameMode } from '../config/GameModes.js';
import { Fruit } from '../entities/Fruit.js';
import { Bomb } from '../entities/Bomb.js';
import { PowerUpBanana } from '../entities/PowerUpBanana.js';
import { getRandomFruitType } from '../entities/FruitTypes.js';

/**
 * Spawns fruit in volleys: a handful thrown together, a short gap, then the
 * next volley.
 *
 * - Classic: each wave is a set of volleys. The next wave starts only after
 *   every fruit of this one has been sliced or dropped, then a short pause.
 * - Arcade / Zen: volleys run non-stop and get bigger and quicker over the
 *   round (Arcade ramps across its 60 seconds).
 *
 * Speed-ups make fruit fly faster along the same arc (a time scale), so they
 * always stay on screen however late the wave.
 */
export class WaveManager {
  constructor(physics) {
    this.physics = physics;
    this.difficulty = getDifficulty();
    this.gameMode = getGameMode();
    this.onWaveStart = null;
    this.reset();
  }

  rollBasketInterval() {
    const { minWavesBetween, maxWavesBetween } = CONFIG.baskets;
    return minWavesBetween + Math.floor(Math.random() * (maxWavesBetween - minWavesBetween + 1));
  }

  setDifficulty(difficulty) {
    this.difficulty = difficulty;
    this.refreshLaunchOptions();
  }

  setGameMode(gameMode) {
    this.gameMode = gameMode;
    this.refreshLaunchOptions();
  }

  refreshLaunchOptions() {
    const d = this.difficulty;
    const m = this.gameMode;
    this.physics.setLaunchOptions({
      spawnSpread: m.spawnSpread ?? d.spawnSpread,
      minRiseRatio: m.minRiseRatio ?? d.minRiseRatio,
      minHorizontalSpeed: m.minHorizontalSpeed ?? d.minHorizontalSpeed,
      maxHorizontalDrift: m.maxHorizontalDrift ?? d.maxHorizontalDrift,
      angleUpRight: m.angleUpRight ?? d.angleUpRight,
      angleUpLeft: m.angleUpLeft ?? d.angleUpLeft,
    });
  }

  reset() {
    this.wave = 1;
    this.entities = [];
    this.gameElapsed = 0;
    // Fruit still to throw this wave (Classic) and the throws in progress
    this.waveFruitLeft = 0;
    this.volleyTimer = CONFIG.waves.firstVolleyDelayMs;
    this.throwQueue = [];
    this.inWaveBreak = false;
    this.waveBreakTimer = 0;
    this.waveStarted = false;
    this.wavesSinceBasket = 0;
    this.nextBasketWave = this.rollBasketInterval();
    this.frenzySpawnRemaining = 0;
    this.frenzySpawnTimer = 0;
  }

  getActiveCount() {
    return this.entities.filter((e) => e.alive && !e.sliced).length;
  }

  getMaxEntities() {
    return this.gameMode.maxActiveEntities || CONFIG.gameplay.maxActiveEntities;
  }

  /** 0 → 1 over the round, for timed modes; by wave for Classic. */
  getIntensity() {
    if (this.gameMode.hasTimer) {
      return Math.min(1, this.gameElapsed / (this.gameMode.timerSeconds || 60));
    }
    return Math.min(1, (this.wave - 1) / (CONFIG.waves.wavesToFullIntensity || 12));
  }

  getSpeedMultiplier() {
    const d = this.difficulty;
    const ramp = this.gameMode.hasTimer
      ? this.getIntensity() * (d.speedMultiplierMax - d.speedMultiplierBase)
      : (this.wave - 1) * d.speedMultiplierPerWave;
    return Math.min(d.speedMultiplierMax, d.speedMultiplierBase + ramp) *
      (this.gameMode.speedMult || 1);
  }

  /** How many fruit can fly together in one volley right now. */
  getVolleySize() {
    const d = this.difficulty;
    const t = this.getIntensity();
    const max = Math.round(d.volleyMin + (d.volleyMax - d.volleyMin) * t);
    const min = Math.max(1, max - 2);
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  getVolleyGapMs() {
    const d = this.difficulty;
    const t = this.getIntensity();
    const gap = d.volleyGapMs - (d.volleyGapMs - d.minVolleyGapMs) * t;
    return gap * (this.gameMode.volleyGapMult || 1) * (0.85 + Math.random() * 0.3);
  }

  getBombChance() {
    if (!this.gameMode.spawnBombs) return 0;
    // No bombs at the very start, so a new player can learn the swipe first
    const graceOver = this.gameMode.waveBreaks
      ? this.wave > 1
      : this.gameElapsed > (CONFIG.waves.bombGraceSeconds || 8);
    if (!graceOver) return 0;
    const t = this.getIntensity();
    return this.difficulty.bombChanceBase +
      (this.difficulty.bombChanceMax - this.difficulty.bombChanceBase) * t;
  }

  getFruitsPerWave() {
    return Math.min(
      this.difficulty.maxFruitsPerWave,
      this.difficulty.baseFruitsPerWave + Math.floor((this.wave - 1) * 1.2)
    );
  }

  queueFrenzyBurst() {
    const { frenzyBurstMin, frenzyBurstMax } = CONFIG.powerUps;
    this.frenzySpawnRemaining =
      frenzyBurstMin + Math.floor(Math.random() * (frenzyBurstMax - frenzyBurstMin + 1));
    this.frenzySpawnTimer = 0;
  }

  updateFrenzyBurst(dt, canvasWidth, canvasHeight) {
    if (this.frenzySpawnRemaining <= 0) return;
    this.frenzySpawnTimer -= dt * 1000;
    if (this.frenzySpawnTimer > 0) return;
    this.frenzySpawnTimer = CONFIG.powerUps.frenzyBurstIntervalMs;
    const entity = this.spawnEntity(canvasWidth, canvasHeight, { forceFruit: true });
    if (entity) {
      this.entities.push(entity);
      this.frenzySpawnRemaining--;
    }
  }

  /** Queue one volley: a few throws a split second apart. */
  queueVolley(size, { basket = false } = {}) {
    const stagger = CONFIG.waves.volleyStaggerMs;
    // At most one bomb per volley, and never a volley that is only a bomb
    let bombSlot = -1;
    if (!basket && size >= 2 && Math.random() < this.getBombChance() * size) {
      bombSlot = Math.floor(Math.random() * size);
    } else if (!basket && size === 1 && this.wave > 2 && Math.random() < this.getBombChance() * 0.5) {
      bombSlot = 0;
    }
    for (let i = 0; i < size; i++) {
      this.throwQueue.push({
        delay: i * (stagger[0] + Math.random() * (stagger[1] - stagger[0])),
        bomb: i === bombSlot,
      });
    }
  }

  startWave() {
    this.waveStarted = true;
    this.waveFruitLeft = this.getFruitsPerWave();
    this.volleyTimer = 0;
    this.onWaveStart?.(this.wave);
  }

  update(dt, canvasWidth, canvasHeight) {
    this.gameElapsed += dt;
    const ms = dt * 1000;

    this.updateFrenzyBurst(dt, canvasWidth, canvasHeight);
    this.updateThrows(ms, canvasWidth, canvasHeight);

    if (this.gameMode.waveBreaks) {
      this.updateClassic(ms);
    } else {
      this.updateContinuous(ms);
    }
  }

  updateClassic(ms) {
    if (this.inWaveBreak) {
      this.waveBreakTimer -= ms;
      if (this.waveBreakTimer <= 0) {
        this.inWaveBreak = false;
        this.wave++;
        this.startWave();
      }
      return;
    }

    if (!this.waveStarted) {
      this.volleyTimer -= ms;
      if (this.volleyTimer <= 0) this.startWave();
      return;
    }

    if (this.waveFruitLeft > 0) {
      this.volleyTimer -= ms;
      if (this.volleyTimer <= 0) {
        const size = Math.min(this.waveFruitLeft, this.getVolleySize());
        this.queueVolley(size);
        this.waveFruitLeft -= size;
        this.volleyTimer = this.getVolleyGapMs();
      }
      return;
    }

    // Everything thrown: wait until the screen is clear, then take a breath
    if (this.throwQueue.length === 0 && this.getActiveCount() === 0) {
      this.inWaveBreak = true;
      this.waveBreakTimer = this.difficulty.waveBreakMs;
      this.maybeQueueBasket();
    }
  }

  updateContinuous(ms) {
    const prevWave = this.wave;
    this.wave = 1 + Math.floor(this.gameElapsed / (CONFIG.waves.continuousWaveSeconds || 15));
    if (this.wave > prevWave) {
      this.onWaveStart?.(this.wave);
      this.maybeQueueBasket();
    }

    this.volleyTimer -= ms;
    if (this.volleyTimer <= 0 && this.throwQueue.length === 0) {
      this.queueVolley(this.getVolleySize());
      this.volleyTimer = this.getVolleyGapMs();
    }
  }

  maybeQueueBasket() {
    if (!this.gameMode.spawnBaskets) return;
    this.wavesSinceBasket++;
    if (this.wavesSinceBasket >= this.nextBasketWave) {
      this.wavesSinceBasket = 0;
      this.nextBasketWave = this.rollBasketInterval();
      const { minFruits, maxFruits } = CONFIG.baskets;
      this.queueVolley(minFruits + Math.floor(Math.random() * (maxFruits - minFruits + 1)), { basket: true });
    }
  }

  updateThrows(ms, canvasWidth, canvasHeight) {
    for (const t of this.throwQueue) t.delay -= ms;
    while (
      this.throwQueue.length > 0 &&
      this.throwQueue[0].delay <= 0 &&
      this.getActiveCount() < this.getMaxEntities()
    ) {
      const t = this.throwQueue.shift();
      const entity = this.spawnEntity(canvasWidth, canvasHeight, { bomb: t.bomb });
      if (entity) this.entities.push(entity);
    }
  }

  spawnEntity(canvasWidth, canvasHeight, options = {}) {
    const launch = this.physics.randomLaunchParams(canvasWidth, canvasHeight);
    const timeScale = this.getSpeedMultiplier();

    let entity;
    if (options.bomb) {
      entity = new Bomb(launch);
    } else if (
      !options.forceFruit &&
      this.gameMode.powerUpChance > 0 &&
      Math.random() < this.gameMode.powerUpChance
    ) {
      entity = new PowerUpBanana(PowerUpBanana.randomType(), launch);
    } else {
      entity = new Fruit(getRandomFruitType(), launch);
    }
    entity.timeScale = timeScale;
    return entity;
  }

  // Kept for callers: throws already respect the entity cap
  onEntityRemoved() {}

  getActiveFruits() {
    return this.entities.filter((e) => e.alive && !e.sliced);
  }

  removeDead() {
    this.entities = this.entities.filter((e) => e.alive && !e.sliced);
  }
}
