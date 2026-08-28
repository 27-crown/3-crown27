/* 玩家战机：8种武器、3技能、连杀、成长、双人支持 */
const PLANE_TYPES = {
  phantom: { name: '幻影', desc: '均衡型', hp: 100, speed: 320, fireRate: 0.18, damage: 16, color: '#00e5ff' },
  interceptor: { name: '掠空者', desc: '高速型', hp: 80, speed: 400, fireRate: 0.12, damage: 12, color: '#ff2d95' },
  bulwark: { name: '堡垒', desc: '重甲型', hp: 160, speed: 250, fireRate: 0.22, damage: 20, color: '#ffb300' },
  shadow: { name: '暗影', desc: '疾速刺杀型', hp: 75, speed: 440, fireRate: 0.1, damage: 19, color: '#c77dff' },
  titan: { name: '泰坦', desc: '终极重装型', hp: 210, speed: 260, fireRate: 0.2, damage: 25, color: '#ffd700' },
};

/* 各武器舰炮（炮管）位置：相对机身中心的 [前/后, 上/下] 偏移，多个炮管从这里开火 */
const BARREL_OFF = {
  pulse:   [[16, -16], [16, 16], [22, 0], [10, -20], [10, 20]],
  scatter: [[16, -12], [16, 12], [20, 0]],
  missile: [[14, -14], [14, 14], [19, 0]],
  pierce:  [[24, 0], [16, -7]],
  orbit:   [[6, -11], [6, 11]],
  cross:   [[18, -11], [18, 11]],
  rail:    [[26, 0]],
  storm:   [[18, -10], [18, 10], [22, -4], [22, 4], [12, 0]],
};

class Player {
  constructor(type, pid, weaponIndex) {
    const t = PLANE_TYPES[type];
    this.pid = pid || 'p1';
    this.isP2 = this.pid === 'p2';
    this.type = type;
    // 双人模式：两机同处左侧（同一条 y 轴 / 同一 x），P1 在上、P2 在下；单人模式居中
    const multi = (Game.mode === 'coop' || Game.mode === 'duel');
    this.x = 150;
    this.y = this.isP2 ? GH * 0.68 : (multi ? GH * 0.32 : GH / 2);
    this.w = 44;
    this.h = 34;
    this.speed = t.speed;
    this.maxHp = t.hp;
    this.hp = t.hp;
    this.fireRate = t.fireRate;
    this.fireCd = 0;
    this.damage = t.damage;
    this.weaponLevel = 1;
    this.weaponIndex = weaponIndex || 0; // 对应 WEAPONS
    this.color = this.isP2 ? '#ff9f1c' : t.color;
    // 技能（1必杀 2护盾 3僚机）
    this.skillCds = [0, 0, 0];
    this.skillMax = [SKILLS[0].cd, SKILLS[1].cd, SKILLS[2].cd];
    this.shieldActive = 0;
    this.iFrame = 0;
    this.multTimer = 0;
    this.alive = true;
    this.flash = 0;
    this.tilt = 0;
    this.trail = [];
    // 连杀
    this.combo = 0;
    this.comboTimer = 0;
    // 僚机
    this.wingT = 0;
    this.wingFireCd = 0;
    // 环绕弹
    this.orbitCount = 0;
    this.growthLevel = 0;
    this._lastGlToast = 0;
    this.shipLevel = 1;
    this.applyBase();
  }

  /* 飞船等级：随关卡数量与累计积分提升（技能更强） */
  calcShipLevel() {
    const prof = Game.profile || {};
    const maxWave = (prof.stats && prof.stats.maxWave) || 0;
    return 1 + Math.floor(maxWave / 3) + Math.floor((prof.credits || 0) / 800);
  }

  /* 应用商店/勋章永久加成 */
  applyBase() {
    const p = Game.profile;
    this.maxHp = PLANE_TYPES[this.type].hp + (p.bonusHp || 0);
    this.hp = this.maxHp;
    this.speed = PLANE_TYPES[this.type].speed + (p.bonusSpd || 0);
    this.damage = PLANE_TYPES[this.type].damage * (1 + (p.bonusDmg || 0));
    this.fireRate = PLANE_TYPES[this.type].fireRate * (1 - (p.bonusRate || 0));
    this.weaponLevel = Math.min(5, 1 + (p.startLv || 0));
    const cd = (p.bonusCd || 0);
    this.skillMax = [Math.max(5, SKILLS[0].cd - cd), Math.max(6, SKILLS[1].cd - cd), Math.max(8, SKILLS[2].cd - cd)];
  }

