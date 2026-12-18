interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; color: string; gravity: number; square: boolean;
}

/** Lightweight particle system for flakes, sand, paint mist and confetti. */
export class Fx {
  private ps: Particle[] = [];

  spawn(p: Partial<Particle> & { x: number; y: number }) {
    const max = p.max ?? 0.6;
    this.ps.push({
      vx: 0, vy: 0, size: 3, color: '#fff', gravity: 0, square: false,
      ...p, life: max, max,
    });
    if (this.ps.length > 900) this.ps.splice(0, this.ps.length - 900);
  }

  update(dt: number) {
    for (const p of this.ps) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.ps = this.ps.filter((p) => p.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const p of this.ps) {
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.5);
      ctx.fillStyle = p.color;
      if (p.square) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.life * 8);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  clear() { this.ps = []; }
}
