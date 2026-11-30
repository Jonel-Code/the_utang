export const PAPER_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const PAPER_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform vec2 uRippleOrigin;
uniform float uRippleTime;
uniform float uGrainStrength;
uniform float uLightStrength;
uniform float uTornBottom;
uniform float uTornTop;
uniform float uTicketNotches;
uniform float uTearRoughness;
uniform float uSeed;
uniform float uPaperStyle; // 0 = receipt/yellowpages, 1 = sticky note, 2 = notebook page
uniform float uIsDark; // 0 = light desk, 1 = dark desk
uniform vec4 uPadding; // x: left, y: bottom, z: right, w: top (CSS px)
uniform vec3 uBaseColor;
uniform vec3 uFiberColor;
uniform vec3 uDeckleColor;
uniform vec3 uGlowColor;
uniform vec3 uEdgeColor;
uniform vec3 uRuleColor;
uniform vec3 uMarginColor;
uniform vec3 uShadowColor;
uniform float uShadowAlpha;

float hash1(float n) {
  return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
}

float hash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise1D(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(hash1(i), hash1(i + 1.0), u);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash2(i);
  float b = hash2(i + vec2(1.0, 0.0));
  float c = hash2(i + vec2(0.0, 1.0));
  float d = hash2(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2D(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    value += amp * noise2D(p);
    p *= 2.03;
    amp *= 0.5;
  }
  return value;
}

// Organic hand-ripped paper profile (macro wander + uneven splits + micro pulp fibers)
float tearOffset(float x, float leftX, float rightX, float seed, float roughness) {
  float width = max(rightX - leftX, 1.0);
  float nx = clamp((x - leftX) / width, 0.0, 1.0);
  // Soft taper near left & right corners so the tear meets the side edge naturally
  float edgeTaper = smoothstep(0.0, 0.035, nx) * smoothstep(1.0, 0.965, nx);

  float macroDrift = (noise1D(x * 0.011 + seed * 13.7) - 0.5) * 6.5;
  float midTear = (noise1D(x * 0.044 + seed * 31.3) - 0.5) * 3.8;
  float ridgeSplit = (0.5 - abs(noise1D(x * 0.092 + seed * 57.1) - 0.5)) * 2.6;
  float microFiber = (noise1D(x * 0.27 + seed * 91.9) - 0.5) * 1.45;

  return (macroDrift + midTear + ridgeSplit + microFiber) * roughness * edgeTaper;
}

// Signed distance to the physical paper sheet in CSS pixel space (negative = inside)
float paperSDF(vec2 p, out float bottomTearDist, out float topTearDist) {
  float leftX = uPadding.x;
  float bottomY = uPadding.y;
  float rightX = uResolution.x - uPadding.z;
  float topY = uResolution.y - uPadding.w;

  vec2 center = vec2((leftX + rightX) * 0.5, (bottomY + topY) * 0.5);
  vec2 halfSize = max(vec2((rightX - leftX) * 0.5, (topY - bottomY) * 0.5), vec2(1.0));

  // Crisp paper corners (no rounded-card border radius)
  float r = 1.5;
  vec2 q = abs(p - center) - (halfSize - vec2(r));
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;

  bottomTearDist = 999.0;
  topTearDist = 999.0;

  if (uTornBottom > 0.5) {
    float tearY = bottomY + tearOffset(p.x, leftX, rightX, uSeed, uTearRoughness);
    bottomTearDist = p.y - tearY;
    float dBottom = -bottomTearDist;
    float sideBound = max(leftX - p.x, p.x - rightX);
    float topBound = p.y - topY;
    d = max(dBottom, max(sideBound, topBound));
  }

  if (uTornTop > 0.5) {
    float tearY = topY - tearOffset(p.x, leftX, rightX, uSeed + 19.4, uTearRoughness);
    topTearDist = tearY - p.y;
    float dTop = -topTearDist;
    d = max(d, dTop);
  }

  if (uTicketNotches > 0.5) {
    float midY = center.y;
    float notchRadius = 8.5;
    float leftNotch = length(p - vec2(leftX, midY)) - notchRadius;
    float rightNotch = length(p - vec2(rightX, midY)) - notchRadius;
    d = max(d, -leftNotch);
    d = max(d, -rightNotch);
  }

  return d;
}

void main() {
  vec2 p = vUv * uResolution;
  float leftX = uPadding.x;
  float bottomY = uPadding.y;
  float rightX = uResolution.x - uPadding.z;
  float topY = uResolution.y - uPadding.w;
  float sheetW = max(rightX - leftX, 1.0);
  float sheetH = max(topY - bottomY, 1.0);

  // Normalized coordinates inside the physical paper sheet (0..1)
  vec2 sheetUv = vec2((p.x - leftX) / sheetW, (p.y - bottomY) / sheetH);

  float bottomTearDist = 999.0;
  float topTearDist = 999.0;
  float d = paperSDF(p, bottomTearDist, topTearDist);

  // Soft natural shadow following the exact silhouette
  float tmpA = 0.0;
  float tmpB = 0.0;
  float isSticky = step(0.5, uPaperStyle) * (1.0 - step(1.5, uPaperStyle));
  float isNotebook = step(1.5, uPaperStyle);

  // Sticky notes lift gently toward the bottom-right corner
  float curlFactor = isSticky * smoothstep(0.25, 1.0, sheetUv.x) * smoothstep(0.65, 0.0, sheetUv.y);
  vec2 ambientOffset = vec2(-1.5 - curlFactor * 3.0, 5.0 + curlFactor * 4.5);
  float dAmbient = paperSDF(p + ambientOffset, tmpA, tmpB);
  float dContact = paperSDF(p + vec2(-0.5, 1.6), tmpA, tmpB);
  float ambientSpread = 12.0 + curlFactor * 7.0;
  float ambientShadow = smoothstep(ambientSpread, -1.5, dAmbient) * (uShadowAlpha * (1.0 + curlFactor * 0.45));
  float contactShadow = smoothstep(3.0, -0.5, dContact) * (uShadowAlpha * 0.72);
  float shadowAlpha = clamp(ambientShadow + contactShadow, 0.0, 0.55);

  // Anti-aliased paper mask
  float paperAlpha = 1.0 - smoothstep(-0.75, 0.75, d);

  if (paperAlpha <= 0.001 && shadowAlpha <= 0.001) {
    discard;
  }

  // Quiet cotton-paper surface grain (boosted subtly on dark-dyed stock so fiber tooth stays tangible)
  vec2 aspect = vec2(max(uResolution.x / max(uResolution.y, 1.0), 0.5), 1.0);
  float fineGrain = hash2(floor(p * 0.7)) - 0.5;
  float fiberH = noise2D(vec2(p.x * 0.045, p.y * 0.24)) - 0.5;
  float fiberV = noise2D(vec2(p.x * 0.22, p.y * 0.05)) - 0.5;
  float cloud = fbm2D(vUv * aspect * 3.5 + vec2(uTime * 0.012, -uTime * 0.008)) - 0.5;
  float paperTex = fineGrain * 0.24 + fiberH * 0.2 + fiberV * 0.14 + cloud * 0.28;

  float effectiveGrain = mix(uGrainStrength, max(uGrainStrength * 3.1, 0.28), uIsDark);
  vec3 paperCol = mix(
    uBaseColor,
    uFiberColor,
    clamp(0.5 + paperTex * mix(0.9, 1.35, uIsDark), 0.0, 1.0) * effectiveGrain
  );

  // Subtle darker cotton-pulp tooth variation on dark colored paper
  if (uIsDark > 0.5) {
    float darkTooth = clamp(-paperTex * 1.1, 0.0, 1.0);
    paperCol = mix(paperCol, uShadowColor, darkTooth * 0.14);
  }

  // Sticky-note surface details: subtle top adhesive strip + soft bottom-right lift highlight
  if (isSticky > 0.5) {
    float distFromTop = topY - p.y;
    float adhesiveBand = (1.0 - smoothstep(22.0, 32.0, distFromTop)) * smoothstep(0.0, 2.0, distFromTop);
    vec3 adhesiveTint = mix(uFiberColor, uShadowColor, uIsDark);
    paperCol = mix(paperCol, adhesiveTint, adhesiveBand * mix(0.36, 0.16, uIsDark));

    float liftHighlight = smoothstep(0.55, 1.0, sheetUv.x) * smoothstep(0.45, 0.0, sheetUv.y);
    paperCol = mix(paperCol, uGlowColor, liftHighlight * mix(0.22, 0.34, uIsDark));
  }

  // Notebook page surface details: faint horizontal ruled lines + soft vertical margin + left crease
  if (isNotebook > 0.5) {
    float distFromTop = topY - p.y;
    float distFromLeft = p.x - leftX;

    // Gentle binding crease near the left edge
    float crease = (1.0 - smoothstep(0.0, 18.0, distFromLeft)) * mix(0.24, 0.28, uIsDark);
    vec3 creaseTint = mix(uFiberColor, uShadowColor, uIsDark);
    paperCol = mix(paperCol, creaseTint, crease);

    // Subtle horizontal ruled lines below the page header
    float ruleSpacing = 32.0;
    float inRuleZone = smoothstep(54.0, 62.0, distFromTop) * smoothstep(8.0, 16.0, p.y - bottomY);
    float rulePhase = mod(distFromTop - 60.0, ruleSpacing);
    float ruleLine = (1.0 - smoothstep(0.0, 1.15, min(rulePhase, ruleSpacing - rulePhase))) * inRuleZone;
    paperCol = mix(paperCol, uRuleColor, ruleLine * mix(0.32, 0.17, uIsDark));

    // Subtle vertical red/terracotta notebook margin line
    float marginX = 34.0;
    float marginLine = 1.0 - smoothstep(0.0, 1.15, abs(distFromLeft - marginX));
    paperCol = mix(paperCol, uMarginColor, marginLine * mix(0.26, 0.22, uIsDark));
  }

  // Gentle cursor desk lamp sheen
  vec2 pointerDelta = (vUv - uMouse) * aspect;
  float softLamp = exp(-dot(pointerDelta, pointerDelta) * 2.0);
  float effectiveLight = mix(uLightStrength, max(uLightStrength * 2.4, 0.18), uIsDark);
  paperCol = mix(paperCol, uGlowColor, softLamp * effectiveLight);

  // Delicate tactile press ripple
  float rippleAge = uTime - uRippleTime;
  if (rippleAge > 0.0 && rippleAge < 1.2) {
    float rippleDist = length((vUv - uRippleOrigin) * aspect);
    float wave = sin((rippleDist - rippleAge * 0.95) * 20.0);
    float env = exp(-abs(rippleDist - rippleAge * 0.95) * 10.0) * (1.0 - rippleAge / 1.2);
    paperCol = mix(paperCol, uGlowColor, clamp(wave * env * mix(0.06, 0.12, uIsDark), 0.0, 0.14));
  }

  // Exposed inner cotton-pulp deckle rim along ripped edges
  float minTearDist = min(bottomTearDist, topTearDist);
  if (minTearDist < 6.0) {
    float deckleWidth = 1.6 + noise1D(p.x * 0.19 + uSeed * 7.3) * 2.6;
    float deckleMask = 1.0 - smoothstep(0.4, deckleWidth, minTearDist);
    float pulpGrain = 0.65 + 0.35 * hash2(floor(p * 1.1));
    float creaseShadow = smoothstep(0.0, 1.2, minTearDist) * (1.0 - smoothstep(1.2, deckleWidth + 1.8, minTearDist));
    paperCol = mix(paperCol, uEdgeColor, creaseShadow * mix(0.12, 0.22, uIsDark));
    paperCol = mix(paperCol, uDeckleColor, deckleMask * pulpGrain * mix(0.85, 0.78, uIsDark));
  }

  // Whisper-thin edge definition (even softer on sticky notes so there is no border feel)
  float edgeStrength = mix(mix(0.28, 0.34, uIsDark), mix(0.12, 0.20, uIsDark), isSticky);
  float borderStroke = (1.0 - smoothstep(0.0, 1.15, -d)) * smoothstep(2.0, 4.5, minTearDist);
  paperCol = mix(paperCol, uEdgeColor, borderStroke * edgeStrength);

  // Composite paper over its own drop shadow
  float outAlpha = paperAlpha + shadowAlpha * (1.0 - paperAlpha);
  vec3 outColor = (paperCol * paperAlpha + uShadowColor * shadowAlpha * (1.0 - paperAlpha)) / max(outAlpha, 0.0001);

  gl_FragColor = vec4(outColor, outAlpha);
  #include <colorspace_fragment>
}
`;