  reset() {
    const multi = (Game.mode === 'coop' || Game.mode === 'duel');
    this.x = 150;
    this.y = this.isP2 ? GH * 0.68 : (multi ? GH * 0.32 : GH / 2);
    this.hp = this.maxHp;
    this.fireCd = 0;
    this.skillCds = [0, 0, 0];
    this.shieldActive = 0;
    this.multTimer = 0;
    this.iFrame = 0;
    this.alive = true;
    this.flash = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.wingT = 0;
    this.trail.length = 0;
    this._lastGlToast = 0;
  }

  update(dt, input) {
    if (!this.alive) return;
    const k = input.keys;
    // 移动
    let dx = 0, dy = 0;
    if (this.isP2) {
      if (k['ArrowLeft']) dx -= 1;
      if (k['ArrowRight']) dx += 1;
      if (k['ArrowUp']) dy -= 1;
      if (k['ArrowDown']) dy += 1;
    } else {
      if (k['KeyA']) dx -= 1;
      if (k['KeyD']) dx += 1;
      if (k['KeyW']) dy -= 1;
      if (k['KeyS']) dy += 1;
      // 单人模式可用方向键；双人模式下方向键归 P2
      if (this.arrowControl) {
        if (k['ArrowLeft']) dx -= 1;
        if (k['ArrowRight']) dx += 1;
        if (k['ArrowUp']) dy -= 1;
        if (k['ArrowDown']) dy += 1;
      }
    }
    if (dx !== 0 || dy !== 0) {
      if (dx !== 0 && dy !== 0) { dx *= 0.7071; dy *= 0.7071; }
      const spd = this.calcSpeed();
      this.x += dx * spd * dt;
      this.y += dy * spd * dt;
    } else if (input.pointer && input.pointer.active && !this.isP2 && this.arrowControl) {
      // 仅单人模式且非强制键鼠/触屏时，光标跟随移动
      const ctrl = (Game.profile && Game.profile.settings && Game.profile.settings.control) || 'auto';
      if (ctrl === 'auto') {
        const tx = input.pointer.x - this.x;
        const ty = input.pointer.y - this.y;
        const d = Math.hypot(tx, ty);
        if (d > 2) {
          const spd = this.calcSpeed() * 1.15;
          this.x += (tx / d) * spd * dt;
          this.y += (ty / d) * spd * dt;
        }
      }
    } else if (input.touch && input.touch.active && !this.isP2) {
      // 触屏虚拟摇杆
      const spd = this.calcSpeed();
      this.x += input.touch.dx * spd * dt;
      this.y += input.touch.dy * spd * dt;
    }
    this.x = U.clamp(this.x, 30, GW - 30);
    this.y = U.clamp(this.y, 50, GH - 30);
    this.tilt = U.lerp(this.tilt, dx * 0.3, 0.2);

    // 成长：随时间、关卡与积分提升（决定连发/散射数量）；飞船等级随关卡/积分提升
    const elapsed = Game.elapsed || 0;
    this.growthLevel = Math.floor(elapsed / 15) + Math.floor((Game.wave || 1) / 3) + Math.floor((Game.score || 0) / 3000);
    this.shipLevel = this.calcShipLevel();

    // 火力自动升级提示（P1 提示一次）
    if (!this.isP2 && this.growthLevel >= 2 && this._lastGlToast < 2) {
      this._lastGlToast = 2;
      Game.showToast('战机火力升级：散射弹幕！');
    } else if (!this.isP2 && this.growthLevel >= 1 && this._lastGlToast < 1) {
      this._lastGlToast = 1;
      Game.showToast('战机火力升级：双管齐发！');
    }

    // 自动射击
    this.fireCd -= dt;
    if (this.fireCd <= 0) { this.shoot(); this.fireCd = this.calcFireRate(); }

    // 技能计时
    for (let i = 0; i < 3; i++) if (this.skillCds[i] > 0) this.skillCds[i] -= dt;
    if (this.shieldActive > 0) this.shieldActive -= dt;
    if (this.iFrame > 0) this.iFrame -= dt;
    if (this.multTimer > 0) this.multTimer -= dt;
    if (this.flash > 0) this.flash -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // 僚机
    if (this.wingT > 0) {
      this.wingT -= dt;
      this.wingFireCd -= dt;
      if (this.wingFireCd <= 0) {
        this.wingFireCd = 0.35;
        this.fireWing();
      }
    }

    // 拖尾
    this.trail.push({ x: this.x, y: this.y, a: 1 });
    if (this.trail.length > 18) this.trail.shift();
    for (const t of this.trail) t.a -= dt * 3;
  }

