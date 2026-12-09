// Shared Three.js scene builders for World: the hub plus one interior
// scene per world kind. Everything is primitive geometry; no external assets.
import * as THREE from 'three';
import { worldName } from './registry.js';

export const KIND_COLORS = {
  community: 0x5b8cff, education: 0x2fd4c4, commerce: 0xffd25b,
  entertainment: 0xff8a5b, science: 0x9b5bff, gallery: 0xff6b9d, meeting: 0x6bd4ff,
};
export function kindColor(kind) { return KIND_COLORS[kind] || 0x5b8cff; }

function ground(scene, color = 0x0d1526, r = 60) {
  const g = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  g.rotation.x = -Math.PI / 2;
  scene.add(g);
  const grid = new THREE.GridHelper(r * 2, 40, 0x27406e, 0x16233f);
  grid.position.y = 0.01;
  scene.add(grid);
}
function stars(scene) {
  const geo = new THREE.BufferGeometry();
  const pts = [];
  for (let i = 0; i < 400; i++) pts.push((Math.random() - .5) * 300, 25 + Math.random() * 120, (Math.random() - .5) * 300);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.PointsMaterial({ color: 0xaac4ff, size: 0.35, transparent: true });
  scene.add(new THREE.Points(geo, mat));
  return mat;
}
function lights(scene) {
  scene.add(new THREE.HemisphereLight(0x8fb3ff, 0x1a1030, 1.15));
  const d = new THREE.DirectionalLight(0xffffff, 0.7);
  d.position.set(5, 10, 4);
  scene.add(d);
}
function box(scene, w, h, d2, x, y, z, color, emissive = 0) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d2),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: emissive })
  );
  m.position.set(x, y, z);
  scene.add(m);
  return m;
}
function cyl(scene, r1, r2, h, x, y, z, color, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), new THREE.MeshStandardMaterial({ color }));
  m.position.set(x, y, z);
  scene.add(m);
  return m;
}

