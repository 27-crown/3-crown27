/* 敌机类（普通 / 精英） */
class Enemy {
  constructor(type, wave) {
    const defs = {
      drone: { hp: 25, speed: 180, score: 100, r: 14, color: '#ff6b6b', fire: 0 },
      fighter: { hp: 55, speed: 140, score: 200, r: 18, color: '#ff9f1c', fire: 1 },
      bomber: { hp: 120, speed: 90, score: 400, r: 24, color: '#b5179e', fire: 2 },
      elite: { hp: 320, speed: 110, score: 1000, r: 30, color: '#f72585', fire: 3 },
    };
    const d = defs[type];
    const diff = Game.diff || DIFFICULTIES[1];
    this.type = type;
    this.x = GW + 40;
    this.y = U.rand(60, GH - 60);
    this.r = d.r;
    // 陡增式血量/速度成长：指数叠加，后期小兵更耐打、更快
    const grow = Math.pow(1.1, wave - 1);
    this.maxHp = Math.ceil(d.hp * grow * diff.hpMul);
    this.hp = this.maxHp;
    this.speed = d.speed * Math.pow(1.025, wave - 1);
    this.score = d.score;
    this.color = d.color;
    this.fireMode = d.fire;
    this.dmgMul = diff.dmgMul || 1;
    this.fireMul = diff.enemyFireMul || 1;
    this.t = U.rand(0, 10);
    this.fireCd = U.rand(0.8, 2.2);
    this.alive = true;
    this.wobble = U.pick([1, -1]);
  }

  update(dt) {
    this.x -= this.speed * dt;
    this.y += Math.sin(this.t * 2.5) * 30 * dt * this.wobble;
    this.t += dt;

    if (this.x < GW - 60) {
      this.fireCd -= dt;
      if (this.fireCd <= 0 && this.fireMode > 0) {
        this.fire();
        // 波次越靠后射速越快（陡增式），逼迫玩家走位躲避
        this.fireCd = U.rand(1.1, 2.2) / Math.min(1 + (Game.wave - 1) * 0.035, 2.6) / (this.fireMul || 1);
      }
    }
    if (this.x < -50) this.alive = false;
  }

  fire() {
    const tgt = Game.getNearestPlayer(this.x, this.y);
    const a = Math.atan2(tgt.y - this.y, tgt.x - this.x);
    const dm = this.dmgMul || 1;
    if (this.fireMode === 1) {
      BulletPool.spawn(this.x - this.r, this.y, Math.cos(a) * 220, Math.sin(a) * 220, 10 * dm, 'enemy', 5);
      AudioSys.SFX.enemyShoot();
    } else if (this.fireMode === 2) {
      for (let i = -1; i <= 1; i++) {
        BulletPool.spawn(this.x - this.r, this.y, Math.cos(a + i * 0.28) * 200, Math.sin(a + i * 0.28) * 200, 12 * dm, 'enemy', 5);
      }
      AudioSys.SFX.enemyShoot();
    } else if (this.fireMode === 3) {
      for (let i = 0; i < 8; i++) {
        const ang = this.t * 2 + i * U.TAU / 8;
        BulletPool.spawn(this.x - this.r, this.y, Math.cos(ang) * 170, Math.sin(ang) * 170, 12 * dm, 'enemy', 5);
      }
      BulletPool.spawn(this.x - this.r, this.y, Math.cos(a) * 230, Math.sin(a) * 230, 14 * dm, 'enemy', 6);
      AudioSys.SFX.enemyShoot();
    }
  }

  takeDamage(d, by) {
    this.hp -= d;
    if (this.hp <= 0) {
      this.alive = false;
      Game.enemyDied(this, by);
    }
  }

