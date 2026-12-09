import { BackgroundCanvas, type BackgroundCanvasProps } from "@/components/ui/background-canvas";

/*
 * Circles background, written for EstateOS on the local BackgroundCanvas host
 * (components/ui/background-canvas.tsx). Its props follow the public API of
 * shadcn.io's "Circles" background; the scene itself is our own, because the
 * published source is a paid component.
 *
 * Sizes are in pixels of an 800 px tall box and scale with the box's height,
 * so the rings keep their proportions on any screen.
 */

export interface CirclesProps extends Omit<BackgroundCanvasProps, "atlas" | "colors" | "palettes" | "scene" | "simulation" | "still" | "uniforms"> {
  /** The colour of each arc's head. @default "var(--primary)" */
  accentColor?: string;
  /** Length of each arc as a share of its part of the ring, 0.05 to 0.95. @default 0.5 */
  arc?: number;
  /** The colour of the rings and of each arc's tail. @default "var(--foreground)" */
  color?: string;
  /** Arcs per ring, 1 to 4, evenly spaced. @default 2 */
  count?: number;
  /** Soft light around each arc's head, 0 to 2. @default 1 */
  glow?: number;
  /** How strongly the rings and arcs show. @default 1 */
  intensity?: number;
  /** Arc thickness in pixels, 0.5 to 4. Rings are always hairlines. @default 2 */
  lineWidth?: number;
  /** The point the rings are drawn around. @default "center" */
  origin?: "center" | "top" | "bottom" | "left" | "right";
  /** Number of rings, 1 to 12. @default 6 */
  rings?: number;
  /** Another layout of arc positions and speeds. @default 0 */
  seed?: number;
  /** Radius of the innermost ring, in pixels. @default 72 */
  size?: number;
  /** Distance between rings, in pixels. @default 44 */
  spacing?: number;
  /** How visible the full ring is under each arc, 0 (arcs only) to 1. @default 0.6 */
  track?: number;
}

const ORIGINS = {center: 0, top: 1, bottom: 2, left: 3, right: 4} as const;

const SCENE = /* glsl */ `
uniform vec3 uColor[8];
uniform int uColorCount;
uniform vec3 uAccent[8];
uniform int uAccentCount;
uniform float uArc;
uniform float uCount;
uniform float uGlow;
uniform float uIntensity;
uniform float uLineWidth;
uniform float uOrigin;
uniform float uRings;
uniform float uSeed;
uniform float uSize;
uniform float uSpacing;
uniform float uTrack;

const float TAU = 6.28318530718;
float h1(float n) { return fract(sin(n * 91.7 + uSeed * 17.3) * 43758.5453); }

vec4 scene(vec2 frag) {
  float unit = uResolution.y / 800.0;
  vec2 o = uResolution * 0.5;
  if (uOrigin > 0.5 && uOrigin < 1.5) o = vec2(uResolution.x * 0.5, uResolution.y);
  else if (uOrigin > 1.5 && uOrigin < 2.5) o = vec2(uResolution.x * 0.5, 0.0);
  else if (uOrigin > 2.5 && uOrigin < 3.5) o = vec2(0.0, uResolution.y * 0.5);
  else if (uOrigin > 3.5) o = vec2(uResolution.x, uResolution.y * 0.5);
  vec2 d = frag - o;
  float r = length(d);
  float ang = atan(d.y, d.x);
  float size = uSize * unit;
  float spacing = max(uSpacing * unit, 1.0);
  // Only the nearest ring can touch this pixel.
  float n = clamp(floor((r - size) / spacing + 0.5), 0.0, uRings - 1.0);
  float radius = size + n * spacing;
  float dist = abs(r - radius);
  vec3 ringColor = ramp(uColor, uColorCount, 0.0);
  vec3 accent = ramp(uAccent, uAccentCount, 0.0);
  float hair = max(unit, 1.0);
  float ring = smoothstep(hair * 1.4, 0.0, dist) * uTrack * 0.45;
  vec3 light = ringColor * ring;
  // Arcs: each ring turns at its own pace, neighbours in opposite directions.
  float dir = mod(n, 2.0) < 0.5 ? 1.0 : -1.0;
  float period = mix(25.0, 60.0, h1(n + 1.0));
  float spin = dir * uTime * TAU / period + h1(n + 7.0) * TAU;
  float slot = TAU / max(uCount, 1.0);
  float arcLen = uArc * slot * (0.85 + 0.3 * h1(n + 3.0));
  float width = uLineWidth * unit;
  for (int k = 0; k < 4; k++) {
    if (float(k) >= uCount) break;
    float head = spin + float(k) * slot;
    float behind = mod((head - ang) * dir, TAU);
    if (behind < arcLen) {
      float t = behind / arcLen;
      float w = width * (1.0 - 0.75 * t);
      float stroke = smoothstep(w, 0.0, dist) * pow(1.0 - t, 1.4);
      light += mix(accent, ringColor, t) * stroke;
    }
    vec2 headPoint = o + radius * vec2(cos(head), sin(head));
    float g = exp(-length(frag - headPoint) / (max(uGlow, 0.01) * 9.0 * unit)) * 0.6 * uGlow;
    light += accent * g;
  }
  // The outermost ring fades gently into the surface.
  float outer = size + (uRings - 1.0) * spacing;
  light *= 1.0 - smoothstep(outer, outer + spacing, r);
  light = clamp(light * uIntensity, 0.0, 1.0) * smoothstep(0.0, 1.0, uIntro * 1.4);
  return vec4(light, max(max(light.r, light.g), light.b));
}
`;

/**
 * Concentric hairline rings around one point, with arcs that travel along
 * them: a bright head and a tail that narrows and fades. Each ring turns at
 * its own slow pace and neighbouring rings turn opposite ways. Runs only
 * while on screen and holds a still frame with reduced motion.
 */
export const Circles = (props: CirclesProps) => {
  const {accentColor = "var(--primary)", arc = 0.5, color = "var(--foreground)", count = 2, glow = 1, intensity = 1, lineWidth = 2, origin = "center", rings = 6, seed = 0, size = 72, spacing = 44, track = 0.6, ...rest} = props;
  return <BackgroundCanvas data-slot="circles" scene={SCENE} still={8}
    palettes={{uColor: [color], uAccent: [accentColor]}}
    uniforms={{uArc: Math.max(0.05, Math.min(0.95, arc)), uCount: Math.max(1, Math.min(4, count)), uGlow: glow, uIntensity: intensity, uLineWidth: lineWidth, uOrigin: ORIGINS[origin],
      uRings: Math.max(1, Math.min(12, rings)), uSeed: seed, uSize: size, uSpacing: spacing, uTrack: track}}
    {...rest} />;
};
