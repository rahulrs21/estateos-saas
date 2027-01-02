/*
 * The outline of the Action Button: a pill and a droplet of the same height. Far apart they are two
 * shapes; closer, a neck of glass joins them, thin at first; together they are one pill. Worklets,
 * because the outline is drawn again on every frame while it moves. After Liquid Glass UI's Action
 * Button (liquidglass.onemorethink.dev, MIT), which draws it in WebGL.
 */

const point = (value: number) => {
  "worklet";
  return Math.round(value * 100) / 100;
};

/** The gap between the pill and its droplet at which the neck between them breaks, as a share of the height. */
const BREAK = 0.11;

/**
 * `left` and `right` are the pill's ends, `drop` the droplet's middle, `height` the height of both.
 * One closed outline while they touch, so a rim drawn along it never shows a seam.
 */
export function actionShape(left: number, right: number, drop: number, height: number): string {
  "worklet";
  const r = height / 2;
  const start = point(left + r);
  const cap = Math.max(left + r, right - r);
  const apart = drop - cap;
  const arc = `A${r} ${r} 0 0 1`;
  const close = `H${start}${arc}${start} 0Z`;

  if (apart <= 1) {
    const end = point(Math.max(cap, drop));
    return `M${start} 0H${end}${arc}${end} ${height}${close}`;
  }
  if (apart >= height * (1 + BREAK)) {
    const [end, middle] = [point(cap), point(drop)];
    return `M${start} 0H${end}${arc}${end} ${height}${close}M${middle} 0${arc}${middle} ${height}${arc}${middle} 0Z`;
  }

  // How far they have joined: 0 as the neck forms, 1 when it is as thick as the pill.
  const joined = Math.min(1, (height * (1 + BREAK) - apart) / (height * (0.55 + BREAK)));
  // Where the neck leaves each round end; overlapping ends meet no lower than where they cross.
  const angle = Math.min(Math.PI / 2, Math.max(0.35 + joined * (Math.PI / 2 - 0.35), Math.acos(Math.min(1, apart / height)) + 0.02));
  const [x, y] = [r * Math.cos(angle), r - r * Math.sin(angle)];
  const half = Math.min(r - y, r * (0.1 + 0.9 * joined * joined));
  // The neck leaves each round end along its curve, so there is no corner, and is narrowest in the middle.
  const pull = Math.max(0, r - half - y) / (0.75 * Math.max(0.05, Math.cos(angle)));
  const reach = Math.min(pull * Math.sin(angle), Math.max(0, apart / 2 - x));
  const [from, to, top] = [point(cap + x), point(drop - x), point(y)];
  const [out, back, dip] = [point(cap + x + reach), point(drop - x - reach), point(y + pull * Math.cos(angle))];
  const [low, lift] = [point(height - y), point(height - y - pull * Math.cos(angle))];
  return `M${start} 0H${point(cap)}${arc}${from} ${top}C${out} ${dip} ${back} ${dip} ${to} ${top}A${r} ${r} 0 1 1${to} ${low}C${back} ${lift} ${out} ${lift} ${from} ${low}${arc}${point(cap)} ${height}${close}`;
}

export interface ActionPlace { left: number; right: number; drop: number }

/** Idle: the pill fills the row up to the droplet, which floats at the end. */
export const apartAt = (width: number, height: number, gap: number): ActionPlace => ({ left: 0, right: Math.max(height, width - height - gap), drop: width - height / 2 });

/** Working and done: one pill around its words and its sign, in the middle of the row. */
export function mergedAt(width: number, height: number, label: number): ActionPlace {
  const length = Math.min(width, Math.max(height * 2, label + actionPadding(height) + actionSlot(height)));
  const left = (width - length) / 2;
  return { left, right: left + length, drop: left + length - height / 2 };
}

/** Beside the words on the left, and the place of the sign on the right. */
export const actionPadding = (height: number) => Math.round(height * 0.44);
export const actionSlot = (height: number) => Math.round(height * 0.92);
