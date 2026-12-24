import {
  SITE_INFO,
  CHARACTERS,
  WEATHER_PRESETS,
  PROJECTS,
  SKILLS,
  EXPERIENCE,
  ROOMS,
  HOTBAR_TOOLS,
  EMOTES,
} from '../config/portfolioData.js';

/**
 * V5 Complete RPG UI & HUD Controller:
 * - Dynamic Compass Strip (with Pinned Quest Marker!), Zone Banner & Cinematic Arrival Toast
 * - Player Level & XP Bar, Gold/Renown/Materials, Recruiter Quick Portfolio Strip
 * - Interactive Clock Dial + Live 5-Mode Weather Selector (V)
 * - Live RPG Quest Tracker + Full Quest & Mission Journal Modal (J) + Mission Complete Fanfare Banner
 * - Interactive Fishing Minigame Bar, 8-Slot Tool Hotbar, Radial Wheels (R/T) & Photo Mode (H)
 * - Tish-Style 7-Villager Dialogue HUD + Two-Page Open-Book Portfolio Tome
 * - Live Parchment Fast-Travel Map (showing Player + all 7 Villagers + all 6 Wild Animals!)
 * - 8-Avatar 3D Wardrobe (C) + Drag & Drop GLB Loader
 */
export class UIManager {
  constructor(callbacks) {
    this.cb = callbacks;

    this.state = {
      gold: 1250,
      renown: 420,
      materials: 0,
      activeSlot: 0,
      activeCharId: 'hero-mainman',
      weatherId: 'sunny',
      activeTomeTab: 'about',
      selectedProjectIdx: 0,
      dialogueNpc: null,
      dialogueChoices: [],
      tomeOpen: false,
      modalOpen: null,
      radialMode: null,
      photoMode: false,
      lastZoneId: null,
      questSnapshots: [],
    };

    this._typewriterTimer = null;
    this._arrivalTimer = null;
    this._questBannerTimer = null;
    this._mapPinBounds = [];

    this._cacheElements();
    this._buildHotbar();
    this._buildWardrobe();
    this._buildMapSidebar();
    this._bindEvents();
  }

  _cacheElements() {
    this.el = {
      loadingScreen: document.getElementById('loading-screen'),
      loadingBar: document.getElementById('loading-bar-fill'),
      loadingStatus: document.getElementById('loading-status'),
      enterBtn: document.getElementById('enter-world-btn'),
      quickTitleBtn: document.getElementById('quick-portfolio-title-btn'),
      hudRoot: document.getElementById('hud-root'),

      compassTrack: document.getElementById('compass-track'),
      zoneBanner: document.getElementById('zone-banner'),
      avatarChip: document.getElementById('hud-avatar-chip'),
      playerName: document.getElementById('hud-player-name'),
      levelBadge: document.getElementById('hud-level-badge'),
      focusText: document.getElementById('hud-focus-text'),
      focusFill: document.getElementById('hud-focus-fill'),
      gold: document.getElementById('hud-gold'),
      renown: document.getElementById('hud-renown'),
      materials: document.getElementById('hud-materials'),

      weatherWidget: document.getElementById('weather-widget'),
      weatherIcon: document.getElementById('weather-icon'),
      weatherName: document.getElementById('weather-name'),

      clockWidget: document.getElementById('clock-widget'),
      clockPointer: document.getElementById('clock-pointer'),
      clockTime: document.getElementById('clock-time'),
      clockPeriod: document.getElementById('clock-period'),

      questList: document.getElementById('quest-list'),
      questCount: document.getElementById('quest-progress-count'),
      questJournalGrid: document.getElementById('quest-journal-grid'),
      questJournalSummary: document.getElementById('quest-journal-summary'),

      questCompleteBanner: document.getElementById('quest-complete-banner'),
      qcEyebrow: document.getElementById('qc-eyebrow'),
      qcTitle: document.getElementById('qc-title'),
      qcReward: document.getElementById('qc-reward'),

      interactPrompt: document.getElementById('interact-prompt'),
      interactLabel: document.getElementById('interact-label'),
      gliderBadge: document.getElementById('glider-badge'),

      fishingHud: document.getElementById('fishing-hud'),
      fishingTitle: document.getElementById('fishing-title'),
      fishingCursor: document.getElementById('fishing-cursor'),
      fishingHint: document.getElementById('fishing-hint'),

      arrivalBanner: document.getElementById('zone-arrival-banner'),
      arrivalTitle: document.getElementById('arrival-title'),
      arrivalSub: document.getElementById('arrival-sub'),

      hotbarSlots: document.getElementById('hotbar-slots'),
      hotbarTip: document.getElementById('hotbar-tip'),
      toastContainer: document.getElementById('toast-container'),
      photoExitPill: document.getElementById('photo-exit-pill'),

      dialogueOverlay: document.getElementById('dialogue-overlay'),
      dlgIcon: document.getElementById('dlg-npc-icon'),
      dlgName: document.getElementById('dlg-npc-name'),
      dlgRole: document.getElementById('dlg-npc-role'),
      dlgFriendLvl: document.getElementById('dlg-friend-lvl'),
      dlgFriendFill: document.getElementById('dlg-friend-fill'),
      dlgText: document.getElementById('dlg-text'),
      dlgChoices: document.getElementById('dlg-choices'),

      tomeOverlay: document.getElementById('tome-overlay'),
      tomeTabs: document.getElementById('tome-tabs'),
      tomeLeft: document.getElementById('tome-left-page'),
      tomeRight: document.getElementById('tome-right-page'),
      tomeCloseBtn: document.getElementById('tome-close-btn'),

      mapCanvas: document.getElementById('map-canvas'),
      mapSidebar: document.getElementById('map-locations-list'),
      wardrobeGrid: document.getElementById('wardrobe-grid'),
      customModelInput: document.getElementById('custom-model-input'),

      radialOverlay: document.getElementById('radial-overlay'),
      radialWheel: document.getElementById('radial-wheel'),
      radialCenter: document.getElementById('radial-center'),
      dropOverlay: document.getElementById('drop-overlay'),
    };
    this.el.playerName.textContent = SITE_INFO.ownerName;
  }

