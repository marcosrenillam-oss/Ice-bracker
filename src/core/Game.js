// Game orchestrator: owns systems, the main loop, state transitions, saving and progression.
import * as THREE from 'three';
import { Renderer, QUALITY } from '../render/Renderer.js';
import { Environment } from '../render/Environment.js';
import { createTerrainMaterial, shared } from '../render/materials.js';
import { renderIcons } from '../render/IconRenderer.js';
import { generateValley } from '../world/TerrainGen.js';
import { ChunkManager } from '../world/ChunkManager.js';
import { Props } from '../world/Props.js';
import { Discoveries } from '../world/Discoveries.js';
import { Player } from '../player/Player.js';
import { Input } from '../player/Input.js';
import { ViewModel } from '../player/ViewModel.js';
import { MiningSystem } from '../mining/MiningSystem.js';
import { Effects } from '../mining/Effects.js';
import { Pickups } from '../mining/Pickups.js';
import { Economy, newState } from '../economy/Economy.js';
import { Base, bindBaseEvents } from '../base/Base.js';
import { Workers } from '../economy/Workers.js';
import { WorkerAgents } from '../base/WorkerAgents.js';
import { Vehicle, VEHICLES } from '../player/Vehicle.js';
import { BUILDINGS } from '../data/buildings.js';
import { RESOURCES } from '../data/resources.js';
import { TOOLS } from '../data/tools.js';
import { MATERIALS } from '../data/materials.js';
import { Audio } from '../audio/Audio.js';
import { SaveSystem, loadSettings, saveSettings } from '../save/SaveSystem.js';
import { UI } from '../ui/UI.js';
import { I18n } from '../ui/i18n.js';
import { haptic } from '../util/haptics.js';
import { bus } from './events.js';

const AUTOSAVE_MS = 40000;

export class Game {
  constructor() {
    this.settings = loadSettings();
    this.i18n = new I18n(this.settings.lang);
    this.saves = new SaveSystem();
    this.audio = new Audio();
    this.audio.setVolumes({ master: this.settings.master, sfx: this.settings.sfx, music: this.settings.music, ambient: this.settings.ambient });
    this.canvas = document.getElementById('game');
    this.r = new Renderer(this.canvas);
    this.input = new Input(null, this.canvas);
    this.applyInputSettings();
    this.playing = false;
    this.lastT = performance.now();
    this.fps = { frames: 0, t: 0, value: 60, low: 0 };
    this.lastSave = 0;
    this.lastSaveAt = null;
    this.menuT = 0;
    this.prodTimer = 0;
    this.respawnTimer = 0;
    this.objective = 0;
    this.isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
    this.ui = new UI(this);
    this.bindEvents();
  }

  // ------------------------------------------------------------------ boot
  async boot() {
    this.ui.buildMenu(false);
    this.ui.menuLoading(true);
    const env = (this.env = new Environment(this.r.renderer, this.r.scene));
    this.applyQuality();
    env.bakeEnvMap();
    env.buildMountains(80, 80);
    env.buildSnowfall(QUALITY[this.r.quality].snow);
    this.terrainMat = createTerrainMaterial(env.envMap);
    this.icons = renderIcons(this.r.renderer, env.envMap);
    this.vm = new ViewModel(this.r.vmScene);
    this.r.vmScene.environment = env.envMap;
    await new Promise((r) => setTimeout(r, 30));
    const saved = await this.saves.load();
    this.hasSave = !!saved;
    this.state = saved || newState();
    this.eco = new Economy(this.state);
    this.buildWorld();
    this.ui.buildHUD();
    this.ui.buildMenu(this.hasSave);
    this.loop();
    window.__game = this; // handy for debugging & automated tests
  }

