/* 游戏主逻辑：状态管理、主循环、波次、碰撞、渲染、多模式、连杀、积分、勋章、PK */
const Game = {
  canvas: null,
  ctx: null,
  state: 'menu', // menu | modeselect | diff | plane | weapon | online | playing | paused | upgrade | gameover | victory | duelresult | shop | medal | settings | leaderboard
  sel: { mode: 'story', diffIdx: 1, plane: 'phantom', weapon: 0 },
  mode: 'story',
  diff: DIFFICULTIES[1],
  profile: null,
  score: 0,
  best: 0,
  wave: 1,
  kills: 0,
  totalKills: 0,
  bossKills: 0,
  wavesCleared: 0,
  player: null,
  player2: null,
  enemies: [],
  powerups: [],
  particles: [],
  boss: null,
  shake: 0,
  flashRed: 0,
  flashWhite: 0,
  stars: [],
  starsFar: [],
  spawnQueue: [],
  waveClock: 0,
  waveActive: false,
  waveBanner: 0,
  waveBannerText: '',
  bossWarning: 0,
  keys: {},
  pointer: { x: GW * 0.3, y: GH / 2, active: false },
  touch: { dx: 0, dy: 0, active: false },
  lastTime: 0,
  raf: 0,
  elapsed: 0,
  runMaxCombo: 0,
  duelTimer: 0,
  duelOppScore: 0,
  duelOppHp: 0,
  duelOppCombo: 0,
  duelOppWave: 0,
  onlineActive: false,
  onlineEnded: false,
  onlineSyncT: 0,
  upgradeChoices: [],
  muted: false,
  playerDeadTimer: -1,
  _toastT: null,

  /* ---------- 默认存档 ---------- */
  DEFAULT_PROFILE() {
    return {
      credits: 0,
      ownedWeapons: ['pulse'],
      shop: { hp: 0, dmg: 0, rate: 0, spd: 0, cd: 0, lv: 0 },
      medals: [],
      bonusHp: 0, bonusDmg: 0, bonusRate: 0, bonusSpd: 0, bonusCd: 0, startLv: 0,
      stats: { maxWave: 0, kills: 0, boss: 0, duelWins: 0, shop: 0, totalScore: 0, endlessWaves: 0, maxCombo: 0 },
      settings: { control: 'auto', server: '' },
    };
  },

  loadProfile() {
    const def = this.DEFAULT_PROFILE();
    const saved = Store.get('sh_profile', {});
    // 合并，防止结构缺失
    this.profile = Object.assign(def, saved);
    this.profile.ownedWeapons = saved.ownedWeapons || def.ownedWeapons;
    this.profile.shop = Object.assign(def.shop, saved.shop || {});
    this.profile.medals = saved.medals || def.medals;
    this.profile.stats = Object.assign(def.stats, saved.stats || {});
    this.profile.settings = Object.assign(def.settings, (saved.settings || {}));
  },
  saveProfile() { Store.set('sh_profile', this.profile); },

  /* ---------- 初始化 ---------- */
  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.loadProfile();
    this.best = Store.get('sh_best', 0);
    this.muted = Store.get('sh_muted', false);
    AudioSys.setMuted(this.muted);
    Net.setServer(this.profile.settings.server || '');
    Net.on((t, d) => this.onNetEvent(t, d));

    this.initStars();
    this.bindEvents();
    this.showMenu();
    this.loop(performance.now());
  },

  resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const s = Math.min(vw / GW, vh / GH);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // 画布缓冲区按显示尺寸 × 设备像素比，但限制上限防止超高分屏卡顿；CSS 尺寸固定为逻辑尺寸
    const bw = Math.min(2560, Math.max(1, Math.round(GW * s * dpr)));
    const bh = Math.min(1440, Math.max(1, Math.round(GH * s * dpr)));
    this.canvas.width = bw;
    this.canvas.height = bh;
    this.canvas.style.width = GW + 'px';
    this.canvas.style.height = GH + 'px';
    this.ctx.setTransform(bw / GW, 0, 0, bh / GH, 0, 0);
    // 外层容器整体等比缩放（画布 + UI 同步），彻底铺满窗口，避免裁切导致双人 P2 出屏
    const wrap = document.getElementById('gameWrap');
    if (wrap) wrap.style.transform = 'scale(' + s + ')';
  },

  initStars() {
    this.stars = [];
    this.starsFar = [];
    for (let i = 0; i < 80; i++) this.stars.push({ x: Math.random() * GW, y: Math.random() * GH, s: U.rand(0.6, 1.4), sp: U.rand(30, 90) });
    for (let i = 0; i < 50; i++) this.starsFar.push({ x: Math.random() * GW, y: Math.random() * GH, s: U.rand(1.5, 3), sp: U.rand(100, 240) });
  },

  /* ---------- 操作模式 ---------- */
  getControlMode() {
    const c = (this.profile && this.profile.settings && this.profile.settings.control) || 'auto';
    if (c === 'touch') return 'touch';
    if (c === 'keyboard') return 'keyboard';
    return window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
  },
  isTouchControl() { return this.getControlMode() === 'touch'; },

  /* ---------- 输入 ---------- */
  bindEvents() {
    const c = this.canvas;
    document.addEventListener('keydown', (e) => this.onKey(e, true));
    document.addEventListener('keyup', (e) => this.onKey(e, false));
    document.addEventListener('pointerdown', () => { AudioSys.init(); AudioSys.resume(); }, { once: false });

    c.addEventListener('pointerdown', (e) => {
      AudioSys.init();
      AudioSys.resume();
      if (e.pointerType === 'mouse') { this.pointer.active = true; this.updatePointer(e); }
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') { this.pointer.active = true; this.updatePointer(e); }
    });
    c.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') this.pointer.active = false; });
    c.addEventListener('pointercancel', () => { this.pointer.active = false; });
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    // 游戏内按钮
    document.getElementById('btnSkill1').addEventListener('click', () => { if (Game.player) Game.player.useSkill(0); });
    document.getElementById('btnSkill2').addEventListener('click', () => { if (Game.player) Game.player.useSkill(1); });
    document.getElementById('btnSkill3').addEventListener('click', () => { if (Game.player) Game.player.useSkill(2); });
    document.getElementById('btnSurrender').addEventListener('click', () => Game.surrender());
    document.getElementById('btnPause').addEventListener('click', () => Game.togglePause());
    document.getElementById('tSurrender').addEventListener('click', () => Game.surrender());
    document.getElementById('tPause').addEventListener('click', () => Game.togglePause());
    document.querySelectorAll('.t-skill').forEach((b) => {
      b.addEventListener('click', () => { if (Game.player) Game.player.useSkill(parseInt(b.dataset.skill, 10)); });
    });
    document.getElementById('btnMute').addEventListener('click', () => GameUI.toggleMute());
    this.setupJoystick();
  },

  setupJoystick() {
    const joy = document.getElementById('joy');
    const base = document.getElementById('joyBase');
    const knob = document.getElementById('joyKnob');
    const R = 48;
    let activeId = null;
    const move = (t) => {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      let dx = t.clientX - cx, dy = t.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = dx / len * R; dy = dy / len * R; }
      knob.style.left = (63 + dx) + 'px';
      knob.style.top = (63 + dy) + 'px';
      this.touch.dx = dx / R;
      this.touch.dy = dy / R;
    };
    const reset = () => {
      knob.style.left = '63px';
      knob.style.top = '63px';
      this.touch.dx = 0;
      this.touch.dy = 0;
    };
    joy.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      activeId = t.identifier;
      this.touch.active = true;
      move(t);
    }, { passive: false });
    joy.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) if (t.identifier === activeId) move(t);
    }, { passive: false });
    joy.addEventListener('touchend', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) if (t.identifier === activeId) { activeId = null; this.touch.active = false; reset(); }
    }, { passive: false });
    joy.addEventListener('touchcancel', () => { this.touch.active = false; reset(); });
  },

  updatePointer(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = (e.clientX - rect.left) / rect.width * GW;
    this.pointer.y = (e.clientY - rect.top) / rect.height * GH;
  },

  onKey(e, down) {
    AudioSys.init();
    AudioSys.resume();
    if (down) {
      if (this.state === 'playing') {
        if (e.code === 'Digit1') { if (this.player) this.player.useSkill(0); }
        else if (e.code === 'Digit2') { if (this.player) this.player.useSkill(1); }
        else if (e.code === 'Digit3') { if (this.player) this.player.useSkill(2); }
        else if (e.code === 'KeyJ' && this.player2) this.player2.useSkill(0);
        else if (e.code === 'KeyK' && this.player2) this.player2.useSkill(1);
        else if (e.code === 'KeyL' && this.player2) this.player2.useSkill(2);
        else if (e.code === 'KeyP' || e.code === 'Escape') this.togglePause();
        else if (e.code === 'KeyM') this.toggleMute();
      } else if (this.state === 'menu') {
        if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); GameUI.start(); }
      } else if (this.state === 'paused') {
        if (e.code === 'KeyP' || e.code === 'Escape') this.togglePause();
      }
    }
    this.keys[e.code] = down;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  },

  getNearestPlayer(x, y) {
    let best = null, bd = 1e9;
    for (const p of [this.player, this.player2]) {
      if (!p || !p.alive) continue;
      const d = U.dist(x, y, p.x, p.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best || this.player;
  },

  /* ---------- 状态切换 ---------- */
  showMenu() {
    this.state = 'menu';
    AudioSys.stopBGM();
    Net.leave();
    GameUI.refreshMenuCredits();
    GameUI.showPanel('mainMenu');
  },

  startGame() {
    const cfg = MODES[this.sel.mode];
    this.diff = DIFFICULTIES[this.sel.diffIdx];
    this.mode = this.sel.mode;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.wavesCleared = 0;
    this.elapsed = 0;
    this.runMaxCombo = 0;
    this.enemies = [];
    this.powerups = [];
    this.particles = [];
    this.boss = null;
    this.bossWarning = 0;
    this.shake = 0;
    this.flashRed = 0;
    this.flashWhite = 0;
    this.playerDeadTimer = -1;
    this.duelTimer = cfg.timeLimit || 0;
    this.duelOppScore = 0;
    this.duelOppHp = 0;
    this.duelOppCombo = 0;
    this.duelOppWave = 1;
    this.onlineActive = this.mode === 'online';
    this.onlineEnded = false;
    this.onlineSyncT = 0;
    BulletPool.clear();

    const isMulti = !!(cfg.coop || cfg.duel);
    this.player = new Player(this.sel.plane, 'p1', this.sel.weapon);
    this.player.arrowControl = !isMulti;
    this.player.reset();
    if (isMulti) {
      this.player2 = new Player(this.sel.plane, 'p2', this.sel.weapon);
      this.player2.arrowControl = true;
      this.player2.reset();
    } else {
      this.player2 = null;
    }

    this.state = 'playing';
    GameUI.showPanel('hudButtons');
    this.startWave(1);
    AudioSys.startBGM();
    if (this.onlineActive) {
      this.showToast('对战开始！对手：' + (Net.getOppName() || '对手'));
    }
  },

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      GameUI.showPanel('pauseMenu');
      AudioSys.SFX.uiClick();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      GameUI.showPanel('hudButtons');
      AudioSys.SFX.uiClick();
    }
  },

  toggleMute() {
    this.muted = !this.muted;
    AudioSys.setMuted(this.muted);
    Store.set('sh_muted', this.muted);
    GameUI.refreshSettings();
    if (!this.muted) AudioSys.SFX.uiClick();
  },

  surrender() {
    if (this.state !== 'playing') return;
    AudioSys.SFX.uiClick();
    if (this.mode === 'duel' || this.mode === 'online') this.endDuel('opp');
    else this.gameOver();
  },

  /* ---------- 波次系统 ---------- */
  startWave(n) {
    this.wave = n;
    this.waveActive = true;
    this.waveClock = 0;
    this.spawnQueue = [];
    const cfg = MODES[this.mode];
    const bossWave = (n % 4 === 0) && (this.mode !== 'online');
    const count = Math.round((4 + n * 1.1 + n * n * 0.045) * (this.diff.countMul || 1));
    let t = 0.5;
    for (let i = 0; i < count; i++) {
      const r = Math.random();
      let type = 'drone';
      if (n >= 3 && r < 0.1) type = 'elite';
      else if (n >= 2 && r < 0.3) type = 'bomber';
      else if (r < 0.6) type = 'fighter';
      this.spawnQueue.push({ type, at: t });
      t += U.rand(0.4, 0.9) / Math.min(1 + (n - 1) * 0.04, 1.5);
    }
    if (bossWave) this.spawnQueue.push({ type: 'boss', at: t + 1.5 });
    this.showWaveBanner((cfg.endless ? '无尽 · ' : '') + '第 ' + n + ' 波');
  },

  spawnEnemy(type) {
    this.enemies.push(new Enemy(type, this.wave));
  },

  spawnBoss() {
    this.boss = new Boss(this.wave);
    this.bossWarning = 2.5;
    this.addShake(8);
    AudioSys.SFX.bossAlarm();
  },

  checkWaveDone() {
    if (!this.waveActive) return;
    if (this.spawnQueue.length) return;
    if (this.enemies.length) return;
    if (this.boss && this.boss.alive) return;
    this.waveClear();
  },

  waveClear() {
    this.waveActive = false;
    this.wavesCleared++;
    const st = this.profile.stats;
    st.maxWave = Math.max(st.maxWave, this.wavesCleared);
    const bonus = 500 + this.wave * 100;
    this.addScore(bonus);
    if (this.player) this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
    if (this.player2) this.player2.hp = Math.min(this.player2.maxHp, this.player2.hp + 15);
    this.showWaveBanner('波次完成 +' + bonus);
    if (this.mode === 'endless') {
      st.endlessWaves = Math.max(st.endlessWaves, this.wavesCleared);
      this.saveProfile();
      this.openUpgrade();
      return;
    }
    if (this.mode === 'story' || this.mode === 'coop') {
      if (this.wave >= MODES[this.mode].targetWave) { this.victory(); return; }
      this.openUpgrade();
      return;
    }
    // duel / online：不暂停，直接下一波
    this.startWave(this.wave + 1);
  },

  openUpgrade() {
    const pool = [
      { id: 'hp', name: '装甲强化', desc: '最大生命 +30，恢复 30', apply: (p) => { p.maxHp += 30; p.hp = Math.min(p.maxHp, p.hp + 30); } },
      { id: 'dmg', name: '火力强化', desc: '武器等级 +1', apply: (p) => { p.weaponLevel = Math.min(5, p.weaponLevel + 1); } },
      { id: 'spd', name: '引擎强化', desc: '移动速度 +30', apply: (p) => { p.speed += 30; } },
      { id: 'cd', name: '冷却缩减', desc: '必杀冷却 -2 秒', apply: (p) => { p.skillMax = p.skillMax.map((v) => Math.max(6, v - 2)); } },
      { id: 'heal', name: '紧急修复', desc: '恢复 60 生命', apply: (p) => { p.hp = Math.min(p.maxHp, p.hp + 60); } },
    ];
    const choices = [];
    const tmp = pool.slice();
    while (choices.length < 3 && tmp.length) choices.push(tmp.splice(Math.floor(Math.random() * tmp.length), 1)[0]);
    this.upgradeChoices = choices;
    this.state = 'upgrade';
    GameUI.showPanel('upgradePanel');
    GameUI.buildUpgrade();
  },

  chooseUpgrade(id) {
    const u = this.upgradeChoices.find((x) => x.id === id);
    if (u) {
      const targets = this.player2 ? [this.player, this.player2] : [this.player];
      for (const p of targets) if (p) u.apply(p);
    }
    this.state = 'playing';
    GameUI.showPanel('hudButtons');
    this.startWave(this.wave + 1);
  },

  showWaveBanner(text) {
    this.waveBanner = 1.6;
    this.waveBannerText = text;
  },

  showToast(text) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
    this._toastT = 1.8;
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 1800);
  },

  /* ---------- 主循环 ---------- */
  loop(t) {
    this.dt = Math.min((t - this.lastTime) / 1000, 0.05);
    this.lastTime = t;
    try {
      this.update(this.dt);
      this.render();
      GameUI.updateSkillButtons();
    } catch (e) {
      console.error(e);
    }
    this.raf = requestAnimationFrame((tt) => this.loop(tt));
  },

  update(dt) {
    this.shake *= Math.pow(0.001, dt);
    if (this.shake < 0.1) this.shake = 0;
    if (this.flashRed > 0) this.flashRed -= dt;
    if (this.flashWhite > 0) this.flashWhite -= dt;
    if (this.bossWarning > 0) this.bossWarning -= dt;
    if (this.waveBanner > 0) this.waveBanner -= dt;
    this.updateStars(dt);

    if (this.state === 'playing') {
      this.updatePlaying(dt);
    } else if (this.state === 'upgrade' || this.state === 'gameover' || this.state === 'victory' || this.state === 'duelresult') {
      this.updateBullets(dt);
      this.updatePowerups(dt);
      this.updateParticles(dt);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (!e.alive) { this.enemies.splice(i, 1); continue; }
        e.update(dt);
      }
      if (this.boss && this.boss.alive) this.boss.update(dt);
    }
  },

  updatePlaying(dt) {
    this.elapsed += dt;
    const p = this.player;

    this.waveClock += dt;
    while (this.spawnQueue.length && this.spawnQueue[0].at <= this.waveClock) {
      const s = this.spawnQueue.shift();
      if (s.type === 'boss') this.spawnBoss();
      else this.spawnEnemy(s.type);
    }

    const input = { keys: this.keys, pointer: this.pointer, touch: this.touch };

    // 玩家1
    if (p.alive) {
      p.update(dt, input);
    } else {
      if (this.playerDeadTimer < 0) this.playerDeadTimer = 0;
      this.playerDeadTimer += dt;
      if (this.mode === 'duel') {
        this.endDuel('p2');
        return;
      } else if (this.mode === 'online') {
        this.endDuel('opp');
        return;
      } else if (this.playerDeadTimer > 1.2) {
        this.gameOver();
        return;
      }
    }

    // 玩家2（合作 / PK）
    if (this.player2) {
      if (this.player2.alive) {
        this.player2.update(dt, input);
      } else if (this.mode === 'duel') {
        this.endDuel('p1');
        return;
      } else if (this.mode === 'coop' && !p.alive && this.playerDeadTimer > 1.2) {
        this.gameOver();
        return;
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) { this.enemies.splice(i, 1); continue; }
      e.update(dt);
    }
    if (this.boss && this.boss.alive) this.boss.update(dt);

    this.updateBullets(dt);
    this.updatePowerups(dt);
    this.updateParticles(dt);
    this.collisions();
    this.checkWaveDone();

    // PK 倒计时
    if (this.duelTimer > 0) {
      this.duelTimer -= dt;
      if (this.duelTimer <= 0) { this.duelTimer = 0; this.endDuel('time'); return; }
    }

    // 在线同步
    if (this.onlineActive && !this.onlineEnded) {
      this.onlineSyncT += dt;
      if (this.onlineSyncT >= 0.15) {
        this.onlineSyncT = 0;
        Net.sendSync({ score: this.score, hp: Math.max(0, p.hp), maxHp: p.maxHp, combo: p.combo, wave: this.wave, time: Math.ceil(this.duelTimer) });
      }
    }
  },

  updateBullets(dt) {
    for (const b of BulletPool.all()) b.update(dt);
  },

  updatePowerups(dt) {
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pw = this.powerups[i];
      if (!pw.alive) { this.powerups.splice(i, 1); continue; }
      pw.update(dt);
    }
  },

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { this.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= (1 - 2 * dt);
      pt.vy *= (1 - 2 * dt);
    }
  },

  updateStars(dt) {
    for (const s of this.stars) {
      s.x -= s.sp * dt;
      if (s.x < -4) { s.x = GW + 4; s.y = Math.random() * GH; }
    }
    for (const s of this.starsFar) {
      s.x -= s.sp * dt;
      if (s.x < -6) { s.x = GW + 6; s.y = Math.random() * GH; }
    }
  },

  /* ---------- 战斗 ---------- */
  collisions() {
    const bullets = BulletPool.all();

    // 我方子弹（P1/P2） vs 敌人/Boss（先判敌人，再判 Boss，避免 Boss 挡住身前的敌人）
    for (const b of bullets) {
      if (!b.active || (b.owner !== 'player' && b.owner !== 'player2')) continue;
      let hit = false;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (U.dist(b.x, b.y, e.x, e.y) < b.radius + e.r) {
          e.takeDamage(b.damage, b.owner);
          b.active = false;
          hit = true;
          break;
        }
      }
      if (hit) continue;
      if (this.boss && this.boss.alive && U.dist(b.x, b.y, this.boss.x, this.boss.y) < b.radius + this.boss.r) {
        this.boss.takeDamage(b.damage);
        b.active = false;
      }
    }

    // 敌方子弹 vs 玩家
    for (const b of bullets) {
      if (!b.active || b.owner !== 'enemy') continue;
      for (const pl of [this.player, this.player2]) {
        if (!pl || !pl.alive) continue;
        if (U.dist(b.x, b.y, pl.x, pl.y) < b.radius + 16) {
          b.active = false;
          pl.takeDamage(b.damage);
          this.addShake(3);
          this.flashRed = 0.15;
        }
      }
    }

    // 双人PK：互相伤害
    if (this.mode === 'duel') {
      for (const b of bullets) {
        if (!b.active) continue;
        if (b.owner === 'player' && this.player2 && this.player2.alive && U.dist(b.x, b.y, this.player2.x, this.player2.y) < b.radius + 16) {
          b.active = false;
          this.player2.takeDamage(b.damage);
          this.addShake(2);
        } else if (b.owner === 'player2' && this.player && this.player.alive && U.dist(b.x, b.y, this.player.x, this.player.y) < b.radius + 16) {
          b.active = false;
          this.player.takeDamage(b.damage);
          this.addShake(2);
        }
      }
    }

    // 敌机撞击玩家
    for (const e of this.enemies) {
      if (!e.alive) continue;
      for (const pl of [this.player, this.player2]) {
        if (!pl || !pl.alive) continue;
        if (U.dist(e.x, e.y, pl.x, pl.y) < e.r + 18) {
          e.takeDamage(40, 'player');
          pl.takeDamage(20);
          this.addShake(4);
        }
      }
    }
    // Boss 撞击玩家
    if (this.boss && this.boss.alive) {
      for (const pl of [this.player, this.player2]) {
        if (!pl || !pl.alive) continue;
        if (U.dist(this.boss.x, this.boss.y, pl.x, pl.y) < this.boss.r + 18) {
          pl.takeDamage(30);
          this.addShake(6);
        }
      }
    }
    // 道具拾取
    for (const pw of this.powerups) {
      if (!pw.alive) continue;
      for (const pl of [this.player, this.player2]) {
        if (!pl || !pl.alive) continue;
        if (U.dist(pw.x, pw.y, pl.x, pl.y) < pw.r + 24) {
          pw.alive = false;
          this.applyPowerup(pw.type, pl);
          break;
        }
      }
    }
  },

  applyPowerup(type, pl) {
    const p = pl || this.player;
    if (type === 'P') {
      if (p.weaponLevel < 5) { p.weaponLevel++; AudioSys.SFX.powerup(); }
      else { this.addScore(500); AudioSys.SFX.pickup(); }
      this.showToast('火力提升 Lv.' + p.weaponLevel);
    } else if (type === 'S') {
      p.speed += 20;
      AudioSys.SFX.pickup();
      this.showToast('速度提升');
    } else if (type === 'O') {
      p.shieldActive = 3;
      AudioSys.SFX.shield();
      this.showToast('护盾启动');
    } else if (type === 'H') {
      p.hp = Math.min(p.maxHp, p.hp + 40);
      AudioSys.SFX.pickup();
      this.showToast('生命恢复 +40');
    } else if (type === 'M') {
      p.multTimer = 8;
      AudioSys.SFX.pickup();
      this.showToast('得分加倍！');
    }
    this.addExplosion(p.x, p.y, '#ffd700', 12, false);
  },

  enemyDied(e, by) {
    this.kills++;
    this.totalKills++;
    this.profile.stats.kills = this.totalKills;

    // 归属击杀者（连杀）
    const killer = (by === 'player2' && this.player2) ? this.player2 : this.player;
    let mult = 1;
    if (killer && killer.alive) {
      killer.addKill();
      this.runMaxCombo = Math.max(this.runMaxCombo, killer.combo);
      mult = killer.comboMult();
      if (killer.multTimer > 0) mult *= 2;
      if (killer.combo >= 5 && killer.combo % 5 === 0) {
        this.showToast('连杀 ' + killer.combo + '！ 奖励 x' + killer.comboMult() + (killer.multTimer > 0 ? '（翻倍）' : ''));
        AudioSys.SFX.powerup();
      }
    }
    this.addScore(e.score * mult);
    this.addExplosion(e.x, e.y, e.color, e.type === 'elite' ? 40 : (e.type === 'bomber' ? 28 : 16), false);
    this.addShake(e.type === 'elite' ? 6 : 2);
    AudioSys.SFX.explosion();

    const chance = ({ drone: 0.05, fighter: 0.1, bomber: 0.22, elite: 0.5 }[e.type] || 0) * (this.diff.dropMul || 1);
    if (Math.random() < chance) {
      const t = Math.random() < chance * 0.4 ? 'P' : U.pick(['P', 'S', 'H', 'O', 'M']);
      this.powerups.push(new Powerup(e.x, e.y, t));
    }
    this.saveProfile();
  },

  bossDied() {
    this.boss = null;
    this.bossKills++;
    this.profile.stats.boss++;
    this.addScore(5000);
    this.addExplosion(this.player ? this.player.x : GW / 2, GH / 2, '#ff2d95', 90, true);
    this.addShake(14);
    this.flashWhite = 0.5;
    AudioSys.SFX.bigExplosion();
    this.saveProfile();
    this.waveClear();
  },

  bossPhaseChange(phase) {
    this.addShake(10);
    this.flashWhite = 0.4;
    this.showToast('Boss 进入第 ' + phase + ' 阶段！');
    AudioSys.SFX.bossAlarm();
  },

  doMegaBomb(p) {
    const pl = p || this.player;
    const lv = (pl && pl.shipLevel) || 1;
    for (const b of BulletPool.all()) { if (b.owner === 'enemy') b.active = false; }
    const dmg = (150 + this.wave * 15) * (1 + lv * 0.12);
    for (const e of this.enemies) if (e.alive) e.takeDamage(dmg, pl ? pl.pid : 'player');
    if (this.boss && this.boss.alive) this.boss.takeDamage(600 * (1 + lv * 0.1));
    this.flashWhite = 0.35;
    this.addShake(8);
    AudioSys.SFX.skill();
    for (let i = 0; i < 60; i++) {
      this.particles.push({ x: U.rand(0, GW), y: U.rand(0, GH), vx: U.rand(-60, 60), vy: U.rand(-60, 60), life: U.rand(0.3, 0.7), maxLife: 0.7, color: '#00e5ff', size: U.rand(2, 6) });
    }
  },

  addExplosion(x, y, color, n, big) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * U.TAU;
      const sp = U.rand(40, big ? 320 : 220);
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: U.rand(0.3, 0.8), maxLife: 0.8, color, size: U.rand(2, big ? 7 : 5) });
    }
    if (big) {
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * U.TAU;
        const sp = U.rand(30, 150);
        this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: U.rand(0.5, 1), maxLife: 1, color: '#ffffff', size: U.rand(1, 3) });
      }
    }
  },

  addShake(n) { this.shake = Math.min(20, this.shake + n); },

  addScore(n) {
    this.score += Math.floor(n);
  },

  /* ---------- 商店 / 武器 / 勋章 ---------- */
  buyWeapon(i) {
    const w = WEAPONS[i];
    if (this.profile.ownedWeapons.includes(w.id)) return;
    const cost = WEAPON_UNLOCK[w.id] || 0;
    if (this.profile.credits < cost) {
      this.showToast('积分不足，还需 ' + (cost - this.profile.credits) + ' 积分');
      AudioSys.SFX.lose();
      return;
    }
    this.profile.credits -= cost;
    this.profile.ownedWeapons.push(w.id);
    this.saveProfile();
    AudioSys.SFX.powerup();
    this.showToast('解锁武器：' + w.name);
    GameUI.buildWeaponCards();
    GameUI.refreshCredits();
  },

  weaponUnlocked(id) { return this.profile.ownedWeapons.includes(id); },

  planeUnlocked(key) {
    const u = PLANE_UNLOCK[key];
    if (!u) return false;
    return this.profile.stats.maxWave >= u.wave && this.profile.credits >= u.credit;
  },

  buyUpgrade(id) {
    const item = SHOP.find((x) => x.id === id);
    if (!item) return;
    const lvl = this.profile.shop[id] || 0;
    if (lvl >= item.max) return;
    const cost = Math.round(item.base * Math.pow(item.step, lvl));
    if (this.profile.credits < cost) {
      this.showToast('积分不足，还需 ' + (cost - this.profile.credits) + ' 积分');
      AudioSys.SFX.lose();
      return;
    }
    this.profile.credits -= cost;
    this.profile.shop[id] = lvl + 1;
    item.apply(this.profile);
    this.profile.stats.shop++;
    this.saveProfile();
    AudioSys.SFX.powerup();
    this.showToast('购买成功：' + item.name);
    GameUI.buildShop();
    GameUI.refreshCredits();
  },

  medalSatisfied(m) {
    const st = this.profile.stats;
    switch (m.cond) {
      case 'wave': return st.maxWave >= m.n;
      case 'kills': return st.kills >= m.n;
      case 'combo': return st.maxCombo >= m.n;
      case 'boss': return st.boss >= m.n;
      case 'endless': return st.endlessWaves >= m.n;
      case 'score': return this.score >= m.n;
      case 'duel': return st.duelWins >= m.n;
      case 'shop': return st.shop >= m.n;
      case 'totalScore': return st.totalScore >= m.n;
    }
    return false;
  },

  checkMedals() {
    const newOnes = [];
    for (const m of MEDALS) {
      if (this.profile.medals.includes(m.id)) continue;
      if (this.medalSatisfied(m)) {
        this.profile.medals.push(m.id);
        const b = m.bonus || {};
        if (b.dmg) this.profile.bonusDmg += b.dmg;
        if (b.hp) this.profile.bonusHp += b.hp;
        if (b.rate) this.profile.bonusRate += b.rate;
        if (b.cd) this.profile.bonusCd += b.cd;
        newOnes.push(m);
      }
    }
    if (newOnes.length) this.saveProfile();
    return newOnes;
  },

  /* ---------- 结算 ---------- */
  settleRun() {
    const credits = Math.floor(this.score / 50);
    this.profile.credits += credits;
    this.profile.stats.totalScore += this.score;
    this.profile.stats.maxCombo = Math.max(this.profile.stats.maxCombo, this.runMaxCombo);
    const newMedals = this.checkMedals();
    this.saveProfile();
    return { credits, newMedals };
  },

  renderMedalList(container, medals) {
    const el = document.getElementById(container);
    el.innerHTML = '';
    if (!medals.length) return;
    medals.forEach((m) => {
      const d = document.createElement('div');
      d.className = 'medal-new';
      d.textContent = '勋章解锁：' + m.name + '（' + m.desc + '）';
      el.appendChild(d);
    });
  },

  gameOver() {
    if (this.state !== 'playing') return;
    this.state = 'gameover';
    const r = this.settleRun();
    if (this.score > this.best) { this.best = this.score; Store.set('sh_best', this.best); }
    this.saveScore();
    AudioSys.stopBGM();
    AudioSys.SFX.lose();
    document.getElementById('goScore').textContent = this.score;
    document.getElementById('goBest').textContent = this.best;
    document.getElementById('goWave').textContent = this.wave;
    document.getElementById('goCombo').textContent = this.runMaxCombo;
    document.getElementById('goCredits').textContent = '+' + r.credits;
    this.renderMedalList('goMedals', r.newMedals);
    GameUI.showPanel('gameOverPanel');
  },

  victory() {
    if (this.state !== 'playing') return;
    this.state = 'victory';
    const r = this.settleRun();
    if (this.score > this.best) { this.best = this.score; Store.set('sh_best', this.best); }
    this.saveScore();
    AudioSys.stopBGM();
    AudioSys.SFX.win();
    document.getElementById('vicScore').textContent = this.score;
    document.getElementById('vicBest').textContent = this.best;
    document.getElementById('vicWave').textContent = this.wave;
    document.getElementById('vicCombo').textContent = this.runMaxCombo;
    document.getElementById('vicCredits').textContent = '+' + r.credits;
    this.renderMedalList('vicMedals', r.newMedals);
    GameUI.showPanel('victoryPanel');
  },

  endDuel(winner) {
    if (this.onlineEnded && this.state === 'duelresult') return;
    this.onlineEnded = true;
    this.state = 'duelresult';

    let myWin = false;
    if (this.mode === 'online') {
      if (winner === 'me') myWin = true;
      else if (winner === 'opp') myWin = false;
      else myWin = this.score > this.duelOppScore;
      Net.sendResult({ score: this.score, oppScore: this.duelOppScore, win: myWin, combo: this.runMaxCombo });
    } else {
      // 本地PK
      const opp = this.player2;
      if (winner === 'p1') myWin = true;
      else if (winner === 'p2') myWin = false;
      else myWin = opp ? (this.score > opp.score || (this.score === opp.score && this.runMaxCombo >= (opp.combo || 0))) : true;
      this.duelOppScore = opp ? opp.score : 0;
      this.duelOppHp = opp ? Math.max(0, opp.hp) : 0;
    }
    if (myWin) this.profile.stats.duelWins++;
    const r = this.settleRun();
    if (this.score > this.best) { this.best = this.score; Store.set('sh_best', this.best); }
    this.saveScore();
    AudioSys.stopBGM();
    AudioSys.SFX[myWin ? 'win' : 'lose']();
    document.getElementById('duelTitle').textContent = myWin ? '胜 利 ！' : '惜 败';
    document.getElementById('duelTitle').className = 'panel-title ' + (myWin ? 'win' : 'lose');
    document.getElementById('duelScore').textContent = this.score;
    document.getElementById('duelOpp').textContent = this.duelOppScore;
    document.getElementById('duelCombo').textContent = this.runMaxCombo;
    document.getElementById('duelCredits').textContent = '+' + r.credits;
    this.renderMedalList('duelMedals', r.newMedals);
    GameUI.showPanel('duelResultPanel');
  },

  onNetEvent(t, d) {
    if (t === 'status') {
      if (d.type === 'waiting') {
        const el = document.getElementById('inviteCode');
        el.textContent = d.code;
        el.classList.remove('hidden');
        const w = document.getElementById('onlineWait');
        w.classList.remove('hidden');
        w.textContent = '等待好友加入……（邀请码 ' + d.code + '）';
      } else if (d.type === 'error') {
        document.getElementById('onlineMsg').textContent = d.msg || '操作失败';
        AudioSys.SFX.lose();
      } else if (d.type === 'connected') {
        document.getElementById('onlineMsg').textContent = '已连接服务器';
      }
    } else if (t === 'matched') {
      this.showToast('已匹配到对手：' + d.opp);
      if (this.state === 'online') GameUI.showDiff();
    } else if (t === 'sync') {
      if (this.mode === 'online') {
        this.duelOppScore = d.score || 0;
        this.duelOppHp = d.hp || 0;
        this.duelOppCombo = d.combo || 0;
        this.duelOppWave = d.wave || 1;
      }
    } else if (t === 'result' || t === 'ended') {
      if (this.mode === 'online' && this.state === 'playing' && !this.onlineEnded) {
        this.endDuel('me');
      }
    }
  },

  saveScore() {
    const list = Store.get('sh_leaderboard', []);
    list.push({ name: '玩家', score: this.score, wave: this.wave, mode: MODES[this.mode] ? MODES[this.mode].name : this.mode });
    list.sort((a, b) => b.score - a.score);
    Store.set('sh_leaderboard', list.slice(0, 8));
  },

  /* ---------- 渲染 ---------- */
  render() {
    const ctx = this.ctx;
    this.drawStarfield(ctx);

    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    for (const pw of this.powerups) if (pw.alive) pw.draw(ctx);
    for (const e of this.enemies) if (e.alive) e.draw(ctx);
    if (this.boss && this.boss.alive) this.boss.draw(ctx);
    if (this.player && this.player.alive) this.player.draw(ctx);
    if (this.player2 && this.player2.alive) this.player2.draw(ctx);
    for (const b of BulletPool.all()) b.draw(ctx);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pt of this.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * a + 0.5, 0, U.TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    if (this.flashRed > 0) {
      ctx.fillStyle = 'rgba(255,0,60,' + (this.flashRed * 0.35) + ')';
      ctx.fillRect(0, 0, GW, GH);
    }
    if (this.flashWhite > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (this.flashWhite * 0.5) + ')';
      ctx.fillRect(0, 0, GW, GH);
    }

    if (this.bossWarning > 0) {
      const blink = Math.sin(this.bossWarning * 20) > 0 ? 0.25 : 0.06;
      const grad = ctx.createRadialGradient(GW / 2, GH / 2, GH * 0.4, GW / 2, GH / 2, GH * 0.85);
      grad.addColorStop(0, 'rgba(255,0,60,0)');
      grad.addColorStop(1, 'rgba(255,0,60,' + blink + ')');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, GW, GH);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 30px Orbitron, sans-serif';
      ctx.fillStyle = '#ff2d95';
      ctx.shadowColor = '#ff2d95';
      ctx.shadowBlur = 20;
      ctx.fillText('警告！ 湮灭者来袭', GW / 2, GH / 2 - 60);
      ctx.restore();
    }

    if (this.waveBanner > 0) {
      const a = U.clamp(Math.min(1, this.waveBanner * 2) * Math.min(1, (1.6 - this.waveBanner) * 2 + 0.4), 0, 1);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.globalAlpha = a;
      ctx.font = '900 40px Orbitron, sans-serif';
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#fff';
      ctx.fillText(this.waveBannerText, GW / 2, GH / 2 - 30);
      ctx.restore();
    }

    if (this.state === 'playing' || this.state === 'upgrade' || this.state === 'paused' || this.state === 'duelresult') {
      this.drawHUD(ctx);
    }
  },

  drawStarfield(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, GH);
    g.addColorStop(0, '#050518');
    g.addColorStop(0.6, '#0a0620');
    g.addColorStop(1, '#120b2e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GW, GH);

    ctx.save();
    for (const s of this.stars) {
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#7fb3ff';
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.starsFar) {
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#c8e7ff';
      ctx.shadowColor = '#c8e7ff';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.s, 0, U.TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  drawHUD(ctx) {
    const p = this.player;
    if (!p) return;
    ctx.save();
    ctx.textAlign = 'left';

    // ---- 玩家1 HP ----
    const hpBar = (pl, label, x, y, bw) => {
      if (!pl) return;
      ctx.font = '600 12px Rajdhani, sans-serif';
      ctx.fillStyle = '#8ef0ff';
      ctx.fillText(label, x, y - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, y, bw, 14);
      const ratio = Math.max(0, pl.hp / pl.maxHp);
      const grad = ctx.createLinearGradient(x, y, x + bw, y);
      grad.addColorStop(0, '#ff2d95');
      grad.addColorStop(1, '#ff6b6b');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, bw * ratio, 14);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.strokeRect(x + 0.5, y + 0.5, bw - 1, 13);
      ctx.fillStyle = '#fff';
      ctx.font = '700 11px Rajdhani, sans-serif';
      ctx.fillText(Math.ceil(pl.hp) + '/' + pl.maxHp, x + bw + 8, y + 12);
      if (pl.shieldActive > 0) {
        ctx.fillStyle = '#00e5ff';
        ctx.fillText('护盾 ' + pl.shieldActive.toFixed(1) + 's', x, y + 30);
      }
    };
    hpBar(p, 'P1 HP', 16, 34, 180);
    if (this.player2) hpBar(this.player2, 'P2 HP', 16, this.player2.shieldActive > 0 ? 82 : 74, 180);
    else if (p.shieldActive > 0) { /* nothing */ }

    // 飞船等级 / 连杀
    ctx.font = '700 12px Orbitron, sans-serif';
    ctx.fillStyle = '#ffd700';
    ctx.fillText('飞船 Lv.' + p.shipLevel, 16, this.player2 ? 108 : 74);
    if (p.combo >= 2) {
      ctx.fillStyle = p.combo >= 10 ? '#ff2d95' : '#ffd700';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 8;
      ctx.fillText('连杀 x' + p.combo + '  奖励 x' + p.comboMult(), 16, this.player2 ? 126 : 92);
      ctx.shadowBlur = 0;
    }

    // ---- 分数 ----
    ctx.textAlign = 'right';
    ctx.font = '700 20px Orbitron, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 10;
    ctx.fillText(String(this.score).padStart(6, '0'), GW - 16, 34);
    ctx.shadowBlur = 0;
    ctx.font = '500 12px Rajdhani, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('最高 ' + this.best + ' · 积分 ' + this.profile.credits, GW - 16, 50);
    if (p.multTimer > 0) {
      ctx.fillStyle = '#ffd700';
      ctx.font = '700 14px Orbitron, sans-serif';
      ctx.fillText('x2 ' + p.multTimer.toFixed(1), GW - 16, 68);
    }

    // ---- 波次 / 模式 / PK倒计时 ----
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8ef0ff';
    ctx.font = '700 14px Rajdhani, sans-serif';
    const cfg = MODES[this.mode];
    let centerText = (cfg ? cfg.name + ' · ' : '') + '第 ' + this.wave + ' 波';
    if (this.duelTimer > 0) centerText += ' · ' + Math.ceil(this.duelTimer) + 's';
    ctx.fillText(centerText, GW / 2, 26);

    // ---- PK 对手信息 ----
    if (this.mode === 'duel' || this.mode === 'online') {
      const ox = GW / 2, oy = 46;
      ctx.font = '700 13px Orbitron, sans-serif';
      ctx.fillStyle = '#ff9f1c';
      ctx.fillText('对手', ox, oy);
      ctx.font = '700 16px Orbitron, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(String(this.duelOppScore).padStart(6, '0'), ox, oy + 22);
      const bw = 180, bx = ox - bw / 2, by = oy + 28, bh = 8;
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(bx, by, bw, bh);
      const oppMax = Math.max(this.player2 ? this.player2.maxHp : 100, 1);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(bx, by, bw * Math.min(1, Math.max(0, this.duelOppHp) / oppMax), bh);
      ctx.font = '600 12px Rajdhani, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText('连杀 ' + (this.duelOppCombo || 0) + ' · 第 ' + (this.duelOppWave || 1) + ' 波', ox, by + 20);
    }

    // ---- Boss 血条 ----
    if (this.boss && this.boss.alive) {
      const bbw = 420, bbx = (GW - bbw) / 2, bby = 34, bbh = 16;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(bbx, bby, bbw, bbh);
      const r = Math.max(0, this.boss.hp / this.boss.maxHp);
      const bg = ctx.createLinearGradient(bbx, bby, bbx + bbw, bby);
      bg.addColorStop(0, '#f72585');
      bg.addColorStop(1, '#ff9e00');
      ctx.fillStyle = bg;
      ctx.fillRect(bbx, bby, bbw * r, bbh);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.strokeRect(bbx + 0.5, bby + 0.5, bbw - 1, bbh - 1);
      ctx.fillStyle = '#fff';
      ctx.font = '700 12px Orbitron, sans-serif';
      ctx.fillText('湮灭者', GW / 2, bby + 26);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      [0.7, 0.4].forEach((s) => ctx.fillRect(bbx + bbw * s, bby, 1.5, bbh));
    }

    // ---- 技能冷却条（左下）----
    const sy = GH - 46;
    ctx.textAlign = 'left';
    ctx.font = '600 12px Rajdhani, sans-serif';
    const drawSkill = (label, cd, max, color, keyHint) => {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText(label + '（' + keyHint + '）', 16, sy);
      const w = 90, h = 8, yy = sy + 6;
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(16, yy, w, h);
      const rr = max > 0 ? 1 - cd / max : 1;
      ctx.fillStyle = color;
      ctx.fillRect(16, yy, w * rr, h);
      if (cd > 0) {
        ctx.fillStyle = '#fff';
        ctx.fillText(cd.toFixed(1), 16 + w + 6, yy + 8);
      }
    };
    drawSkill('必杀', p.skillCds[0], p.skillMax[0], '#ffd700', '1');
    drawSkill('护盾', p.skillCds[1], p.skillMax[1], '#00e5ff', '2');
    drawSkill('僚机', p.skillCds[2], p.skillMax[2], '#7dffb0', '3');

    ctx.restore();
  },
};

