// Real scanned 3D models + photographic PBR textures + HDRI lighting.
// Assets are from Poly Haven and ambientCG under CC0 1.0 (no attribution required;
// credited in-app anyway). Files are self-hosted in the artifact bundle,
// Meshopt-compressed, and lazy-loaded: the procedural fallback renders
// instantly and each real piece swaps in as it arrives.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { shade, type FinishId } from "./furniture";

import sofaUrl from "../assets/models/sofa-modern.glb";
import throwPillowsUrl from "../assets/models/throw-pillows.glb";
import barChairUrl from "../assets/models/bar-chair.glb";
import ceramicVaseUrl from "../assets/models/ceramic-vase.glb";
import wickerBasketUrl from "../assets/models/wicker-basket.glb";
import wineBottlesUrl from "../assets/models/wine-bottles.glb";
import woodenBowlUrl from "../assets/models/wooden-bowl.glb";
import wallClockUrl from "../assets/models/wall-clock.glb";
import fernUrl from "../assets/models/fern.glb";
import shrubUrl from "../assets/models/shrub.glb";
import grassTuftUrl from "../assets/models/grass-tuft.glb";
import gardenTreeUrl from "../assets/models/garden-tree.glb";
import pottedPlantTallUrl from "../assets/models/potted-plant-tall.glb";
import armchairUrl from "../assets/models/armchair.glb";
import coffeeTableUrl from "../assets/models/coffee-table.glb";
import cabinetUrl from "../assets/models/cabinet.glb";
import diningTableUrl from "../assets/models/dining-table.glb";
import diningChairUrl from "../assets/models/dining-chair.glb";
import nightstandUrl from "../assets/models/nightstand.glb";
import wardrobeUrl from "../assets/models/wardrobe.glb";
import bookshelfUrl from "../assets/models/bookshelf.glb";
import ottomanUrl from "../assets/models/ottoman.glb";
import plantUrl from "../assets/models/plant.glb";
import deskUrl from "../assets/models/desk.glb";
import deskChairUrl from "../assets/models/desk-chair.glb";
import dividerUrl from "../assets/models/divider.glb";
import consoleUrl from "../assets/models/console.glb";
import barCartUrl from "../assets/models/bar-cart.glb";
import benchUrl from "../assets/models/bench.glb";
import bedUrl from "../assets/models/bed.glb";
import sideTableUrl from "../assets/models/side-table.glb";
import outdoorSetUrl from "../assets/models/outdoor-set.glb";
import planterUrl from "../assets/models/planter.glb";
import streetLampUrl from "../assets/models/street-lamp.glb";
import pendantUrl from "../assets/models/pendant.glb";
import mirrorUrl from "../assets/models/mirror.glb";
import pictureUrl from "../assets/models/picture.glb";

import morningHdri from "../assets/hdri/morning.hdr";
import goldenHdri from "../assets/hdri/golden.hdr";
import nightHdri from "../assets/hdri/night.hdr";
import tvPhotoUrl from "../assets/textures/tv-photo.jpg";

const MODEL_URLS: Record<string, string> = {
  sofa: sofaUrl, armchair: armchairUrl, "coffee-table": coffeeTableUrl,
  cabinet: cabinetUrl, "dining-table": diningTableUrl, "dining-chair": diningChairUrl,
  nightstand: nightstandUrl, wardrobe: wardrobeUrl, bookshelf: bookshelfUrl,
  ottoman: ottomanUrl, plant: plantUrl, desk: deskUrl, "desk-chair": deskChairUrl,
  divider: dividerUrl, console: consoleUrl, "bar-cart": barCartUrl, bench: benchUrl,
  bed: bedUrl, "side-table": sideTableUrl, "outdoor-set": outdoorSetUrl,
  planter: planterUrl, "street-lamp": streetLampUrl, pendant: pendantUrl,
  mirror: mirrorUrl, picture: pictureUrl,
  "throw-pillows": throwPillowsUrl, "bar-chair": barChairUrl,
  "ceramic-vase": ceramicVaseUrl, "wicker-basket": wickerBasketUrl,
  "wine-bottles": wineBottlesUrl, "wooden-bowl": woodenBowlUrl,
  "wall-clock": wallClockUrl, fern: fernUrl, shrub: shrubUrl,
  "grass-tuft": grassTuftUrl, "garden-tree": gardenTreeUrl,
  "potted-plant-tall": pottedPlantTallUrl,
};