  buildWorld() {
    const t0 = performance.now();
    if (this.world) this.disposeWorld();
    const W = (this.world = generateValley(1337));
    const field = W.field;
    MiningSystem.replay(field, this.state.world.carves);
    const scene = this.r.scene;
    this.chunks = new ChunkManager(scene, field, this.terrainMat);
    this.chunks.buildAll();
    this.chunks.drawDistance = QUALITY[this.r.quality].draw;
    if (!this.trees) { this.trees = this.env.buildTrees(W.trees); this.env.placeOuterForest(); }
    this.props = new Props(scene, this.env.envMap);
    this.props.build(W.props, this.state.world.props);
    this.effects = new Effects(scene, field, this.env.envMap);
    this.pickups = new Pickups(scene, field, this.env.envMap);
    this.pickups.restore(this.state.world.pickups);
    this.discoveries = new Discoveries(scene, field, this.state);
    this.discoveries.build(W.buried, [
      { id: 'chamber', x: W.chamber.x, y: W.chamber.y, z: W.chamber.z, r: W.chamber.r },
      { id: 'grotto', x: W.grotto.x, y: W.grotto.y, z: W.grotto.z, r: W.grotto.r },
    ]);
    this.player = new Player(field);
    this.base = new Base({ scene, state: this.state, economy: this.eco, effects: this.effects, base: W.base, i18n: this.i18n, audio: this.audio, onCollidersChanged: () => this.refreshColliders() });
    this.base.build(this.r.quality === 'low' ? 0 : this.r.quality === 'medium' ? 3 : 5);
    if (!this.baseEventsBound) { bindBaseEvents({ onUpgrade: (id, l) => this.base.onUpgrade(id, l), updateStockpile: () => this.base.updateStockpile() }); this.baseEventsBound = true; }
    this.mining = new MiningSystem({
      field, chunks: this.chunks, props: this.props, effects: this.effects, pickups: this.pickups, discoveries: this.discoveries,
      audio: this.audio, state: this.state, base: W.base,
      haptic: (ms) => { if (this.settings.haptics) haptic(ms); },
      onPropsChanged: () => this.refreshColliders(),
    });
    this.workers = new Workers(this.state, this.eco);
    this.workers.refreshCandidates();
    this.agents = new WorkerAgents(scene, field, W.base, this.effects);
    this.agents.sync(this.state.workers.list, this.eco);
    this.state.vehicles ||= {};
    this.vehicle = new Vehicle(scene, field);
    this.vehicle.onBump = () => { this.audio.play('clang'); if (this.settings.haptics) haptic(30); };
    const vs = this.state.vehicles.snowmobile;
    if (vs && vs.owned) { this.vehicle.place(vs.x, vs.y, vs.z, vs.yaw); this.vehicle.obj.visible = true; }
    this.riding = false;
    this.refreshColliders();
    const p = this.state.player;
    if (p) this.player.setPose(p.x, p.y, p.z, p.yaw, p.pitch);
    else this.player.setPose(W.spawn.x, W.spawn.y, W.spawn.z, 0, -0.05);
    this.player.onStep = () => this.audio.play('step');
    this.vm.setTool(this.state.tool);
    this.worldDirty = false;
    console.info(`[ice-breaker] world built in ${Math.round(performance.now() - t0)} ms`);
  }

  disposeWorld() {
    const s = this.r.scene;
    this.chunks.dispose();
    for (const k in this.props.meshes) s.remove(this.props.meshes[k].mesh);
    for (const k in this.props.glows) s.remove(this.props.glows[k]);
    s.remove(this.effects.frag); s.remove(this.effects.points);
    for (const d of this.effects.decals) s.remove(d.mesh);
    for (const k in this.pickups.meshes) s.remove(this.pickups.meshes[k]);
    for (const it of this.discoveries.items) { s.remove(it.model); s.remove(it.hint); }
    s.remove(this.base.group);
    s.remove(this.agents.group);
    s.remove(this.vehicle.obj);
    for (const l of this.base.pool) s.remove(l);
  }

  refreshColliders() {
    if (!this.player) return;
    this.player.colliders = [...this.props.colliders(), ...this.base.colliders(), ...this.treeColliders()];
    if (this.vehicle) {
      this.vehicle.colliders = this.player.colliders;
      const vs = this.state.vehicles?.snowmobile;
      if (vs?.owned && !this.riding) this.player.colliders = [...this.player.colliders, { cyl: true, x: this.vehicle.pos.x, z: this.vehicle.pos.z, r: 0.75, y0: this.vehicle.pos.y - 0.5, y1: this.vehicle.pos.y + 1.1 }];
    }
    this.eco.cargoBonus = this.state.vehicles?.snowmobile?.owned ? VEHICLES.snowmobile.cargo[(this.state.vehicles.snowmobile.level || 1) - 1] : 0;
  }
  treeColliders() {
    if (!this._treeCol) this._treeCol = this.world.trees.map((t) => ({ cyl: true, x: t.x, z: t.z, r: 0.25 * t.s, y0: t.y - 1, y1: t.y + 5 * t.s }));
    return this._treeCol;
  }

