// TUMBLEYARD — canvas renderer.
// One job: draw the sky, ground, every stick and ball, stress colours,
// ghost previews, banners and the HUD. It never changes the world.

import { WORLD, PALETTE } from './config.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ghost = null; // {x1,y1,x2,y2,kind} — beam being aimed
    this.grabbed = null; // particle being dragged
  }

  draw(world, tool, mouse) {
    const ctx = this.ctx;
    const W = WORLD.width, H = WORLD.height;
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Distant hills and sun, for depth.
    ctx.fillStyle = 'rgba(255,176,46,0.9)';
    ctx.beginPath(); ctx.arc(1120, 110, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(20,30,50,0.35)';
    ctx.beginPath();
    ctx.moveTo(0, WORLD.groundY);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, WORLD.groundY - 60 - 30 * Math.sin(x / 260));
    ctx.lineTo(W, WORLD.groundY); ctx.closePath(); ctx.fill();
    // Clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (const [cx, cy, s] of [[220, 90, 1], [640, 60, 0.7], [980, 150, 0.85]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 70 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 40 * s, cy + 6, 50 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    this.drawGround(world);
    this.drawSticks(world);
    this.drawParticles(world);
    this.drawDebris(world);
    this.drawBlasts(world);
    this.drawGhost();
    this.drawFlag();
    this.drawBanner(world);
    this.drawHud(world, tool, mouse);
  }

  drawGround(world) {
    const ctx = this.ctx;
    for (const g of world.engine.ground) {
      if (g.x1 === -50 && g.y1 === 0) continue; // walls are invisible
      if (g.x1 === 1330 && g.y1 === 0) continue;
      const dx = g.x2 - g.x1, dy = g.y2 - g.y1;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len, ny = dx / len;
      ctx.strokeStyle = PALETTE.groundTop;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      ctx.strokeStyle = PALETTE.ground;
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.moveTo(g.x1 + nx * 14, g.y1 + ny * 14);
      ctx.lineTo(g.x2 + nx * 14, g.y2 + ny * 14);
      ctx.stroke();
    }
    // Gap warning stripes.
    const ctx2 = this.ctx;
    ctx2.fillStyle = 'rgba(255,59,48,0.75)';
    ctx2.font = 'bold 13px sans-serif';
    ctx2.textAlign = 'center';
    ctx2.fillText('⚠ GAP — BRIDGE IT ⚠', (WORLD.gapStart + WORLD.gapEnd) / 2, WORLD.groundY + 34);
  }

  stickColor(s) {
    if (s.kind === 'metal') return PALETTE.metal;
    if (s.kind === 'spring') return PALETTE.spring;
    if (s.kind === 'rope') return PALETTE.rope;
    if (s.kind === 'axle') return PALETTE.metalDark;
    // Wood: shade toward red as strain approaches the break point.
    const t = Math.min(1, s.strain / Math.max(0.05, s.breakAt));
    if (t > 0.85) return PALETTE.stressHigh;
    if (t > 0.55) return PALETTE.stressLow;
    return PALETTE.wood;
  }

  drawSticks(world) {
    const ctx = this.ctx;
    for (const s of world.engine.sticks) {
      ctx.strokeStyle = this.stickColor(s);
      ctx.lineWidth = s.thick;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (s.kind === 'spring') {
        // Zig-zag coil.
        const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const coils = 6;
        ctx.moveTo(s.a.x, s.a.y);
        for (let i = 1; i < coils; i++) {
          const t = i / coils;
          const off = (i % 2 === 0 ? 1 : -1) * 7;
          ctx.lineTo(s.a.x + dx * t + nx * off, s.a.y + dy * t + ny * off);
        }
        ctx.lineTo(s.b.x, s.b.y);
      } else {
        ctx.moveTo(s.a.x, s.a.y);
        ctx.lineTo(s.b.x, s.b.y);
      }
      ctx.stroke();
      // Bolts at the joints of solid sticks.
      if (s.kind === 'wood' || s.kind === 'metal') {
        ctx.fillStyle = '#3a2c18';
        for (const p of [s.a, s.b]) {
          ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  drawParticles(world) {
    const ctx = this.ctx;
    // Balls and wheel centres are big-radius particles: draw them as discs.
    for (const p of world.engine.particles) {
      if (p.r < 6) continue;
      const isWheelHub = world.engine.sticks.some((s) => s.kind === 'metal' && (s.a === p || s.b === p) && p.r === 6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      if (p.r >= 16) {
        // Ball: red with a highlight.
        ctx.fillStyle = PALETTE.ball;
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.35, 0, Math.PI * 2); ctx.fill();
      } else if (isWheelHub) {
        ctx.fillStyle = PALETTE.wheelHub;
        ctx.fill();
      } else {
        ctx.fillStyle = PALETTE.wheel;
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // Wheel rims: dark rings through the rim particles.
    for (const v of world.vehicles) {
      for (const w of v.wheels) {
        const ctx2 = this.ctx;
        ctx2.beginPath();
        ctx2.arc(w.center.x, w.center.y, w.r, 0, Math.PI * 2);
        ctx2.strokeStyle = PALETTE.wheel;
        ctx2.lineWidth = 6;
        ctx2.stroke();
      }
    }
  }

  drawDebris(world) {
    const ctx = this.ctx;
    for (const d of world.debris) {
      ctx.globalAlpha = Math.max(0, d.life / 30);
      ctx.fillStyle = d.color;
      ctx.fillRect(d.x - 3, d.y - 2, 6, 4);
    }
    ctx.globalAlpha = 1;
  }

  drawBlasts(world) {
    const ctx = this.ctx;
    for (const b of world.blasts) {
      ctx.globalAlpha = Math.max(0, b.life / 18);
      ctx.strokeStyle = '#ffb02e';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(4, b.r * 0.4), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawGhost() {
    if (!this.ghost) return;
    const ctx = this.ctx;
    const g = this.ghost;
    ctx.strokeStyle = PALETTE.ghost;
    ctx.lineWidth = g.kind === 'wood' ? 7 : 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(Math.hypot(g.x2 - g.x1, g.y2 - g.y1))} px`, g.x2 + 8, g.y2 - 8);
  }

  drawFlag() {
    const ctx = this.ctx;
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(1180, 560); ctx.lineTo(1180, 470); ctx.stroke();
    ctx.fillStyle = '#37c978';
    ctx.beginPath();
    ctx.moveTo(1180, 470); ctx.lineTo(1224, 482); ctx.lineTo(1180, 496);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', 1202, 520);
  }

  drawBanner(world) {
    if (world.bannerLife <= 0 || !world.banner) return;
    const ctx = this.ctx;
    ctx.globalAlpha = Math.min(1, world.bannerLife / 40);
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText(world.banner, WORLD.width / 2, 200);
    ctx.fillStyle = '#ffd23c';
    ctx.fillText(world.banner, WORLD.width / 2, 200);
    ctx.globalAlpha = 1;
  }

  drawHud(world, tool, mouse) {
    const ctx = this.ctx;
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(12, WORLD.height - 44, 330, 32);
    ctx.fillStyle = PALETTE.ui;
    ctx.fillText(
      `Parts ${world.score.placed}   Breaks ${world.score.breaks}   Blasts ${world.score.blasts}   Tool: ${tool}`,
      22, WORLD.height - 23,
    );
    if (mouse) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '12px sans-serif';
      ctx.fillText(`x ${Math.round(mouse.x)}  y ${Math.round(mouse.y)}`, WORLD.width - 130, WORLD.height - 23);
    }
  }
}