  calcFireRate() {
    return Math.max(0.06, this.fireRate * (1 - this.growthLevel * 0.005));
  }

  calcSpeed() {
    return this.speed * (1 + this.growthLevel * 0.012);
  }

  calcRange() {
    // 射程随战斗时间/积分成长（增长放缓，避免炮弹全屏覆盖）
    return 600 * (1 + this.growthLevel * 0.012);
  }

  shoot() {
    const wid = this.weaponIndex;
    const lvl = this.weaponLevel;
    const w = WEAPONS[wid];
    const dmg = this.damage * (1 + (lvl - 1) * 0.15) * (1 + this.growthLevel * 0.01);
    const owner = this.pid === 'p2' ? 'player2' : 'player';
    const baseSpd = 560 + lvl * 20 + this.growthLevel * 8;
    const life = Math.max(1.2, this.calcRange() / baseSpd);
    const railLife = 0.7 * (1 + this.growthLevel * 0.02);
    const offs = BARREL_OFF[w.id] || [[18, 0]];
    const fx = this.x + this.w / 2; // 机头参考点
    const barrel = (i) => ({ x: this.x + offs[i % offs.length][0] + 9, y: this.y + offs[i % offs.length][1] });

    switch (w.id) {
      case 'pulse': {
        // 初始单发 → 随关卡/积分自动升级：多发（并行）→ 发散（扇形）
        const gl = this.growthLevel;
        if (gl <= 0) {
          // 单发：机头主炮
          BulletPool.spawn(fx, this.y, baseSpd, 0, dmg, owner, 5, 'normal', { life });
        } else {
          // 多发：多门舰炮齐射（炮口与机身上的炮管一一对应）
          const n = Math.min(5, 1 + Math.floor(gl));
          const spread = gl >= 2 ? 0.045 : 0;
          for (let i = 0; i < n; i++) {
            const b = barrel(i % offs.length);
            // 发散：成长到 2 级后带扇形角度
            const a = spread ? (i - (n - 1) / 2) * spread : 0;
            BulletPool.spawn(b.x, b.y, Math.cos(a) * baseSpd, Math.sin(a) * baseSpd, dmg, owner, 5, 'normal', { life });
          }
          // 极高成长（≥5）才追加斜射弹幕，避免炮弹全屏覆盖导致原地碾压
          if (gl >= 5) {
            BulletPool.spawn(fx - 6, this.y - 14, baseSpd * 0.82, -45, dmg * 0.6, owner, 5, 'normal', { life });
            BulletPool.spawn(fx - 6, this.y + 14, baseSpd * 0.82, 45, dmg * 0.6, owner, 5, 'normal', { life });
          }
        }
        break;
      }
      case 'scatter': {
        const n = 6 + Math.floor(lvl);
        for (let i = 0; i < n; i++) {
          const b = barrel(i % 3);
          const a = (i - (n - 1) / 2) * 0.08;
          BulletPool.spawn(b.x, b.y, Math.cos(a) * baseSpd, Math.sin(a) * baseSpd, dmg * 0.7, owner, 5, 'normal', { life });
        }
        break;
      }
      case 'missile': {
        const n = 2 + Math.floor(lvl / 2);
        for (let i = 0; i < n; i++) {
          const b = barrel(i);
          BulletPool.spawn(b.x, b.y, baseSpd * 0.8, 0, dmg * 1.2, owner, 6, 'missile', { home: 5, life });
        }
        break;
      }
      case 'pierce': {
        const n = 2;
        for (let i = 0; i < n; i++) {
          const b = barrel(i);
          BulletPool.spawn(b.x, b.y, baseSpd, 0, dmg * 1.3, owner, 6, 'pierce', { life });
        }
        break;
      }
      case 'orbit': {
        const want = Math.min(1 + lvl, 5);
        if (this.orbitCount < want) {
          this.orbitCount++;
          BulletPool.spawn(this.x, this.y, 0, 0, dmg * 0.8, owner, 6, 'orbit', {
            orbit: { x: this.x, y: this.y }, orbitAngle: (this.orbitCount * U.TAU) / want, orbitR: 46 + lvl * 4,
          });
        }
        break;
      }
      case 'cross': {
        const b = barrel(0);
        for (let i = -1; i <= 1; i += 2) {
          BulletPool.spawn(b.x, b.y, baseSpd * Math.cos(i * 0.5), baseSpd * Math.sin(i * 0.5), dmg * 0.9, owner, 5, 'normal', { life });
        }
        break;
      }
      case 'rail': {
        const b = barrel(0);
        BulletPool.spawn(b.x, b.y, baseSpd * 0.6, 0, dmg * 2.2, owner, 9, 'rail', { life: railLife });
        break;
      }
      case 'storm': {
        const n = 9 + lvl * 2;
        for (let i = 0; i < n; i++) {
          const b = barrel(i % offs.length);
          const a = (i - (n - 1) / 2) * 0.11 + (Math.random() - 0.5) * 0.04;
          BulletPool.spawn(b.x, b.y, Math.cos(a) * baseSpd, Math.sin(a) * baseSpd, dmg * 0.5, owner, 4, 'normal', { life });
        }
        break;
      }
    }
    AudioSys.SFX.shoot();
  }