// Interior scene for one world. Returns { update(dt) }.
export function buildWorldScene(scene, world) {
  scene.background = new THREE.Color(0x0a0f1e);
  scene.fog = new THREE.Fog(0x0a0f1e, 25, 80);
  lights(scene);
  stars(scene);
  const c = kindColor(world.kind);
  ground(scene, 0x0c1322, 34);
  const movers = [];

  // perimeter glow wall
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(33, 33, 4, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.25, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
  );
  wall.position.y = 2;
  scene.add(wall);

  const k = world.kind;
  if (k === 'community') {
    cyl(scene, 4, 4.6, 0.5, 0, 0.25, 0, 0x1a2742); // plaza stage
    const ob = new THREE.Mesh(new THREE.OctahedronGeometry(1.2),
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.8, wireframe: true }));
    ob.position.y = 3;
    scene.add(ob);
    movers.push(dt => { ob.rotation.y += dt * 0.6; });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      cyl(scene, 0.35, 0.45, 3.2, Math.cos(a) * 10, 1.6, Math.sin(a) * 10, 0x22345c);
      box(scene, 0.7, 0.7, 0.7, Math.cos(a) * 10, 3.6, Math.sin(a) * 10, c, 0.7);
    }
  } else if (k === 'education') {
    box(scene, 8, 0.4, 5, 0, 0.2, -8, 0x1a2742); // stage
    box(scene, 7, 3, 0.25, 0, 2.4, -10.2, 0x0e1830); // board
    box(scene, 6.4, 2.4, 0.1, 0, 2.4, -10.05, c, 0.5);
    for (let r = 0; r < 3; r++) for (let i = -2; i <= 2; i++)
      box(scene, 1.1, 0.5, 0.8, i * 2.1, 0.25, -2 + r * 2.2, 0x22345c);
    for (let i = -2; i <= 2; i++) cyl(scene, 0.18, 0.18, 4.5, i * 4, 2.25, 8, 0x22345c);
  } else if (k === 'commerce') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 9, z = Math.sin(a) * 9;
      box(scene, 3, 2.2, 2, x, 1.1, z, 0x1a2742); // stall
      const aw = box(scene, 3.4, 0.25, 2.4, x, 2.4, z, c, 0.5); // awning
      aw.lookAt(0, 2.4, 0);
      box(scene, 2.2, 0.9, 0.4, x * 0.82, 0.45, z * 0.82, 0x22345c); // counter
    }
    const sph = new THREE.Mesh(new THREE.SphereGeometry(1.4, 24, 18),
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55 }));
    sph.position.y = 4;
    scene.add(sph);
    movers.push(dt => { sph.rotation.y += dt; sph.position.y = 4 + Math.sin(Date.now() / 700) * 0.25; });
    cyl(scene, 2, 2.4, 0.4, 0, 0.2, 0, 0x1a2742);
  } else if (k === 'entertainment') {
    box(scene, 10, 0.5, 6, 0, 0.25, -9, 0x1a2742); // stage
    box(scene, 10.5, 4.5, 0.3, 0, 2.5, -12, 0x0e1830); // screen wall
    const scr = box(scene, 9.4, 3.6, 0.15, 0, 2.5, -11.8, c, 0.9);
    movers.push(dt => { scr.material.emissiveIntensity = 0.6 + Math.sin(Date.now() / 300) * 0.3; });
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10),
        new THREE.MeshStandardMaterial({ color: [0xff8a5b, 0x5b8cff, 0x2fd4c4, 0xffd25b][i], emissiveIntensity: 0.9, emissive: [0xff8a5b, 0x5b8cff, 0x2fd4c4, 0xffd25b][i] }));
      scene.add(s);
      movers.push(dt => {
        const t2 = Date.now() / 900 + i * 1.7;
        s.position.set(Math.cos(t2) * 7, 4.5 + Math.sin(t2 * 1.4) * 1.2, Math.sin(t2) * 7);
      });
    }
  } else if (k === 'science') {
    cyl(scene, 3, 3.4, 0.5, 0, 0.25, 0, 0x1a2742);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.12, 10, 40),
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.8 }));
    ring1.position.y = 3; scene.add(ring1);
    const ring2 = ring1.clone(); ring2.rotation.x = Math.PI / 2.4; scene.add(ring2);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: c, emissiveIntensity: 1 }));
    core.position.y = 3; scene.add(core);
    movers.push(dt => { ring1.rotation.z += dt; ring2.rotation.z -= dt * 0.7; });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      box(scene, 1.6, 1, 0.9, Math.cos(a) * 8, 0.5, Math.sin(a) * 8, 0x22345c);
      cyl(scene, 0.22, 0.22, 1.4, Math.cos(a) * 8, 1.7, Math.sin(a) * 8, c);
    }
  } else {
    // gallery / meeting / generic: frames around, table in the middle
    cyl(scene, 2.4, 2.8, 0.5, 0, 0.25, 0, 0x1a2742);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 11, z = Math.sin(a) * 11;
      const fr = box(scene, 2.6, 1.8, 0.15, x, 2, z, c, 0.35);
      fr.lookAt(0, 2, 0);
      box(scene, 3, 2.2, 0.1, x, 2, z, 0x0e1830).lookAt(0, 2, 0);
    }
  }

  // user-placed objects from the Studio layout
  for (const o of (world.layout || [])) placeObject(scene, o, c);

  return { update(dt) { for (const m of movers) m(dt); } };
}

