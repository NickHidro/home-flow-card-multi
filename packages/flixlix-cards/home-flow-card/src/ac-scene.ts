import { type ChargeLevel } from "@flixlix-cards/shared/utils/severity";
import { box, face, type Face, type Point, type Shape } from "./geometry";
import { type HouseNode } from "@flixlix-cards/shared/card-state";
import { BACK_ALONG_WALL, routeBack } from "./outlet-back";
import {
  type BatteryLook,
  FRONT,
  GENERATOR_X,
  GENERATOR_Y,
  GRID_FADE_FROM,
  INVERTER,
  INVERTER_Y,
  LENGTH,
  ON_FRONT,
  ON_GABLE,
  onRoof,
  OUTLET_X,
  PANELS,
  type SceneGroup,
  type SceneLayout,
  WIRE_ROUTES,
  wireRoute,
} from "./scene";

/**
 * An AC-coupled battery, such as a FoxESS stack: a cabinet standing on four short feet on the
 * ground against the gable, left of the inverter. A taller control module sits on top of four
 * battery modules. Its front looks along x, as the wall battery's does, and carries the icon, the
 * control module's connector window and the charge bar. It reaches the inverter's top, so the home
 * wire goes over it.
 */
export const AC_STACK = {
  x1: LENGTH + 0.62,
  y0: 6.15,
  y1: 7.65,
  feet: 0.13,
  module: 0.6,
  modules: 4,
  control: 0.68,
} as const;
const BODY_Z = AC_STACK.feet;
/** Its label hangs from low on its front, in the middle. */
export const AC_LABEL_AT: Point = [AC_STACK.x1 + 0.01, (AC_STACK.y0 + AC_STACK.y1) / 2, 0.3];
export const AC_STACK_TOP = BODY_Z + AC_STACK.modules * AC_STACK.module + AC_STACK.control;
const FRONT_X = AC_STACK.x1 + 0.01;
const SEAM = 0.025;

type Strip = { y0: number; y1: number; z0: number; z1: number };
const SOC_STRIP: Strip = {
  y0: AC_STACK.y1 - 0.42,
  y1: AC_STACK.y1 - 0.24,
  z0: BODY_Z + 0.16,
  z1: BODY_Z + AC_STACK.modules * AC_STACK.module - 0.12,
};

const onFront = (y: number, z: number, offset = 0): Point => [FRONT_X + offset, y, z];
const rect = (fill: string, { y0, y1, z0, z1 }: Strip, offset = 0): Face =>
  face(
    fill,
    onFront(y0, z0, offset),
    onFront(y1, z0, offset),
    onFront(y1, z1, offset),
    onFront(y0, z1, offset)
  );

/** A charge bar on the front, filled from the bottom to `soc` in [0, 1]. */
const chargeBar = (soc: number | null, level?: ChargeLevel): Face[] => {
  const top = SOC_STRIP.z0 + (SOC_STRIP.z1 - SOC_STRIP.z0) * Math.min(Math.max(soc ?? 0, 0), 1);
  return [
    rect("soc-track", SOC_STRIP),
    ...(soc === null
      ? []
      : [rect(level ? `soc-${level}` : "soc", { ...SOC_STRIP, z1: top }, 0.01)]),
  ];
};

/** The four feet, inset from the corners; the back two mostly hide behind the front two. */
const feet = (): Face[] => {
  const size = 0.1;
  const inset = 0.08;
  const xs = [LENGTH + inset, AC_STACK.x1 - inset - size];
  const ys = [AC_STACK.y0 + inset, AC_STACK.y1 - inset - size];
  const fills = { top: "track", front: "track", side: "track" };
  return xs.flatMap((x) => ys.flatMap((y) => box([x, y, 0], [size, size, AC_STACK.feet], fills)));
};

/** The seams between the modules, on the front and on the visible end. */
const seams = (): Face[] => {
  const depth = AC_STACK.x1 - LENGTH;
  return Array.from({ length: AC_STACK.modules }, (_, i) => {
    const z = BODY_Z + (i + 1) * AC_STACK.module;
    return [
      rect("track", { y0: AC_STACK.y0, y1: AC_STACK.y1, z0: z - SEAM / 2, z1: z + SEAM / 2 }),
      face(
        "track",
        [LENGTH, AC_STACK.y1 + 0.01, z - SEAM / 2],
        [LENGTH + depth, AC_STACK.y1 + 0.01, z - SEAM / 2],
        [LENGTH + depth, AC_STACK.y1 + 0.01, z + SEAM / 2],
        [LENGTH, AC_STACK.y1 + 0.01, z + SEAM / 2]
      ),
    ];
  }).flat();
};

const acBattery = ({ icon, soc, level }: BatteryLook): Shape[] => {
  const controlZ = BODY_Z + AC_STACK.modules * AC_STACK.module;
  return [
    ...feet(),
    ...box(
      [LENGTH, AC_STACK.y0, BODY_Z],
      [AC_STACK.x1 - LENGTH, AC_STACK.y1 - AC_STACK.y0, AC_STACK_TOP - BODY_Z]
    ),
    ...seams(),
    // the control module's connector window, at its right end
    rect("soc-track", {
      y0: AC_STACK.y0 + 0.12,
      y1: AC_STACK.y0 + 0.4,
      z0: controlZ + 0.14,
      z1: AC_STACK_TOP - 0.1,
    }),
    {
      kind: "icon",
      face: "gable",
      at: onFront(AC_STACK.y0 + 0.95, controlZ + AC_STACK.control / 2),
      size: 0.55,
      path: icon,
    },
    ...chargeBar(soc, level),
  ];
};

