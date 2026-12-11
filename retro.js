// Retro look: the scene is drawn at a low resolution and shown with crisp, square pixels; this effect
// then reduces the palette with ordered (Bayer) dithering, like late-90s PC and console 3D, but with modern light.
import { Effect } from "postprocessing";
import { Uniform } from "three";

const frag = `
  uniform float levels;
  float bayer4(vec2 p) {
    int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
    int i = x + y * 4;
    int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    return (float(m[i]) + 0.5) / 16.0;
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 c = pow(max(inputColor.rgb, 0.0), vec3(1.0 / 2.2));        // dither in display space so steps look even
    float d = bayer4(gl_FragCoord.xy) - 0.5;
    c = floor(c * levels + d + 0.5) / levels;
    outputColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), inputColor.a);
  }`;

export class RetroEffect extends Effect {
  constructor({ levels = 22 } = {}) {
    super("RetroEffect", frag, { uniforms: new Map([["levels", new Uniform(levels)]]) });
  }
}

// How many rendered pixels tall the picture should be (the canvas is scaled up with crisp pixels).
export const RETRO_LINES = 760;
