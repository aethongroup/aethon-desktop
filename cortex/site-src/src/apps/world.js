import { t } from '../i18n.js';
import * as THREE from 'three';
import { allWorlds, visitWorld, findWorld, worldName } from '../registry.js';
import { kindIcon } from './home.js';
import { buildHubScene, buildWorldScene, kindColor } from '../scenes.js';

// World v0.2: 2D map, a 3D hub whose portals transport you INTO each
// world's own scene, and a return portal. Still single-device: labeled.
export function renderWorld(body, params = {}, api) {
  let mode = params.world ? '3d' : 'map';
  let cleanup3d = null;
  let startWorld = params.world || null;

  const draw = () => {
    const worlds = allWorlds();
    body.innerHTML = `
    <div class="world-app">
      <div class="wa-tabs">
        <button class="wa-tab ${mode === 'map' ? 'cur' : ''}" data-m="map">🗺 ${t('2D Map')}</button>
        <button class="wa-tab ${mode === '3d' ? 'cur' : ''}" data-m="3d">🌍 ${t('3D World')}</button>
      </div>
      <div class="wa-body" id="wa-body"></div>
      <p class="muted small pad">${t('Worlds render on this device. The shared directory is live in Browser; multiplayer presence comes later.')}</p>
    </div>`;
    body.querySelectorAll('.wa-tab').forEach(b => b.onclick = () => {
      mode = b.dataset.m;
      startWorld = null;
      if (cleanup3d) { cleanup3d(); cleanup3d = null; }
      draw();
    });
    const el = body.querySelector('#wa-body');
    if (mode === 'map') renderMap(el, worlds);
    else cleanup3d = render3D(el, worlds, startWorld);
    startWorld = null;
  };

  const renderMap = (el, worlds) => {
    el.innerHTML = `<div class="wmap">
      ${worlds.map(w => `
        <button class="wmap-card" data-address="${w.address}">
          <span class="wc-kind">${kindIcon(w.kind)}</span><b>${worldName(w)}</b>
          <span class="wc-addr">${w.address}</span>
          ${w.demo ? `<span class="badge demo">${t('DEMO')}</span>` : `<span class="badge local">${t('LOCAL')}</span>`}
        </button>`).join('')}
    </div>`;
    el.querySelectorAll('[data-address]').forEach(b => b.onclick = () => {
      window.__omni.openAddress(b.dataset.address);
    });
  };

  draw();
  return (p) => {
    if (p && p.world) { mode = '3d'; startWorld = p.world; }
    if (cleanup3d) { cleanup3d(); cleanup3d = null; }
    draw();
  };
}

