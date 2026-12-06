import { CONFIG } from '../config.js';

// Local calendar date (YYYY-MM-DD). toISOString() would use UTC, so the
// "daily" challenge would roll over at e.g. 5:30am in India.
function dateKey(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function todayKey() {
  return dateKey(new Date());
}

/**
 * Local daily challenge — one goal per mode per calendar day.
 */
export class DailyChallengeStore {
  constructor(key = CONFIG.storage.dailyChallengeKey) {
    this.key = key;
    this._cache = null; // load() runs every frame on the menu; avoid re-parsing storage
  }

  load() {
    const today = todayKey();
    if (this._cache?.date === today) return this._cache;

    let data = null;
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) data = JSON.parse(raw);
    } catch { /* corrupt or unavailable storage — start fresh */ }

    if (!data || data.date !== today) {
      // Pick today's challenge ONCE and save it, so it doesn't re-roll on
      // every read (it used to change every frame until a game ended).
      data = this.fresh();
      this.save(data);
    }
    this._cache = data;
    return data;
  }

  save(data) {
    this._cache = data;
    try {
      localStorage.setItem(this.key, JSON.stringify(data));
    } catch { /* storage unavailable */ }
  }

  fresh() {
    const goals = CONFIG.retention?.dailyGoals || { arcade: 30, classic: 20, zen: 40 };
    const modes = Object.keys(goals);
    const mode = modes[Math.floor(Math.random() * modes.length)];
    return {
      date: todayKey(),
      mode,
      goal: goals[mode],
      progress: 0,
      completed: false,
      streak: this.loadStreak(),
    };
  }

  loadStreak() {
    try {
      const raw = localStorage.getItem(`${this.key}_streak`);
      if (!raw) return 0;
      const { date, count } = JSON.parse(raw);
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yKey = dateKey(yesterday);
      if (date === todayKey()) return count;
      if (date === yKey) return count;
      return 0;
    } catch {
      return 0;
    }
  }

  saveStreak(count) {
    localStorage.setItem(`${this.key}_streak`, JSON.stringify({ date: todayKey(), count }));
  }

  addProgress(mode, fruitsSliced) {
    const data = { ...this.load() };

    if (data.mode === mode && !data.completed) {
      data.progress = Math.min(data.goal, data.progress + fruitsSliced);
      if (data.progress >= data.goal) {
        data.completed = true;
        data.streak = (data.streak || 0) + 1;
        this.saveStreak(data.streak);
      }
    }

    this.save(data);
    return data;
  }

  getLabel(data = this.load()) {
    const modeLabel = data.mode.charAt(0).toUpperCase() + data.mode.slice(1);
    return `${modeLabel}: ${data.progress}/${data.goal} fruits`;
  }
}
