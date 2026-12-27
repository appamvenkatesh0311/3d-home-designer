// Design state, furniture catalogue, palettes and style presets.

export type Finish = "fabric" | "velvet" | "leather" | "boucle" | "wood" | "matte";
export type WallFinish = "plaster" | "limewash" | "slats" | "stone";

export type Item = {
  id: string;
  kind: string;
  x: number;
  z: number;
  rot: number; // degrees, 0 = front faces +z (south)
  color: string;
  scale?: number; // 0.7 – 1.4
  finish?: Finish;
};

export type Mood = "morning" | "golden" | "evening" | "night";

export type DesignState = {
  wall: string;
  floor: string;
  mood: Mood;
  wallFinish?: WallFinish;
  cabinet?: string; // kitchen joinery colour
  items: Item[];
};

export const FINISHES: { id: Finish; name: string }[] = [
  { id: "fabric", name: "Woven fabric" },
  { id: "velvet", name: "Velvet" },
  { id: "boucle", name: "Bouclé" },
  { id: "leather", name: "Leather" },
  { id: "wood", name: "Wood grain" },
  { id: "matte", name: "Matte" },
];

export const WALL_FINISHES: { id: WallFinish; name: string; note: string }[] = [
  { id: "plaster", name: "Smooth plaster", note: "Clean painted walls" },
  { id: "limewash", name: "Limewash", note: "Cloudy, hand-troweled depth" },
  { id: "slats", name: "Wood slats", note: "Vertical timber battens" },
  { id: "stone", name: "Stone texture", note: "Rough-cut natural stone" },
];

export const CABINET_COLORS: { name: string; value: string }[] = [
  { name: "Forest green", value: "#43584c" },
  { name: "Ink navy", value: "#2c3a4d" },
  { name: "Warm white", value: "#e8e0d2" },
  { name: "Walnut", value: "#5f4630" },
  { name: "Clay", value: "#a9603f" },
  { name: "Charcoal", value: "#333338" },
  { name: "Sage", value: "#8b9a84" },
  { name: "Brass-tan", value: "#a8825a" },
];

export type KindMeta = {
  kind: string;
  name: string;
  room: string;
  price: number; // INR, indicative
  radius: number; // footprint half-extent for clamping
  defaultColor: string;
  blurb: string;
};

export const CATALOG: KindMeta[] = [
  { kind: "sofa", name: "Three-seat sofa", room: "Living", price: 68500, radius: 1.15, defaultColor: "#c9b9a2", blurb: "Deep cushions, feather-blend back" },
  { kind: "armchair", name: "Lounge armchair", room: "Living", price: 28900, radius: 0.55, defaultColor: "#a26a4c", blurb: "Sculpted shell on oak legs" },
  { kind: "coffeeTable", name: "Coffee table", room: "Living", price: 18400, radius: 0.65, defaultColor: "#8a6844", blurb: "Oval top, fluted base" },
  { kind: "tvUnit", name: "TV console + screen", room: "Living", price: 47200, radius: 1.0, defaultColor: "#6e5138", blurb: "Slatted doors, 55\" display" },
  { kind: "rug", name: "Area rug", room: "Living", price: 21900, radius: 1.5, defaultColor: "#d8c8ac", blurb: "Hand-loomed wool, bordered" },
  { kind: "floorLamp", name: "Arc floor lamp", room: "Living", price: 12750, radius: 0.4, defaultColor: "#b08a4f", blurb: "Brass arc, linen drum shade" },
  { kind: "plant", name: "Fiddle-leaf plant", room: "Living", price: 6400, radius: 0.4, defaultColor: "#a9603f", blurb: "Terracotta pot, lush canopy" },
  { kind: "bookshelf", name: "Bookshelf", room: "Living", price: 24300, radius: 0.8, defaultColor: "#7a5c3e", blurb: "Five shelves, styled objects" },
  { kind: "sideboard", name: "Sideboard", room: "Dining", price: 38900, radius: 0.95, defaultColor: "#5f4630", blurb: "Cane-front doors, stone top" },
  { kind: "diningTable", name: "Dining set for six", room: "Dining", price: 54600, radius: 1.25, defaultColor: "#8a6844", blurb: "Solid top, six wishbone chairs" },
  { kind: "island", name: "Kitchen island", room: "Kitchen", price: 61800, radius: 1.05, defaultColor: "#43584c", blurb: "Waterfall stone, two stools" },
  { kind: "bed", name: "Queen bed", room: "Bedroom", price: 72400, radius: 1.15, defaultColor: "#bfb09a", blurb: "Channelled headboard, layered linen" },
  { kind: "nightstand", name: "Nightstand", room: "Bedroom", price: 9800, radius: 0.35, defaultColor: "#7a5c3e", blurb: "Drawer + open shelf, table lamp" },
  { kind: "wardrobe", name: "Wardrobe", room: "Bedroom", price: 58900, radius: 1.0, defaultColor: "#e8e0d2", blurb: "Three doors, brass pulls" },
  { kind: "desk", name: "Desk + chair", room: "Bedroom", price: 26700, radius: 0.8, defaultColor: "#8a6844", blurb: "Work-from-home corner" },
  { kind: "bench", name: "Upholstered bench", room: "Bedroom", price: 15800, radius: 0.7, defaultColor: "#9aa88f", blurb: "Bouclé seat, bolster ends" },
  { kind: "tub", name: "Freestanding tub", room: "Bath", price: 44900, radius: 0.9, defaultColor: "#f2efe9", blurb: "Sculptural soaking tub" },
  { kind: "vanity", name: "Vanity + mirror", room: "Bath", price: 31200, radius: 0.6, defaultColor: "#43584c", blurb: "Floating unit, round mirror" },
  { kind: "ottoman", name: "Ottoman pouf", room: "Living", price: 9400, radius: 0.42, defaultColor: "#c9a87c", blurb: "Tufted seat, footrest or extra perch" },
  { kind: "divider", name: "Slat room divider", room: "Living", price: 16800, radius: 0.85, defaultColor: "#8a6844", blurb: "Timber screen, zones without walls" },
  { kind: "console", name: "Entry console", room: "Dining", price: 21400, radius: 0.75, defaultColor: "#5f4630", blurb: "Slim drawers, lamp and mirror" },
  { kind: "barCart", name: "Bar cart", room: "Dining", price: 13500, radius: 0.45, defaultColor: "#b08a4f", blurb: "Brass tiers, bottles and glassware" },
];

