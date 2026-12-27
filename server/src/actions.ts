import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const designShape = z.object({
  id: z.number(),
  name: z.string(),
  data: z.string(),
  updated_at: z.string(),
});


/* ------------------------------ AI designer ------------------------------ */

// Placement slots on the fixed 12m x 9m floor plan. The model composes by
// choosing pieces, colours and finishes per slot; coordinates stay sane.
const SLOTS: Record<string, { x: number; z: number; rot: number; zone: string; fits: string }> = {
  "living-rug": { x: -3.55, z: 0.55, rot: 90, zone: "Living", fits: "rug" },
  "living-sofa": { x: -1.95, z: 0.55, rot: -90, zone: "Living", fits: "sofa" },
  "living-tv": { x: -5.62, z: 0.55, rot: 90, zone: "Living", fits: "tvUnit or bookshelf or sideboard" },
  "living-coffee": { x: -3.6, z: 0.55, rot: 90, zone: "Living", fits: "coffeeTable or ottoman" },
  "living-chair": { x: -3.5, z: 3.15, rot: -140, zone: "Living", fits: "armchair" },
  "living-chair-2": { x: -3.45, z: -2.1, rot: 140, zone: "Living", fits: "armchair or ottoman" },
  "living-lamp": { x: -5.35, z: 3.65, rot: 0, zone: "Living", fits: "floorLamp or plant" },
  "living-plant": { x: -5.4, z: -3.75, rot: 0, zone: "Living", fits: "plant" },
  "living-shelf": { x: -3.6, z: -4.12, rot: 0, zone: "Living", fits: "bookshelf or sideboard or desk" },
  "living-sideboard": { x: -2.6, z: 4.08, rot: 180, zone: "Living", fits: "sideboard or console" },
  "living-ottoman": { x: -2.15, z: 2.35, rot: -90, zone: "Living", fits: "ottoman" },
  "divider": { x: -0.75, z: 1.7, rot: 90, zone: "Between living and dining", fits: "divider" },
  "dining-table": { x: 0.95, z: 2.35, rot: 0, zone: "Dining", fits: "diningTable" },
  "entry-console": { x: 2.3, z: 4.12, rot: 180, zone: "Dining/entry", fits: "console or sideboard" },
  "bar-cart": { x: 2.85, z: 0.25, rot: -90, zone: "Dining", fits: "barCart or plant" },
  "kitchen-island": { x: 4.25, z: 2.3, rot: 90, zone: "Kitchen", fits: "island" },
  "kitchen-plant": { x: 5.45, z: -0.05, rot: 0, zone: "Kitchen", fits: "plant" },
  "bedroom-rug": { x: 3.7, z: -2.15, rot: 0, zone: "Bedroom", fits: "rug" },
  "bed": { x: 3.7, z: -3.05, rot: 0, zone: "Bedroom", fits: "bed" },
  "nightstand-left": { x: 2.42, z: -4.05, rot: 0, zone: "Bedroom", fits: "nightstand" },
  "nightstand-right": { x: 4.98, z: -4.05, rot: 0, zone: "Bedroom", fits: "nightstand" },
  "wardrobe": { x: 5.58, z: -1.55, rot: -90, zone: "Bedroom", fits: "wardrobe or bookshelf" },
  "bedroom-desk": { x: 1.92, z: -3.35, rot: 90, zone: "Bedroom", fits: "desk" },
  "bedroom-bench": { x: 3.7, z: -1.28, rot: 0, zone: "Bedroom", fits: "bench or ottoman" },
  "bedroom-plant": { x: 1.85, z: -0.95, rot: 0, zone: "Bedroom", fits: "plant or floorLamp" },
  "bath-tub": { x: 0.4, z: -3.95, rot: 0, zone: "Bath", fits: "tub" },
  "bath-vanity": { x: 1.02, z: -2.55, rot: -90, zone: "Bath", fits: "vanity" },
  "bath-plant": { x: -0.25, z: -2.15, rot: 0, zone: "Bath", fits: "plant" },
};

const KINDS = [
  "sofa", "armchair", "coffeeTable", "tvUnit", "rug", "floorLamp", "plant",
  "bookshelf", "sideboard", "diningTable", "island", "bed", "nightstand",
  "wardrobe", "desk", "bench", "tub", "vanity", "ottoman", "divider",
  "console", "barCart",
] as const;

