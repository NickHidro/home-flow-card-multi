import { CAR_SHADOW } from "./car-paths";
import { type Point, project, type ScreenPoint, type Shape } from "./geometry";
import { type SceneGroup, type SceneLayout } from "./scene";

/**
 * With an AC-coupled battery its label hangs below the stack, close to the home's. The outlet,
 * the car and their labels then move this far back along the long wall, out of its way. The heat
 * pump moves with them only without a car: with one it already sits at the wall's far end.
 */
export const BACK_ALONG_WALL = 1.5;

export const back = ([x, y, z]: Point): Point => [x - BACK_ALONG_WALL, y, z];

const backShape = (shape: Shape): Shape =>
  shape.kind === "face"
    ? { ...shape, points: shape.points.map(back) }
    : { ...shape, at: back(shape.at) };

const movesBack = (node: SceneGroup["node"], { car }: SceneLayout) =>
  node === "outlet" || (node === "heat_pump" && !car);

/** The house's groups with the outlet, and the heat pump without a car, moved back. */
export const outletBack = (groups: SceneGroup[], layout: SceneLayout): SceneGroup[] =>
  groups.map((group) =>
    layout.acBattery && movesBack(group.node, layout)
      ? { ...group, shapes: group.shapes.map(backShape) }
      : group
  );

/** How far the car's drawing moves on screen: a move along x is the same shift everywhere. */
export const carOffset = ({ acBattery }: SceneLayout): ScreenPoint => {
  if (!acBattery) {
    return [0, 0];
  }
  const [x0, y0] = project([0, 0, 0]);
  const [x1, y1] = project(back([0, 0, 0]));
  return [x1 - x0, y1 - y0];
};

export const carShadow = ({ acBattery }: SceneLayout): readonly Point[] =>
  acBattery ? CAR_SHADOW.map(back) : CAR_SHADOW;

/** The car's and the heat pump's wires to the moved outlet. */
export const routeBack = (node: "car" | "heat_pump", route: Point[], { car }: SceneLayout) =>
  node === "heat_pump" && car
    ? route.map((point, i) => (i === 0 ? point : back(point)))
    : route.map(back);