  // ------------------------------------------------------------------ flow
  async startGame(fresh) {
    this.audio.unlock();
    if (fresh) {
      // First run: the world generated at boot is already pristine and bound to a fresh state.
      const pristine = !this.hasSave && !this.startedOnce;
      if (!pristine) {
        this.state = newState();
        this.eco = new Economy(this.state);
        this.ui.menuLoading(true);
        await new Promise((r) => setTimeout(r, 30));
        this._treeCol = null;
        this.buildWorld();
      }
      const sp = this.world.spawn;
      this.player.setPose(sp.x, sp.y, sp.z, 0, -0.05);
      await this.save(false);
      this.hasSave = true;
    } else {
      const fmt = (made) => Object.keys(made).map((k) => `${made[k]} ${this.i18n.t('res.' + k)}`).join(', ');
      const crew = fmt(this.workers.catchUp());
      const list = fmt(this.eco.tickProduction());
      if (crew) setTimeout(() => this.ui.toast(this.i18n.t('wk.away', { list: crew }), 'good'), 600);
      if (list) setTimeout(() => this.ui.toast(this.i18n.t('msg.offline', { list }), 'good'), 1400);
    }
    this.workers.w.last = Date.now();
    this.eco.refreshContracts();
    this.ui.hideMenu();
    this.ui.showHUD(true);
    this.ui.renderToolbar();
    this.vm.setTool(this.state.tool);
    this.playing = true;
    this.startedOnce = true;
    this.input.setEnabled(true);
    this.updateObjective(true);
  }

  async quitToMenu() {
    await this.save(false);
    this.closePanel();
    this.playing = false;
    this.input.setEnabled(false);
    this.ui.showHUD(false);
    this.ui.buildMenu(true);
  }

  openPanel(name, arg) {
    this.input.setEnabled(false);
    this.audio.setDrill(false);
    this.ui.open(name, arg);
  }
  closePanel() {
    this.ui.close();
    if (this.playing) this.input.setEnabled(true);
  }

  // ------------------------------------------------------------------ events
  bindEvents() {
    bus.on('discovered', (id) => {
      if (this.eco.discover(id)) {
        this.ui.flash();
        setTimeout(() => this.openPanel('discovery', { id }), 500);
        this.save(false);
      }
    });
    bus.on('place', (id) => {
      this.audio.play('discover');
      this.openPanel('discovery', { place: id });
      this.save(false);
    });
    bus.on('workers', (e) => {
      this.agents.sync(this.state.workers.list, this.eco);
      if (e.hired) { this.audio.play('build'); this.ui.toast(this.i18n.t('wk.hired', { name: e.hired.name }), 'good'); this.updateObjective(); }
      if (e.trained) { this.audio.play('coins'); this.ui.toast(this.i18n.t('wk.trained', { name: e.trained.name, lvl: e.trained.level }), 'good'); }
      this.ui.refreshPanel(['building', 'base']);
      this.save(false);
    });
    bus.on('revealed', () => this.ui.toast(this.i18n.t('msg.revealed'), 'good', 'revealed'));
    bus.on('firstResource', (res) => this.ui.toast(this.i18n.t('msg.first', { name: this.i18n.t('res.' + res) }), 'good'));
    bus.on('building', ({ id, level }) => {
      this.audio.play('build');
      this.ui.toast(level === 1 ? this.i18n.t('b.built', { name: this.i18n.t('b.' + id) }) : this.i18n.t('b.upgraded', { name: this.i18n.t('b.' + id), lvl: level }), 'good');
      this.save(false);
    });
    bus.on('contracts', (e) => { if (e && e.completed) { this.audio.play('coins'); this.ui.toast(this.i18n.t('con.done', { n: this.i18n.num(e.completed.reward) }), 'good'); this.save(false); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.playing) this.save(false); });
    window.addEventListener('pagehide', () => { if (this.playing) this.save(false); });
    window.addEventListener('resize', () => this.effects?.resize());
  }

