import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Armchair, Bath, BedDouble, BookOpen, Building2, Camera, Check, ChevronDown, Coffee, Copy,
  DoorClosed, Flower2, Footprints, House, Lamp, Layers, Monitor, Move3d, Orbit, Pause, Play,
  Plus, Presentation, Redo2, RotateCw, Route, Save, Sofa, Sparkles, Sun, Trash2, Tv,
  Undo2, UtensilsCrossed, Wand2, Wine, X, type LucideIcon,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";

const FIELDS = actionFields<typeof Actions>();
import { Engine, type ExteriorView, type Mode, type TourInfo } from "./designer/engine";
import type { AssetProgress } from "./designer/assets";
import {
  CABINET_COLORS, CATALOG, FINISHES, FLOORS, MOODS, PRESETS, SWATCHES, WALL_COLORS,
  WALL_FINISHES, applyPreset, formatINR, kindMeta, newId, starterDesign,
  type DesignState, type Finish, type Item, type Mood, type WallFinish,
} from "./designer/catalog";

type Tab = "ai" | "add" | "style" | "room" | "saved";

const KIND_ICONS: Record<string, LucideIcon> = {
  sofa: Sofa, armchair: Armchair, coffeeTable: Coffee, tvUnit: Tv, rug: Layers,
  floorLamp: Lamp, plant: Flower2, bookshelf: BookOpen, sideboard: Layers,
  diningTable: UtensilsCrossed, island: UtensilsCrossed, bed: BedDouble, nightstand: Lamp,
  wardrobe: DoorClosed, desk: Monitor, bench: Sofa, tub: Bath, vanity: Sparkles,
  ottoman: Sofa, divider: Layers, console: Lamp, barCart: Wine,
};

const SPAWN: Record<string, [number, number, number]> = {
  sofa: [-3.4, 0.6, -90], armchair: [-3.4, 2.6, -140], coffeeTable: [-3.6, 0.6, 90],
  tvUnit: [-5.6, 0.6, 90], rug: [-3.5, 0.6, 90], floorLamp: [-5.3, 3.6, 0],
  plant: [-5.4, -3.7, 0], bookshelf: [-3.6, -4.1, 0], sideboard: [-2.6, 4.05, 180],
  diningTable: [0.95, 2.35, 0], island: [4.25, 2.3, 90], bed: [3.7, -3.05, 0],
  nightstand: [2.45, -4.05, 0], wardrobe: [5.58, -1.55, -90], desk: [1.95, -3.35, 90],
  bench: [3.7, -1.3, 0], tub: [0.4, -3.95, 0], vanity: [1.02, -2.55, -90],
  ottoman: [-2.15, 2.35, -90], divider: [-0.75, 1.7, 90], console: [2.3, 4.12, 180],
  barCart: [2.85, 0.25, -90],
};

