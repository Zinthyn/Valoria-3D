import './styles.css';
import * as THREE from 'three';
import { CHARACTERS, ROOMS, WEATHER_PRESETS, FISH_SPECIES } from './config/portfolioData.js';
import { SoundManager } from './audio/SoundManager.js';
import { SceneManager } from './engine/SceneManager.js';
import { ParticleSystem } from './engine/ParticleSystem.js';
import { CollisionWorld } from './engine/CollisionWorld.js';
import { AssetManager } from './engine/AssetManager.js';
import { QuestSystem } from './engine/QuestSystem.js';
import { ValoriaWorld } from './world/ValoriaWorld.js';
import { WeatherSystem } from './world/WeatherSystem.js';
import { WildlifeSystem } from './world/WildlifeSystem.js';
import { PlayerController } from './characters/PlayerController.js';
import { NPCSystem } from './characters/NPCSystem.js';
import { UIManager } from './ui/UIManager.js';

const STORAGE_KEY = 'zinthyn_valoria_save_v6';

/**
 * Main Application Orchestrator for Zinthyn's Valoria Living World V5.
 */
class ValoriaLivingWorldV5 {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.sound = new SoundManager();
    this.sceneManager = new SceneManager(this.container);
    this.particles = new ParticleSystem(this.sceneManager.scene);
    this.collision = new CollisionWorld();
    this.assets = new AssetManager(this.sceneManager.renderer);

    this.world = new ValoriaWorld(this.sceneManager, this.collision, this.assets, this.particles);
    this.weather = new WeatherSystem(this.sceneManager.scene, this.world);
    this.wildlife = new WildlifeSystem(
      this.sceneManager.scene,
      this.world,
      this.collision,
      this.assets,
      this.particles,
      this.sound
    );
    this.player = new PlayerController(
      this.sceneManager.scene,
      this.world,
      this.collision,
      this.sound,
      this.particles
    );
    this.npcSystem = new NPCSystem(
      this.sceneManager.scene,
      this.world,
      this.collision,
      this.assets
    );

    this.quests = new QuestSystem({
      onUpdate: () => this._refreshQuestUI(),
      onQuestProgress: (q, prog) => {
        this.ui.showToast(`${q.icon} Quest Progress: ${q.title} (${Math.floor(prog)}/${q.goal})`, 'info');
      },
      onQuestComplete: (q) => {
        this.sound.playDiscoveryFanfare();
        this.ui.addRewards({ gold: q.rewardGold, renown: Math.round(q.rewardXp * 0.5) });
        this.ui.showQuestFanfare(`✦ ${q.kind.toUpperCase()} COMPLETE ✦`, q.title, `+${q.rewardGold} Gold • +${q.rewardXp} XP`);
        this._saveProgress();
      },
      onLevelUp: (info) => {
        setTimeout(() => {
          this.sound.playDiscoveryFanfare();
          this.ui.showQuestFanfare('✦ RANK PROMOTION ✦', `Level ${info.level}: ${info.title}`, 'New Valoria Architect Rank Unlocked!');
        }, 1800);
      },
    });

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.weatherIndex = 0;
    this.nearestNpc = null;
    this.nearestRelic = null;
    this.nearestAnimal = null;
    this.activeDialogueNpc = null;
    this.collectedRelicIds = new Set();

    // Interactive Fishing Minigame state
    this.fishing = {
      active: false,
      timer: 0,
      biteAt: 2.2,
      biteReady: false,
      cursor: 0.5,
      dir: 1,
    };

    // Camera pointer-drag / lock state
    this.isDragging = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this.dragMoved = false;

