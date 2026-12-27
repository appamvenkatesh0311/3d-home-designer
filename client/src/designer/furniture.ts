// Procedural furniture builders. Origin at floor centre, front faces +z.
// Every piece is modelled from its real parts — cushions, legs, slats,
// handles — with rounded edges so light rolls across it like real joinery.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/* Procedural micro-textures: real surfaces are never perfectly flat, and
   raking light over a weave / grain / pebble bump is what sells realism. */
function bumpTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, repeat = 6) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  draw(cv.getContext("2d")!, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  return tex;
}
let _weave: THREE.Texture | null = null;
const weaveTex = () => (_weave ??= bumpTex(256, (c, s) => {
  c.fillStyle = "#808080"; c.fillRect(0, 0, s, s);
  const n = 42, cell = s / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    c.fillStyle = (x + y) % 2 ? "#a6a6a6" : "#767676";
    c.fillRect(x * cell, y * cell, cell, cell);
    c.fillStyle = "rgba(255,255,255,.25)";
    c.fillRect(x * cell, y * cell, cell, 1.5);
  }
}, 8));
let _boucle: THREE.Texture | null = null;
const boucleTex = () => (_boucle ??= bumpTex(128, (c, s) => {
  c.fillStyle = "#7a7a7a"; c.fillRect(0, 0, s, s);
  let seed = 23; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 900; i++) {
    c.strokeStyle = rnd() < 0.5 ? "#a8a8a8" : "#555";
    c.lineWidth = 1.6;
    c.beginPath(); c.arc(rnd() * s, rnd() * s, 2 + rnd() * 3.5, rnd() * 3, rnd() * 3 + 3.5); c.stroke();
  }
}, 4));
let _pebble: THREE.Texture | null = null;
const pebbleTex = () => (_pebble ??= bumpTex(128, (c, s) => {
  c.fillStyle = "#808080"; c.fillRect(0, 0, s, s);
  let seed = 37; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 1400; i++) {
    c.fillStyle = rnd() < 0.5 ? "rgba(170,170,170,.5)" : "rgba(90,90,90,.5)";
    c.beginPath(); c.arc(rnd() * s, rnd() * s, 1 + rnd() * 2.6, 0, 7); c.fill();
  }
}, 5));
let _grain: THREE.Texture | null = null;
const grainTex = () => (_grain ??= bumpTex(256, (c, s) => {
  c.fillStyle = "#808080"; c.fillRect(0, 0, s, s);
  let seed = 41; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 46; i++) {
    c.strokeStyle = rnd() < 0.6 ? "rgba(95,95,95,.55)" : "rgba(175,175,175,.5)";
    c.lineWidth = 0.8 + rnd() * 2.2;
    const y = rnd() * s;
    c.beginPath(); c.moveTo(0, y);
    c.bezierCurveTo(s * 0.3, y + (rnd() - 0.5) * 14, s * 0.7, y + (rnd() - 0.5) * 14, s, y + (rnd() - 0.5) * 8);
    c.stroke();
  }
}, 2));

let _fabricMap: THREE.Texture | null = null;
/** Near-white woven colour map: multiplied by the piece colour so fabric
 *  shows thread-level variation instead of flat CG colour. */
const fabricMapTex = () => (_fabricMap ??= (() => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#f2f2f2"; c.fillRect(0, 0, 256, 256);
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const n = 42, cell = 256 / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = 222 + Math.floor(rnd() * 30);
    c.fillStyle = `rgb(${v},${v},${v})`;
    c.fillRect(x * cell, y * cell, cell, cell);
  }
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = rnd() < 0.5 ? "rgba(120,120,120,.14)" : "rgba(255,255,255,.16)";
    c.fillRect(rnd() * 256, rnd() * 256, 2.4, 1);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
})());

export type FinishId = "fabric" | "velvet" | "leather" | "boucle" | "wood" | "matte";
let activeFinish: FinishId = "fabric";
let primaryColor = new THREE.Color("#ffffff");

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, rough = 0.75, metal = 0): THREE.MeshStandardMaterial {
  // The piece's chosen finish applies to its primary colour family;
  // legs, brass and accents keep their own material.
  const c = new THREE.Color(color);
  const isPrimary = metal === 0 && Math.abs(c.r - primaryColor.r) + Math.abs(c.g - primaryColor.g) + Math.abs(c.b - primaryColor.b) < 0.55;
  const finish = isPrimary ? activeFinish : "none";
  const key = `${color}|${rough}|${metal}|${finish}`;
  let m = matCache.get(key);
  if (!m) {
    if (finish === "velvet") {
      m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.92, metalness: 0, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(shade(color, 0.22)) });
    } else if (finish === "leather") {
      m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.5, bumpMap: pebbleTex(), bumpScale: 0.045 });
    } else if (finish === "boucle") {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.98, bumpMap: boucleTex(), bumpScale: 0.16 });
    } else if (finish === "wood") {
      m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4, bumpMap: grainTex(), bumpScale: 0.04 });
    } else if (finish === "matte") {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: metal });
    } else {
      // default: woven bump on soft surfaces, grain on mid-rough wood-like ones
      const bump = metal > 0.3 ? null : rough >= 0.78 ? weaveTex() : rough >= 0.42 && rough <= 0.68 ? grainTex() : null;
      m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, bumpMap: bump ?? undefined, bumpScale: bump ? (rough >= 0.78 ? 0.055 : 0.03) : 0, map: rough >= 0.85 && metal === 0 ? fabricMapTex() : undefined });
      if (metal > 0.5) m.envMapIntensity = 1.25;
    }
    if (m.metalness < 0.3 && m.envMapIntensity === 1) m.envMapIntensity = 0.45;
    matCache.set(key, m);
  }
  return m;
}

export function shade(hex: string, dl: number): string {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, dl);
  return `#${c.getHexString()}`;
}

type Opts = { rough?: number; metal?: number; rx?: number; ry?: number; rz?: number; shadow?: boolean };

function add(parent: THREE.Group, geo: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, o: Opts = {}) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  if (o.rx) mesh.rotation.x = o.rx;
  if (o.ry) mesh.rotation.y = o.ry;
  if (o.rz) mesh.rotation.z = o.rz;
  mesh.castShadow = o.shadow !== false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const rbox = (p: THREE.Group, w: number, h: number, d: number, r: number, color: string, x: number, y: number, z: number, o: Opts = {}) =>
  add(p, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.001)), mat(color, o.rough ?? 0.8, o.metal ?? 0), x, y, z, o);

const box = (p: THREE.Group, w: number, h: number, d: number, color: string, x: number, y: number, z: number, o: Opts = {}) =>
  add(p, new THREE.BoxGeometry(w, h, d), mat(color, o.rough ?? 0.75, o.metal ?? 0), x, y, z, o);

const cyl = (p: THREE.Group, rTop: number, rBot: number, h: number, color: string, x: number, y: number, z: number, o: Opts = {}) =>
  add(p, new THREE.CylinderGeometry(rTop, rBot, h, 18), mat(color, o.rough ?? 0.7, o.metal ?? 0), x, y, z, o);

const ball = (p: THREE.Group, r: number, color: string, x: number, y: number, z: number, o: Opts = {}) =>
  add(p, new THREE.SphereGeometry(r, 14, 10), mat(color, o.rough ?? 0.85), x, y, z, o);