  _bindEvents() {
    this.el.enterBtn.addEventListener('click', () => this.cb.onEnterWorld(false));
    this.el.quickTitleBtn.addEventListener('click', () => this.cb.onEnterWorld(true));
    this.el.clockWidget.addEventListener('click', () => this.cb.onCycleTime());
    this.el.weatherWidget.addEventListener('click', () => this.cb.onCycleWeather());
    this.el.avatarChip.addEventListener('click', () => this.openModal('wardrobe-modal'));

    document.querySelectorAll('.portfolio-quick-strip button').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onRequestSelfTome(btn.dataset.tome));
    });

    document.getElementById('btn-open-quests').addEventListener('click', () => this.openModal('quest-modal'));
    document.getElementById('btn-tracker-journal').addEventListener('click', () => this.openModal('quest-modal'));
    document.getElementById('btn-open-map').addEventListener('click', () => this.cb.onRequestMap());
    document.getElementById('btn-open-wardrobe').addEventListener('click', () => this.openModal('wardrobe-modal'));
    document.getElementById('btn-open-tome').addEventListener('click', () => this.cb.onRequestSelfTome());
    document.getElementById('btn-photo-mode').addEventListener('click', () => this.togglePhotoMode());
    document.getElementById('btn-open-help').addEventListener('click', () => this.openModal('help-modal'));
    document.getElementById('btn-toggle-audio').addEventListener('click', (e) => {
      const muted = this.cb.onToggleAudio();
      e.currentTarget.textContent = muted ? '🔇' : '🔊';
    });

    this.el.photoExitPill.addEventListener('click', () => this.togglePhotoMode(false));
    this.el.tomeCloseBtn.addEventListener('click', () => this.cb.onCloseTome());

    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => this.closeAllModals());
    });
    document.querySelectorAll('.palia-modal').forEach((mod) => {
      mod.addEventListener('click', (e) => {
        if (e.target === mod) this.closeAllModals();
      });
    });

    this.el.customModelInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) {
        this.cb.onUploadCustomModel(file);
        e.target.value = '';
      }
    });

    this.el.mapCanvas.addEventListener('click', (e) => this._handleMapCanvasClick(e));
    this.el.radialOverlay.addEventListener('click', (e) => {
      if (e.target === this.el.radialOverlay) this.closeRadial();
    });
  }

  /* --------------------------------------------------------------------------
   *  LOADING SCREEN
   * ------------------------------------------------------------------------*/
  setLoadingProgress(pct, statusText) {
    this.el.loadingBar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    if (statusText) this.el.loadingStatus.textContent = statusText;
  }

  showEnterButton() {
    this.el.loadingBar.style.width = '100%';
    this.el.loadingStatus.textContent = 'Valoria Village V6 HD is alive — 4K-ready PBR lighting, 6 unique villagers & 6 wild animals await!';
    this.el.enterBtn.classList.remove('hidden');
    this.el.quickTitleBtn.classList.remove('hidden');
  }

  hideLoadingScreen() {
    this.el.loadingScreen.classList.add('fade-out');
    setTimeout(() => this.el.loadingScreen.classList.add('hidden'), 520);
    this.el.hudRoot.classList.remove('hidden');
  }

  isBlockingGameplay() {
    return Boolean(
      !this.el.loadingScreen.classList.contains('hidden') ||
      this.state.dialogueNpc ||
      this.state.tomeOpen ||
      this.state.modalOpen ||
      this.state.radialMode
    );
  }

  /* --------------------------------------------------------------------------
   *  LEVEL / XP, QUEST TRACKER & FULL QUEST JOURNAL (J)
   * ------------------------------------------------------------------------*/
  updateLevelBar(levelInfo) {
    this.el.levelBadge.textContent = `Lv. ${levelInfo.level}`;
    this.el.levelBadge.title = levelInfo.title;
    this.el.focusText.textContent = `${levelInfo.inLevelXp} / ${levelInfo.nextLevelXp} XP`;
    this.el.focusFill.style.width = `${Math.max(4, levelInfo.pct)}%`;
  }

  renderQuests(snapshots, levelInfo) {
    this.state.questSnapshots = snapshots;
    const done = snapshots.filter((q) => q.completed).length;
    this.el.questCount.textContent = `${done} / ${snapshots.length}`;

    // Left HUD compact tracker
    this.el.questList.innerHTML = '';
    for (const q of snapshots) {
      const li = document.createElement('li');
      li.className = `${q.completed ? 'done' : ''} ${q.isPinned && !q.completed ? 'pinned' : ''}`;
      const progText = q.completed ? 'Done' : `${Math.floor(q.progress)}/${q.goal}`;
      li.innerHTML = `
        <span class="q-left">
          <span class="q-check">${q.completed ? '✓' : q.icon}</span>
          <span class="q-text">${q.title}</span>
        </span>
        <span class="q-prog">${progText}</span>
      `;
      li.title = `${q.description} (Click to pin & fast-travel to zone)`;
      li.addEventListener('click', () => {
        this.cb.onPinQuest?.(q.id);
        const room = ROOMS.find((r) => r.id === q.targetRoomId);
        if (room && !q.completed) this.cb.onFastTravel(room);
      });
      this.el.questList.appendChild(li);
    }

    // Full Quest Journal Modal Grid
    if (this.el.questJournalGrid) {
      this.el.questJournalSummary.textContent =
        `Rank: Lv. ${levelInfo.level} ${levelInfo.title} (${levelInfo.xp} Total XP) • ${done} of ${snapshots.length} Missions Completed!`;
      this.el.questJournalGrid.innerHTML = '';

      for (const q of snapshots) {
        const pct = Math.min(100, (q.progress / q.goal) * 100);
        const card = document.createElement('div');
        card.className = `qj-card ${q.completed ? 'completed' : ''} ${q.isPinned && !q.completed ? 'pinned' : ''}`;
        const room = ROOMS.find((r) => r.id === q.targetRoomId);
        card.innerHTML = `
          <div class="qj-top">
            <span class="qj-kind">${q.icon} ${q.kind} • ${q.giver}</span>
            <span class="qj-status">${q.completed ? '✓ Completed' : `${Math.floor(q.progress)} / ${q.goal}`}</span>
          </div>
          <div class="qj-title">${q.title}</div>
          <p class="qj-desc">${q.description}</p>
          <div class="qj-bar-bg"><div class="qj-bar-fill" style="width:${pct.toFixed(0)}%"></div></div>
          <div class="qj-foot">
            <span>Reward: +${q.rewardGold} Gold • +${q.rewardXp} XP</span>
            <div class="qj-actions">
              ${!q.completed ? `<button class="qj-btn" data-pin="${q.id}">${q.isPinned ? '★ Pinned' : 'Pin'}</button>` : ''}
              ${room ? `<button class="qj-btn" data-go="${room.id}">Go →</button>` : ''}
            </div>
          </div>
        `;
        card.querySelector('[data-pin]')?.addEventListener('click', () => this.cb.onPinQuest?.(q.id));
        card.querySelector('[data-go]')?.addEventListener('click', () => {
          this.closeAllModals();
          this.cb.onFastTravel(room);
        });
        this.el.questJournalGrid.appendChild(card);
      }
    }
  }

  showQuestFanfare(eyebrow, title, rewardText) {
    this.el.qcEyebrow.textContent = eyebrow;
    this.el.qcTitle.textContent = title;
    this.el.qcReward.textContent = rewardText;
    this.el.questCompleteBanner.classList.remove('hidden', 'animate');
    void this.el.questCompleteBanner.offsetWidth;
    this.el.questCompleteBanner.classList.add('animate');
    clearTimeout(this._questBannerTimer);
    this._questBannerTimer = setTimeout(() => this.el.questCompleteBanner.classList.add('hidden'), 3650);
  }

  /* --------------------------------------------------------------------------
   *  HOTBAR, WEATHER, CURRENCIES, COMPASS & CLOCK
   * ------------------------------------------------------------------------*/
  _buildHotbar() {
    this.el.hotbarSlots.innerHTML = '';
    HOTBAR_TOOLS.forEach((tool, idx) => {
      const btn = document.createElement('button');
      btn.className = `hotbar-slot ${idx === 0 ? 'active' : ''}`;
      btn.dataset.slot = idx;
      btn.title = `${tool.name} (${tool.key}) — ${tool.desc}`;
      btn.innerHTML = `
        <span class="slot-key">${tool.key}</span>
        <span class="slot-icon">${tool.icon}</span>
        <span class="slot-name">${tool.name}</span>
      `;
      btn.addEventListener('click', () => this.cb.onSelectSlot(idx));
      this.el.hotbarSlots.appendChild(btn);
    });
  }

  setActiveSlot(idx) {
    this.state.activeSlot = idx;
    this.el.hotbarSlots.querySelectorAll('.hotbar-slot').forEach((el, i) => {
      el.classList.toggle('active', i === idx);
    });
    const tool = HOTBAR_TOOLS[idx];
    if (tool) this.el.hotbarTip.textContent = `[${tool.key}] ${tool.name} — ${tool.desc}`;
  }

  setWeatherUI(weatherId) {
    this.state.weatherId = weatherId;
    const w = WEATHER_PRESETS.find((x) => x.id === weatherId) || WEATHER_PRESETS[0];
    this.el.weatherIcon.textContent = w.icon;
    this.el.weatherName.textContent = w.name;
  }

  setSavedStats({ gold, renown, materials }) {
    if (typeof gold === 'number') this.state.gold = gold;
    if (typeof renown === 'number') this.state.renown = renown;
    if (typeof materials === 'number') this.state.materials = materials;
    this.el.gold.textContent = this.state.gold.toLocaleString();
    this.el.renown.textContent = this.state.renown.toLocaleString();
    this.el.materials.textContent = this.state.materials.toLocaleString();
  }

  addRewards({ gold = 0, renown = 0, materials = 0 }) {
    this.state.gold += gold;
    this.state.renown += renown;
    this.state.materials += materials;
    this.el.gold.textContent = this.state.gold.toLocaleString();
    this.el.renown.textContent = this.state.renown.toLocaleString();
    this.el.materials.textContent = this.state.materials.toLocaleString();
    this.cb.onSaveProgress?.();
  }

  updateZone(zoneMeta) {
    this.el.zoneBanner.textContent = zoneMeta.name;
    if (zoneMeta.id !== this.state.lastZoneId) {
      const prev = this.state.lastZoneId;
      this.state.lastZoneId = zoneMeta.id;
      if (prev !== null) {
        this.el.arrivalTitle.textContent = zoneMeta.name;
        this.el.arrivalSub.textContent = zoneMeta.sub;
        this.el.arrivalBanner.classList.remove('hidden', 'animate');
        void this.el.arrivalBanner.offsetWidth;
        this.el.arrivalBanner.classList.add('animate');
        clearTimeout(this._arrivalTimer);
        this._arrivalTimer = setTimeout(() => this.el.arrivalBanner.classList.add('hidden'), 2800);
      }
    }
  }

  updateClock(timeInfo) {
    this.el.clockTime.textContent = timeInfo.formatted;
    this.el.clockPeriod.textContent = timeInfo.period;
    const deg = ((timeInfo.hours - 6) / 24) * 360;
    this.el.clockPointer.style.transform = `rotate(${deg}deg) translateY(-14px) rotate(${-deg}deg)`;
    const isNight = timeInfo.hours >= 19.5 || timeInfo.hours < 5.5;
    this.el.clockPointer.textContent = isNight ? '☾' : '☀';
  }

  updateCompass(cameraYaw, playerPos) {
    const fx = -Math.sin(cameraYaw);
    const fz = -Math.cos(cameraYaw);
    const headingDeg = ((Math.atan2(fx, -fz) * 180) / Math.PI + 360) % 360;

    const markers = [
      { label: 'N', deg: 0, kind: 'cardinal' },
      { label: 'NE', deg: 45, kind: 'sub' },
      { label: 'E', deg: 90, kind: 'cardinal' },
      { label: 'SE', deg: 135, kind: 'sub' },
      { label: 'S', deg: 180, kind: 'cardinal' },
      { label: 'SW', deg: 225, kind: 'sub' },
      { label: 'W', deg: 270, kind: 'cardinal' },
      { label: 'NW', deg: 315, kind: 'sub' },
    ];
    for (const r of ROOMS) {
      const dx = r.x - playerPos.x;
      const dz = r.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 5.0) continue;
      const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      markers.push({ label: r.icon, deg, kind: 'poi', dist: Math.round(dist) });
    }

    let html = '';
    const pxPerDeg = 2.6;
    for (const m of markers) {
      let diff = m.deg - headingDeg;
      while (diff > 180) diff -= 180;
      while (diff < -180) diff += 360;
      if (Math.abs(diff) > 68) continue;
      const xPct = 50 + (diff * pxPerDeg) / 3.4;
      if (m.kind === 'poi') {
        html += `<div class="compass-poi" style="left:${xPct.toFixed(1)}%">${m.label}<small>${m.dist}m</small></div>`;
      } else {
        html += `<div class="compass-mark ${m.kind}" style="left:${xPct.toFixed(1)}%">${m.label}</div>`;
      }
    }
    this.el.compassTrack.innerHTML = html;
  }

  updateInteractPrompt(labelText) {
    if (labelText && !this.isBlockingGameplay()) {
      this.el.interactLabel.textContent = labelText;
      this.el.interactPrompt.classList.remove('hidden');
    } else {
      this.el.interactPrompt.classList.add('hidden');
    }
  }

  updateFishingHUD(active, cursorPos = 0.5, biteReady = false) {
    this.el.fishingHud.classList.toggle('hidden', !active);
    if (!active) return;
    this.el.fishingCursor.style.left = `${(cursorPos * 100).toFixed(1)}%`;
    this.el.fishingTitle.textContent = biteReady
      ? '💦 SPLASH! A Fish Bit! Click or Press Space inside the Green Zone!'
      : '🎣 Bobber drifting in Whispering Brook...';
    this.el.fishingHint.textContent = biteReady
      ? 'Strike when the golden bar hits the emerald zone!'
      : 'Hold steady — wait for the splash... (Esc to cancel)';
  }

  setGliderActive(active) {
    this.el.gliderBadge.classList.toggle('hidden', !active);
  }

  /* --------------------------------------------------------------------------
   *  TISH-STYLE NPC DIALOGUE HUD
   * ------------------------------------------------------------------------*/
  openDialogue(npcObj) {
    this.closeAllModals();
    this.closeRadial();
    this.state.dialogueNpc = npcObj;
    const d = npcObj.data;
    this.el.dlgIcon.textContent = d.icon;
    this.el.dlgName.textContent = d.name;
    this.el.dlgRole.textContent = d.role;
    this._refreshFriendshipBar(npcObj);
    this._typeText(d.greeting);
    this._renderDialogueChoices(d.choices);
    this.el.dialogueOverlay.classList.remove('hidden');
    this.el.interactPrompt.classList.add('hidden');
  }

  _refreshFriendshipBar(npcObj) {
    this.el.dlgFriendLvl.textContent = npcObj.friendship;
    this.el.dlgFriendFill.style.width = `${Math.min(100, npcObj.friendshipXp)}%`;
  }

  _typeText(fullText) {
    clearInterval(this._typewriterTimer);
    this.el.dlgText.textContent = '';
    let i = 0;
    this._typewriterTimer = setInterval(() => {
      i += 2;
      this.el.dlgText.textContent = fullText.slice(0, i);
      if (i >= fullText.length) clearInterval(this._typewriterTimer);
    }, 15);
  }

  _renderDialogueChoices(choices) {
    this.state.dialogueChoices = choices;
    this.el.dlgChoices.innerHTML = '';
    choices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.className = `dlg-choice-btn ${choice.action === 'open_tome' ? 'primary' : ''}`;
      btn.innerHTML = `
        <span class="choice-num">${idx + 1}</span>
        <span class="choice-ico">${choice.icon || '💬'}</span>
        <span class="choice-label">${choice.label}</span>
      `;
      btn.addEventListener('click', () => this.selectDialogueChoice(idx));
      this.el.dlgChoices.appendChild(btn);
    });
  }

  selectDialogueChoice(idx) {
    const npcObj = this.state.dialogueNpc;
    const choice = this.state.dialogueChoices[idx];
    if (!npcObj || !choice) return;
    if (choice.action === 'open_tome') {
      this.el.dialogueOverlay.classList.add('hidden');
      this.cb.onOpenTomeFromDialogue(choice.tab || npcObj.data.tomeTab, npcObj);
    } else if (choice.action === 'reply') {
      this.cb.onPlayClick();
      this._typeText(choice.reply);
    } else if (choice.action === 'gift') {
      this._typeText(choice.reply);
      const updated = this.cb.onGiftNpc(npcObj);
      if (updated) this._refreshFriendshipBar(updated);
    } else if (choice.action === 'close') {
      this.cb.onCloseDialogue();
    }
  }

  closeDialogue() {
    clearInterval(this._typewriterTimer);
    this.state.dialogueNpc = null;
    this.state.dialogueChoices = [];
    this.el.dialogueOverlay.classList.add('hidden');
  }

  /* --------------------------------------------------------------------------
   *  TWO-PAGE OPEN-BOOK PORTFOLIO TOME HUD
   * ------------------------------------------------------------------------*/
  openTome(tabId = 'about') {
    this.closeAllModals();
    this.closeRadial();
    this.el.dialogueOverlay.classList.add('hidden');
    this.state.tomeOpen = true;
    this.state.activeTomeTab = tabId;
    this._renderTomeTabs();
    this._renderTomeSpread(tabId);
    this.el.tomeOverlay.classList.remove('hidden');
  }

  closeTome() {
    this.state.tomeOpen = false;
    this.el.tomeOverlay.classList.add('hidden');
  }

  _renderTomeTabs() {
    const tabs = [
      { id: 'about', label: '🐹 About' },
      { id: 'projects', label: '🎨 Projects' },
      { id: 'skills', label: '⚒️ Skills' },
      { id: 'experience', label: '🦦 Experience' },
      { id: 'contact', label: '🔮 Contact' },
    ];
    this.el.tomeTabs.innerHTML = '';
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.className = `tome-tab-btn ${this.state.activeTomeTab === t.id ? 'active' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.state.activeTomeTab = t.id;
        this.cb.onPageTurn();
        this._renderTomeTabs();
        this._renderTomeSpread(t.id);
      });
      this.el.tomeTabs.appendChild(btn);
    }
  }

  _renderTomeSpread(tabId) {
    if (tabId === 'about') {
      this.el.tomeLeft.innerHTML = `
        <div class="page-eyebrow">✦ VALORIA DEVELOPER DOSSIER</div>
        <h2 class="page-title">${SITE_INFO.ownerName}</h2>
        <p class="page-tagline">${SITE_INFO.tagline}</p>
        <div class="page-divider"></div>
        ${SITE_INFO.bioParagraphs.map((p) => `<p class="page-body">${p}</p>`).join('')}
        <div class="page-links-row">
          <a class="tome-link-btn primary" href="${SITE_INFO.websiteUrl}" target="_blank" rel="noopener">🌐 Visit zinthyn.github.io</a>
          <a class="tome-link-btn" href="${SITE_INFO.githubUrl}" target="_blank" rel="noopener">💻 GitHub Profile</a>
        </div>
      `;
      this.el.tomeRight.innerHTML = `
        <div class="page-eyebrow">✦ GUILD SUMMARY</div>
        <h3 class="page-subtitle">At a Glance</h3>
        <div class="highlights-grid">
          ${SITE_INFO.highlights
            .map((h) => `<div class="highlight-card"><span class="hl-label">${h.label}</span><span class="hl-val">${h.value}</span></div>`)
            .join('')}
        </div>
        <div class="page-divider"></div>
        <h3 class="page-subtitle">Fast Travel Across Valoria Village</h3>
        <div class="quick-rooms-list" id="tome-quick-rooms"></div>
      `;
      const container = this.el.tomeRight.querySelector('#tome-quick-rooms');
      ROOMS.slice(0, 5).forEach((room) => {
        const b = document.createElement('button');
        b.className = 'tome-room-jump';
        b.innerHTML = `<span>${room.icon} <b>${room.name}</b></span><small>Fast Travel →</small>`;
        b.addEventListener('click', () => {
          this.cb.onCloseTome();
          this.cb.onFastTravel(room);
        });
        container.appendChild(b);
      });
    } else if (tabId === 'projects') {
      const sel = PROJECTS[this.state.selectedProjectIdx] || PROJECTS[0];
      this.el.tomeLeft.innerHTML = `
        <div class="page-eyebrow">✦ SABLE'S GALLERY CATALOGUE</div>
        <h2 class="page-title">Featured Works</h2>
        <p class="page-muted">Select any project below to inspect its architecture, stack, and links.</p>
        <div class="project-list" id="tome-project-list"></div>
      `;
      const list = this.el.tomeLeft.querySelector('#tome-project-list');
      PROJECTS.forEach((p, idx) => {
        const item = document.createElement('button');
        item.className = `project-list-item ${idx === this.state.selectedProjectIdx ? 'active' : ''}`;
        item.innerHTML = `
          <div class="pli-top"><span class="pli-title">${p.title}</span><span class="pli-year">${p.year}</span></div>
          <div class="pli-meta"><span class="pli-badge" style="border-color:${p.accent}; color:${p.accent}">${p.category}</span><span class="pli-status">${p.status}</span></div>
        `;
        item.addEventListener('click', () => {
          this.state.selectedProjectIdx = idx;
          this.cb.onPageTurn();
          this._renderTomeSpread('projects');
        });
        list.appendChild(item);
      });

      this.el.tomeRight.innerHTML = `
        <div class="proj-banner" style="background: linear-gradient(135deg, #1b2f45 0%, ${sel.accent} 100%);">
          <div class="proj-banner-cat">${sel.category} • ${sel.year}</div>
          <h3 class="proj-banner-title">${sel.title}</h3>
        </div>
        <p class="page-tagline">${sel.tagline}</p>
        <p class="page-body">${sel.description}</p>
        <h4 class="page-mini-head">Key Highlights</h4>
        <ul class="tome-bullets">${sel.highlights.map((h) => `<li>${h}</li>`).join('')}</ul>
        <div class="tech-pills">${sel.tech.map((t) => `<span class="tech-pill">${t}</span>`).join('')}</div>
        <div class="page-links-row">
          <a class="tome-link-btn primary" href="${sel.liveUrl}" target="_blank" rel="noopener">✦ Live Showcase</a>
          <a class="tome-link-btn" href="${sel.repoUrl}" target="_blank" rel="noopener">📂 Source / GitHub</a>
        </div>
      `;
    } else if (tabId === 'skills') {
      const half = Math.ceil(SKILLS.length / 2);
      const renderSkill = (s) => `
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">${s.icon} ${s.name}</span><span class="skill-lvl">Lv. ${s.level}</span></div>
          <div class="skill-guild">${s.guild}</div>
          <div class="skill-bar-bg"><div class="skill-bar-fill" style="width:${s.pct}%"></div></div>
          <p class="skill-detail">${s.detail}</p>
        </div>
      `;
      this.el.tomeLeft.innerHTML = `
        <div class="page-eyebrow">✦ MOREL'S BLACKSMITH LEDGER</div>
        <h2 class="page-title">Guild Mastery</h2>
        <div class="skills-stack">${SKILLS.slice(0, half).map(renderSkill).join('')}</div>
      `;
      this.el.tomeRight.innerHTML = `
        <div class="page-eyebrow">✦ SPECIALIZED CRAFT</div>
        <h3 class="page-subtitle">Tools &amp; Disciplines</h3>
        <div class="skills-stack">${SKILLS.slice(half).map(renderSkill).join('')}</div>
      `;
    } else if (tabId === 'experience') {
      this.el.tomeLeft.innerHTML = `
        <div class="page-eyebrow">✦ BRAMBLE'S TAVERN CHRONICLES</div>
        <h2 class="page-title">Journey &amp; Quests</h2>
        <p class="page-body">Every landmark along the road from 0.01ms Lua systems to building full living 3D worlds in the browser.</p>
        <div class="timeline-card highlight">
          <div class="tl-head"><span class="tl-badge">${EXPERIENCE[0].badge}</span><span class="tl-period">${EXPERIENCE[0].period}</span></div>
          <h3 class="tl-role">${EXPERIENCE[0].role}</h3>
          <div class="tl-place">${EXPERIENCE[0].place}</div>
          <p class="page-body">${EXPERIENCE[0].summary}</p>
          <ul class="tome-bullets">${EXPERIENCE[0].achievements.map((a) => `<li>${a}</li>`).join('')}</ul>
        </div>
      `;
      this.el.tomeRight.innerHTML = `
        <div class="page-eyebrow">✦ COMPLETED ARCS</div>
        <div class="timeline-stack">
          ${EXPERIENCE.slice(1)
            .map(
              (e) => `
            <div class="timeline-card">
              <div class="tl-head"><span class="tl-badge">${e.badge}</span><span class="tl-period">${e.period}</span></div>
              <h3 class="tl-role">${e.role}</h3>
              <div class="tl-place">${e.place}</div>
              <p class="page-body">${e.summary}</p>
              <ul class="tome-bullets">${e.achievements.map((a) => `<li>${a}</li>`).join('')}</ul>
            </div>`
            )
            .join('')}
        </div>
      `;
    } else if (tabId === 'contact') {
      this.el.tomeLeft.innerHTML = `
        <div class="page-eyebrow">✦ CLOVER'S FLOW SHRINE</div>
        <h2 class="page-title">Reach Zinthyn</h2>
        <p class="page-body">Looking for custom FiveM systems, a standout NUI interface, or a one-of-a-kind 3D web world? Connect through any portal below!</p>
        <div class="contact-cards">
          <a class="contact-card" href="${SITE_INFO.websiteUrl}" target="_blank" rel="noopener"><span>🌐</span><div><b>Website Portal</b><small>${SITE_INFO.websiteUrl}</small></div></a>
          <a class="contact-card" href="${SITE_INFO.githubUrl}" target="_blank" rel="noopener"><span>💻</span><div><b>GitHub</b><small>${SITE_INFO.githubUrl}</small></div></a>
          <button class="contact-card" id="btn-copy-discord" type="button"><span>💬</span><div><b>Discord Handle</b><small>${SITE_INFO.discordHandle} (Click to copy)</small></div></button>
          <a class="contact-card" href="mailto:${SITE_INFO.email}"><span>✉️</span><div><b>Direct Email</b><small>${SITE_INFO.email}</small></div></a>
        </div>
      `;
      this.el.tomeRight.innerHTML = `
        <div class="page-eyebrow">✦ COMMISSION RAVEN</div>
        <h3 class="page-subtitle">Send a Message Scroll</h3>
        <form id="raven-form" class="raven-form">
          <label>Your Name / Handle<input type="text" id="raven-name" placeholder="e.g. Adventurer" required /></label>
          <label>Project Idea<textarea id="raven-msg" rows="5" placeholder="Tell Zinthyn about your FiveM script, NUI, or 3D website idea..." required></textarea></label>
          <button type="submit" class="tome-link-btn primary full">🕊️ Dispatch Raven Scroll</button>
        </form>
      `;

      this.el.tomeLeft.querySelector('#btn-copy-discord').addEventListener('click', () => {
        navigator.clipboard?.writeText(SITE_INFO.discordHandle).catch(() => {});
        this.showToast(`Copied Discord handle "${SITE_INFO.discordHandle}"!`, 'info');
        this.cb.onPlayClick();
      });

      const form = this.el.tomeRight.querySelector('#raven-form');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const sender = this.el.tomeRight.querySelector('#raven-name').value.trim();
        const body = this.el.tomeRight.querySelector('#raven-msg').value.trim();
        this.showToast(`🕊️ Raven dispatched from ${sender}! Opening mail draft...`, 'gold');
        this.cb.onPlayGift();
        window.open(
          `mailto:${SITE_INFO.email}?subject=${encodeURIComponent(`Valoria Portfolio Inquiry from ${sender}`)}&body=${encodeURIComponent(body)}`,
          '_blank'
        );
        form.reset();
      });
    }
  }

  /* --------------------------------------------------------------------------
   *  LIVE VALORIA PARCHMENT FAST-TRAVEL MAP (M)
   * ------------------------------------------------------------------------*/
  _buildMapSidebar() {
    this.el.mapSidebar.innerHTML = '';
    for (const room of ROOMS) {
      const btn = document.createElement('button');
      btn.className = 'map-loc-btn';
      btn.innerHTML = `
        <span class="ml-icon" style="background:${room.color}22; border-color:${room.color}">${room.icon}</span>
        <div>
          <div class="ml-name">${room.name}</div>
          <div class="ml-desc">${room.description}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        this.closeAllModals();
        this.cb.onFastTravel(room);
      });
      this.el.mapSidebar.appendChild(btn);
    }
  }

  drawMap(playerPos, playerFacingY, npcPositions = [], animalPositions = []) {
    const canvas = this.el.mapCanvas;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const toX = (wx) => W * 0.5 + wx * 5.6;
    const toY = (wz) => H * 0.48 + wz * 5.2;

    const grad = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.65);
    grad.addColorStop(0, '#f5e8c8');
    grad.addColorStop(1, '#dec695');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Whispering Brook river curve
    ctx.strokeStyle = '#5bbbd4';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let wx = -56; wx <= 24; wx += 4) {
      const wz = 22.5 + Math.sin(wx * 0.08) * 4.5;
      if (wx === -56) ctx.moveTo(toX(wx), toY(wz));
      else ctx.lineTo(toX(wx), toY(wz));
    }
    ctx.stroke();

    // Village Roads
    ctx.strokeStyle = '#c8b083';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(-24)); ctx.lineTo(toX(0), toY(28));
    ctx.moveTo(toX(-36), toY(0)); ctx.lineTo(toX(36), toY(4));
    ctx.moveTo(toX(0), toY(0)); ctx.lineTo(toX(-24), toY(-12));
    ctx.moveTo(toX(0), toY(0)); ctx.lineTo(toX(24), toY(-12));
    ctx.stroke();

    // Central Plaza circle
    ctx.fillStyle = '#d4be92';
    ctx.beginPath();
    ctx.arc(toX(0), toY(0), 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8b6a3e';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Live Animal Dots (Mint)
    for (const a of animalPositions) {
      ctx.fillStyle = '#38d996';
      ctx.beginPath();
      ctx.arc(toX(a.x), toY(a.z), 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#133326';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Live Villager Dots (Gold)
    for (const n of npcPositions) {
      ctx.fillStyle = '#ffd55a';
      ctx.beginPath();
      ctx.arc(toX(n.x), toY(n.z), 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#33220a';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Fast-Travel Landmark Pins
    this._mapPinBounds = [];
    for (const room of ROOMS) {
      const px = toX(room.x);
      const py = toY(room.z);
      this._mapPinBounds.push({ room, px, py, r: 22 });

      ctx.fillStyle = '#1b2c3d';
      ctx.beginPath();
      ctx.arc(px, py, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = room.color;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.font = '15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(room.icon, px, py + 1);

      ctx.fillStyle = '#2d1e12';
      ctx.font = 'bold 11px Quicksand, sans-serif';
      ctx.fillText(room.shortName, px, py + 24);
    }

    // Player White Direction Arrow
    const ux = toX(playerPos.x);
    const uy = toY(playerPos.z);
    ctx.save();
    ctx.translate(ux, uy);
    ctx.rotate(-playerFacingY + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#142436';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _handleMapCanvasClick(e) {
    const rect = this.el.mapCanvas.getBoundingClientRect();
    const scaleX = this.el.mapCanvas.width / rect.width;
    const scaleY = this.el.mapCanvas.height / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;
    for (const pin of this._mapPinBounds) {
      if (Math.hypot(cx - pin.px, cy - pin.py) <= pin.r) {
        this.closeAllModals();
        this.cb.onFastTravel(pin.room);
        return;
      }
    }
  }

  /* --------------------------------------------------------------------------
   *  JEL'S TAILOR WARDROBE (C)
   * ------------------------------------------------------------------------*/
  _buildWardrobe() {
    this.el.wardrobeGrid.innerHTML = '';
    for (const ch of CHARACTERS) {
      const card = document.createElement('button');
      card.className = `wardrobe-card ${ch.id === this.state.activeCharId ? 'active' : ''}`;
      card.dataset.charId = ch.id;
      card.innerHTML = `
        <div class="wc-icon" style="border-color:${ch.colorTint}">${ch.icon}</div>
        <div class="wc-badge">${ch.badge}</div>
        <div class="wc-name">${ch.name}</div>
        <div class="wc-title">${ch.title}</div>
        <p class="wc-desc">${ch.description}</p>
      `;
      card.addEventListener('click', () => this.cb.onSelectCharacter(ch));
      this.el.wardrobeGrid.appendChild(card);
    }
  }

  setActiveCharacterUI(charDef) {
    this.state.activeCharId = charDef.id;
    this.el.avatarChip.textContent = charDef.icon || '✨';
    this.el.wardrobeGrid.querySelectorAll('.wardrobe-card').forEach((c) => {
      c.classList.toggle('active', c.dataset.charId === charDef.id);
    });
  }

  /* --------------------------------------------------------------------------
   *  RADIAL WHEELS, MODALS, PHOTO MODE & TOASTS
   * ------------------------------------------------------------------------*/
  toggleRadial(mode) {
    if (this.state.radialMode === mode) { this.closeRadial(); return; }
    if (this.state.dialogueNpc || this.state.tomeOpen || this.state.modalOpen) return;

    this.state.radialMode = mode;
    this.el.radialWheel.querySelectorAll('.radial-item').forEach((n) => n.remove());
    this.el.radialCenter.textContent = mode === 'tools' ? 'Tools' : 'Emotes';

    const items = mode === 'tools' ? HOTBAR_TOOLS : EMOTES;
    const radius = 122;
    items.forEach((item, i) => {
      const angle = (i / items.length) * Math.PI * 2 - Math.PI / 2;
      const btn = document.createElement('button');
      btn.className = 'radial-item';
      btn.style.transform = `translate(${(Math.cos(angle) * radius).toFixed(1)}px, ${(Math.sin(angle) * radius).toFixed(1)}px)`;
      btn.innerHTML = `<span>${item.icon}</span><small>${item.name.split(' ')[0]}</small>`;
      btn.addEventListener('click', () => {
        this.closeRadial();
        if (mode === 'tools') this.cb.onSelectSlot(i);
        else this.cb.onTriggerEmote(item.id);
      });
      this.el.radialWheel.appendChild(btn);
    });
    this.el.radialOverlay.classList.remove('hidden');
  }

  closeRadial() {
    this.state.radialMode = null;
    this.el.radialOverlay.classList.add('hidden');
  }

  openModal(modalId, extraArgs = null) {
    if (this.state.dialogueNpc || this.state.tomeOpen) return;
    if (this.state.modalOpen === modalId) { this.closeAllModals(); return; }
    this.closeAllModals();
    this.closeRadial();
    const m = document.getElementById(modalId);
    if (!m) return;
    this.state.modalOpen = modalId;
    m.classList.remove('hidden');
    if (modalId === 'map-modal' && extraArgs) {
      this.drawMap(extraArgs.playerPos, extraArgs.playerFacingY, extraArgs.npcs, extraArgs.animals);
    }
    this.cb.onPlayClick();
  }

  closeAllModals() {
    this.state.modalOpen = null;
    document.querySelectorAll('.palia-modal').forEach((m) => m.classList.add('hidden'));
  }

  togglePhotoMode(force = null) {
    this.state.photoMode = force !== null ? force : !this.state.photoMode;
    this.el.hudRoot.classList.toggle('hidden', this.state.photoMode);
    this.el.photoExitPill.classList.toggle('hidden', !this.state.photoMode);
    this.cb.onPlayClick();
  }

  setDropOverlayVisible(show) {
    this.el.dropOverlay.classList.toggle('hidden', !show);
  }

  showToast(text, kind = 'info') {
    const div = document.createElement('div');
    div.className = `palia-toast ${kind}`;
    div.textContent = text;
    this.el.toastContainer.appendChild(div);
    setTimeout(() => div.classList.add('out'), 3200);
    setTimeout(() => div.remove(), 3700);
  }
}
