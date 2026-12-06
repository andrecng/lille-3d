import {
  asciiModes,
  asciiPalettes,
  fragmentSource,
  vertexSource,
  type AsciiMode,
  type AsciiPalette,
} from "./ascii-shaders";

export interface AsciiRendererOptions {
  palette?: AsciiPalette;
  cellSize?: [number, number];
  crt?: boolean;
  fade?: [number, number];
}

function glyphAtlas(ramp: string) {
  const atlas = document.createElement("canvas");
  const width = 32;
  const height = 46;
  atlas.width = width * ramp.length;
  atlas.height = height;
  const ctx = atlas.getContext("2d");
  if (!ctx) throw new Error("ASCII glyph atlas unavailable");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, atlas.width, atlas.height);
  ctx.fillStyle = "#fff";
  ctx.font =
    '700 34px "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  Array.from(ramp).forEach((glyph, index) =>
    ctx.fillText(glyph, (index + 0.5) * width, height / 2 + 2)
  );
  return atlas;
}

export function createAsciiRenderer(
  gl: WebGL2RenderingContext,
  mode: AsciiMode,
  options: AsciiRendererOptions = {}
) {
  const config = asciiModes[mode];
  const colors = asciiPalettes[options.palette ?? "aurora"];
  const cellSize = options.cellSize ?? [9, 13];
  const fade = options.fade ?? [0, 0];
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  const shaders: WebGLShader[] = [];

  function dispose() {
    for (const shader of shaders) gl.deleteShader(shader);
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  }

  try {
    if (!program || !buffer || !texture)
      throw new Error("ASCII WebGL allocation failed");

    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertexSource],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("ASCII shader allocation failed");
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(
          gl.getShaderInfoLog(shader) ?? "ASCII shader compilation failed"
        );
      }
      gl.attachShader(program, shader);
    }

    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(
        gl.getProgramInfoLog(program) ?? "ASCII shader link failed"
      );
    }
    for (const shader of shaders.splice(0)) {
      gl.detachShader(program, shader);
      gl.deleteShader(shader);
    }

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    const position = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      glyphAtlas(config.ramp)
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const loc = (name: string) => gl.getUniformLocation(program, name);
    const resolution = loc("uRes");
    const time = loc("uTime");
    const density = loc("uDpr");
    gl.uniform1i(loc("uAtlas"), 0);
    gl.uniform1f(loc("uN"), config.ramp.length);
    gl.uniform1f(loc("uCrt"), options.crt ? 1 : 0);
    gl.uniform2f(loc("uCell"), cellSize[0], cellSize[1]);
    gl.uniform1i(loc("uMode"), config.index);
    gl.uniform1i(loc("uStyle"), config.style);
    gl.uniform3f(loc("uBg"), colors.bg[0], colors.bg[1], colors.bg[2]);
    gl.uniform3f(loc("uLo"), colors.lo[0], colors.lo[1], colors.lo[2]);
    gl.uniform3f(loc("uMid"), colors.mid[0], colors.mid[1], colors.mid[2]);
    gl.uniform3f(loc("uHi"), colors.hi[0], colors.hi[1], colors.hi[2]);
    gl.uniform2f(loc("uFade"), fade[0], fade[1]);

    return {
      draw(width: number, height: number, dpr: number, seconds: number) {
        gl.viewport(0, 0, width, height);
        gl.uniform2f(resolution, width, height);
        gl.uniform1f(density, dpr);
        gl.uniform1f(time, seconds);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
