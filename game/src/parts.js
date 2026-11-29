// TUMBLEYARD — part factories.
// One job: turn a click or a preset into particles + sticks the engine can move.
// Every part is built from the same two primitives, so anything can break.

import { Particle, Stick } from './physics.js';

export function makeBeam(engine, x1, y1, x2, y2, kind = 'wood') {
  const a = engine.addParticle(new Particle(x1, y1, 4));
  const b = engine.addParticle(new Particle(x2, y2, 4));
  const s = engine.addStick(new Stick(a, b, kind));
  return { particles: [a, b], sticks: [s], type: 'beam', kind };
}

export function makeBlock(engine, cx, cy, w = 46, h = 46, kind = 'solid') {
  const hw = w / 2, hh = h / 2;
  const tl = engine.addParticle(new Particle(cx - hw, cy - hh, 4));
  const tr = engine.addParticle(new Particle(cx + hw, cy - hh, 4));
  const br = engine.addParticle(new Particle(cx + hw, cy + hh, 4));
  const bl = engine.addParticle(new Particle(cx - hw, cy + hh, 4));
  const sticks = [
    new Stick(tl, tr, kind), new Stick(tr, br, kind),
    new Stick(br, bl, kind), new Stick(bl, tl, kind),
    new Stick(tl, br, kind),
  ];
  for (const s of sticks) engine.addStick(s);
  return { particles: [tl, tr, br, bl], sticks, type: 'block', kind, cx, cy, w, h };
}

export function makeBall(engine, x, y, r = 16) {
  const p = engine.addParticle(new Particle(x, y, r));
  return { particles: [p], sticks: [], type: 'ball', r };
}

export function makeWheel(engine, x, y, r = 22) {
  const c = engine.addParticle(new Particle(x, y, 6));
  const rim = [];
  const spokes = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    rim.push(engine.addParticle(new Particle(x + Math.cos(a) * r, y + Math.sin(a) * r, 5)));
  }
  for (let i = 0; i < n; i++) {
    spokes.push(engine.addStick(new Stick(c, rim[i], 'metal')));
    engine.addStick(new Stick(rim[i], rim[(i + 1) % n], 'metal'));
  }
  return { particles: [c, ...rim], sticks: spokes, type: 'wheel', r, center: c, rim };
}

export function makeSpring(engine, x1, y1, x2, y2) {
  const a = engine.addParticle(new Particle(x1, y1, 4));
  const b = engine.addParticle(new Particle(x2, y2, 4));
  const s = engine.addStick(new Stick(a, b, 'spring'));
  return { particles: [a, b], sticks: [s], type: 'spring' };
}

export function makeRope(engine, x1, y1, x2, y2, segments = 6) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    pts.push(engine.addParticle(new Particle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 3)));
  }
  const sticks = [];
  for (let i = 0; i < segments; i++) sticks.push(engine.addStick(new Stick(pts[i], pts[i + 1], 'rope')));
  return { particles: pts, sticks, type: 'rope' };
}

// A drivable vehicle: block chassis + two motor wheels on axle sticks.
export function makeVehicle(engine, x, y) {
  // Chassis rides high (y-48): the wheel's top rim must clear the chassis
  // floor by more than a rim radius plus half a beam, or the wheel wedges
  // against it and the whole vehicle porpoises.
  const chassis = makeBlock(engine, x, y - 48, 84, 30, 'solid');
  // Second diagonal: a chassis must stay a rigid box under motor torque.
  engine.addStick(new Stick(chassis.particles[1], chassis.particles[3], 'solid'));
  const w1 = makeWheel(engine, x - 28, y + 8, 20);
  const w2 = makeWheel(engine, x + 28, y + 8, 20);
  const axles = [
    engine.addStick(new Stick(chassis.particles[3], w1.center, 'axle')),
    engine.addStick(new Stick(chassis.particles[2], w2.center, 'axle')),
  ];
  return {
    particles: [...chassis.particles, ...w1.particles, ...w2.particles],
    sticks: [...chassis.sticks, ...w1.sticks, ...w2.sticks, ...axles],
    type: 'vehicle', wheels: [w1, w2], chassis, x, y,
  };
}

