// Three.js engine: architecture, light, camera modes, drag editing.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { buildItem, mat, shade } from "./furniture";
import { RealAssets, kindsForAsset, type AssetProgress } from "./assets";
import { kindMeta, type DesignState, type Mood } from "./catalog";

export type Mode = "design" | "walk" | "present" | "exterior";
export type ExteriorView = "street" | "orbit";

export type TourInfo = { index: number; title: string; caption: string; progress: number };

type Callbacks = {
  onSelect: (id: string | null) => void;
  onItemMoved: (id: string, x: number, z: number) => void;
  onTour: (info: TourInfo) => void;
  onAssets?: (p: AssetProgress) => void;
};

const W = 12, D = 9, H = 2.92; // apartment footprint + ceiling height
const CUT = 1.12; // dollhouse wall height in design mode

/* ------------------------------ textures ------------------------------ */

function canvasTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, repeat = 1, repeatY?: number) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d")!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeatY ?? repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function plankTexture(base: string, dark: string, light: string, repeat = 2, repeatY = 4) {
  // 1024px, 12 rows: at repeat 2x4 over the 12x9m floor each plank reads
  // ~19cm wide and ~2m long, like real engineered oak.
  return canvasTex(1024, (c, s) => {
    c.fillStyle = base; c.fillRect(0, 0, s, s);
    const rows = 12, rh = s / rows;
    let seed = 31;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * s * 0.3;
      while (x < s) {
        const w = s * (0.3 + rnd() * 0.14);
        const tone = rnd();
        c.fillStyle = tone < 0.33 ? light : tone < 0.72 ? base : dark;
        c.globalAlpha = 0.32 + rnd() * 0.42;
        c.fillRect(x, r * rh, w, rh);
        c.globalAlpha = 1;
        // long grain streaks
        for (let gLine = 0; gLine < 26; gLine++) {
          c.strokeStyle = rnd() < 0.62 ? dark : light;
          c.globalAlpha = 0.05 + rnd() * 0.13;
          c.lineWidth = 0.6 + rnd() * 1.7;
          c.beginPath();
          const gy = r * rh + rnd() * rh;
          c.moveTo(x, gy);
          c.bezierCurveTo(x + w * 0.3, gy + (rnd() - 0.5) * 5, x + w * 0.7, gy + (rnd() - 0.5) * 5, x + w, gy + (rnd() - 0.5) * 3);
          c.stroke();
        }
        c.globalAlpha = 1;
        // occasional knot
        if (rnd() < 0.3) {
          const kx = x + w * (0.2 + rnd() * 0.6), ky = r * rh + rh * (0.3 + rnd() * 0.4);
          for (let k = 4; k > 0; k--) {
            c.strokeStyle = dark; c.globalAlpha = 0.16 + (4 - k) * 0.07; c.lineWidth = 1.4;
            c.beginPath(); c.ellipse(kx, ky, k * 4.2, k * 2.1, 0, 0, 7); c.stroke();
          }
          c.globalAlpha = 1;
        }
        // bevelled plank ends + micro-bevel highlight
        c.fillStyle = "rgba(46,32,20,.55)"; c.fillRect(x + w - 2, r * rh, 2, rh);
        c.fillStyle = "rgba(255,244,220,.16)"; c.fillRect(x, r * rh + 1, w, 1.5);
        x += w;
      }
      c.fillStyle = "rgba(46,32,20,.6)"; c.fillRect(0, r * rh - 1, s, 2);
      c.fillStyle = "rgba(255,244,220,.13)"; c.fillRect(0, r * rh + 1, s, 1.5);
    }
    // fine pore noise so raking light has something to catch
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = rnd() < 0.5 ? "rgba(60,42,26,.07)" : "rgba(255,240,214,.06)";
      c.fillRect(rnd() * s, rnd() * s, 2.2, 1);
    }
  }, repeat, repeatY);
}

function floorTexture(id: string): THREE.Texture {
  switch (id) {
    case "walnut": return plankTexture("#66503a", "#463322", "#7d6449");
    case "herringbone":
      return canvasTex(1024, (c, s) => {
        c.fillStyle = "#9a7a52"; c.fillRect(0, 0, s, s);
        const pw = 128, ph = 32;
        let seed = 17;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (let row = -2; row < 12; row++) for (let col = -2; col < 8; col++) {
          c.save();
          c.translate(col * pw * 0.72 + (row % 2) * 46, row * ph * 1.42);
          c.rotate(row % 2 ? Math.PI / 4 : -Math.PI / 4);
          c.fillStyle = ["#b9925e", "#a67c4e", "#c8a678", "#9a7146"][Math.floor(rnd() * 4)]!;
          c.fillRect(-pw / 2, -ph / 2, pw, ph);
          c.strokeStyle = "rgba(70,48,28,.55)"; c.strokeRect(-pw / 2, -ph / 2, pw, ph);
          c.restore();
        }
      }, 3);
    case "marble":
      return canvasTex(1024, (c, s) => {
        c.fillStyle = "#e9e6df"; c.fillRect(0, 0, s, s);
        let seed = 41;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (let v = 0; v < 16; v++) {
          c.strokeStyle = v % 5 === 0 ? "rgba(166,140,100,.32)" : "rgba(138,144,152,.38)";
          c.lineWidth = 0.6 + rnd() * 1.8;
          c.beginPath();
          let x = rnd() * s, y = 0;
          c.moveTo(x, y);
          while (y < s) { x += (rnd() - 0.5) * 70; y += 30 + rnd() * 50; c.lineTo(x, y); }
          c.stroke();
        }
        c.strokeStyle = "rgba(120,118,112,.6)"; c.lineWidth = 3;
        c.strokeRect(0, 0, s, s);
        c.beginPath(); c.moveTo(s / 2, 0); c.lineTo(s / 2, s); c.moveTo(0, s / 2); c.lineTo(s, s / 2); c.stroke();
      }, 2.5);
    case "concrete":
      return canvasTex(1024, (c, s) => {
        c.fillStyle = "#a3a099"; c.fillRect(0, 0, s, s);
        let seed = 53;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (let i = 0; i < 2600; i++) {
          c.fillStyle = rnd() < 0.5 ? "rgba(90,86,80,.14)" : "rgba(230,226,218,.14)";
          c.beginPath(); c.arc(rnd() * s, rnd() * s, 1 + rnd() * 9, 0, 7); c.fill();
        }
        c.strokeStyle = "rgba(80,76,70,.5)"; c.lineWidth = 3; c.strokeRect(0, 0, s, s);
      }, 3);
    default: return plankTexture("#ad8a62", "#84643f", "#c2a276");
  }
}

function artTexture(hueA: string, hueB: string, hueC: string) {
  // A framed landscape photograph: layered ridges, haze, film grain.
  return canvasTex(512, (c, s) => {
    let seed = 19;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const sky = c.createLinearGradient(0, 0, 0, s * 0.72);
    sky.addColorStop(0, "#aebfc6"); sky.addColorStop(0.55, "#d8d2c2"); sky.addColorStop(1, "#e8d9bd");
    c.fillStyle = sky; c.fillRect(0, 0, s, s);
    const glow = c.createRadialGradient(s * 0.68, s * 0.34, 4, s * 0.68, s * 0.34, s * 0.42);
    glow.addColorStop(0, "rgba(255,238,200,.9)"); glow.addColorStop(1, "rgba(255,238,200,0)");
    c.fillStyle = glow; c.fillRect(0, 0, s, s);
    const ridge = (base: number, amp: number, col: string, alpha: number) => {
      c.fillStyle = col; c.globalAlpha = alpha;
      c.beginPath(); c.moveTo(0, s);
      let y = base;
      for (let x = 0; x <= s; x += 8) {
        y += (rnd() - 0.5) * amp * 0.32;
        y = Math.max(base - amp, Math.min(base + amp * 0.4, y));
        c.lineTo(x, y);
      }
      c.lineTo(s, s); c.closePath(); c.fill();
      c.globalAlpha = 1;
    };
    ridge(s * 0.52, s * 0.1, hueB, 0.5);
    ridge(s * 0.62, s * 0.12, hueA, 0.72);
    ridge(s * 0.76, s * 0.13, hueC, 0.92);
    // foreground meadow texture
    for (let i = 0; i < 2600; i++) {
      const y = s * 0.8 + rnd() * s * 0.2;
      c.strokeStyle = rnd() < 0.5 ? "rgba(70,84,58,.5)" : "rgba(196,178,132,.45)";
      const x = rnd() * s;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 4, y - 2 - rnd() * 5); c.stroke();
    }
    for (let i = 0; i < 5200; i++) {
      c.fillStyle = rnd() < 0.5 ? "rgba(30,28,24,.06)" : "rgba(255,252,244,.06)";
      c.fillRect(rnd() * s, rnd() * s, 1.4, 1.4);
    }
  });
}

/** Grayscale wall-finish maps (multiplied by the wall colour) + bump. */
function wallFinishTexture(id: string): THREE.Texture {
  return canvasTex(512, (c, s) => {
    let seed = 61;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    if (id === "slats") {
      c.fillStyle = "#8a8a8a"; c.fillRect(0, 0, s, s);
      const n = 10, w = s / n;
      for (let i = 0; i < n; i++) {
        const g = c.createLinearGradient(i * w, 0, (i + 1) * w, 0);
        g.addColorStop(0, "#5c5c5c"); g.addColorStop(0.18, "#c9c9c9"); g.addColorStop(0.55, "#a8a8a8"); g.addColorStop(1, "#4c4c4c");
        c.fillStyle = g; c.fillRect(i * w, 0, w, s);
        c.strokeStyle = "rgba(70,70,70,.35)";
        for (let l = 0; l < 5; l++) {
          c.beginPath(); const x = i * w + rnd() * w;
          c.moveTo(x, 0); c.bezierCurveTo(x + 3, s * 0.3, x - 3, s * 0.6, x, s); c.stroke();
        }
      }
    } else if (id === "stone") {
      c.fillStyle = "#9a9a9a"; c.fillRect(0, 0, s, s);
      const rows = 4, rh = s / rows;
      for (let r = 0; r < rows; r++) {
        let x = r % 2 ? -60 : 0;
        while (x < s) {
          const w = 110 + rnd() * 130;
          const v = 138 + Math.floor(rnd() * 55);
          c.fillStyle = `rgb(${v},${v},${v})`;
          c.fillRect(x + 3, r * rh + 3, w - 6, rh - 6);
          for (let i = 0; i < 260; i++) {
            c.fillStyle = rnd() < 0.5 ? "rgba(80,80,80,.16)" : "rgba(235,235,235,.16)";
            c.beginPath(); c.arc(x + rnd() * w, r * rh + rnd() * rh, 1 + rnd() * 5, 0, 7); c.fill();
          }
          x += w;
        }
      }
    } else if (id === "limewash") {
      c.fillStyle = "#c4c4c4"; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 240; i++) {
        const v = 165 + Math.floor(rnd() * 70);
        c.fillStyle = `rgba(${v},${v},${v},0.20)`;
        c.beginPath();
        c.ellipse(rnd() * s, rnd() * s, 30 + rnd() * 110, 16 + rnd() * 50, rnd() * 3, 0, 7);
        c.fill();
      }
    } else {
      c.fillStyle = "#e4e4e4"; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 5200; i++) {
        c.fillStyle = rnd() < 0.5 ? "rgba(120,120,120,.10)" : "rgba(240,240,240,.10)";
        c.fillRect(rnd() * s, rnd() * s, 1.6, 1.6);
      }
    }
  }, id === "slats" ? 2.2 : 1.6);
}

/* ------------------------------ moods ------------------------------ */

type MoodCfg = {
  sky: string; fog: string; sunPos: [number, number, number]; sun: string; sunI: number;
  hemiSky: string; hemiGround: string; hemiI: number; lampI: number; emissive: number; exposure: number; bgI: number; envI: number; windowI: number;
};
const MOOD_CFG: Record<Mood, MoodCfg> = {
  morning: { sky: "#a9c0cf", fog: "#bcc9cb", sunPos: [13, 15, 7], sun: "#ffedd6", sunI: 2.7, hemiSky: "#d7e4ea", hemiGround: "#b3a58e", hemiI: 0.44, lampI: 0, emissive: 0.05, exposure: 1.13, bgI: 0.98, envI: 1.06, windowI: 3.2 },
  golden: { sky: "#cdb49a", fog: "#d3bda2", sunPos: [-16, 6.5, 9], sun: "#ffc38a", sunI: 2.75, hemiSky: "#e8d9c4", hemiGround: "#a58a6e", hemiI: 0.36, lampI: 0.32, emissive: 0.5, exposure: 1.09, bgI: 0.92, envI: 0.96, windowI: 2.6 },
  evening: { sky: "#55677f", fog: "#5f7189", sunPos: [-14, 4, 8], sun: "#e08a5e", sunI: 0.55, hemiSky: "#8296b2", hemiGround: "#54483e", hemiI: 0.2, lampI: 1, emissive: 1.45, exposure: 1.0, bgI: 0.42, envI: 0.42, windowI: 0.7 },
  night: { sky: "#121a28", fog: "#182233", sunPos: [10, 14, -8], sun: "#8fb0d8", sunI: 0.22, hemiSky: "#2e3c55", hemiGround: "#26211e", hemiI: 0.14, lampI: 1.25, emissive: 1.85, exposure: 1.02, bgI: 0.55, envI: 0.34, windowI: 0.18 },
};

/* ------------------------------ tour ------------------------------ */

