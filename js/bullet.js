/* 子弹类（含对象池）支持多种弹型 */
class Bullet {
  constructor() { this.reset(0, 0, 0, 0, 0, 'player'); }

  reset(x, y, vx, vy, damage, owner, radius = 4, type = 'normal', opts = {}) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.damage = damage;
    this.owner = owner;
    this.radius = radius;
    this.active = true;
    this.type = type;
    this.life = (type === 'rail') ? (opts.life || 0.7) : (opts.life || 6);
    this.color = owner === 'player' ? '#00e5ff' : (owner === 'player2' ? '#ff9f1c' : '#ff4d6d');
    this.home = opts.home || 0;       // 追踪强度（0=不追踪）
    this.orbit = opts.orbit || null;  // 环绕中心 {x,y}
    this.orbitAngle = opts.orbitAngle || 0;
    this.orbitR = opts.orbitR || 42;
    this.orbitSpd = opts.orbitSpd || 3.5;
    this.flash = opts.flash || 0;
    if (type === 'rail') { this.radius = 8; }
    if (type === 'missile') this.radius = 6;
  }

  update(dt) {
    if (this.type === 'missile' && this.home > 0 && (this.owner === 'player' || this.owner === 'player2')) {
      let best = null, bd = 1e9;
      for (const e of Game.enemies) {
        if (!e.alive) continue;
        const d = U.dist(e.x, e.y, this.x, this.y);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best && Game.boss && Game.boss.alive) best = Game.boss;
      // 双人PK时导弹也可锁定对方战机
      if (Game.mode === 'duel') {
        const foe = this.owner === 'player' ? Game.player2 : Game.player;
        if (foe && foe.alive) {
          const d = U.dist(foe.x, foe.y, this.x, this.y);
          if (d < bd) { bd = d; best = foe; }
        }
      }
      if (best) {
        const a = Math.atan2(best.y - this.y, best.x - this.x);
        const cur = Math.atan2(this.vy, this.vx);
        let diff = a - cur;
        while (diff > Math.PI) diff -= U.TAU;
        while (diff < -Math.PI) diff += U.TAU;
        const na = cur + U.clamp(diff, -this.home * dt, this.home * dt);
        const sp = Math.hypot(this.vx, this.vy);
        this.vx = Math.cos(na) * sp;
        this.vy = Math.sin(na) * sp;
      }
    }

    if (this.type === 'orbit' && this.orbit) {
      this.orbitAngle += this.orbitSpd * dt;
      this.x = this.orbit.x + Math.cos(this.orbitAngle) * this.orbitR;
      this.y = this.orbit.y + Math.sin(this.orbitAngle) * this.orbitR;
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    this.life -= dt;
    if (this.life <= 0 || this.x < -24 || this.x > GW + 24 || this.y < -24 || this.y > GH + 24) {
      this.active = false;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 8;
    ctx.fillStyle = this.color;
    const isP2 = this.owner === 'player2' || this.color === '#ff9f1c';
    if (this.type === 'rail') {
      const ang = Math.atan2(this.vy, this.vx);
      ctx.translate(this.x, this.y);
      ctx.rotate(ang);
      const len = 26;
      ctx.fillStyle = this.color;
      ctx.fillRect(-len, -5, len * 2, 10);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-len + 4, -2, len * 2 - 8, 4);
    } else if (this.type === 'missile') {
      const ang = Math.atan2(this.vy, this.vx);
      ctx.translate(this.x, this.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(this.radius + 6, 0);
      ctx.lineTo(-this.radius, -4);
      ctx.lineTo(-this.radius, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, U.TAU);
      ctx.fill();
    } else if (this.type === 'orbit') {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, U.TAU);
      ctx.fill();
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 3, 0, U.TAU);
      ctx.stroke();
    } else {
      const ang = Math.atan2(this.vy, this.vx);
      ctx.translate(this.x, this.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(this.radius + 4, 0);
      ctx.lineTo(-this.radius, -2.5);
      ctx.lineTo(-this.radius, 2.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/* 子弹对象池 */
const BulletPool = (() => {
  const pool = [];
  const SIZE = 800;
  for (let i = 0; i < SIZE; i++) pool.push(new Bullet());
  let idx = 0;

  function spawn(x, y, vx, vy, damage, owner, radius, type, opts) {
    const b = pool[idx];
    idx = (idx + 1) % SIZE;
    b.reset(x, y, vx, vy, damage, owner, radius, type, opts);
    return b;
  }

  function all() {
    const out = [];
    for (const b of pool) if (b.active) out.push(b);
    return out;
  }

  function clear() { pool.forEach((b) => (b.active = false)); }

  return { spawn, all, clear };
})();