/* UI 面板控制 */
const GameUI = {
  PANELS: ['mainMenu', 'modeSelect', 'difficultySelect', 'planeSelect', 'weaponSelect', 'shopPanel', 'medalPanel', 'onlinePanel', 'settingsPanel', 'leaderboardPanel', 'pauseMenu', 'gameOverPanel', 'victoryPanel', 'duelResultPanel', 'upgradePanel', 'hudButtons'],

  showPanel(id) {
    for (const i of this.PANELS) {
      const el = document.getElementById(i);
      if (el) el.classList.toggle('hidden', i !== id);
    }
  },

  refreshCredits() {
    const m = document.getElementById('menuCredits');
    if (m) m.textContent = '积分：' + Game.profile.credits;
    const s = document.getElementById('shopCredits');
    if (s) s.textContent = '积分：' + Game.profile.credits;
  },
  refreshMenuCredits() { this.refreshCredits(); },

  start() { Game.state = 'modeselect'; this.buildModeCards(); this.showPanel('modeSelect'); },

  buildModeCards() {
    const box = document.getElementById('modeCards');
    box.innerHTML = '';
    Object.entries(MODES).forEach(([key, m]) => {
      const card = document.createElement('div');
      card.className = 'card plane-card';
      card.style.setProperty('--c', '#00e5ff');
      card.innerHTML = '<div class="card-title">' + m.name + '</div><div class="card-sub">' + m.desc + '</div>';
      card.addEventListener('click', () => { AudioSys.SFX.uiClick(); Game.sel.mode = key; GameUI.selectMode(key); });
      box.appendChild(card);
    });
  },

  selectMode(key) {
    if (key === 'online') { Game.state = 'online'; this.onlineTab('create'); this.showPanel('onlinePanel'); return; }
    this.showDiff();
  },

  showDiff() {
    Game.state = 'diff';
    this.buildDiffCards();
    this.showPanel('difficultySelect');
  },

  buildDiffCards() {
    const box = document.getElementById('diffCards');
    box.innerHTML = '';
    DIFFICULTIES.forEach((d, i) => {
      const card = document.createElement('div');
      card.className = 'card plane-card';
      card.style.setProperty('--c', i === 2 ? '#ff2d95' : '#00e5ff');
      card.innerHTML = '<div class="card-title">' + d.name + '</div><div class="card-sub">' + d.desc + '</div>';
      card.addEventListener('click', () => { AudioSys.SFX.uiClick(); Game.sel.diffIdx = i; GameUI.showPlane(); });
      box.appendChild(card);
    });
  },

  showPlane() {
    Game.state = 'plane';
    this.buildPlaneCards();
    this.showPanel('planeSelect');
  },

  buildPlaneCards() {
    const box = document.getElementById('planeCards');
    box.innerHTML = '';
    Object.entries(PLANE_TYPES).forEach(([key, t]) => {
      const card = document.createElement('div');
      const unlocked = Game.planeUnlocked(key);
      card.className = 'card plane-card' + (unlocked ? '' : ' locked');
      card.style.setProperty('--c', t.color);
      const note = unlocked ? '' : ('<div class="card-sub" style="color:#ffd700">🔒 ' + (PLANE_UNLOCK[key].desc || '未解锁') + '</div>');
      card.innerHTML =
        '<div class="card-title">' + t.name + '</div>' +
        '<div class="card-sub">' + t.desc + '</div>' +
        '<div class="card-stats">生命 ' + t.hp + '　速度 ' + t.speed + '　火力 ' + t.damage + '</div>' +
        note;
      if (unlocked) card.addEventListener('click', () => { AudioSys.SFX.uiClick(); Game.sel.plane = key; GameUI.showWeapon(); });
      box.appendChild(card);
    });
  },

  showWeapon() {
    Game.state = 'weapon';
    this.buildWeaponCards();
    this.showPanel('weaponSelect');
  },

  buildWeaponCards() {
    const box = document.getElementById('weaponCards');
    box.innerHTML = '';
    WEAPONS.forEach((w, i) => {
      const owned = Game.weaponUnlocked(w.id);
      const card = document.createElement('div');
      card.className = 'card plane-card' + (owned ? '' : ' locked');
      card.style.setProperty('--c', w.color);
      let extra = '';
      if (!owned) {
        const cost = WEAPON_UNLOCK[w.id] || 0;
        extra = '<button class="buy-btn" data-idx="' + i + '" ' + (Game.profile.credits >= cost ? '' : 'disabled') + '>解锁 ' + cost + ' 积分</button>';
      }
      card.innerHTML =
        '<div class="card-title">' + w.name + '</div>' +
        '<div class="card-sub">' + w.desc + '</div>' +
        extra;
      if (owned) {
        card.addEventListener('click', () => { AudioSys.SFX.uiClick(); Game.sel.weapon = i; Game.startGame(); });
      }
      box.appendChild(card);
      const btn = card.querySelector('.buy-btn');
      if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); Game.buyWeapon(i); });
    });
  },

  backToMenu() { AudioSys.SFX.uiClick(); Game.showMenu(); },
  backMode() { AudioSys.SFX.uiClick(); Game.state = 'modeselect'; this.showPanel('modeSelect'); },
  backDiff() { AudioSys.SFX.uiClick(); this.showDiff(); },
  backPlane() { AudioSys.SFX.uiClick(); this.showPlane(); },

  /* ---------- 商店 ---------- */
  openShop() {
    Game.state = 'shop';
    this.refreshCredits();
    this.buildShop();
    this.showPanel('shopPanel');
  },
  buildShop() {
    const box = document.getElementById('shopList');
    box.innerHTML = '';
    SHOP.forEach((s) => {
      const lvl = Game.profile.shop[s.id] || 0;
      const cost = Math.round(s.base * Math.pow(s.step, lvl));
      const maxed = lvl >= s.max;
      const card = document.createElement('div');
      card.className = 'shop-card' + (maxed ? ' maxed' : '');
      card.innerHTML =
        '<div class="card-title">' + s.name + '</div>' +
        '<div class="card-sub">' + s.desc + '</div>' +
        '<div class="shop-lv">等级 ' + lvl + ' / ' + s.max + '</div>' +
        '<button class="buy-btn" ' + (maxed ? 'disabled' : (Game.profile.credits >= cost ? '' : 'disabled')) + '>' + (maxed ? '已满级' : cost + ' 积分') + '</button>';
      box.appendChild(card);
      card.querySelector('.buy-btn').addEventListener('click', () => Game.buyUpgrade(s.id));
    });
  },

  /* ---------- 勋章 ---------- */
  openMedals() {
    Game.state = 'medal';
    this.buildMedals();
    this.showPanel('medalPanel');
  },
  buildMedals() {
    const box = document.getElementById('medalList');
    box.innerHTML = '';
    const medals = Game.profile.medals || [];
    MEDALS.forEach((m) => {
      const owned = medals.includes(m.id);
      const card = document.createElement('div');
      card.className = 'medal-card' + (owned ? '' : ' locked');
      card.innerHTML =
        '<div class="medal-icon">' + (owned ? '★' : '☆') + '</div>' +
        '<div class="medal-name">' + m.name + '</div>' +
        '<div class="medal-desc">' + m.desc + '</div>';
      box.appendChild(card);
    });
  },

  /* ---------- 在线PK ---------- */
  openOnline() { /* 保留 */ },
  onlineTab(tab) {
    const c = document.getElementById('onlineCreate');
    const j = document.getElementById('onlineJoin');
    c.classList.toggle('hidden', tab !== 'create');
    j.classList.toggle('hidden', tab !== 'join');
    document.getElementById('tabCreate').style.borderColor = tab === 'create' ? '#ff2d95' : '';
    document.getElementById('tabJoin').style.borderColor = tab === 'join' ? '#ff2d95' : '';
    document.getElementById('onlineMsg').textContent = '';
    if (tab === 'create') {
      const code = document.getElementById('inviteCode');
      code.classList.add('hidden');
      document.getElementById('onlineWait').classList.add('hidden');
    }
  },
  createMatch() {
    AudioSys.SFX.uiClick();
    document.getElementById('onlineMsg').textContent = '连接中……';
    Net.createMatch('玩家', (st, code) => {});
  },
  joinMatch() {
    const code = document.getElementById('joinCodeInput').value.trim();
    const name = document.getElementById('joinNameInput').value.trim() || '玩家';
    AudioSys.SFX.uiClick();
    Net.joinMatch(code, name, (st, msg) => {
      if (st === 'error') document.getElementById('onlineMsg').textContent = msg;
    });
  },

  /* ---------- 设置 ---------- */
  settings() {
    Game.state = 'settings';
    this.refreshSettings();
    this.showPanel('settingsPanel');
  },
  refreshSettings() {
    document.getElementById('btnMute').textContent = '声音：' + (Game.muted ? '关' : '开');
    const c = Game.profile.settings.control;
    const map = { auto: '自动', keyboard: '键鼠', touch: '触屏' };
    document.getElementById('btnControlMode').textContent = '操作：' + (map[c] || '自动');
    document.getElementById('serverInput').value = Game.profile.settings.server || '';
  },
  toggleMute() { Game.toggleMute(); },
  cycleControlMode() {
    const order = ['auto', 'keyboard', 'touch'];
    const c = Game.profile.settings.control || 'auto';
    const next = order[(order.indexOf(c) + 1) % order.length];
    Game.profile.settings.control = next;
    Game.saveProfile();
    this.refreshSettings();
    AudioSys.SFX.uiClick();
  },
  saveServer() {
    const v = document.getElementById('serverInput').value.trim();
    Game.profile.settings.server = v;
    Net.setServer(v);
    Game.saveProfile();
    this.refreshSettings();
    AudioSys.SFX.uiClick();
  },

  leaderboard() {
    Game.state = 'leaderboard';
    this.buildLeaderboard();
    this.showPanel('leaderboardPanel');
  },
  buildLeaderboard() {
    const list = Store.get('sh_leaderboard', []);
    const ol = document.getElementById('scoreList');
    ol.innerHTML = '';
    if (!list.length) {
      ol.innerHTML = '<li class="empty">暂无记录，快去创造传说吧</li>';
      return;
    }
    list.forEach((s, i) => {
      const li = document.createElement('li');
      li.innerHTML = '<span>' + (i + 1) + '. ' + (s.name || '玩家') + '　' + (s.mode || '') + '第' + s.wave + '波</span><span>' + s.score + '</span>';
      ol.appendChild(li);
    });
  },

  resetSave() {
    if (confirm('确定要清除所有存档吗？')) {
      Store.set('sh_best', 0);
      Store.set('sh_profile', {});
      Store.set('sh_leaderboard', []);
      Game.profile = Game.DEFAULT_PROFILE();
      Game.best = 0;
      this.refreshSettings();
      this.refreshCredits();
      alert('存档已重置');
    }
  },

  resume() { AudioSys.SFX.uiClick(); Game.togglePause(); },
  restart() { AudioSys.SFX.uiClick(); Game.startGame(); },
  toMenu() { AudioSys.SFX.uiClick(); Game.showMenu(); },

  buildUpgrade() {
    const box = document.getElementById('upgradeCards');
    box.innerHTML = '';
    Game.upgradeChoices.forEach((u) => {
      const card = document.createElement('div');
      card.className = 'card upgrade-card';
      card.style.setProperty('--c', '#00e5ff');
      card.innerHTML = '<div class="card-title">' + u.name + '</div><div class="card-sub">' + u.desc + '</div>';
      card.addEventListener('click', () => { AudioSys.SFX.pickup(); Game.chooseUpgrade(u.id); });
      box.appendChild(card);
    });
  },

  updateSkillButtons() {
    const state = Game.state;
    const show = state === 'playing' && Game.player;
    const kb = Game.isTouchControl() ? false : true;

    const hud = document.getElementById('hudButtons');
    const touch = document.getElementById('touchControls');
    if (hud) hud.classList.toggle('hidden', !(show && kb));
    if (touch) touch.classList.toggle('hidden', !(show && !kb));
    if (!show) return;

    const p = Game.player;
    const skillBtns = [
      { id: 'btnSkill1', t: 'tSkill1', i: 0, name: '必杀', key: '1' },
      { id: 'btnSkill2', t: 'tSkill2', i: 1, name: '护盾', key: '2' },
      { id: 'btnSkill3', t: 'tSkill3', i: 2, name: '僚机', key: '3' },
    ];
    for (const s of skillBtns) {
      const cd = p.skillCds[s.i], max = p.skillMax[s.i];
      const ready = cd <= 0;
      const b = document.getElementById(s.id);
      if (b) {
        b.textContent = ready ? s.name + '（' + s.key + '）' : s.name + '（' + s.key + '） ' + cd.toFixed(1);
        b.classList.toggle('ready', ready);
      }
      const tb = document.getElementById(s.t);
      if (tb) {
        tb.textContent = ready ? s.name : cd.toFixed(1);
        tb.classList.toggle('ready', ready);
      }
    }
  },
};

window.addEventListener('load', () => Game.init());