const TOUR: { pos: [number, number, number]; look: [number, number, number]; title: string; caption: string }[] = [
  { pos: [-5.25, 1.58, 1.35], look: [-0.7, 0.9, 1.15], title: "Living", caption: "Deep seating in morning light, the full depth of the home beyond." },
  { pos: [-0.7, 1.58, 3.35], look: [-4.6, 1.0, -0.4], title: "Living room", caption: "Deep seating facing the screen, daylight from two sides." },
  { pos: [-4.9, 1.58, -2.9], look: [-1.4, 0.9, 1.6], title: "From the window", caption: "Looking back across the rug to the terrace doors." },
  { pos: [-0.9, 1.58, 0.5], look: [3.6, 1.0, 2.7], title: "Dining & kitchen", caption: "Six at the table, the island beyond, pendants overhead." },
  { pos: [2.7, 1.58, 0.7], look: [5.6, 1.05, 2.9], title: "Kitchen", caption: "Stone worktop, brass details, everything within reach." },
  { pos: [2.0, 1.58, -0.85], look: [3.9, 0.95, -3.5], title: "Bedroom", caption: "Layered bedding and a quiet corner to work in." },
  { pos: [0.4, 1.6, -1.2], look: [0.4, 0.75, -4.0], title: "Bathroom", caption: "A freestanding tub under its own window." },
  { pos: [-3.4, 1.58, 6.9], look: [-3.0, 1.05, 0.4], title: "Terrace", caption: "Step outside and look back in — the home opens to the garden." },
];

/* ------------------------------ engine ------------------------------ */

type ItemNode = { group: THREE.Group; kind: string; color: string; finish: string; scale: number; real: boolean };

