// TUMBLEYARD — verlet physics engine.
// One job: move particles, hold sticks together, break them under stress,
// and keep everything out of the ground. No rendering, no input here.

import { WORLD } from './config.js';

export class Particle {
  constructor(x, y, radius = 3, pinned = false) {
    this.x = x; this.y = y; this.px = x; this.py = y;
    this.r = radius; this.pinned = pinned;
    this.dead = false;
  }
  get vx() { return this.x - this.px; }
  get vy() { return this.y - this.py; }
}

export class Stick {
  // kind: 'wood' | 'metal' | 'spring' | 'rope' | 'axle'
  constructor(a, b, kind = 'wood') {
    this.a = a; this.b = b; this.kind = kind;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.broken = false;
    this.strain = 0;
    this.breakAt = kind === 'metal' ? 0.7 : kind === 'spring' ? 0.9 : kind === 'rope' ? 0.35 : kind === 'axle' ? 0.9 : kind === 'solid' ? 0.6 : 0.18;
    this.thick = kind === 'metal' ? 5 : kind === 'spring' ? 3 : kind === 'rope' ? 2 : kind === 'axle' ? 4 : 7;
  }
  length() { return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y); }
}

export class Engine {
  constructor() {
    this.particles = [];
    this.sticks = [];
    this.ground = []; // {x1,y1,x2,y2}
    this.gravity = WORLD.gravity;
    this.wind = 0;
    this.breaks = 0;
    this.onBreak = null; // (stick) => void, set by the world for sound/particles
  }

  addParticle(p) { this.particles.push(p); return p; }
  addStick(s) { this.sticks.push(s); return s; }

  removeParticles(list) {
    for (const p of list) p.dead = true;
    this.particles = this.particles.filter((p) => !p.dead);
    this.sticks = this.sticks.filter((s) => !s.a.dead && !s.b.dead && !s.broken);
  }

  blast(cx, cy, radius, power) {
    for (const p of this.particles) {
      if (p.pinned) continue;
      const dx = p.x - cx, dy = p.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      if (d < radius) {
        const f = (1 - d / radius) * power;
        p.px -= (dx / d) * f;
        p.py -= (dy / d) * f - f * 0.35;
      }
    }
  }

  step() {
    const g = this.gravity;
    // Integrate.
    for (const p of this.particles) {
      if (p.pinned) { p.px = p.x; p.py = p.y; continue; }
      const vx = (p.x - p.px) * WORLD.damping;
      const vy = (p.y - p.py) * WORLD.damping;
      p.px = p.x; p.py = p.y;
      p.x += vx + this.wind;
      p.y += vy + g;
    }
    // Constraints, several passes. One last satisfy() after the final
    // collide() so the break check below measures settled strain, not the
    // stretch a ground push-out leaves behind.
    for (let it = 0; it < WORLD.iterations; it++) {
      this.satisfy();
      this.collide();
    }
    this.satisfy();
    // Break check after constraints settle.
    for (const s of this.sticks) {
      if (s.broken) continue;
      const d = s.length();
      const strain = Math.abs(d - s.rest) / s.rest;
      s.strain = strain;
      if (strain > s.breakAt) {
        s.broken = true;
        this.breaks++;
        if (this.onBreak) this.onBreak(s);
      }
    }
    this.sticks = this.sticks.filter((s) => !s.broken);
  }

  satisfy() {
    // One clean constraint pass: pull each stick's ends toward its rest length.
    for (const s of this.sticks) {
      if (s.broken) continue;
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      if (s.kind === 'rope' && d <= s.rest) continue;
      const diff = (d - s.rest) / d;
      const stiff = s.kind === 'spring' ? 0.25 : 1.0;
      const ox = dx * diff * stiff, oy = dy * diff * stiff;
      const aFree = s.a.pinned ? 0 : 1, bFree = s.b.pinned ? 0 : 1;
      const sum = aFree + bFree;
      if (sum === 0) continue;
      s.a.x += ox * (aFree / sum);
      s.a.y += oy * (aFree / sum);
      s.b.x -= ox * (bFree / sum);
      s.b.y -= oy * (bFree / sum);
    }
  }

