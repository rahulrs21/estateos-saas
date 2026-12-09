import { BackgroundCanvas, type BackgroundCanvasProps } from "@/components/ui/background-canvas";

/*
 * Beams background, written for EstateOS on the local BackgroundCanvas host
 * (components/ui/background-canvas.tsx). Its props follow the public API of
 * shadcn.io's "Beams" background; the scene itself is our own, because the
 * published source needs an account.
 */

export interface BeamsProps extends Omit<BackgroundCanvasProps, "atlas" | "colors" | "palettes" | "scene" | "simulation" | "still" | "uniforms"> {
  /** Direction of travel in degrees: 0 left to right, 90 upward, -90 downward. @default 28 */
  angle?: number;
  /** Two to eight CSS colours, from a beam's head to its tail. @default ["#67e8f9", "#6d5cff", "#d946ef"] */
  colors?: string[];
  /** How many paths, 6 to 48. @default 30 */
  count?: number;
  /** How much the paths bend, 0 (straight) to 2. @default 1 */
  curve?: number;
  /** 0 lays the paths side by side; 1 gathers them to one point that opens out. @default 0.7 */
  fan?: number;
  /** How often a beam runs down each path, 0.2 to 2. @default 1 */
  frequency?: number;
  /** The halo around each beam, 0 to 2. @default 1 */
  glow?: number;
  /** How bright the beams are, 0 to 2. @default 1 */
  intensity?: number;
  /** Tail length as a share of the box, 0.05 to 1. @default 0.4 */
  length?: number;
  /** An alternative layout of the paths, 0 to 20. @default 0 */
  seed?: number;
  /** How wide the sheaf of paths is, 0.2 to 2. @default 0.9 */
  spread?: number;
  /** How strongly the fixed paths themselves show, 0 to 1. @default 0.6 */
  tracks?: number;
  /** Beam thickness in pixels, 0.5 to 4. @default 1.25 */
  width?: number;
}

const COLORS = ["#67e8f9", "#6d5cff", "#d946ef"];

const SCENE = /* glsl */ `
uniform vec3 uColors[8];
uniform int uColorsCount;
uniform float uAngle;
uniform float uCount;
uniform float uCurve;
uniform float uFan;
uniform float uFrequency;
uniform float uGlow;
uniform float uIntensity;
uniform float uLength;
uniform float uSeed;
uniform float uSpread;
uniform float uTracks;
uniform float uWidth;

float h1(float n) { return fract(sin(n * 127.1 + uSeed * 31.7) * 43758.5453); }

vec4 scene(vec2 frag) {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2(uvOf(frag).x * aspect, uvOf(frag).y);
  float px = 1.0 / uResolution.y;
  float a = radians(uAngle);
  vec2 dir = vec2(cos(a), sin(a));
  vec2 nrm = vec2(-dir.y, dir.x);
  // Paths start from the edge the beams travel away from: a single point when fanned, a line when parallel.
  vec2 center = vec2(0.5 * aspect, 0.5);
  float reach = abs(dir.x) * aspect + abs(dir.y);
  vec2 origin = center - dir * reach * 0.5;
  float total = reach * 1.05;
  vec3 light = vec3(0.0);
  for (int i = 0; i < 48; i++) {
    float fi = float(i);
    if (fi >= uCount) break;
    float u = (fi + 0.5) / uCount - 0.5 + (h1(fi) - 0.5) * 0.6 / uCount;
    // Fanned paths open out from one point; parallel paths sit side by side.
    float turn = u * uSpread * 1.3 * uFan;
    vec2 d = vec2(cos(a + turn), sin(a + turn));
    vec2 n = vec2(-d.y, d.x);
    vec2 start = origin + nrm * u * uSpread * reach * (1.0 - uFan);
    vec2 rel = p - start;
    float s = dot(rel, d);
    if (s < -0.02 || s > total) continue;
    float bend = uCurve * 0.18 * (h1(fi + 9.1) - 0.5) * 2.0;
    float off = dot(rel, n) - bend * s * s / max(total, 0.001);
    float dist = abs(off);
    float w = uWidth * px;
    float core = smoothstep(w * 1.2, 0.0, dist);
    float halo = exp(-dist / (w * (2.0 + 6.0 * uGlow))) * 0.5 * uGlow;
    // The fixed track: faint, strongest near the origin.
    float track = (core * 0.5 + halo * 0.4) * uTracks * 0.22 * (1.0 - s / total);
    // A beam travels along the path now and then: bright head, fading tail.
    float speed = (0.09 + 0.07 * h1(fi + 3.3)) * uFrequency;
    float head = fract(uTime * speed + h1(fi + 5.7)) * (total + uLength);
    float behind = head - s;
    float tail = behind >= 0.0 && behind <= uLength ? pow(1.0 - behind / uLength, 2.0) : 0.0;
    float beam = (core + halo) * tail * uIntensity;
    vec3 color = ramp(uColors, uColorsCount, clamp(behind / max(uLength, 0.001), 0.0, 1.0));
    float amount = beam + track;
    light += color * amount;
  }
  light = clamp(light, 0.0, 1.0) * smoothstep(0.0, 1.0, uIntro * 1.4);
  return vec4(light, clamp(max(max(light.r, light.g), light.b), 0.0, 1.0));
}
`;

/**
 * Thin beams of light that travel along a sheaf of paths, each with a bright
 * head and a fading tail, over faint fixed tracks. `fan` gathers the paths
 * to one point so they open like a fountain. Runs only while on screen and
 * holds a still frame with reduced motion.
 */
export const Beams = (props: BeamsProps) => {
  const {angle = 28, colors = COLORS, count = 30, curve = 1, fan = 0.7, frequency = 1, glow = 1, intensity = 1, length = 0.4, seed = 0, spread = 0.9, tracks = 0.6, width = 1.25, ...rest} = props;
  return <BackgroundCanvas data-slot="beams" scene={SCENE} still={7}
    palettes={{uColors: colors}}
    uniforms={{uAngle: angle, uCount: Math.max(6, Math.min(48, count)), uCurve: curve, uFan: fan, uFrequency: frequency, uGlow: glow, uIntensity: intensity, uLength: length, uSeed: seed, uSpread: spread, uTracks: tracks, uWidth: width}}
    {...rest} />;
};