export class Engine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private itemsGroup = new THREE.Group();
  private nodes = new Map<string, ItemNode>();
  private design: DesignState | null = null;
  private mode: Mode = "walk";
  private cb: Callbacks;
  private container: HTMLElement;
  private raf = 0;
  private clock = new THREE.Clock();
  private disposed = false;

  private wallMat = new THREE.MeshStandardMaterial({ color: "#f1eadd", roughness: 0.94, envMapIntensity: 0.34 });
  private floorMat = new THREE.MeshPhysicalMaterial({ roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.38, envMapIntensity: 0.72 });
  private floorId = "";
  private fullWalls = new THREE.Group();
  private cutWalls = new THREE.Group();
  private ceiling = new THREE.Group();
  private labels = new THREE.Group();
  private uppers = new THREE.Group();

  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private lampLights: THREE.PointLight[] = [];
  private moodTarget: MoodCfg = MOOD_CFG.morning;
  private moodCur: MoodCfg = { ...MOOD_CFG.morning };

  private selectedId: string | null = null;
  private ring: THREE.Mesh;
  private drag: { id: string; dx: number; dz: number; moved: boolean; startX: number; startY: number } | null = null;
  private downPos: { x: number; y: number } | null = null;
  private interacted = false;

  private camTween: { fromP: THREE.Vector3; toP: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3; t: number; dur: number; done?: () => void } | null = null;
  private lookTarget = new THREE.Vector3(0, 0.4, 0);

  // walk state
  private walkPos = new THREE.Vector3(-5.25, 1.58, 1.35);
  private yaw = 1.62;
  private pitch = -0.09;
  private keys = new Set<string>();
  private moveInput = { f: 0, s: 0 };
  private lookDrag: { x: number; y: number } | null = null;
  private bobT = 0;

  // tour state
  private tourT = 0;
  private tourPlaying = true;
  private lastTourIndex = -1;
  private frameCount = 0;
  private dirty = true;
  private loopRunning = false;
  private softwareGL = false;
  private composer: EffectComposer | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private sunSprite: THREE.Sprite | null = null;
  private cabMats: { m: THREE.MeshStandardMaterial; dl: number }[] = [];
  private wallFinishId = "";
  private cabinetId = "";
  private assets: RealAssets;
  private shellGroup = new THREE.Group();
  private exteriorProps = new THREE.Group();
  private pendantGroup = new THREE.Group();
  private glassMats: THREE.MeshPhysicalMaterial[] = [];
  private curtainMats: THREE.MeshStandardMaterial[] = [];
  private artGroups: { group: THREE.Group; w: number }[] = [];
  private facadeMat = new THREE.MeshStandardMaterial({ color: "#efe6d8", roughness: 0.92 });
  private brickMat = new THREE.MeshStandardMaterial({ color: "#cbb49c", roughness: 0.95 });
  private roofMat = new THREE.MeshStandardMaterial({ color: "#8b8d90", roughness: 0.9 });
  private groundMat: THREE.MeshStandardMaterial | null = null;
  private deckMats: THREE.MeshStandardMaterial[] = [];
  private pavingMats: THREE.MeshStandardMaterial[] = [];
  private roadMat: THREE.MeshStandardMaterial | null = null;
  private counterMats: THREE.MeshStandardMaterial[] = [];
  private bathMat: THREE.MeshStandardMaterial | null = null;
  private pmrem: THREE.PMREMGenerator;
  private envCache = new Map<string, THREE.Texture>();
  private currentMood: Mood = "morning";
  private exteriorView: ExteriorView = "street";
  private skyDome: THREE.Mesh | null = null;
  private windowLights: THREE.RectAreaLight[] = [];
  private splashMat: THREE.MeshStandardMaterial | null = null;
  private landscapeProps = new THREE.Group();
  private decorProps = new THREE.Group();
  private contactShadowMat: THREE.MeshBasicMaterial | null = null;
  private lastRenderAt = 0;

  private wake() {
    this.dirty = true;
    if (!this.loopRunning && !this.disposed) {
      this.loopRunning = true;
      this.clock.getDelta(); // discard idle gap
      this.raf = requestAnimationFrame(this.loop);
    }
  }
  private lastCamPos = new THREE.Vector3(999, 999, 999);
  private lastCamTarget = new THREE.Vector3(999, 999, 999);
  private frameTimeSum = 0;

  constructor(container: HTMLElement, cb: Callbacks) {
    this.container = container;
    this.cb = cb;
    const probe = document.createElement("canvas").getContext("webgl2");
    const dbg0 = probe?.getExtension("WEBGL_debug_renderer_info");
    const gpu0 = probe && dbg0 ? String(probe.getParameter(dbg0.UNMASKED_RENDERER_WEBGL)) : "";
    this.softwareGL = /swiftshader|llvmpipe|software/i.test(gpu0);
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.softwareGL, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.softwareGL ? 0.45 : Math.min(window.devicePixelRatio, 1.85));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.style.display = "block";

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.06, 220);
    this.camera.position.set(3.3, 1.62, 4.35);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    this.scene.background = new THREE.Color(MOOD_CFG.morning.sky);
    this.scene.fog = new THREE.Fog(MOOD_CFG.morning.fog, 38, 105);

    this.hemi = new THREE.HemisphereLight("#dfe9ee", "#b3a58e", 0.52);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff0da", 2.65);
    this.sun.castShadow = !this.softwareGL;
    this.sun.shadow.mapSize.set(this.softwareGL ? 1024 : 2048, this.softwareGL ? 1024 : 2048);
    this.sun.shadow.camera.left = -13; this.sun.shadow.camera.right = 13;
    this.sun.shadow.camera.top = 13; this.sun.shadow.camera.bottom = -13;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 55;
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = 0.028;
    this.sun.shadow.radius = 5;
    this.scene.add(this.sun, this.sun.target);
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight("#ffb46b", 0, 7.5, 1.8);
      this.lampLights.push(pl);
      this.scene.add(pl);
    }

    if (!this.softwareGL) RectAreaLightUniformsLib.init();
    const windowLight = (w: number, h: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, color: string) => {
      if (this.softwareGL) return; // RectAreaLight is prohibitively slow on software GPUs
      const rl = new THREE.RectAreaLight(color, 2.4, w, h);
      rl.position.set(x, y, z);
      rl.lookAt(tx, ty, tz);
      this.windowLights.push(rl);
      this.scene.add(rl);
    };
    windowLight(2.9, 2.35, -3.6, 1.55, 4.42, -3.2, 0.85, -1.5, "#ffe8c8"); // terrace doors
    windowLight(2.1, 1.75, -5.92, 1.6, 2.7, 0.5, 0.9, 0.4, "#e8f0f2"); // west
    windowLight(2.7, 1.75, -3.4, 1.6, -4.42, -2.6, 0.9, 1.8, "#e4edf2"); // north living
    windowLight(2.3, 1.75, 3.7, 1.6, -4.42, 3.5, 0.85, -0.5, "#e4edf2"); // bedroom

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.35, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = 1.5;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 30;
    this.controls.autoRotate = false;
    this.controls.enabled = false;

    this.assets = new RealAssets(
      (p) => this.cb.onAssets?.(p),
      (key) => this.onAssetReady(key),
    );
    this.buildArchitecture();
    this.buildLandscape();
    this.buildSky();
    this.scene.add(this.itemsGroup);
    this.assets.start();

    // Photographic finish: ambient occlusion grounds every piece, a whisper
    // of bloom lets lamps and sunlit brass glow. Skipped on software GPUs.
    if (!this.softwareGL) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const gtao = new GTAOPass(this.scene, this.camera, container.clientWidth || 1, container.clientHeight || 1);
      gtao.blendIntensity = 0.78;
      gtao.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.35, thickness: 1.1, scale: 1.0, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
      composer.addPass(gtao);
      const bloom = new UnrealBloomPass(new THREE.Vector2(container.clientWidth || 1, container.clientHeight || 1), 0.12, 0.35, 1.0);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
    }

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1.0, 56),
      new THREE.MeshBasicMaterial({ color: "#b08a4f", transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.045;
    this.ring.visible = false;
    this.ring.renderOrder = 5;
    this.scene.add(this.ring);

    this.resize();
    window.addEventListener("resize", this.resize);
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onPointerDown);
    el.addEventListener("pointermove", this.onPointerMove);
    el.addEventListener("pointerup", this.onPointerUp);
    el.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);

    // slow eye-level dolly into the living space, like stepping inside
    this.lookTarget.set(-0.7, 0.9, 1.15);
    this.tweenCamera(this.walkPos.clone(), new THREE.Vector3(-0.7, 0.9, 1.15), 2.8);
    this.wake();
  }

  /* --------------------------- architecture --------------------------- */

  private wallBox(parent: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material = this.wallMat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /** Wall along local X with window openings. */
  private windowWall(length: number, windows: { c: number; w: number; sill: number; top: number }[], height = H, material: THREE.Material = this.wallMat, withGlass = true) {
    const g = new THREE.Group();
    const t = withGlass ? 0.16 : 0.07;
    const sorted = [...windows].sort((a, b) => a.c - b.c);
    let cursor = -length / 2;
    const frameMat = mat("#45403a", 0.42, 0.55);
    const glassMat = new THREE.MeshPhysicalMaterial({ color: "#e8f1f2", roughness: 0.045, metalness: 0, transparent: true, opacity: 0.09, side: THREE.DoubleSide, envMapIntensity: 1.65, clearcoat: 0.65, clearcoatRoughness: 0.06, specularIntensity: 1.1, depthWrite: false, emissive: "#ffb46b", emissiveIntensity: 0 });
    if (withGlass) this.glassMats.push(glassMat);
    for (const win of sorted) {
      const left = win.c - win.w / 2, right = win.c + win.w / 2;
      if (left > cursor) this.wallBox(g, left - cursor, height, t, (cursor + left) / 2, height / 2, 0, material);
      if (win.sill > 0.02) this.wallBox(g, win.w, win.sill, t, win.c, win.sill / 2, 0, material);
      if (win.top < height - 0.02) this.wallBox(g, win.w, height - win.top, t, win.c, (height + win.top) / 2, 0, material);
      // frame + mullions + glass
      const fh = win.top - win.sill;
      if (!withGlass) { cursor = right; continue; }
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(win.w, fh), glassMat);
      glass.position.set(win.c, win.sill + fh / 2, 0);
      g.add(glass);
      const ft = 0.042;
      this.wallBox(g, win.w + ft, ft, t + 0.03, win.c, win.top, 0, frameMat);
      this.wallBox(g, win.w + ft, ft, t + 0.03, win.c, win.sill, 0, frameMat);
      this.wallBox(g, ft, fh, t + 0.03, left, win.sill + fh / 2, 0, frameMat);
      this.wallBox(g, ft, fh, t + 0.03, right, win.sill + fh / 2, 0, frameMat);
      const panes = Math.max(1, Math.round(win.w / 0.85));
      for (let i = 1; i < panes; i++)
        this.wallBox(g, 0.03, fh, 0.05, left + (win.w / panes) * i, win.sill + fh / 2, 0, frameMat);
      this.wallBox(g, win.w, 0.03, 0.05, win.c, win.sill + fh * 0.72, 0, frameMat);
      cursor = right;
    }
    if (cursor < length / 2) this.wallBox(g, length / 2 - cursor, height, t, (cursor + length / 2) / 2, height / 2, 0, material);
    return g;
  }

  private solidWall(parent: THREE.Group, x1: number, z1: number, x2: number, z2: number, height: number, cap = false) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const m = this.wallBox(parent, len, height, 0.14, (x1 + x2) / 2, height / 2, (z1 + z2) / 2);
    m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    if (cap) {
      const c = this.wallBox(parent, len, 0.035, 0.19, (x1 + x2) / 2, height + 0.017, (z1 + z2) / 2, mat("#cbb99c", 0.7));
      c.rotation.y = m.rotation.y;
    }
    return m;
  }

  private buildArchitecture() {
    // floor slab + finish
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.22, D + 0.5), mat("#b8ab94", 0.9));
    slab.position.y = -0.13;
    slab.receiveShadow = true;
    this.scene.add(slab);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.001;
    floor.receiveShadow = true;
    this.scene.add(floor);
    // bathroom tile inset
    this.bathMat = new THREE.MeshStandardMaterial({ map: floorTexture("marble"), roughness: 0.3 });
    const bathFloor = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.7), this.bathMat);
    bathFloor.rotation.x = -Math.PI / 2;
    bathFloor.position.set(0.4, 0.008, -3.15);
    bathFloor.receiveShadow = true;
    this.scene.add(bathFloor);

    // --- full-height walls (walk / present; north+west always) ---
    const north = this.windowWall(W, [
      { c: -3.4, w: 2.7, sill: 0.72, top: 2.48 },
      { c: 0.4, w: 0.95, sill: 1.32, top: 2.32 },
      { c: 3.7, w: 2.3, sill: 0.72, top: 2.48 },
    ]);
    north.position.set(0, 0, -D / 2);
    const west = this.windowWall(D, [
      { c: -2.3, w: 2.0, sill: 0.72, top: 2.48 },
      { c: 2.7, w: 2.1, sill: 0.72, top: 2.48 },
    ]);
    west.rotation.y = Math.PI / 2;
    west.position.set(-W / 2, 0, 0);
    const backWalls = new THREE.Group();
    backWalls.add(north, west);
    this.scene.add(backWalls);

    const south = this.windowWall(W, [
      { c: -3.6, w: 2.9, sill: 0.02, top: 2.42 },
      { c: 1.1, w: 2.3, sill: 0.72, top: 2.48 },
      { c: 4.55, w: 1.9, sill: 0.72, top: 2.48 },
    ]);
    south.position.set(0, 0, D / 2);
    const east = this.windowWall(D, [
      { c: -2.6, w: 1.9, sill: 0.72, top: 2.48 },
      { c: 2.25, w: 2.1, sill: 1.02, top: 2.48 },
    ]);
    east.rotation.y = Math.PI / 2;
    east.position.set(W / 2, 0, 0);
    this.fullWalls.add(south, east);
    // interior full walls with door gaps
    const seg = (x1: number, z1: number, x2: number, z2: number) => this.solidWall(this.fullWalls, x1, z1, x2, z2, H);
    seg(1.4, -4.5, 1.4, -1.72); seg(1.4, -0.82, 1.4, -0.4);       // bedroom west + door
    seg(1.4, -0.4, 6, -0.4);                                       // bedroom south
    seg(-0.6, -4.5, -0.6, -1.8);                                   // bath west
    seg(-0.6, -1.8, -0.48, -1.8); seg(0.38, -1.8, 1.4, -1.8);     // bath south + door
    // door leaves, ajar
    const doorMat = mat("#8a6844", 0.55);
    const d1 = this.wallBox(this.fullWalls, 0.86, 2.1, 0.045, 1.4, 1.05, -1.72, doorMat);
    d1.geometry.translate(0.43, 0, 0); d1.rotation.y = 2.25;
    const d2 = this.wallBox(this.fullWalls, 0.82, 2.1, 0.045, -0.48, 1.05, -1.8, doorMat);
    d2.geometry.translate(0.41, 0, 0); d2.rotation.y = -0.7;
    for (const [hx, hz] of [[0.72, -2.18], [0.13, -2.06]] as const) {
      const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.13, 10), mat("#8f9299", 0.3, 0.9));
      lever.rotation.z = Math.PI / 2;
      lever.position.set(hx, 1.03, hz);
      this.fullWalls.add(lever);
    }
    this.scene.add(this.fullWalls);

    // --- cutaway walls (design mode) ---
    const cut = (x1: number, z1: number, x2: number, z2: number) => this.solidWall(this.cutWalls, x1, z1, x2, z2, CUT, true);
    cut(-6, 4.5, 6, 4.5);
    cut(6, -4.5, 6, 4.5);
    cut(1.4, -4.5, 1.4, -1.72); cut(1.4, -0.82, 1.4, -0.4);
    cut(1.4, -0.4, 6, -0.4);
    cut(-0.6, -4.5, -0.6, -1.8);
    cut(-0.6, -1.8, -0.48, -1.8); cut(0.38, -1.8, 1.4, -1.8);
    this.scene.add(this.cutWalls);

    // ceiling + beams (full mode)
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D),
      new THREE.MeshStandardMaterial({ color: "#f7f2e8", roughness: 0.96, side: THREE.DoubleSide, emissive: "#efe7d6", emissiveIntensity: 0.5, envMapIntensity: 0.35 }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = H;
    this.ceiling.add(ceil);
    for (const [lx, lz] of [[-4.4, 2.6], [-4.4, -1.6], [-1.6, 0.6], [0.9, 0.6], [3.2, 3.6], [3.7, -2.2], [0.4, -3.1]] as const) {
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.016, 24), mat("#f4f0e8", 0.4, 0.2));
      trim.position.set(lx, H - 0.012, lz);
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.052, 24),
        new THREE.MeshStandardMaterial({ color: "#fff6e2", emissive: "#ffd9a0", emissiveIntensity: 0 }));
      lamp.name = "lamp-bulb";
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(lx, H - 0.023, lz);
      this.ceiling.add(trim, lamp);
    }
    this.scene.add(this.ceiling);

    this.buildKitchen();
    this.buildPendants();
    this.buildDecor();
    this.buildArchitecturalDetails();
    this.buildExteriorShell();

    this.applyModeVisibility();
  }

  /* --------------------------- exterior shell --------------------------- */

  private buildExteriorShell() {
    const g = this.shellGroup;
    const northWin = [
      { c: -3.4, w: 2.7, sill: 0.72, top: 2.48 },
      { c: 0.4, w: 0.95, sill: 1.32, top: 2.32 },
      { c: 3.7, w: 2.3, sill: 0.72, top: 2.48 },
    ];
    const southWin = [
      { c: -3.6, w: 2.9, sill: 0.02, top: 2.42 },
      { c: 1.1, w: 2.3, sill: 0.72, top: 2.48 },
      { c: 4.55, w: 1.9, sill: 0.72, top: 2.48 },
    ];
    const westWin = [
      { c: -2.3, w: 2.0, sill: 0.72, top: 2.48 },
      { c: 2.7, w: 2.1, sill: 0.72, top: 2.48 },
    ];
    const eastWin = [
      { c: -2.6, w: 1.9, sill: 0.72, top: 2.48 },
      { c: 2.25, w: 2.1, sill: 1.02, top: 2.48 },
    ];
    const facade = (len: number, win: typeof northWin, x: number, z: number, ry: number) => {
      const wall = this.windowWall(len, win, H, this.facadeMat, false);
      wall.position.set(x, 0, z);
      wall.rotation.y = ry;
      g.add(wall);
    };
    facade(W, northWin, 0, -D / 2 - 0.12, 0);
    facade(W, southWin, 0, D / 2 + 0.12, 0);
    facade(D, westWin, -W / 2 - 0.12, 0, Math.PI / 2);
    facade(D, eastWin, W / 2 + 0.12, 0, Math.PI / 2);

    // brick plinth (skips terrace doors + entrance)
    const plinth = (w: number, x: number, z: number, ry = 0) => {
      const m = this.wallBox(g, w, 0.72, 0.09, x, 0.36, z, this.brickMat);
      m.rotation.y = ry;
    };
    plinth(W + 0.3, 0, -D / 2 - 0.16);
    plinth(0.95, -5.55, D / 2 + 0.16);
    plinth(4.55, 0.18, D / 2 + 0.16);
    plinth(2.55, 4.78, D / 2 + 0.16);
    plinth(D + 0.3, -W / 2 - 0.16, 0, Math.PI / 2);
    plinth(D + 0.3, W / 2 + 0.16, 0, Math.PI / 2);

    // roof: fascia, slab, parapet, roof-terrace deck
    const fasciaMat = mat("#3a3630", 0.6, 0.3);
    for (const [w, d, x, z] of [
      [W + 0.85, 0.18, 0, -D / 2 - 0.34], [W + 0.85, 0.18, 0, D / 2 + 0.34],
      [0.18, D + 0.85, -W / 2 - 0.34, 0], [0.18, D + 0.85, W / 2 + 0.34, 0],
    ] as const) {
      const strip = this.wallBox(g, w, 0.17, d, x, H + 0.06, z, fasciaMat);
      strip.castShadow = true;
    }
    const roof = this.wallBox(g, W + 0.7, 0.14, D + 0.7, 0, H + 0.2, 0, this.roofMat);
    roof.receiveShadow = true;
    const parapet = (w: number, x: number, z: number, ry = 0) => {
      const m = this.wallBox(g, w, 0.44, 0.14, x, H + 0.48, z, this.facadeMat);
      m.rotation.y = ry;
      const cap = this.wallBox(g, w, 0.05, 0.2, x, H + 0.72, z, mat("#cbb99c", 0.7));
      cap.rotation.y = ry;
    };
    parapet(W + 0.7, 0, -D / 2 - 0.28);
    parapet(W + 0.7, 0, D / 2 + 0.28);
    parapet(D + 0.7, -W / 2 - 0.28, 0, Math.PI / 2);
    parapet(D + 0.7, W / 2 + 0.28, 0, Math.PI / 2);
    const roofDeck = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.6),
      new THREE.MeshStandardMaterial({ color: "#a98f70", roughness: 0.9 }));
    roofDeck.rotation.x = -Math.PI / 2;
    roofDeck.position.set(3.1, H + 0.285, -2.2);
    roofDeck.receiveShadow = true;
    roofDeck.name = "roof-deck";
    g.add(roofDeck);
    this.deckMats.push(roofDeck.material as THREE.MeshStandardMaterial);
    // solar panels on the west roof
    for (let i = 0; i < 3; i++) {
      const panel = this.wallBox(g, 1.7, 0.05, 1.05, -4.2 + i * 1.85, H + 0.52, 2.6,
        new THREE.MeshPhysicalMaterial({ color: "#1d2b3d", roughness: 0.12, metalness: 0.4, clearcoat: 0.6, envMapIntensity: 1.4 }));
      panel.rotation.x = -0.32;
    }

    // entrance: walnut door, canopy, steps, lanterns, house number
    const doorMat = new THREE.MeshStandardMaterial({ color: "#6e5138", roughness: 0.55 });
    doorMat.name = "entrance-door";
    this.counterMats.push(doorMat); // gets walnut photo texture in applyArchitectureTextures
    this.wallBox(g, 1.06, 2.26, 0.08, 2.92, 1.13, D / 2 + 0.17, mat("#2e2a24", 0.5, 0.4));
    this.wallBox(g, 0.96, 2.16, 0.06, 2.92, 1.08, D / 2 + 0.2, doorMat);
    for (let i = 0; i < 4; i++)
      this.wallBox(g, 0.02, 1.9, 0.02, 2.68 + i * 0.16, 1.08, D / 2 + 0.24, mat("#4c3826", 0.6));
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 10), mat("#b08a4f", 0.28, 0.95));
    handle.position.set(3.28, 1.05, D / 2 + 0.3);
    g.add(handle);
    this.wallBox(g, 1.7, 0.07, 0.95, 2.92, 2.42, D / 2 + 0.55, mat("#3a3630", 0.55, 0.3));
    this.wallBox(g, 1.5, 0.09, 0.7, 2.92, 0.045, D / 2 + 0.55, mat("#b8ab94", 0.9));
    this.wallBox(g, 1.7, 0.09, 0.95, 2.92, -0.04, D / 2 + 0.68, mat("#a89a82", 0.9));
    for (const lx of [2.18, 3.66]) {
      const lantern = this.wallBox(g, 0.11, 0.24, 0.11, lx, 2.02, D / 2 + 0.24,
        new THREE.MeshStandardMaterial({ color: "#fff3da", emissive: "#ffc98a", emissiveIntensity: 0, roughness: 0.4 }));
      lantern.name = "lamp-bulb";
      this.wallBox(g, 0.14, 0.03, 0.14, lx, 2.16, D / 2 + 0.24, mat("#2e2a24", 0.5, 0.5));
    }

    // pergola over the south terrace
    const pergolaMat = mat("#6d5f4c", 0.85);
    for (const px of [-5.7, -0.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.55, 12), pergolaMat);
      post.position.set(px, 1.28, 6.75);
      post.castShadow = true;
      g.add(post);
    }
    this.wallBox(g, 5.6, 0.09, 0.12, -3.1, 2.56, 6.75, pergolaMat);
    for (let i = 0; i < 9; i++)
      this.wallBox(g, 0.07, 0.06, 2.3, -5.65 + i * 0.64, 2.64, 5.68, pergolaMat);

    this.scene.add(g);
    this.scene.add(this.exteriorProps);
    this.rebuildExteriorProps();
  }

  private rebuildExteriorProps() {
    this.exteriorProps.clear();
    const add = (child: THREE.Group | null, x: number, y: number, z: number, ry = 0) => {
      if (!child) return;
      child.position.set(x, y, z);
      child.rotation.y = ry;
      child.traverse((o) => { o.userData.exteriorProp = true; });
      this.exteriorProps.add(child);
    };
    add(this.assets.cloneModel("outdoor-set", { depth: 1.7 }, "#ffffff", "fabric", "keep"), -4.55, 0, 5.95, 0.35);
    add(this.assets.cloneModel("outdoor-set", { depth: 1.7 }, "#ffffff", "fabric", "keep"), 3.1, H + 0.29, -2.2, -0.4);
    for (const px of [2.02, 3.82]) {
      add(this.assets.cloneModel("planter", { width: 0.92 }, "#ffffff", "fabric", "keep"), px, 0, 5.15);
      add(this.assets.cloneModel("fern", { width: 0.8 }, "#ffffff", "fabric", "keep"), px, 0.32, 5.15, px);
    }
    add(this.assets.cloneModel("potted-plant-tall", { height: 1.35 }, "#a9603f", "fabric", "accent"), -5.55, -0.02, 5.35, 0.6);
    add(this.assets.cloneModel("potted-plant-tall", { height: 1.2 }, "#43584c", "fabric", "accent"), 5.65, -0.02, 5.3, 2.4);
    add(this.assets.cloneModel("planter", { width: 1.15 }, "#ffffff", "fabric", "keep"), -0.35, H + 0.29, -3.6);
    add(this.assets.cloneModel("plant", { height: 0.95 }, "#43584c", "fabric", "accent"), -0.35, H + 0.68, -3.6);
    add(this.assets.cloneModel("street-lamp", { height: 3.9 }, "#ffffff", "fabric", "keep"), -8.2, -0.24, 13.1);
    add(this.assets.cloneModel("street-lamp", { height: 3.9 }, "#ffffff", "fabric", "keep"), 8.2, -0.24, 13.1);
    this.collectLampMats();
    this.wake();
  }

  private rebuildPendants() {
    // Swap procedural pendant shades for the scanned globe pendant model.
    const positions: [number, number, number][] = [[0.95, 2.35, 1.0], [4.25, 1.65, 0.9], [4.25, 2.95, 0.9]];
    let any = false;
    const group = new THREE.Group();
    for (const [x, z, drop] of positions) {
      const model = this.assets.cloneModel("pendant", { height: 0.3 }, "#ffffff", "fabric", "keep");
      if (!model) continue;
      any = true;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, drop - 0.2, 8), mat("#26262a", 0.6));
      cord.position.set(x, H - (drop - 0.2) / 2, z);
      group.add(cord);
      model.position.set(x, H - drop - 0.42, z);
      group.add(model);
    }
    if (!any) return;
    this.pendantGroup.clear();
    this.pendantGroup.add(group);
    // Hide the procedural shades (cord/shade/bulb meshes added by pendant()).
    this.scene.traverse((o) => {
      if ((o.name === "lamp-shade" || o.name === "lamp-bulb") && !o.userData.realPendant) {
        const p = o.getWorldPosition(new THREE.Vector3());
        const nearPendant = positions.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 0.45);
        if (nearPendant && p.y > 1.7) o.visible = false;
      }
    });
    group.traverse((o) => { o.userData.realPendant = true; });
    if (!this.pendantGroup.parent) this.scene.add(this.pendantGroup);
    this.collectLampMats();
    this.wake();
  }

  /* --------------------------- photo materials --------------------------- */

  private applyMaps(material: THREE.MeshStandardMaterial, texName: string, rx: number, ry: number, color?: string) {
    const maps = this.assets.maps(texName, rx, ry);
    if (!maps) return false;
    material.map = maps.map;
    material.normalMap = maps.normalMap;
    material.roughnessMap = maps.roughnessMap;
    material.aoMap = maps.aoMap;
    material.normalScale = new THREE.Vector2(0.5, 0.5);
    if (color) material.color.set(color);
    material.needsUpdate = true;
    return true;
  }

  private applyArchitectureTextures() {
    const design = this.design;
    // floor
    if (design) this.applyFloorTexture(design.floor, true);
    // walls + facade
    if (design) this.applyWallTexture(design.wall, design.wallFinish ?? "plaster", true);
    this.applyMaps(this.brickMat, "brick", 6, 0.7, "#d8c2a8");
    this.applyMaps(this.roofMat, "roof", 7, 5, "#b9bcbe");
    if (this.groundMat) this.applyMaps(this.groundMat, "grass", 52, 52, "#a9bf8a");
    for (const m of this.deckMats) this.applyMaps(m, "deck", 3, 1, "#a08b74");
    for (const m of this.pavingMats) this.applyMaps(m, "paving", 3, 10, "#e8ddc6");
    if (this.roadMat) this.applyMaps(this.roadMat, "asphalt", 14, 1.6, "#8f9094");
    for (const m of this.counterMats) {
      if (m.name === "entrance-door") this.applyMaps(m, "walnut", 1, 2, "#8a6844");
      else this.applyMaps(m, "marble", 2.5, 1, "#ffffff");
    }
    if (this.bathMat) this.applyMaps(this.bathMat, "tiles", 1.6, 2.2, "#ffffff");
    for (const { m } of this.cabMats) this.applyMaps(m, "plaster", 2, 1);
    for (const m of this.curtainMats) this.applyMaps(m, "linen", 4, 2.4, "#e2d6bf");
    if (this.splashMat) this.applyMaps(this.splashMat, "tile-wall", 4.5, 1, "#f4f1ea");
    this.wake();
  }

  private applyFloorTexture(floorId: string, force = false) {
    if (!force && floorId === this.floorId) return;
    this.floorId = floorId;
    const spec: Record<string, [string, number, number, string]> = {
      oak: ["wood-floor", 9, 6.75, "#f4ecdc"],
      walnut: ["wood-floor", 9, 6.75, "#96755a"],
      herringbone: ["herringbone", 7, 5.25, "#ffffff"],
      marble: ["marble", 4, 3, "#ffffff"],
      concrete: ["concrete", 4, 3, "#d8d4ca"],
    };
    const [tex, rx, ry, tint] = spec[floorId] ?? spec.oak!;
    this.assets.ensureTexture(tex);
    if (!this.applyMaps(this.floorMat, tex, rx, ry, tint)) {
      this.floorMat.map?.dispose();
      const canvas = floorTexture(floorId);
      this.floorMat.map = canvas;
      this.floorMat.bumpMap = canvas;
      this.floorMat.bumpScale = 0.018;
      this.floorMat.color.set("#ffffff");
      this.floorMat.needsUpdate = true;
    } else {
      this.floorMat.bumpMap = null;
      this.floorMat.roughness = floorId === "marble" ? 0.3 : 0.54;
    }
  }

  private applyWallTexture(wall: string, finish: string, force = false) {
    if (!force && finish === this.wallFinishId && this.wallMat.map) {
      this.wallMat.color.set(wall);
      return;
    }
    this.wallFinishId = finish;
    const tex = finish === "stone" ? "stone" : finish === "slats" ? "walnut" : "plaster";
    const rx = finish === "slats" ? 9 : finish === "stone" ? 4 : 6;
    this.assets.ensureTexture(tex);
    const tint = finish === "stone"
      ? `#${new THREE.Color(wall).lerp(new THREE.Color("#ffffff"), 0.55).getHexString()}`
      : wall;
    if (!this.applyMaps(this.wallMat, tex, rx, 2.2, tint)) {
      const canvas = wallFinishTexture(finish);
      this.wallMat.map = canvas;
      this.wallMat.bumpMap = canvas;
      this.wallMat.bumpScale = finish === "slats" ? 0.16 : finish === "stone" ? 0.1 : 0.02;
      this.wallMat.color.set(wall);
      this.wallMat.needsUpdate = true;
    } else {
      this.wallMat.bumpMap = null;
      this.wallMat.roughness = finish === "limewash" ? 0.97 : 0.92;
    }
    // Facade: whitewashed brick tinted toward the wall choice, so the
    // exterior reads as masonry rather than flat painted boxes.
    const facadeTint = `#${new THREE.Color(wall).lerp(new THREE.Color("#fff6e8"), 0.55).getHexString()}`;
    this.assets.ensureTexture("facade-brick");
    this.applyMaps(this.facadeMat, "facade-brick", 5, 1.7, facadeTint);
    if (!this.facadeMat.map) this.facadeMat.color.set(facadeTint);
  }

  private applyHdri() {
    const name = this.currentMood === "morning" ? "morning"
      : this.currentMood === "night" ? "night" : "golden";
    const tex = this.assets.hdri(name);
    if (!tex) { this.assets.ensureHdri(name); return; }
    let env = this.envCache.get(name);
    if (!env) {
      env = this.pmrem.fromEquirectangular(tex).texture;
      this.envCache.set(name, env);
    }
    this.scene.environment = env;
    this.scene.environmentIntensity = MOOD_CFG[this.currentMood].envI;
    this.scene.background = tex;
    this.scene.backgroundBlurriness = this.mode === "exterior" ? 0.1 : 0.05;
    this.scene.backgroundRotation.y = 0.7;
    if (this.skyDome) this.skyDome.visible = false;
    this.wake();
  }

  private onAssetReady(key: string) {
    if (this.disposed) return;
    if (key.startsWith("texture:")) {
      this.applyArchitectureTextures();
      this.rebuildKinds(kindsForAsset(key));
    } else if (key.startsWith("model:")) {
      this.rebuildKinds(kindsForAsset(key));
      const name = key.split(":")[1];
      if (name === "outdoor-set" || name === "planter" || name === "street-lamp" || name === "plant" || name === "fern" || name === "potted-plant-tall")
        this.rebuildExteriorProps();
      if (name === "garden-tree" || name === "shrub" || name === "fern" || name === "grass-tuft")
        this.rebuildLandscapeProps();
      if (name === "wall-clock" || name === "potted-plant-tall")
        this.rebuildDecorProps();
      if (name === "pendant") this.rebuildPendants();
      if (name === "picture") this.replaceArtWithModels();
    } else if (key.startsWith("hdri:")) {
      this.applyHdri();
    }
    this.wake();
  }

  private replaceArtWithModels() {
    for (const { group, w } of this.artGroups) {
      if (group.userData.replaced) continue;
      const model = this.assets.cloneModel("picture", { width: w }, "#ffffff", "fabric", "keep");
      if (!model) continue;
      group.userData.replaced = true;
      group.children.forEach((c) => { c.visible = false; });
      const size = model.userData.size as THREE.Vector3;
      model.position.y = -size.y / 2;
      group.add(model);
    }
    this.wake();
  }

  private buildNode(item: { id: string; kind: string; color: string; finish?: string }) {
    const finish = (item.finish ?? "fabric") as "fabric" | "velvet" | "leather" | "boucle" | "wood" | "matte";
    const real = this.assets.buildItem(item.kind, item.color, finish);
    const group = real ?? buildItem(item.kind, item.color, finish);
    if (item.kind !== "rug") {
      if (!this.contactShadowMat) {
        const cv = document.createElement("canvas"); cv.width = cv.height = 128;
        const c = cv.getContext("2d")!;
        const grad = c.createRadialGradient(64, 64, 6, 64, 64, 63);
        grad.addColorStop(0, "rgba(24,18,12,0.42)");
        grad.addColorStop(0.62, "rgba(24,18,12,0.2)");
        grad.addColorStop(1, "rgba(24,18,12,0)");
        c.fillStyle = grad; c.fillRect(0, 0, 128, 128);
        const tex = new THREE.CanvasTexture(cv);
        this.contactShadowMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
      }
      const r = kindMeta(item.kind).radius;
      const contact = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.35, r * 2.35), this.contactShadowMat);
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.012;
      contact.renderOrder = 1;
      group.add(contact);
    }
    group.traverse((o) => {
      o.userData.itemId = item.id;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.castShadow) {
        mesh.geometry.computeBoundingSphere();
        if ((mesh.geometry.boundingSphere?.radius ?? 1) < 0.16) mesh.castShadow = false;
      }
    });
    return { group, real: !!real };
  }

  private rebuildKinds(kinds: string[]) {
    if (!this.design || kinds.length === 0) return;
    let changed = false;
    for (const item of this.design.items) {
      if (!kinds.includes(item.kind)) continue;
      const node = this.nodes.get(item.id);
      if (!node || node.real) continue;
      const { group, real } = this.buildNode(item);
      if (!real) continue;
      group.position.copy(node.group.position);
      group.rotation.copy(node.group.rotation);
      group.scale.copy(node.group.scale);
      this.itemsGroup.remove(node.group);
      this.itemsGroup.add(group);
      this.nodes.set(item.id, { ...node, group, real });
      changed = true;
    }
    if (changed) {
      this.refreshLampLights();
      this.collectLampMats();
      this.updateRing();
      this.wake();
    }
  }

  private buildKitchen() {
    const g = new THREE.Group();
    const cab = "#43584c";
    const cabMat = (dl: number) => {
      const m = new THREE.MeshStandardMaterial({ color: shade(cab, dl), roughness: 0.5, bumpMap: undefined });
      this.cabMats.push({ m, dl });
      return m;
    };
    // run along east wall, z 0.35..4.25
    const run = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.86, 3.9), cabMat(0));
    body.position.set(5.66, 0.45, 2.3); body.castShadow = body.receiveShadow = true;
    run.add(body);
    const counterMat = new THREE.MeshStandardMaterial({ color: "#ece9e2", roughness: 0.22, envMapIntensity: 0.8 });
    this.counterMats.push(counterMat);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 3.98), counterMat);
    top.position.set(5.64, 0.905, 2.3); top.castShadow = top.receiveShadow = true;
    run.add(top);
    const toeKick = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 3.82), mat("#1f1d1a", 0.85));
    toeKick.position.set(5.72, 0.05, 2.3); run.add(toeKick);
    for (let i = 0; i < 4; i++) {
      const z = 0.68 + i * 0.65;
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.72, 0.57), cabMat(i % 2 ? 0.015 : -0.02));
      door.position.set(5.335, 0.47, z); door.castShadow = door.receiveShadow = true;
      run.add(door);
      const inset = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.52, 0.4), cabMat(-0.055));
      inset.position.set(5.32, 0.47, z); run.add(inset);
      const drawerLine = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.018, 0.57), mat("#22201d", 0.7));
      drawerLine.position.set(5.322, 0.72, z); run.add(drawerLine);
      const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.18, 10), mat("#b08a4f", 0.28, 0.92));
      pull.rotation.x = Math.PI / 2;
      pull.position.set(5.3, 0.79, z);
      run.add(pull);
    }
    // hob + oven
    const hob = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.015, 0.58), mat("#1c1c1e", 0.25));
    hob.position.set(5.64, 0.935, 3.35); run.add(hob);
    for (const [dx, dz, r] of [[-0.13, -0.14, 0.09], [0.13, -0.14, 0.07], [-0.13, 0.15, 0.07], [0.13, 0.15, 0.1]] as const) {
      const ringM = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 8, 28), mat("#4a4a4f", 0.4));
      ringM.rotation.x = Math.PI / 2;
      ringM.position.set(5.64 + dx, 0.945, 3.35 + dz);
      run.add(ringM);
    }
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.088, 0.17, 20), mat("#c9ccd2", 0.25, 0.9));
    kettle.position.set(5.52, 1.03, 3.2); kettle.castShadow = true; run.add(kettle);
    const kHandle = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.011, 8, 20, Math.PI), mat("#26262a", 0.5));
    kHandle.position.set(5.52, 1.11, 3.2); run.add(kHandle);
    const kSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.09, 10), mat("#c9ccd2", 0.25, 0.9));
    kSpout.position.set(5.44, 1.08, 3.2); kSpout.rotation.z = 0.7; run.add(kSpout);
    // sink + faucet
    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.64), mat("#7d848d", 0.32, 0.85));
    sink.position.set(5.64, 0.845, 1.75); run.add(sink);
    const faucet = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 10, 24, Math.PI), mat("#b08a4f", 0.25, 0.95));
    faucet.position.set(5.82, 1.08, 1.75); faucet.rotation.y = Math.PI / 2; run.add(faucet);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.3, 10), mat("#b08a4f", 0.25, 0.95));
    spout.position.set(5.82, 0.98, 1.75); run.add(spout);
    // fridge
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.92, 0.85), mat("#d8dade", 0.32, 0.65));
    fridge.position.set(5.6, 0.96, -0.02); fridge.castShadow = fridge.receiveShadow = true; run.add(fridge);
    const fLine = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.7, 0.015), mat("#9aa0a8", 0.4, 0.6));
    fLine.position.set(5.23, 0.98, -0.02); run.add(fLine);
    // counter props
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.3), mat("#c9a87c", 0.7));
    board.position.set(5.86, 1.13, 2.6); board.rotation.z = 0.16; run.add(board);
    const board2 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.34, 0.24), mat("#a8825a", 0.7));
    board2.position.set(5.88, 1.09, 2.86); board2.rotation.z = 0.2; run.add(board2);
    // subway-tile backsplash
    const tileTex = canvasTex(512, (c, sz) => {
      c.fillStyle = "#cfc9bc"; c.fillRect(0, 0, sz, sz);
      const tw = 128, th = 64;
      let sd = 7; const r2 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
      for (let row = 0; row < sz / th; row++) {
        const off = row % 2 ? -tw / 2 : 0;
        for (let col = -1; col < sz / tw + 1; col++) {
          const v = 226 + Math.floor(r2() * 18);
          c.fillStyle = `rgb(${v},${v - 4},${v - 14})`;
          c.fillRect(off + col * tw + 2, row * th + 2, tw - 4, th - 4);
          c.fillStyle = "rgba(255,255,255,.35)";
          c.fillRect(off + col * tw + 2, row * th + 2, tw - 4, 5);
        }
      }
    }, 5, 1.1);
    this.splashMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.2, envMapIntensity: 0.85 });
    const splash = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 0.82), this.splashMat);
    splash.rotation.y = -Math.PI / 2;
    splash.position.set(5.965, 1.34, 2.3);
    splash.receiveShadow = true;
    run.add(splash);
    // oven front under the hob + hanging towel
    const oven = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.56, 0.58), mat("#1e1e21", 0.18, 0.4));
    oven.position.set(5.335, 0.42, 3.35); run.add(oven);
    const ovenGlass = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.4, 0.46), mat("#2c3138", 0.08, 0.6));
    ovenGlass.position.set(5.322, 0.4, 3.35); run.add(ovenGlass);
    const ovenBar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.52, 12), mat("#b9bcc2", 0.28, 0.9));
    ovenBar.rotation.x = Math.PI / 2;
    ovenBar.position.set(5.29, 0.74, 3.35); run.add(ovenBar);
    const towelGeo = new THREE.PlaneGeometry(0.2, 0.42, 10, 8);
    const tp = towelGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) tp.setZ(i, Math.sin(tp.getX(i) * 26) * 0.012);
    towelGeo.computeVertexNormals();
    const towel = new THREE.Mesh(towelGeo, new THREE.MeshStandardMaterial({ color: "#e6ddcb", roughness: 0.96, side: THREE.DoubleSide }));
    towel.rotation.y = -Math.PI / 2;
    towel.position.set(5.285, 0.52, 3.22);
    towel.castShadow = true;
    run.add(towel);
    // espresso machine, jars, utensil crock, fruit
    const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.3), mat("#333338", 0.35, 0.6));
    espresso.position.set(5.72, 1.11, 0.72); espresso.castShadow = true; run.add(espresso);
    const drip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.16), mat("#b9bcc2", 0.3, 0.85));
    drip.position.set(5.53, 1.06, 0.72); run.add(drip);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.055, 16), mat("#f4f1ea", 0.3));
    cup.position.set(5.52, 0.955, 0.72); run.add(cup);
    for (let i = 0; i < 3; i++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.17 + i * 0.035, 18),
        new THREE.MeshPhysicalMaterial({ color: ["#d9c9a8", "#b98d5e", "#8a6a4a"][i], roughness: 0.35, transparent: true, opacity: 0.88 }));
      jar.position.set(5.8, 1.01 + i * 0.017, 1.18 + i * 0.16);
      jar.castShadow = true;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.022, 18), mat("#7a5c3e", 0.6));
      lid.position.set(5.8, 1.105 + i * 0.035, 1.18 + i * 0.16);
      run.add(jar, lid);
    }
    const crock = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.062, 0.15, 18), mat("#43584c", 0.5));
    crock.position.set(5.78, 1.0, 3.78); crock.castShadow = true; run.add(crock);
    for (let i = 0; i < 4; i++) {
      const spoon = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.3, 8), mat("#a8825a", 0.65));
      spoon.position.set(5.78 + (i - 1.5) * 0.022, 1.16, 3.78 + (i % 2) * 0.03);
      spoon.rotation.z = (i - 1.5) * 0.14;
      run.add(spoon);
    }
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.08, 0.07, 24), mat("#e8e2d4", 0.35));
    bowl.position.set(5.62, 0.965, 2.15); bowl.castShadow = true; run.add(bowl);
    for (let i = 0; i < 5; i++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 10), mat(i % 2 ? "#d98e4a" : "#b5452f", 0.55));
      fruit.position.set(5.62 + Math.cos(i * 2.4) * 0.065, 1.02, 2.15 + Math.sin(i * 2.4) * 0.065);
      run.add(fruit);
    }
    g.add(run);

    // uppers + hood (full-height mode only, so they never float in dollhouse)
    const up = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.95, 2.5), cabMat(0.06));
    upper.position.set(5.79, 2.18, 1.85); upper.castShadow = true; up.add(upper);
    for (let i = 0; i < 4; i++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.88, 0.56), cabMat(i % 2 ? 0.075 : 0.03));
      d.position.set(5.585, 2.18, 0.92 + i * 0.62); d.castShadow = true; up.add(d);
      const inset = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.66, 0.4), cabMat(0.0));
      inset.position.set(5.57, 2.18, 0.92 + i * 0.62); up.add(inset);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), mat("#b08a4f", 0.28, 0.92));
      knob.position.set(5.555, 1.82, 0.92 + i * 0.62); up.add(knob);
    }
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 2.56), cabMat(0.09));
    crown.position.set(5.78, 2.69, 1.85); up.add(crown);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.75), mat("#26262a", 0.35, 0.5));
    hood.position.set(5.68, 1.86, 3.35); up.add(hood);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.0, 0.4), mat("#3a3a3e", 0.4, 0.5));
    chimney.position.set(5.78, 2.4, 3.35); up.add(chimney);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 2.4),
      new THREE.MeshStandardMaterial({ color: "#fff3da", emissive: "#ffc98a", emissiveIntensity: 0 }));
    strip.name = "lamp-bulb";
    strip.position.set(5.62, 1.69, 1.85); up.add(strip);
    this.uppers = up;
    g.add(up);
    this.scene.add(g);
  }

  private pendant(x: number, z: number, drop = 0.95) {
    const g = new THREE.Group();
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, drop, 8), mat("#26262a", 0.6));
    cord.position.set(x, H - drop / 2, z);
    g.add(cord);
    const shadeM = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.155, 0.2, 28, 1, true),
      new THREE.MeshStandardMaterial({ color: "#26262a", roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide, emissive: "#ffb46b", emissiveIntensity: 0 }),
    );
    shadeM.name = "lamp-shade";
    shadeM.position.set(x, H - drop, z);
    shadeM.castShadow = true;
    g.add(shadeM);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#fff3da", emissive: "#ffc98a", emissiveIntensity: 0 }));
    bulb.name = "lamp-bulb";
    bulb.position.set(x, H - drop - 0.07, z);
    g.add(bulb);
    this.scene.add(g);
    return new THREE.Vector3(x, H - drop - 0.1, z);
  }

  private pendantLights: THREE.Vector3[] = [];
  private lampMats: THREE.MeshStandardMaterial[] = [];

  private collectLampMats() {
    const mats = new Set<THREE.MeshStandardMaterial>();
    this.scene.traverse((o) => {
      if (o.name === "lamp-shade" || o.name === "lamp-bulb") {
        mats.add((o as THREE.Mesh).material as THREE.MeshStandardMaterial);
      }
    });
    this.lampMats = [...mats];
  }
  private buildPendants() {
    this.pendantLights.push(this.pendant(0.95, 2.35, 1.0));
    this.pendantLights.push(this.pendant(4.25, 1.65, 0.9));
    this.pendantLights.push(this.pendant(4.25, 2.95, 0.9));
  }

  private buildDecor() {
    // abstract art: living north wall + bedroom south wall + dining south wall
    const art = (x: number, y: number, z: number, ry: number, w: number, h: number, tex: THREE.Texture, parent: THREE.Group = this.scene as unknown as THREE.Group) => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.07, h + 0.07, 0.04), mat("#3a332a", 0.5));
      frame.castShadow = true;
      const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      canvas.position.z = 0.025;
      g.add(frame, canvas);
      g.position.set(x, y, z);
      g.rotation.y = ry;
      parent.add(g);
      this.artGroups.push({ group: g, w });
      return g;
    };
    art(-1.35, 1.58, -4.38, 0, 1.15, 0.86, artTexture("#6d7f63", "#9aa88f", "#3c4a3a"));
    art(3.7, 1.6, -0.31, 0, 1.5, 0.95, artTexture("#5b7186", "#a8b6c4", "#31435c"), this.fullWalls);
    // curtains: folded drapes on rods + translucent sheers over the glass
    const curtain = (x: number, z: number, ry: number, parent: THREE.Object3D = this.scene) => {
      const geo = new THREE.PlaneGeometry(0.58, 2.66, 36, 6);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i);
        const gather = 1 - (py + 1.33) / 2.66 * 0.35; // fuller at the hem
        pos.setZ(i, Math.sin(px * 30) * 0.05 * gather + Math.sin(px * 11 + 1.3) * 0.02);
      }
      geo.computeVertexNormals();
      const curtainMat = new THREE.MeshStandardMaterial({ color: "#ded2bd", roughness: 0.97, side: THREE.DoubleSide });
      this.curtainMats.push(curtainMat);
      const m = new THREE.Mesh(geo, curtainMat);
      m.position.set(x, 1.37, z);
      m.rotation.y = ry;
      m.castShadow = true; m.receiveShadow = true;
      parent.add(m);
    };
    const sheer = (x: number, z: number, w: number, ry: number, parent: THREE.Object3D = this.scene) => {
      const geo = new THREE.PlaneGeometry(w, 2.52, 40, 1);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 16) * 0.03);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: "#f6f2e8", roughness: 0.95, transparent: true, opacity: 0.34,
        side: THREE.DoubleSide, depthWrite: false,
      }));
      m.position.set(x, 1.34, z);
      m.rotation.y = ry;
      m.renderOrder = 4;
      parent.add(m);
    };
    const rod = (x: number, z: number, len: number, ry: number, parent: THREE.Object3D = this.scene) => {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, len, 12), mat("#4a4238", 0.35, 0.8));
      bar.rotation.z = Math.PI / 2;
      g.add(bar);
      for (const sx of [-1, 1]) {
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10), mat("#4a4238", 0.35, 0.8));
        finial.position.x = sx * (len / 2 + 0.02);
        g.add(finial);
      }
      g.position.set(x, 2.74, z);
      g.rotation.y = ry;
      parent.add(g);
    };
    curtain(-4.98, -4.28, 0); curtain(-1.82, -4.28, 0);
    sheer(-3.4, -4.34, 2.5, 0); rod(-3.4, -4.26, 3.7, 0);
    curtain(2.5, -4.28, 0); curtain(4.9, -4.28, 0);
    sheer(3.7, -4.34, 2.1, 0); rod(3.7, -4.26, 3.3, 0);
    curtain(-5.28, 4.28, 0, this.fullWalls); curtain(-1.92, 4.28, 0, this.fullWalls);
    sheer(-3.6, 4.34, 2.7, 0, this.fullWalls); rod(-3.6, 4.26, 3.9, 0, this.fullWalls);
    // skirting on back walls
    const skirt = (w: number, x: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, 0.025), mat("#fbf8f1", 0.7));
      m.position.set(x, 0.055, z); m.rotation.y = ry;
      this.scene.add(m);
    };
    skirt(W, 0, -4.4, 0);
    skirt(D, -5.9, 0, Math.PI / 2);
    // soft ambient-occlusion gradient where walls meet the floor
    const aoCv = document.createElement("canvas");
    aoCv.width = 4; aoCv.height = 128;
    const aoCtx = aoCv.getContext("2d")!;
    const aoGrad = aoCtx.createLinearGradient(0, 0, 0, 128);
    aoGrad.addColorStop(0, "rgba(38,30,22,0)");
    aoGrad.addColorStop(1, "rgba(38,30,22,0.34)");
    aoCtx.fillStyle = aoGrad; aoCtx.fillRect(0, 0, 4, 128);
    const aoTex = new THREE.CanvasTexture(aoCv);
    const aoStrip = (w: number, x: number, z: number, ry: number, parent: THREE.Object3D = this.scene) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.55),
        new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false }));
      m.position.set(x, 0.275, z);
      m.rotation.y = ry;
      m.renderOrder = 1;
      parent.add(m);
    };
    aoStrip(W, 0, -4.41, 0);
    aoStrip(D, -5.91, 0, Math.PI / 2);
    aoStrip(W, 0, 4.41, Math.PI, this.fullWalls);
    aoStrip(D, 5.91, 0, -Math.PI / 2, this.fullWalls);
  }

  /* --------------------- architectural joinery detail --------------------- */

  private buildArchitecturalDetails() {
    const trimMat = mat("#fbf8f1", 0.62);
    const shadowMat = mat("#d8cfbd", 0.8);
    const box = (parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material = trimMat, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      m.position.set(x, y, z); m.rotation.y = ry;
      m.castShadow = true; m.receiveShadow = true;
      parent.add(m); return m;
    };
    // skirting + crown on the always-present north/west walls
    box(this.scene, W, 0.12, 0.028, 0, 0.06, -4.4);
    box(this.scene, D, 0.12, 0.028, -5.9, 0.06, 0, trimMat, Math.PI / 2);
    box(this.scene, W, 0.09, 0.05, 0, H - 0.055, -4.39, shadowMat);
    box(this.scene, D, 0.09, 0.05, -5.89, H - 0.055, 0, shadowMat, Math.PI / 2);
    // skirting + crown on full-height south/east/interior walls
    box(this.fullWalls, W, 0.12, 0.028, 0, 0.06, 4.4);
    box(this.fullWalls, D, 0.12, 0.028, 5.9, 0.06, 0, trimMat, Math.PI / 2);
    box(this.fullWalls, W, 0.09, 0.05, 0, H - 0.055, 4.39, shadowMat);
    box(this.fullWalls, D, 0.09, 0.05, 5.89, H - 0.055, 0, shadowMat, Math.PI / 2);
    box(this.fullWalls, 4.6, 0.12, 0.028, 3.7, 0.06, -0.31);
    box(this.fullWalls, 2.7, 0.12, 0.028, 1.31, 0.06, -3.1, trimMat, Math.PI / 2);
    // ceiling beams give the eye a scale reference overhead
    const beamMat = mat("#e9e0cf", 0.78);
    for (const bx of [-4.2, -1.4, 1.4, 4.2]) box(this.ceiling, 0.16, 0.14, D - 0.2, bx, H - 0.07, 0, beamMat);
    // deep window sills + reveals (the wall thickness a photo would show)
    const sill = (parent: THREE.Object3D, w: number, x: number, y: number, z: number, ry = 0) => {
      box(parent, w + 0.12, 0.035, 0.24, x, y, z, trimMat, ry);
    };
    sill(this.scene, 2.7, -3.4, 0.7, -4.42);
    sill(this.scene, 2.3, 3.7, 0.7, -4.42);
    sill(this.scene, 2.0, -5.92, 0.7, -2.3, Math.PI / 2);
    sill(this.scene, 2.1, -5.92, 0.7, 2.7, Math.PI / 2);
    sill(this.fullWalls, 2.3, 1.1, 0.7, 4.42);
    sill(this.fullWalls, 1.9, 4.55, 0.7, 4.42);
    sill(this.fullWalls, 1.9, 5.92, 0.7, -2.6, Math.PI / 2);
    // door architraves
    const architrave = (x: number, z: number, ry: number) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      box(g, 0.09, 2.14, 0.03, -0.5, 1.07, 0);
      box(g, 0.09, 2.14, 0.03, 0.5, 1.07, 0);
      box(g, 1.09, 0.09, 0.03, 0, 2.16, 0);
      this.fullWalls.add(g);
    };
    architrave(1.4, -1.27, Math.PI / 2);
    architrave(-0.05, -1.8, 0);
    // wall panel moulding, living north + bedroom south
    const panel = (parent: THREE.Object3D, cx: number, cy: number, cz: number, w: number, h: number, ry = 0) => {
      const g = new THREE.Group(); g.position.set(cx, cy, cz); g.rotation.y = ry;
      const t = 0.028, d = 0.018;
      box(g, w, t, d, 0, h / 2, 0, shadowMat);
      box(g, w, t, d, 0, -h / 2, 0, shadowMat);
      box(g, t, h, d, -w / 2, 0, 0, shadowMat);
      box(g, t, h, d, w / 2, 0, 0, shadowMat);
      parent.add(g);
    };
    panel(this.scene, -1.35, 1.55, -4.4, 1.7, 1.9);
    panel(this.scene, 0.95, 1.55, -4.4, 1.5, 1.9);
    panel(this.fullWalls, 3.7, 1.55, -0.31, 2.5, 1.9);
    panel(this.fullWalls, -2.6, 1.55, 4.4, 1.9, 1.9);
    // radiators under the north windows
    const radiator = (x: number, z: number, ry: number) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      const radMat = mat("#eef0ee", 0.42, 0.25);
      for (let i = 0; i < 14; i++) box(g, 0.085, 0.52, 0.09, -0.72 + i * 0.11, 0.38, 0, radMat);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.3, 10), mat("#b9bcc2", 0.3, 0.9));
      pipe.position.set(0.82, 0.16, 0); g.add(pipe);
      this.scene.add(g);
    };
    radiator(-3.4, -4.3, 0);
    radiator(3.7, -4.3, 0);
    // switches, sockets, vents — small scale cues the eye reads as "real room"
    const plate = (parent: THREE.Object3D, x: number, y: number, z: number, ry = 0) => {
      box(parent, 0.09, 0.09, 0.012, x, y, z, mat("#f4f1ea", 0.5), ry);
      box(parent, 0.028, 0.028, 0.006, x, y, z + (ry === 0 ? 0.009 : 0), mat("#cfc9ba", 0.6), ry);
    };
    plate(this.scene, -0.4, 1.18, -4.4);
    plate(this.scene, -5.9, 1.18, 0.4, Math.PI / 2);
    plate(this.fullWalls, 2.45, 1.18, 4.4);
    plate(this.fullWalls, 1.31, 1.18, -1.15, Math.PI / 2);
    plate(this.scene, -1.9, 0.32, -4.4);
    plate(this.fullWalls, 5.9, 0.32, 0.9, Math.PI / 2);
    for (const [vx, vz, ry] of [[-5.2, -4.4, 0], [5.2, -4.4, 0]] as const) {
      for (let i = 0; i < 4; i++) box(this.scene, 0.34, 0.018, 0.012, vx, 2.62 + i * 0.045, vz, shadowMat, ry);
    }
    this.scene.add(this.decorProps);
    this.rebuildDecorProps();
  }

  private rebuildDecorProps() {
    this.decorProps.clear();
    const clock = this.assets.cloneModel("wall-clock", { width: 0.42 }, "#ffffff", "fabric", "keep");
    if (clock) {
      clock.position.set(1.1, 1.78, 4.36);
      clock.rotation.y = Math.PI;
      this.decorProps.add(clock);
    }
    const tall = this.assets.cloneModel("potted-plant-tall", { height: 1.28 }, "#a9603f", "fabric", "accent");
    if (tall) { tall.position.set(-5.35, 0, 3.7); this.decorProps.add(tall); }
    this.wake();
  }

  private rebuildLandscapeProps() {
    this.landscapeProps.clear();
    const add = (child: THREE.Group | null, x: number, y: number, z: number, ry = 0) => {
      if (!child) return;
      child.position.set(x, y, z);
      child.rotation.y = ry;
      this.landscapeProps.add(child);
    };
    // scanned garden trees (simplified from 2.06M tris) instead of leaf-card blobs
    const trees: [number, number, number, number][] = [
      [-9.6, -3.6, 6.3, 0.4], [-9.2, 6.2, 5.5, 2.1], [9.6, -6.6, 6.7, 1.2],
      [10.2, 3.6, 5.7, 3.4], [-7.2, -10.2, 6.1, 5.0], [8.2, -10.6, 6.9, 2.8],
    ];
    const lite = this.softwareGL; // fewer heavy foliage clones where rendering is CPU-bound
    trees.forEach(([x, z, h, ry], i) => {
      if (lite && i % 2 === 1) return;
      add(this.assets.cloneModel("garden-tree", { height: h }, "#ffffff", "fabric", "keep"), x, -0.26, z, ry);
    });
    // clipped hedge rows from scanned shrubs
    const hedgeRow = (x0: number, z0: number, x1: number, z1: number, n0: number) => {
      const n = lite ? Math.max(2, Math.ceil(n0 / 2)) : n0;
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : i / (n - 1);
        add(this.assets.cloneModel("shrub", { width: 1.25 }, "#ffffff", "fabric", "keep"),
          x0 + (x1 - x0) * t, -0.26, z0 + (z1 - z0) * t, i * 1.37);
      }
    };
    hedgeRow(-12.4, 7.4, -9.2, 7.4, 3);
    hedgeRow(9.2, 7.4, 12.4, 7.4, 3);
    hedgeRow(-4.5, -9.4, 4.5, -9.4, 5);
    hedgeRow(-9, -4.5, -9, 0.5, 3);
    hedgeRow(9.4, -5, 9.4, 0, 3);
    // ferns in terrace planters + beds, grass tufts along path and walls
    for (const x of [-5.7, -0.1])
      add(this.assets.cloneModel("fern", { width: 0.95 }, "#ffffff", "fabric", "keep"), x, 0.4, 6.35, x);
    const fernSpots: [number, number][] = [[-6.5, -3.4], [-6.5, 0.8], [0.4, 5.05], [4.4, 5.05], [6.5, -1.4], [6.5, 2.2]];
    fernSpots.forEach(([x, z], i) =>
      add(this.assets.cloneModel("fern", { width: 0.85 }, "#ffffff", "fabric", "keep"), x, -0.18, z, i * 1.9));
    const grassSpots: [number, number][] = [[1.9, 7.2], [3.95, 8.4], [1.9, 10.6], [-6.8, 5.2], [6.9, 5.4], [-3.2, -5.6], [3.4, -5.6], [-7.6, -1.5]];
    if (!lite) grassSpots.forEach(([x, z], i) =>
      add(this.assets.cloneModel("grass-tuft", { width: 0.9 }, "#ffffff", "fabric", "keep"), x, -0.26, z, i * 2.3));
    this.wake();
  }

  private buildSky() {
    // gradient sky dome — a flat background colour is the #1 "CG render" tell
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color("#8fb6d9") },
        horizon: { value: new THREE.Color("#f2cf9e") },
        ground: { value: new THREE.Color("#8a7a5f") },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 horizon; uniform vec3 ground;
        void main(){ float h = normalize(vP).y;
          vec3 col = h > 0.0 ? mix(horizon, top, pow(min(h*1.6,1.0), 0.72)) : mix(horizon, ground, min(-h*2.4,1.0));
          gl_FragColor = vec4(col, 1.0); }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 18), this.skyMat);
    sky.renderOrder = -10;
    this.skyDome = sky;
    this.scene.add(sky);
    // sun glow sprite
    const cv = document.createElement("canvas");
    cv.width = cv.height = 256;
    const c = cv.getContext("2d")!;
    const g = c.createRadialGradient(128, 128, 4, 128, 128, 126);
    g.addColorStop(0, "rgba(255,244,214,1)");
    g.addColorStop(0.16, "rgba(255,214,150,.85)");
    g.addColorStop(0.45, "rgba(255,180,107,.28)");
    g.addColorStop(1, "rgba(255,180,107,0)");
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(cv);
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    this.sunSprite.scale.setScalar(20);
    this.scene.add(this.sunSprite);
  }

  private buildLandscape() {
    this.scene.add(this.landscapeProps);
    this.rebuildLandscapeProps();
    let seed = 97;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

    // muted, finely-grained lawn running to the horizon (fog melts the edge)
    const grassTex = canvasTex(512, (c, sz) => {
      c.fillStyle = "#68775a"; c.fillRect(0, 0, sz, sz);
      let sd = 71; const r2 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
      for (let i = 0; i < 300; i++) {
        c.fillStyle = ["rgba(84,102,66,.16)", "rgba(122,138,94,.14)", "rgba(70,88,56,.16)", "rgba(140,146,104,.10)"][i % 4]!;
        c.beginPath(); c.ellipse(r2() * sz, r2() * sz, 16 + r2() * 64, 9 + r2() * 32, r2() * 3, 0, 7); c.fill();
      }
      for (let i = 0; i < 14000; i++) {
        c.strokeStyle = r2() < 0.5 ? "rgba(58,76,46,.45)" : "rgba(138,152,106,.4)";
        const x = r2() * sz, y = r2() * sz;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r2() - 0.5) * 2.4, y - 1.6 - r2() * 3.2); c.stroke();
      }
    }, 40);
    this.groundMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, bumpMap: grassTex, bumpScale: 0.03 });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(96, 56), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.26;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // terrace deck: individual boards with gaps, weathered grey-brown
    const deck = new THREE.Group();
    const deckBoardMat = new THREE.MeshStandardMaterial({ color: "#8a7358", roughness: 0.88 });
    this.deckMats.push(deckBoardMat);
    for (let i = 0; i < 15; i++) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.05, 0.125), deckBoardMat);
      board.position.set(-2.8, -0.045, 4.72 + i * 0.14);
      board.castShadow = board.receiveShadow = true;
      deck.add(board);
    }
    this.scene.add(deck);

    // entrance path, pavement and street (exterior view foreground)
    const pathMat = new THREE.MeshStandardMaterial({ color: "#b8ab94", roughness: 0.95 });
    this.pavingMats.push(pathMat);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 8.6), pathMat);
    path.rotation.x = -Math.PI / 2;
    path.position.set(2.92, -0.2, 9.4);
    path.receiveShadow = true;
    this.scene.add(path);
    const pavement = new THREE.Mesh(new THREE.PlaneGeometry(46, 1.7), pathMat);
    pavement.rotation.x = -Math.PI / 2;
    pavement.position.set(0, -0.19, 13.85);
    pavement.receiveShadow = true;
    this.scene.add(pavement);
    const roadMat = new THREE.MeshStandardMaterial({ color: "#4a4a4d", roughness: 0.94 });
    this.roadMat = roadMat;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(46, 4.8), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.21, 17.1);
    road.receiveShadow = true;
    this.scene.add(road);
    for (let i = -8; i <= 8; i++) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.012, 0.13), mat("#e8e2d2", 0.8));
      dash.position.set(i * 2.6, -0.19, 17.1);
      this.scene.add(dash);
    }

    // Foliage as alpha leaf-cards: hundreds of individual leaves per card,
    // crossed in threes. This is what replaces the old green spheres.
    const leafTex = (() => {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 256;
      const c = cv.getContext("2d")!;
      let sd = 43; const r2 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
      const greens = ["#425c3a", "#4f6d45", "#5d7f52", "#6d8f5e", "#38502f", "#7a9a68"];
      for (let i = 0; i < 340; i++) {
        const a = r2() * Math.PI * 2;
        const dist = Math.pow(r2(), 0.55) * 108;
        const x = 128 + Math.cos(a) * dist, y = 128 + Math.sin(a) * dist * 0.92;
        const len = 13 + r2() * 17, wid = len * (0.36 + r2() * 0.16);
        const rot = r2() * Math.PI;
        c.save();
        c.translate(x, y); c.rotate(rot);
        c.fillStyle = greens[Math.floor(r2() * greens.length)]!;
        c.beginPath();
        c.moveTo(-len / 2, 0);
        c.quadraticCurveTo(0, -wid, len / 2, 0);
        c.quadraticCurveTo(0, wid, -len / 2, 0);
        c.fill();
        c.strokeStyle = "rgba(28,42,24,.5)"; c.lineWidth = 1;
        c.beginPath(); c.moveTo(-len / 2, 0); c.lineTo(len / 2, 0); c.stroke();
        c.restore();
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    })();

    type Card = { m: THREE.Matrix4; tint: number };
    const cards: Card[] = [];
    const cluster = (x: number, y: number, z: number, r: number) => {
      if (this.softwareGL && rnd() < 0.45) return;
      for (let k = 0; k < 3; k++) {
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler((rnd() - 0.5) * 0.55, (k / 3) * Math.PI + rnd() * 0.5, (rnd() - 0.5) * 0.4));
        cards.push({
          m: new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z), q,
            new THREE.Vector3(r * 2, r * 1.7, 1)),
          tint: 0.82 + rnd() * 0.36,
        });
      }
    };

    // Distant backdrop canopy only, beyond the fence — near foliage is the
    // scanned garden-tree / shrub / fern / grass models in landscapeProps.
    const backdrop = (x: number, z: number, sc: number) => {
      for (let i = 0; i < 16; i++)
        cluster(x + (rnd() - 0.5) * 3.2 * sc, (3.4 + rnd() * 1.6) * sc, z + (rnd() - 0.5) * 2.4 * sc, (0.55 + rnd() * 0.4) * sc);
    };
    backdrop(14, -1, 1.15); backdrop(-14, 1, 1.3); backdrop(9, 12.5, 1.1);
    backdrop(-10, 12.5, 1.35); backdrop(2, -16, 1.6); backdrop(-13, 15, 1.4);
    backdrop(16, -9, 1.4); backdrop(-16, -8, 1.25);

    // planter boxes on the terrace with leafy planting
    for (const x of [-5.7, -0.1]) {
      const planter = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.44, 0.46), mat("#7d5a44", 0.9));
      planter.position.set(x, 0.2, 6.35);
      planter.castShadow = planter.receiveShadow = true;
      const soil = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.04, 0.38), mat("#3d2f22", 1));
      soil.position.set(x, 0.43, 6.35);
      this.scene.add(planter, soil);
    }

    // planting beds against the walls: leafy mounds, no coloured balls
    const bed = (x: number, z: number, len: number, ry: number) => {
      const soil = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.66), mat("#43331f", 1));
      soil.position.set(x, -0.18, z);
      soil.rotation.y = ry;
      soil.receiveShadow = true;
      this.scene.add(soil);
    };
    bed(-6.5, -1, 6.5, Math.PI / 2);
    bed(2.2, 5.05, 6.5, 0);
    bed(6.5, 0.5, 5.5, Math.PI / 2);

    // horizontal-slat garden fence far behind the hedges
    const fence = (x: number, z: number, len: number, ry: number) => {
      const g = new THREE.Group();
      for (let i = 0; i < 7; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.035),
          mat(i % 2 ? "#93836c" : "#87765f", 0.92));
        slat.position.y = 0.25 + i * 0.21;
        slat.castShadow = slat.receiveShadow = true;
        g.add(slat);
      }
      for (let i = 0; i <= Math.floor(len / 2.4); i++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.75, 0.09), mat("#6d5f4c", 0.92));
        post.position.set(-len / 2 + i * 2.4, 0.85, -0.05);
        g.add(post);
      }
      g.position.set(x, -0.25, z);
      g.rotation.y = ry;
      this.scene.add(g);
    };
    fence(0, 19, 36, 0);
    fence(0, -17.5, 36, 0);
    fence(-19.5, 0, 36, Math.PI / 2);
    fence(19.5, 0, 36, Math.PI / 2);

    const inst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({
        map: leafTex, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.96,
      }),
      cards.length,
    );
    cards.forEach((card, i) => {
      inst.setMatrixAt(i, card.m);
      inst.setColorAt(i, new THREE.Color(card.tint, card.tint, card.tint * 0.96));
    });
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.scene.add(inst);
  }

  /* --------------------------- public API --------------------------- */

  setDesign(design: DesignState) {
    this.wake();
    this.design = design;
    this.applyWallTexture(design.wall, design.wallFinish ?? "plaster");
    const cab = design.cabinet ?? "#43584c";
    if (cab !== this.cabinetId) {
      this.cabinetId = cab;
      for (const { m, dl } of this.cabMats) m.color.set(shade(cab, dl));
    }
    this.applyFloorTexture(design.floor);
    if (design.mood !== this.currentMood) {
      this.currentMood = design.mood;
      this.applyHdri();
    }
    this.moodTarget = MOOD_CFG[design.mood];
    // diff items (real scanned models when loaded, procedural fallback until then)
    const seen = new Set<string>();
    for (const item of design.items) {
      seen.add(item.id);
      this.assets.ensureForKind(item.kind);
      const node = this.nodes.get(item.id);
      const finish = item.finish ?? "fabric";
      const scale = item.scale ?? 1;
      if (!node || node.kind !== item.kind || node.color !== item.color || node.finish !== finish) {
        if (node) this.itemsGroup.remove(node.group);
        const { group, real } = this.buildNode(item);
        this.itemsGroup.add(group);
        this.nodes.set(item.id, { group, kind: item.kind, color: item.color, finish, scale, real });
      }
      const n = this.nodes.get(item.id)!;
      n.scale = scale;
      n.group.scale.setScalar(scale);
      if (!this.drag || this.drag.id !== item.id) {
        n.group.position.set(item.x, 0, item.z);
        n.group.rotation.y = THREE.MathUtils.degToRad(item.rot);
      }
    }
    for (const [id, node] of this.nodes) {
      if (!seen.has(id)) {
        this.itemsGroup.remove(node.group);
        this.nodes.delete(id);
        if (this.selectedId === id) this.select(null, false);
      }
    }
    this.refreshLampLights();
    this.collectLampMats();
    this.updateRing();
  }

  private refreshLampLights() {
    const points: THREE.Vector3[] = [];
    if (this.design) {
      for (const item of this.design.items) {
        const node = this.nodes.get(item.id);
        const local = node?.group.userData.lightAt as THREE.Vector3 | undefined;
        if (local) {
          const p = local.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(item.rot));
          points.push(new THREE.Vector3(item.x + p.x, p.y, item.z + p.z));
        }
      }
    }
    points.push(...this.pendantLights);
    this.lampLights.forEach((pl, i) => {
      const p = points[i];
      if (p) pl.position.copy(p);
      pl.userData.active = !!p;
    });
  }

  select(id: string | null, notify = true) {
    this.wake();
    this.selectedId = id;
    this.updateRing();
    if (notify) this.cb.onSelect(id);
  }

  private updateRing() {
    const item = this.design?.items.find((i) => i.id === this.selectedId);
    if (!item || this.mode !== "design") { this.ring.visible = false; return; }
    const r = kindMeta(item.kind).radius + 0.16;
    this.ring.scale.set(r, r, 1);
    const node = this.nodes.get(item.id);
    const p = node ? node.group.position : new THREE.Vector3(item.x, 0, item.z);
    this.ring.position.set(p.x, 0.045, p.z);
    this.ring.visible = true;
  }

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.wake();
    this.mode = mode;
    this.controls.autoRotate = false;
    this.applyModeVisibility();
    this.updateRing();
    if (mode === "design") {
      this.controls.enabled = false;
      this.controls.minDistance = 2.6;
      this.controls.maxDistance = 30;
      this.controls.maxPolarAngle = 1.5;
      this.controls.enablePan = true;
      this.tweenCamera(this.designCamPos(), new THREE.Vector3(0, 0.35, 0), 1.5, () => {
        if (this.mode === "design") this.controls.enabled = true;
      });
    } else if (mode === "walk") {
      this.controls.enabled = false;
      this.walkPos.set(-5.25, 1.58, 1.35);
      this.yaw = 1.62; this.pitch = -0.1;
      const look = this.walkLookPoint();
      this.tweenCamera(this.walkPos.clone(), look, 1.5);
    } else if (mode === "exterior") {
      this.assets.ensureModel("outdoor-set");
      this.assets.ensureModel("planter");
      this.assets.ensureModel("street-lamp");
      this.assets.ensureModel("garden-tree");
      this.assets.ensureModel("shrub");
      this.assets.ensureModel("fern");
      this.assets.ensureModel("grass-tuft");
      this.assets.ensureModel("potted-plant-tall");
      this.controls.enabled = false;
      this.controls.minDistance = 5;
      this.controls.maxDistance = 36;
      this.controls.maxPolarAngle = 1.53;
      this.controls.enablePan = false;
      const street = this.exteriorView === "street";
      const pos = street ? new THREE.Vector3(8.4, 1.68, 14.6) : new THREE.Vector3(10.5, 8.8, 12.8);
      const target = new THREE.Vector3(0, 1.55, 0);
      this.tweenCamera(pos, target, 1.7, () => {
        if (this.mode === "exterior") {
          this.controls.target.copy(target);
          this.controls.enabled = true;
        }
      });
    } else {
      this.controls.enabled = false;
      this.tourT = 0;
      this.tourPlaying = true;
      this.lastTourIndex = -1;
    }
    this.applyHdri();
  }

  setExteriorView(view: ExteriorView) {
    this.exteriorView = view;
    if (this.mode !== "exterior") return;
    this.wake();
    this.controls.enabled = false;
    const pos = view === "street"
      ? new THREE.Vector3(8.4, 1.68, 14.6)
      : new THREE.Vector3(10.5, 8.8, 12.8);
    const target = new THREE.Vector3(0, 1.55, 0);
    this.tweenCamera(pos, target, 1.4, () => {
      if (this.mode === "exterior") {
        this.controls.target.copy(target);
        this.controls.enabled = true;
      }
    });
  }

  private applyModeVisibility() {
    const full = this.mode !== "design";
    this.fullWalls.visible = full;
    this.ceiling.visible = full;
    this.uppers.visible = full;
    this.shellGroup.visible = full;
    this.cutWalls.visible = !full;
    this.labels.visible = !full;
  }

  setMoveInput(f: number, s: number) { this.moveInput = { f, s }; this.wake(); }
  setTourPlaying(playing: boolean) { this.tourPlaying = playing; this.wake(); }
  restartTour() { this.tourT = 0; this.tourPlaying = true; this.lastTourIndex = -1; }

  screenshot(): string {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/png");
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.renderer.dispose();
    this.container.removeChild(this.renderer.domElement);
  }

  /* --------------------------- interaction --------------------------- */

  private resize = () => {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 66 : 50;
    this.camera.updateProjectionMatrix();
    this.wake();
  };

  private pickItem(e: PointerEvent): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.itemsGroup.children, true);
    const solid = hits.find((h) => {
      const id = h.object.userData.itemId as string | undefined;
      const item = this.design?.items.find((i) => i.id === id);
      return item && item.kind !== "rug";
    });
    const first = solid ?? hits[0];
    return (first?.object.userData.itemId as string | undefined) ?? null;
  }

  private floorPoint(e: PointerEvent): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, out) ? out : null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.wake();
    if (!this.interacted) { this.interacted = true; this.controls.autoRotate = false; }
    this.downPos = { x: e.clientX, y: e.clientY };
    if (this.mode === "walk") {
      this.lookDrag = { x: e.clientX, y: e.clientY };
      return;
    }
    if (this.mode !== "design") return; // exterior: OrbitControls owns the drag
    const id = this.pickItem(e);
    if (id) {
      const item = this.design?.items.find((i) => i.id === id);
      const p = this.floorPoint(e);
      if (item && p) {
        this.drag = { id, dx: item.x - p.x, dz: item.z - p.z, moved: false, startX: e.clientX, startY: e.clientY };
        this.controls.enabled = false;
        this.select(id);
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    this.wake();
    if (this.mode === "walk" && this.lookDrag) {
      const dx = e.clientX - this.lookDrag.x;
      const dy = e.clientY - this.lookDrag.y;
      this.lookDrag = { x: e.clientX, y: e.clientY };
      this.yaw -= dx * 0.0042;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0038, -1.15, 1.15);
      return;
    }
    if (!this.drag || this.mode !== "design") return;
    if (!this.drag.moved && Math.hypot(e.clientX - this.drag.startX, e.clientY - this.drag.startY) < 5) return;
    this.drag.moved = true;
    const p = this.floorPoint(e);
    const item = this.design?.items.find((i) => i.id === this.drag!.id);
    const node = this.nodes.get(this.drag.id);
    if (!p || !item || !node) return;
    const r = Math.min(kindMeta(item.kind).radius, 1.0);
    const x = THREE.MathUtils.clamp(Math.round((p.x + this.drag.dx) * 10) / 10, -W / 2 + r * 0.55, W / 2 - r * 0.55);
    const z = THREE.MathUtils.clamp(Math.round((p.z + this.drag.dz) * 10) / 10, -D / 2 + r * 0.55, D / 2 - r * 0.55);
    node.group.position.set(x, 0.02, z);
    this.updateRing();
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.mode === "walk") { this.lookDrag = null; return; }
    if (this.mode !== "design") return;
    if (this.drag) {
      const node = this.nodes.get(this.drag.id);
      if (this.drag.moved && node) {
        node.group.position.y = 0;
        this.cb.onItemMoved(this.drag.id, node.group.position.x, node.group.position.z);
      }
      this.drag = null;
      this.controls.enabled = true;
      return;
    }
    // tap on empty space deselects
    if (this.downPos && Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) < 6) {
      if (!this.pickItem(e)) this.select(null);
    }
    this.downPos = null;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    this.keys.add(e.key.toLowerCase());
    this.wake();
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); };

  /* --------------------------- camera + loop --------------------------- */

  private designCamPos(): THREE.Vector3 {
    // Low oblique, like standing on a ladder across the street — editing
    // stays easy without the miniature-dollhouse feel of a top-down view.
    const aspect = this.camera.aspect || 1;
    const scale = aspect < 0.8 ? 1.42 : aspect < 1.1 ? 1.18 : 1;
    return new THREE.Vector3(7.4 * scale, 4.1 * scale, 8.9 * scale);
  }

  private tweenCamera(toP: THREE.Vector3, toT: THREE.Vector3, dur: number, done?: () => void) {
    this.camTween = { fromP: this.camera.position.clone(), toP, fromT: this.lookTarget.clone(), toT, t: 0, dur, done };
  }

  private walkLookPoint() {
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    return this.walkPos.clone().add(dir);
  }

  private collide(pos: THREE.Vector3) {
    pos.x = THREE.MathUtils.clamp(pos.x, -W / 2 + 0.38, W / 2 - 0.38);
    pos.z = THREE.MathUtils.clamp(pos.z, -D / 2 + 0.38, D / 2 - 0.38);
    // interior walls + kitchen run as AABBs (door gaps are real gaps)
    const boxes: [number, number, number, number][] = [
      [1.31, -4.5, 1.49, -1.72], [1.31, -0.82, 1.49, -0.31],
      [1.31, -0.49, 6, -0.31],
      [-0.69, -4.5, -0.51, -1.71],
      [-0.69, -1.89, -0.48, -1.71], [0.38, -1.89, 1.49, -1.71],
      [5.3, -0.45, 6, 4.3],
    ];
    const r = 0.27;
    for (const [x1, z1, x2, z2] of boxes) {
      const cx = THREE.MathUtils.clamp(pos.x, x1, x2);
      const cz = THREE.MathUtils.clamp(pos.z, z1, z2);
      const dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 0.000001) {
        const d = Math.sqrt(d2);
        pos.x = cx + (dx / d) * r;
        pos.z = cz + (dz / d) * r;
      }
    }
  }

  private updateWalk(dt: number) {
    let f = this.moveInput.f, s = this.moveInput.s;
    if (this.keys.has("w") || this.keys.has("arrowup")) f += 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) f -= 1;
    if (this.keys.has("a") || this.keys.has("arrowleft")) s -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) s += 1;
    const len = Math.hypot(f, s);
    if (len > 0.01) {
      const speed = 2.1 * Math.min(1, len);
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      this.walkPos.x += ((sin * f + cos * s) / (len || 1)) * speed * dt;
      this.walkPos.z += ((cos * f - sin * s) / (len || 1)) * speed * dt;
      this.bobT += dt * 7.5;
      this.collide(this.walkPos);
    }
    const bob = len > 0.01 ? Math.sin(this.bobT) * 0.022 : 0;
    this.camera.position.set(this.walkPos.x, 1.58 + bob, this.walkPos.z);
    this.lookTarget.copy(this.walkLookPoint());
    this.lookTarget.y += bob;
    this.camera.lookAt(this.lookTarget);
  }

  private updateTour(dt: number) {
    const segDur = 5.2;
    const total = TOUR.length * segDur;
    if (this.tourPlaying) this.tourT = (this.tourT + dt) % total;
    const idx = Math.floor(this.tourT / segDur) % TOUR.length;
    const local = (this.tourT % segDur) / segDur;
    const cur = TOUR[idx]!;
    const next = TOUR[(idx + 1) % TOUR.length]!;
    // dwell on the stop, then glide to the next
    const glide = THREE.MathUtils.smoothstep(local, 0.52, 1.0);
    const eased = glide * glide * (3 - 2 * glide);
    const pos = new THREE.Vector3(...cur.pos).lerp(new THREE.Vector3(...next.pos), eased);
    const look = new THREE.Vector3(...cur.look).lerp(new THREE.Vector3(...next.look), eased);
    // gentle handheld drift while dwelling
    const t = performance.now() / 1000;
    pos.x += Math.sin(t * 0.35) * 0.05;
    pos.y += Math.sin(t * 0.5) * 0.03;
    this.camera.position.copy(pos);
    this.lookTarget.copy(look);
    this.camera.lookAt(look);
    if (idx !== this.lastTourIndex) {
      this.lastTourIndex = idx;
      this.cb.onTour({ index: idx, title: cur.title, caption: cur.caption, progress: this.tourT / total });
    }
  }

  private updateMood(dt: number) {
    const k = 1 - Math.exp(-dt * 2.2);
    const c = this.moodCur, t = this.moodTarget;
    const lerpColor = (cur: string, target: string) => {
      const a = new THREE.Color(cur), b = new THREE.Color(target);
      a.lerp(b, k);
      return `#${a.getHexString()}`;
    };
    c.sky = lerpColor(c.sky, t.sky);
    c.fog = lerpColor(c.fog, t.fog);
    c.sun = lerpColor(c.sun, t.sun);
    c.hemiSky = lerpColor(c.hemiSky, t.hemiSky);
    c.hemiGround = lerpColor(c.hemiGround, t.hemiGround);
    c.sunI += (t.sunI - c.sunI) * k;
    c.hemiI += (t.hemiI - c.hemiI) * k;
    c.lampI += (t.lampI - c.lampI) * k;
    c.emissive += (t.emissive - c.emissive) * k;
    c.exposure += (t.exposure - c.exposure) * k;
    c.bgI += (t.bgI - c.bgI) * k;
    c.envI += (t.envI - c.envI) * k;
    c.windowI += (t.windowI - c.windowI) * k;
    for (let i = 0; i < 3; i++) c.sunPos[i]! += (t.sunPos[i]! - c.sunPos[i]!) * k;

    if (this.scene.background instanceof THREE.Color) this.scene.background.set(c.sky);
    this.scene.backgroundIntensity = c.bgI;
    if (this.skyMat) {
      const top = new THREE.Color(c.sky).offsetHSL(0, 0.05, -0.13);
      (this.skyMat.uniforms.top!.value as THREE.Color).copy(top);
      (this.skyMat.uniforms.horizon!.value as THREE.Color).set(c.fog);
      (this.skyMat.uniforms.ground!.value as THREE.Color).set(c.hemiGround).offsetHSL(0, 0, -0.08);
    }
    if (this.sunSprite) {
      const dir = new THREE.Vector3(c.sunPos[0], c.sunPos[1], c.sunPos[2]).normalize();
      this.sunSprite.position.copy(dir.multiplyScalar(82));
      (this.sunSprite.material as THREE.SpriteMaterial).opacity = Math.min(0.75, c.sunI / 3.6);
      (this.sunSprite.material as THREE.SpriteMaterial).color.set(c.sun);
    }
    (this.scene.fog as THREE.Fog).color.set(c.fog);
    this.sun.color.set(c.sun);
    this.sun.intensity = c.sunI;
    this.sun.position.set(c.sunPos[0], c.sunPos[1], c.sunPos[2]);
    this.hemi.color.set(c.hemiSky);
    this.hemi.groundColor.set(c.hemiGround);
    this.hemi.intensity = c.hemiI;
    this.renderer.toneMappingExposure = c.exposure;
    this.scene.environmentIntensity = c.envI;
    for (const rl of this.windowLights) rl.intensity = c.windowI;
    for (const pl of this.lampLights) pl.intensity = pl.userData.active ? c.lampI * 13 : 0;
    for (const m of this.lampMats) m.emissiveIntensity = c.emissive;
    for (const m of this.glassMats) m.emissiveIntensity = c.lampI * 0.16;
  }

  private loop = () => {
    if (this.disposed) { this.loopRunning = false; return; }
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    // adaptive quality: on very slow GPUs/software renderers, drop the
    // shadow pass so interaction stays responsive
    this.frameCount++;
    this.frameTimeSum += rawDt;
    if (this.frameCount === 120 && this.frameTimeSum / 120 > 0.045 && this.sun.castShadow) {
      this.sun.castShadow = false;
    }
    try {
      this.updateMood(dt);
      if (this.camTween) {
        const tw = this.camTween;
        tw.t += dt / tw.dur;
        const e = tw.t >= 1 ? 1 : tw.t < 0.5 ? 4 * tw.t ** 3 : 1 - (-2 * tw.t + 2) ** 3 / 2;
        this.camera.position.lerpVectors(tw.fromP, tw.toP, e);
        this.lookTarget.lerpVectors(tw.fromT, tw.toT, e);
        this.camera.lookAt(this.lookTarget);
        this.controls.target.copy(this.lookTarget);
        if (tw.t >= 1) { this.camTween = null; tw.done?.(); }
      } else if (this.mode === "design" || this.mode === "exterior") {
        this.controls.update();
        this.lookTarget.copy(this.controls.target);
      } else if (this.mode === "walk") {
        this.updateWalk(dt);
      } else {
        this.updateTour(dt);
      }
      if (this.ring.visible) {
        const m = this.ring.material as THREE.MeshBasicMaterial;
        m.opacity = 0.65 + Math.sin(performance.now() / 280) * 0.25;
      }
      const moodMoving = Math.abs(this.moodCur.sunI - this.moodTarget.sunI) > 0.01
        || Math.abs(this.moodCur.lampI - this.moodTarget.lampI) > 0.01;
      const camMoving = this.camera.position.distanceToSquared(this.lastCamPos) > 4e-6
        || this.lookTarget.distanceToSquared(this.lastCamTarget) > 4e-6;
      const walkMoving = this.mode === "walk" && (this.keys.size > 0 || this.moveInput.f !== 0 || this.moveInput.s !== 0 || !!this.lookDrag);
      const active = this.dirty || !!this.camTween || walkMoving || (this.mode === "present" && this.tourPlaying) || moodMoving || camMoving || this.ring.visible;
      const throttled = this.softwareGL && performance.now() - this.lastRenderAt < 100;
      if (active && throttled) {
        this.raf = requestAnimationFrame(this.loop);
      } else if (active) {
        this.lastRenderAt = performance.now();
        if (this.composer) this.composer.render();
        else this.renderer.render(this.scene, this.camera);
        this.lastCamPos.copy(this.camera.position);
        this.lastCamTarget.copy(this.lookTarget);
        this.dirty = false;
        this.raf = requestAnimationFrame(this.loop);
      } else {
        this.loopRunning = false; // sleep until wake()
      }
    } catch (err) {
      console.error("engine frame error", err);
      this.loopRunning = false;
    }
  };
}
