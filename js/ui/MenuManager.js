import { getFruitDef } from '../entities/FruitTypes.js';
import { CONFIG } from '../config.js';

let menuId = 1;

const MODE_CYCLE = ['classic', 'arcade', 'zen'];
const DIFF_CYCLE = ['easy', 'medium', 'hard'];

/**
 * Sliceable menu fruit.
 */
export class MenuFruit {
  constructor(config) {
    this.id = menuId++;
    this.type = config.type;
    this.label = config.label;
    this.sublabel = config.sublabel || '';
    this.action = config.action;
    this.actionValue = config.actionValue;
    this.def = getFruitDef(config.type);
    this.radius = config.radius || this.def.radius;
    this.baseX = config.x;
    this.baseY = config.y;
    this.x = config.x;
    this.y = config.y;
    this.rotation = Math.random() * Math.PI * 2;
    this.bobPhase = Math.random() * Math.PI * 2;
    this.bobAmp = config.bobAmp || 6;
    this.alive = true;
    this.sliced = false;
    this.selected = false;
    this.respawnAt = 0;
    this.group = config.group;
    this.panel = config.panel || null;
    this.compact = config.compact === true;
    this.keyboardFocus = false;
    this.selectionPulse = 0;
    // Where the label sits: 'below' (default), 'left' or 'right' of the fruit
    this.labelSide = config.labelSide || 'below';
    this.hero = config.hero === true;
  }
}

/**
 * Sliceable menu steps:
 *   main         — mode + difficulty + play + leaderboard chip
 *   leaderboard  — high scores + cycling filter pills + back
 *   stats        — lifetime stats + blade skins
 */
export class MenuManager {
  /** Menu fruits are larger than gameplay — scale radii outside matches. */
  static SIZE_SCALE = 1.32;
  static SELECT_ACTIONS = new Set(['mode', 'difficulty', 'lb-cycle-mode', 'lb-cycle-diff']);

  constructor() {
    this.fruits = [];
    this.panels = [];
    this.step = 'main';
    this.layoutWidth = 0;
    this.layoutHeight = 0;
    this.layoutMeta = {};
    this.leaderboardEntries = [];
    this.leaderboardFilterMode = null;
    this.leaderboardFilterDifficulty = null;
    this.statsLines = [];
    this.keyboardIndex = 0;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  }

  setStatsLines(lines) {
    this.statsLines = lines || [];
  }

  setStep(step) {
    this.step = step;
    this.keyboardIndex = 0;
  }

  getStep() {
    return this.step;
  }

  menuRadius(base) {
    return Math.round(base * MenuManager.SIZE_SCALE);
  }

  buildLayout(width, height, step = this.step, options = {}) {
    this.step = step;
    this.layoutWidth = width;
    this.layoutHeight = height;
    this.fruits = [];
    this.panels = [];
    this.layoutMeta = { step, compact: height < 720 };

    if (step === 'main') {
      this.buildMainLayout(width, height, options);
    } else if (step === 'leaderboard') {
      this.buildLeaderboardLayout(width, height);
    } else if (step === 'stats') {
      this.buildStatsLayout(width, height);
    }
  }

  setLeaderboardEntries(entries) {
    this.leaderboardEntries = entries;
  }

  formatFilterLabel(value, fallback) {
    const id = value || fallback;
    return id.charAt(0).toUpperCase() + id.slice(1);
  }

  updateLeaderboardInPlace(entries, mode, difficulty) {
    this.leaderboardEntries = entries;
    this.leaderboardFilterMode = mode;
    this.leaderboardFilterDifficulty = difficulty;

    const modeLabel = this.formatFilterLabel(mode, 'classic');
    const diffLabel = this.formatFilterLabel(difficulty, 'medium');

    const scoresPanel = this.panels.find((p) => p.id === 'scores-panel');
    if (scoresPanel) {
      const maxRows = scoresPanel.maxRows || entries.length;
      scoresPanel.entries = entries.slice(0, maxRows);
      scoresPanel.filterMode = mode;
      scoresPanel.filterDifficulty = difficulty;
    }

    const filterPanel = this.panels.find((p) => p.id === 'filter-panel');
    if (filterPanel?.pills) {
      filterPanel.pills[0].value = modeLabel;
      filterPanel.pills[1].value = diffLabel;
    }

    for (const fruit of this.fruits) {
      if (fruit.action === 'lb-cycle-mode') fruit.label = modeLabel;
      if (fruit.action === 'lb-cycle-diff') fruit.label = diffLabel;
    }
  }

  setLeaderboardFilter(mode, difficulty) {
    this.leaderboardFilterMode = mode;
    this.leaderboardFilterDifficulty = difficulty;
  }

  getLeaderboardFilter() {
    return {
      mode: this.leaderboardFilterMode,
      difficulty: this.leaderboardFilterDifficulty,
    };
  }