  // ------------------------------------------------------------------ actions from UI
  upgrade(id) {
    if (!this.eco.requirementsMet(id) || !this.eco.upgrade(id)) { this.audio.play('error'); this.ui.toast(this.i18n.t('msg.cantAfford'), 'warn'); return; }
    if (id === 'storage' || id === 'cabin') this.refreshColliders();
    this.updateObjective();
    if (BUILDINGS[id] && this.eco.level(id) === 1) setTimeout(() => this.closePanel(), 350);
  }
  deposit() {
    if (!this.eco.level('storage')) return;
    const r = this.eco.deposit();
    const n = Object.values(r.moved).reduce((a, b) => a + b, 0);
    if (n) { this.audio.play('deposit'); this.ui.toast(this.i18n.t('storage.deposited', { n }), 'good'); }
    if (r.earned) { this.audio.play('coins'); this.ui.toast(this.i18n.t('storage.autoSold', { n: this.i18n.num(r.earned) }), 'good'); this.onSale(); }
    if (r.overflow) this.ui.toast(this.i18n.t('storage.full'), 'warn');
    this.save(false);
  }
  onSale() { this.state.objectives.sold = true; this.updateObjective(); }
  buyTool(id) {
    if (this.eco.buyTool(id)) {
      this.audio.play('build');
      this.ui.toast(this.i18n.t('work.bought', { name: this.i18n.t('tool.' + id) }), 'good');
      this.equip(id);
      this.save(false);
    } else { this.audio.play('error'); this.ui.toast(this.i18n.t('msg.cantAfford'), 'warn'); }
  }
  equip(id) {
    if (!this.state.tools.includes(id)) return;
    this.state.tool = id;
    this.vm.setTool(id);
    this.ui.renderToolbar();
    this.ui.flashToolName();
    this.audio.play('ui');
  }
  buyVehicle() {
    const V = VEHICLES.snowmobile;
    const st = (this.state.vehicles.snowmobile ||= { owned: false, level: 1 });
    if (st.owned) {
      const cost = V.upgrades[st.level];
      if (!cost || !this.eco.pay(cost)) { this.audio.play('error'); this.ui.toast(this.i18n.t('msg.cantAfford'), 'warn'); return; }
      st.level++;
      this.audio.play('build');
      this.ui.toast(this.i18n.t('veh.upgraded', { lvl: st.level }), 'good');
    } else {
      if (this.eco.level('workshop') < V.requires.workshop || !this.eco.pay(V.cost)) { this.audio.play('error'); this.ui.toast(this.i18n.t('msg.cantAfford'), 'warn'); return; }
      st.owned = true; st.level = 1;
      const n = this.base.nodes.workshop;
      const side = new THREE.Vector3(Math.cos(n.rot), 0, -Math.sin(n.rot));
      const p = n.interact.clone().addScaledVector(side, 3.2);
      this.vehicle.place(p.x, this.vehicle.ground(p.x, p.y + 2, p.z), p.z, n.rot);
      this.vehicle.obj.visible = true;
      this.audio.play('build');
      this.ui.toast(this.i18n.t('veh.bought'), 'good');
    }
    this.refreshColliders();
    this.ui.refreshPanel(['building']);
    this.save(false);
  }
  mount() {
    this.riding = true;
    this.vehicle.camYaw = 0;
    this.input.mining = false;
    this.refreshColliders();
    this.vehicle.headlight.intensity = this.r.quality === 'low' ? 0 : 30;
    this.vehicle.rider.visible = true;
  }
  dismount() {
    const V = this.vehicle;
    const right = new THREE.Vector3(Math.cos(V.yaw), 0, -Math.sin(V.yaw));
    let p = V.pos.clone().addScaledVector(right, -1.6);
    if (this.world.field.sample(p.x, p.y + 1, p.z) > -0.3) p = V.pos.clone().addScaledVector(right, 1.6);
    this.player.setPose(p.x, V.ground(p.x, p.y + 2, p.z) + 0.05, p.z, V.yaw + Math.PI, -0.1);
    this.riding = false;
    V.v = 0;
    V.headlight.intensity = 0;
    V.rider.visible = false;
    this.audio.setEngine(false);
    this.refreshColliders();
  }
  hire(id) {
    const r = this.workers.hire(id);
    if (r === 'full') { this.audio.play('error'); this.ui.toast(this.i18n.t('wk.full'), 'warn'); }
    else if (r !== true) { this.audio.play('error'); this.ui.toast(this.i18n.t('msg.cantAfford'), 'warn'); }
  }
  deliver(id) { if (!this.eco.deliverContract(id)) this.audio.play('error'); else this.updateObjective(); }

