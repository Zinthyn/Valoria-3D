import { QUESTS } from '../config/portfolioData.js';

const LEVEL_TITLES = [
  'Kilima Newcomer',
  'Valley Explorer',
  'Artisan Apprentice',
  'Guild Wayfarer',
  'Flow Champion',
  'Legendary Architect',
];

/**
 * ============================================================================
 *  V5 FULL RPG QUESTS, MISSIONS, XP & LEVELING ENGINE
 * ============================================================================
 *  Tracks 6 interconnected quests (Main Portfolio Tour + 5 Interactive Missions):
 *   - q_tour      : Meet all 5 Core Portfolio Villagers (Pip, Morel, Sable, Bramble, Sylva)
 *   - q_smith     : Mine 3 Gold/Flow Ore veins for Morel the Master Blacksmith
 *   - q_angler    : Catch 2 Fish from Whispering Brook Pier for Finn the Angler
 *   - q_wildlife  : Befriend (Pet) 4 of the 6 Unique Kilima Wild Animals
 *   - q_relics    : Discover all 5 Hidden Glowing Ancient Flow Relics
 *   - q_glider    : Soar across Kilima Village on your Glider for 4+ seconds for Clover
 */
export class QuestSystem {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.xp = 0;
    this.level = 1;
    this.activeQuestId = 'q_tour';

    // Map questId -> { progress: number, completed: boolean, trackedSet: Set }
    this.state = new Map();
    for (const q of QUESTS) {
      this.state.set(q.id, {
        progress: 0,
        completed: false,
        trackedSet: new Set(),
      });
    }
  }

  getLevelInfo() {
    const xpPerLevel = 200;
    const lvl = Math.min(LEVEL_TITLES.length, Math.floor(this.xp / xpPerLevel) + 1);
    const inLevelXp = this.xp % xpPerLevel;
    const pct = lvl >= LEVEL_TITLES.length ? 100 : Math.min(100, (inLevelXp / xpPerLevel) * 100);
    return {
      level: lvl,
      title: LEVEL_TITLES[lvl - 1] || LEVEL_TITLES[LEVEL_TITLES.length - 1],
      xp: this.xp,
      inLevelXp,
      nextLevelXp: xpPerLevel,
      pct,
    };
  }

  addXp(amount) {
    if (!amount) return;
    const prevLvl = this.getLevelInfo().level;
    this.xp += amount;
    const nextInfo = this.getLevelInfo();
    if (nextInfo.level > prevLvl) {
      this.cb.onLevelUp?.(nextInfo);
    }
    this.cb.onUpdate?.();
  }

  setActiveQuest(questId) {
    if (this.state.has(questId)) {
      this.activeQuestId = questId;
      this.cb.onUpdate?.();
    }
  }

  getActiveQuest() {
    const activeDef = QUESTS.find((q) => q.id === this.activeQuestId);
    const st = activeDef ? this.state.get(activeDef.id) : null;
    if (activeDef && st && !st.completed) return { def: activeDef, st };
    // Auto-pin first incomplete quest
    for (const q of QUESTS) {
      const s = this.state.get(q.id);
      if (!s.completed) {
        this.activeQuestId = q.id;
        return { def: q, st: s };
      }
    }
    return { def: QUESTS[0], st: this.state.get(QUESTS[0].id) };
  }

  getQuestSnapshots() {
    return QUESTS.map((def) => {
      const st = this.state.get(def.id);
      return {
        ...def,
        progress: st.progress,
        completed: st.completed,
        isPinned: this.activeQuestId === def.id,
      };
    });
  }

  getCompletedCount() {
    let c = 0;
    for (const st of this.state.values()) if (st.completed) c++;
    return c;
  }

  /**
   * Notify quest system of any gameplay event!
   * eventType: 'talk_npc' | 'mine_ore' | 'catch_fish' | 'pet_animal' | 'collect_relic' | 'glide_tick'
   */
  recordEvent(eventType, uniqueKey = null, amount = 1) {
    for (const q of QUESTS) {
      const st = this.state.get(q.id);
      if (st.completed || q.eventType !== eventType) continue;

      if (q.uniqueKeys) {
        if (!uniqueKey) continue;
        if (q.allowedKeys && !q.allowedKeys.includes(uniqueKey)) continue;
        if (st.trackedSet.has(uniqueKey)) continue;
        st.trackedSet.add(uniqueKey);
        st.progress = st.trackedSet.size;
      } else {
        st.progress = Math.min(q.goal, st.progress + amount);
      }

      if (st.progress >= q.goal) {
        st.progress = q.goal;
        st.completed = true;
        this.addXp(q.rewardXp);
        this.cb.onQuestComplete?.(q);
      } else if (eventType !== 'glide_tick') {
        this.cb.onQuestProgress?.(q, st.progress);
      }
      this.cb.onUpdate?.();
    }
  }

  serialize() {
    const quests = {};
    for (const [id, st] of this.state.entries()) {
      quests[id] = {
        progress: st.progress,
        completed: st.completed,
        tracked: Array.from(st.trackedSet),
      };
    }
    return { xp: this.xp, activeQuestId: this.activeQuestId, quests };
  }

  hydrate(data) {
    if (!data) return;
    if (typeof data.xp === 'number') this.xp = data.xp;
    if (data.activeQuestId && this.state.has(data.activeQuestId)) {
      this.activeQuestId = data.activeQuestId;
    }
    if (data.quests) {
      for (const [id, saved] of Object.entries(data.quests)) {
        const st = this.state.get(id);
        if (!st) continue;
        st.progress = saved.progress || 0;
        st.completed = Boolean(saved.completed);
        st.trackedSet = new Set(Array.isArray(saved.tracked) ? saved.tracked : []);
      }
    }
    this.cb.onUpdate?.();
  }
}