  fireWing() {
    const owner = this.pid === 'p2' ? 'player2' : 'player';
    for (const s of [-1, 1]) {
      const wx = this.x - 12, wy = this.y + s * 22;
      let best = null, bd = 1e9;
      for (const e of Game.enemies) {
        if (!e.alive) continue;
        const d = U.dist(e.x, e.y, wx, wy);
        if (d < bd) { bd = d; best = e; }
      }
      if (this.pid === 'p1' && Game.duelTarget && Game.duelTarget.alive) best = Game.duelTarget;
      const a = best ? Math.atan2(best.y - wy, best.x - wx) : 0;
      BulletPool.spawn(wx, wy, Math.cos(a) * 520, Math.sin(a) * 520, this.damage * 0.5, owner);
    }
  }

  useSkill(i) {
    if (!this.alive) return;
    if (this.skillCds[i] > 0) return;
    this.skillCds[i] = this.skillMax[i];
    const s = SKILLS[i];
    const lv = this.shipLevel;
    if (s.id === 'bomb') {
      Game.doMegaBomb(this);
      AudioSys.SFX.skill();
    } else if (s.id === 'shield') {
      this.shieldActive = 3 + lv * 0.15;
      AudioSys.SFX.shield();
    } else if (s.id === 'wing') {
      this.wingT = 6 + lv * 0.2;
      AudioSys.SFX.pickup();
      Game.showToast((this.isP2 ? 'P2 ' : '') + '僚机火力启动！');
    }
  }

  takeDamage(d) {
    if (!this.alive) return;
    if (this.iFrame > 0 || this.shieldActive > 0) return;
    this.hp -= d;
    this.iFrame = 0.8;
    this.flash = 0.2;
    this.combo = 0;
    this.comboTimer = 0;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
    else AudioSys.SFX.hurt();
  }

  addKill() {
    this.combo++;
    this.comboTimer = 3;
  }

  comboMult() {
    return Math.min(1 + Math.floor(this.combo / 5), 8);
  }