  cycleFilter(which) {
    if (which === 'mode') {
      const idx = MODE_CYCLE.indexOf(this.leaderboardFilterMode);
      const next = MODE_CYCLE[(idx + 1) % MODE_CYCLE.length];
      this.leaderboardFilterMode = next;
      return next;
    }
    const idx = DIFF_CYCLE.indexOf(this.leaderboardFilterDifficulty);
    const next = DIFF_CYCLE[(idx + 1) % DIFF_CYCLE.length];
    this.leaderboardFilterDifficulty = next;
    return next;
  }

  /**
   * Main menu: one big PLAY fruit in the middle, with Mode on the left and
   * Difficulty on the right (stacked vertically, labels on the outside).
   * Narrow / portrait screens stack everything instead.
   */
  buildMainLayout(width, height, options = {}) {
    const showCalibration = options.showCalibration ?? false;
    const cx = width * 0.5;
    const compact = height < 640 || width < 420;
    const titleY = compact ? 40 : 54;
    const headerBottom = titleY + (compact ? 44 : 58);
    const bottomReserve = compact ? 40 : 52; // tracking badge + daily goal
    const top = headerBottom;
    const bottom = height - bottomReserve;
    const availH = Math.max(200, bottom - top);
    const wide = width >= 720 && width / height > 1.15;

    const modes = [
      { type: 'apple', label: 'Classic', sublabel: 'Waves · lives', value: 'classic' },
      { type: 'kiwi', label: 'Arcade', sublabel: '60 seconds', value: 'arcade' },
      { type: 'peach', label: 'Zen', sublabel: '90s · no bombs', value: 'zen' },
    ];
    const diffs = [
      { type: 'strawberry', label: 'Easy', sublabel: '5 lives', value: 'easy' },
      { type: 'mango', label: 'Medium', sublabel: '3 lives', value: 'medium' },
      { type: 'watermelon', label: 'Hard', sublabel: 'Bombs end it', value: 'hard' },
    ];

    const columns = [];
    let play;
    let scores;

    if (wide) {
      const playR = Math.round(Math.max(40, Math.min(availH * 0.2, width * 0.075, 92)));
      const optR = Math.round(Math.max(26, Math.min(availH * 0.075, 38)));
      const scoresR = Math.round(optR * 0.8);

      // Centre column: PLAY + its label, then Scores below
      // PLAY + its two text lines (label sits ~r+38 below centre, sub +20)
      const playBlock = playR * 2 + 74;
      const scoresBlock = scoresR * 2 + 34;
      const gap = Math.max(12, Math.min(28, availH * 0.04));
      const centerTop = top + Math.max(0, (availH - playBlock - gap - scoresBlock) / 2);
      play = { x: cx, y: centerTop + playR + 6, r: playR };
      scores = { x: cx, y: centerTop + playBlock + gap + scoresR, r: scoresR };

      // Side columns: 3 options each, centred on PLAY
      const headerH = 26;
      const rowGap = Math.min((availH - headerH) / 3, optR * 2 + 40);
      const colOffset = Math.min(width * 0.27, playR + optR + 190);
      const firstY = top + headerH + Math.max(optR + 8, (availH - headerH - rowGap * 3) / 2 + rowGap / 2);

      const addColumn = (items, group, x, side, header) => {
        columns.push({ x, y: firstY - optR - 22, text: header, align: side === 'left' ? 'right' : 'left', fruitX: x });
        items.forEach((it, i) => {
          this.fruits.push(new MenuFruit({
            ...it,
            action: group,
            actionValue: it.value,
            x,
            y: firstY + i * rowGap,
            group,
            radius: optR,
            bobAmp: 3,
            labelSide: side,
          }));
        });
      };
      addColumn(modes, 'mode', cx - colOffset, 'left', 'MODE');
      addColumn(diffs, 'difficulty', cx + colOffset, 'right', 'DIFFICULTY');
    } else {
      // Stacked: PLAY, then a row of modes, a row of difficulties, Scores
      const playR = Math.round(Math.max(48, Math.min(availH * 0.13, width * 0.16, 80)));
      const optR = Math.round(Math.max(22, Math.min(width * 0.075, availH * 0.055, 34)));
      const rowBlock = optR * 2 + 56;
      const playBlock = playR * 2 + 50;
      const scoresR = Math.round(optR * 0.8);
      const scoresBlock = scoresR * 2 + 36;
      const total = playBlock + rowBlock * 2 + scoresBlock;
      const gap = Math.max(4, (availH - total) / 4);
      let y = top + gap;
      play = { x: cx, y: y + playR + 4, r: playR };
      y += playBlock + gap;
      const spread = Math.min(width * 0.3, optR * 2 + 70);

      const addRow = (items, group, header) => {
        const rowY = y + 22 + optR;
        columns.push({ x: cx, y: y + 10, text: header, align: 'center' });
        items.forEach((it, i) => {
          this.fruits.push(new MenuFruit({
            ...it,
            action: group,
            actionValue: it.value,
            x: cx + (i - 1) * spread,
            y: rowY,
            group,
            radius: optR,
            bobAmp: 2,
            compact: true,
          }));
        });
        y += rowBlock + gap;
      };
      addRow(modes, 'mode', 'MODE');
      addRow(diffs, 'difficulty', 'DIFFICULTY');
      scores = { x: cx, y: y + scoresR, r: scoresR };
    }

    this.fruits.push(
      new MenuFruit({
        type: 'orange',
        label: 'PLAY',
        sublabel: 'Slice to start',
        action: 'play',
        actionValue: null,
        x: play.x,
        y: play.y,
        group: 'nav',
        radius: play.r,
        bobAmp: 5,
        hero: true,
      }),
      new MenuFruit({
        type: 'pineapple',
        label: 'Scores',
        sublabel: '',
        action: 'leaderboard',
        actionValue: null,
        x: scores.x,
        y: scores.y,
        group: 'nav',
        radius: scores.r,
        bobAmp: 2,
        compact: true,
      })
    );

    this.layoutMeta = {
      showCalibration,
      titleY,
      headerBottom,
      compact,
      wide,
      columns,
      play,
    };
  }