    this.ui = new UIManager({
      onEnterWorld: (openPortfolioImmediately) => this.enterWorld(openPortfolioImmediately),
      onCycleTime: () => {
        this.sceneManager.cycleTimePreset();
        this.sound.playClick();
        const info = this.sceneManager.getTimeInfo();
        this.ui.showToast(`☀ Time shifted to ${info.period} (${info.formatted})`, 'info');
      },
      onCycleWeather: () => this.cycleWeather(),
      onToggleAudio: () => {
        this.sound.init();
        return this.sound.toggleMute();
      },
      onSelectSlot: (idx) => this.selectHotbarSlot(idx),
      onRequestMap: () => this._openLiveMap(),
      onRequestSelfTome: (tab) => this.openSelfTome(tab),
      onOpenTomeFromDialogue: (tab, npcObj) => this.openTomeFromDialogue(tab, npcObj),
      onCloseTome: () => this.closeTome(),
      onCloseDialogue: () => this.closeDialogue(),
      onGiftNpc: (npcObj) => this.handleGiftNpc(npcObj),
      onFastTravel: (room) => this.fastTravelTo(room),
      onSelectCharacter: (charDef) => this.swapCharacter(charDef),
      onUploadCustomModel: (file) => this.loadCustomModelFile(file),
      onPinQuest: (questId) => {
        this.quests.setActiveQuest(questId);
        this.sound.playClick();
      },
      onTriggerEmote: (emoteId) => {
        if (emoteId === 'read') this.openSelfTome();
        else this.player.triggerEmote(emoteId);
      },
      onPageTurn: () => this.sound.playPageTurn(),
      onPlayClick: () => this.sound.playClick(),
      onPlayGift: () => this.sound.playGiftChime(),
      onSaveProgress: () => this._saveProgress(),
    });