  setSetting(key, v) {
    const S = this.settings;
    if (v === 'true') v = true; if (v === 'false') v = false;
    S[key] = v;
    saveSettings(S);
    if (['master', 'sfx', 'music', 'ambient'].includes(key)) this.audio.setVolumes({ [key]: +v });
    if (key === 'quality') this.applyQuality(true);
    if (['sensitivity', 'invertY', 'joySize'].includes(key)) this.applyInputSettings();
    if (key === 'lang') {
      this.i18n.set(v);
      this.ui.buildHUD();
      this.ui.showHUD(this.playing);
      this.ui.lastObjective = -1;
      if (!this.playing) this.ui.buildMenu(this.hasSave);
      // rebuild signs in the new language
      if (this.base) for (const id in this.base.nodes) this.base.placeBuilding(id, this.state.buildings[id] || 0, false);
    }
  }
  applyInputSettings() {
    this.input.sensitivity = +this.settings.sensitivity;
    this.input.invertY = !!this.settings.invertY;
    this.input.joyRadius = 56 * (+this.settings.joySize || 1);
  }
  applyQuality(live) {
    let q = this.settings.quality;
    if (q === 'auto') q = this.autoQuality || (this.isMobile ? 'medium' : 'high');
    const Q = this.r.setQuality(q);
    if (this.env) {
      this.env.setShadowSize(Q.shadows ? Q.shadowSize : 0);
      if (live) this.env.buildSnowfall(Q.snow);
    }
    if (this.chunks) this.chunks.drawDistance = Q.draw;
    if (live && this.base) this.base.setLightCount(q === 'low' ? 0 : q === 'medium' ? 3 : 5);
    if (this.r.scene.fog) this.r.scene.fog.density = q === 'low' ? 0.011 : 0.0085;
  }