  groundFriction(p, nx, ny) {
    const vx = p.x - p.px, vy = p.y - p.py;
    const vn = vx * nx + vy * ny;
    const tx = (vx - vn * nx) * 0.1, ty = (vy - vn * ny) * 0.1;
    p.px = p.x - tx;
    p.py = p.y - ty;
  }

  collide() {
    // Particles vs ground segments, by signed distance to each segment.
    // The push-out always goes along the segment's inward normal (toward the
    // yard), never radially from the closest point: a radial push keeps a
    // particle that tunnelled below a floor stuck below it, and the wheel
    // then ratchets itself into the ground. Signed distance catches a
    // particle however deep it tunnelled and puts it back on top.
    // A contact also kills the normal velocity and bleeds off tangential
    // velocity — that friction is what lets a tower of blocks stand instead
    // of sliding apart, and what lets a wheel grip and roll.
    for (const p of this.particles) {
      if (p.pinned) continue;
      for (const g of this.ground) {
        const dx = g.x2 - g.x1, dy = g.y2 - g.y1;
        const len = Math.hypot(dx, dy) || 1;
        // Inward normal: the one pointing toward the yard's centre.
        let nx = -dy / len, ny = dx / len;
        const mx = (g.x1 + g.x2) / 2, my = (g.y1 + g.y2) / 2;
        if ((640 - mx) * nx + (320 - my) * ny < 0) { nx = -nx; ny = -ny; }
        // Closest point on the segment, for the along-segment extent.
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - g.x1) * dx + (p.y - g.y1) * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = g.x1 + dx * t, cy = g.y1 + dy * t;
        const min = p.r + 1;
        if (t > 0 && t < 1) {
          // Interior: signed distance to the line; the inward normal decides.
          const sd = (p.x - cx) * nx + (p.y - cy) * ny;
          if (sd < min) {
            const push = min - sd;
            p.x += nx * push;
            p.y += ny * push;
            this.groundFriction(p, nx, ny);
          }
        } else {
          // Past an endpoint: radial push away from the corner.
          const px = p.x - cx, py = p.y - cy;
          const d = Math.hypot(px, py);
          if (d < min && d > 0.0001) {
            const rx = px / d, ry = py / d;
            p.x = cx + rx * min;
            p.y = cy + ry * min;
            this.groundFriction(p, rx, ry);
          }
        }
      }
    }
    // Particles vs sticks (beams have thickness; balls rest on them).
    const sticks = this.sticks;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.pinned) continue;
      for (let j = 0; j < sticks.length; j++) {
        const s = sticks[j];
        if (s.broken || s.a === p || s.b === p) continue;
        if (s.kind === 'rope' || s.kind === 'spring') continue;
        const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = s.a.x + dx * t, cy = s.a.y + dy * t;
        const px = p.x - cx, py = p.y - cy;
        const d = Math.hypot(px, py);
        const min = p.r + s.thick / 2;
        if (d < min && d > 0.0001) {
          const nx = px / d, ny = py / d;
          p.x = cx + nx * min;
          p.y = cy + ny * min;
          const vx = p.x - p.px, vy = p.y - p.py;
          const vn = vx * nx + vy * ny;
          const tx = (vx - vn * nx) * 0.7, ty = (vy - vn * ny) * 0.7;
          p.px = p.x - tx;
          p.py = p.y - ty;
        }
      }
    }
    // Circles vs circles (balls and wheels push each other apart).
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        if (a.r < 6 || b.r < 6) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.r + b.r;
        if (d < min && d > 0.0001) {
          const push = (min - d) / 2;
          const nx = dx / d, ny = dy / d;
          if (!a.pinned) { a.x -= nx * push; a.y -= ny * push; }
          if (!b.pinned) { b.x += nx * push; b.y += ny * push; }
        }
      }
    }
  }
}
