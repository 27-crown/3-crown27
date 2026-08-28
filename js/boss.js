/* BOSS（多阶段战斗） */
class Boss {
  constructor(wave) {
    const diff = Game.diff || DIFFICULTIES[1];
    this.wave = wave;
    this.maxHp = 4000 * Math.pow(1.12, wave - 1) * (diff.bossHpMul || 1);
    this.hp = this.maxHp;
    this.dmgMul = diff.dmgMul || 1;
    this.x = GW + 120;
    this.y = GH / 2;
    this.w = 160;
    this.h = 120;
    this.r = 62;
    this.phase = 1;
    this.state = 'enter';
    this.t = 0;
    this.fireTimer = 0;
    this.alive = true;
    this.targetX = GW - 180;
    this.targetY = GH / 2;
    this.hitFlash = 0;
  }

  update(dt) {
    this.t += dt;
    if (this.state === 'enter') {
      this.x -= 160 * dt;
      this.y += (this.targetY - this.y) * 1.5 * dt;
      if (this.x <= this.targetX) { this.x = this.targetX; this.state = 'strafe'; }
    } else {
      this.y = this.targetY + Math.sin(this.t * 0.8) * (GH * 0.25);
      this.y = U.clamp(this.y, 80, GH - 80);
    }

    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fire();
      this.fireTimer = this.getFireInterval();
    }
    if (this.hitFlash > 0) this.hitFlash -= dt;
  }

  getFireInterval() {
    if (this.phase === 1) return 1.4;
    if (this.phase === 2) return 1.0;
    return 0.65;
  }

  fire() {
    const tgt = Game.getNearestPlayer(this.x, this.y);
    const toPlayer = Math.atan2(tgt.y - this.y, tgt.x - this.x);
    const dm = this.dmgMul || 1;
    if (this.phase === 1) {
      for (let i = -1; i <= 1; i++) {
        const a = toPlayer + i * 0.15;
        BulletPool.spawn(this.x - this.r, this.y, Math.cos(a) * 260, Math.sin(a) * 260, 14 * dm, 'enemy', 6);
      }
    } else if (this.phase === 2) {
      const n = 12;
      for (let i = 0; i < n; i++) {
        const a = i * U.TAU / n + this.t;
        BulletPool.spawn(this.x - this.r, this.y, Math.cos(a) * 220, Math.sin(a) * 220, 14 * dm, 'enemy', 6);
      }
      BulletPool.spawn(this.x - this.r, this.y, Math.cos(toPlayer) * 300, Math.sin(toPlayer) * 300, 16 * dm, 'enemy', 7);
    } else {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = toPlayer + (i - (n - 1) / 2) * 0.2;
        BulletPool.spawn(this.x - this.r, this.y, Math.cos(a) * 320, Math.sin(a) * 320, 16 * dm, 'enemy', 6);
      }
      const a2 = this.t * 3;
      BulletPool.spawn(this.x - this.r, this.y, Math.cos(a2) * 240, Math.sin(a2) * 240, 14 * dm, 'enemy', 6);
    }
    AudioSys.SFX.enemyShoot();
  }

  takeDamage(d) {
    // 第3阶段暴露弱点，伤害翻倍
    const dmg = this.phase === 3 ? d * 2 : d;
    this.hp -= dmg;
    this.hitFlash = 0.1;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      Game.bossDied(this);
      return;
    }
    const ratio = this.hp / this.maxHp;
    if (ratio <= 0.4 && this.phase < 3) { this.phase = 3; Game.bossPhaseChange(3); }
    else if (ratio <= 0.7 && this.phase < 2) { this.phase = 2; Game.bossPhaseChange(2); }
  }

  draw(ctx) {
    const x = this.x, y = this.y;
    const c = this.phase === 3 ? '#ff2d95' : (this.phase === 2 ? '#ff9e00' : '#b5179e');
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = c;
    ctx.shadowBlur = 30;

    // 主体
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-this.w / 2, 0);
    ctx.lineTo(-this.w / 2 + 20, -this.h / 2);
    ctx.lineTo(this.w / 2 - 10, -this.h * 0.35);
    ctx.lineTo(this.w / 2, -this.h * 0.12);
    ctx.lineTo(this.w / 2, this.h * 0.12);
    ctx.lineTo(this.w / 2 - 10, this.h * 0.35);
    ctx.lineTo(-this.w / 2 + 20, this.h / 2);
    ctx.closePath();
    ctx.fill();

    // 旋转部件
    ctx.save();
    ctx.rotate(this.t * 1.5);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let i = 0; i < 3; i++) {
      ctx.rotate(U.TAU / 3);
      ctx.beginPath();
      ctx.moveTo(0, -this.h / 2 + 6);
      ctx.lineTo(this.w * 0.3, -this.h * 0.2);
      ctx.lineTo(0, -this.h * 0.15);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 核心
    ctx.fillStyle = this.phase === 3 ? '#fff' : '#ffe9a8';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(0, 0, this.phase === 3 ? 20 : 14 + Math.sin(this.t * 4) * 2, 0, U.TAU);
    ctx.fill();

    // 受击闪光
    if (this.hitFlash > 0) {
      ctx.globalAlpha = this.hitFlash * 5;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, this.w / 2, 0, U.TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