// Texture sets are imported lazily by name through a static map so the
// bundler emits every file while the browser only fetches what's asked for.
const TEXTURE_URLS: Record<string, { diff: string; nor: string; arm: string }> = {};
function texSet(name: string, diff: string, nor: string, arm: string) {
  TEXTURE_URLS[name] = { diff, nor, arm };
}
import woodFloorDiff from "../assets/textures/wood-floor-diff.jpg";
import woodFloorNor from "../assets/textures/wood-floor-nor.jpg";
import woodFloorArm from "../assets/textures/wood-floor-arm.jpg";
import herringboneDiff from "../assets/textures/herringbone-diff.jpg";
import herringboneNor from "../assets/textures/herringbone-nor.jpg";
import herringboneArm from "../assets/textures/herringbone-arm.jpg";
import marbleDiff from "../assets/textures/marble-diff.jpg";
import marbleNor from "../assets/textures/marble-nor.jpg";
import marbleArm from "../assets/textures/marble-arm.jpg";
import concreteDiff from "../assets/textures/concrete-diff.jpg";
import concreteNor from "../assets/textures/concrete-nor.jpg";
import concreteArm from "../assets/textures/concrete-arm.jpg";
import plasterDiff from "../assets/textures/plaster-diff.jpg";
import plasterNor from "../assets/textures/plaster-nor.jpg";
import plasterArm from "../assets/textures/plaster-arm.jpg";
import stoneDiff from "../assets/textures/stone-diff.jpg";
import stoneNor from "../assets/textures/stone-nor.jpg";
import stoneArm from "../assets/textures/stone-arm.jpg";
import linenDiff from "../assets/textures/linen-diff.jpg";
import linenNor from "../assets/textures/linen-nor.jpg";
import linenArm from "../assets/textures/linen-arm.jpg";
import boucleDiff from "../assets/textures/boucle-diff.jpg";
import boucleNor from "../assets/textures/boucle-nor.jpg";
import boucleArm from "../assets/textures/boucle-arm.jpg";
import velvetDiff from "../assets/textures/velvet-diff.jpg";
import velvetNor from "../assets/textures/velvet-nor.jpg";
import velvetArm from "../assets/textures/velvet-arm.jpg";
import leatherDiff from "../assets/textures/leather-diff.jpg";
import leatherNor from "../assets/textures/leather-nor.jpg";
import leatherArm from "../assets/textures/leather-arm.jpg";
import walnutDiff from "../assets/textures/walnut-diff.jpg";
import walnutNor from "../assets/textures/walnut-nor.jpg";
import walnutArm from "../assets/textures/walnut-arm.jpg";
import grassDiff from "../assets/textures/grass-diff.jpg";
import grassNor from "../assets/textures/grass-nor.jpg";
import grassArm from "../assets/textures/grass-arm.jpg";
import roofDiff from "../assets/textures/roof-diff.jpg";
import roofNor from "../assets/textures/roof-nor.jpg";
import roofArm from "../assets/textures/roof-arm.jpg";
import brickDiff from "../assets/textures/brick-diff.jpg";
import brickNor from "../assets/textures/brick-nor.jpg";
import brickArm from "../assets/textures/brick-arm.jpg";
import pavingDiff from "../assets/textures/paving-diff.jpg";
import pavingNor from "../assets/textures/paving-nor.jpg";
import pavingArm from "../assets/textures/paving-arm.jpg";
import deckDiff from "../assets/textures/deck-diff.jpg";
import deckNor from "../assets/textures/deck-nor.jpg";
import deckArm from "../assets/textures/deck-arm.jpg";
import tilesDiff from "../assets/textures/tiles-diff.jpg";
import tilesNor from "../assets/textures/tiles-nor.jpg";
import tilesArm from "../assets/textures/tiles-arm.jpg";
texSet("wood-floor", woodFloorDiff, woodFloorNor, woodFloorArm);
texSet("herringbone", herringboneDiff, herringboneNor, herringboneArm);
texSet("marble", marbleDiff, marbleNor, marbleArm);
texSet("concrete", concreteDiff, concreteNor, concreteArm);
texSet("plaster", plasterDiff, plasterNor, plasterArm);
texSet("stone", stoneDiff, stoneNor, stoneArm);
texSet("linen", linenDiff, linenNor, linenArm);
texSet("boucle", boucleDiff, boucleNor, boucleArm);
texSet("velvet", velvetDiff, velvetNor, velvetArm);
texSet("leather", leatherDiff, leatherNor, leatherArm);
texSet("walnut", walnutDiff, walnutNor, walnutArm);
texSet("grass", grassDiff, grassNor, grassArm);
texSet("roof", roofDiff, roofNor, roofArm);
texSet("brick", brickDiff, brickNor, brickArm);
texSet("paving", pavingDiff, pavingNor, pavingArm);
texSet("deck", deckDiff, deckNor, deckArm);
texSet("tiles", tilesDiff, tilesNor, tilesArm);
import carpetDiff from "../assets/textures/carpet-diff.jpg";
import carpetNor from "../assets/textures/carpet-nor.jpg";
import carpetArm from "../assets/textures/carpet-arm.jpg";
import tileWallDiff from "../assets/textures/tile-wall-diff.jpg";
import tileWallNor from "../assets/textures/tile-wall-nor.jpg";
import tileWallArm from "../assets/textures/tile-wall-arm.jpg";
import asphaltDiff from "../assets/textures/asphalt-diff.jpg";
import asphaltNor from "../assets/textures/asphalt-nor.jpg";
import asphaltArm from "../assets/textures/asphalt-arm.jpg";
import facadeBrickDiff from "../assets/textures/facade-brick-diff.jpg";
import facadeBrickNor from "../assets/textures/facade-brick-nor.jpg";
import facadeBrickArm from "../assets/textures/facade-brick-arm.jpg";
texSet("carpet", carpetDiff, carpetNor, carpetArm);
texSet("tile-wall", tileWallDiff, tileWallNor, tileWallArm);
texSet("asphalt", asphaltDiff, asphaltNor, asphaltArm);
texSet("facade-brick", facadeBrickDiff, facadeBrickNor, facadeBrickArm);

const HDRI_URLS: Record<string, string> = { morning: morningHdri, golden: goldenHdri, night: nightHdri };

export type AssetProgress = { loaded: number; total: number; label: string; failed: number; done: boolean };
export type TextureSet = { diff: THREE.Texture; nor: THREE.Texture; arm: THREE.Texture };

const CORE_MODELS = [
  "sofa", "throw-pillows", "armchair", "coffee-table", "cabinet", "dining-table", "dining-chair",
  "plant", "bed", "nightstand", "wardrobe", "bookshelf", "desk", "desk-chair",
  "ottoman", "bench", "pendant", "picture", "mirror", "side-table",
  "ceramic-vase", "bar-chair", "wooden-bowl",
];
const CORE_TEXTURES = [
  "wood-floor", "plaster", "linen", "boucle", "velvet", "leather", "walnut",
  "marble", "tiles", "grass", "deck", "brick", "roof", "paving", "stone",
  "carpet", "tile-wall",
];

type Task = { key: string; label: string; core: boolean; run: () => Promise<void> };

export class RealAssets {
  private models = new Map<string, THREE.Group>();
  private textures = new Map<string, TextureSet>();
  private hdris = new Map<string, THREE.Texture>();
  private tvPhoto: THREE.Texture | null = null;
  private started = new Set<string>();
  private queue: Task[] = [];
  private running = 0;
  private coreTotal = 0;
  private coreLoaded = 0;
  private failed = 0;
  private gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private texLoader = new THREE.TextureLoader();
  private rgbeLoader = new RGBELoader();

  constructor(
    private onProgress: (p: AssetProgress) => void,
    private onReady: (key: string) => void,
  ) {}

  start() {
    for (const name of CORE_TEXTURES) this.enqueueTexture(name, true);
    this.enqueue({ key: "hdri:morning", label: "HDRI daylight", core: true, run: () => this.loadHdri("morning") });
    this.enqueue({ key: "texture:tv-photo", label: "TV photo", core: true, run: () => this.loadTvPhoto() });
    for (const name of CORE_MODELS) this.enqueueModel(name, true);
    this.coreTotal = this.queue.filter((t) => t.core).length;
    this.report("Loading real models & photo textures");
    this.pump();
    // Everything else trickles in after the core, or on demand.
    window.setTimeout(() => {
      for (const name of Object.keys(MODEL_URLS)) if (!CORE_MODELS.includes(name)) this.enqueueModel(name, false);
      for (const name of Object.keys(TEXTURE_URLS)) if (!CORE_TEXTURES.includes(name)) this.enqueueTexture(name, false);
      this.enqueue({ key: "hdri:golden", label: "Golden-hour HDRI", core: false, run: () => this.loadHdri("golden") });
      this.enqueue({ key: "hdri:night", label: "Night HDRI", core: false, run: () => this.loadHdri("night") });
      this.pump();
    }, 9000);
  }