  chipFootprint(radius, bobAmp = 0, sublabel = false) {
    const label = 18;
    const sub = sublabel ? 16 : 0;
    const ring = 10;
    return radius * 2 + bobAmp * 2 + ring + label + sub;
  }

  /**
   * High scores: a centred list, and one row of controls under it
   * (cycle mode, cycle difficulty, back). Fruit labels say what each does.
   */
  buildLeaderboardLayout(width, height) {
    const cx = width * 0.5;
    const compact = height < 640;
    const listW = Math.min(620, width - Math.max(32, width * 0.08));
    const listX = cx - listW / 2;
    const top = compact ? 78 : 96;
    const bottomReserve = compact ? 40 : 52;

    const r = Math.round(compact ? 28 : 34);
    const controlsY = height - bottomReserve - r - 44;
    const lineH = compact ? 34 : 40;
    const listMaxH = controlsY - r - 28 - top;
    const maxRows = Math.max(3, Math.min(10, Math.floor((listMaxH - 48) / lineH)));
    const entries = this.leaderboardEntries.slice(0, maxRows);
    const listH = Math.max(140, 48 + Math.max(entries.length, 2) * lineH);

    this.layoutMeta = { step: 'leaderboard', compact };

    this.panels.push({
      id: 'scores-panel',
      x: listX,
      y: top,
      w: listW,
      h: Math.min(listH, listMaxH),
      label: 'TOP SCORES',
      entries,
      maxRows,
      filterMode: this.leaderboardFilterMode,
      filterDifficulty: this.leaderboardFilterDifficulty,
      lineH,
    });

    const modeLabel = this.formatFilterLabel(this.leaderboardFilterMode, 'classic');
    const diffLabel = this.formatFilterLabel(this.leaderboardFilterDifficulty, 'medium');
    const spread = Math.min(width * 0.26, 170);

    this.fruits.push(
      new MenuFruit({
        type: 'kiwi',
        label: modeLabel,
        sublabel: 'Slice: next mode',
        action: 'lb-cycle-mode',
        actionValue: null,
        x: cx - spread,
        y: controlsY,
        group: 'lb-cycle',
        radius: r,
        bobAmp: 2,
        compact: true,
      }),
      new MenuFruit({
        type: 'mango',
        label: diffLabel,
        sublabel: 'Slice: next difficulty',
        action: 'lb-cycle-diff',
        actionValue: null,
        x: cx,
        y: controlsY,
        group: 'lb-cycle',
        radius: r,
        bobAmp: 2,
        compact: true,
      }),
      new MenuFruit({
        type: 'coconut',
        label: 'Back',
        sublabel: 'Main menu',
        action: 'back',
        actionValue: 'main',
        x: cx + spread,
        y: controlsY,
        group: 'nav',
        radius: r,
        bobAmp: 2,
        compact: true,
      })
    );
  }

