// Game orchestrator: owns systems, the main loop, state transitions, saving and progression.
import * as THREE from 'three';
import { Renderer, QUALITY } from '../render/Renderer.js';
import { Environment } from '../render/Environment.js';
import { createTerrainMaterial, shared, makeDetailTexture } from '../render/materials.js';
import { renderIcons } from '../render/IconRenderer.js';
import { buildDiscoveryModel } from '../render/resourceModels.js';
import { generateRegion } from '../world/RegionGen.js';
import { REGIONS } from '../data/regions.js';
import { buildStructure } from '../world/Structures.js';
import { ChunkManager } from '../world/ChunkManager.js';
import { Props } from '../world/Props.js';
import { Discoveries } from '../world/Discoveries.js';
import { Player } from '../player/Player.js';
import { Input } from '../player/Input.js';
import { ViewModel } from '../player/ViewModel.js';
import { CameraRig } from '../player/CameraRig.js';
import { Avatar } from '../player/Avatar.js';
import { MiningSystem } from '../mining/MiningSystem.js';
import { Effects } from '../mining/Effects.js';
import { Pickups } from '../mining/Pickups.js';
import { Economy, newState } from '../economy/Economy.js';
import { Base, bindBaseEvents, glowSprite } from '../base/Base.js';
import { textSprite } from '../base/BuildingModels.js';
import { Workers } from '../economy/Workers.js';
import { Research } from '../economy/Research.js';
import { Expeditions } from '../economy/Expeditions.js';
import { WorkerAgents } from '../base/WorkerAgents.js';
import { Vehicle, VEHICLES, VEHICLE_ORDER } from '../player/Vehicle.js';
import { BUILDINGS } from '../data/buildings.js';
import { RESOURCES } from '../data/resources.js';
import { TOOLS } from '../data/tools.js';
import { MATERIALS } from '../data/materials.js';
import { COLLECTION } from '../data/collection.js';
import { Audio } from '../audio/Audio.js';
import { SaveSystem, loadSettings, saveSettings } from '../save/SaveSystem.js';
import { UI } from '../ui/UI.js';
import { I18n } from '../ui/i18n.js';
import { haptic } from '../util/haptics.js';
import { Loader } from '../ui/Loader.js';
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
    Loader.setLang(this.i18n.lang);
    Loader.progress(0.05, 'tex');
    await Loader.frame();
    makeDetailTexture();
    Loader.progress(0.18, 'sky');
    await Loader.frame();
    const env = (this.env = new Environment(this.r.renderer, this.r.scene));
    this.applyQuality();
    env.bakeEnvMap();
    // image-based lighting for every material (buildings, vehicles, crew)
    this.r.scene.environment = env.envMap;
    this.r.scene.environmentIntensity = 0.38;
    env.buildMountains(80, 80);
    env.buildSnowfall(QUALITY[this.r.quality].snow);
    this.terrainMat = createTerrainMaterial(env.envMap);
    Loader.progress(0.32, 'icons');
    await Loader.frame();
    this.icons = renderIcons(this.r.renderer, env.envMap);
    this.vm = new ViewModel(this.r.vmScene);
    this.r.vmScene.environment = env.envMap;
    this.headlamp = new THREE.PointLight(0xfff0d8, 0, 22, 1.4);
    this.r.scene.add(this.headlamp);
    // tycoon camera + visible character
    this.rig = new CameraRig(null);
    this.avatar = new Avatar(this.r.scene);
    this.avatar.setVisible(false);
    this.aim = { position: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), getWorldDirection(v) { return v.copy(this.dir); } };
    this.raycaster = new THREE.Raycaster();
    Loader.progress(0.45, 'save');
    await Loader.frame();
    const saved = await this.saves.load();
    this.hasSave = !!saved;
    this.state = saved || newState();
    this.eco = new Economy(this.state);
    Loader.progress(0.55, 'world');
    await Loader.frame();
    this.buildWorld();
    Loader.progress(0.9, 'base');
    await Loader.frame();
    this.ui.buildHUD();
    this.ui.buildMenu(this.hasSave);
    this.loop();
    // compile shaders and warm up the first frames behind the loader
    this.r.renderer.compile(this.r.scene, this.r.camera);
    await Loader.frame();
    Loader.progress(1, 'ready');
    await new Promise((r) => setTimeout(r, 350));
    Loader.done();
    window.__game = this; // handy for debugging & automated tests
  }

  // World state for a region: the valley keeps the legacy `state.world` slot.
  wstate(id = this.region) {
    if (id === 'valley') return this.state.world;
    this.state.regions ||= {};
    return (this.state.regions[id] ||= { carves: [], props: {}, pickups: [], places: {} });
  }

  buildWorld(regionId) {
    const t0 = performance.now();
    if (this.world) this.disposeWorld();
    this.state.unlocked ||= { valley: true };
    const region = (this.region = regionId || (this.state.unlocked[this.state.region] ? this.state.region : 'valley') || 'valley');
    this.state.region = region;
    const ws = this.wstate(region);
    const W = (this.world = generateRegion(region));
    const field = W.field;
    MiningSystem.replay(field, ws.carves);
    this.env.setMood(REGIONS[region].mood, { x: field.sx / 2 - 80, z: field.sz / 2 - 80 });
    const scene = this.r.scene;
    this.chunks = new ChunkManager(scene, field, this.terrainMat);
    this.chunks.buildAll();
    this.chunks.drawDistance = QUALITY[this.r.quality].draw;
    if (W.trees.length) this.trees = this.env.buildTrees(W.trees);
    if (region === 'valley') { if (!this.env.outerForest) this.env.placeOuterForest(); this.env.outerForest.visible = true; }
    else if (this.env.outerForest) this.env.outerForest.visible = false;
    this.props = new Props(scene, this.env.envMap);
    this.props.build(W.props, ws.props);
    this.structures = (W.structures || []).map((st) => { const b = buildStructure(st); scene.add(b.obj); return b; });
    this.outpost = W.outpost ? this.buildOutpost(W.outpost) : null;
    this.zoneSigns = (W.zones || []).map((z) => {
      const sg = textSprite([this.i18n.t('zone.' + z.id)], { scale: 2.6, height: 110, accent: '#4fd8ff' });
      sg.position.set(z.x, z.y + 4.2, z.z);
      scene.add(sg);
      return sg;
    });
    this.effects = new Effects(scene, field, this.env.envMap);
    this.pickups = new Pickups(scene, field, this.env.envMap);
    this.pickups.restore(ws.pickups);
    this.discoveries = new Discoveries(scene, field, this.state);
    this.discoveries.ws = ws;
    this.discoveries.build(W.buried, W.chamber ? [
      { id: 'chamber', x: W.chamber.x, y: W.chamber.y, z: W.chamber.z, r: W.chamber.r },
      { id: 'grotto', x: W.grotto.x, y: W.grotto.y, z: W.grotto.z, r: W.grotto.r },
    ] : W.places);
    this.player = new Player(field);
    const baseC = W.base || { x: W.spawn.x, y: W.spawn.y, z: W.spawn.z, r: 0 };
    this.base = new Base({ scene, state: this.state, economy: this.eco, effects: this.effects, base: baseC, i18n: this.i18n, audio: this.audio, onCollidersChanged: () => this.refreshColliders(), makeExhibit: (id) => buildDiscoveryModel(id) });
    if (W.base) this.base.build(this.r.quality === 'low' ? 0 : this.r.quality === 'medium' ? 3 : 5);
    if (!this.baseEventsBound) { bindBaseEvents({ onUpgrade: (id, l) => { if (this.region === 'valley') this.base.onUpgrade(id, l); }, updateStockpile: () => this.base.updateStockpile(), rebuildConveyors: () => this.base.rebuildConveyors(), updateMuseum: () => this.base.updateMuseum() }); this.baseEventsBound = true; }
    this.mining = new MiningSystem({
      field, chunks: this.chunks, props: this.props, effects: this.effects, pickups: this.pickups, discoveries: this.discoveries,
      audio: this.audio, state: this.state, base: baseC, wstate: ws, bonus: (k) => this.researchBonus(k), nodesOnly: true,
      haptic: (ms) => { if (this.settings.haptics) haptic(ms); },
      onPropsChanged: () => this.refreshColliders(),
    });
    this.research = new Research(this.state, this.eco);
    this.eco.research = this.research;
    this.expeditions = new Expeditions(this.state, this.eco, this);
    this.workers = new Workers(this.state, this.eco);
    this.workers.refreshCandidates();
    this.agents = new WorkerAgents(scene, field, baseC, this.effects);
    if (W.base) this.agents.sync(this.state.workers.list, this.eco);
    this.state.vehicles ||= {};
    this.vehicles = new Map();
    for (const type of VEHICLE_ORDER) {
      const vs = this.state.vehicles[type];
      if (vs && vs.owned && (vs.region || 'valley') === region) this.spawnVehicle(type, vs);
    }
    this.ride = null;
    this.riding = false;
    this.refreshColliders();
    const p = this.state.player;
    if (p && (p.region || 'valley') === region) this.player.setPose(p.x, p.y, p.z, p.yaw, p.pitch);
    else this.player.setPose(W.spawn.x, W.spawn.y, W.spawn.z, 0, -0.05);
    this.player.onStep = () => this.audio.play('step');
    this.player.tycoon = true;
    this.rig.setField(field);
    this.rig.snap(this.player.pos);
    this.goal = null;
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
    for (const it of this.discoveries.items) { s.remove(it.model); s.remove(it.hint); if (it.mound) s.remove(it.mound); }
    s.remove(this.base.group);
    s.remove(this.agents.group);
    for (const v of this.vehicles.values()) s.remove(v.obj);
    for (const l of this.base.pool) s.remove(l);
    for (const st of this.structures || []) s.remove(st.obj);
    if (this.outpost) s.remove(this.outpost);
    for (const z of this.zoneSigns || []) s.remove(z);
    if (this.trees) { s.remove(this.trees); this.trees = null; }
    this._treeCol = null;
  }

  buildOutpost(p) {
    const g = new THREE.Group();
    const canvas = new THREE.MeshStandardMaterial({ color: 0xe0772a, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c222b, roughness: 0.7 });
    const tent = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2.2, 4), canvas);
    tent.rotation.y = Math.PI / 4; tent.position.set(-1.8, 1.1, -0.8); tent.castShadow = true; g.add(tent);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6), dark); pole.position.y = 1.5; g.add(pole);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: 0xff8a20, emissiveIntensity: 3 }));
    beacon.position.y = 3.05; g.add(beacon);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: 0x7a5236 })); crate.position.set(0.9, 0.3, 0.3); g.add(crate);
    const gl = glowSprite(0xffa040, 3, 0.9); gl.position.y = 3.05; g.add(gl);
    g.position.set(p.x, p.y, p.z);
    this.r.scene.add(g);
    g.userData.interact = new THREE.Vector3(p.x, p.y + 1, p.z);
    return g;
  }

  // Travel to another region through the World Map.
  async travel(id) {
    if (!this.state.unlocked?.[id] || id === this.region) return;
    this.closePanel();
    const riding = this.ride;
    const vs = riding ? this.state.vehicles[riding] : null;
    if (riding) { vs.region = id; this.dismount(); }
    await this.save(false);
    this.ui.loading(true, this.i18n.t('map.travelling', { name: this.i18n.t('region.' + id) }));
    await Loader.frame(); await Loader.frame();
    this.buildWorld(id);
    const sp = this.world.spawn;
    this.player.setPose(sp.x, sp.y, sp.z, sp.yaw || 0, -0.05);
    if (riding && vs) { const v = this.vehicles.get(riding) || this.spawnVehicle(riding, vs); v.place(sp.x + 4, v.ground(sp.x + 4, sp.y + 3, sp.z), sp.z, 0); this.refreshColliders(); }
    this.ui.loading(false);
    this.ui.toast(this.i18n.t('region.' + id), 'good');
    this.updateObjective(true);
    this.save(false);
  }

  unlockRegion(id) {
    const R = REGIONS[id];
    if (!this.regionRequirementsMet(id) || !this.eco.pay(R.unlock)) { this.audio.play('error'); this.ui.toast(this.i18n.t('msg.cantAfford'), 'warn'); return; }
    this.state.unlocked[id] = Date.now();
    this.audio.play('discover');
    this.ui.toast(this.i18n.t('map.unlocked', { name: this.i18n.t('region.' + id) }), 'good');
    this.ui.refreshPanel(['map']);
    this.save(false);
  }

  regionRequirementsMet(id) {
    const req = REGIONS[id].requires || {};
    if (req.place && !this.state.world.places[req.place]) return false;
    if (req.research && !(this.state.research?.done || {})[req.research]) return false;
    if (req.workshop && this.eco.level('workshop') < req.workshop) return false;
    return true;
  }

  refreshColliders() {
    if (!this.player) return;
    this.player.colliders = [...this.props.colliders(), ...this.base.colliders(), ...this.treeColliders(), ...(this.structures || []).flatMap((s) => s.colliders)];
    const statics = this.player.colliders;
    const parked = [];
    for (const v of this.vehicles?.values() || []) {
      if (v.type === this.ride) continue;
      parked.push({ cyl: true, x: v.pos.x, z: v.pos.z, r: v.radius * 0.85, y0: v.pos.y - 0.5, y1: v.pos.y + 1.5 });
    }
    for (const v of this.vehicles?.values() || []) v.colliders = v.type === this.ride ? [...statics, ...parked] : statics;
    this.player.colliders = [...statics, ...parked];
    const act = this.state.activeVehicle && this.state.vehicles?.[this.state.activeVehicle]?.owned ? this.state.activeVehicle : VEHICLE_ORDER.find((t) => this.state.vehicles?.[t]?.owned);
    this.eco.cargoBonus = act ? VEHICLES[act].cargo[(this.state.vehicles[act].level || 1) - 1] : 0;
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
        Loader.busy(this.i18n.lang === 'en' ? 'Preparing a new expedition' : 'Preparando una nueva expedición');
        await Loader.frame(); await Loader.frame();
        this._treeCol = null;
        this.buildWorld();
        Loader.done();
      }
      const sp = this.world.spawn;
      this.player.setPose(sp.x, sp.y, sp.z, 0, -0.05);
      await this.save(false);
      this.hasSave = true;
    } else {
      const fmt = (made) => Object.keys(made).map((k) => `${made[k]} ${this.i18n.t('res.' + k)}`).join(', ');
      this.research.tick();
      this.expeditions.tick();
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
    setTimeout(() => this.ui.toast(this.i18n.t('hint.controls'), 'good'), 900);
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
    bus.on('research', (e) => {
      if (e.done) { this.audio.play('discover'); this.ui.toast(this.i18n.t('rs.done', { name: this.i18n.t('rs.' + e.done) }), 'good'); this.refreshColliders(); this.save(false); }
      this.ui.refreshPanel(['building', 'map']);
    });
    bus.on('expeditions', (e) => {
      for (const f of e.finished || []) {
        this.audio.play('coins');
        this.ui.toast(this.i18n.t('ex.back', { name: this.i18n.t('region.' + f.dest) }), 'good');
        if (f.rewards.item) setTimeout(() => this.openPanel('discovery', { id: f.rewards.item }), 400);
        if (f.rewards.unlocked) this.ui.toast(this.i18n.t('map.unlocked', { name: this.i18n.t('region.' + f.rewards.unlocked) }), 'good');
      }
      if (this.region === 'valley') this.agents.sync(this.state.workers.list, this.eco);
      this.workers.updateBoosts();
      this.ui.refreshPanel(['building', 'map']);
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
    if (BUILDINGS[id] && this.eco.level(id) === 1 && this.ui.panel === 'building') setTimeout(() => this.closePanel(), 350);
    this.ui.refreshPanel(['shop']);
  }
  deposit() {
    if (!this.eco.level('storage')) return;
    const r = this.eco.deposit();
    const n = Object.values(r.moved).reduce((a, b) => a + b, 0);
    if (n) { this.audio.play('deposit'); this.ui.toast(this.i18n.t('storage.deposited', { n }), 'good', 'dep'); }
    if (r.earned) { this.audio.play('coins'); this.ui.toast(this.i18n.t('storage.autoSold', { n: this.i18n.num(r.earned) }), 'good'); this.onSale(); }
    if (r.overflow) this.ui.toast(this.i18n.t('storage.full'), 'warn', 'stfull');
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
  // Screen tap → world: choose what the player should walk to and/or mine.
  handleTap(tap) {
    const c = this.r.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((tap.x - c.left) / c.width) * 2 - 1, -((tap.y - c.top) / c.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.r.camera);
    const o = this.raycaster.ray.origin, d = this.raycaster.ray.direction;
    if (this.world.base) {
      const b = this.base.pick(this.raycaster.ray);
      const th0 = this.world.field.raycast(o.x, o.y, o.z, d.x, d.y, d.z, 140);
      if (b && (!th0 || b.dist < th0.t + 0.5)) { this.audio.play('ui'); this.openPanel('building', b.id); return; }
    }
    const f = this.world.field;
    const th = f.raycast(o.x, o.y, o.z, d.x, d.y, d.z, 140);
    const ph = this.props.raycast(o, d, th ? th.t : 140);
    const dh = this.discoveries.raycast(o, d, th ? th.t + 0.3 : 140);
    let goal = null;
    if (ph) goal = { prop: ph.prop, mine: true };
    else if (dh) goal = { item: dh.item, point: o.clone().addScaledVector(d, dh.t), mine: true };
    else if (th) {
      const p = new THREE.Vector3(th.x, th.y, th.z);
      const n = { x: 0, y: 0, z: 0 }; f.normal(p.x, p.y, p.z, n);
      const m = f.materialAt(p.x - n.x * 0.3, p.y - n.y * 0.3, p.z - n.z * 0.3);
      void m;
      goal = { point: new THREE.Vector3(th.x, th.y, th.z), mine: false };
    }
    if (!goal) return;
    goal.time = 0; goal.swings = 0;
    this.goal = goal;
    // little marker where the player tapped
    const mp = goal.prop ? new THREE.Vector3(goal.prop.x, goal.prop.y + 0.1, goal.prop.z) : goal.point;
    this.effects.spawnParticles(mp, { x: 0, y: 1, z: 0 }, goal.mine ? 0xffb547 : 0x8fe3ff, 10, { speed: 1.6, size: 0.09, life: 0.6, gravity: 0.2, alpha: 1 });
    this.audio.play('ui');
  }

  // Nearest buried discovery, shown on the compass with the scanner research or the exploration crawler.
  scanTarget() {
    const crawler = this.ride === 'crawler';
    if (!crawler && !this.research.unlocked('scanner')) return null;
    const range = crawler ? 70 : 40;
    let best = null, bd = range;
    for (const it of this.discoveries.items) {
      if (it.done) continue;
      const d = Math.hypot(it.x - this.player.pos.x, it.z - this.player.pos.z);
      if (d < bd) { bd = d; best = it; }
    }
    return best ? { x: best.x, z: best.z, d: bd } : null;
  }

  claimCollection(cat) {
    const items = Object.keys(COLLECTION).filter((id) => COLLECTION[id].cat === cat);
    if (this.state.museumClaims[cat] || !items.every((id) => this.state.collection[id]) || !this.eco.level('museum')) return;
    const mult = BUILDINGS.museum.effect[this.eco.level('museum') - 1];
    const reward = Math.round(items.reduce((a, id) => a + COLLECTION[id].reward, 0) * 0.5 * mult);
    this.state.museumClaims[cat] = Date.now();
    this.eco.earn(reward, 'collection');
    this.audio.play('discover');
    this.ui.toast(this.i18n.t('mu.claimed', { cat: this.i18n.t('col.' + cat), n: this.i18n.num(reward) }), 'good');
    this.ui.refreshPanel(['building']);
    this.save(false);
  }

  researchBonus(key) { return this.research ? this.research.bonus(key) : 0; }

  spawnVehicle(type, vs) {
    const v = new Vehicle(this.r.scene, this.world.field, type);
    v.onBump = () => { this.audio.play('clang'); if (this.settings.haptics) haptic(30); };
    v.place(vs.x, vs.y, vs.z, vs.yaw || 0);
    v.obj.visible = true;
    this.vehicles.set(type, v);
    return v;
  }

  vehicleAvailable(type) {
    const req = VEHICLES[type].requires;
    for (const k in req) {
      if (k === 'research') { if (!(this.state.research?.done || {})[req.research]) return false; }
      else if (this.eco.level(k) < req[k]) return false;
    }
    return true;
  }

  // A parking spot next to the garage (or the workshop before the garage exists).
  parkingSpot(type) {
    const id = this.eco.level('garage') ? 'garage' : 'workshop';
    const n = this.base.nodes[id];
    const i = VEHICLE_ORDER.indexOf(type);
    const side = new THREE.Vector3(Math.cos(n.rot), 0, -Math.sin(n.rot));
    const p = n.interact.clone().addScaledVector(side, (i % 2 ? -1 : 1) * (3.5 + Math.floor(i / 2) * 3.5));
    return p;
  }

  buyVehicle(type = 'snowmobile') {
    const V = VEHICLES[type];
    const st = (this.state.vehicles[type] ||= { owned: false, level: 1 });
    if (st.owned) {
      const cost = V.upgrades[st.level];
      if (!cost || !this.eco.pay(cost)) { this.audio.play('error'); this.ui.toast(this.i18n.t('msg.cantAfford'), 'warn'); return; }
      st.level++;
      this.audio.play('build');
      this.ui.toast(this.i18n.t('veh.upgraded', { name: this.i18n.t('veh.' + type), lvl: st.level }), 'good');
    } else {
      if (this.region !== 'valley' || !this.vehicleAvailable(type) || !this.eco.pay(V.cost)) { this.audio.play('error'); this.ui.toast(this.i18n.t('msg.cantAfford'), 'warn'); return; }
      st.owned = true; st.level = 1; st.region = 'valley';
      const p = this.parkingSpot(type);
      Object.assign(st, { x: p.x, y: p.y + 1, z: p.z, yaw: this.base.nodes[this.eco.level('garage') ? 'garage' : 'workshop'].rot });
      const v = this.spawnVehicle(type, st);
      v.place(p.x, v.ground(p.x, p.y + 2, p.z), p.z, st.yaw);
      this.state.activeVehicle = type;
      this.audio.play('build');
      this.ui.toast(this.i18n.t('veh.bought', { name: this.i18n.t('veh.' + type) }), 'good');
    }
    this.refreshColliders();
    this.ui.refreshPanel(['building']);
    this.save(false);
  }

  // Bring a vehicle back to the garage from wherever it was left.
  recallVehicle(type) {
    const st = this.state.vehicles[type];
    if (!st?.owned || this.region !== 'valley' || this.ride === type) return;
    const p = this.parkingSpot(type);
    let v = this.vehicles.get(type) || this.spawnVehicle(type, st);
    v.place(p.x, v.ground(p.x, p.y + 2, p.z), p.z, this.base.nodes[this.eco.level('garage') ? 'garage' : 'workshop'].rot);
    st.region = 'valley';
    this.refreshColliders();
    this.ui.toast(this.i18n.t('veh.recalled', { name: this.i18n.t('veh.' + type) }), 'good');
    this.save(false);
  }

  mount(type) {
    const v = this.vehicles.get(type);
    if (!v) return;
    this.ride = type;
    this.riding = true;
    this.state.activeVehicle = type;
    v.camYaw = 0;
    this.input.mining = false;
    v.headlight.intensity = this.r.quality === 'low' ? 0 : 40;
    v.rider.visible = true;
    this.refreshColliders();
  }
  dismount() {
    const V = this.vehicles.get(this.ride);
    if (!V) { this.ride = null; this.riding = false; return; }
    const right = new THREE.Vector3(Math.cos(V.yaw), 0, -Math.sin(V.yaw));
    const off = V.radius + 0.8;
    let p = V.pos.clone().addScaledVector(right, -off);
    if (this.world.field.sample(p.x, p.y + 1, p.z) > -0.3) p = V.pos.clone().addScaledVector(right, off);
    this.player.setPose(p.x, V.ground(p.x, p.y + 2, p.z) + 0.05, p.z, V.yaw + Math.PI, -0.1);
    this.ride = null;
    this.riding = false;
    V.v = 0;
    V.headlight.intensity = 0;
    V.rider.visible = false;
    this.audio.setEngine(false);
    this.refreshColliders();
  }

  // Excavator bucket / drill rig: carve the ice in front of (or below) the vehicle.
  vehicleDig(V, def) {
    const p = V.digPoint();
    V.digging = 0.4;
    let hit = 0;
    for (const n of this.props.list) {
      if (n.dead || Math.hypot(n.x - p.x, n.z - p.z) > def.r + 3.2) continue;
      const c = new THREE.Vector3(n.x, n.y + 0.6 * n.s, n.z);
      this.mining.hitProp({ prop: n, p: c, n: new THREE.Vector3(0, 1, 0) }, { power: 2.5 + def.r, yieldMul: def.yield * (1 + this.researchBonus('yield')), sound: 'hammer' });
      if (++hit >= 2) break;
    }
    if (hit) this.mining.addShake(0.3);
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
    if (this.r.scene.fog && this.env?.mood) this.r.scene.fog.density = this.env.mood.density * (q === 'low' ? 1.3 : 1);
  }

  async save(manual) {
    if (!this.state || !this.player) return;
    const p = this.player;
    this.state.player = { x: +p.pos.x.toFixed(2), y: +(p.pos.y + 0.05).toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3), region: this.region };
    const ws = this.wstate();
    ws.props = this.props.serialize();
    for (const v of this.vehicles.values()) {
      const vs = this.state.vehicles[v.type];
      if (vs) Object.assign(vs, { x: +v.pos.x.toFixed(2), y: +v.pos.y.toFixed(2), z: +v.pos.z.toFixed(2), yaw: +v.yaw.toFixed(3), region: this.region });
    }
    if (this.riding) Object.assign(this.state.player, { x: this.state.player.x + 1.5, y: this.state.player.y + 0.5 });
    ws.pickups = this.pickups.serialize();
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
    if (!B) { this.objTarget = null; return; }
    const bpos = (id) => ({ x: B.x + BUILDINGS[id].pos[0], z: B.z + BUILDINGS[id].pos[1] });
    const targets = { 2: bpos('sales'), 3: bpos('storage'), 4: bpos('workshop'), 5: bpos('workshop'), 6: bpos('crusher'), 7: bpos('barracks'), 8: W.entrance, 10: bpos('sales'), 11: bpos('purifier') };
    const field = (W.zones || []).find((z) => z.id === 'ice_field');
    if (field) targets[0] = targets[1] = { x: field.x, z: field.z };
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
    this.env.update(cam.position, this.playing ? this.player.pos : null);
    const mood = this.env.mood || {};
    this.headlamp.position.copy(cam.position);
    this.headlamp.intensity = this.playing && (mood.cave || mood.violet) ? 16 : 0;
    for (const st of this.structures || []) if (st.obj.userData.ring) st.obj.userData.ring.rotation.z += dt * 0.3;
    this.chunks.updateVisibility(cam.position);
    this.r.vmCamera.position.set(0, 0, 0);
    this.r.renderer.info.reset();
    this.r.render(false);
  }

  updateMenu(dt) {
    this.menuT += dt * 0.05;
    const B = this.base.c;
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
      if (inp.pressed.has('map')) this.openPanel('map');
      if (inp.pressed.has('shop')) this.openPanel('shop');
    } else if (inp.pressed.has('menu')) this.closePanel();
    const T = TOOLS[s.tool];
    if (this.riding) {
      const veh = this.vehicles.get(this.ride);
      const D = VEHICLES[this.ride], lvl = s.vehicles[this.ride].level || 1;
      const vmax = D.speed[lvl - 1] * (1 + this.researchBonus('vehicle'));
      // tycoon driving: the vehicle heads where you drag, like the character
      const mx = inp.move.x, my = inp.move.y, mag = Math.min(1, Math.hypot(mx, my));
      let vin = { ...inp, move: { x: 0, y: 0 } };
      if (mag > 0.1) {
        const sy = Math.sin(this.rig.yaw), cy = Math.cos(this.rig.yaw);
        const wx = -sy * my + cy * mx, wz = -cy * my - sy * mx;
        let diff = Math.atan2(wx, wz) - veh.yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        vin = { ...inp, move: { x: Math.max(-1, Math.min(1, -diff * 1.6)), y: Math.abs(diff) < 1.9 ? mag : mag * 0.25 } };
      }
      veh.update(dt, vin, vmax);
      this.player.pos.copy(veh.pos);
      this.rig.input(inp.look, inp.zoom);
      const camDist = this.rig.dist;
      this.rig.dist = Math.max(camDist, veh.obj.userData.cam.dist * 1.3);
      this.rig.update(dt, veh.pos, this.r.camera, null);
      this.rig.dist = camDist;
      this.avatar.setVisible(false);
      this.audio.setEngine(true, Math.abs(veh.v) / vmax);
      this.mining.target = null;
      if (D.dig && inp.mining && !panelOpen) {
        this._digT = (this._digT || 0) - dt;
        if (this._digT <= 0) { this._digT = D.dig.every; this.vehicleDig(veh, D.dig); }
      }
      if (inp.pressed.has('interact')) this.dismount();
    } else {
      // taps: walk to the spot, and mine it if it is minable
      if (!panelOpen) for (const tap of inp.taps) this.handleTap(tap);
      const manual = Math.abs(inp.move.x) + Math.abs(inp.move.y) > 0.1;
      if (manual) this.goal = null;
      let move = inp.move, autoMine = false;
      const P = this.player;
      // idle harvesting: standing next to a resource node, the character works it on its own
      if (!this.goal && !manual && !panelOpen && this.eco.backpackFree() > 0) {
        let best = null, bd = 3.4;
        for (const p of this.props.list) {
          if (p.dead) continue;
          const dd = Math.hypot(p.x - P.pos.x, p.z - P.pos.z) - 0.6 * p.s;
          if (dd < bd && Math.abs(p.y - P.pos.y) < 3) { bd = dd; best = p; }
        }
        if (best) this.goal = { prop: best, mine: true, auto: true, time: 0, swings: 0 };
        else for (const it of this.discoveries.items) {
          if (!it.done && Math.hypot(it.x - P.pos.x, it.z - P.pos.z) < 3.2) { this.goal = { item: it, point: new THREE.Vector3(it.x, it.y, it.z), mine: true, auto: true, time: 0, swings: 0 }; break; }
        }
      }
      // drop-off: walking past the storage empties the backpack; before it exists, the sales station buys it
      this._dropT = (this._dropT || 0) - dt;
      if (this._dropT <= 0 && this.world.base && this.eco.total('backpack') > 0) {
        this._dropT = 1;
        const near = (id) => this.base.nodes[id]?.level && this.base.nodes[id].pos.distanceTo(P.pos) < 7.5;
        // entering the base is enough: the crew unloads the backpack into the storage
        if (this.eco.level('storage') && this.base.inBase(P.pos)) this.deposit();
        else if (!this.eco.level('storage') && near('sales')) {
          const n = this.eco.sellAll('backpack');
          if (n) { this.audio.play('coins'); this.ui.toast(this.i18n.t('sales.earned', { n: this.i18n.num(n) }), 'good'); this.onSale(); }
        }
      }
      P.faceTarget = null;
      const chest = this.aim.position.set(P.pos.x, P.pos.y + 1.25, P.pos.z);
      if (this.goal) {
        const g = this.goal;
        g.time += dt;
        const gp = g.prop ? new THREE.Vector3(g.prop.x, g.prop.y + 0.6 * g.prop.s, g.prop.z) : g.point;
        const dx = gp.x - P.pos.x, dz = gp.z - P.pos.z, d = Math.hypot(dx, dz);
        const alive = g.prop ? !g.prop.dead : g.item ? !g.item.done : g.mine ? this.world.field.sample(gp.x, gp.y, gp.z) > -0.05 : true;
        const reach = g.mine ? Math.min(2.4, TOOLS[s.tool].reach - 0.5) : 0.7;
        if (!alive || g.time > 25 || (g.mine && g.swings > 40)) this.goal = null;
        else if (d > reach) {
          if (g.lastD !== undefined && g.lastD - d < 0.002) g.stuck = (g.stuck || 0) + dt; else g.stuck = 0;
          g.lastD = d;
          if (g.stuck > 1.2) this.goal = null;
          else { const st = this.rig.toStick(dx / d, dz / d); move = { x: st.x, y: st.y }; }
        } else if (g.mine) {
          autoMine = true;
          P.faceTarget = Math.atan2(-dx, -dz);
          this.aim.dir.copy(gp).sub(chest).normalize();
        } else this.goal = null;
      }
      if (!autoMine) {
        // aim straight ahead of the character, slightly down so the ground in front can be dug too
        const fy = P.yaw, pitch = -0.42;
        this.aim.dir.set(-Math.sin(fy) * Math.cos(pitch), Math.sin(pitch), -Math.cos(fy) * Math.cos(pitch));
      }
      P.update(dt, { ...inp, move, look: { x: 0, y: 0 }, camYaw: this.rig.yaw });
      if (P.pos.y < -4) { const sp = this.world.spawn; P.setPose(sp.x, sp.y, sp.z, 0, 0); }
      this.rig.input(inp.look, inp.zoom);
      this.rig.update(dt, P.pos, this.r.camera, this.mining.shake);
      const mining = !panelOpen && autoMine;
      const before = this.vm.swingT;
      this.mining.update(dt, mining, this.aim, this.vm);
      if (this.goal && before < 0 && this.vm.swingT >= 0) this.goal.swings = (this.goal.swings || 0) + 1;
      this.audio.setDrill(mining && T.auto && !!this.mining.target, T.anim);
      this.vm.update(dt, { x: 0, y: 0 }, 0, 0);
      this.avatar.setVisible(true);
      this.avatar.setTool(s.tool);
      this.avatar.update(dt, P.pos, P.yaw, Math.hypot(P.vel.x, P.vel.z), this.vm.swingT, T.anim);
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
    if (this.riding) interact = { id: 'vehicle', label: 'veh.exit', name: 'veh.' + this.ride, dig: !!VEHICLES[this.ride].dig };
    else if (!panelOpen) {
      for (const v of this.vehicles.values()) {
        if (v.pos.distanceTo(this.player.pos) < v.radius + 1.9) {
          interact = { id: 'vehicle', label: 'veh.ride', name: 'veh.' + v.type, type: v.type };
          if (inp.pressed.has('interact')) { this.mount(v.type); inp.pressed.delete('interact'); }
          break;
        }
      }
      if (!interact && this.outpost && this.outpost.userData.interact.distanceTo(this.player.pos) < 3.5) {
        interact = { id: 'outpost', label: 'map.outpost', name: 'map.outpost' };
        if (inp.pressed.has('interact')) { this.openPanel('map'); inp.pressed.delete('interact'); }
      }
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
      this.research.tick();
      this.expeditions.tick();
      this.workers.tick(this.prodTimer);
      this.workers.w.last = Date.now();
      this.prodTimer = 0;
      this.eco.tickProduction();
      this.ui.refreshPanel(['building', 'base']);
      if (this.ui.panel === 'building' && this.ui.panelArg === 'sales' && this.ui.salesTab === 'contracts') this.ui.refreshPanel(['building']);
      if (this.ui.panel === 'contracts') this.ui.refreshPanel(['contracts']);
    }
    this.respawnTimer += dt;
    if (this.respawnTimer > 1) { this.respawnTimer = 0; if (this.props.respawnTick(Date.now())) this.refreshColliders(); }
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
      yaw: this.player.yaw, pos: this.player.pos, base: this.world.base || this.world.outpost, objTarget: this.objTarget, target: tinfo, scanTarget: this.scanTarget(),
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
