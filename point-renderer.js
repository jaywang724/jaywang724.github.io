function createPointRenderer(canvas, capacity) {
  const components = 7;
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
  if (!gl) return createCanvasRenderer(canvas);

  const vertex = `
    attribute vec2 a_position;
    attribute float a_diameter;
    attribute vec4 a_color;
    uniform vec2 u_viewport;
    uniform float u_ratio;
    varying mediump vec4 v_color;

    void main() {
      vec2 position = a_position / u_viewport * 2.0 - 1.0;
      gl_Position = vec4(position.x, -position.y, 0.0, 1.0);
      gl_PointSize = max(1.0, a_diameter * u_ratio);
      v_color = a_color;
    }
  `;

  const fragment = `
    precision mediump float;
    varying mediump vec4 v_color;

    void main() {
      float radius = distance(gl_PointCoord, vec2(0.5));
      float coverage = 1.0 - smoothstep(0.22, 0.50, radius);
      gl_FragColor = vec4(v_color.rgb, v_color.a * coverage);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  const program = gl.createProgram();
  const vertexShader = compile(gl.VERTEX_SHADER, vertex);
  const fragmentShader = compile(gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, capacity * components * Float32Array.BYTES_PER_ELEMENT, gl.DYNAMIC_DRAW);

  function attribute(name, size, offset) {
    const location = gl.getAttribLocation(program, name);
    const bytes = Float32Array.BYTES_PER_ELEMENT;
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, components * bytes, offset * bytes);
  }

  attribute('a_position', 2, 0);
  attribute('a_diameter', 1, 2);
  attribute('a_color', 4, 3);
  const viewport = gl.getUniformLocation(program, 'u_viewport');
  const ratio = gl.getUniformLocation(program, 'u_ratio');
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    isCanvas: false,
    resize(width, height, pixelRatio) {
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(viewport, width, height);
      gl.uniform1f(ratio, pixelRatio);
    },
    draw(vertices) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
      gl.drawArrays(gl.POINTS, 0, vertices.length / components);
    },
  };
}

function createCanvasRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  const colors = new Map();
  let width = 1;
  let height = 1;

  function color(red, green, blue) {
    const r = Math.round(red * 31);
    const g = Math.round(green * 31);
    const b = Math.round(blue * 31);
    const id = r * 1024 + g * 32 + b;
    if (!colors.has(id)) colors.set(id, `rgb(${r * 8} ${g * 8} ${b * 8})`);
    return colors.get(id);
  }

  return {
    isCanvas: true,
    resize(nextWidth, nextHeight, pixelRatio) {
      width = nextWidth;
      height = nextHeight;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    },
    draw(vertices) {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < vertices.length; i += 7) {
        ctx.fillStyle = color(vertices[i + 3], vertices[i + 4], vertices[i + 5]);
        ctx.globalAlpha = vertices[i + 6];
        ctx.beginPath();
        ctx.arc(vertices[i], vertices[i + 1], vertices[i + 2] * .40, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}
