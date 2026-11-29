// TUMBLEYARD — boot and game loop.
// One job: wire world + renderer + input + sound together, run the fixed
// timestep loop, and honour ?shot=N&seed=S for deterministic screenshots.

import { World } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { buildShot } from './shots.js';
import { WORLD } from './config.js';

const canvas = document.getElementById('game');
canvas.width = WORLD.width;
canvas.height = WORLD.height;

const world = new World();
const renderer = new Renderer(canvas);
const sounds = new SoundBank();
world.onBreakSound = () => sounds.crack();
world.onBlastSound = () => sounds.blast();
world.onGoalSound = () => sounds.chime();
const input = new Input(world, renderer, canvas, sounds);

const params = new URLSearchParams(location.search);
const shot = Number(params.get('shot') || 0);
const seed = Number(params.get('seed') || 1);

let shotTitle = '';
if (shot >= 1 && shot <= 4) {
  // Shot mode: no input, no sound, deterministic scene, then freeze.
  world.paused = false;
  const info = buildShot(world, shot, seed);
  shotTitle = info.title;
  if (world.__ghost) renderer.ghost = world.__ghost;
  world.paused = true;
  input.refreshPanel();
  document.title = `TUMBLEYARD — shot ${shot}: ${shotTitle}`;
  document.getElementById('shot-label').textContent = `SHOT ${shot} — ${shotTitle.toUpperCase()}`;
  document.getElementById('shot-label').style.display = 'block';
  renderer.draw(world, world.tool, null);
  window.__shotReady = true;
} else {
  // Interactive mode: a starter scene so the yard is never empty.
  world.demoTower(Math.random);
  world.demoBridge(Math.random);
  input.refreshPanel();
  let last = performance.now();
  let acc = 0;
  const STEP = 1000 / 60;
  function frame(now) {
    acc += Math.min(100, now - last);
    last = now;
    while (acc >= STEP) {
      world.step();
      acc -= STEP;
    }
    renderer.draw(world, world.tool, input.mouse);
    input.refreshPanel();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

window.__tumbleyard = { world, renderer, input, sounds };