export const kindMeta = (kind: string): KindMeta =>
  CATALOG.find((c) => c.kind === kind) ?? CATALOG[0]!;

export const SWATCHES = [
  "#f2efe9", "#e3d7c3", "#d9cfc0", "#cfc4b2", "#b8a88e",
  "#9aa88f", "#6d7f63", "#43584c", "#2e4038",
  "#c98a6b", "#b56545", "#8f4a32",
  "#d9b26a", "#b08a4f", "#8a6844", "#5f4630",
  "#a8b6c4", "#5b7186", "#31435c",
  "#8e8e93", "#4a4a4f", "#26262a",
  "#e5c8c0", "#c49a92",
];

export const WALL_COLORS: { name: string; value: string }[] = [
  { name: "Warm ivory", value: "#f1eadd" },
  { name: "Gallery white", value: "#f7f5f0" },
  { name: "Sage mist", value: "#ccd2c0" },
  { name: "Clay blush", value: "#e3c9b8" },
  { name: "Sandstone", value: "#ddcdb2" },
  { name: "Deep forest", value: "#3c4f43" },
  { name: "Ink navy", value: "#2c3a4d" },
  { name: "Charcoal", value: "#3a3a3e" },
];

export const FLOORS: { id: string; name: string; swatch: string }[] = [
  { id: "oak", name: "Natural oak", swatch: "#c8a678" },
  { id: "walnut", name: "Smoked walnut", swatch: "#6e5138" },
  { id: "herringbone", name: "Herringbone", swatch: "#b9925e" },
  { id: "marble", name: "Marble stone tiles", swatch: "#ece9e2" },
  { id: "concrete", name: "Polished concrete", swatch: "#a9a49b" },
];

export const MOODS: { id: Mood; name: string; note: string }[] = [
  { id: "morning", name: "Morning", note: "Cool daylight, crisp shadows" },
  { id: "golden", name: "Golden hour", note: "Low warm sun, long raking light" },
  { id: "evening", name: "Evening", note: "Dusk blue, lamps take over" },
  { id: "night", name: "Night", note: "Candle-lit calm, city glow" },
];

let seq = 0;
export const newId = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;

const it = (kind: string, x: number, z: number, rot: number, color?: string): Item => ({
  id: newId(),
  kind,
  x,
  z,
  rot,
  color: color ?? kindMeta(kind).defaultColor,
});