// Spin a wheel's rim around its centre — the motor. `power` 0..1, dir +1/-1.
// Capped: once the hub is already rolling at speed, pushing harder only
// tears the spokes out, so the motor backs off.
export function driveWheel(wheel, power, dir) {
  const c = wheel.center;
  const cvx = c.x - c.px;
  if (dir > 0 && cvx > 5) return;
  if (dir < 0 && cvx < -5) return;
  // Spin cap: measure the rim's tangential speed at two opposite points.
  // In the air there is no ground to push against, so an uncapped motor
  // just spins the wheel faster until its own spokes tear out.
  const spinOf = (p) => {
    const dx = p.x - c.x, dy = p.y - c.y;
    const d = Math.hypot(dx, dy) || 1;
    const rvx = (p.x - p.px) - (c.x - c.px);
    const rvy = (p.y - p.py) - (c.y - c.py);
    return (rvx * dy - rvy * dx) / d;
  };
  const spin = (spinOf(wheel.rim[0]) + spinOf(wheel.rim[4])) / 2;
  if (dir > 0 && spin < -4) return;
  if (dir < 0 && spin > 4) return;
  for (const p of wheel.rim) {
    const dx = p.x - c.x, dy = p.y - c.y;
    const d = Math.hypot(dx, dy) || 1;
    const tx = dy / d, ty = -dx / d; // tangent: +dir rolls the wheel right
    const push = power * 0.5 * dir;
    p.px -= tx * push;
    p.py -= ty * push;
  }
}

// A wobbly tower of blocks, for collapse scenes. Neighbouring rows are
// pinned together with two wooden sticks (mortar): the tower stands on its
// own until something smashes it, and then those pins snap like the rest.
export function makeTower(engine, baseX, baseY, rows, random) {
  const parts = [];
  let prev = null;
  for (let r = 0; r < rows; r++) {
    const y = baseY - 24 - r * 47;
    const wobble = (random() - 0.5) * 6;
    const block = makeBlock(engine, baseX + wobble, y, 46, 46, r % 2 ? 'metal' : 'wood');
    parts.push(block);
    if (prev) {
      engine.addStick(new Stick(prev.particles[0], block.particles[3], 'wood'));
      engine.addStick(new Stick(prev.particles[1], block.particles[2], 'wood'));
    }
    prev = block;
    if (r % 3 === 2) {
      parts.push(makeBeam(engine, baseX - 40, y - 23, baseX + 40, y - 23, 'wood'));
    }
  }
  return parts;
}

// A truss bridge across the gap: a flat deck at ground level on both banks,
// with the truss hanging BELOW the deck so a vehicle can drive over a clear
// road. The deck ends are pinned to the banks (a real bridge is anchored at
// its abutments): without this the hanging truss acts as a pendulum and the
// whole bridge tilts/collapses under load. Top chord stays off the deck so
// the road stays clear.
export function makeBridge(engine, x1, x2, deckY) {
  const panels = 6;
  const stepX = (x2 - x1) / panels;
  const lowY = deckY + 42;
  const deck = [], low = [];
  for (let i = 0; i <= panels; i++) {
    deck.push(engine.addParticle(new Particle(x1 + i * stepX, deckY, 4)));
    low.push(engine.addParticle(new Particle(x1 + i * stepX, lowY, 4)));
  }
  deck[0].pinned = true;
  deck[panels].pinned = true;
  const sticks = [];
  // Steel truss (metal, breakAt 0.7): a wood deck chain (breakAt 0.18) cannot
  // carry the hanging truss + ball/vehicle loads in catenary tension — it
  // snaps before the sag can stabilise. A steel bridge is a normal thing,
  // and metal is a first-class material in this game.
  const beam = (a, b, kind = 'metal') => sticks.push(engine.addStick(new Stick(a, b, kind)));
  for (let i = 0; i < panels; i++) {
    beam(deck[i], deck[i + 1]); // deck chord
    beam(low[i], low[i + 1]); // lower chord
    beam(deck[i], low[i]); // vertical
    beam(deck[i], low[i + 1]); // diagonal
  }
  beam(deck[panels], low[panels]); // far vertical
  return { particles: [...deck, ...low], sticks, type: 'bridge' };
}
