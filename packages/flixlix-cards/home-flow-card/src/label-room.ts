import { type ScaledReading } from "@flixlix-cards/shared/card-state";
import { formatNumber } from "@flixlix-cards/shared/utils/format-number";
import { type HomeAssistant } from "custom-card-helpers";
import { type LabelledNode } from "./label-anchors";
import { type Figure, type Label } from "./labels";

/** The width of `text` in label units, at `size` label units and CSS font `weight`. */
export type TextWidth = (text: string, size: number, weight: number) => number;

/** The sizes `styles.ts` gives a label's lines, in label units. */
const VALUE = 17;
const SMALL = 9.5;
const UNIT_SHARE = 0.58;
const VALUE_TRACKING = -0.02;
const UNIT_GAP = 0.15;
const SEPARATOR_GAP = 0.25;
const STATUS_GAP = 0.3;
/** Room for what measuring misses: a font still loading, rounding, number-flow's digit boxes. */
const SAFETY = 1.06;

type Locale = HomeAssistant["locale"] | undefined;

/** Decimals as a number can be formatted with: a whole number from 0 to 20, as Intl takes. */
export const fractionDigits = (decimals: number) =>
  Math.min(Math.max(Math.round(decimals) || 0, 0), 20);

/**
 * Up to `decimals` decimals, as number-flow shows a number with `maximumFractionDigits`, so plain
 * text and the rolling number read alike.
 */
export const digitsOf = (decimals: number) => ({ minimum: 0, maximum: fractionDigits(decimals) });

const valueWidth = (
  reading: ScaledReading | null,
  size: number,
  text: TextWidth,
  locale: Locale
) => {
  if (reading === null) {
    return text("—", size, 700);
  }
  const number = formatNumber(reading.value, locale, digitsOf(reading.decimals));
  const unit = size * UNIT_SHARE;
  return (
    text(number, size, 700) +
    number.length * VALUE_TRACKING * size +
    UNIT_GAP * unit +
    text(reading.unit, unit, 700)
  );
};

const separatorWidth = (size: number, text: TextWidth) => {
  const small = size * UNIT_SHARE;
  return text("·", small, 700) + 2 * SEPARATOR_GAP * small;
};

const valueLineWidth = (
  { reading, aside, lanes, valueSize = 1 }: Label,
  text: TextWidth,
  locale: Locale
) => {
  const size = VALUE * valueSize;
  const readings = lanes
    ? lanes.map((lane) => lane.reading)
    : [reading, ...(aside ? [aside.reading] : [])];
  return (
    readings.reduce((sum, each) => sum + valueWidth(each, size, text, locale), 0) +
    (readings.length - 1) * separatorWidth(size, text)
  );
};

const figureText = ({ value, decimals, suffix }: Figure, locale: Locale) =>
  `${formatNumber(value, locale, digitsOf(decimals))}${suffix}`;

/** The status line's spans, as `statusHtml` lays them out: the direction's is always there. */
const statusWidth = ({ status }: Label, text: TextWidth, locale: Locale) => {
  if (!status) {
    return 0;
  }
  const { figure, target, direction, word } = status;
  const spans = [
    ...(figure ? [figureText(figure, locale)] : []),
    ...(target ? ["→", figureText(target, locale)] : []),
    ...(figure && direction ? ["·"] : []),
    word,
  ];
  return (
    spans.reduce((sum, span) => sum + text(span, SMALL, 500), 0) +
    (spans.length - 1) * STATUS_GAP * SMALL
  );
};

/** How wide a label's text is, in label units: its widest line. */
export const labelTextWidth = (label: Label, text: TextWidth, locale: Locale) =>
  Math.max(
    valueLineWidth(label, text, locale),
    statusWidth(label, text, locale),
    text(label.name, SMALL, 500),
    label.alert ? text(label.alert, SMALL, 500) : 0
  ) * SAFETY;

/**
 * Measures text with a canvas in `fontFamily`, at ten times the size for precision; undefined where
 * there is no canvas to measure with, as outside a browser.
 */
export const canvasTextWidth = (fontFamily: string): TextWidth | undefined => {
  if (typeof OffscreenCanvas === "undefined") {
    return undefined;
  }
  const context = new OffscreenCanvas(1, 1).getContext("2d");
  if (!context) {
    return undefined;
  }
  return (value, size, weight) => {
    context.font = `${weight} ${size * 10}px ${fontFamily}`;
    return context.measureText(value).width / 10;
  };
};

const fontsReady = () => typeof document === "undefined" || document.fonts?.status !== "loading";

/** The page's text measure, cached for the font it was made for. */
let pageFont: string | undefined;
let pageMeasure: TextWidth | undefined;

/**
 * Measures in the page's font. A card's labels draw in it: they inherit it through the card's
 * shadow root, and a theme changes it there, by Home Assistant's font variables.
 */
const pageText = (): TextWidth | undefined => {
  if (typeof document === "undefined") {
    return undefined;
  }
  const font = getComputedStyle(document.documentElement).fontFamily;
  if (font !== pageFont) {
    pageFont = font;
    pageMeasure = canvasTextWidth(font);
  }
  return pageMeasure;
};

/**
 * The room each label takes in the viewBox, from its own text rather than a rough guess, so the
 * scene can draw as large as the labels let it. A label's room only grows: the widest it has been
 * for its card's configuration, so the card keeps its size as numbers and words change.
 */
export class LabelRoom {
  private _widest = new Map<LabelledNode, number>();

  /** `text` gives the measure to use now; the page's by default. */
  constructor(private readonly _text: () => TextWidth | undefined = pageText) {}

  /** The room `label` takes, in label units; undefined when there is nothing to measure with. */
  widthOf(label: Label, locale: Locale): number | undefined {
    const text = this._text();
    if (!text) {
      return undefined;
    }
    const width = Math.max(labelTextWidth(label, text, locale), this._widest.get(label.node) ?? 0);
    // a width measured in a stand-in font, while the card's own still loads, is not kept
    if (fontsReady()) {
      this._widest.set(label.node, width);
    }
    return width;
  }

  /** The room a node's label took when last drawn, for a label that is not drawn now. */
  reserved(node: LabelledNode): number | undefined {
    return this._widest.get(node);
  }
}

/** Each configuration's labels' room: a new configuration, as from the editor, starts afresh. */
const rooms = new WeakMap<object, LabelRoom>();

export const labelRoomFor = (config: object): LabelRoom => {
  const room = rooms.get(config) ?? new LabelRoom();
  rooms.set(config, room);
  return room;
};