  buildStatsLayout(width, height) {
    const cx = width * 0.5;
    const marginX = Math.max(16, width * 0.06);
    const panelW = width - marginX * 2;
    const headerReserve = Math.min(100, height * 0.13);

    const backRadius = this.menuRadius(36);
    const backFoot = this.chipFootprint(backRadius, 4, true);
    const backY = height - Math.max(16, height * 0.04) - backFoot / 2;

    this.panels.push({
      id: 'stats-panel',
      x: marginX,
      y: headerReserve + 8,
      w: panelW,
      h: Math.max(180, backY - headerReserve - 40),
      label: 'YOUR STATS',
      statsLines: this.statsLines,
    });

    this.fruits.push(
      new MenuFruit({
        type: 'coconut',
        label: 'Back',
        sublabel: 'Main menu',
        action: 'back',
        actionValue: 'main',
        x: cx,
        y: backY,
        group: 'nav',
        radius: backRadius,
        bobAmp: 4,
        compact: true,
      })
    );

    const skins = CONFIG.retention?.bladeSkins || [];
    const totalFruits = parseInt(this.statsLines[0]?.match(/\d+/)?.[0] || '0', 10);
    const unlocked = skins.filter((s) => totalFruits >= s.unlockAt);
    if (unlocked.length > 1) {
      const skinRadius = this.menuRadius(30);
      const skinSpread = Math.min(width * 0.18, 100);
      const skinY = backY - backFoot / 2 - 50;
      unlocked.forEach((skin, i, arr) => {
        const offset = (i - (arr.length - 1) / 2) * skinSpread;
        this.fruits.push(
          new MenuFruit({
            type: 'mango',
            label: skin.label,
            sublabel: 'Blade skin',
            action: 'blade-skin',
            actionValue: skin.id,
            x: cx + offset,
            y: skinY,
            group: 'skin',
            radius: skinRadius,
            bobAmp: 3,
            compact: true,
          })
        );
      });
    }
  }

  update(dt, now) {
    for (const fruit of this.fruits) {
      if (!fruit.alive && fruit.respawnAt && now >= fruit.respawnAt) {
        fruit.alive = true;
        fruit.sliced = false;
        fruit.x = fruit.baseX;
        fruit.y = fruit.baseY;
        fruit.respawnAt = 0;
      }

      if (!fruit.alive) continue;

      if (!this.reducedMotion) {
        fruit.bobPhase += dt * 2.2;
        fruit.y = fruit.baseY + Math.sin(fruit.bobPhase) * fruit.bobAmp;
      } else {
        fruit.y = fruit.baseY;
      }
      fruit.rotation += this.reducedMotion ? dt * 0.15 : dt * 0.6;
    }
  }

  setSelected(mode, difficulty, bladeSkin = null) {
    if (bladeSkin) this.activeBladeSkin = bladeSkin;
    for (const fruit of this.fruits) {
      if (fruit.action === 'difficulty') {
        fruit.selected = fruit.actionValue === difficulty;
      } else if (fruit.action === 'mode') {
        fruit.selected = fruit.actionValue === mode;
      } else if (fruit.action === 'lb-cycle-mode') {
        fruit.selected = true;
        fruit.label = (this.leaderboardFilterMode || mode).charAt(0).toUpperCase()
          + (this.leaderboardFilterMode || mode).slice(1);
      } else if (fruit.action === 'lb-cycle-diff') {
        fruit.selected = true;
        fruit.label = (this.leaderboardFilterDifficulty || difficulty).charAt(0).toUpperCase()
          + (this.leaderboardFilterDifficulty || difficulty).slice(1);
      } else if (fruit.action === 'blade-skin') {
        fruit.selected = fruit.actionValue === this.activeBladeSkin;
      } else {
        fruit.selected = false;
      }
    }
    this.updateKeyboardFocus();
  }

  getActiveFruits() {
    return this.fruits.filter((f) => f.alive && !f.sliced);
  }

  getPanels() {
    return this.panels;
  }

  markSliced(fruit, now, respawnDelayMs = 700) {
    fruit.sliced = true;
    fruit.alive = false;
    fruit.respawnAt = respawnDelayMs > 0 ? now + respawnDelayMs : 0;
  }

  pulseSelection(fruit, durationMs = 450) {
    fruit.selectionPulse = performance.now() + durationMs;
  }

  isSelectAction(action) {
    return MenuManager.SELECT_ACTIONS.has(action);
  }

  updateKeyboardFocus() {
    const active = this.getActiveFruits();
    for (const f of this.fruits) f.keyboardFocus = false;
    // Only show a focus ring once the arrow keys have been used
    if (this.keyboardActive && active.length) {
      this.keyboardIndex = Math.min(this.keyboardIndex, active.length - 1);
      active[this.keyboardIndex].keyboardFocus = true;
    }
  }

  moveKeyboardFocus(delta) {
    const active = this.getActiveFruits();
    if (!active.length) return null;
    this.keyboardActive = true;
    this.keyboardIndex = (this.keyboardIndex + delta + active.length) % active.length;
    this.updateKeyboardFocus();
    return active[this.keyboardIndex];
  }

  getKeyboardFocused() {
    return this.getActiveFruits().find((f) => f.keyboardFocus) || null;
  }
}
