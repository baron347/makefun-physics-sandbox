// TUMBLEYARD — mouse, keyboard and toolbar.
// One job: turn clicks and drags into world actions, and keep the DOM
// toolbar and the side panel in sync with the world. No physics here.

import { makeBeam, makeBlock, makeWheel, makeBall, makeSpring, makeRope } from './parts.js';
import { WORLD } from './config.js';

export class Input {
  constructor(world, renderer, canvas, sounds) {
    this.world = world;
    this.renderer = renderer;
    this.canvas = canvas;
    this.sounds = sounds;
    this.mouse = { x: 0, y: 0, down: false };
    this.dragStart = null;
    this.grabbed = null;
    this.snap = true;
    this.bindToolbar();
    this.bindCanvas();
    this.bindKeys();
    this.refreshPanel();
  }

  snapTo(v) { return this.snap ? Math.round(v / 10) * 10 : v; }

  canvasPos(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * WORLD.width,
      y: ((e.clientY - r.top) / r.height) * WORLD.height,
    };
  }

  nearestParticle(x, y, maxD = 26) {
    let best = null, bestD = maxD;
    for (const p of this.world.engine.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  }

  bindCanvas() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      this.sounds.unlock();
      const p = this.canvasPos(e);
      this.mouse.down = true;
      this.mouse.x = p.x; this.mouse.y = p.y;
      const tool = this.world.tool;
      if (tool === 'blast') { this.world.blastAt(p.x, p.y); this.sounds.blast(); return; }
      if (tool === 'eraser') { this.eraseAt(p.x, p.y); return; }
      if (tool === 'grab') {
        this.grabbed = this.nearestParticle(p.x, p.y, 40);
        if (this.grabbed) this.grabbed.pinned = true;
        return;
      }
      if (tool === 'block') {
        this.world.addPart(makeBlock(this.world.engine, this.snapTo(p.x), this.snapTo(p.y)));
        this.sounds.pop(); this.refreshPanel(); return;
      }
      if (tool === 'wheel') {
        this.world.addPart(makeWheel(this.world.engine, p.x, p.y, 22));
        this.sounds.pop(); this.refreshPanel(); return;
      }
      if (tool === 'ball') {
        this.world.addPart(makeBall(this.world.engine, p.x, p.y, 16));
        this.sounds.pop(); this.refreshPanel(); return;
      }
      if (tool === 'spring' || tool === 'rope' || tool === 'beam') {
        this.dragStart = { x: this.snapTo(p.x), y: this.snapTo(p.y) };
      }
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.canvasPos(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
      if (this.grabbed) {
        this.grabbed.x = p.x; this.grabbed.y = p.y;
        this.grabbed.px = p.x; this.grabbed.py = p.y;
      }
      if (this.dragStart) {
        this.renderer.ghost = {
          x1: this.dragStart.x, y1: this.dragStart.y,
          x2: this.snapTo(p.x), y2: this.snapTo(p.y),
          kind: this.world.tool,
        };
      }
    });
    const finishDrag = () => {
      if (this.grabbed) { this.grabbed.pinned = false; this.grabbed = null; }
      if (this.dragStart) {
        const a = this.dragStart;
        const b = { x: this.snapTo(this.mouse.x), y: this.snapTo(this.mouse.y) };
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len > 14) {
          const tool = this.world.tool;
          if (tool === 'beam') this.world.addPart(makeBeam(this.world.engine, a.x, a.y, b.x, b.y, 'wood'));
          if (tool === 'spring') this.world.addPart(makeSpring(this.world.engine, a.x, a.y, b.x, b.y));
          if (tool === 'rope') this.world.addPart(makeRope(this.world.engine, a.x, a.y, b.x, b.y, Math.max(3, Math.round(len / 24))));
          this.sounds.pop();
          this.refreshPanel();
        }
        this.dragStart = null;
        this.renderer.ghost = null;
      }
      this.mouse.down = false;
    };
    c.addEventListener('pointerup', finishDrag);
    c.addEventListener('pointerleave', () => { if (this.mouse.down) finishDrag(); });
  }

  eraseAt(x, y) {
    // Remove the part whose particle is nearest the click.
    const p = this.nearestParticle(x, y, 34);
    if (!p) return;
    const part = this.world.parts.find((pt) => pt.particles.includes(p));
    if (!part) return;
    this.world.engine.removeParticles(part.particles);
    this.world.parts = this.world.parts.filter((pt) => pt !== part);
    this.world.vehicles = this.world.vehicles.filter((v) => v !== part);
    this.sounds.thud();
    this.refreshPanel();
  }

  bindToolbar() {
    document.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => this.setTool(btn.dataset.tool));
    });
    const set = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    set('btn-pause', () => {
      this.world.paused = !this.world.paused;
      document.getElementById('btn-pause').textContent = this.world.paused ? '▶ Play' : '⏸ Pause';
    });
    set('btn-clear', () => { this.world.clear(); this.refreshPanel(); });
    set('btn-undo', () => { this.world.undo(); this.refreshPanel(); });
    set('btn-tower', () => { this.world.demoTower(Math.random); this.sounds.pop(); this.refreshPanel(); });
    set('btn-vehicle', () => { this.world.demoVehicle(); this.sounds.pop(); this.refreshPanel(); });
    set('btn-bridge', () => { this.world.demoBridge(Math.random); this.sounds.pop(); this.refreshPanel(); });
    set('btn-ball', () => { this.world.demoBall(); this.sounds.pop(); this.refreshPanel(); });
    set('btn-blast-demo', () => { this.world.blastAt(640, 300); this.sounds.blast(); });
    const grav = document.getElementById('gravity');
    if (grav) grav.addEventListener('input', () => {
      this.world.gravityScale = Number(grav.value);
      document.getElementById('gravity-val').textContent = `${Number(grav.value).toFixed(1)}×`;
    });
    const wind = document.getElementById('wind');
    if (wind) wind.addEventListener('input', () => {
      this.world.wind = Number(wind.value);
      document.getElementById('wind-val').textContent = Number(wind.value).toFixed(2);
    });
    const snap = document.getElementById('snap');
    if (snap) snap.addEventListener('change', () => { this.snap = snap.checked; });
  }

  setTool(tool) {
    this.world.tool = tool;
    document.querySelectorAll('[data-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
    document.getElementById('tool-name').textContent = tool;
  }

  bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.key === ' ') { e.preventDefault(); this.world.paused = !this.world.paused; }
      if (e.key === 'ArrowLeft' || e.key === 'a') this.world.driving = -1;
      if (e.key === 'ArrowRight' || e.key === 'd') this.world.driving = 1;
      const map = { 1: 'grab', 2: 'beam', 3: 'block', 4: 'wheel', 5: 'ball', 6: 'spring', 7: 'rope', 8: 'blast', 9: 'eraser' };
      if (map[e.key]) this.setTool(map[e.key]);
      if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { this.world.undo(); this.refreshPanel(); }
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'ArrowRight' || e.key === 'd') this.world.driving = 0;
    });
  }

  refreshPanel() {
    const g1 = this.world.goalTower();
    const g2 = this.world.goalBridge();
    const g3 = this.world.goalDrive();
    const setGoal = (id, g) => {
      const el = document.getElementById(id);
      if (el) { el.textContent = (g.done ? '✅ ' : '⬜ ') + g.label; el.classList.toggle('done', g.done); }
    };
    setGoal('goal-tower', g1);
    setGoal('goal-bridge', g2);
    setGoal('goal-drive', g3);
    const parts = document.getElementById('stat-parts');
    if (parts) parts.textContent = String(this.world.score.placed);
  }
}
