// TUMBLEYARD — world state.
// One job: own the engine, the ground, the goals, and every part the player
// or a shot scene adds. Rendering and input live elsewhere.

import { Engine, Stick } from './physics.js';
import { WORLD } from './config.js';
import { makeTower, makeBridge, makeVehicle, makeBall, makeRope, driveWheel } from './parts.js';

export const TOOLS = ['grab', 'beam', 'block', 'wheel', 'ball', 'spring', 'rope', 'blast', 'eraser'];

export class World {
  constructor() {
    this.engine = new Engine();
    this.parts = []; // every placed part, for counts and undo
    this.vehicles = [];
    this.debris = []; // {x,y,vx,vy,life,color} — visual splinters on a break
    this.blasts = []; // {x,y,r,life} — expanding rings
    this.tool = 'beam';
    this.paused = false;
    this.driving = 0; // -1, 0, +1 while a drive key is held
    this.gravityScale = 1;
    this.wind = 0;
    this.score = { placed: 0, breaks: 0, blasts: 0 };
    this.banner = ''; // big centre message, e.g. "BRIDGE COMPLETE!"
    this.bannerLife = 0;
    this.setupGround();
    this.engine.onBreak = (s) => this.onStickBreak(s);
  }

  setupGround() {
    const g = this.engine.ground;
    const Y = WORLD.groundY;
    g.push({ x1: -50, y1: Y, x2: WORLD.gapStart, y2: Y }); // left bank
    g.push({ x1: 280, y1: Y, x2: 430, y2: 575 }); // launch ramp (clear of the bridge at x>=500)
    g.push({ x1: WORLD.gapEnd, y1: Y, x2: 980, y2: Y }); // right bank
    g.push({ x1: 980, y1: Y, x2: 1120, y2: 560 }); // jump ramp
    g.push({ x1: 1120, y1: 560, x2: 1330, y2: 560 }); // landing plateau
    g.push({ x1: -50, y1: 0, x2: -50, y2: Y }); // left wall
    g.push({ x1: 1330, y1: 0, x2: 1330, y2: 560 }); // right wall
  }

  onStickBreak(s) {
    this.score.breaks++;
    const mx = (s.a.x + s.b.x) / 2, my = (s.a.y + s.b.y) / 2;
    for (let i = 0; i < 6; i++) {
      this.debris.push({
        x: mx, y: my,
        vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 3,
        life: 30, color: s.kind === 'metal' ? '#9aa7b5' : '#b07a3f',
      });
    }
    if (this.onBreakSound) this.onBreakSound();
  }

  addPart(part) {
    this.parts.push(part);
    this.score.placed++;
    if (part.type === 'vehicle') this.vehicles.push(part);
    return part;
  }

  undo() {
    const part = this.parts.pop();
    if (!part) return;
    this.engine.removeParticles(part.particles);
    if (part.type === 'vehicle') this.vehicles = this.vehicles.filter((v) => v !== part);
  }

  clear() {
    for (const part of [...this.parts]) this.engine.removeParticles(part.particles);
    this.parts = [];
    this.vehicles = [];
    this.debris = [];
    this.score.breaks = 0;
  }

  blastAt(x, y) {
    this.engine.blast(x, y, 130, 14);
    this.blasts.push({ x, y, r: 10, life: 18 });
    this.score.blasts++;
    if (this.onBlastSound) this.onBlastSound();
  }

  step() {
    if (this.paused) return;
    this.engine.gravity = WORLD.gravity * this.gravityScale;
    this.engine.wind = this.wind;
    this.engine.step();
    // Drive any vehicle whose key is held.
    if (this.driving !== 0) {
      for (const v of this.vehicles) {
        for (const w of v.wheels) driveWheel(w, 1, this.driving);
      }
    }
    for (const d of this.debris) {
      d.x += d.vx; d.y += d.vy; d.vy += 0.3; d.life--;
    }
    this.debris = this.debris.filter((d) => d.life > 0 && d.y < 820);
    for (const b of this.blasts) { b.r += 9; b.life--; }
    this.blasts = this.blasts.filter((b) => b.life > 0);
    if (this.bannerLife > 0) this.bannerLife--;
    this.checkGoals();
  }

  // ---- goals: the three challenges on the side panel ----
  goalTower() {
    // Highest block top above the left bank.
    let top = WORLD.groundY;
    for (const part of this.parts) {
      if (part.type !== 'block') continue;
      for (const p of part.particles) top = Math.min(top, p.y);
    }
    const height = Math.round((WORLD.groundY - top) / 46);
    return { done: height >= 8, label: `Tower 8 blocks high (${height}/8)` };
  }

  goalBridge() {
    // Deck-level sticks whose x-intervals, merged, cover the whole gap.
    const intervals = [];
    for (const s of this.engine.sticks) {
      const midY = (s.a.y + s.b.y) / 2;
      if (midY < 560 || midY > 660) continue;
      intervals.push([Math.min(s.a.x, s.b.x), Math.max(s.a.x, s.b.x)]);
    }
    intervals.sort((a, b) => a[0] - b[0]);
    let start = Infinity, reach = -Infinity;
    for (const [lo, hi] of intervals) {
      if (reach === -Infinity) { start = lo; reach = hi; }
      else if (lo > reach + 60) break; // gap in the deck
      else reach = Math.max(reach, hi);
    }
    const done = start < WORLD.gapStart + 30 && reach > WORLD.gapEnd - 30;
    return done
      ? { done: true, label: 'Bridge the gap — DONE' }
      : { done: false, label: 'Bridge the gap (span 520–760)' };
  }

  goalDrive() {
    for (const v of this.vehicles) {
      const cx = v.chassis.particles.reduce((s, p) => s + p.x, 0) / 4;
      if (cx > 1150) return { done: true, label: 'Drive past the flag — DONE' };
    }
    return { done: false, label: 'Drive past the flag (x > 1150)' };
  }

  checkGoals() {
    if (!this._bridgeDone && this.goalBridge().done) {
      this._bridgeDone = true;
      this.banner = 'BRIDGE COMPLETE!';
      this.bannerLife = 150;
      if (this.onGoalSound) this.onGoalSound();
    }
    if (!this._driveDone && this.goalDrive().done) {
      this._driveDone = true;
      this.banner = 'FINISH! VEHICLE CROSSED!';
      this.bannerLife = 150;
      if (this.onGoalSound) this.onGoalSound();
    }
  }

  // ---- preset scenes, used by the shot modes and the demo buttons ----
  demoTower(random) {
    const parts = makeTower(this.engine, 240, WORLD.groundY, 9, random);
    for (const p of parts) this.addPart(p);
    // Wrecking ball: a rope pinned high, with a heavy ball at its end.
    const rope = makeRope(this.engine, 430, 90, 430, 300, 7);
    rope.particles[0].pinned = true;
    const ball = makeBall(this.engine, 430, 318, 26);
    this.engine.addStick(new Stick(rope.particles[rope.particles.length - 1], ball.particles[0], 'rope'));
    this.addPart(rope);
    this.addPart(ball);
    // Give the ball a sideways shove so it swings into the tower.
    ball.particles[0].px -= 7;
    return parts;
  }

  demoVehicle(x = 830, y = WORLD.groundY - 28) {
    const v = makeVehicle(this.engine, x, y);
    this.addPart(v);
    return v;
  }

  demoBridge() {
    const bridge = makeBridge(this.engine, WORLD.gapStart - 20, WORLD.gapEnd + 20, WORLD.groundY);
    this.addPart(bridge);
    return bridge;
  }

  demoBall() {
    return this.addPart(makeBall(this.engine, 640, 200, 18));
  }
}