/** The AC-coupled battery's cabinet. */
export const acFixtures = (look: BatteryLook): SceneGroup[] => [
  { node: "ac_battery", shapes: acBattery(look) },
];

/**
 * With an AC-coupled battery the inverter, where every wire meets, moves along the gable to the
 * middle between the wall battery's end and the stack, so both batteries' wires into it show.
 */
/** Where the wall battery's wire leaves its end. */
const WALL_BATTERY_END = WIRE_ROUTES.battery[0]?.[1] ?? 2.6;
const HUB_SHIFT = (WALL_BATTERY_END + AC_STACK.y0) / 2 - INVERTER_Y;
export const HUB = { ...INVERTER, y0: INVERTER.y0 + HUB_SHIFT, y1: INVERTER.y1 + HUB_SHIFT };
export const HUB_Y = INVERTER_Y + HUB_SHIFT;

/**
 * The grid's label points at its cable closer to the house than without an AC-coupled battery, so
 * the scene needs less room right of the gable and draws larger; the cable fades out just past it.
 */
export const AC_GRID_LABEL_X = 17.5;
export const AC_GRID_FADE_FROM: Point = [AC_GRID_LABEL_X + 1.5, GRID_FADE_FROM[1] + HUB_SHIFT, 0];
const HUB_Z = (HUB.z0 + HUB.z1) / 2;

const shiftPoint = ([x, y, z]: Point): Point => [x, y + HUB_SHIFT, z];

/** The house's groups with the inverter moved to the middle. */
export const centreHub = (groups: SceneGroup[]): SceneGroup[] =>
  groups.map((group) =>
    group.node === "inverter"
      ? {
          ...group,
          shapes: group.shapes.map((shape): Shape =>
            shape.kind === "face"
              ? { ...shape, points: shape.points.map(shiftPoint) }
              : { ...shape, at: shiftPoint(shape.at) }
          ),
        }
      : group
  );

/**
 * The AC-coupled battery's wire: level out of its cabinet's hidden end into the inverter's side,
 * as the wall battery's comes into the other side. A plain track until stage 3 gives it power.
 */
export const AC_ROUTE: Point[] = [
  [ON_GABLE, AC_STACK.y0, HUB_Z],
  [ON_GABLE, HUB.y1, HUB_Z],
];

/** Where the home wire runs over the battery, under the eave. */
export const HOME_OVER_Z = 3.95;
/** The outlet's top, 3.35 up the front wall. */
const OUTLET_TOP = 3.35;
/** The solar wire comes down onto the inverter's top just inside the panels' edge. */
const SOLAR_Y = PANELS.y0 + 0.05;
/** The home wire leaves the inverter's top on the side towards the front, beside the solar wire. */
const HOME_RISE_Y = HUB.y1 - 0.25;
const GRID_CABLE_END = 40;
const GENERATOR_WIRE_Y = HUB.y0 + 0.1;

/**
 * Every wire into the moved inverter. The home wire leaves its top, runs along the gable over the
 * stack, round the front corner and down into the outlet's top.
 */
const HUB_ROUTES: Partial<Record<HouseNode, Point[]>> = {
  ac_battery: AC_ROUTE,
  solar: [onRoof(PANELS.x1 - 0.4, SOLAR_Y), onRoof(ON_GABLE, SOLAR_Y), [ON_GABLE, SOLAR_Y, HUB.z1]],
  battery: [
    [ON_GABLE, WALL_BATTERY_END, HUB_Z],
    [ON_GABLE, HUB_Y, HUB_Z],
  ],
  home: [
    [OUTLET_X - BACK_ALONG_WALL, ON_FRONT, OUTLET_TOP],
    [OUTLET_X - BACK_ALONG_WALL, ON_FRONT, HOME_OVER_Z],
    [LENGTH - 0.03, ON_FRONT, HOME_OVER_Z],
    [ON_GABLE, FRONT - 0.03, HOME_OVER_Z],
    [ON_GABLE, HOME_RISE_Y, HOME_OVER_Z],
    [ON_GABLE, HOME_RISE_Y, HUB.z1],
  ],
  grid: [
    [GRID_CABLE_END, HUB_Y, 0.02],
    [ON_GABLE, HUB_Y, 0.02],
    [ON_GABLE, HUB_Y, HUB_Z],
  ],
  generator: [
    [GENERATOR_X, GENERATOR_Y, 0.02],
    [GENERATOR_X, GENERATOR_WIRE_Y, 0.02],
    [ON_GABLE, GENERATOR_WIRE_Y, 0.02],
    [ON_GABLE, GENERATOR_WIRE_Y, HUB_Z],
  ],
};

/** A node's wire as drawn: with an AC-coupled battery, into the moved inverter. */
export const houseWireRoute = (node: HouseNode, layout: SceneLayout): Point[] => {
  if (!layout.acBattery) {
    return wireRoute(node, layout);
  }
  // the car and the heat pump follow the outlet back along the wall
  if (node === "car" || node === "heat_pump") {
    return routeBack(node, wireRoute(node, layout), layout);
  }
  return HUB_ROUTES[node] ?? wireRoute(node, layout);
};
