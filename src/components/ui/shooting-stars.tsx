import { BackgroundCanvas, type BackgroundCanvasProps } from "@/components/ui/background-canvas";

/*
 * Shooting stars background, written for EstateOS on the local BackgroundCanvas
 * host (components/ui/background-canvas.tsx). Its props follow the public API
 * of shadcn.io's "Shooting Stars" background; the scene itself is our own,
 * because the published source is a paid component.
 */

export interface ShootingStarsProps extends Omit<BackgroundCanvasProps, "atlas" | "colors" | "palettes" | "scene" | "simulation" | "still" | "uniforms"> {
  /** The direction the stars travel, in degrees below the horizon. @default 32 */
  angle?: number;
  /** How often a star shoots: 1 is a few every ten seconds. @default 1 */
  frequency?: number;
  /** A soft glow rising from the bottom of the sky, 0 to 1. @default 0.5 */
  haze?: number;
  /** The colour of that glow. @default "#5a5cff" */
  hazeColor?: string;
  /** How long the trails are. @default 1 */
  length?: number;
  /** How thick the trails are, in pixels. @default 1.6 */
  lineWidth?: number;
  /** How much the direction varies from star to star, in radians. @default 0.25 */
  spread?: number;
  /** The colour of the stars and the head of each trail. @default "#e8eeff" */
  starColor?: string;
  /** How many still stars fill the sky. @default 1 */
  starDensity?: number;
  /** How large the still stars are. @default 2.6 */
  starSize?: number;
  /** The colour the trails fade through. @default "#7cc4ff" */
  trailColor?: string;
  /** How much the still stars twinkle, 0 to 1. @default 0.6 */
  twinkle?: number;
}

const SCENE = /* glsl */ `
uniform vec3 uStar[8];
uniform int uStarCount;
uniform vec3 uTrail[8];
uniform int uTrailCount;
uniform vec3 uHazeColor[8];
uniform int uHazeColorCount;
uniform float uAngle;
uniform float uFrequency;
uniform float uHaze;
uniform float uLength;
uniform float uLineWidth;
uniform float uSpread;
uniform float uStarDensity;
uniform float uStarSize;
uniform float uTwinkle;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(float n) { return fract(sin(vec2(n, n + 1.7)) * vec2(43758.5453, 22578.1459)); }

vec4 scene(vec2 frag) {
  vec2 uv = uvOf(frag);
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float px = 1.0 / uResolution.y;
  vec3 star = ramp(uStar, uStarCount, 0.0);
  vec3 trail = ramp(uTrail, uTrailCount, 0.0);
  vec3 light = vec3(0.0);

  // Still stars: one chance per grid cell, twinkling on their own rhythm.
  float cells = 34.0 * sqrt(max(uStarDensity, 0.05));
  vec2 g = p * cells;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash(id);
  if (h > 0.62) {
    vec2 offset = (hash2(h * 91.0) - 0.5) * 0.7;
    float size = (0.35 + 0.65 * hash(id + 3.1)) * uStarSize * px * cells * 0.5;
    float twinkle = 1.0 - uTwinkle + uTwinkle * (0.5 + 0.5 * sin(uTime * (0.8 + h * 2.4) + h * 40.0));
    float s = smoothstep(size, 0.0, length(f - offset)) * twinkle * (0.35 + 0.65 * hash(id + 7.3));
    light += star * s;
  }

  // Shooting stars: a few slots, each firing now and then from a random point high in the sky.
  float base = radians(uAngle);
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float period = (6.0 + fk * 2.7) / max(uFrequency, 0.05);
    float clock = uTime + fk * 3.3;
    float cycle = floor(clock / period);
    float local = clock - cycle * period;
    float duration = 1.2;
    if (local > duration) continue;
    vec2 rnd = hash2(cycle * 13.0 + fk * 7.0);
    float ang = base + (rnd.y - 0.5) * 2.0 * uSpread;
    vec2 dir = vec2(cos(ang), -sin(ang));
    vec2 start = vec2((rnd.x * 1.1 - 0.15) * aspect, 0.62 + rnd.y * 0.36);
    float progress = local / duration;
    vec2 head = start + dir * progress * 0.75;
    vec2 rel = p - head;
    float along = dot(rel, -dir);
    float across = abs(dot(rel, vec2(-dir.y, dir.x)));
    float len = 0.2 * uLength;
    float width = uLineWidth * px * 0.9;
    float tail = smoothstep(len, 0.0, along) * step(-width * 2.0, along);
    float line = smoothstep(width * 1.5, 0.0, across) * tail;
    float glowHead = exp(-length(rel) / (width * 2.5));
    float fade = smoothstep(0.0, 0.12, progress) * smoothstep(1.0, 0.55, progress);
    vec3 c = mix(trail, star, smoothstep(len * 0.5, 0.0, along));
    light += c * (line * 0.85 + glowHead * 0.9) * fade;
  }

  // Haze low in the sky.
  float haze = uHaze * 0.32 * smoothstep(0.65, 0.0, uv.y) * (0.65 + 0.35 * snoise(vec2(p.x * 1.4 + uTime * 0.015, uv.y * 2.0)));
  light += ramp(uHazeColor, uHazeColorCount, 0.0) * haze;

  light = clamp(light, 0.0, 1.0) * smoothstep(0.0, 1.0, uIntro * 1.4);
  return vec4(light, max(max(light.r, light.g), light.b));
}
`;

/**
 * A night sky: still stars that twinkle, and now and then a star that shoots
 * across at `angle`, its trail fading from `starColor` through `trailColor`.
 * Runs only while on screen and holds a still frame with reduced motion.
 */
export const ShootingStars = (props: ShootingStarsProps) => {
  const {angle = 32, frequency = 1, haze = 0.5, hazeColor = "#5a5cff", length = 1, lineWidth = 1.6, spread = 0.25, starColor = "#e8eeff", starDensity = 1, starSize = 2.6, trailColor = "#7cc4ff", twinkle = 0.6, ...rest} = props;
  return <BackgroundCanvas data-slot="shooting-stars" scene={SCENE} still={4.6}
    palettes={{uStar: [starColor], uTrail: [trailColor], uHazeColor: [hazeColor]}}
    uniforms={{uAngle: angle, uFrequency: frequency, uHaze: haze, uLength: length, uLineWidth: lineWidth, uSpread: spread, uStarDensity: starDensity, uStarSize: starSize, uTwinkle: twinkle}}
    {...rest} />;
};