let _tv: THREE.CanvasTexture | null = null;
function tvTexture() {
  if (_tv) return _tv;
  const cv = document.createElement("canvas");
  cv.width = 1024; cv.height = 576;
  const c = cv.getContext("2d")!;
  let seed = 23; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const sky = c.createLinearGradient(0, 0, 0, 400);
  sky.addColorStop(0, "#33475e"); sky.addColorStop(0.45, "#8d7a68"); sky.addColorStop(0.75, "#d9a06a"); sky.addColorStop(1, "#e8bc82");
  c.fillStyle = sky; c.fillRect(0, 0, 1024, 576);
  // cloud bands
  for (let i = 0; i < 46; i++) {
    const y = 30 + rnd() * 230, w = 120 + rnd() * 380;
    c.fillStyle = rnd() < 0.5 ? "rgba(240,220,196,.13)" : "rgba(70,74,92,.16)";
    c.beginPath(); c.ellipse(rnd() * 1024, y, w, 5 + rnd() * 13, 0, 0, 7); c.fill();
  }
  const sun = c.createRadialGradient(690, 330, 4, 690, 330, 190);
  sun.addColorStop(0, "rgba(255,242,208,.95)"); sun.addColorStop(0.18, "rgba(255,214,150,.55)"); sun.addColorStop(1, "rgba(255,200,130,0)");
  c.fillStyle = sun; c.fillRect(0, 0, 1024, 576);
  c.fillStyle = "#fdf0d2"; c.beginPath(); c.arc(690, 330, 26, 0, 7); c.fill();
  const ridge = (base: number, amp: number, col: string) => {
    c.fillStyle = col;
    c.beginPath(); c.moveTo(0, 576);
    let y = base;
    for (let x = 0; x <= 1024; x += 6) {
      y += (rnd() - 0.5) * amp * 0.22;
      y = Math.max(base - amp, Math.min(base + amp * 0.35, y));
      c.lineTo(x, y);
    }
    c.lineTo(1024, 576); c.closePath(); c.fill();
  };
  ridge(360, 90, "#5d5468");
  ridge(425, 80, "#413a4c");
  ridge(490, 62, "#2a2534");
  // lake reflection strip
  const lake = c.createLinearGradient(0, 500, 0, 576);
  lake.addColorStop(0, "rgba(232,188,130,.5)"); lake.addColorStop(1, "rgba(30,28,40,.9)");
  c.fillStyle = lake; c.fillRect(0, 505, 1024, 71);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(255,226,178,${0.1 + rnd() * 0.4})`;
    c.fillRect(600 + rnd() * 200, 508 + rnd() * 62, 8 + rnd() * 42, 1.6);
  }
  // film grain + vignette
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = rnd() < 0.5 ? "rgba(0,0,0,.07)" : "rgba(255,255,255,.05)";
    c.fillRect(rnd() * 1024, rnd() * 576, 1.5, 1.5);
  }
  const vig = c.createRadialGradient(512, 288, 240, 512, 288, 640);
  vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(0,0,0,.32)");
  c.fillStyle = vig; c.fillRect(0, 0, 1024, 576);
  _tv = new THREE.CanvasTexture(cv);
  _tv.colorSpace = THREE.SRGBColorSpace;
  _tv.anisotropy = 8;
  return _tv;
}

const WALNUT = "#5f4630";
const BRASS = "#b08a4f";
const LINEN = "#f4efe4";

function legs(p: THREE.Group, w: number, d: number, h: number, color = WALNUT, inset = 0.07) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cyl(p, 0.022, 0.016, h, color, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset), { rough: 0.55 });
}

function bookStack(p: THREE.Group, x: number, y: number, z: number, n = 3) {
  const cols = ["#8f4a32", "#43584c", "#31435c", "#b08a4f", "#e3d7c3"];
  let cy = y;
  for (let i = 0; i < n; i++) {
    const h = 0.028 + (i % 2) * 0.012;
    rbox(p, 0.24 - i * 0.02, h, 0.17, 0.006, cols[i % cols.length]!, x, cy + h / 2, z, { ry: (i - 1) * 0.14, rough: 0.9 });
    cy += h;
  }
}

function vase(p: THREE.Group, x: number, y: number, z: number, color: string, s = 1) {
  const pts: THREE.Vector2[] = [];
  const profile = [[0.001, 0], [0.055, 0], [0.085, 0.05], [0.09, 0.12], [0.055, 0.2], [0.04, 0.24], [0.048, 0.27]];
  for (const [px, py] of profile) pts.push(new THREE.Vector2(px! * s, py! * s));
  add(p, new THREE.LatheGeometry(pts, 24), mat(color, 0.35), x, y, z);
  // dried stems
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    cyl(p, 0.003, 0.003, 0.34 * s, "#c9b18c", x + Math.cos(a) * 0.03 * s, y + 0.4 * s, z + Math.sin(a) * 0.03 * s, { rz: Math.cos(a) * 0.22, rx: -Math.sin(a) * 0.22, shadow: false });
    const plume = add(p, new THREE.CapsuleGeometry(0.016 * s, 0.13 * s, 4, 10), mat("#dcc7a4", 0.98), x + Math.cos(a) * 0.1 * s, y + 0.58 * s, z + Math.sin(a) * 0.1 * s, { shadow: false });
    plume.rotation.set(-Math.sin(a) * 0.22, 0, Math.cos(a) * 0.22);
  }
}

/* ------------------------------- pieces ------------------------------- */

function sofa(color: string) {
  const g = new THREE.Group();
  const fabric = shade(color, 0.0), cushion = shade(color, 0.035), dark = shade(color, -0.05);
  legs(g, 2.3, 0.98, 0.13);
  rbox(g, 2.3, 0.34, 0.98, 0.07, fabric, 0, 0.3, 0); // base
  rbox(g, 2.3, 0.52, 0.24, 0.09, fabric, 0, 0.68, -0.37); // back
  for (const sx of [-0.38, 0.38])
    box(g, 0.014, 0.44, 0.012, shade(color, -0.1), sx, 0.66, -0.495, { rough: 0.95, shadow: false }); // back seams
  cyl(g, 0.011, 0.011, 2.18, shade(color, -0.09), 0, 0.93, -0.44, { rz: Math.PI / 2, rough: 0.9, shadow: false }); // back piping
  for (const sx of [-1, 1]) rbox(g, 0.26, 0.34, 0.98, 0.1, fabric, sx * 1.02, 0.62, 0); // arms
  for (let i = -1; i <= 1; i++) {
    rbox(g, 0.58, 0.17, 0.66, 0.07, cushion, i * 0.6, 0.53, 0.1, { rz: i * 0.012 }); // seat
    rbox(g, 0.58, 0.42, 0.16, 0.08, cushion, i * 0.6, 0.78, -0.22, { rx: -0.13, rz: -i * 0.015 }); // back cushion
    // welt-cord piping along the seat cushion front edge
    const pipe = cyl(g, 0.011, 0.011, 0.54, shade(color, -0.09), i * 0.6, 0.585, 0.425, { rz: Math.PI / 2, rough: 0.9, shadow: false });
    void pipe;
  }
  // throw pillows, slightly squashed and askew like someone just sat there
  const p1 = rbox(g, 0.42, 0.42, 0.14, 0.1, "#b56545", -0.72, 0.72, -0.06, { rz: 0.18, rx: -0.16 });
  p1.scale.set(1, 0.94, 1);
  const p2 = rbox(g, 0.4, 0.4, 0.14, 0.1, "#9aa88f", 0.74, 0.71, -0.06, { rz: -0.13, rx: -0.14 });
  p2.scale.set(1, 0.95, 1);
  rbox(g, 0.52, 0.26, 0.12, 0.08, LINEN, 0.05, 0.66, -0.1, { rz: 0.05, rx: -0.18 }); // lumbar
  // knitted throw draped over the right arm, hanging with folds
  const throwGeo = new THREE.PlaneGeometry(0.62, 1.05, 16, 20);
  const tpos = throwGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tpos.count; i++) {
    const px = tpos.getX(i), py = tpos.getY(i);
    tpos.setZ(i, Math.sin(px * 17) * 0.022 + Math.sin(py * 6 + px * 4) * 0.012);
  }
  throwGeo.computeVertexNormals();
  const throwMat = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.98, side: THREE.DoubleSide, bumpMap: boucleTex(), bumpScale: 0.1 });
  const drape = add(g, throwGeo, throwMat, 1.08, 0.5, 0.16, { ry: Math.PI / 2 });
  drape.rotation.x = 0.06;
  const foldTop = rbox(g, 0.26, 0.035, 0.58, 0.016, dark, 1.04, 0.805, 0.16, { rough: 0.98, rz: 0.05 });
  void foldTop;
  return g;
}

function armchair(color: string) {
  const g = new THREE.Group();
  legs(g, 0.78, 0.8, 0.16, WALNUT, 0.09);
  rbox(g, 0.82, 0.3, 0.8, 0.09, color, 0, 0.31, 0);
  rbox(g, 0.82, 0.62, 0.2, 0.1, shade(color, -0.02), 0, 0.72, -0.31, { rx: -0.1 });
  for (const sx of [-1, 1]) rbox(g, 0.16, 0.3, 0.72, 0.08, color, sx * 0.35, 0.58, 0.02, { rx: 0.05 });
  rbox(g, 0.56, 0.15, 0.56, 0.07, shade(color, 0.05), 0, 0.5, 0.06);
  cyl(g, 0.01, 0.01, 0.52, shade(color, -0.09), 0, 0.56, 0.345, { rz: Math.PI / 2, rough: 0.9, shadow: false });
  rbox(g, 0.36, 0.36, 0.12, 0.08, LINEN, 0, 0.72, -0.16, { rx: -0.18, rz: 0.1 });
  return g;
}

function coffeeTable(color: string) {
  const g = new THREE.Group();
  const top = add(g, new THREE.CylinderGeometry(0.62, 0.62, 0.045, 36), mat(color, 0.45), 0, 0.4, 0);
  top.scale.z = 0.68;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    box(g, 0.035, 0.36, 0.035, shade(color, -0.06), Math.cos(a) * 0.42, 0.19, Math.sin(a) * 0.28, { rough: 0.6 });
  }
  const shelf = add(g, new THREE.CylinderGeometry(0.5, 0.5, 0.03, 36), mat(shade(color, -0.04), 0.55), 0, 0.05, 0);
  shelf.scale.z = 0.68;
  rbox(g, 0.52, 0.022, 0.34, 0.01, WALNUT, -0.18, 0.435, 0.02, { ry: 0.08, rough: 0.55 }); // tray
  bookStack(g, -0.3, 0.446, 0.02, 3);
  vase(g, 0.32, 0.425, -0.1, "#e8e0d2", 0.85);
  cyl(g, 0.065, 0.05, 0.012, "#f4f1ea", 0.02, 0.43, 0.22, { rough: 0.25 }); // saucer
  cyl(g, 0.045, 0.035, 0.07, "#31435c", 0.02, 0.47, 0.22, { rough: 0.3 }); // cup
  const coffee = cyl(g, 0.04, 0.04, 0.006, "#3a2417", 0.02, 0.502, 0.22, { rough: 0.15, shadow: false });
  void coffee;
  rbox(g, 0.16, 0.018, 0.045, 0.008, "#1c1c1e", 0.3, 0.435, 0.18, { ry: -0.4, rough: 0.4 }); // remote
  return g;
}

function tvUnit(color: string) {
  const g = new THREE.Group();
  legs(g, 2.0, 0.44, 0.14);
  rbox(g, 2.0, 0.42, 0.44, 0.03, color, 0, 0.35, 0, { rough: 0.6 });
  for (let i = 0; i < 3; i++) {
    const x = -0.65 + i * 0.65;
    box(g, 0.58, 0.34, 0.02, shade(color, 0.04), x, 0.35, 0.225, { rough: 0.6 });
    for (let s = 0; s < 6; s++) box(g, 0.028, 0.3, 0.012, shade(color, -0.09), x - 0.22 + s * 0.088, 0.35, 0.238, { shadow: false });
    cyl(g, 0.012, 0.012, 0.1, BRASS, x, 0.35, 0.26, { rz: Math.PI / 2, metal: 0.9, rough: 0.3 });
  }
  // screen with a painted "film still" canvas handled by emissive material name
  box(g, 1.5, 0.86, 0.045, "#141416", 0, 1.18, -0.05, { rough: 0.35 });
  const screen = add(g, new THREE.PlaneGeometry(1.42, 0.78), new THREE.MeshStandardMaterial({ map: tvTexture(), roughness: 0.18, emissive: "#ffffff", emissiveMap: tvTexture(), emissiveIntensity: 0.42 }), 0, 1.18, -0.024, { shadow: false });
  screen.name = "tv-screen";
  box(g, 0.5, 0.05, 0.24, "#1c1c1e", 0, 0.74, -0.05);
  vase(g, -0.82, 0.56, 0.05, "#b56545", 0.8);
  bookStack(g, 0.8, 0.56, 0.02, 2);
  return g;
}

const rugTexCache = new Map<string, THREE.CanvasTexture>();
function rugTexture(color: string) {
  let tex = rugTexCache.get(color);
  if (tex) return tex;
  const cv = document.createElement("canvas");
  cv.width = 1024; cv.height = 704;
  const c = cv.getContext("2d")!;
  let seed = 29; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  c.fillStyle = color; c.fillRect(0, 0, 1024, 704);
  // abrash: hand-dyed tonal drift across the field
  for (let i = 0; i < 90; i++) {
    c.fillStyle = rnd() < 0.5 ? "rgba(255,250,238,.05)" : "rgba(60,48,36,.05)";
    c.beginPath(); c.ellipse(rnd() * 1024, rnd() * 704, 60 + rnd() * 200, 26 + rnd() * 70, rnd() * 0.6 - 0.3, 0, 7); c.fill();
  }
  const dark = shade(color, -0.16), mid = shade(color, -0.08);
  c.strokeStyle = dark; c.lineWidth = 26; c.strokeRect(30, 30, 964, 644);
  c.strokeStyle = mid; c.lineWidth = 7; c.strokeRect(66, 66, 892, 572);
  c.strokeStyle = dark; c.lineWidth = 3; c.strokeRect(88, 88, 848, 528);
  // border motif diamonds
  c.fillStyle = dark;
  const diamond = (x: number, y: number, r: number) => {
    c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fill();
  };
  for (let x = 90; x < 1024; x += 64) { diamond(x, 30, 10); diamond(x, 674, 10); }
  for (let y = 94; y < 704; y += 64) { diamond(30, y, 10); diamond(994, y, 10); }
  // faint field medallion lattice
  c.strokeStyle = mid; c.globalAlpha = 0.4; c.lineWidth = 2.5;
  for (let x = 180; x <= 860; x += 170) for (let y = 170; y <= 550; y += 170) {
    c.beginPath();
    c.moveTo(x, y - 52); c.lineTo(x + 52, y); c.lineTo(x, y + 52); c.lineTo(x - 52, y);
    c.closePath(); c.stroke();
  }
  c.globalAlpha = 1;
  // wool pile: thousands of short strokes
  for (let i = 0; i < 26000; i++) {
    c.strokeStyle = rnd() < 0.5 ? "rgba(255,252,244,.09)" : "rgba(52,42,32,.09)";
    const x = rnd() * 1024, y = rnd() * 704;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 3, y + 2.5); c.stroke();
  }
  tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  rugTexCache.set(color, tex);
  return tex;
}

function rug(color: string) {
  const g = new THREE.Group();
  const top = add(g, new THREE.BoxGeometry(3.3, 0.022, 2.3),
    new THREE.MeshStandardMaterial({ map: rugTexture(color), roughness: 0.98, bumpMap: weaveTex(), bumpScale: 0.03 }),
    0, 0.012, 0, { shadow: false });
  top.receiveShadow = true;
  // hand-knotted fringe on both short ends
  const fringeMat = mat("#e8dfca", 0.98);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 34; i++) {
      const z = -1.08 + i * 0.065;
      const strand = add(g, new THREE.CylinderGeometry(0.004, 0.003, 0.11, 5), fringeMat,
        sx * 1.7, 0.008, z, { shadow: false });
      strand.rotation.z = Math.PI / 2;
      strand.rotation.y = (i % 5 - 2) * 0.05;
    }
  }
  return g;
}

function floorLamp(color: string) {
  const g = new THREE.Group();
  cyl(g, 0.17, 0.19, 0.035, "#26262a", 0, 0.018, 0, { metal: 0.6, rough: 0.4 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.03, 0),
    new THREE.Vector3(0, 1.45, 0),
    new THREE.Vector3(0.12, 1.78, 0.05),
    new THREE.Vector3(0.48, 1.92, 0.12),
    new THREE.Vector3(0.78, 1.82, 0.16),
  ]);
  add(g, new THREE.TubeGeometry(curve, 32, 0.016, 10), mat(color, 0.3, 0.9), 0, 0, 0);
  const shadeMesh = add(
    g,
    new THREE.CylinderGeometry(0.13, 0.17, 0.24, 28, 1, true),
    new THREE.MeshStandardMaterial({ color: LINEN, roughness: 0.9, side: THREE.DoubleSide, emissive: "#ffb46b", emissiveIntensity: 0 }),
    0.8, 1.72, 0.17,
  );
  shadeMesh.name = "lamp-shade";
  const bulb = add(g, new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshStandardMaterial({ color: "#fff3da", emissive: "#ffc98a", emissiveIntensity: 0 }), 0.8, 1.68, 0.17, { shadow: false });
  bulb.name = "lamp-bulb";
  g.userData.lightAt = new THREE.Vector3(0.8, 1.66, 0.17);
  return g;
}

function plant(color: string) {
  const g = new THREE.Group();
  const pts = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.17, 0), new THREE.Vector2(0.21, 0.3), new THREE.Vector2(0.23, 0.38), new THREE.Vector2(0.2, 0.42)];
  add(g, new THREE.LatheGeometry(pts, 28), mat(color, 0.85), 0, 0.02, 0);
  cyl(g, 0.24, 0.2, 0.03, shade(color, -0.06), 0, 0.015, 0, { rough: 0.9 }); // saucer
  cyl(g, 0.19, 0.19, 0.03, "#38291c", 0, 0.43, 0, { rough: 1 }); // soil
  cyl(g, 0.024, 0.042, 0.9, "#5a4632", 0, 0.85, 0, { rough: 0.95 });
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // leaf shape: pointed oval, gently cupped
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.075, 0.07, 0.055, 0.17);
  leafShape.quadraticCurveTo(0.04, 0.24, 0, 0.28);
  leafShape.quadraticCurveTo(-0.04, 0.24, -0.055, 0.17);
  leafShape.quadraticCurveTo(-0.075, 0.07, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 8);
  const lp = leafGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < lp.count; i++) {
    const px = lp.getX(i);
    lp.setZ(i, -Math.abs(px) * 0.55); // fold along the midrib
  }
  leafGeo.computeVertexNormals();
  const greens = ["#3a5534", "#47663e", "#52734a", "#2f4729", "#5d7f52"];
  const leafCount = 175;
  const leaves = new THREE.InstancedMesh(leafGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide }), leafCount);
  const dummy = new THREE.Object3D();
  let li = 0;
  for (let b = 0; b < 9 && li < leafCount; b++) {
    const a = (b / 9) * Math.PI * 2 + rnd() * 0.7;
    const lean = 0.22 + rnd() * 0.42;
    const topX = Math.cos(a) * lean, topZ = Math.sin(a) * lean, topY = 1.45 + rnd() * 0.55;
    const from = new THREE.Vector3(0, 1.05, 0);
    const to = new THREE.Vector3(topX, topY, topZ);
    const len = from.distanceTo(to);
    const branch = cyl(g, 0.007, 0.013, len, "#5a4632", 0, 0, 0, { rough: 0.95, shadow: false });
    branch.position.copy(from).lerp(to, 0.5);
    branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    const perBranch = 20;
    for (let i = 0; i < perBranch && li < leafCount; i++) {
      const t = 0.25 + (i / perBranch) * 0.85;
      dummy.position.set(
        topX * t + (rnd() - 0.5) * 0.13,
        1.05 + (topY - 1.05) * t + (rnd() - 0.5) * 0.12,
        topZ * t + (rnd() - 0.5) * 0.13,
      );
      dummy.rotation.set(-0.7 + rnd() * 1.1, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.9);
      const sc = 0.62 + rnd() * 0.5;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      leaves.setMatrixAt(li, dummy.matrix);
      leaves.setColorAt(li, new THREE.Color(greens[Math.floor(rnd() * greens.length)]!));
      li++;
    }
  }
  leaves.count = li;
  leaves.castShadow = true;
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  g.add(leaves);
  return g;
}

function bookshelf(color: string) {
  const g = new THREE.Group();
  const W = 1.5, H = 2.05, D = 0.34;
  for (const sx of [-1, 1]) box(g, 0.045, H, D, color, sx * (W / 2 - 0.022), H / 2, 0, { rough: 0.6 });
  box(g, W, 0.05, D, color, 0, H - 0.025, 0, { rough: 0.6 });
  box(g, W, 0.09, D, shade(color, -0.04), 0, 0.045, 0, { rough: 0.6 });
  const cols = ["#7d4a38", "#47584c", "#3a4656", "#9a7f56", "#d8cbb4", "#66755e", "#a88a80", "#333338"];
  let seed = 13;
  const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let shelf = 0; shelf < 4; shelf++) {
    const yBase = 0.09 + shelf * 0.49;
    if (shelf > 0) box(g, W - 0.09, 0.035, D - 0.03, color, 0, yBase - 0.018, 0, { rough: 0.6 });
    let x = -W / 2 + 0.1;
    while (x < W / 2 - 0.18) {
      if (rnd() < 0.16) { x += 0.16; continue; }
      const bw = 0.05 + rnd() * 0.045, bh = 0.26 + rnd() * 0.13;
      const lean = rnd() < 0.06 ? 0.16 : 0;
      box(g, bw, bh, 0.22, cols[Math.floor(rnd() * cols.length)]!, x + bw / 2, yBase + bh / 2, 0.01, { rough: 0.9, shadow: false, rz: lean });
      if (rnd() < 0.7)
        box(g, bw * 0.9, 0.018, 0.006, "#e3d7c3", x + bw / 2, yBase + bh * 0.78, 0.122, { shadow: false, rz: lean });
      x += bw + 0.004 + (lean ? 0.05 : 0);
    }
    if (shelf === 1) vase(g, 0.52, yBase, 0.02, "#e8e0d2", 0.75);
    if (shelf === 2) bookStack(g, -0.5, yBase, 0.02, 3);
  }
  return g;
}

function sideboard(color: string) {
  const g = new THREE.Group();
  legs(g, 1.8, 0.46, 0.2, "#26262a");
  rbox(g, 1.8, 0.62, 0.46, 0.025, color, 0, 0.51, 0, { rough: 0.55 });
  rbox(g, 1.86, 0.04, 0.5, 0.015, "#ece9e2", 0, 0.84, 0, { rough: 0.25 }); // stone top
  for (let i = 0; i < 3; i++) {
    const x = -0.59 + i * 0.59;
    const cane = add(g, new THREE.PlaneGeometry(0.52, 0.5),
      new THREE.MeshStandardMaterial({ map: caneTexture(), roughness: 0.95 }), x, 0.51, 0.238, { shadow: false });
    void cane;
    cyl(g, 0.011, 0.011, 0.12, BRASS, x + 0.2, 0.51, 0.26, { metal: 0.9, rough: 0.3 });
  }
  // round mirror above
  const ring = add(g, new THREE.TorusGeometry(0.42, 0.022, 12, 48), mat(BRASS, 0.3, 0.9), 0, 1.62, -0.18);
  ring.name = "mirror";
  add(g, new THREE.CircleGeometry(0.41, 48), new THREE.MeshStandardMaterial({ color: "#e6edef", roughness: 0.04, metalness: 1, envMapIntensity: 1.5 }), 0, 1.62, -0.185, { shadow: false });
  vase(g, -0.62, 0.86, 0, "#43584c", 0.9);
  bookStack(g, 0.55, 0.86, 0.02, 2);
  cyl(g, 0.09, 0.11, 0.05, "#26262a", 0.05, 0.885, 0.08, { rough: 0.4 }); // bowl
  return g;
}

function chair(color: string) {
  const g = new THREE.Group();
  legs(g, 0.46, 0.44, 0.45, WALNUT, 0.05);
  rbox(g, 0.47, 0.04, 0.45, 0.018, "#c9b18c", 0, 0.475, 0, { rough: 0.95 }); // woven cord seat
  rbox(g, 0.43, 0.035, 0.41, 0.016, color, 0, 0.5, 0.01, { rough: 0.9 }); // seat pad
  for (const sx of [-1, 1]) {
    const post = cyl(g, 0.016, 0.019, 0.46, WALNUT, sx * 0.2, 0.72, -0.215, { rough: 0.55 });
    post.rotation.x = 0.09;
  }
  const rail = add(g, new THREE.TorusGeometry(0.21, 0.016, 10, 28, Math.PI), mat(WALNUT, 0.55), 0, 0.93, -0.235);
  rail.scale.y = 0.5;
  rbox(g, 0.4, 0.11, 0.03, 0.014, shade(color, -0.03), 0, 0.845, -0.232, { rx: 0.09, rough: 0.9 });
  for (const sx of [-1, 1])
    cyl(g, 0.011, 0.011, 0.4, WALNUT, sx * 0.185, 0.2, 0, { rx: Math.PI / 2, rough: 0.6, shadow: false }); // side stretchers
  return g;
}

function diningTable(color: string) {
  const g = new THREE.Group();
  rbox(g, 1.9, 0.055, 0.95, 0.02, color, 0, 0.74, 0, { rough: 0.45 });
  for (const sx of [-1, 1]) {
    box(g, 0.07, 0.71, 0.8, shade(color, -0.07), sx * 0.8, 0.355, 0, { rough: 0.55 });
  }
  box(g, 1.5, 0.06, 0.08, shade(color, -0.07), 0, 0.62, 0);
  const seat = "#d9cfc0";
  for (let i = -1; i <= 1; i++) {
    const c1 = chair(seat); c1.position.set(i * 0.62, 0, 0.78); c1.rotation.y = Math.PI; g.add(c1);
    const c2 = chair(seat); c2.position.set(i * 0.62, 0, -0.78); g.add(c2);
  }
  // linen runner with soft folds
  const runnerGeo = new THREE.PlaneGeometry(1.86, 0.36, 30, 6);
  const rpos = runnerGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rpos.count; i++) {
    const px = rpos.getX(i);
    const droop = Math.max(0, Math.abs(px) - 0.93) * 1.5;
    rpos.setZ(i, Math.sin(px * 9) * 0.006 - droop * droop * 0.5);
  }
  runnerGeo.computeVertexNormals();
  const runner = add(g, runnerGeo, new THREE.MeshStandardMaterial({ color: "#e9e0cd", roughness: 0.97, side: THREE.DoubleSide }), 0, 0.772, 0, { shadow: false });
  runner.rotation.x = -Math.PI / 2;
  const glassMat = new THREE.MeshPhysicalMaterial({ color: "#eef4f4", roughness: 0.05, transparent: true, opacity: 0.32, envMapIntensity: 1.4, depthWrite: false });
  for (let i = -1; i <= 1; i++) for (const sz of [-1, 1]) {
    rbox(g, 0.38, 0.006, 0.27, 0.003, "#b3a284", i * 0.62, 0.771, sz * 0.29, { rough: 0.97, shadow: false }); // placemat
    cyl(g, 0.135, 0.1, 0.02, "#f7f5f0", i * 0.62, 0.786, sz * 0.29, { rough: 0.22, shadow: false }); // dinner plate
    cyl(g, 0.095, 0.07, 0.016, "#efe9dc", i * 0.62, 0.8, sz * 0.29, { rough: 0.22, shadow: false }); // side plate
    const glass = add(g, new THREE.CylinderGeometry(0.037, 0.03, 0.1, 18, 1, true), glassMat, i * 0.62 + 0.18, 0.826, sz * 0.31, { shadow: false });
    glass.renderOrder = 5;
    cyl(g, 0.008, 0.008, 0.16, "#b9bcc2", i * 0.62 - 0.18, 0.78, sz * 0.29, { rx: Math.PI / 2, metal: 0.9, rough: 0.28, shadow: false }); // fork handle
    cyl(g, 0.008, 0.008, 0.16, "#b9bcc2", i * 0.62 + 0.18, 0.78, sz * 0.17, { rx: Math.PI / 2, metal: 0.9, rough: 0.28, shadow: false }); // knife handle
  }
  vase(g, 0, 0.77, 0, "#b56545", 0.9);
  cyl(g, 0.05, 0.065, 0.11, "#e8e0d2", -0.55, 0.825, 0, { rough: 0.4 }); // candle jar
  cyl(g, 0.05, 0.065, 0.11, "#e8e0d2", 0.55, 0.825, 0, { rough: 0.4 });
  return g;
}

function island(color: string) {
  const g = new THREE.Group();
  rbox(g, 2.0, 0.86, 0.92, 0.02, color, 0, 0.45, 0, { rough: 0.55 });
  rbox(g, 2.16, 0.05, 1.06, 0.015, "#ece9e2", 0, 0.905, 0, { rough: 0.22 }); // waterfall-ish stone
  for (let i = 0; i < 4; i++) {
    const x = -0.74 + i * 0.49;
    box(g, 0.42, 0.68, 0.015, shade(color, 0.035), x, 0.44, 0.465, { rough: 0.55, shadow: false });
    cyl(g, 0.01, 0.01, 0.16, BRASS, x, 0.74, 0.49, { rz: Math.PI / 2, metal: 0.9, rough: 0.3 });
  }
  // stools on the -z side
  for (const sx of [-0.5, 0.5]) {
    cyl(g, 0.19, 0.19, 0.05, "#c9a87c", sx, 0.66, -0.78, { rough: 0.6 });
    cyl(g, 0.025, 0.025, 0.62, "#26262a", sx, 0.32, -0.78, { metal: 0.7, rough: 0.35 });
    cyl(g, 0.17, 0.19, 0.025, "#26262a", sx, 0.013, -0.78, { metal: 0.7, rough: 0.35 });
    const ring = add(g, new THREE.TorusGeometry(0.16, 0.012, 8, 28), mat("#26262a", 0.35, 0.7), sx, 0.22, -0.78);
    ring.rotation.x = Math.PI / 2;
  }
  // fruit bowl + board
  cyl(g, 0.16, 0.09, 0.07, WALNUT, -0.55, 0.965, 0.1, { rough: 0.5 });
  for (let i = 0; i < 5; i++) ball(g, 0.045, i % 2 ? "#d98e4a" : "#b5452f", -0.55 + Math.cos(i * 2.4) * 0.07, 1.03, 0.1 + Math.sin(i * 2.4) * 0.07, { rough: 0.6 });
  rbox(g, 0.44, 0.025, 0.3, 0.01, "#c9a87c", 0.45, 0.945, -0.05, { ry: 0.2, rough: 0.7 });
  bookStack(g, 0.82, 0.93, 0.22, 2);
  return g;
}

function bed(color: string) {
  const g = new THREE.Group();
  rbox(g, 1.7, 0.32, 2.2, 0.05, shade(color, -0.08), 0, 0.24, 0, { rough: 0.85 }); // frame
  // channelled headboard
  for (let i = 0; i < 6; i++)
    rbox(g, 0.27, 1.15, 0.14, 0.06, color, -0.71 + i * 0.284, 0.85, -1.08, { rough: 0.9 });
  rbox(g, 1.6, 0.26, 2.05, 0.08, "#f7f3ea", 0, 0.5, 0.02, { rough: 0.95 }); // mattress
  rbox(g, 1.66, 0.13, 1.35, 0.06, shade(color, 0.06), 0, 0.6, 0.38, { rough: 0.95 }); // duvet
  // soft fold ridges running down the duvet
  for (let i = 0; i < 5; i++) {
    const fold = rbox(g, 0.09, 0.035, 1.24, 0.017, shade(color, i % 2 ? 0.1 : 0.03),
      -0.62 + i * 0.31, 0.672, 0.4, { rough: 0.97, rz: (i - 2) * 0.012, shadow: false });
    void fold;
  }
  rbox(g, 1.66, 0.05, 0.42, 0.02, "#b56545", 0, 0.685, 0.82, { rough: 0.95 }); // throw band
  for (let i = 0; i < 26; i++) {
    const strand = cyl(g, 0.0035, 0.0025, 0.09, "#e8dfca", -0.79 + i * 0.063, 0.63, 1.05, { rough: 0.98, shadow: false });
    strand.rotation.x = 0.5;
  }
  for (const sx of [-1, 1]) {
    const pillow = rbox(g, 0.66, 0.17, 0.42, 0.08, "#fbf8f1", sx * 0.4, 0.68, -0.72, { rx: -0.22, rz: sx * 0.02, rough: 0.95 });
    pillow.scale.set(1, 0.92, 1);
    rbox(g, 0.44, 0.13, 0.3, 0.06, shade(color, -0.02), sx * 0.4, 0.7, -0.42, { rx: -0.3, rz: -sx * 0.03, rough: 0.95 });
  }
  legs(g, 1.6, 2.1, 0.1, WALNUT, 0.08);
  return g;
}

function nightstand(color: string) {
  const g = new THREE.Group();
  legs(g, 0.52, 0.4, 0.14, "#26262a", 0.05);
  rbox(g, 0.52, 0.4, 0.4, 0.02, color, 0, 0.34, 0, { rough: 0.6 });
  box(g, 0.44, 0.16, 0.015, shade(color, 0.04), 0, 0.43, 0.205, { shadow: false });
  cyl(g, 0.012, 0.012, 0.1, BRASS, 0, 0.43, 0.23, { rz: Math.PI / 2, metal: 0.9, rough: 0.3 });
  bookStack(g, -0.12, 0.54, 0.02, 2);
  // table lamp
  cyl(g, 0.07, 0.085, 0.03, BRASS, 0.14, 0.555, -0.05, { metal: 0.9, rough: 0.3 });
  cyl(g, 0.012, 0.012, 0.3, BRASS, 0.14, 0.71, -0.05, { metal: 0.9, rough: 0.3 });
  const shadeMesh = add(g, new THREE.CylinderGeometry(0.09, 0.115, 0.15, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: LINEN, roughness: 0.9, side: THREE.DoubleSide, emissive: "#ffb46b", emissiveIntensity: 0 }), 0.14, 0.9, -0.05);
  shadeMesh.name = "lamp-shade";
  const bulb = add(g, new THREE.SphereGeometry(0.032, 14, 10), new THREE.MeshStandardMaterial({ color: "#fff3da", emissive: "#ffc98a", emissiveIntensity: 0 }), 0.14, 0.87, -0.05, { shadow: false });
  bulb.name = "lamp-bulb";
  g.userData.lightAt = new THREE.Vector3(0.14, 0.88, -0.05);
  return g;
}

function wardrobe(color: string) {
  const g = new THREE.Group();
  rbox(g, 1.9, 2.3, 0.6, 0.02, color, 0, 1.15, 0, { rough: 0.6 });
  for (let i = 0; i < 3; i++) {
    const x = -0.62 + i * 0.62;
    box(g, 0.56, 2.14, 0.018, shade(color, i === 1 ? -0.035 : 0.02), x, 1.15, 0.305, { rough: 0.6, shadow: false });
    // inset panel line
    box(g, 0.44, 1.9, 0.008, shade(color, -0.06), x, 1.15, 0.316, { shadow: false });
    box(g, 0.4, 1.86, 0.008, shade(color, i === 1 ? -0.02 : 0.035), x, 1.15, 0.32, { shadow: false });
    cyl(g, 0.011, 0.011, 0.34, BRASS, x + (i === 2 ? -0.22 : 0.22), 1.12, 0.35, { metal: 0.9, rough: 0.3 });
  }
  box(g, 1.9, 0.08, 0.62, shade(color, -0.08), 0, 0.04, 0);
  return g;
}

function desk(color: string) {
  const g = new THREE.Group();
  rbox(g, 1.45, 0.045, 0.65, 0.015, color, 0, 0.74, 0, { rough: 0.5 });
  for (const sx of [-1, 1]) box(g, 0.05, 0.72, 0.58, shade(color, -0.08), sx * 0.66, 0.36, 0, { rough: 0.55 });
  rbox(g, 0.42, 0.16, 0.52, 0.015, shade(color, -0.04), 0.44, 0.62, 0, { rough: 0.55 }); // drawer
  cyl(g, 0.01, 0.01, 0.14, BRASS, 0.44, 0.62, 0.28, { rz: Math.PI / 2, metal: 0.9, rough: 0.3 });
  // laptop
  box(g, 0.34, 0.018, 0.24, "#3a3a3e", -0.15, 0.772, 0.05, { rough: 0.35, metal: 0.6 });
  const lid = box(g, 0.34, 0.23, 0.012, "#26262a", -0.15, 0.885, -0.075, { rx: -0.16, rough: 0.35 });
  lid.name = "laptop";
  const scr = add(g, new THREE.PlaneGeometry(0.31, 0.2), new THREE.MeshStandardMaterial({ map: codeTexture(), emissive: "#ffffff", emissiveMap: codeTexture(), emissiveIntensity: 0.55, roughness: 0.3 }), -0.15, 0.888, -0.066, { shadow: false });
  scr.rotation.x = -0.16;
  bookStack(g, 0.45, 0.762, -0.12, 2);
  cyl(g, 0.04, 0.033, 0.08, "#b56545", 0.18, 0.802, 0.14, { rough: 0.35 });
  // task lamp
  cyl(g, 0.075, 0.09, 0.025, "#26262a", -0.58, 0.775, -0.15, { metal: 0.6, rough: 0.4 });
  cyl(g, 0.011, 0.011, 0.42, "#26262a", -0.55, 0.97, -0.13, { rz: -0.25, metal: 0.6, rough: 0.4 });
  const shadeMesh = add(g, new THREE.CylinderGeometry(0.05, 0.085, 0.13, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: "#26262a", roughness: 0.5, side: THREE.DoubleSide, emissive: "#ffb46b", emissiveIntensity: 0 }), -0.42, 1.16, -0.1, { rz: 0.7 });
  shadeMesh.name = "lamp-shade";
  const c = chair("#9aa88f"); c.position.set(-0.1, 0, 0.72); c.rotation.y = Math.PI; g.add(c);
  return g;
}

function bench(color: string) {
  const g = new THREE.Group();
  legs(g, 1.35, 0.42, 0.16, WALNUT, 0.08);
  rbox(g, 1.4, 0.22, 0.46, 0.09, color, 0, 0.33, 0, { rough: 0.95 });
  for (const sx of [-1, 1]) {
    const bolster = add(g, new THREE.CapsuleGeometry(0.1, 0.16, 6, 14), mat(shade(color, -0.05), 0.95), sx * 0.55, 0.5, 0);
    bolster.rotation.x = Math.PI / 2;
  }
  rbox(g, 0.4, 0.34, 0.11, 0.07, LINEN, 0, 0.52, 0, { rz: 0.12, rough: 0.95 });
  return g;
}

function tub(color: string) {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.001, 0.06), new THREE.Vector2(0.34, 0.06), new THREE.Vector2(0.46, 0.16),
    new THREE.Vector2(0.5, 0.38), new THREE.Vector2(0.5, 0.56), new THREE.Vector2(0.47, 0.6),
    new THREE.Vector2(0.43, 0.56), new THREE.Vector2(0.42, 0.34), new THREE.Vector2(0.36, 0.18), new THREE.Vector2(0.001, 0.16),
  ];
  const shell = add(g, new THREE.LatheGeometry(pts, 40), new THREE.MeshStandardMaterial({ color, roughness: 0.22, side: THREE.DoubleSide }), 0, 0, 0);
  shell.scale.set(1.72, 1, 1);
  const water = add(g, new THREE.CircleGeometry(0.42, 36), new THREE.MeshPhysicalMaterial({ color: "#a8c8cc", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.82, envMapIntensity: 1.5, clearcoat: 0.7 }), 0, 0.44, 0, { shadow: false });
  water.rotation.x = -Math.PI / 2; water.scale.set(1.68, 1, 1);
  // floor-standing filler
  cyl(g, 0.02, 0.02, 0.85, BRASS, -0.98, 0.425, 0, { metal: 0.95, rough: 0.25 });
  cyl(g, 0.016, 0.016, 0.34, BRASS, -0.83, 0.85, 0, { rz: Math.PI / 2, metal: 0.95, rough: 0.25 });
  cyl(g, 0.014, 0.014, 0.12, BRASS, -0.68, 0.79, 0, { metal: 0.95, rough: 0.25 });
  // tray with book + candle
  rbox(g, 0.24, 0.025, 0.85, 0.01, "#c9a87c", 0.42, 0.615, 0, { rough: 0.6 });
  bookStack(g, 0.42, 0.628, -0.2, 1);
  cyl(g, 0.035, 0.035, 0.09, "#f4efe4", 0.42, 0.675, 0.22, { rough: 0.6 });
  const flame = add(g, new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshStandardMaterial({ color: "#ffd9a0", emissive: "#ffab4a", emissiveIntensity: 0 }), 0.42, 0.735, 0.22, { shadow: false });
  flame.name = "lamp-bulb";
  // towel draped over the rim
  const towelGeo = new THREE.PlaneGeometry(0.44, 0.72, 14, 10);
  const tpos = towelGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tpos.count; i++) tpos.setZ(i, Math.sin(tpos.getX(i) * 20) * 0.018);
  towelGeo.computeVertexNormals();
  const towel = add(g, towelGeo, new THREE.MeshStandardMaterial({ color: "#f2eee4", roughness: 0.98, side: THREE.DoubleSide }), -0.35, 0.38, 0.47);
  towel.rotation.x = 0.1;
  return g;
}

function vanity(color: string) {
  const g = new THREE.Group();
  rbox(g, 1.15, 0.46, 0.5, 0.02, color, 0, 0.55, 0, { rough: 0.55 }); // floating cabinet
  rbox(g, 1.22, 0.04, 0.55, 0.012, "#ece9e2", 0, 0.8, 0, { rough: 0.22 });
  for (const sx of [-1, 1]) {
    box(g, 0.5, 0.36, 0.015, shade(color, 0.04), sx * 0.28, 0.55, 0.255, { shadow: false });
    cyl(g, 0.01, 0.01, 0.14, BRASS, sx * 0.28, 0.68, 0.28, { rz: Math.PI / 2, metal: 0.9, rough: 0.3 });
  }
  // vessel basin + faucet
  const pts = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.13, 0), new THREE.Vector2(0.19, 0.07), new THREE.Vector2(0.2, 0.14), new THREE.Vector2(0.18, 0.14), new THREE.Vector2(0.15, 0.06), new THREE.Vector2(0.001, 0.04)];
  add(g, new THREE.LatheGeometry(pts, 32), new THREE.MeshStandardMaterial({ color: "#f7f5f0", roughness: 0.2, side: THREE.DoubleSide }), 0, 0.82, 0.02);
  cyl(g, 0.016, 0.016, 0.3, BRASS, 0, 0.97, -0.2, { metal: 0.95, rough: 0.25 });
  cyl(g, 0.013, 0.013, 0.2, BRASS, 0, 1.12, -0.11, { rx: Math.PI / 2, metal: 0.95, rough: 0.25 });
  // round mirror + sconces
  add(g, new THREE.TorusGeometry(0.36, 0.02, 12, 48), mat(BRASS, 0.3, 0.9), 0, 1.62, -0.24);
  add(g, new THREE.CircleGeometry(0.35, 48), new THREE.MeshStandardMaterial({ color: "#e6edef", roughness: 0.04, metalness: 1, envMapIntensity: 1.5 }), 0, 1.62, -0.245, { shadow: false });
  for (const sx of [-1, 1]) {
    const orb = add(g, new THREE.SphereGeometry(0.055, 18, 14), new THREE.MeshStandardMaterial({ color: "#fff3da", emissive: "#ffc98a", emissiveIntensity: 0 }), sx * 0.52, 1.62, -0.2, { shadow: false });
    orb.name = "lamp-bulb";
  }
  g.userData.lightAt = new THREE.Vector3(0, 1.62, 0.1);
  vase(g, -0.42, 0.82, -0.05, "#e8e0d2", 0.6);
  cyl(g, 0.032, 0.032, 0.13, "#43584c", 0.38, 0.885, -0.12, { rough: 0.35 }); // soap dispenser
  cyl(g, 0.01, 0.01, 0.05, BRASS, 0.38, 0.975, -0.12, { metal: 0.9, rough: 0.3 });
  cyl(g, 0.04, 0.033, 0.09, "#e8e0d2", 0.47, 0.865, 0.06, { rough: 0.35 }); // tumbler
  const ringT = add(g, new THREE.TorusGeometry(0.075, 0.009, 8, 24), mat(BRASS, 0.3, 0.9), -0.62, 1.28, -0.2);
  void ringT;
  const handTowel = rbox(g, 0.15, 0.4, 0.025, 0.012, "#e6ddcb", -0.62, 1.02, -0.19, { rough: 0.98 });
  void handTowel;
  return g;
}

function ottoman(color: string) {
  const g = new THREE.Group();
  legs(g, 0.72, 0.72, 0.09, WALNUT, 0.1);
  const body = add(g, new THREE.CylinderGeometry(0.38, 0.4, 0.34, 32), mat(color, 0.92), 0, 0.26, 0);
  body.scale.z = 0.92;
  const top = add(g, new THREE.SphereGeometry(0.38, 32, 16), mat(shade(color, 0.04), 0.92), 0, 0.4, 0);
  top.scale.set(1, 0.32, 0.92);
  // tufting buttons
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ball(g, 0.018, shade(color, -0.14), Math.cos(a) * 0.2, 0.505, Math.sin(a) * 0.185, { shadow: false });
  }
  ball(g, 0.02, shade(color, -0.14), 0, 0.52, 0, { shadow: false });
  const piping = add(g, new THREE.TorusGeometry(0.385, 0.012, 8, 40), mat(shade(color, -0.1), 0.9), 0, 0.42, 0);
  piping.rotation.x = Math.PI / 2; piping.scale.y = 0.92;
  return g;
}

function divider(color: string) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    box(g, 0.06, 2.1, 0.06, shade(color, -0.08), sx * 0.82, 1.05, 0, { rough: 0.55 });
    box(g, 0.34, 0.05, 0.3, shade(color, -0.12), sx * 0.82, 0.025, 0, { rough: 0.6 });
  }
  box(g, 1.7, 0.07, 0.05, shade(color, -0.08), 0, 2.06, 0, { rough: 0.55 });
  box(g, 1.7, 0.07, 0.05, shade(color, -0.08), 0, 0.12, 0, { rough: 0.55 });
  for (let i = 0; i < 13; i++) {
    const x = -0.72 + i * 0.12;
    box(g, 0.045, 1.88, 0.03, i % 2 ? color : shade(color, 0.05), x, 1.09, 0, { rough: 0.6 });
  }
  return g;
}

function consoleTable(color: string) {
  const g = new THREE.Group();
  legs(g, 1.35, 0.36, 0.62, "#26262a", 0.06);
  rbox(g, 1.4, 0.2, 0.4, 0.02, color, 0, 0.72, 0, { rough: 0.55 });
  rbox(g, 1.46, 0.035, 0.44, 0.012, "#ece9e2", 0, 0.84, 0, { rough: 0.25 });
  for (const sx of [-1, 1]) {
    box(g, 0.6, 0.13, 0.015, shade(color, 0.05), sx * 0.34, 0.72, 0.205, { shadow: false });
    cyl(g, 0.01, 0.01, 0.12, BRASS, sx * 0.34, 0.72, 0.23, { rz: Math.PI / 2, metal: 0.9, rough: 0.3 });
  }
  box(g, 1.24, 0.03, 0.32, shade(color, -0.06), 0, 0.16, 0, { rough: 0.6 }); // low shelf
  bookStack(g, -0.4, 0.175, 0, 2);
  // arched mirror
  const mirror = add(g, new THREE.CircleGeometry(0.34, 40, 0, Math.PI), new THREE.MeshStandardMaterial({ color: "#e6edef", roughness: 0.04, metalness: 1, envMapIntensity: 1.5 }), 0, 1.32, -0.14, { shadow: false });
  void mirror;
  box(g, 0.68, 0.62, 0.02, "#cfe0e6", 0, 1.0, -0.145, { rough: 0.1, metal: 0.7, shadow: false });
  const arch = add(g, new THREE.TorusGeometry(0.35, 0.018, 10, 40, Math.PI), mat(BRASS, 0.3, 0.9), 0, 1.32, -0.135);
  void arch;
  for (const sx of [-1, 1]) cyl(g, 0.014, 0.014, 0.64, BRASS, sx * 0.35, 1.0, -0.135, { metal: 0.9, rough: 0.3 });
  vase(g, -0.5, 0.86, 0.02, "#b56545", 0.85);
  cyl(g, 0.11, 0.13, 0.04, "#26262a", 0.42, 0.88, 0.03, { rough: 0.4 }); // key bowl
  bookStack(g, 0.05, 0.86, 0.02, 2);
  return g;
}

function barCart(color: string) {
  const g = new THREE.Group();
  for (const y of [0.78, 0.34]) {
    rbox(g, 0.78, 0.03, 0.46, 0.01, shade(color, 0.12), 0, y, 0, { rough: 0.2, metal: 0.4 });
    const rail = add(g, new THREE.TorusGeometry(0.42, 0.011, 8, 40), mat(color, 0.28, 0.92), 0, y + 0.07, 0);
    rail.rotation.x = Math.PI / 2; rail.scale.set(1, 0.58, 1);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cyl(g, 0.013, 0.013, 0.82, color, sx * 0.36, 0.44, sz * 0.2, { metal: 0.92, rough: 0.28 });
    const wheel = add(g, new THREE.TorusGeometry(0.045, 0.014, 8, 20), mat("#26262a", 0.5, 0.4), sx * 0.36, 0.045, sz * 0.2);
    wheel.rotation.y = Math.PI / 2;
  }
  cyl(g, 0.012, 0.012, 0.46, color, 0.44, 0.92, 0, { rx: Math.PI / 2, metal: 0.92, rough: 0.28 }); // handle
  // bottles + decanter + glasses
  const bottleCols = ["#43584c", "#7a3a2a", "#31435c"];
  bottleCols.forEach((bc, i) => {
    const x = -0.24 + i * 0.17;
    cyl(g, 0.04, 0.042, 0.24, bc, x, 0.915, -0.1, { rough: 0.15 });
    cyl(g, 0.013, 0.02, 0.09, bc, x, 1.075, -0.1, { rough: 0.15 });
    cyl(g, 0.014, 0.014, 0.03, BRASS, x, 1.13, -0.1, { metal: 0.9, rough: 0.3 });
  });
  const dec = add(g, new THREE.SphereGeometry(0.075, 20, 14), mat("#c98a3a", 0.12), 0.26, 0.86, 0.08);
  dec.scale.y = 0.85;
  cyl(g, 0.016, 0.026, 0.09, "#c98a3a", 0.26, 0.96, 0.08, { rough: 0.12 });
  for (const dx of [0.05, 0.16]) cyl(g, 0.032, 0.026, 0.08, "#dfe9ec", dx, 0.835, 0.13, { rough: 0.08 });
  bookStack(g, -0.18, 0.355, 0, 2);
  vase(g, 0.24, 0.355, -0.05, "#e8e0d2", 0.65);
  return g;
}

let _code: THREE.CanvasTexture | null = null;
function codeTexture() {
  if (_code) return _code;
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 330;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#1e242e"; c.fillRect(0, 0, 512, 330);
  c.fillStyle = "#161b23"; c.fillRect(0, 0, 512, 30);
  c.fillStyle = "#2a323f"; c.fillRect(0, 30, 92, 300);
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const cols = ["#8fb6d9", "#c9a0dc", "#9ece8a", "#e0b48a", "#d8dee8", "#7a8699"];
  for (let row = 0; row < 17; row++) {
    let x = 112 + (row % 4) * 22;
    const y = 52 + row * 16;
    while (x < 470) {
      const w = 18 + rnd() * 64;
      c.fillStyle = cols[Math.floor(rnd() * cols.length)]!;
      c.globalAlpha = 0.75;
      c.fillRect(x, y, Math.min(w, 492 - x), 6);
      x += w + 12;
      if (rnd() < 0.3) break;
    }
  }
  c.globalAlpha = 1;
  _code = new THREE.CanvasTexture(cv);
  _code.colorSpace = THREE.SRGBColorSpace;
  return _code;
}

let _cane: THREE.CanvasTexture | null = null;
function caneTexture() {
  if (_cane) return _cane;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#b99a6e"; c.fillRect(0, 0, 256, 256);
  const cell = 32;
  for (let y = 0; y < 256 / cell; y++) for (let x = 0; x < 256 / cell; x++) {
    c.fillStyle = (x + y) % 2 ? "#c9ab7d" : "#a9885c";
    c.beginPath();
    c.ellipse(x * cell + cell / 2, y * cell + cell / 2, cell * 0.34, cell * 0.34, 0, 0, 7);
    c.fill();
    c.fillStyle = "#6d543a";
    c.beginPath();
    c.ellipse(x * cell + cell / 2, y * cell + cell / 2, cell * 0.15, cell * 0.15, 0, 0, 7);
    c.fill();
  }
  c.strokeStyle = "rgba(90,68,44,.65)"; c.lineWidth = 3;
  for (let i = 0; i <= 256; i += cell) {
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke();
    c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke();
  }
  _cane = new THREE.CanvasTexture(cv);
  _cane.wrapS = _cane.wrapT = THREE.RepeatWrapping;
  _cane.repeat.set(2, 2);
  _cane.colorSpace = THREE.SRGBColorSpace;
  _cane.anisotropy = 8;
  return _cane;
}

const BUILDERS: Record<string, (color: string) => THREE.Group> = {
  sofa, armchair, coffeeTable, tvUnit, rug, floorLamp, plant, bookshelf,
  sideboard, diningTable, island, bed, nightstand, wardrobe, desk, bench, tub, vanity,
  ottoman, divider, console: consoleTable, barCart,
};

export function buildItem(kind: string, color: string, finish: FinishId = "fabric"): THREE.Group {
  const builder = BUILDERS[kind] ?? sofa;
  activeFinish = finish;
  primaryColor = new THREE.Color(color);
  const group = builder(color);
  activeFinish = "fabric";
  return group;
}