const PRICES: Record<string, number> = {
  sofa: 68500, armchair: 28900, coffeeTable: 18400, tvUnit: 47200, rug: 21900,
  floorLamp: 12750, plant: 6400, bookshelf: 24300, sideboard: 38900,
  diningTable: 54600, island: 61800, bed: 72400, nightstand: 9800,
  wardrobe: 58900, desk: 26700, bench: 15800, tub: 44900, vanity: 31200,
  ottoman: 9400, divider: 16800, console: 21400, barCart: 13500,
};

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const aiItem = z.object({
  slot: z.string(),
  kind: z.enum(KINDS),
  color: hex,
  scale: z.number().min(0.7).max(1.4),
  finish: z.enum(["fabric", "velvet", "leather", "boucle", "wood", "matte"]),
});
const aiDesignSchema = z.object({
  name: z.string().min(2).max(60),
  rationale: z.string().min(20).max(900),
  tips: z.array(z.string().min(4).max(220)).min(2).max(5),
  wall: hex,
  floor: z.enum(["oak", "walnut", "herringbone", "marble", "concrete"]),
  mood: z.enum(["morning", "golden", "evening", "night"]),
  wallFinish: z.enum(["plaster", "limewash", "slats", "stone"]),
  cabinet: hex,
  items: z.array(aiItem).min(8).max(28),
});
const aiReviewSchema = z.object({
  headline: z.string().min(4).max(90),
  rationale: z.string().min(20).max(900),
  tips: z.array(z.string().min(4).max(260)).min(3).max(6),
});

const PLAN = `The home is a fixed 108 sqm open-plan flat (12m x 9m): living room on the west with terrace doors to the south, dining in the centre, kitchen with fixed green-toned joinery along the east wall (its colour is changeable via "cabinet"), a bedroom in the north-east, and a bathroom in the north-centre. Windows on north, west and south walls; golden-hour sun rakes in from the south-west.`;

const slotList = Object.entries(SLOTS)
  .map(([id, s]) => `- ${id} (${s.zone}; fits: ${s.fits})`)
  .join("\n");
const priceList = KINDS.map((k) => `${k} Rs.${PRICES[k]}`).join(", ");

const aiResponse = z.object({
  name: z.string(),
  rationale: z.string(),
  tips: z.array(z.string()),
  total: z.number(),
  design: z
    .object({
      wall: z.string(),
      floor: z.string(),
      mood: z.string(),
      wallFinish: z.string(),
      cabinet: z.string(),
      items: z.array(
        z.object({
          kind: z.string(),
          x: z.number(),
          z: z.number(),
          rot: z.number(),
          color: z.string(),
          scale: z.number(),
          finish: z.string(),
        }),
      ),
    })
    .nullable(),
});