  draw(ctx) {
    const x = this.x, y = this.y;
    const c = this.color;
    const sc = this.type === 'titan' ? 1.16 : this.type === 'bulwark' ? 1.1 : this.type === 'interceptor' ? 0.9 : 1;
    const w2 = this.w / 2 * sc, h2 = this.h / 2 * sc;

    // 引擎尾焰
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fl = 12 + Math.random() * 6;
    const fg = ctx.createLinearGradient(-w2 - fl, 0, -w2 + 6, 0);
    fg.addColorStop(0, 'rgba(120,200,255,0)');
    fg.addColorStop(0.6, 'rgba(180,230,255,0.55)');
    fg.addColorStop(1, 'rgba(255,255,255,0.95)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-w2 + 4, -5 * sc);
    ctx.lineTo(-w2 - fl, 0);
    ctx.lineTo(-w2 + 4, 5 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 拖尾光点
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const t of this.trail) {
      ctx.globalAlpha = Math.max(0, t.a) * 0.4;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 3.5, 0, U.TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.tilt);
    ctx.shadowColor = c;
    ctx.shadowBlur = 16;

    // 后掠机翼（暗色）+ 翼面亮纹
    ctx.fillStyle = U.shade(c, -45);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w2 * 0.15, dir * h2 * 0.12);
      ctx.lineTo(-w2 * 0.62, dir * h2 * 0.8);
      ctx.lineTo(-w2 * 0.7, dir * h2 * 0.68);
      ctx.lineTo(-w2 * 0.2, dir * h2 * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = U.shade(c, 25);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(w2 * 0.05, dir * h2 * 0.2);
      ctx.lineTo(-w2 * 0.5, dir * h2 * 0.66);
      ctx.stroke();
    }

    // 主机身（前尖后宽）
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(w2, 0);
    ctx.lineTo(w2 * 0.3, -h2 * 0.42);
    ctx.lineTo(-w2 * 0.42, -h2 * 0.46);
    ctx.lineTo(-w2 * 0.58, 0);
    ctx.lineTo(-w2 * 0.42, h2 * 0.46);
    ctx.lineTo(w2 * 0.3, h2 * 0.42);
    ctx.closePath();
    ctx.fill();

    // 机头锥体（亮色）
    ctx.fillStyle = U.shade(c, 30);
    ctx.beginPath();
    ctx.moveTo(w2, 0);
    ctx.lineTo(w2 * 0.45, -h2 * 0.24);
    ctx.lineTo(w2 * 0.45, h2 * 0.24);
    ctx.closePath();
    ctx.fill();

    // 机身中央亮纹
    ctx.fillStyle = U.shade(c, 22);
    ctx.fillRect(-w2 * 0.2, -h2 * 0.12, w2 * 0.55, h2 * 0.24);

    // 驾驶舱
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.beginPath();
    ctx.ellipse(w2 * 0.3, 0, w2 * 0.15, h2 * 0.24, 0, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(16,34,56,0.9)';
    ctx.beginPath();
    ctx.ellipse(w2 * 0.33, 0, w2 * 0.085, h2 * 0.14, 0, 0, U.TAU);
    ctx.fill();

    // 舰炮炮管（多个舰炮，按武器显示并从此开火）
    const offs = BARREL_OFF[WEAPONS[this.weaponIndex].id] || [[18, 0]];
    ctx.shadowBlur = 0;
    for (const o of offs) {
      const bx = o[0] * sc, by = o[1] * sc;
      ctx.fillStyle = U.shade(c, -15);
      ctx.fillRect(bx - 3, by - 4, 7, 8);       // 炮座
      ctx.fillStyle = '#dff7ff';
      ctx.fillRect(bx - 1, by - 2.5, 11, 5);    // 炮管
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(bx + 10, by - 2.5, 3, 5);    // 炮口
    }

    // 翼尖能量灯
    ctx.globalCompositeOperation = 'lighter';
    for (const dir of [-1, 1]) {
      ctx.fillStyle = c;
      ctx.shadowColor = c;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(-w2 * 0.66, dir * h2 * 0.74, 2.4, 0, U.TAU);
      ctx.fill();
    }
    ctx.restore();

    // 僚机
    if (this.wingT > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of [-1, 1]) {
        const wx = x - 14, wy = y + s * 24;
        ctx.fillStyle = this.color;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(wx + 10, wy);
        ctx.lineTo(wx - 6, wy - 6);
        ctx.lineTo(wx - 6, wy + 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 护盾光环
    if (this.shieldActive > 0 || this.iFrame > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(0,229,255,' + (0.6 + 0.3 * Math.sin(performance.now() / 80)) + ')';
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 34 + Math.sin(performance.now() / 120) * 3, 0, U.TAU);
      ctx.stroke();
      ctx.restore();
    }
  }
}
