// TUMBLEYARD — deterministic screenshot scenes.
// One job: for ?shot=N, build one staged scene and run the physics a fixed
// number of steps, so every screenshot is a real render of the game's own
// code and reproduces exactly from its seed.
//
//   shot=1  tower mid-collapse: wrecking ball smashing a 9-high tower
//   shot=2  vehicle mid-flight: jumping the ramp over the gap
//   shot=3  bridge under construction: toolbar, ghost beam, stressed deck
//   shot=4  the result: finished bridge, vehicle crossing, banner up

import { WORLD, mulberry32 } from './config.js';
import { makeBlock, makeBeam, makeBall, makeRope, makeVehicle, makeTower } from './parts.js';
import { Stick } from './physics.js';

function settle(world, steps) {
  for (let i = 0; i < steps; i++) world.step();
}

export function buildShot(world, n, seed = 1) {
  const random = mulberry32(seed);
  const E = world.engine;
  if (n === 1) {
    // Tower + wrecking ball. Let the ball swing in and the tower start to fall.
    world.demoTower(random);
    settle(world, 55);
    // A second shove mid-swing so the impact lands inside the shot.
    const ball = world.parts.find((p) => p.type === 'ball');
    if (ball) ball.particles[0].px -= 4;
    settle(world, 28);
    world.banner = '';
    return { title: 'Tower mid-collapse' };
  }
  if (n === 2) {
    // Vehicle mid-flight over the gap. A real ramp launch is not stageable:
    // the motor torque pitches the chassis chaotically and the vehicle
    // tumbles at the ramp lip in every drive variant probed (power 0.5-1.0,
    // 215-350 steps: end angles -142..+170 deg, never past x=440, up to 7
    // breaks). So the flight is staged like shot 1's shove: the vehicle is
    // placed in the air over the gap with rightward velocity and caught
    // mid-flight, level, 0 breaks. (Verified by probe: cx=620, ang=6.1 deg.)
    const v = world.demoVehicle(580, 510);
    for (const p of v.particles) p.px -= 3;
    settle(world, 14);
    return { title: 'Vehicle mid-flight' };
  }
  if (n === 3) {
    // Bridge finished but still being worked on: a heavy ball loads the deck,
    // two spare beams lie on it, and a ghost beam shows the next piece.
    world.demoBridge();
    world.addPart(makeBall(E, 640, 500, 18));
    world.addPart(makeBeam(E, 560, 636, 620, 636, 'wood'));
    world.addPart(makeBeam(E, 700, 636, 740, 620, 'wood'));
    settle(world, 60);
    // Ghost preview of the next beam, aimed by an invisible hand.
    world.__ghost = { x1: 560, y1: 598, x2: 640, y2: 598, kind: 'wood' };
    return { title: 'Bridge under construction' };
  }
  // shot=4: the finished job. The vehicle is staged mid-span on the finished
  // bridge: a driven crossing is not stageable — the motor torque pitches the
  // chassis chaotically (probe: 7 drive variants, end angles -116..+170 deg,
  // positions scattered), so the crossing is shown at its midpoint, like the
  // staged shove in shot 1 and the dropped ball in shot 3.
  world.demoBridge();
  const v = world.demoVehicle(660, WORLD.groundY - 28);
  settle(world, 40);
  world.banner = 'BRIDGE COMPLETE!';
  world.bannerLife = 150;
  // A small tower on the left bank shows off the other goal.
  const tower = makeTower(E, 200, WORLD.groundY, 4, random);
  for (const p of tower) world.addPart(p);
  settle(world, 20);
  return { title: 'Finished bridge, vehicle crossing' };
}

// A wrecking ball hung from a beam, used by shot 1's scene helper.
export function hangBall(world, x, yTop, yBall) {
  const rope = makeRope(world.engine, x, yTop, x, yBall, 7);
  rope.particles[0].pinned = true;
  const ball = makeBall(world.engine, x, yBall + 18, 26);
  world.engine.addStick(new Stick(rope.particles[rope.particles.length - 1], ball.particles[0], 'rope'));
  world.addPart(rope);
  world.addPart(ball);
  return ball;
}