export function starterDesign(): DesignState {
  return {
    wall: "#f1eadd",
    floor: "oak",
    mood: "morning",
    wallFinish: "plaster",
    cabinet: "#43584c",
    items: [
      it("rug", -3.55, 0.55, 90),
      it("sofa", -1.95, 0.55, -90),
      it("coffeeTable", -3.6, 0.55, 90),
      it("tvUnit", -5.62, 0.55, 90),
      it("armchair", -4.05, 2.5, -125),
      it("floorLamp", -1.5, 2.2, 180),
      it("plant", -5.4, -3.75, 0),
      it("bookshelf", -3.6, -4.12, 0),
      it("sideboard", -2.6, 4.08, 180, "#5f4630"),
      it("diningTable", 0.95, 2.35, 0),
      it("island", 4.25, 2.3, 90),
      it("plant", 5.45, -0.05, 0, "#43584c"),
      it("rug", 3.7, -2.15, 0, "#d8cbb4"),
      it("bed", 3.7, -3.05, 0),
      it("nightstand", 2.42, -4.05, 0),
      it("nightstand", 4.98, -4.05, 0),
      it("wardrobe", 5.58, -1.55, -90),
      it("desk", 1.92, -3.35, 90),
      it("bench", 3.7, -1.28, 0),
      it("tub", 0.4, -3.95, 0),
      it("vanity", 1.02, -2.55, -90),
      it("ottoman", -2.1, 2.45, -90),
    ],
  };
}

export type Preset = {
  id: string;
  name: string;
  note: string;
  wall: string;
  floor: string;
  mood: Mood;
  palette: Record<string, string>; // kind -> colour
  dots: string[];
};

const UPHOLSTERY = ["sofa", "bed", "bench"];
const WOOD = ["coffeeTable", "tvUnit", "bookshelf", "sideboard", "diningTable", "nightstand", "desk"];
function palette(upholstery: string, chair: string, wood: string, rug: string, accent: string, cabinet: string): Record<string, string> {
  const p: Record<string, string> = {};
  for (const k of UPHOLSTERY) p[k] = upholstery;
  for (const k of WOOD) p[k] = wood;
  p.armchair = chair;
  p.rug = rug;
  p.floorLamp = accent;
  p.plant = accent;
  p.island = cabinet;
  p.vanity = cabinet;
  p.wardrobe = upholstery;
  p.tub = "#f2efe9";
  return p;
}

export const PRESETS: Preset[] = [
  {
    id: "scandi", name: "Scandinavian Light", note: "Pale oak, oatmeal wool, sage accents",
    wall: "#f7f5f0", floor: "oak", mood: "morning",
    palette: palette("#e3d7c3", "#9aa88f", "#b9925e", "#efe7d8", "#a9603f", "#9aa88f"),
    dots: ["#f7f5f0", "#e3d7c3", "#9aa88f", "#b9925e"],
  },
  {
    id: "japandi", name: "Japandi Calm", note: "Warm minimalism, walnut and clay",
    wall: "#f1eadd", floor: "walnut", mood: "golden",
    palette: palette("#d9cfc0", "#b56545", "#6e5138", "#e3d7c3", "#b08a4f", "#43584c"),
    dots: ["#f1eadd", "#d9cfc0", "#b56545", "#6e5138"],
  },
  {
    id: "luxe", name: "Modern Luxe", note: "Marble, brass and deep forest green",
    wall: "#e8e2d4", floor: "marble", mood: "evening",
    palette: palette("#43584c", "#b08a4f", "#3a2e22", "#d8cbb4", "#b08a4f", "#2e4038"),
    dots: ["#43584c", "#b08a4f", "#ece9e2", "#26262a"],
  },
  {
    id: "midnight", name: "Midnight Editorial", note: "Ink walls, navy velvet, candlelight",
    wall: "#2c3a4d", floor: "herringbone", mood: "night",
    palette: palette("#31435c", "#c49a92", "#5f4630", "#5b7186", "#b08a4f", "#26262a"),
    dots: ["#2c3a4d", "#31435c", "#c49a92", "#b08a4f"],
  },
];

export function applyPreset(state: DesignState, preset: Preset): DesignState {
  return {
    ...state,
    wall: preset.wall,
    floor: preset.floor,
    mood: preset.mood,
    items: state.items.map((item) => ({
      ...item,
      color: preset.palette[item.kind] ?? item.color,
    })),
  };
}

export const formatINR = (n: number) =>
  n >= 100000
    ? `₹${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 2)} lakh`
    : `₹${n.toLocaleString("en-IN")}`;