    this._bindInputEvents();
    this._bindDragAndDrop();
    this._boot();
  }

  _refreshQuestUI() {
    if (!this.ui) return;
    const lvl = this.quests.getLevelInfo();
    this.ui.updateLevelBar(lvl);
    this.ui.renderQuests(this.quests.getQuestSnapshots(), lvl);
  }

  _openLiveMap() {
    this.ui.openModal('map-modal', {
      playerPos: this.player.root.position,
      playerFacingY: this.player.facingY,
      npcs: this.npcSystem.npcs.map((n) => ({ x: n.group.position.x, z: n.group.position.z })),
      animals: this.wildlife.animals.map((a) => ({ x: a.group.position.x, z: a.group.position.z })),
    });
  }

  async _boot() {
    this.ui.setLoadingProgress(8, 'Sculpting Valoria meadows, Whispering Brook & wind grass...');
    this._startLoop();

    const saved = this._loadProgress();
    if (saved) {
      this.ui.setSavedStats(saved);
      if (saved.quests) this.quests.hydrate(saved.quests);
      if (Array.isArray(saved.collectedRelics)) {
        saved.collectedRelics.forEach((id) => this.collectedRelicIds.add(id));
      }
      if (saved.weatherId) {
        const wIdx = WEATHER_PRESETS.findIndex((w) => w.id === saved.weatherId);
        if (wIdx >= 0) {
          this.weatherIndex = wIdx;
          this.applyWeather(saved.weatherId, true);
        }
      }
    }
    this._refreshQuestUI();

    // 1. Load ALL 5 Custom 3D Buildings, 5 Structures, 6 Nature Assets & 9 Props!
    await this.world.loadCustomWorld((frac, msg) => {
      this.ui.setLoadingProgress(12 + frac * 44, msg);
    });
    this.collectedRelicIds.forEach((id) => this.world.markRelicCollected(id, true));

    // 2. Load Playable 3D Hero
    const startChar = CHARACTERS.find((c) => c.id === saved?.charId) || CHARACTERS[0];
    this.ui.setLoadingProgress(60, `Spawning ${startChar.name}...`);
    try {
      const heroAvatar = await this.assets.loadCharacterOrAnimal(startChar);
      this.player.setAvatar(heroAvatar);
      this.ui.setActiveCharacterUI(startChar);
    } catch (err) {
      console.error('[App] Hero avatar failed, trying fallback:', err);
      const fallback = await this.assets.loadCharacterOrAnimal(CHARACTERS[1]);
      this.player.setAvatar(fallback);
      this.ui.setActiveCharacterUI(CHARACTERS[1]);
    }

    // 3. Load ALL 6 Strictly Unique Rigged GLB Villagers
    await this.npcSystem.init((frac, name) => {
      this.ui.setLoadingProgress(65 + frac * 18, `Waking Villager ${name}...`);
    });

    // 4. Load ALL 6 Unique Animated Wild Animals
    await this.wildlife.init((frac, name) => {
      this.ui.setLoadingProgress(83 + frac * 15, `Releasing ${name} into Valoria Valley...`);
    });

    this.ui.showEnterButton();
  }

  enterWorld(openPortfolioDirectly = false) {
    this.sound.init();
    this.sound.setWeather(WEATHER_PRESETS[this.weatherIndex].id);
    this.sound.playDiscoveryFanfare();
    this.sceneManager.titleOrbitActive = false;
    this.ui.hideLoadingScreen();
    if (openPortfolioDirectly) {
      this.openSelfTome('projects');
    } else {
      this.ui.showToast('✦ Welcome to Valoria V6 HD! Press J for Quests & Missions, E to talk or pet wild animals!', 'gold');
    }
  }

  cycleWeather() {
    this.weatherIndex = (this.weatherIndex + 1) % WEATHER_PRESETS.length;
    const preset = WEATHER_PRESETS[this.weatherIndex];
    this.applyWeather(preset.id, false);
    this._saveProgress();
  }

  applyWeather(weatherId, silent = false) {
    const preset = WEATHER_PRESETS.find((w) => w.id === weatherId) || WEATHER_PRESETS[0];
    this.weather.setMode(preset.id);
    this.sceneManager.setWeatherMode(preset.id);
    this.sound.setWeather(preset.id);
    this.ui.setWeatherUI(preset.id);
    if (!silent) {
      this.sound.playClick();
      this.ui.showToast(`${preset.icon} Weather: ${preset.name} — ${preset.desc}`, 'info');
    }
  }

  selectHotbarSlot(idx) {
    if (this.fishing.active) this._cancelFishing();
    this.sound.playClick();
    this.ui.setActiveSlot(idx);
    this.player.setEquippedSlot(idx);
    if (idx === 1 && !this.ui.state.tomeOpen && !this.ui.state.dialogueNpc) {
      this.openSelfTome();
    }
  }

  /* --------------------------------------------------------------------------
   *  INTERACTIVE FISHING MINIGAME AT WHISPERING BROOK PIER
   * ------------------------------------------------------------------------*/
  _startFishing() {
    this.fishing.active = true;
    this.fishing.timer = 0;
    this.fishing.biteAt = 1.5 + Math.random() * 1.8;
    this.fishing.biteReady = false;
    this.fishing.cursor = 0.2;
    this.fishing.dir = 1;
    this.world.fishingBobber.visible = true;
    this.sound.playSplash();
    this.ui.updateFishingHUD(true, 0.5, false);
  }

  _attemptReelIn() {
    if (!this.fishing.active) return;
    if (!this.fishing.biteReady) {
      this.ui.showToast('🐟 Too early! Wait for the splash before reeling in.', 'info');
      this._cancelFishing();
      return;
    }
    const hitZone = this.fishing.cursor >= 0.34 && this.fishing.cursor <= 0.66;
    if (hitZone) {
      const fish = FISH_SPECIES[Math.floor(Math.random() * FISH_SPECIES.length)];
      this.sound.playDiscoveryFanfare();
      this.ui.addRewards({ gold: fish.gold, renown: 12, materials: 1 });
      this.quests.addXp(25);
      this.quests.recordEvent('catch_fish');
      this.particles.burst(new THREE.Vector3(-18, 0.4, 23.8), 0x8ef7ff, 22, 4.2, 1.0, 1.0, -3.2);
      this.ui.showToast(`${fish.emoji} Caught ${fish.name} (${fish.rarity})! +${fish.gold} Gold, +25 XP`, 'gold');
    } else {
      this.sound.playSplash();
      this.ui.showToast('💦 The fish slipped off the hook! Cast again!', 'info');
    }
    this._cancelFishing();
  }

  _cancelFishing() {
    this.fishing.active = false;
    this.world.fishingBobber.visible = false;
    this.ui.updateFishingHUD(false);
  }

  /* --------------------------------------------------------------------------
   *  DIALOGUE, PORTFOLIO TOME, RELICS, PETTING & FAST TRAVEL
   * ------------------------------------------------------------------------*/
  openDialogue(npcObj) {
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.fishing.active) this._cancelFishing();
    this.activeDialogueNpc = npcObj;
    this.player.controlsLocked = true;
    this.player.faceToward(npcObj.group.position);
    this.npcSystem.setTalkingNPC(npcObj);

    const firstTime = this.npcSystem.markVisited(npcObj.data.id);
    if (firstTime) {
      this.ui.addRewards({ gold: 40, renown: 25 });
      this.quests.addXp(30);
      this.sound.playDiscoveryFanfare();
    } else {
      this.sound.playDialogueOpen();
    }
    this.quests.recordEvent('talk_npc', npcObj.data.id);

    this.sceneManager.setDialogueCamera(this.player.root.position, npcObj.group.position, 'dialogue');
    this.ui.openDialogue(npcObj);
  }

  openTomeFromDialogue(tab, npcObj) {
    this.sound.playPageTurn();
    this.player.controlsLocked = true;
    this.player.setHoldingBook(true);
    this.sceneManager.setDialogueCamera(this.player.root.position, npcObj.group.position, 'tome');
    this.ui.openTome(tab);
  }

  openSelfTome(tab = null) {
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.fishing.active) this._cancelFishing();
    this.sound.playPageTurn();
    this.player.controlsLocked = true;
    this.player.setHoldingBook(true);
    this.sceneManager.setSelfTomeCamera(this.player.root.position, this.player.facingY);

    let targetTab = tab;
    if (!targetTab) {
      const zone = this.world.getCurrentZoneMeta(this.player.root.position);
      const roomMatch = ROOMS.find((r) => r.id === zone.id);
      targetTab = (roomMatch && roomMatch.tomeTab) || this.ui.state.activeTomeTab || 'about';
    }
    this.ui.openTome(targetTab);
  }

  closeTome() {
    this.sound.playClick();
    this.ui.closeTome();
    this.ui.closeDialogue();
    this.activeDialogueNpc = null;
    this.npcSystem.setTalkingNPC(null);
    this.player.setHoldingBook(false);
    this.player.controlsLocked = false;
    this.sceneManager.clearCinematicCamera();
    if (this.ui.state.activeSlot === 1) {
      this.ui.setActiveSlot(0);
      this.player.setEquippedSlot(0);
    }
  }

  closeDialogue() {
    this.sound.playClick();
    this.ui.closeDialogue();
    this.activeDialogueNpc = null;
    this.npcSystem.setTalkingNPC(null);
    this.player.controlsLocked = false;
    this.sceneManager.clearCinematicCamera();
  }

  handleGiftNpc(npcObj) {
    const updated = this.npcSystem.addFriendship(npcObj.data.id, 45);
    this.sound.playGiftChime();
    this.ui.addRewards({ renown: 25 });
    this.quests.addXp(20);
    const pos = npcObj.group.position.clone().add(new THREE.Vector3(0, 1.85, 0));
    this.particles.burst(pos, 0xff6b9d, 16, 2.8, 0.95, 0.9, 0.9);
    this.ui.showToast(`💖 Friendship increased with ${npcObj.data.name}! (+25 Renown, +20 XP)`, 'gold');
    return updated;
  }

  collectRelic(relic) {
    if (!this.world.markRelicCollected(relic.id)) return;
    this.collectedRelicIds.add(relic.id);
    this.sound.playDiscoveryFanfare();
    this.ui.addRewards({ gold: 65, renown: 30, materials: 1 });
    this.quests.addXp(35);
    this.quests.recordEvent('collect_relic', relic.id);
    this.ui.showToast(`✨ Collected ${relic.name}! +65 Gold, +35 XP`, 'gold');
  }

  petNearestAnimal(animal) {
    this.player.faceToward(animal.group.position);
    this.player.triggerEmote('pet');
    this.wildlife.petAnimal(animal);
    this.ui.addRewards({ gold: 15, renown: 8 });
    this.quests.addXp(15);
    this.quests.recordEvent('pet_animal', animal.id);
    this.ui.showToast(`${animal.icon} You befriended ${animal.name}! (+15 Gold, +15 XP)`, 'gold');
  }

  fastTravelTo(room) {
    if (this.fishing.active) this._cancelFishing();
    this.sound.playDiscoveryFanfare();
    this.player.teleportTo(room.spawnX, room.spawnZ, room.spawnYaw ?? Math.PI);
    this.sceneManager.yaw = room.spawnYaw ?? Math.PI;
    this.ui.showToast(`✦ Fast-traveled to ${room.name}`, 'info');
  }

  async swapCharacter(charDef) {
    this.sound.playClick();
    this.ui.showToast(`✨ Loading ${charDef.name}...`, 'info');
    const avatar = await this.assets.loadCharacterOrAnimal(charDef);
    this.player.setAvatar(avatar);
    this.ui.setActiveCharacterUI(charDef);
    this.ui.closeAllModals();
    this._saveProgress();
    this.ui.showToast(`✦ Now playing as ${charDef.name}!`, 'gold');
  }

  async loadCustomModelFile(file) {
    try {
      this.ui.showToast(`⬆ Loading custom model "${file.name}"...`, 'info');
      const avatar = await this.assets.loadFromFile(file);
      this.player.setAvatar(avatar);
      this.ui.setActiveCharacterUI({ id: 'custom', icon: '✨' });
      this.ui.closeAllModals();
      this.ui.showToast(`✦ Loaded "${file.name}"!`, 'gold');
    } catch (err) {
      this.ui.showToast(`⚠ ${err.message}`, 'info');
    }
  }

  _saveProgress() {
    try {
      const payload = {
        gold: this.ui.state.gold,
        renown: this.ui.state.renown,
        materials: this.ui.state.materials,
        collectedRelics: Array.from(this.collectedRelicIds),
        weatherId: this.ui.state.weatherId,
        charId: this.ui.state.activeCharId,
        quests: this.quests.serialize(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore private-mode storage errors
    }
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  _bindInputEvents() {
    const canvas = this.sceneManager.renderer.domElement;

    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        if (e.code === 'Escape') e.target.blur();
        return;
      }

      if (e.code === 'Escape') {
        if (this.fishing.active) this._cancelFishing();
        else if (this.ui.state.tomeOpen) this.closeTome();
        else if (this.ui.state.dialogueNpc) this.closeDialogue();
        else if (this.ui.state.radialMode) this.ui.closeRadial();
        else if (this.ui.state.modalOpen) this.ui.closeAllModals();
        else if (this.ui.state.photoMode) this.ui.togglePhotoMode(false);
        return;
      }

      if (this.ui.state.dialogueNpc) {
        const num = parseInt(e.key, 10);
        if (num >= 1 && num <= 4) this.ui.selectDialogueChoice(num - 1);
        return;
      }
      if (this.ui.state.tomeOpen) return;

      if (!document.getElementById('loading-screen').classList.contains('hidden')) {
        if (e.code === 'Enter' && !document.getElementById('enter-world-btn').classList.contains('hidden')) {
          this.enterWorld(false);
        }
        return;
      }

      if (e.code === 'KeyJ' && !e.repeat) { this.ui.openModal('quest-modal'); return; }
      if (e.code === 'KeyB' && !e.repeat) {
        const on = this.sceneManager.togglePostFX();
        this.sound.playClick();
        this.ui.showToast(on ? '✨ Bloom & Filmic Post-FX: ON' : '⚡ Bloom & Post-FX: OFF (Direct Render)', 'info');
        return;
      }
      if (e.code === 'KeyV' && !e.repeat) { this.cycleWeather(); return; }
      if (e.code === 'KeyM') { this._openLiveMap(); return; }
      if (e.code === 'KeyC') { this.ui.openModal('wardrobe-modal'); return; }
      if (e.code === 'KeyH') { this.ui.togglePhotoMode(); return; }
      if (e.code === 'KeyR') { this.ui.toggleRadial('tools'); return; }
      if (e.code === 'KeyT') { this.ui.toggleRadial('emotes'); return; }

      if (e.code === 'KeyW' || e.code === 'ArrowUp') this.player.keys.forward = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') this.player.keys.backward = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.player.keys.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.player.keys.right = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.player.keys.sprint = true;

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (this.fishing.active) this._attemptReelIn();
        else this.player.triggerJumpOrGlider();
      }

      if ((e.code === 'KeyE' || e.code === 'KeyF') && !e.repeat && !this.ui.isBlockingGameplay()) {
        if (this.nearestNpc) this.openDialogue(this.nearestNpc);
        else if (this.nearestRelic) this.collectRelic(this.nearestRelic);
        else if (this.nearestAnimal) this.petNearestAnimal(this.nearestAnimal);
      }

      if (e.key >= '1' && e.key <= '8' && !this.ui.isBlockingGameplay()) {
        this.selectHotbarSlot(parseInt(e.key, 10) - 1);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') this.player.keys.forward = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') this.player.keys.backward = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.player.keys.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.player.keys.right = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.player.keys.sprint = false;
    });

    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.isDragging = true;
        this.dragMoved = false;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.isDragging) {
        this.isDragging = false;
        if (!this.dragMoved && !this.ui.isBlockingGameplay()) {
          if (this.fishing.active) { this._attemptReelIn(); return; }
          const res = this.player.useEquippedTool();
          if (res) {
            if (res.startFishing) {
              this._startFishing();
            } else if (res.hit) {
              this.ui.addRewards({ gold: res.goldGain, materials: 1 });
              this.quests.addXp(18);
              if (res.actionType === 'mine') this.quests.recordEvent('mine_ore');
              this.ui.showToast(`✦ ${res.message}`, 'gold');
            } else if (res.message) {
              this.ui.showToast(res.message, 'info');
            }
          }
        }
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.ui.isBlockingGameplay()) return;
      if (document.pointerLockElement === canvas) {
        this.sceneManager.yaw -= e.movementX * 0.0032;
        this.sceneManager.pitch = THREE.MathUtils.clamp(this.sceneManager.pitch + e.movementY * 0.0026, -0.10, 0.92);
      } else if (this.isDragging) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        if (Math.abs(dx) + Math.abs(dy) > 3) this.dragMoved = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.sceneManager.yaw -= dx * 0.0052;
        this.sceneManager.pitch = THREE.MathUtils.clamp(this.sceneManager.pitch + dy * 0.0042, -0.10, 0.92);
      }
    });

    canvas.addEventListener('dblclick', () => {
      if (this.ui.isBlockingGameplay()) return;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      else canvas.requestPointerLock?.();
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.ui.isBlockingGameplay()) return;
        this.sceneManager.targetDistance = THREE.MathUtils.clamp(
          this.sceneManager.targetDistance + e.deltaY * 0.006,
          3.2,
          15.0
        );
      },
      { passive: true }
    );
  }

  _bindDragAndDrop() {
    let dragCounter = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter++;
      this.ui.setDropOverlayVisible(true);
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('dragleave', () => {
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        this.ui.setDropOverlayVisible(false);
      }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      this.ui.setDropOverlayVisible(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) this.loadCustomModelFile(file);
    });
  }

  _startLoop() {
    const tick = () => {
      requestAnimationFrame(tick);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;

      const blocked = this.ui.isBlockingGameplay() || this.fishing.active;
      this.player.controlsLocked = blocked;
      const pPos = this.player.root.position;

      // Build unified dynamic agent list so NPCs, Animals & Player steer around each other smoothly!
      const allAgents = [
        { ref: this.player, x: pPos.x, z: pPos.z, r: this.player.radius },
        ...this.npcSystem.getAgentDescriptors(),
        ...this.wildlife.getAgentDescriptors(),
      ];

      this.weather.update(dt, this.elapsed, pPos, false);
      this.world.update(dt, this.elapsed, this.weather.windStrength, this.weather.snowCover, this.weather.rainIntensity, pPos);
      this.wildlife.update(dt, this.elapsed, pPos, allAgents);
      this.npcSystem.update(dt, this.elapsed, pPos, allAgents, this.wildlife.animals);
      this.player.update(dt, this.elapsed, this.sceneManager.yaw, this.weather.snowCover);
      this.particles.update(dt);
      this.sceneManager.update(
        dt,
        this.elapsed,
        pPos,
        (x, z) => this.world.getTerrainHeight(x, z),
        this.player.isSprinting || this.player.isGliding
      );

      // Track Glider Mission time!
      if (this.player.isGliding && !this.sceneManager.titleOrbitActive) {
        this.quests.recordEvent('glide_tick', null, dt);
      }

      // Update active Fishing Minigame
      if (this.fishing.active) {
        this.fishing.timer += dt;
        if (!this.fishing.biteReady && this.fishing.timer >= this.fishing.biteAt) {
          this.fishing.biteReady = true;
          this.sound.playSplash();
          this.particles.burst(new THREE.Vector3(-18, -0.35, 23.8), 0xb8f8ff, 12, 2.5, 0.7, 0.7, -2.5);
        }
        if (this.fishing.biteReady) {
          this.fishing.cursor += this.fishing.dir * dt * 1.15;
          if (this.fishing.cursor >= 0.96) { this.fishing.cursor = 0.96; this.fishing.dir = -1; }
          if (this.fishing.cursor <= 0.04) { this.fishing.cursor = 0.04; this.fishing.dir = 1; }
        }
        this.ui.updateFishingHUD(true, this.fishing.cursor, this.fishing.biteReady);
      }

      // Live HUD Updates
      if (!this.sceneManager.titleOrbitActive) {
        this.nearestNpc = this.npcSystem.getNearestNPC(pPos, 4.6);
        this.nearestRelic = !this.nearestNpc ? this.world.getNearestRelic(pPos, 3.2) : null;
        this.nearestAnimal = !this.nearestNpc && !this.nearestRelic ? this.wildlife.getNearestPettableAnimal(pPos, 3.6) : null;

        const promptText = this.nearestNpc
          ? `Speak to ${this.nearestNpc.data.name} (${this.nearestNpc.data.role.split(' ')[0]})`
          : this.nearestRelic
          ? `Collect ${this.nearestRelic.name} ✨`
          : this.nearestAnimal
          ? `Pet ${this.nearestAnimal.name} ${this.nearestAnimal.icon}`
          : null;
        this.ui.updateInteractPrompt(promptText);

        this.ui.updateCompass(this.sceneManager.yaw, pPos);
        this.ui.updateClock(this.sceneManager.getTimeInfo());
        this.ui.updateZone(this.world.getCurrentZoneMeta(pPos));
        this.ui.setGliderActive(this.player.isGliding);

        if (this.ui.state.modalOpen === 'map-modal') {
          this.ui.drawMap(
            pPos,
            this.player.facingY,
            this.npcSystem.npcs.map((n) => ({ x: n.group.position.x, z: n.group.position.z })),
            this.wildlife.animals.map((a) => ({ x: a.group.position.x, z: a.group.position.z }))
          );
        }
      }

      this.sceneManager.render();
    };
    tick();
  }
}

new ValoriaLivingWorldV5();