  private report(label: string) {
    this.onProgress({
      loaded: this.coreLoaded,
      total: Math.max(1, this.coreTotal),
      label,
      failed: this.failed,
      done: this.coreTotal > 0 && this.coreLoaded >= this.coreTotal,
    });
  }

  private enqueue(task: Task) {
    if (this.started.has(task.key)) return;
    this.started.add(task.key);
    if (task.core) this.queue.unshift(task);
    else this.queue.push(task);
  }
  private enqueueModel(name: string, core: boolean) {
    this.enqueue({ key: `model:${name}`, label: `Model · ${name.replace(/-/g, " ")}`, core, run: () => this.loadModel(name) });
  }
  private enqueueTexture(name: string, core: boolean) {
    this.enqueue({ key: `texture:${name}`, label: `Photo texture · ${name.replace(/-/g, " ")}`, core, run: () => this.loadTextureSet(name) });
  }

  /** Bring an asset to the front of the queue (user just asked for it). */
  private prioritize(key: string, add: () => void) {
    let i = this.queue.findIndex((t) => t.key === key);
    if (i < 0 && !this.started.has(key)) {
      add();
      i = this.queue.findIndex((t) => t.key === key);
    }
    if (i > 0) {
      const [t] = this.queue.splice(i, 1);
      if (t) this.queue.unshift(t);
    }
    this.pump();
  }
  ensureModel(name: string) {
    if (!this.models.has(name)) this.prioritize(`model:${name}`, () => this.enqueueModel(name, false));
  }
  ensureTexture(name: string) {
    if (!this.textures.has(name)) this.prioritize(`texture:${name}`, () => this.enqueueTexture(name, false));
  }
  ensureHdri(name: string) {
    if (!this.hdris.has(name) && HDRI_URLS[name])
      this.prioritize(`hdri:${name}`, () =>
        this.enqueue({ key: `hdri:${name}`, label: `${name} HDRI`, core: false, run: () => this.loadHdri(name) }));
  }

  private pump() {
    while (this.running < 4 && this.queue.length) {
      // Core tasks first, in enqueue order within each band.
      const idx = Math.max(0, this.queue.findIndex((t) => t.core));
      const task = this.queue.splice(idx, 1)[0]!;
      this.running++;
      task.run()
        .catch(() => { this.failed++; })
        .finally(() => {
          this.running--;
          if (task.core) { this.coreLoaded++; this.report(task.label); }
          this.onReady(task.key);
          this.pump();
        });
    }
  }