  async save(manual) {
    if (!this.state || !this.player) return;
    const p = this.player;
    this.state.player = { x: +p.pos.x.toFixed(2), y: +(p.pos.y + 0.05).toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3), region: 'valley' };
    this.state.world.props = this.props.serialize();
    const vs = this.state.vehicles?.snowmobile;
    if (vs?.owned) Object.assign(vs, { x: +this.vehicle.pos.x.toFixed(2), y: +this.vehicle.pos.y.toFixed(2), z: +this.vehicle.pos.z.toFixed(2), yaw: +this.vehicle.yaw.toFixed(3) });
    if (this.riding) Object.assign(this.state.player, { x: this.state.player.x + 1.5, y: this.state.player.y + 0.5 });
    this.state.world.pickups = this.pickups.serialize();
    this.lastSave = performance.now();
    const ok = await this.saves.save(this.state);
    if (ok) {
      this.lastSaveAt = new Date();
      if (manual) { this.ui.toast(this.i18n.t('pause.saved'), 'good'); this.ui.refreshPanel(['settings', 'building']); }
    }
  }
  lastSaveText() { return this.lastSaveAt ? `${this.i18n.t('msg.saved')}: ${this.lastSaveAt.toLocaleTimeString()}` : ''; }
  async importSave() {
    const s = await this.saves.importFile();
    if (!s) { this.ui.alert(this.i18n.t('set.importFail')); return; }
    await this.saves.save(s);
    location.reload();
  }
  async wipeSave() {
    await this.saves.wipe();
    location.reload();
  }

  // ------------------------------------------------------------------ progression
  objectiveIndex() {
    const s = this.state, e = this.eco;
    if (!s.stats.broken) return 0;
    if ((s.objectives.ice || 0) < 20) return 1;
    if (!s.objectives.sold) return 2;
    if (!e.level('storage')) return 3;
    if (!e.level('workshop')) return 4;
    if (!s.tools.includes('reinforced_pickaxe')) return 5;
    if (!e.level('crusher')) return 6;
    if (!s.workers || !s.workers.list.length) return 7;
    if (!s.world.places.chamber) return 8;
    if (!Object.keys(s.collection).length) return 9;
    if (!s.contracts.done) return 10;
    if (!e.level('purifier') || !e.level('smelter')) return 11;
    return 12;
  }
  updateObjective(silent) {
    const i = this.objectiveIndex();
    if (i !== this.objective && !silent) this.audio.play('coins');
    this.objective = i;
    const W = this.world, B = W.base;
    const bpos = (id) => ({ x: B.x + BUILDINGS[id].pos[0], z: B.z + BUILDINGS[id].pos[1] });
    const targets = { 2: bpos('sales'), 3: bpos('storage'), 4: bpos('workshop'), 5: bpos('workshop'), 6: bpos('crusher'), 7: bpos('barracks'), 8: W.entrance, 10: bpos('sales'), 11: bpos('purifier') };
    this.objTarget = targets[i] || null;
  }

  // ------------------------------------------------------------------ loop
  loop() {
    requestAnimationFrame(() => this.loop());
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastT) / 1000);
    this.lastT = now;
    shared.time.value += dt;
    this.measureFps(dt);
    if (this.playing) this.updatePlaying(dt);
    else this.updateMenu(dt);
    const cam = this.r.camera;
    this.effects.update(dt);
    this.props.update(dt);
    this.discoveries.update(dt, this.player.pos);
    this.base.update(dt, cam.position);
    this.agents.update(dt, cam.position);
    this.env.update(cam.position);
    this.chunks.updateVisibility(cam.position);
    this.r.vmCamera.position.set(0, 0, 0);
    this.r.renderer.info.reset();
    this.r.render(this.playing && !this.ui.isOpen() && !this.riding);
  }

  updateMenu(dt) {
    this.menuT += dt * 0.05;
    const B = this.world.base;
    const cam = this.r.camera;
    const a = this.menuT + 2.2;
    cam.position.set(B.x + Math.sin(a) * 46, B.y + 15 + Math.sin(this.menuT * 2) * 2, B.z + Math.cos(a) * 46);
    cam.lookAt(B.x, B.y + 3, B.z);
    // shift the view so the logo side stays clear
    cam.rotateY(0.3);
    this.pickups.update(dt, this.player.pos, () => 0, () => {});
  }

  updatePlaying(dt) {
    const s = this.state;
    const inp = this.input.poll();
    s.stats.playTime += dt;
    const panelOpen = this.ui.isOpen();
    if (!panelOpen) {
      for (const k of inp.pressed) {
        if (k.startsWith('tool')) { const id = s.tools[+k.slice(4) - 1]; if (id) this.equip(id); }
      }
      if (inp.pressed.has('inventory')) this.openPanel('inventory');
      if (inp.pressed.has('menu')) this.openPanel('pause');
    } else if (inp.pressed.has('menu')) this.closePanel();
    const T = TOOLS[s.tool];
    if (this.riding) {
      const V = VEHICLES.snowmobile, lvl = s.vehicles.snowmobile.level || 1;
      this.vehicle.update(dt, inp, V.speed[lvl - 1]);
      this.player.pos.copy(this.vehicle.pos);
      this.vehicle.applyCamera(this.r.camera);
      this.audio.setEngine(true, Math.abs(this.vehicle.v) / V.speed[lvl - 1]);
      this.mining.target = null;
      if (inp.pressed.has('interact')) this.dismount();
    } else {
      this.player.update(dt, inp);
      if (this.player.pos.y < -4) { const sp = this.world.spawn; this.player.setPose(sp.x, sp.y, sp.z, 0, 0); }
      this.player.applyCamera(this.r.camera, this.mining.shake);
      const mining = !panelOpen && inp.mining;
      this.mining.update(dt, mining, this.r.camera, this.vm);
      this.audio.setDrill(mining && T.auto && !!this.mining.target, T.anim);
      this.vm.update(dt, inp.look, this.player.bob, this.player.bobAmp);
    }

    // pickups → backpack
    this.pickups.update(dt, this.player.pos, (id, n = 1) => Math.min(n, this.eco.backpackFree()), (id, n) => {
      const took = this.eco.add(id, n, 'backpack');
      if (took) {
        this.ui.feed(id, took);
        this.audio.play('pickup', { tier: RESOURCES[id].tier });
        if (id === 'common_ice') { s.objectives.ice = (s.objectives.ice || 0) + took; }
        this.updateObjective();
      }
    });
    if (this.eco.backpackFree() <= 0 && this.pickups.items.some((i) => i.p.distanceTo(this.player.pos) < 4)) this.ui.toast(this.i18n.t('hud.full'), 'warn', 'full');

    // interaction
    let interact = null;
    if (this.riding) interact = { id: 'vehicle', label: 'veh.exit', name: 'veh.snowmobile' };
    else if (!panelOpen && s.vehicles?.snowmobile?.owned && this.vehicle.pos.distanceTo(this.player.pos) < 2.6) {
      interact = { id: 'vehicle', label: 'veh.ride', name: 'veh.snowmobile' };
      if (inp.pressed.has('interact')) { this.mount(); inp.pressed.delete('interact'); }
    }
    if (!panelOpen && !this.riding && !interact) {
      let best = 9;
      for (const it of this.base.interactables()) {
        const d = Math.hypot(it.pos.x - this.player.pos.x, it.pos.z - this.player.pos.z);
        if (d < it.r && d < best && Math.abs(it.pos.y - this.player.pos.y - 1) < 3) { best = d; interact = it; }
      }
      if (interact && inp.pressed.has('interact')) {
        this.openPanel('building', interact.id);
        if (interact.id === 'storage' && this.eco.level('storage') && this.eco.total('backpack')) this.deposit();
      }
    }

    // periodic systems
    this.prodTimer += dt;
    if (this.prodTimer > 1) {
      this.workers.tick(this.prodTimer);
      this.workers.w.last = Date.now();
      this.prodTimer = 0;
      this.eco.tickProduction();
      this.ui.refreshPanel(['building', 'base']);
      if (this.ui.panel === 'building' && this.ui.panelArg === 'sales' && this.ui.salesTab === 'contracts') this.ui.refreshPanel(['building']);
      if (this.ui.panel === 'contracts') this.ui.refreshPanel(['contracts']);
    }
    this.respawnTimer += dt;
    if (this.respawnTimer > 20) { this.respawnTimer = 0; if (this.props.respawnTick(Date.now())) this.refreshColliders(); }
    if (performance.now() - this.lastSave > AUTOSAVE_MS) this.save(false);
    if (this._objTick === undefined || (this._objTick += dt) > 1) { this._objTick = 0; this.updateObjective(); }

    const tgt = this.mining.target;
    let tinfo = null;
    if (tgt && !panelOpen) {
      if (tgt.kind === 'terrain') {
        const sp = this.mining.spots.find((sp) => Math.hypot(sp.x - tgt.p.x, sp.y - tgt.p.y, sp.z - tgt.p.z) < 0.62);
        tgt.dmg = sp ? sp.dmg / (MATERIALS[sp.mat]?.hardness || 3) : 0;
      }
      tinfo = this.ui.targetName(tgt);
    }
    this.ui.updateHUD(dt, {
      yaw: this.player.yaw, pos: this.player.pos, base: this.world.base, objTarget: this.objTarget, target: tinfo,
      interact, objective: this.objective, riding: this.riding, fps: this.settings.showFps ? this.fps.value : 0,
    });
  }

  measureFps(dt) {
    const f = this.fps;
    f.frames++; f.t += dt;
    if (f.t >= 1) {
      f.value = Math.round(f.frames / f.t);
      f.frames = 0; f.t = 0;
      // automatic quality: step down if we stay below 38 fps
      if (this.settings.quality === 'auto' && this.playing) {
        f.low = f.value < 38 ? f.low + 1 : Math.max(0, f.low - 1);
        if (f.low >= 4) {
          f.low = 0;
          const cur = this.r.quality;
          if (cur === 'high') { this.autoQuality = 'medium'; this.applyQuality(true); }
          else if (cur === 'medium') { this.autoQuality = 'low'; this.applyQuality(true); }
          else if (this.r.dynamicScale > 0.7) { this.r.dynamicScale -= 0.1; this.r.resize(); }
        }
      }
    }
  }
}