function render3D(container, worlds, startWorldId) {
  container.innerHTML = `
    <div class="w3d-wrap">
      <canvas class="w3d"></canvas>
      <div class="w3d-hud">
        <span class="badge demo" id="w3d-badge">${t('HUB')}</span>
        <span id="w3d-msg"></span>
      </div>
      <canvas class="w3d-minimap" width="132" height="132"></canvas>
      <div class="w3d-controls">
        <button data-dir="f">▲</button>
        <div><button data-dir="l">◀</button><button data-dir="b">▼</button><button data-dir="r">▶</button></div>
      </div>
      <p class="w3d-help muted small">${t('Drag to look around. Use the arrows or WASD to walk. Step into a portal to travel.')}</p>
    </div>`;
  const canvas = container.querySelector('canvas');
  const minimap = container.querySelector('.w3d-minimap');
  const mm = minimap.getContext('2d');
  const badge = container.querySelector('#w3d-badge');
  const msg = container.querySelector('#w3d-msg');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 200);
  camera.position.set(0, 1.7, 8);

  let scene = null, portals = [], beacon = null, worldUpdate = null, hubUpdate = null;
  let currentWorld = null; // null = hub

  function disposeScene() {
    if (!scene) return;
    scene.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    scene = null;
  }

  function loadHub() {
    disposeScene();
    scene = new THREE.Scene();
    currentWorld = null;
    const h = buildHubScene(scene, worlds);
    portals = h.portals; beacon = h.beacon; hubUpdate = h.update || null; worldUpdate = null;
    camera.position.set(0, 1.7, 8);
    badge.textContent = t('HUB');
  }

  function loadWorld(w) {
    disposeScene();
    scene = new THREE.Scene();
    currentWorld = w;
    hubUpdate = null;
    const built = buildWorldScene(scene, w);
    worldUpdate = built.update;
    // return portal near spawn
    const back = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.15, 12, 36),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x8fb3ff, emissiveIntensity: 0.8 })
    );
    back.position.set(0, 1.7, 12);
    scene.add(back);
    portals = [{ mesh: back, world: null, back: true }];
    beacon = null;
    camera.position.set(0, 1.7, 17);
    badge.textContent = worldName(w);
    visitWorld(w.id);
  }

  if (startWorldId) {
    const w = worlds.find(x => x.id === startWorldId);
    if (w) loadWorld(w); else loadHub();
  } else loadHub();

  // controls
  let yaw = 0, pitch = 0;
  const keys = { f: false, b: false, l: false, r: false };
  const setKey = (d, v) => { keys[d] = v; };
  container.querySelectorAll('[data-dir]').forEach(btn => {
    const d = btn.dataset.dir;
    btn.addEventListener('pointerdown', () => setKey(d, true));
    btn.addEventListener('pointerup', () => setKey(d, false));
    btn.addEventListener('pointerleave', () => setKey(d, false));
  });
  const kd = (e) => mapKey(e, true), ku = (e) => mapKey(e, false);
  function mapKey(e, v) {
    const m = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' }[e.code];
    if (m) { keys[m] = v; e.preventDefault(); }
  }
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  let dragging = false, px = 0, py = 0;
  canvas.addEventListener('pointerdown', (e) => { dragging = true; px = e.clientX; py = e.clientY; });
  window.addEventListener('pointerup', () => dragging = false);
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    yaw -= (e.clientX - px) * 0.004;
    pitch = Math.max(-1.2, Math.min(1.2, pitch - (e.clientY - py) * 0.004));
    px = e.clientX; py = e.clientY;
  });

  let raf = 0, alive = true;
  const clock = new THREE.Clock();
  function resize() {
    const w = container.clientWidth || 600, h = Math.max(320, container.clientHeight - 40) || 420;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  let travelCooldown = 0, nearPortal = null;

  function drawMinimap() {
    const S = minimap.width;
    const bound = currentWorld ? 30 : 55;
    const sc = (S / 2 - 8) / bound;
    const px = (x) => S / 2 + x * sc;
    const pz = (z) => S / 2 + z * sc;
    mm.clearRect(0, 0, S, S);
    mm.fillStyle = 'rgba(8,14,30,.72)';
    mm.beginPath(); mm.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); mm.fill();
    mm.strokeStyle = 'rgba(120,150,220,.35)';
    mm.beginPath(); mm.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2); mm.stroke();
    if (currentWorld && Array.isArray(currentWorld.layout)) {
      mm.fillStyle = 'rgba(160,190,255,.75)';
      for (const o of currentWorld.layout) {
        mm.fillRect(px(o.x) - 2, pz(o.z) - 2, 4, 4);
      }
    }
    for (const p of portals) {
      mm.fillStyle = p.back ? '#ffffff' : '#7fd4ff';
      mm.beginPath(); mm.arc(px(p.mesh.position.x), pz(p.mesh.position.z), 3.5, 0, Math.PI * 2); mm.fill();
    }
    // player arrow
    const ax = px(camera.position.x), az = pz(camera.position.z);
    mm.save();
    mm.translate(ax, az);
    mm.rotate(-yaw);
    mm.fillStyle = '#ffd25b';
    mm.beginPath(); mm.moveTo(0, -6); mm.lineTo(4, 5); mm.lineTo(-4, 5); mm.closePath(); mm.fill();
    mm.restore();
  }
  function animate() {
    if (!alive) return;
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    travelCooldown = Math.max(0, travelCooldown - dt);
    const speed = 6 * dt;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    if (keys.f) { camera.position.x -= sin * speed; camera.position.z -= cos * speed; }
    if (keys.b) { camera.position.x += sin * speed; camera.position.z += cos * speed; }
    if (keys.l) { camera.position.x -= cos * speed; camera.position.z += sin * speed; }
    if (keys.r) { camera.position.x += cos * speed; camera.position.z -= sin * speed; }
    const bound = currentWorld ? 30 : 55;
    const dist = Math.hypot(camera.position.x, camera.position.z);
    if (dist > bound) { camera.position.x *= bound / dist; camera.position.z *= bound / dist; }
    camera.position.y = 1.7;
    camera.rotation.set(0, 0, 0);
    camera.rotateY(yaw);
    camera.rotateX(pitch);
    if (beacon) beacon.rotation.y += dt * 0.6;
    for (const p of portals) p.mesh.rotation.z += dt * 0.4;
    if (worldUpdate) worldUpdate(dt);
    if (hubUpdate) hubUpdate(dt);
    drawMinimap();

    let near = null;
    for (const p of portals) {
      if (camera.position.distanceTo(p.mesh.position) < 2.2) { near = p; break; }
    }
    if (near !== nearPortal) {
      nearPortal = near;
      if (near) {
        const desc = near.back ? '' : (near.world.desc || (near.world.descKey ? t(near.world.descKey) : ''));
        msg.innerHTML = `<button class="cta small" id="w3d-enter">${near.back ? t('Return to hub') : t('Enter') + ' ' + worldName(near.world)}</button>`
          + (desc ? `<p class="w3d-portal-desc muted small">${desc}</p>` : '');
        msg.querySelector('#w3d-enter').onclick = () => travel(near);
      } else msg.textContent = '';
    }
    renderer.render(scene, camera);
  }
  function travel(p) {
    if (travelCooldown > 0) return;
    travelCooldown = 1;
    nearPortal = null;
    msg.textContent = '';
    if (p.back) loadHub();
    else loadWorld(p.world);
  }
  animate();

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    window.removeEventListener('resize', resize);
    disposeScene();
    renderer.dispose();
  };
}