  private async loadModel(name: string) {
    const url = MODEL_URLS[name];
    if (!url) return;
    const gltf = await this.gltfLoader.loadAsync(url);
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) std.map.anisotropy = 16;
          if (std.normalMap) std.normalMap.anisotropy = 16;
          std.envMapIntensity = std.metalness > 0.45 ? 1.25 : std.roughness < 0.35 ? 0.95 : 0.55;
        }
      }
    });
    this.models.set(name, gltf.scene);
  }

  private loadOneTexture(url: string, srgb: boolean): Promise<THREE.Texture> {
    return this.texLoader.loadAsync(url).then((tex) => {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 16;
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    });
  }
  private async loadTextureSet(name: string) {
    const urls = TEXTURE_URLS[name];
    if (!urls) return;
    const [diff, nor, arm] = await Promise.all([
      this.loadOneTexture(urls.diff, true),
      this.loadOneTexture(urls.nor, false),
      this.loadOneTexture(urls.arm, false),
    ]);
    this.textures.set(name, { diff, nor, arm });
  }
  private async loadTvPhoto() {
    const tex = await this.texLoader.loadAsync(tvPhotoUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    this.tvPhoto = tex;
  }
  private async loadHdri(name: string) {
    const url = HDRI_URLS[name];
    if (!url) return;
    const tex = await this.rgbeLoader.loadAsync(url);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    this.hdris.set(name, tex);
  }

  hasModel(name: string) { return this.models.has(name); }
  tvTexture() { return this.tvPhoto; }
  ensureForKind(kind: string) {
    for (const name of KIND_MODELS[kind] ?? []) this.ensureModel(name);
  }
  hasTexture(name: string) { return this.textures.has(name); }
  hdri(name: string) { return this.hdris.get(name) ?? null; }

  /** Cloned PBR maps at a repeat, ready to drop into a material. */
  maps(name: string, rx = 1, ry = rx): { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; aoMap: THREE.Texture } | null {
    const set = this.textures.get(name);
    if (!set) return null;
    const clone = (t: THREE.Texture) => {
      const c = t.clone();
      c.repeat.set(rx, ry);
      c.needsUpdate = true;
      return c;
    };
    const arm = clone(set.arm);
    return { map: clone(set.diff), normalMap: clone(set.nor), roughnessMap: arm, aoMap: arm };
  }

  pbrMaterial(name: string, opts: {
    color?: string; rx?: number; ry?: number; roughness?: number; metalness?: number;
    normalScale?: number; envMapIntensity?: number; side?: THREE.Side;
  } = {}): THREE.MeshStandardMaterial | null {
    const maps = this.maps(name, opts.rx ?? 1, opts.ry ?? opts.rx ?? 1);
    if (!maps) return null;
    return new THREE.MeshStandardMaterial({
      ...maps,
      color: opts.color ?? "#ffffff",
      roughness: opts.roughness ?? 1,
      metalness: opts.metalness ?? 0,
      normalScale: new THREE.Vector2(opts.normalScale ?? 0.7, opts.normalScale ?? 0.7),
      envMapIntensity: opts.envMapIntensity ?? 0.5,
      side: opts.side ?? THREE.FrontSide,
    });
  }

  private finishMaps(finish: FinishId) {
    const name = finish === "boucle" ? "boucle" : finish === "velvet" ? "velvet"
      : finish === "leather" ? "leather" : finish === "wood" ? "walnut" : "linen";
    return this.maps(name, 5, 5);
  }

  /** Recolour a cloned model: diffuse maps were luminance-normalised at
   *  build time, so tinting keeps the photo grain and shading. */
  private styleModel(root: THREE.Object3D, color: string, finish: FinishId, mode: TintMode) {
    const fMaps = this.finishMaps(finish);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const apply = (m: THREE.Material) => {
        const std = (m as THREE.MeshStandardMaterial).clone();
        const name = (std.name || "").toLowerCase();
        const isLeg = /leg|frame|steel|metal/.test(name);
        const isLeaf = /leaf|leaves/.test(name);
        const isGlass = /glass|bulb/.test(name);
        if (isGlass) {
          std.transparent = true; std.opacity = 0.35; std.roughness = 0.08;
          std.emissive = new THREE.Color("#ffb46b"); std.emissiveIntensity = 0;
          std.name = "lamp-bulb";
          return std;
        }
        if (mode === "keep" || isLeaf) return std;
        if (mode === "accent" && !/pot|drawer|chair|table/.test(name)) return std;
        if (isLeg && mode === "upholstery") return std; // keep real wood legs
        if (mode === "blend") {
          std.color.lerp(new THREE.Color(color), 0.38);
        } else {
          // Diffuse maps were luminance-normalised; lift the tint so the
          // chosen colour reads true under interior light, not muddy.
          const lift = mode === "upholstery" ? 0.06 : mode === "wood" ? 0.2 : 0.1;
          std.color.set(color).lerp(new THREE.Color("#ffffff"), lift);
        }
        if (mode === "upholstery" || mode === "blend") {
          if (finish === "wood" && fMaps) {
            std.map = fMaps.map; std.normalMap = fMaps.normalMap; std.roughness = 0.5;
          } else if (finish === "matte") {
            std.roughness = 0.94;
          } else if (fMaps) {
            std.normalMap = fMaps.normalMap;
            std.normalScale = new THREE.Vector2(finish === "fabric" ? 0.34 : 0.55, finish === "fabric" ? 0.34 : 0.55);
            std.roughness = finish === "leather" ? 0.46 : finish === "velvet" ? 0.92 : finish === "boucle" ? 0.98 : 0.9;
          } else {
            std.roughness = Math.max(std.roughness, 0.82);
          }
        } else if (mode === "wood") {
          std.roughness = finish === "matte" ? 0.85 : 0.52;
          if (fMaps && finish !== "wood" && finish !== "matte") {
            std.normalMap = fMaps.normalMap;
            std.normalScale = new THREE.Vector2(0.4, 0.4);
          }
        }
        std.envMapIntensity = std.metalness > 0.45 ? 1.25 : std.roughness < 0.35 ? 0.95 : 0.55;
        return std;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(apply) : apply(mesh.material);
    });
  }

  /** Clone a scanned model, scaled to real-world size, origin at floor centre. */
  cloneModel(name: string, spec: ModelSpec, color = "#ffffff", finish: FinishId = "fabric", mode: TintMode = "wood"): THREE.Group | null {
    const template = this.models.get(name);
    if (!template) { this.ensureModel(name); return null; }
    const inner = cloneSkeleton(template) as THREE.Group;
    this.styleModel(inner, color, finish, mode);
    inner.rotation.y = THREE.MathUtils.degToRad(spec.rotY ?? 0);
    const box = new THREE.Box3().setFromObject(inner);
    const size = box.getSize(new THREE.Vector3());
    if (spec.nonUniform && spec.width && spec.height && spec.depth) {
      inner.scale.set(spec.width / size.x, spec.height / size.y, spec.depth / size.z);
    } else {
      const s = spec.width ? spec.width / size.x
        : spec.height ? spec.height / size.y
        : spec.depth ? spec.depth / size.z : 1;
      inner.scale.setScalar(s);
    }
    inner.updateWorldMatrix(true, true);
    const box2 = new THREE.Box3().setFromObject(inner);
    const centre = box2.getCenter(new THREE.Vector3());
    inner.position.set(-centre.x, -box2.min.y, -centre.z);
    const wrapper = new THREE.Group();
    wrapper.add(inner);
    wrapper.userData.size = box2.getSize(new THREE.Vector3());
    return wrapper;
  }

  /* ------------------------- composite pieces ------------------------- */

  private box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, r = 0.01) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.001)), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
  private cyl(rt: number, rb: number, h: number, material: THREE.Material, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 24), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
  private plain(color: string, rough = 0.7, metal = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: metal > 0.5 ? 1.2 : 0.5 });
  }
  private bookStack(x: number, y: number, z: number, n = 3) {
    const g = new THREE.Group();
    const cols = ["#7d4a38", "#47584c", "#3a4656", "#9a7f56", "#d8cbb4"];
    let cy = y;
    for (let i = 0; i < n; i++) {
      const h = 0.028 + (i % 2) * 0.012;
      const mat = this.pbrMaterial("linen", { color: cols[i % cols.length], rx: 2 }) ?? this.plain(cols[i % cols.length]!, 0.9);
      const b = this.box(0.24 - i * 0.02, h, 0.17, mat, x, cy + h / 2, z, 0.005);
      b.rotation.y = (i - 1) * 0.14;
      g.add(b);
      cy += h;
    }
    return g;
  }

  /** Build a catalogue piece from real models. Null = not loaded yet,
   *  caller shows the procedural fallback meanwhile. */
  buildItem(kind: string, color: string, finish: FinishId): THREE.Group | null {
    const g = new THREE.Group();
    const add = (child: THREE.Object3D | null, x = 0, y = 0, z = 0, ry = 0) => {
      if (!child) return false;
      child.position.set(x, y, z);
      child.rotation.y = ry;
      g.add(child);
      return true;
    };
    switch (kind) {
      case "sofa": {
        if (!add(this.cloneModel("sofa", { width: 2.35 }, color, finish, "upholstery"))) return null;
        const pillows = this.cloneModel("throw-pillows", { width: 0.94 }, shade(color, -0.14), "boucle", "upholstery");
        if (pillows) { pillows.position.set(-0.48, 0.46, -0.04); pillows.rotation.x = -0.14; g.add(pillows); }
        const basket = this.cloneModel("wicker-basket", { width: 0.52 }, "#ffffff", "fabric", "keep");
        if (basket) add(basket, 1.42, 0, 0.28, 0.3);
        return g;
      }
      case "armchair":
        return add(this.cloneModel("armchair", { width: 0.86 }, color, finish, "upholstery")) ? g : null;
      case "coffeeTable": {
        if (!add(this.cloneModel("coffee-table", { width: 1.24, rotY: 90 }, color, finish, "wood"))) return null;
        g.add(this.bookStack(-0.32, 0.42, 0.02, 3));
        const vase = this.cloneModel("ceramic-vase", { height: 0.34 }, "#ffffff", "fabric", "keep");
        if (vase) add(vase, 0.34, 0.42, -0.08);
        const bowl = this.cloneModel("wooden-bowl", { width: 0.3 }, "#ffffff", "fabric", "keep");
        if (bowl) add(bowl, 0.08, 0.42, 0.14, 0.7);
        return g;
      }
      case "tvUnit": {
        if (!this.tvPhoto) return null; // wait for the photo screen, fallback meanwhile
        if (!add(this.cloneModel("cabinet", { width: 2.0 }, color, finish, "wood"))) return null;
        const cabH = (g.children[0]!.userData.size as THREE.Vector3).y;
        const screen = this.box(1.5, 0.86, 0.04, this.plain("#101012", 0.3, 0.4), 0, cabH + 0.52, -0.08, 0.008);
        g.add(screen);
        if (this.tvPhoto) {
          const face = new THREE.Mesh(
            new THREE.PlaneGeometry(1.44, 0.8),
            new THREE.MeshStandardMaterial({ map: this.tvPhoto, emissive: "#ffffff", emissiveMap: this.tvPhoto, emissiveIntensity: 0.55, roughness: 0.15 }),
          );
          face.position.set(0, cabH + 0.52, -0.055);
          face.name = "tv-screen";
          g.add(face);
        }
        g.add(this.box(0.52, 0.055, 0.09, this.plain("#1c1c1e", 0.4), 0, cabH + 0.045, 0.08, 0.01));
        g.add(this.bookStack(0.78, cabH, 0.02, 2));
        return g;
      }
      case "sideboard": {
        if (!add(this.cloneModel("cabinet", { width: 1.8 }, color, finish, "wood"))) return null;
        const h = (g.children[0]!.userData.size as THREE.Vector3).y;
        g.add(this.bookStack(-0.55, h, 0, 3));
        const pic = this.cloneModel("picture", { width: 0.85 }, "#ffffff", "fabric", "keep");
        if (pic) add(pic, 0.25, h + 0.42, -0.22);
        const vase = this.cloneModel("ceramic-vase", { height: 0.4 }, "#ffffff", "fabric", "keep");
        if (vase) add(vase, 0.72, h, 0.02);
        return g;
      }
      case "diningTable": {
        if (!add(this.cloneModel("dining-table", { width: 1.9, height: 0.76, depth: 1.0, nonUniform: true }, color, finish, "wood"))) return null;
        const chairSpec: ModelSpec = { width: 0.46 };
        let chairs = 0;
        for (const sx of [-0.62, 0, 0.62]) {
          if (add(this.cloneModel("dining-chair", chairSpec, shade(color, 0.3), "leather", "upholstery"), sx, 0, 0.78, Math.PI)) chairs++;
          if (add(this.cloneModel("dining-chair", chairSpec, shade(color, 0.3), "leather", "upholstery"), sx, 0, -0.78, 0)) chairs++;
        }
        if (chairs < 6) return null;
        const runner = this.box(1.5, 0.012, 0.34, this.pbrMaterial("linen", { color: "#e6ddcb", rx: 4, ry: 1 }) ?? this.plain("#e6ddcb", 0.95), 0, 0.775, 0, 0.004);
        g.add(runner);
        const bowl = this.cloneModel("wooden-bowl", { width: 0.44 }, "#ffffff", "fabric", "keep");
        if (bowl) add(bowl, -0.18, 0.78, 0, 0.4);
        const vase = this.cloneModel("ceramic-vase", { height: 0.36 }, "#ffffff", "fabric", "keep");
        if (vase) add(vase, 0.42, 0.78, 0.02);
        for (let i = 0; i < 5; i++) {
          const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 10), this.plain(i % 2 ? "#c96f35" : "#a83c2a", 0.5));
          fruit.position.set(-0.18 + Math.cos(i * 2.4) * 0.07, 0.9, Math.sin(i * 2.4) * 0.07);
          fruit.castShadow = true; g.add(fruit);
        }
        return g;
      }
      case "bookshelf": {
        if (!add(this.cloneModel("bookshelf", { height: 2.02 }, color, finish, "accent"))) return null;
        const size = g.children[0]!.userData.size as THREE.Vector3;
        const cols = ["#7d4a38", "#47584c", "#3a4656", "#9a7f56", "#d8cbb4", "#66755e", "#333338"];
        let seed = 13;
        const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
        for (let shelf = 0; shelf < 3; shelf++) {
          const yBase = 0.32 + shelf * 0.52;
          let x = -size.x / 2 + 0.09;
          while (x < size.x / 2 - 0.16) {
            if (rnd() < 0.18) { x += 0.15; continue; }
            const bw = 0.04 + rnd() * 0.04, bh = 0.24 + rnd() * 0.12;
            const mat = this.pbrMaterial("linen", { color: cols[Math.floor(rnd() * cols.length)], rx: 1 }) ?? this.plain("#888888", 0.9);
            g.add(this.box(bw, bh, 0.2, mat, x + bw / 2, yBase + bh / 2, 0.02, 0.004));
            x += bw + 0.005;
          }
        }
        return g;
      }
      case "bed": {
        if (!add(this.cloneModel("bed", { width: 1.72 }, color, finish, "blend"))) return null;
        const pillows = this.cloneModel("throw-pillows", { width: 1.12 }, shade(color, 0.08), "fabric", "upholstery");
        if (pillows) { pillows.position.set(0, 0.58, -0.68); pillows.rotation.x = -0.34; g.add(pillows); }
        const throwMat = this.pbrMaterial("boucle", { color: shade(color, -0.12), rx: 4, ry: 2 }) ?? this.plain(shade(color, -0.12), 0.98);
        const throwTop = this.box(1.58, 0.045, 0.52, throwMat, 0, 0.63, 0.7, 0.02);
        throwTop.rotation.y = 0.025; g.add(throwTop);
        const basket = this.cloneModel("wicker-basket", { width: 0.5 }, "#ffffff", "fabric", "keep");
        if (basket) add(basket, 1.08, 0, 0.72, -0.25);
        return g;
      }
      case "nightstand": {
        if (!add(this.cloneModel("nightstand", { width: 0.56 }, color, finish, "wood"))) return null;
        const h = (g.children[0]!.userData.size as THREE.Vector3).y;
        const lamp = this.cloneModel("pendant", { height: 0.3 }, "#ffffff", "fabric", "keep");
        if (lamp) {
          lamp.traverse((o) => { if (o.name === "lamp-bulb") (o as THREE.Mesh).name = "lamp-bulb"; });
          add(lamp, 0, h, 0);
          g.userData.lightAt = new THREE.Vector3(0, h + 0.3, 0);
        }
        g.add(this.bookStack(0.14, h, 0.08, 2));
        return g;
      }
      case "wardrobe":
        return add(this.cloneModel("wardrobe", { height: 2.08 }, color, finish, "wood")) ? g : null;
      case "desk": {
        if (!add(this.cloneModel("desk", { width: 1.55 }, color, finish, "keep"))) return null;
        const chair = this.cloneModel("desk-chair", { width: 0.78 }, shade(color, 0.08), "leather", "blend");
        if (chair) add(chair, 0.1, 0, -0.78, Math.PI);
        const topY = (g.children[0]!.userData.size as THREE.Vector3).y;
        g.add(this.box(0.52, 0.34, 0.02, this.plain("#141416", 0.3, 0.4), -0.25, topY + 0.24, -0.18, 0.006));
        if (this.tvPhoto) {
          const face = new THREE.Mesh(new THREE.PlaneGeometry(0.49, 0.31),
            new THREE.MeshStandardMaterial({ map: this.tvPhoto, emissive: "#ffffff", emissiveMap: this.tvPhoto, emissiveIntensity: 0.35, roughness: 0.2 }));
          face.position.set(-0.25, topY + 0.24, -0.165);
          g.add(face);
        }
        g.add(this.box(0.36, 0.018, 0.13, this.plain("#26262a", 0.5), -0.25, topY + 0.012, 0.12, 0.005));
        g.add(this.bookStack(0.5, topY, 0.05, 2));
        return g;
      }
      case "bench":
        return add(this.cloneModel("bench", { width: 1.35 }, color, finish, "wood")) ? g : null;
      case "ottoman":
        return add(this.cloneModel("ottoman", { width: 0.68 }, color, finish, "upholstery")) ? g : null;
      case "plant":
        return add(this.cloneModel("plant", { height: 1.08 }, color, finish, "accent")) ? g : null;
      case "divider":
        return add(this.cloneModel("divider", { height: 1.78 }, color, finish, "keep")) ? g : null;
      case "console": {
        if (!add(this.cloneModel("console", { width: 1.35 }, color, finish, "wood"))) return null;
        const h = (g.children[0]!.userData.size as THREE.Vector3).y;
        const mirror = this.cloneModel("mirror", { height: 0.95 }, "#ffffff", "fabric", "keep");
        if (mirror) add(mirror, 0, h + 0.55, -0.2);
        g.add(this.bookStack(-0.4, h, 0.02, 2));
        const vase = this.cloneModel("ceramic-vase", { height: 0.32 }, "#ffffff", "fabric", "keep");
        if (vase) add(vase, 0.42, h, 0.02);
        return g;
      }
      case "barCart": {
        if (!add(this.cloneModel("bar-cart", { height: 1.02 }, color, finish, "keep"))) return null;
        const bottles = this.cloneModel("wine-bottles", { height: 0.34 }, "#ffffff", "fabric", "keep");
        if (bottles) add(bottles, 0, 0.78, 0, 0.15);
        return g;
      }
      case "rug": {
        const mat = this.pbrMaterial("carpet", { color, rx: 1.9, ry: 1.35, roughness: 0.99, normalScale: 0.85 });
        if (!mat) return null;
        const base = this.box(3.3, 0.018, 2.3, this.plain(shade(color, -0.18), 0.99), 0, 0.009, 0, 0.006);
        base.castShadow = false; g.add(base);
        const geo = new THREE.PlaneGeometry(3.28, 2.28, 28, 20);
        const pos = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i), py = pos.getY(i);
          const edge = Math.max(Math.abs(px) / 1.64, Math.abs(py) / 1.14);
          pos.setZ(i, edge > 0.965 ? (edge - 0.965) * 0.16 : Math.sin(px * 7.1 + py * 3.3) * 0.0016);
        }
        geo.computeVertexNormals();
        const top = new THREE.Mesh(geo, mat);
        top.rotation.x = -Math.PI / 2; top.position.y = 0.02; top.receiveShadow = true;
        g.add(top);
        const borderMat = this.pbrMaterial("carpet", { color: shade(color, -0.2), rx: 5, ry: 0.6, roughness: 0.99, normalScale: 0.7 }) ?? this.plain(shade(color, -0.2), 0.99);
        for (const sz of [-1, 1]) { const b = this.box(3.02, 0.005, 0.055, borderMat, 0, 0.024, sz * 0.99, 0.002); b.castShadow = false; g.add(b); }
        for (const sx of [-1, 1]) { const b = this.box(0.055, 0.005, 1.93, borderMat, sx * 1.49, 0.024, 0, 0.002); b.castShadow = false; g.add(b); }
        const fringe = this.plain("#e4d8bf", 0.99);
        for (const sx of [-1, 1]) for (let i = 0; i < 44; i++) {
          const strand = this.cyl(0.0024, 0.0017, 0.1, fringe, sx * 1.69, 0.007, -1.06 + i * 0.049);
          strand.rotation.z = Math.PI / 2; strand.rotation.y = (i % 5 - 2) * 0.035; strand.castShadow = false;
          g.add(strand);
        }
        return g;
      }
      case "floorLamp": {
        const brass = this.plain(color, 0.3, 0.9);
        g.add(this.cyl(0.16, 0.18, 0.035, this.plain("#26262a", 0.4, 0.6), 0, 0.018, 0));
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.03, 0), new THREE.Vector3(0, 1.45, 0),
          new THREE.Vector3(0.12, 1.78, 0.05), new THREE.Vector3(0.48, 1.92, 0.12),
          new THREE.Vector3(0.78, 1.82, 0.16),
        ]);
        const arc = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.016, 10), brass);
        arc.castShadow = true;
        g.add(arc);
        const shadeMat = this.pbrMaterial("linen", { color: "#f4efe4", rx: 3, side: THREE.DoubleSide }) ?? this.plain("#f4efe4", 0.9);
        (shadeMat as THREE.MeshStandardMaterial).emissive = new THREE.Color("#ffb46b");
        (shadeMat as THREE.MeshStandardMaterial).emissiveIntensity = 0;
        const shadeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.24, 28, 1, true), shadeMat);
        shadeMesh.position.set(0.8, 1.72, 0.17);
        shadeMesh.name = "lamp-shade";
        shadeMesh.castShadow = true;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12),
          new THREE.MeshStandardMaterial({ color: "#fff3da", emissive: "#ffc98a", emissiveIntensity: 0 }));
        bulb.position.set(0.8, 1.68, 0.17);
        bulb.name = "lamp-bulb";
        g.add(shadeMesh, bulb);
        g.userData.lightAt = new THREE.Vector3(0.8, 1.66, 0.17);
        return g;
      }
      case "island": {
        const bodyMat = this.pbrMaterial("plaster", { color, rx: 2, ry: 1, roughness: 0.48 }) ?? this.plain(color, 0.5);
        const panelMat = this.pbrMaterial("plaster", { color: shade(color, 0.045), rx: 1.4, ry: 1, roughness: 0.46 }) ?? this.plain(shade(color, 0.045), 0.48);
        const stoneMat = this.pbrMaterial("marble", { rx: 2, ry: 1, roughness: 0.22, envMapIntensity: 0.95 }) ?? this.plain("#ece9e2", 0.22);
        g.add(this.box(0.72, 0.1, 1.82, this.plain("#24211d", 0.8), 0.03, 0.05, 0, 0.008)); // recessed toe-kick shadow
        g.add(this.box(0.84, 0.78, 1.98, bodyMat, 0, 0.49, 0, 0.012));
        // shaker panel fronts on the kitchen side, panelled seating side
        for (let i = 0; i < 3; i++) {
          const z = -0.62 + i * 0.62;
          g.add(this.box(0.022, 0.62, 0.52, panelMat, 0.432, 0.5, z, 0.006));
          g.add(this.box(0.012, 0.44, 0.36, bodyMat, 0.447, 0.5, z, 0.004));
          g.add(this.box(0.018, 0.62, 0.52, panelMat, -0.432, 0.5, z, 0.006));
        }
        g.add(this.box(0.98, 0.045, 2.14, stoneMat, 0, 0.905, 0, 0.008));
        for (const sz of [-1, 1]) g.add(this.box(0.98, 0.88, 0.04, stoneMat, 0, 0.46, sz * 1.05, 0.006));
        const brass = this.plain("#b08a4f", 0.28, 0.92);
        for (let i = 0; i < 3; i++) {
          const pull = this.cyl(0.009, 0.009, 0.2, brass, 0.47, 0.76, -0.62 + i * 0.62);
          pull.rotation.x = Math.PI / 2; g.add(pull);
        }
        for (const sz of [-0.55, 0.55]) {
          const stool = this.cloneModel("bar-chair", { height: 0.78 }, "#ffffff", "fabric", "keep");
          if (stool) add(stool, -0.84, 0, sz, sz > 0 ? 0.12 : -0.08);
          else g.add(this.cyl(0.19, 0.16, 0.66, this.plain("#8a6844", 0.6), -0.84, 0.33, sz));
        }
        const bowl = this.cloneModel("wooden-bowl", { width: 0.4 }, "#ffffff", "fabric", "keep");
        if (bowl) add(bowl, 0.08, 0.93, -0.52, 0.5);
        const bottles = this.cloneModel("wine-bottles", { height: 0.33 }, "#ffffff", "fabric", "keep");
        if (bottles) add(bottles, 0.16, 0.93, 0.62, -0.2);
        return g;
      }
      case "tub": {
        const stoneMat = this.pbrMaterial("marble", { color, rx: 3, ry: 1, roughness: 0.28, envMapIntensity: 0.8 }) ?? this.plain(color, 0.3);
        const pts: THREE.Vector2[] = [];
        const profile: [number, number][] = [[0.01, 0.02], [0.34, 0.02], [0.44, 0.08], [0.5, 0.3], [0.52, 0.52], [0.5, 0.58], [0.44, 0.58], [0.42, 0.34], [0.36, 0.16], [0.01, 0.14]];
        for (const [px, py] of profile) pts.push(new THREE.Vector2(px, py));
        const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), stoneMat);
        shell.scale.set(1.65, 1, 1);
        shell.castShadow = true; shell.receiveShadow = true;
        g.add(shell);
        const water = new THREE.Mesh(new THREE.CircleGeometry(0.42, 36),
          new THREE.MeshPhysicalMaterial({ color: "#b9d2d4", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.75, envMapIntensity: 1.4 }));
        water.rotation.x = -Math.PI / 2;
        water.scale.set(1.65, 1, 1);
        water.position.y = 0.46;
        g.add(water);
        const brass = this.plain("#b08a4f", 0.25, 0.95);
        g.add(this.cyl(0.018, 0.018, 0.78, brass, -0.95, 0.39, 0));
        const spout = this.cyl(0.014, 0.014, 0.3, brass, -0.82, 0.78, 0);
        spout.rotation.z = Math.PI / 2;
        g.add(spout);
        const lever = this.cyl(0.01, 0.01, 0.16, brass, -0.95, 0.84, 0.09);
        lever.rotation.x = Math.PI / 2; g.add(lever);
        const hoseCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.95, 0.62, -0.08), new THREE.Vector3(-1.02, 0.34, -0.16),
          new THREE.Vector3(-0.88, 0.18, -0.05), new THREE.Vector3(-0.76, 0.42, 0.08),
        ]);
        const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 28, 0.011, 8), brass);
        hose.castShadow = true; g.add(hose);
        const trayMat = this.pbrMaterial("walnut", { rx: 2, ry: 0.5, roughness: 0.55 }) ?? this.plain("#7a5c3e", 0.6);
        g.add(this.box(0.24, 0.025, 1.02, trayMat, 0.42, 0.6, 0, 0.006));
        const towelMat = this.pbrMaterial("linen", { color: "#f2ece0", rx: 3, ry: 2, roughness: 0.98 }) ?? this.plain("#f2ece0", 0.98);
        const rolled = this.cyl(0.055, 0.055, 0.34, towelMat, 0.42, 0.67, -0.24);
        rolled.rotation.x = Math.PI / 2; g.add(rolled);
        const vase = this.cloneModel("ceramic-vase", { height: 0.24 }, "#ffffff", "fabric", "keep");
        if (vase) add(vase, 0.42, 0.615, 0.3);
        const basket = this.cloneModel("wicker-basket", { width: 0.46 }, "#ffffff", "fabric", "keep");
        if (basket) add(basket, 0.78, 0, 0.62, 0.35);
        return g;
      }
      case "vanity": {
        const bodyMat = this.pbrMaterial("plaster", { color, rx: 2, ry: 1, roughness: 0.55 }) ?? this.plain(color, 0.55);
        const stoneMat = this.pbrMaterial("marble", { rx: 1.5, ry: 1, roughness: 0.22, envMapIntensity: 0.95 }) ?? this.plain("#ece9e2", 0.22);
        g.add(this.box(1.05, 0.48, 0.48, bodyMat, 0, 0.55, 0, 0.015));
        for (const sx of [-0.26, 0.26]) {
          g.add(this.box(0.44, 0.36, 0.018, bodyMat, sx, 0.55, 0.249, 0.006));
          g.add(this.box(0.3, 0.24, 0.01, this.plain(shade(color, -0.05), 0.5), sx, 0.55, 0.26, 0.004));
        }
        g.add(this.box(1.12, 0.045, 0.54, stoneMat, 0, 0.815, 0, 0.008));
        g.add(this.cyl(0.19, 0.13, 0.13, this.plain("#f6f3ec", 0.22), 0, 0.9, 0.02));
        const brass = this.plain("#b08a4f", 0.25, 0.95);
        g.add(this.cyl(0.014, 0.014, 0.26, brass, 0, 0.95, -0.18));
        const spout = this.cyl(0.011, 0.011, 0.18, brass, 0, 1.08, -0.1);
        spout.rotation.x = Math.PI / 2;
        g.add(spout);
        const tray = this.box(0.34, 0.018, 0.16, this.pbrMaterial("walnut", { rx: 1.5, ry: 0.5 }) ?? this.plain("#7a5c3e", 0.6), -0.34, 0.85, 0.05, 0.005);
        g.add(tray);
        for (let i = 0; i < 3; i++) {
          const bottle = this.cyl(0.026, 0.03, 0.13 + i * 0.025, this.plain(["#43584c", "#d8cbb4", "#8a6844"][i]!, 0.3), -0.44 + i * 0.1, 0.925 + i * 0.012, 0.05);
          g.add(bottle);
          g.add(this.cyl(0.012, 0.012, 0.035, this.plain("#b08a4f", 0.3, 0.9), -0.44 + i * 0.1, 1.005 + i * 0.025, 0.05));
        }
        const towelMat = this.pbrMaterial("linen", { color: "#f2ece0", rx: 3, ry: 3, roughness: 0.98, side: THREE.DoubleSide }) ?? this.plain("#f2ece0", 0.98);
        const towel = this.box(0.2, 0.42, 0.018, towelMat, 0.62, 0.78, -0.12, 0.006);
        towel.rotation.z = 0.03; g.add(towel);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 8, 24), this.plain("#b08a4f", 0.28, 0.92));
        ring.position.set(0.62, 1.02, -0.12); g.add(ring);
        const mirror = this.cloneModel("mirror", { height: 0.92 }, "#ffffff", "fabric", "keep");
        if (mirror) add(mirror, 0, 1.55, -0.24);
        else {
          const disc = new THREE.Mesh(new THREE.CircleGeometry(0.36, 40),
            new THREE.MeshStandardMaterial({ color: "#dfe8ea", roughness: 0.05, metalness: 1, envMapIntensity: 1.6 }));
          disc.position.set(0, 1.55, -0.24);
          g.add(disc);
        }
        return g;
      }
      default:
        return null;
    }
  }
}