  draw(ctx) {
    const x = this.x, y = this.y;
    const c = this.color;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = c;
    ctx.shadowBlur = 12;

    if (this.type === 'drone') {
      // 引擎尾焰
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fl = 6 + Math.random() * 4;
      const g = ctx.createLinearGradient(0, 0, this.r + fl, 0);
      g.addColorStop(0, 'rgba(255,150,60,0.85)');
      g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-this.r * 0.4, -3);
      ctx.lineTo(this.r + fl, 0);
      ctx.lineTo(-this.r * 0.4, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // 机翼（暗色）
      ctx.fillStyle = U.shade(c, -40);
      ctx.beginPath();
      ctx.moveTo(-this.r * 0.4, 0);
      ctx.lineTo(this.r * 0.35, -this.r * 0.78);
      ctx.lineTo(this.r * 0.7, -this.r * 0.45);
      ctx.lineTo(-this.r * 0.2, -this.r * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-this.r * 0.4, 0);
      ctx.lineTo(this.r * 0.35, this.r * 0.78);
      ctx.lineTo(this.r * 0.7, this.r * 0.45);
      ctx.lineTo(-this.r * 0.2, this.r * 0.15);
      ctx.closePath();
      ctx.fill();
      // 机身
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-this.r, 0);
      ctx.lineTo(this.r * 0.5, -this.r * 0.5);
      ctx.lineTo(this.r * 0.7, 0);
      ctx.lineTo(this.r * 0.5, this.r * 0.5);
      ctx.closePath();
      ctx.fill();
      // 驾驶舱
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(-this.r * 0.28, 0, 4, 3, 0, 0, U.TAU);
      ctx.fill();
    } else if (this.type === 'fighter') {
      // 引擎尾焰
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fl = 7 + Math.random() * 4;
      const g = ctx.createLinearGradient(0, 0, this.r + fl, 0);
      g.addColorStop(0, 'rgba(120,220,255,0.85)');
      g.addColorStop(1, 'rgba(0,150,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-this.r * 0.2, -4);
      ctx.lineTo(this.r + fl, 0);
      ctx.lineTo(-this.r * 0.2, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // 双翼（暗色）
      ctx.fillStyle = U.shade(c, -35);
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-this.r * 0.3, dir * this.r * 0.12);
        ctx.lineTo(this.r * 0.35, dir * this.r * 0.85);
        ctx.lineTo(this.r * 0.55, dir * this.r * 0.6);
        ctx.lineTo(-this.r * 0.1, dir * this.r * 0.1);
        ctx.closePath();
        ctx.fill();
      }
      // 机身
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-this.r, 0);
      ctx.lineTo(this.r * 0.6, -this.r * 0.3);
      ctx.lineTo(this.r * 0.6, this.r * 0.3);
      ctx.closePath();
      ctx.fill();
      // 机炮
      ctx.fillStyle = '#dff7ff';
      ctx.fillRect(-this.r * 0.1, -this.r * 0.12, this.r * 0.55, 3);
      ctx.fillRect(-this.r * 0.1, this.r * 0.09, this.r * 0.55, 3);
      // 驾驶舱
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(-this.r * 0.3, 0, 5, 3.5, 0, 0, U.TAU);
      ctx.fill();
    } else if (this.type === 'bomber') {
      // 六边形机体
      ctx.fillStyle = c;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = i * U.TAU / 6 + this.t * 0.5;
        const px = Math.cos(ang) * this.r;
        const py = Math.sin(ang) * this.r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      // 内环
      ctx.strokeStyle = U.shade(c, 25);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, this.r * 0.6, 0, U.TAU);
      ctx.stroke();
      // 核心
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, U.TAU);
      ctx.fill();
      // 六角引擎光点
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = c;
      for (let i = 0; i < 6; i++) {
        const ang = i * U.TAU / 6 + this.t * 0.5;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * this.r * 0.78, Math.sin(ang) * this.r * 0.78, 2.5, 0, U.TAU);
        ctx.fill();
      }
      ctx.restore();
    } else {
      // 精英：旋转刀锋
      ctx.rotate(this.t * 1.2);
      ctx.fillStyle = c;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        ctx.rotate(U.TAU / 4);
        ctx.beginPath();
        ctx.moveTo(0, -this.r);
        ctx.lineTo(this.r * 0.45, -this.r * 0.2);
        ctx.lineTo(0, -this.r * 0.3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      // 外圈光环
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(0, 0, this.r * 1.15, 0, U.TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, U.TAU);
      ctx.fill();
    }
    ctx.restore();

    // 血量条（中型/精英）
    if ((this.type === 'bomber' || this.type === 'elite') && this.hp < this.maxHp) {
      const w = this.r * 2, hh = 4;
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(x - w / 2, y - this.r - 10, w, hh);
      ctx.fillStyle = '#ff4d6d';
      ctx.fillRect(x - w / 2, y - this.r - 10, w * (this.hp / this.maxHp), hh);
    }
  }
}