export const Actions = {
  listDesigns: defineAction({
    description: "Lists the user's saved home designs, most recently updated first.",
    request: z.object({}),
    response: z.object({ designs: z.array(designShape) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.designs)
        .orderBy(desc(schema.designs.updatedAt))
        .limit(60);
      return {
        designs: rows.map((r) => ({
          id: r.id,
          name: r.name,
          data: r.data,
          updated_at: r.updatedAt.toISOString(),
        })),
      };
    },
  }),

  saveDesign: defineAction({
    description:
      "Saves a home design (furniture layout, colours, finishes) under a name; pass an existing id to update it.",
    request: z.object({
      id: z.number().int().positive().nullable().default(null),
      name: z.string().trim().min(1).max(80),
      data: z.string().min(2).max(200_000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      if (args.id != null) {
        const updated = await db
          .update(schema.designs)
          .set({ name: args.name, data: args.data, updatedAt: now })
          .where(eq(schema.designs.id, args.id))
          .returning({ id: schema.designs.id });
        if (updated[0]) {
          ctx.invalidateQueries();
          return { id: updated[0].id };
        }
      }
      const [inserted] = await db
        .insert(schema.designs)
        .values({ name: args.name, data: args.data, createdAt: now, updatedAt: now })
        .returning({ id: schema.designs.id });
      if (!inserted) throw new Error("saveDesign: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteDesign: defineAction({
    description: "Deletes one saved home design by id.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.designs).where(eq(schema.designs.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  designWithAI: defineAction({
    description:
      "AI interior designer: generates a complete home design from the user's requirement, budget and household, refines the current design, or reviews it with concrete suggestions.",
    request: z.object({
      requirement: z.string().trim().min(3).max(1200),
      budget: z.number().int().min(0).max(100_000_000).default(0), // INR, 0 = no limit
      household: z.array(z.string().max(40)).max(8).default([]),
      mode: z.enum(["generate", "refine", "review"]).default("generate"),
      current: z.string().max(4000).default(""),
    }),
    response: aiResponse,
    async handler(ctx, args): Promise<z.infer<typeof aiResponse>> {
      const household = args.household.length ? args.household.join(", ") : "not specified";
      const budgetLine =
        args.budget > 0
          ? `Hard budget: Rs.${args.budget.toLocaleString("en-IN")} total for furniture. Choose fewer or cheaper pieces to stay at or under it; the piece prices are: ${priceList}.`
          : `No strict budget, but stay tasteful. Piece prices for reference: ${priceList}.`;

      if (args.mode === "review") {
        const review = await ctx.inference.complete(
          `${PLAN}\n\nThe user's current design: ${args.current || "(empty)"}\nHousehold: ${household}. ${budgetLine}\nTheir note: "${args.requirement}"\n\nReview this design like a sharp interior designer: what works, what fights the light or the layout, what is missing for this household, and 3-6 concrete, prioritised changes they can make in the app (colours, finishes, pieces to add/remove/swap, time-of-day). Be specific about rooms and pieces, warm but honest.`,
          {
            system: "You are an award-winning interior designer reviewing a client's home design. Concrete, specific, no generic filler.",
            schema: aiReviewSchema,
            timeout_secs: 120,
          },
        );
        return { name: review.headline, rationale: review.rationale, tips: review.tips, total: 0, design: null };
      }

      const refineLine =
        args.mode === "refine" && args.current
          ? `\nThis is a REFINE request. Current design: ${args.current}\nKeep what already works and change what the requirement asks for; do not restart from zero unless asked.`
          : "";
      const result = await ctx.inference.complete(
        `${PLAN}\n\nDesign this home for the user.\nRequirement: "${args.requirement}"\nHousehold / lifestyle: ${household}.\n${budgetLine}${refineLine}\n\nCompose the design by placing pieces into these slots (each slot at most once; pick a kind that fits the slot; omit slots that don't serve the requirement):\n${slotList}\n\nRules:\n- A complete home normally includes: living rug, sofa, TV unit, coffee table, dining set, kitchen island, bed, both nightstands, wardrobe, tub and vanity — unless the requirement says otherwise (e.g. a studio office, a kids' play space, no TV).\n- Colours are hex. Build one coherent palette: 60% calm base, 30% supporting tone, 10% accent. Repeat the accent 2-3 times, never rainbow.\n- Finish per piece: fabric, velvet, boucle, leather, wood or matte — match the style (velvet/boucle for luxe, leather for moody, wood for warm/minimal).\n- Scale 0.8-1.25: bigger sofa/bed for family homes, smaller pieces for airy minimal ones.\n- Wall colour + wallFinish + floor + cabinet colour + mood (time of day) must agree with the style and with each other. Dark walls need the evening/night mood and lighter upholstery.\n- rationale: 3-5 sentences explaining how the design answers the requirement, naming the palette and key choices. tips: 2-5 short, practical next steps (what to tweak, what to buy first, care notes).\n- name: a short evocative design name (2-4 words).`,
        {
          system:
            "You are an award-winning interior designer composing a real, liveable home inside a 3D designer app. You think in palettes, light, circulation and the household's actual life. Every choice must serve the stated requirement.",
          schema: aiDesignSchema,
          timeout_secs: 180,
        },
      );

      const used = new Set<string>();
      const items: z.infer<typeof aiResponse>["design"] extends { items: infer I } | null ? I : never = [];
      let total = 0;
      for (const item of result.items) {
        const slot = SLOTS[item.slot];
        if (!slot || used.has(item.slot)) continue;
        used.add(item.slot);
        total += PRICES[item.kind] ?? 0;
        items.push({
          kind: item.kind,
          x: slot.x,
          z: slot.z,
          rot: slot.rot,
          color: item.color.toLowerCase(),
          scale: Math.min(1.35, Math.max(0.75, item.scale)),
          finish: item.finish,
        });
      }
      if (items.length < 6) throw new Error("The AI design came back incomplete — please try again.");
      const tips = [...result.tips];
      if (args.budget > 0 && total > args.budget) {
        tips.unshift(
          `Heads up: this composition totals about Rs.${total.toLocaleString("en-IN")}, over your Rs.${args.budget.toLocaleString("en-IN")} budget — ask me to trim it, or drop a statement piece.`,
        );
      }
      return {
        name: result.name,
        rationale: result.rationale,
        tips,
        total,
        design: {
          wall: result.wall.toLowerCase(),
          floor: result.floor,
          mood: result.mood,
          wallFinish: result.wallFinish,
          cabinet: result.cabinet.toLowerCase(),
          items,
        },
      };
    },
  }),
} satisfies ActionsModule;