type TintMode = "upholstery" | "wood" | "keep" | "accent" | "blend";
export type ModelSpec = {
  width?: number; height?: number; depth?: number;
  rotY?: number; nonUniform?: boolean;
};

/** Which catalogue kinds depend on a loaded asset key (for swap-in). */
export function kindsForAsset(key: string): string[] {
  const name = key.split(":")[1] ?? "";
  const map: Record<string, string[]> = {
    sofa: ["sofa"], armchair: ["armchair"], "coffee-table": ["coffeeTable"],
    cabinet: ["tvUnit", "sideboard"], "dining-table": ["diningTable"],
    "dining-chair": ["diningTable"], nightstand: ["nightstand"], wardrobe: ["wardrobe"],
    bookshelf: ["bookshelf"], ottoman: ["ottoman"], plant: ["plant"], desk: ["desk"],
    "desk-chair": ["desk"], divider: ["divider"], console: ["console"],
    "bar-cart": ["barCart"], bench: ["bench"], bed: ["bed"], "side-table": ["island"],
    pendant: ["nightstand"], mirror: ["console", "vanity"], picture: ["sideboard"],
    "throw-pillows": ["sofa", "bed"], "ceramic-vase": ["coffeeTable", "sideboard", "diningTable", "console", "tub"],
    "wooden-bowl": ["coffeeTable", "diningTable", "island"], "wicker-basket": ["sofa", "bed", "tub"],
    "bar-chair": ["island"], "wine-bottles": ["island", "barCart"],
    linen: ["floorLamp", "bookshelf", "diningTable", "coffeeTable", "tvUnit", "tub", "vanity"],
    boucle: ["sofa", "bed"], marble: ["island", "tub", "vanity"], carpet: ["rug"],
    plaster: ["island", "vanity"], "tv-photo": ["tvUnit", "desk"],
  };
  return map[name] ?? [];
}

/** Model/texture dependencies per catalogue kind, for on-demand loading. */
export const KIND_MODELS: Record<string, string[]> = {
  sofa: ["sofa", "throw-pillows", "wicker-basket"], armchair: ["armchair"], coffeeTable: ["coffee-table", "ceramic-vase", "wooden-bowl"],
  tvUnit: ["cabinet"], sideboard: ["cabinet", "picture", "ceramic-vase"], diningTable: ["dining-table", "dining-chair", "wooden-bowl", "ceramic-vase"],
  bookshelf: ["bookshelf"], bed: ["bed", "throw-pillows", "wicker-basket"], nightstand: ["nightstand", "pendant"],
  wardrobe: ["wardrobe"], desk: ["desk", "desk-chair"], bench: ["bench"],
  ottoman: ["ottoman"], plant: ["plant"], divider: ["divider"], console: ["console", "mirror", "ceramic-vase"],
  barCart: ["bar-cart", "wine-bottles"], island: ["bar-chair", "wooden-bowl", "wine-bottles"],
  tub: ["ceramic-vase", "wicker-basket"], vanity: ["mirror"],
};