export function placeObject(scene, o, accent) {
  const color = o.color || accent || 0x5b8cff;
  switch (o.type) {
    case 'stage': box(scene, 4, 0.4, 3, o.x, 0.2, o.z, 0x1a2742); box(scene, 4.4, 0.15, 3.4, o.x, 0.47, o.z, color, 0.4); break;
    case 'seats': for (let i = -1; i <= 1; i++) box(scene, 0.9, 0.45, 0.7, o.x + i * 1.3, 0.23, o.z, 0x22345c); break;
    case 'stall': box(scene, 2.4, 1.8, 1.6, o.x, 0.9, o.z, 0x1a2742); box(scene, 2.8, 0.2, 2, o.x, 2, o.z, color, 0.5); break;
    case 'screen': box(scene, 3, 2, 0.12, o.x, 1.6, o.z, color, 0.7); break;
    case 'pillar': cyl(scene, 0.25, 0.3, 3.4, o.x, 1.7, o.z, 0x22345c); box(scene, 0.6, 0.6, 0.6, o.x, 3.7, o.z, color, 0.7); break;
    case 'plant': cyl(scene, 0.3, 0.4, 0.5, o.x, 0.25, o.z, 0x2c3a5e); { const s = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshStandardMaterial({ color: 0x2f9e6e })); s.position.set(o.x, 0.95, o.z); scene.add(s); } break;
    case 'light': cyl(scene, 0.08, 0.08, 2.6, o.x, 1.3, o.z, 0x2c3a5e); { const s = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1 })); s.position.set(o.x, 2.8, o.z); scene.add(s); } break;
    default: box(scene, 1, 1, 1, o.x, 0.5, o.z, color, 0.3);
  }
}

export function makeLabel(text, color = '#aac4ff') {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 12;
  ctx.fillStyle = color;
  ctx.fillText(text.slice(0, 24), 256, 64);
  const tex = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(4, 1, 1);
  return sp;
}

// Hub scene with one portal per world (existing behavior).
export function buildHubScene(scene, worlds) {
  scene.background = new THREE.Color(0x070b16);
  scene.fog = new THREE.Fog(0x070b16, 20, 90);
  lights(scene);
  const starMat = stars(scene);
  ground(scene);

  // Ambient sky cycle: a sun and moon drift around the hub on a slow orbit,
  // and the sky palette follows. Stylized, not realistic daylight.
  const sun = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 20),
    new THREE.MeshStandardMaterial({ color: 0xffd25b, emissive: 0xffd25b, emissiveIntensity: 1 }));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.6, 20, 20),
    new THREE.MeshStandardMaterial({ color: 0xdfe8ff, emissive: 0x8fa8dd, emissiveIntensity: 0.7 }));
  scene.add(sun); scene.add(moon);
  const daySky = new THREE.Color(0x274a86), nightSky = new THREE.Color(0x070b16);
  let skyT = 0;
  function update(dt) {
    skyT += dt * 0.02; // full cycle ~5 minutes
    const a = skyT % (Math.PI * 2);
    sun.position.set(Math.cos(a) * 70, Math.sin(a) * 45, -40);
    moon.position.set(Math.cos(a + Math.PI) * 70, Math.sin(a + Math.PI) * 45, -40);
    const dayAmt = Math.max(0, Math.sin(a)); // 0 at night, 1 at noon
    scene.background.copy(nightSky).lerp(daySky, dayAmt * 0.85);
    if (scene.fog) scene.fog.color.copy(scene.background);
    starMat.opacity = 1 - dayAmt * 0.9;
  }
  update(0);
  const portals = [];
  const R = Math.max(7, worlds.length * 2.2);
  worlds.forEach((w, i) => {
    const a = (i / worlds.length) * Math.PI * 2;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    const color = kindColor(w.kind);
    const portal = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.18, 12, 40),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7 })
    );
    portal.position.set(x, 1.9, z);
    portal.lookAt(0, 1.9, 0);
    scene.add(portal);
    const base = cyl(scene, 1.1, 1.3, 0.25, x, 0.12, z, 0x1a2742, 24);
    const label = makeLabel(worldName(w));
    label.position.set(x, 4.1, z);
    scene.add(label);
    portals.push({ mesh: portal, world: w });
  });
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshStandardMaterial({ color: 0x5b8cff, emissive: 0x5b8cff, emissiveIntensity: 0.9, wireframe: true })
  );
  beacon.position.y = 3.2;
  scene.add(beacon);
  return { portals, beacon, update };
}