export function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const queryClient = useQueryClient();

  const [design, setDesign] = useState<DesignState>(() => starterDesign());
  const [past, setPast] = useState<DesignState[]>([]);
  const [future, setFuture] = useState<DesignState[]>([]);
  const [mode, setMode] = useState<Mode>("walk");
  const [tab, setTab] = useState<Tab | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("The Residence");
  const [savedId, setSavedId] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [tour, setTour] = useState<TourInfo | null>(null);
  const [tourPlaying, setTourPlaying] = useState(true);
  const [roomFilter, setRoomFilter] = useState("All");
  const [hintSeen, setHintSeen] = useState(false);
  const [aiReq, setAiReq] = useState("");
  const [aiBudget, setAiBudget] = useState(0);
  const [aiHousehold, setAiHousehold] = useState<string[]>([]);
  const [aiResult, setAiResult] = useState<{ name: string; rationale: string; tips: string[]; total: number } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [assets, setAssets] = useState<AssetProgress | null>(null);
  const [exteriorView, setExteriorView] = useState<ExteriorView>("street");
  const lastInteriorMode = useRef<Mode>("walk");

  const designRef = useRef(design);
  designRef.current = design;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3200);
  }, []);

  const commit = useCallback((next: DesignState) => {
    setPast((p) => [...p.slice(-49), designRef.current]);
    setFuture([]);
    setDesign(next);
    setDirty(true);
  }, []);

  const undo = useCallback(() => {
    setPast((p) => {
      const prev = p[p.length - 1];
      if (!prev) return p;
      setFuture((f) => [designRef.current, ...f]);
      setDesign(prev);
      setDirty(true);
      return p.slice(0, -1);
    });
  }, []);
  const redo = useCallback(() => {
    setFuture((f) => {
      const next = f[0];
      if (!next) return f;
      setPast((p) => [...p, designRef.current]);
      setDesign(next);
      setDirty(true);
      return f.slice(1);
    });
  }, []);

  /* engine lifecycle */
  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new Engine(containerRef.current, {
      onSelect: (id) => setSelectedId(id),
      onItemMoved: (id, x, z) => {
        const cur = designRef.current;
        commit({ ...cur, items: cur.items.map((i) => (i.id === id ? { ...i, x, z } : i)) });
      },
      onTour: (info) => setTour(info),
      onAssets: (p) => setAssets(p),
    });
    engineRef.current = engine;
    engine.setDesign(designRef.current);
    return () => { engine.dispose(); engineRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { engineRef.current?.setDesign(design); }, [design]);
  useEffect(() => {
    engineRef.current?.setMode(mode);
    if (mode !== "exterior" && mode !== "present") lastInteriorMode.current = mode;
  }, [mode]);
  useEffect(() => { engineRef.current?.setExteriorView(exteriorView); }, [exteriorView]);

  const selected: Item | null = design.items.find((i) => i.id === selectedId) ?? null;
  const budget = useMemo(() => design.items.reduce((s, i) => s + kindMeta(i.kind).price, 0), [design.items]);

  const patchItem = (id: string, patch: Partial<Item>) =>
    commit({ ...design, items: design.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });

  const addItem = (kind: string) => {
    const meta = kindMeta(kind);
    const [sx, sz, rot] = SPAWN[kind] ?? [0, 0, 0];
    const same = design.items.filter((i) => i.kind === kind).length;
    const item: Item = {
      id: newId(), kind,
      x: Math.max(-5.4, Math.min(5.4, sx + (same % 3) * 0.55)),
      z: Math.max(-4, Math.min(4, sz + (same % 2) * 0.55)),
      rot, color: meta.defaultColor,
    };
    commit({ ...design, items: [...design.items, item] });
    setSelectedId(item.id);
    engineRef.current?.select(item.id, false);
    showToast(`${meta.name} added — drag it into place`);
  };

  const duplicateSelected = () => {
    if (!selected) return;
    const copy: Item = { ...selected, id: newId(), x: Math.min(5.4, selected.x + 0.6), z: Math.min(4, selected.z + 0.6) };
    commit({ ...design, items: [...design.items, copy] });
    setSelectedId(copy.id);
    engineRef.current?.select(copy.id, false);
  };

  const deleteSelected = useCallback(() => {
    const id = selectedId;
    if (!id) return;
    commit({ ...designRef.current, items: designRef.current.items.filter((i) => i.id !== id) });
    setSelectedId(null);
  }, [selectedId, commit]);

  /* keyboard */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && mode === "design") deleteSelected();
      else if (e.key.toLowerCase() === "r" && selected && mode === "design") patchItem(selected.id, { rot: (selected.rot + 45) % 360 });
      else if (e.key === "Escape") { setSelectedId(null); engineRef.current?.select(null, false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undo, redo, deleteSelected, selected, mode, design]);

  /* saved designs */
  const saved = useQuery({ queryKey: ["designs"], queryFn: () => api.listDesigns({}) });
  const save = useMutation({
    mutationFn: () => api.saveDesign({ id: savedId, name: name.trim() || "Untitled home", data: JSON.stringify(design) }),
    onSuccess: (res) => {
      setSavedId(res.id);
      setDirty(false);
      queryClient.invalidateQueries({ queryKey: ["designs"] });
      showToast(`Saved “${name.trim() || "Untitled home"}”`);
    },
    onError: (err) => showToast(`Couldn't save: ${err instanceof Error ? err.message : "try again"}`),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteDesign({ id }),
    onSuccess: (_r, id) => {
      if (id === savedId) setSavedId(null);
      queryClient.invalidateQueries({ queryKey: ["designs"] });
      showToast("Design deleted");
    },
    onError: () => showToast("Couldn't delete that design"),
  });

  const loadDesign = (row: { id: number; name: string; data: string }) => {
    try {
      const parsed = JSON.parse(row.data) as DesignState;
      if (!parsed || !Array.isArray(parsed.items)) throw new Error("bad data");
      commit({
        wall: parsed.wall ?? "#f1eadd",
        floor: parsed.floor ?? "oak",
        mood: (MOODS.some((m) => m.id === parsed.mood) ? parsed.mood : "golden") as Mood,
        wallFinish: parsed.wallFinish ?? "plaster",
        cabinet: parsed.cabinet ?? "#43584c",
        items: parsed.items.filter((i) => i && typeof i.kind === "string"),
      });
      setName(row.name);
      setSavedId(row.id);
      setDirty(false);
      setSelectedId(null);
      showToast(`Opened “${row.name}”`);
    } catch {
      showToast("That saved design couldn't be read");
    }
  };

  const designSummary = () =>
    `Wall ${design.wall} (${design.wallFinish ?? "plaster"}), floor ${design.floor}, kitchen cabinets ${design.cabinet ?? "#43584c"}, time of day ${design.mood}. Pieces: ` +
    design.items.map((i) => `${kindMeta(i.kind).name} ${i.color}${i.finish && i.finish !== "fabric" ? ` ${i.finish}` : ""}${i.scale && i.scale !== 1 ? ` x${i.scale}` : ""}`).join("; ") +
    `. Estimated total ${formatINR(budget)}.`;

  const ai = useMutation({
    mutationFn: (input: { requirement: string; mode: "generate" | "refine" | "review" }) =>
      api.designWithAI({
        requirement: input.requirement,
        budget: aiBudget,
        household: aiHousehold,
        mode: input.mode,
        current: designSummary(),
      }),
    onSuccess: (res, input) => {
      setAiError(null);
      setAiResult({ name: res.name, rationale: res.rationale, tips: res.tips, total: res.total });
      if (res.design) {
        commit({
          wall: res.design.wall,
          floor: res.design.floor,
          mood: res.design.mood as Mood,
          wallFinish: res.design.wallFinish as WallFinish,
          cabinet: res.design.cabinet,
          items: res.design.items.map((i) => ({
            id: newId(), kind: i.kind, x: i.x, z: i.z, rot: i.rot,
            color: i.color, scale: i.scale, finish: i.finish as Finish,
          })),
        });
        setName(res.name);
        setSavedId(null);
        setSelectedId(null);
        showToast(input.mode === "refine" ? "AI refined your home" : `AI designed “${res.name}”`);
      }
    },
    onError: (err) => setAiError(err instanceof Error ? err.message : "The AI designer couldn't finish — try again."),
  });

  const runAI = (mode: "generate" | "refine" | "review", requirement?: string) => {
    const req = (requirement ?? aiReq).trim();
    if (req.length < 3) {
      setAiError("Tell the AI what you need first — a style, a problem to solve, who lives here…");
      return;
    }
    setAiError(null);
    ai.mutate({ requirement: req, mode });
  };

  const screenshot = () => {
    const url = engineRef.current?.screenshot();
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(name.trim() || "my-home").replace(/\s+/g, "-").toLowerCase()}.png`;
    a.click();
    showToast("Snapshot saved as PNG");
  };

  const enterPresent = () => { setMode("present"); setTourPlaying(true); setTab(null); };

  const rooms = ["All", ...Array.from(new Set(CATALOG.map((c) => c.room)))];
  const catalogShown = CATALOG.filter((c) => roomFilter === "All" || c.room === roomFilter);

  return (
    <div className="fixed inset-0 overflow-hidden bg-[var(--bg)] text-[var(--text)] select-none">
      <div ref={containerRef} className="absolute inset-0" aria-label="3D home canvas" />

      {/* soft vignette for cinematic depth */}
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 46%, transparent 66%, rgba(20,18,16,0.14) 100%)" }} />

      {mode !== "present" && (
        <>
          {/* ---------- top bar ---------- */}
          <header className="absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 px-3 pt-safe sm:px-5">
            <div className="glass rise mt-3 min-w-0 flex-1 rounded-2xl px-4 py-2.5 sm:flex-none">
              <p className="text-[9px] font-semibold tracking-[0.2em] whitespace-nowrap text-[var(--dim)] sm:text-[10px] sm:tracking-[0.28em]"><span className="hidden sm:inline">ATELIER · </span>3D HOME DESIGNER</p>
              <input
                {...FIELDS.saveDesign.name}
                aria-label="Design name"
                value={name}
                onChange={(e) => { setName(e.target.value); setDirty(true); }}
                className="font-display w-full bg-transparent text-[19px] leading-6 font-semibold italic outline-none sm:w-64 sm:text-[24px]"
              />
              <p className="mt-0.5 text-[11px] whitespace-nowrap text-[var(--dim)] sm:text-xs">
                <span className="hidden sm:inline">108 m² · </span>{design.items.length} pieces · {formatINR(budget)}
                {dirty && savedId ? " · unsaved changes" : ""}
              </p>
            </div>
            <div className="rise mt-3 flex shrink-0 items-center gap-2">
              <div className="glass flex rounded-full p-1">
                <button type="button" aria-label="Undo" disabled={past.length === 0} onClick={undo}
                  className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-black/5 disabled:opacity-30">
                  <Undo2 size={17} />
                </button>
                <button type="button" aria-label="Redo" disabled={future.length === 0} onClick={redo}
                  className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-black/5 disabled:opacity-30">
                  <Redo2 size={17} />
                </button>
                <button type="button" aria-label="Save snapshot image" onClick={screenshot}
                  className="hidden h-9 w-9 place-items-center rounded-full transition hover:bg-black/5 min-[420px]:grid">
                  <Camera size={17} />
                </button>
              </div>
              <button type="button" onClick={() => save.mutate()} disabled={save.isPending}
                className="flex h-11 items-center gap-2 rounded-full bg-[#1c1a17] px-4 text-sm font-semibold text-[#f6efe2] shadow-lg transition hover:bg-[#33302a] disabled:opacity-60">
                {save.isPending ? <span className="animate-pulse">Saving…</span> : <><Save size={16} /> Save</>}
              </button>
            </div>
          </header>

          {/* ---------- hint ---------- */}
          {mode === "design" && !hintSeen && (
            <button type="button" onClick={() => setHintSeen(true)}
              className="glass-dark rise absolute bottom-44 left-1/2 z-20 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-center text-xs sm:bottom-40 sm:whitespace-nowrap">
              <Move3d size={14} className="shrink-0 text-[#e8c98f]" />
              <span className="sm:hidden">Drag furniture to move it · pinch to zoom</span>
              <span className="hidden sm:inline">Drag furniture to move it · drag space to orbit · pinch to zoom</span>
              <X size={13} className="opacity-60" />
            </button>
          )}
          {mode === "walk" && !hintSeen && (
            <button type="button" onClick={() => setHintSeen(true)}
              className="glass-dark rise absolute top-32 left-1/2 z-20 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-center text-xs sm:top-auto sm:bottom-40 sm:whitespace-nowrap">
              Drag to look around · pads or WASD to walk
              <X size={13} className="opacity-60" />
            </button>
          )}

          {mode === "exterior" && !hintSeen && (
            <button type="button" onClick={() => setHintSeen(true)}
              className="glass-dark rise absolute bottom-44 left-1/2 z-20 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-center text-xs sm:bottom-40 sm:whitespace-nowrap">
              Drag to orbit the home · pinch to zoom · Street for eye level
              <X size={13} className="opacity-60" />
            </button>
          )}

          {/* ---------- selected item editor ---------- */}
          {mode === "design" && selected && (
            <div className="glass rise absolute bottom-44 left-3 z-20 w-[calc(100%-1.5rem)] max-w-sm rounded-3xl p-4 sm:bottom-40 sm:left-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-[22px] leading-6 font-semibold italic">{kindMeta(selected.kind).name}</p>
                  <p className="text-xs text-[var(--dim)]">{kindMeta(selected.kind).blurb} · {formatINR(kindMeta(selected.kind).price)}</p>
                </div>
                <button type="button" aria-label="Deselect" onClick={() => { setSelectedId(null); engineRef.current?.select(null, false); }}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-black/5">
                  <X size={16} />
                </button>
              </div>
              <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-1" aria-label="Colour swatches">
                {SWATCHES.map((c) => (
                  <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => patchItem(selected.id, { color: c })}
                    className={`h-8 w-8 shrink-0 rounded-full border transition ${selected.color === c ? "scale-110 border-[#1c1a17] ring-2 ring-[#b08a4f]/60" : "border-black/10 hover:scale-105"}`}
                    style={{ background: c }} />
                ))}
                <label className="relative grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border border-dashed border-[#b08a4f] text-[#8f6d3a]" title="Custom colour">
                  <Plus size={14} />
                  <input type="color" aria-label="Custom colour" value={selected.color}
                    onChange={(e) => patchItem(selected.id, { color: e.target.value })}
                    className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
              </div>
              <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1" aria-label="Material finish">
                {FINISHES.map((f) => (
                  <button key={f.id} type="button" aria-pressed={(selected.finish ?? "fabric") === f.id}
                    onClick={() => patchItem(selected.id, { finish: f.id })}
                    className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition ${(selected.finish ?? "fabric") === f.id ? "bg-[#43584c] text-[#f6efe2]" : "border border-[var(--border)] hover:bg-black/5"}`}>
                    {f.name}
                  </button>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="flex justify-between text-[11px] font-semibold tracking-wider text-[var(--dim)]">
                    SIZE <span>{Math.round((selected.scale ?? 1) * 100)}%</span>
                  </span>
                  <input type="range" aria-label="Piece size" min={70} max={140} step={5}
                    value={Math.round((selected.scale ?? 1) * 100)}
                    onChange={(e) => patchItem(selected.id, { scale: Number(e.target.value) / 100 })}
                    className="w-full accent-[#b08a4f]" />
                </label>
                <label className="block">
                  <span className="flex justify-between text-[11px] font-semibold tracking-wider text-[var(--dim)]">
                    ANGLE <span>{((selected.rot % 360) + 360) % 360}°</span>
                  </span>
                  <input type="range" aria-label="Piece angle" min={0} max={360} step={5}
                    value={((selected.rot % 360) + 360) % 360}
                    onChange={(e) => patchItem(selected.id, { rot: Number(e.target.value) })}
                    className="w-full accent-[#b08a4f]" />
                </label>
              </div>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => patchItem(selected.id, { rot: (selected.rot + 45) % 360 })}
                  className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1c1a17] text-sm font-medium text-[#f6efe2] transition hover:bg-[#33302a]">
                  <RotateCw size={15} /> Rotate
                </button>
                <button type="button" onClick={duplicateSelected}
                  className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] text-sm font-medium transition hover:bg-black/5">
                  <Copy size={15} /> Duplicate
                </button>
                <button type="button" aria-label="Delete selected piece" onClick={deleteSelected}
                  className="grid h-10 w-11 place-items-center rounded-full border border-[#b56545]/40 text-[#b56545] transition hover:bg-[#b56545]/10">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          )}

          {/* ---------- side panel ---------- */}
          {(mode === "design" || mode === "exterior") && tab && (
            <aside className="glass rise absolute right-3 bottom-44 left-3 z-20 flex max-h-[46vh] flex-col rounded-3xl sm:right-5 sm:bottom-40 sm:left-auto sm:max-h-[calc(100%-11rem)] sm:w-[340px]">
              <div className="flex items-center justify-between px-5 pt-4 pb-2">
                <h2 className="font-display text-[24px] leading-6 font-semibold italic">
                  {tab === "ai" ? "AI designer" : tab === "add" ? "Furniture library" : tab === "style" ? "Style & light" : tab === "room" ? "Walls & floors" : "Saved homes"}
                </h2>
                <button type="button" aria-label="Close panel" onClick={() => setTab(null)}
                  className="grid h-8 w-8 place-items-center rounded-full hover:bg-black/5">
                  <ChevronDown size={17} />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                {tab === "ai" && (
                  <>
                    <p className="text-[13px] leading-5 text-[var(--dim)]">
                      Describe your requirement — style, budget, who lives here, problems to solve — and the AI
                      composes the whole home: layout, palette, finishes and light. Everything stays editable after.
                    </p>
                    <label className="mt-3 block">
                      <span className="text-xs font-semibold tracking-[0.14em] text-[var(--dim)]">YOUR REQUIREMENT</span>
                      <textarea
                        {...FIELDS.designWithAI.requirement}
                        aria-label="Describe your design requirement"
                        value={aiReq}
                        onChange={(e) => setAiReq(e.target.value)}
                        rows={3}
                        placeholder="e.g. Warm Japandi home for a couple working from home, lots of plants, calm bedroom, no TV wall…"
                        className="mt-1.5 w-full resize-none rounded-2xl border border-[var(--border)] bg-white/70 px-3.5 py-3 text-sm leading-5 outline-none placeholder:text-[var(--dim)]/70 focus:border-[#b08a4f]"
                      />
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[
                        "Luxury hotel-suite feel, dark and moody",
                        "Bright Scandinavian family home, kid-friendly",
                        "Indian contemporary with brass and deep green",
                        "Minimal Japandi, calm and uncluttered",
                        "Work-from-home studio with a reading corner",
                        "Entertaining-first: bar, big dining, lounge seating",
                      ].map((idea) => (
                        <button key={idea} type="button" onClick={() => setAiReq(idea)}
                          className="rounded-full border border-[var(--border)] bg-white/50 px-2.5 py-1.5 text-[11px] leading-4 font-medium transition hover:border-[#b08a4f]/60 hover:bg-white/90">
                          {idea}
                        </button>
                      ))}
                    </div>
                    <p className="mt-4 text-xs font-semibold tracking-[0.14em] text-[var(--dim)]">HOUSEHOLD</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {["Couple", "Kids", "Elders / parents", "Work from home", "Pet", "Frequent guests", "Vastu-friendly"].map((h) => {
                        const on = aiHousehold.includes(h);
                        return (
                          <button key={h} type="button" aria-pressed={on}
                            onClick={() => setAiHousehold(on ? aiHousehold.filter((x) => x !== h) : [...aiHousehold, h])}
                            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${on ? "bg-[#43584c] text-[#f6efe2]" : "border border-[var(--border)] bg-white/50 hover:bg-white/90"}`}>
                            {h}
                          </button>
                        );
                      })}
                    </div>
                    <label className="mt-4 block">
                      <span className="text-xs font-semibold tracking-[0.14em] text-[var(--dim)]">FURNITURE BUDGET</span>
                      <select aria-label="Furniture budget" value={aiBudget} onChange={(e) => setAiBudget(Number(e.target.value))}
                        className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border)] bg-white/70 px-3 text-sm font-medium outline-none focus:border-[#b08a4f]">
                        <option value={0}>No strict budget</option>
                        <option value={300000}>Up to ₹3 lakh</option>
                        <option value={500000}>Up to ₹5 lakh</option>
                        <option value={800000}>Up to ₹8 lakh</option>
                        <option value={1200000}>Up to ₹12 lakh</option>
                        <option value={2000000}>Up to ₹20 lakh</option>
                      </select>
                    </label>
                    <button type="button" disabled={ai.isPending} onClick={() => runAI("generate")}
                      className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#43584c] via-[#7a6a3f] to-[#b56545] text-sm font-semibold text-white shadow-lg transition hover:brightness-110 disabled:opacity-70">
                      <Wand2 size={17} />
                      {ai.isPending ? "Designing your home…" : "Design my home with AI"}
                    </button>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" disabled={ai.isPending}
                        onClick={() => runAI("refine", aiReq.trim() || "Refine this design: improve the palette, balance and finishing touches without changing its character.")}
                        className="h-10 rounded-full border border-[var(--border)] text-[13px] font-semibold transition hover:bg-black/5 disabled:opacity-60">
                        Refine current
                      </button>
                      <button type="button" disabled={ai.isPending}
                        onClick={() => runAI("review", aiReq.trim() || "Review my current design and tell me what to improve.")}
                        className="h-10 rounded-full border border-[var(--border)] text-[13px] font-semibold transition hover:bg-black/5 disabled:opacity-60">
                        Review current
                      </button>
                    </div>
                    {ai.isPending && (
                      <p className="mt-3 animate-pulse text-center text-xs text-[var(--dim)]">
                        Reading the light, planning circulation, balancing the palette…
                      </p>
                    )}
                    {aiError && <p role="alert" className="mt-3 rounded-2xl bg-[#b56545]/10 px-3.5 py-2.5 text-[13px] leading-5 text-[#8f4a32]">{aiError}</p>}
                    {aiResult && !ai.isPending && (
                      <div className="mt-4 rounded-2xl border border-[#b08a4f]/40 bg-[#b08a4f]/[0.07] p-4">
                        <p className="font-display text-[22px] leading-6 font-semibold italic">{aiResult.name}</p>
                        {aiResult.total > 0 && (
                          <p className="mt-0.5 text-xs font-semibold text-[#8f6d3a]">Estimated furniture total · {formatINR(aiResult.total)}</p>
                        )}
                        <p className="mt-2 text-[13px] leading-5">{aiResult.rationale}</p>
                        <ul className="mt-2.5 space-y-1.5">
                          {aiResult.tips.map((tip) => (
                            <li key={tip} className="flex gap-2 text-[13px] leading-5 text-[var(--dim)]">
                              <Sparkles size={13} className="mt-1 shrink-0 text-[#b08a4f]" />
                              <span>{tip}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-3 text-xs font-semibold tracking-[0.14em] text-[var(--dim)]">REFINE IT</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {[
                            "Make it brighter and airier",
                            "Cut the budget by about 20%",
                            "More seating for guests",
                            "More storage everywhere",
                            "Warmer, cosier, more wood",
                            "Bolder colour, more drama",
                          ].map((r) => (
                            <button key={r} type="button" disabled={ai.isPending} onClick={() => { setAiReq(r); runAI("refine", r); }}
                              className="rounded-full border border-[var(--border)] bg-white/60 px-2.5 py-1.5 text-[11px] leading-4 font-medium transition hover:border-[#b08a4f]/60 hover:bg-white disabled:opacity-60">
                              {r}
                            </button>
                          ))}
                        </div>
                        <p className="mt-3 text-[11px] text-[var(--dim)]">Not feeling it? Undo (top) brings your previous design straight back.</p>
                      </div>
                    )}
                  </>
                )}

                {tab === "add" && (
                  <>
                    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-3">
                      {rooms.map((r) => (
                        <button key={r} type="button" onClick={() => setRoomFilter(r)}
                          className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition ${roomFilter === r ? "bg-[#1c1a17] text-[#f6efe2]" : "border border-[var(--border)] hover:bg-black/5"}`}>
                          {r}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {catalogShown.map((meta) => {
                        const Icon = KIND_ICONS[meta.kind] ?? Sofa;
                        return (
                          <button key={meta.kind} type="button" onClick={() => addItem(meta.kind)}
                            aria-label={`Add ${meta.name}`}
                            className="group rounded-2xl border border-[var(--border)] bg-white/50 p-3 text-left transition hover:border-[#b08a4f]/60 hover:bg-white/80">
                            <span className="flex items-center justify-between">
                              <span className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `${meta.defaultColor}55` }}>
                                <Icon size={18} strokeWidth={1.7} />
                              </span>
                              <Plus size={16} className="text-[var(--dim)] transition group-hover:text-[#b08a4f]" />
                            </span>
                            <span className="mt-2 block text-[13px] leading-4 font-semibold">{meta.name}</span>
                            <span className="mt-0.5 block text-[11px] leading-4 text-[var(--dim)]">{meta.room} · {formatINR(meta.price)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {tab === "style" && (
                  <>
                    <p className="text-xs tracking-[0.18em] text-[var(--dim)]">ONE-TAP LOOKS</p>
                    <div className="mt-2 space-y-2">
                      {PRESETS.map((preset) => (
                        <button key={preset.id} type="button"
                          onClick={() => { commit(applyPreset(design, preset)); showToast(`${preset.name} applied`); }}
                          className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-white/50 p-3 text-left transition hover:border-[#b08a4f]/60 hover:bg-white/80">
                          <span className="flex -space-x-1.5">
                            {preset.dots.map((d) => (
                              <span key={d} className="h-7 w-7 rounded-full border-2 border-[#fcf9f3]" style={{ background: d }} />
                            ))}
                          </span>
                          <span>
                            <span className="block text-sm font-semibold">{preset.name}</span>
                            <span className="block text-xs text-[var(--dim)]">{preset.note}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                    <p className="mt-5 text-xs tracking-[0.18em] text-[var(--dim)]">TIME OF DAY</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {MOODS.map((m) => (
                        <button key={m.id} type="button" onClick={() => commit({ ...design, mood: m.id })}
                          className={`rounded-2xl border p-3 text-left transition ${design.mood === m.id ? "border-[#b08a4f] bg-[#b08a4f]/10" : "border-[var(--border)] bg-white/50 hover:bg-white/80"}`}>
                          <span className="flex items-center gap-1.5 text-sm font-semibold">
                            <Sun size={14} className="text-[#b08a4f]" /> {m.name}
                            {design.mood === m.id && <Check size={14} className="ml-auto text-[#b08a4f]" />}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-[var(--dim)]">{m.note}</span>
                        </button>
                      ))}
                    </div>
                    <button type="button" onClick={enterPresent}
                      className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#b56545] to-[#b08a4f] text-sm font-semibold text-white shadow-lg transition hover:brightness-110">
                      <Presentation size={17} /> Present this home
                    </button>
                    <p className="mt-2 text-center text-[11px] text-[var(--dim)]">A cinematic guided tour, room by room.</p>
                  </>
                )}

                {tab === "room" && (
                  <>
                    <p className="text-xs tracking-[0.18em] text-[var(--dim)]">WALL COLOUR</p>
                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {WALL_COLORS.map((w) => (
                        <button key={w.value} type="button" aria-label={`Wall colour ${w.name}`}
                          onClick={() => commit({ ...design, wall: w.value })}
                          className="text-center">
                          <span className={`block h-11 rounded-xl border transition ${design.wall === w.value ? "border-[#1c1a17] ring-2 ring-[#b08a4f]/60" : "border-black/10 hover:scale-[1.03]"}`}
                            style={{ background: w.value }} />
                          <span className="mt-1 block text-[10px] leading-3 text-[var(--dim)]">{w.name}</span>
                        </button>
                      ))}
                    </div>
                    <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-[#b08a4f]/70 px-3.5 py-2.5">
                      <span className="text-[13px] font-semibold">Custom wall colour</span>
                      <span className="flex items-center gap-2">
                        <span className="text-xs text-[var(--dim)] uppercase">{design.wall}</span>
                        <input type="color" aria-label="Custom wall colour" value={design.wall}
                          onChange={(e) => commit({ ...design, wall: e.target.value })}
                          className="h-9 w-11 cursor-pointer rounded-lg border border-black/10 bg-transparent" />
                      </span>
                    </label>
                    <p className="mt-5 text-xs tracking-[0.18em] text-[var(--dim)]">WALL FINISH</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {WALL_FINISHES.map((f) => (
                        <button key={f.id} type="button" aria-pressed={(design.wallFinish ?? "plaster") === f.id}
                          onClick={() => commit({ ...design, wallFinish: f.id })}
                          className={`rounded-2xl border p-3 text-left transition ${(design.wallFinish ?? "plaster") === f.id ? "border-[#b08a4f] bg-[#b08a4f]/10" : "border-[var(--border)] bg-white/50 hover:bg-white/80"}`}>
                          <span className="block text-sm font-semibold">{f.name}</span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-[var(--dim)]">{f.note}</span>
                        </button>
                      ))}
                    </div>
                    <p className="mt-5 text-xs tracking-[0.18em] text-[var(--dim)]">KITCHEN CABINETS</p>
                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {CABINET_COLORS.map((c) => (
                        <button key={c.value} type="button" aria-label={`Cabinet colour ${c.name}`}
                          onClick={() => commit({ ...design, cabinet: c.value })}
                          className="text-center">
                          <span className={`block h-11 rounded-xl border transition ${(design.cabinet ?? "#43584c") === c.value ? "border-[#1c1a17] ring-2 ring-[#b08a4f]/60" : "border-black/10 hover:scale-[1.03]"}`}
                            style={{ background: c.value }} />
                          <span className="mt-1 block text-[10px] leading-3 text-[var(--dim)]">{c.name}</span>
                        </button>
                      ))}
                    </div>
                    <p className="mt-5 text-xs tracking-[0.18em] text-[var(--dim)]">FLOORING</p>
                    <div className="mt-2 space-y-2">
                      {FLOORS.map((f) => (
                        <button key={f.id} type="button" onClick={() => commit({ ...design, floor: f.id })}
                          className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${design.floor === f.id ? "border-[#b08a4f] bg-[#b08a4f]/10" : "border-[var(--border)] bg-white/50 hover:bg-white/80"}`}>
                          <span className="h-9 w-12 rounded-lg border border-black/10" style={{ background: `repeating-linear-gradient(90deg, ${f.swatch} 0 10px, rgba(0,0,0,0.08) 10px 11px)` }} />
                          <span className="text-sm font-semibold">{f.name}</span>
                          {design.floor === f.id && <Check size={16} className="ml-auto text-[#b08a4f]" />}
                        </button>
                      ))}
                    </div>
                    <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                      {[
                        ["108 m²", "floor area"],
                        [String(design.items.length), "pieces"],
                        [formatINR(budget), "estimate"],
                      ].map(([v, l]) => (
                        <div key={l} className="rounded-2xl border border-[var(--border)] bg-white/50 px-2 py-3">
                          <p className="font-display text-xl leading-5 font-semibold">{v}</p>
                          <p className="mt-0.5 text-[10px] tracking-wider text-[var(--dim)] uppercase">{l}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button type="button"
                        onClick={() => { commit({ ...design, items: [] }); setSelectedId(null); showToast("Room cleared — a blank canvas"); }}
                        className="h-10 flex-1 rounded-full border border-[var(--border)] text-sm font-medium transition hover:bg-black/5">
                        Empty the home
                      </button>
                      <button type="button"
                        onClick={() => { commit(starterDesign()); setSelectedId(null); showToast("Starter layout restored"); }}
                        className="h-10 flex-1 rounded-full border border-[var(--border)] text-sm font-medium transition hover:bg-black/5">
                        Reset starter
                      </button>
                    </div>
                  </>
                )}

                {tab === "saved" && (
                  <>
                    <button type="button" onClick={() => save.mutate()} disabled={save.isPending}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#1c1a17] text-sm font-semibold text-[#f6efe2] transition hover:bg-[#33302a] disabled:opacity-60">
                      <Save size={15} /> {savedId ? "Save changes" : "Save this design"}
                    </button>
                    <button type="button"
                      onClick={() => { commit(starterDesign()); setSavedId(null); setName("Untitled home"); setSelectedId(null); setDirty(false); }}
                      className="mt-2 h-10 w-full rounded-full border border-[var(--border)] text-sm font-medium transition hover:bg-black/5">
                      Start a new home
                    </button>
                    <div className="mt-4 space-y-2">
                      {saved.isPending && <p className="py-4 text-center text-sm text-[var(--dim)]">Loading your homes…</p>}
                      {saved.error && <p className="py-4 text-center text-sm text-[#b56545]">Couldn't load saved designs.</p>}
                      {saved.data?.designs.length === 0 && (
                        <p className="py-4 text-center text-sm text-[var(--dim)]">No saved homes yet — your first masterpiece awaits.</p>
                      )}
                      {saved.data?.designs.map((row) => (
                        <div key={row.id}
                          className={`flex items-center gap-3 rounded-2xl border p-3 ${row.id === savedId ? "border-[#b08a4f] bg-[#b08a4f]/10" : "border-[var(--border)] bg-white/50"}`}>
                          <button type="button" onClick={() => loadDesign(row)} className="min-w-0 flex-1 text-left">
                            <span className="font-display block truncate text-[19px] leading-5 font-semibold italic">{row.name}</span>
                            <span className="block text-[11px] text-[var(--dim)]">
                              {new Date(row.updated_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ·{" "}
                              {new Date(row.updated_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                              {row.id === savedId ? " · open now" : ""}
                            </span>
                          </button>
                          <button type="button" aria-label={`Delete ${row.name}`} onClick={() => remove.mutate(row.id)}
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#b56545] transition hover:bg-[#b56545]/10">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <p className="mt-5 border-t border-[var(--border)] pt-3 text-[11px] leading-4 text-[var(--dim)]">
                      Real 3D models, photo textures &amp; HDRI light from{" "}
                      <a href="https://polyhaven.com/license" target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
                        Poly Haven (CC0)
                      </a>{" "}
                      and{" "}
                      <a href="https://ambientcg.com/view?id=Carpet016" target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
                        ambientCG (CC0)
                      </a>{" "}
                      — free for any use, credited with thanks.
                    </p>
                  </>
                )}
              </div>
            </aside>
          )}

          {/* ---------- walk pads ---------- */}
          {mode === "walk" && <WalkPads onMove={(f, s) => engineRef.current?.setMoveInput(f, s)} />}

          {/* ---------- bottom dock ---------- */}
          <nav className="absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-3 pb-safe" aria-label="Designer modes">
            <div className="glass rise flex items-center gap-1 rounded-full p-1" role="tablist" aria-label="Interior or exterior view">
              <button type="button" role="tab" aria-selected={mode !== "exterior"}
                onClick={() => { if (mode === "exterior") setMode(lastInteriorMode.current); }}
                className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${mode !== "exterior" ? "bg-[#43584c] text-[#f6efe2] shadow" : "hover:bg-black/5"}`}>
                <House size={16} /> Interior
              </button>
              <button type="button" role="tab" aria-selected={mode === "exterior"}
                onClick={() => setMode("exterior")}
                className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${mode === "exterior" ? "bg-[#43584c] text-[#f6efe2] shadow" : "hover:bg-black/5"}`}>
                <Building2 size={16} /> Exterior
              </button>
            </div>
            <div className="glass rise mb-3 flex items-center gap-1 rounded-full p-1.5">
              {mode !== "exterior" ? (
                <>
                  <ModeButton active={mode === "design"} onClick={() => setMode("design")} icon={Move3d} label="Design" />
                  <ModeButton active={mode === "walk"} onClick={() => { setMode("walk"); setTab(null); }} icon={Footprints} label="Walk" />
                  <ModeButton active={false} onClick={enterPresent} icon={Presentation} label="Present" />
                  {mode === "walk" && (
                    <>
                      <span className="mx-1 h-6 w-px bg-[var(--border)]" />
                      <DockTab active={false} onClick={() => { setMode("design"); setTab("ai"); }} icon={Wand2} label="AI" />
                    </>
                  )}
                  {mode === "design" && (
                    <>
                      <span className="mx-1 h-6 w-px bg-[var(--border)]" />
                      <DockTab active={tab === "ai"} onClick={() => setTab(tab === "ai" ? null : "ai")} icon={Wand2} label="AI" />
                      <DockTab active={tab === "add"} onClick={() => setTab(tab === "add" ? null : "add")} icon={Plus} label="Add" />
                      <DockTab active={tab === "style"} onClick={() => setTab(tab === "style" ? null : "style")} icon={Sparkles} label="Style" />
                      <DockTab active={tab === "room"} onClick={() => setTab(tab === "room" ? null : "room")} icon={Layers} label="Room" />
                      <DockTab active={tab === "saved"} onClick={() => setTab(tab === "saved" ? null : "saved")} icon={Save} label="Saved" />
                    </>
                  )}
                </>
              ) : (
                <>
                  <ModeButton active={exteriorView === "street"} onClick={() => setExteriorView("street")} icon={Route} label="Street" />
                  <ModeButton active={exteriorView === "orbit"} onClick={() => setExteriorView("orbit")} icon={Orbit} label="Orbit" />
                  <span className="mx-1 h-6 w-px bg-[var(--border)]" />
                  <DockTab active={tab === "ai"} onClick={() => setTab(tab === "ai" ? null : "ai")} icon={Wand2} label="AI" />
                  <DockTab active={tab === "style"} onClick={() => setTab(tab === "style" ? null : "style")} icon={Sparkles} label="Style" />
                  <DockTab active={tab === "room"} onClick={() => setTab(tab === "room" ? null : "room")} icon={Layers} label="Room" />
                  <DockTab active={tab === "saved"} onClick={() => setTab(tab === "saved" ? null : "saved")} icon={Save} label="Saved" />
                </>
              )}
            </div>
          </nav>
        </>
      )}

      {/* ---------- present mode ---------- */}
      {mode === "present" && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/45 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/55 to-transparent" />
          <div className="absolute top-0 right-0 z-20 flex gap-2 px-4 pt-safe">
            <div className="mt-3 flex gap-2">
              <button type="button" aria-label={tourPlaying ? "Pause tour" : "Play tour"}
                onClick={() => { const next = !tourPlaying; setTourPlaying(next); engineRef.current?.setTourPlaying(next); }}
                className="glass-dark grid h-11 w-11 place-items-center rounded-full transition hover:brightness-125">
                {tourPlaying ? <Pause size={17} /> : <Play size={17} />}
              </button>
              <button type="button" aria-label="Restart tour"
                onClick={() => { engineRef.current?.restartTour(); setTourPlaying(true); }}
                className="glass-dark grid h-11 w-11 place-items-center rounded-full transition hover:brightness-125">
                <RotateCw size={16} />
              </button>
              <button type="button" onClick={() => setMode("design")}
                className="glass-dark flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition hover:brightness-125">
                <X size={15} /> Exit tour
              </button>
            </div>
          </div>
          {tour && (
            <div key={tour.index} className="caption-in absolute bottom-0 left-0 z-20 max-w-xl px-5 pb-safe sm:px-10">
              <div className="mb-8">
                <p className="text-[10px] font-semibold tracking-[0.34em] text-[#e8c98f]">
                  {name.toUpperCase()} · {tour.index + 1} / 8
                </p>
                <h2 className="font-display mt-1 text-5xl leading-[1.02] font-semibold text-[#fdf8ec] italic sm:text-6xl">{tour.title}</h2>
                <p className="mt-2 max-w-md text-[15px] leading-6 text-[#f0e6d2]/90">{tour.caption}</p>
                <div className="mt-5 flex gap-1.5">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <span key={i} className={`h-1 rounded-full transition-all duration-700 ${i === tour.index ? "w-9 bg-[#e8c98f]" : i < tour.index ? "w-4 bg-white/70" : "w-4 bg-white/30"}`} />
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ---------- asset loading ---------- */}
      {assets && !assets.done && (
        <div role="status" aria-label="Loading real 3D models"
          className="glass-dark toast-in absolute top-28 left-1/2 z-40 w-[min(320px,88vw)] -translate-x-1/2 rounded-2xl px-4 py-3 sm:top-24">
          <p className="flex items-center justify-between text-xs font-semibold">
            <span>Loading real models &amp; photo textures</span>
            <span>{Math.round((assets.loaded / assets.total) * 100)}%</span>
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-[#e8c98f] transition-all duration-500"
              style={{ width: `${Math.round((assets.loaded / assets.total) * 100)}%` }} />
          </div>
          <p className="mt-1.5 truncate text-[11px] text-white/70">{assets.label} · pieces swap in as they arrive</p>
        </div>
      )}
      {assets?.done && assets.failed > 0 && (
        <div role="status" className="glass-dark toast-in absolute top-28 left-1/2 z-40 -translate-x-1/2 rounded-full px-4 py-2 text-xs whitespace-nowrap sm:top-24">
          {assets.failed} model{assets.failed > 1 ? "s" : ""} couldn't load — fallback shown for those pieces
        </div>
      )}

      {/* ---------- toast ---------- */}
      {toast && (
        <div role="status" className="glass-dark toast-in absolute top-24 left-1/2 z-40 -translate-x-1/2 rounded-full px-4 py-2.5 text-sm whitespace-nowrap sm:top-6">
          {toast}
        </div>
      )}
    </div>
  );
}

function ModeButton({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: LucideIcon; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition sm:px-4 ${active ? "bg-[#1c1a17] text-[#f6efe2] shadow" : "hover:bg-black/5"}`}>
      <Icon size={16} />
      <span className="hidden min-[420px]:inline">{label}</span>
    </button>
  );
}

function DockTab({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: LucideIcon; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} aria-label={`${label} panel`}
      className={`flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition ${active ? "bg-[#b08a4f]/20 text-[#8f6d3a]" : "text-[var(--dim)] hover:bg-black/5"}`}>
      <Icon size={16} />
      <span className="hidden md:inline">{label}</span>
    </button>
  );
}

function WalkPads({ onMove }: { onMove: (f: number, s: number) => void }) {
  const state = useRef({ f: 0, s: 0 });
  const set = (f: number, s: number) => { state.current = { f, s }; onMove(f, s); };
  const pad = (label: string, f: number, s: number, glyph: string) => (
    <button type="button" aria-label={label}
      className="glass-dark grid h-14 w-14 touch-none place-items-center rounded-full text-lg transition active:scale-95 active:bg-[#b08a4f]/50"
      onPointerDown={(e) => { e.preventDefault(); set(f, s); }}
      onPointerUp={() => set(0, 0)}
      onPointerLeave={() => set(0, 0)}
      onPointerCancel={() => set(0, 0)}
      onContextMenu={(e) => e.preventDefault()}>
      {glyph}
    </button>
  );
  return (
    <>
      <div className="absolute bottom-44 left-4 z-20 flex flex-col items-center gap-2 pb-safe sm:bottom-40">
        {pad("Walk forward", 1, 0, "↑")}
        {pad("Walk backward", -1, 0, "↓")}
      </div>
      <div className="absolute right-4 bottom-44 z-20 flex items-center gap-2 pb-safe sm:bottom-40">
        {pad("Strafe left", 0, -1, "←")}
        {pad("Strafe right", 0, 1, "→")}
      </div>
    </>
  );
}
