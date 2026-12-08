import { BackgroundCanvas, type BackgroundCanvasProps } from "@/components/ui/background-canvas";

/*
 * Fog background, written for EstateOS on the local BackgroundCanvas host
 * (components/ui/background-canvas.tsx). Its props follow the public API of
 * shadcn.io's "Fog" background; the scene itself is our own, because the
 * published source needs an account.
 */

export interface FogProps extends Omit<BackgroundCanvasProps, "atlas" | "colors" | "palettes" | "scene" | "simulation" | "still" | "uniforms"> {
  /** Two to eight CSS colours, from the front bank to the far one. @default ["#bfcce0", "#8ea4c2", "#5f789f"] */
  colors?: string[];
  /** How thick the fog is. @default 1 */
  density?: number;
  /** How much fine texture the banks carry, 0 to 1. @default 0.5 */
  detail?: number;
  /** How fast the banks drift sideways. @default 1 */
  drift?: number;
  /** Where the top of the fog sits, from 0 (the bottom of the box) to 1 (the top). @default 0.62 */
  height?: number;
  /** How open the gaps in the fog are, 0 to 1. @default 0.5 */
  holes?: number;
  /** How many banks drift one behind the other, 1 to 6. @default 4 */
  layers?: number;
  /** How bright the light behind the fog is, 0 to 1. @default 0.6 */
  light?: number;
  /** The colour of that light. @default "#ffc4a8" */
  lightColor?: string;
  /** Which side the fog rises from. @default "bottom" */
  placement?: "top" | "bottom";
  /** The size of the billows: higher packs more of them across the box. @default 1 */
  scale?: number;
}

const COLORS = ["#bfcce0", "#8ea4c2", "#5f789f"];

const SCENE = /* glsl */ `
uniform vec3 uColors[8];
uniform int uColorsCount;
uniform vec3 uLightColor[8];
uniform int uLightColorCount;
uniform float uDensity;
uniform float uDetail;
uniform float uDrift;
uniform float uHeight;
uniform float uHoles;
uniform float uLayers;
uniform float uLight;
uniform float uFlip;
uniform float uScale;

float fbm(vec2 p, float detail) {
  float sum = 0.0, amp = 0.55;
  for (int i = 0; i < 5; i++) {
    sum += amp * snoise(p);
    p = p * 2.03 + vec2(17.1, 9.4);
    amp *= mix(0.35, 0.6, detail);
  }
  return sum;
}

vec4 scene(vec2 frag) {
  vec2 uv = uvOf(frag);
  if (uFlip > 0.5) uv.y = 1.0 - uv.y;
  float aspect = uResolution.x / uResolution.y;
  vec2 lean = (uPointer.xy / uResolution - 0.5) * uPointer.z;
  float t = uTime * 0.035 * uDrift;
  vec4 sum = vec4(0.0);
  // Front bank first, so nearer fog covers the banks behind it.
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    if (fi >= uLayers) break;
    float depth = fi / max(uLayers - 1.0, 1.0);
    vec2 p = vec2((uv.x - 0.5) * aspect * uScale * (1.1 + fi * 0.35) + t * (1.0 + fi * 0.55) + fi * 11.3 + lean.x * 0.12 * (1.0 + fi),
                  uv.y * (2.0 + fi * 0.45) * uScale - t * 0.25 + fi * 5.7);
    float n = fbm(p, uDetail);
    // The top edge of this bank rolls gently and sits a little higher the further back it is.
    float top = uHeight + depth * 0.1 + n * 0.09;
    float bank = smoothstep(top, top - 0.28, uv.y);
    float open = smoothstep(-0.2 - uHoles * 0.6, 0.45, n + 0.25);
    float a = bank * open * uDensity * mix(0.62, 0.3, depth);
    vec3 col = ramp(uColors, uColorsCount, depth);
    sum.rgb += col * a * (1.0 - sum.a);
    sum.a += a * (1.0 - sum.a);
  }
  // A soft light behind the fog, high on one side.
  float d = length((uv - vec2(0.8, 0.86)) * vec2(aspect, 1.0));
  float sun = exp(-d * 2.6) * uLight * 0.45;
  vec3 light = ramp(uLightColor, uLightColorCount, 0.0);
  sum.rgb += light * sun * (1.0 - sum.a * 0.6);
  sum.a = clamp(sum.a + sun * (1.0 - sum.a), 0.0, 1.0);
  float rise = smoothstep(0.0, 1.0, uIntro * 1.4);
  return sum * rise;
}
`;

/**
 * Banks of fog that drift slowly across the box, thicker towards `placement`,
 * with gaps that open and close and a warm light behind them. Runs only while
 * on screen, follows the pointer a little and holds a still frame with
 * reduced motion.
 */
export const Fog = (props: FogProps) => {
  const {colors = COLORS, density = 1, detail = 0.5, drift = 1, height = 0.62, holes = 0.5, layers = 4, light = 0.6, lightColor = "#ffc4a8", placement = "bottom", scale = 1, ...rest} = props;
  return <BackgroundCanvas data-slot="fog" scene={SCENE} still={20}
    palettes={{uColors: colors, uLightColor: [lightColor]}}
    uniforms={{uDensity: density, uDetail: detail, uDrift: drift, uHeight: height, uHoles: holes, uLayers: Math.max(1, Math.min(6, layers)), uLight: light, uFlip: placement === "top", uScale: scale}}
    {...rest} />;
};
