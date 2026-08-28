/* 道具类 */
class Powerup {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.type = type;
    this.speed = 130;
    this.alive = true;
    this.t = U.rand(0, 10);
    this.r = 14;
    const cf = { P: '#ffd700', S: '#00ff88', O: '#00e5ff', H: '#ff5c8a', M: '#c77dff' };
    this.color = cf[type] || '#ffffff';
  }

  update(dt) {
    this.x -= this.speed * dt;
    this.y += Math.sin(this.t * 3) * 20 * dt;
    this.t += dt;
    if (this.x < -30) this.alive = false;
  }

  draw(ctx) {
    const x = this.x, y = this.y;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, this.r, 0, U.TAU);
    ctx.stroke();
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(x, y, this.r - 4, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 13px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.type, x, y + 1);
    ctx.restore();
  }
}
