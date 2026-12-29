(() => {
  const hero = document.querySelector('.hero');
  const scene = document.querySelector('.scene');
  const dotField = document.querySelector('#dot-field');
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const heroDots = createHeroDots(document.querySelector('#site-dots'), hero, motionPreference);
  let robot = document.querySelector('#robot');
  const points = readPointCloud();
  const cratePoints = makeCrate();
  const centauro = createCentauroCloud();
  const particleCount = points.length + centauro.size;
  const pointer = { active: false, x: 0, y: 0, driftX: 0, driftY: 0 };
  const brush = { dt: 0, radius: 0, radiusSquared: 0, spring: 0, drag: 0, pointScale: 1, nearRobot: false };
  const offsetsX = new Float32Array(particleCount);
  const offsetsY = new Float32Array(particleCount);
  const velocityX = new Float32Array(particleCount);
  const velocityY = new Float32Array(particleCount);
  const floorColumns = 26;
  const floorRows = 17;
  const floorPoints = floorColumns * floorRows;
  const floorDotScale = 32;
  const scatterStrength = 1.55;
  const panSeconds = 1.46;
  const g1End = G1Motion.timing.end;
  const centauroStart = g1End + panSeconds;
  const centauroEnd = centauroStart + CentauroMotion.end;
  const cycleSeconds = centauroEnd + panSeconds;

  const themes = {
    light: {
      shell: [31, 46, 77], reflection: [78, 104, 152], visor: [11, 103, 222],
      echo: [73, 106, 162], dots: '83 116 165', pointer: [38, 109, 211],
      crate: [54, 83, 134], crateEdge: [41, 102, 180],
    },
    dark: {
      shell: [75, 107, 165], reflection: [218, 235, 255], visor: [116, 217, 255],
      echo: [114, 161, 232], dots: '143 178 232', pointer: [141, 214, 255],
      crate: [148, 182, 227], crateEdge: [190, 224, 255],
    },
  };

  const layers = [
    { delay: .58, spread: 51, density: .27, opacity: .23 },
    { delay: .36, spread: 33, density: .35, opacity: .34 },
    { delay: .18, spread: 16, density: .46, opacity: .47 },
    { delay: 0, spread: 0, density: 1, opacity: 1 },
  ].map(layer => ({ ...layer, bones: new Float32Array(G1Motion.boneCount * G1Motion.matrixSize) }));

  let renderer;
  let vertices;
  let layout;
  let theme = themes[PortfolioTheme.current];
  let frameTime = 0;
  let lastFrame;
  let pendingFrame = 0;
  let inView = true;
  let g1WasVisible = false;
  let centauroWasVisible = false;

  function readPointCloud() {
    const bytes = Uint8Array.from(atob(G1_POINT_DATA), character => character.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const parts = Array.from({ length: G1Motion.boneCount }, () => []);
    for (let offset = 0, index = 0; offset < bytes.length; offset += 11, index++) {
      const part = bytes[offset + 4];
      const edge = bytes[offset + 9] / 255;
      const seed = bytes[offset + 10] / 255;
      const selection = ((index * 104729) % 65521) / 65521;
      parts[part].push({
        index, part, edge, seed, selection,
        x: view.getUint16(offset, true) / 8,
        y: view.getUint16(offset + 2, true) / 8,
        second: bytes[offset + 5],
        weight: bytes[offset + 6] / 255,
        luma: bytes[offset + 7] / 255,
        visor: bytes[offset + 8] / 255,
      });
    }
    return G1Motion.paintingOrder.flatMap(part => parts[part]);
  }

  function makeCrate() {
    const faces = [
      { corners: [[-38, -75], [82, -55], [43, -21], [-79, -41]], columns: 30, rows: 12, shade: .72 },
      { corners: [[-79, -41], [43, -21], [43, 72], [-79, 52]], columns: 31, rows: 24, shade: .86 },
      { corners: [[43, -21], [82, -55], [82, 39], [43, 72]], columns: 13, rows: 24, shade: .64 },
    ];
    const result = [];
    for (const face of faces) {
      const [topLeft, topRight, bottomRight, bottomLeft] = face.corners;
      for (let row = 0; row <= face.rows; row++) {
        const v = row / face.rows;
        for (let column = 0; column <= face.columns; column++) {
          const u = column / face.columns;
          const seed = ((result.length * 2713) % 1777) / 1777;
          const edge = Math.min(u, v, 1 - u, 1 - v) < .017;
          const tape = face.shade > .6 && u > .47 && u < .56;
          const jitter = edge ? 0 : (seed - .5) * 2.35;
          result.push({
            x: mix(mix(topLeft[0], topRight[0], u), mix(bottomLeft[0], bottomRight[0], u), v) + jitter,
            y: mix(mix(topLeft[1], topRight[1], u), mix(bottomLeft[1], bottomRight[1], u), v) - jitter * .92,
            seed, tape, edge, shade: face.shade,
          });
        }
      }
    }
    return result;
  }

  function choosePoints() {
    let count = 0;
    const quality = renderer.isCanvas ? .68 : 1;
    for (const layer of layers) {
      layer.points = points.filter(point => point.selection < Math.min(1,
        quality * layer.density + (layer.delay ? point.edge * .15 : 0)));
      layer.crateIndex = layer.delay ? -1 : layer.points.findIndex(point => point.part === 7);
      count += layer.points.length;
    }
    vertices = new Float32Array((count + layers.length * centauro.size + cratePoints.length + floorPoints) * 7);
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function updateTheme() {
    theme = themes[PortfolioTheme.current];
    heroDots.updateTheme();
    for (const point of points) {
      const shine = point.luma ** .86;
      point.red = mix(mix(theme.shell[0], theme.reflection[0], shine), theme.visor[0], point.visor) / 255;
      point.green = mix(mix(theme.shell[1], theme.reflection[1], shine), theme.visor[1], point.visor) / 255;
      point.blue = mix(mix(theme.shell[2], theme.reflection[2], shine), theme.visor[2], point.visor) / 255;
      point.opacity = Math.min(1, .56 + shine * .43 + point.edge * .12 + point.visor * .18);
    }
    if (layout) {
      drawDotField();
      draw(0);
    }
  }

  function resize() {
    const width = Math.max(1, scene.clientWidth);
    const height = Math.max(1, scene.clientHeight);
    const wide = width >= 520;
    const modelHeight = 1153;
    const scaleX = Math.min(Math.max(1, width - 12) / 1020, height / modelHeight, .91);
    const scale = Math.min(Math.max(1, height - 32) / modelHeight, scaleX * 1.23, .91);
    const centerX = width * .49;
    const originY = (height - modelHeight * scale) * .50 + 126 * scale;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    layout = { width, height, scale, scaleX, centerX, originY, pixelRatio, wide };

    renderer.resize(width, height, pixelRatio);
    dotField.width = Math.round(width * pixelRatio);
    dotField.height = Math.round(height * pixelRatio);
    drawDotField();
    draw(0);
  }

  function drawDotField() {
    const ctx = dotField.getContext('2d');
    const { width, height, scale, centerX, originY, pixelRatio, wide } = layout;
    const floor = originY + 1005 * scale;
    const center = centerX - width * (wide ? .035 : 0);
    const halfWidth = width * .59;
    const columns = wide ? 64 : 50;
    const rows = 30;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = `rgb(${theme.dots})`;

    for (let row = 0; row < rows; row++) {
      const depth = row / (rows - 1);
      const distance = depth ** 1.62;
      const yBase = floor + height * (.30 * distance - .174);
      for (let column = 0; column < columns; column++) {
        const side = 2 * column / (columns - 1) - 1;
        const x = center + side * halfWidth * (.57 + .43 * depth);
        if (x < 0 || x > width) continue;

        const roll = Math.sin(side * 5.4 - depth * 4.8) * (.32 + distance * .68);
        const ripple = Math.sin(side * 9 + depth * 4.9) * .28;
        const y = yBase + (roll + ripple) * height * .058;
        const rim = Math.sin(Math.PI * depth) ** .65;
        const fade = (1 - Math.abs(side) ** 2.3) * rim;
        ctx.globalAlpha = fade * (theme === themes.dark ? .34 : .38) * (.52 + .48 * distance);
        ctx.beginPath();
        ctx.arc(x, y, (.44 + .65 * distance) * floorDotScale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function paintCrate(vertex, crate, cameraX, diameter, pan, exposure) {
    const { centerX, originY, width, scaleX, scale } = layout;
    const x = centerX + (crate.x - cameraX) * scaleX + pan;
    const y = originY + crate.y * scale;
    const edgeFade = Math.max(0, Math.min(1, (x + 12) / 72, (width - x + 12) / 72));
    if (edgeFade <= 0) return vertex;

    for (const point of cratePoints) {
      const rim = point.edge || point.tape ? .85 : 0;
      vertices[vertex++] = x + point.x * scaleX;
      vertices[vertex++] = y + point.y * scale;
      vertices[vertex++] = diameter * (1.3 + point.seed * .58 + rim * .40);
      vertices[vertex++] = mix(theme.crate[0], theme.crateEdge[0], rim) / 255;
      vertices[vertex++] = mix(theme.crate[1], theme.crateEdge[1], rim) / 255;
      vertices[vertex++] = mix(theme.crate[2], theme.crateEdge[2], rim) / 255;
      vertices[vertex++] = (point.shade + rim * .12) * edgeFade * exposure;
    }
    return vertex;
  }

  function scatter(index, x, y, seed) {
    const { dt, radius, radiusSquared, spring, drag, pointScale } = brush;
    let amount = 0;
    let targetX = 0;
    let targetY = 0;
    const deltaX = x - pointer.x;
    const deltaY = y - pointer.y;
    const distanceSquared = deltaX * deltaX + deltaY * deltaY;
    if (pointer.active && distanceSquared < radiusSquared) {
      brush.nearRobot = true;
      const distance = Math.max(1, Math.sqrt(distanceSquared));
      amount = Math.max(0, 1 - distance / radius) ** 1.5;
      const push = amount * (38 + 31 * seed) * pointScale * scatterStrength / distance;
      const turn = (seed - .5) * .74;
      targetX = (deltaX - deltaY * turn) * push + pointer.driftX * amount;
      targetY = (deltaY + deltaX * turn) * push + pointer.driftY * amount;
    }
    velocityX[index] = (velocityX[index] + (targetX - offsetsX[index]) * spring) * drag;
    velocityY[index] = (velocityY[index] + (targetY - offsetsY[index]) * spring) * drag;
    offsetsX[index] += velocityX[index] * dt;
    offsetsY[index] += velocityY[index] * dt;
    return amount;
  }

  function paintG1(vertex, time, pan = 0, exposure = 1) {
    const { scale, scaleX, centerX, originY, width } = layout;
    const { pointScale } = brush;
    const current = G1Motion.sample(time);
    const cameraX = current.worldX - current.lead;
    const recent = G1Motion.sample(Math.max(0, time - .22));
    const speed = current.locomotion * (.34 + .66 * current.run);
    const recentSpeed = recent.locomotion * (.34 + .66 * recent.run);
    const trailEnergy = .73 * speed + .27 * recentSpeed;
    const trailDelay = mix(.38, 1.34, trailEnergy);
    const trailSpread = mix(.22, 1.60, trailEnergy);
    for (const layer of layers) {
      const echo = layer.delay > 0;
      const frame = echo ? G1Motion.sample(Math.max(0, time - layer.delay * trailDelay)) : current;
      G1Motion.pose(frame, layer.bones);
      const stageX = centerX + pan + (frame.worldX - cameraX + layer.spread * trailSpread - G1Motion.centerX) * scaleX;
      const intensity = echo ? mix(.51, 1.18, trailEnergy) * Math.min(1, time / .25) : mix(.95, 1.10, speed);
      if (!intensity || !exposure) continue;

      for (let pointIndex = 0; pointIndex < layer.points.length; pointIndex++) {
        if (pointIndex === layer.crateIndex) {
          vertex = paintCrate(vertex, current.crate, cameraX, pointScale, pan, exposure);
        }
        const point = layer.points[pointIndex];
        const { index, part, second, weight, luma, edge, seed, visor } = point;
        let x = G1Motion.mapX(layer.bones, part, point.x, point.y);
        let y = G1Motion.mapY(layer.bones, part, point.x, point.y);
        if (weight > 0) {
          x = mix(x, G1Motion.mapX(layer.bones, second, point.x, point.y), weight);
          y = mix(y, G1Motion.mapY(layer.bones, second, point.x, point.y), weight);
        }
        x = stageX + x * scaleX;
        y = originY + y * scale;

        const disturbance = echo ? 0 : scatter(index, x, y, seed);
        if (!echo) {
          x += offsetsX[index];
          y += offsetsY[index];
        }

        vertices[vertex++] = x;
        vertices[vertex++] = y;
        vertices[vertex++] = pointScale * (1.44 + seed * .81 + luma * .49 + edge * .20
          + visor * .72 + disturbance * .90) * (echo ? .84 : 1);
        const colorMix = echo ? .72 : 0;
        const ambientFade = echo ? Math.max(0, Math.min(1, x / 38, (width - x) / 38)) : 1;
        vertices[vertex++] = mix(mix(point.red, theme.echo[0] / 255, colorMix), theme.pointer[0] / 255, disturbance * .58);
        vertices[vertex++] = mix(mix(point.green, theme.echo[1] / 255, colorMix), theme.pointer[1] / 255, disturbance * .58);
        vertices[vertex++] = mix(mix(point.blue, theme.echo[2] / 255, colorMix), theme.pointer[2] / 255, disturbance * .58);
        vertices[vertex++] = Math.min(1, (point.opacity + disturbance * .22) * intensity) * layer.opacity * ambientFade * exposure;
      }
    }
    return vertex;
  }

  function paintCentauroFloor(vertex, view, pointScale, exposure) {
    const { centerX, floorY, yaw, tilt, scaleX, scaleY, travel, width } = view;
    const longitudinal = .147;
    const firstColumn = Math.floor(travel / longitudinal) - 12;
    const xU = -Math.cos(yaw) * scaleX;
    const xV = Math.sin(yaw) * scaleX;
    const yU = Math.sin(yaw) * Math.sin(tilt) * scaleY;
    const yV = Math.cos(yaw) * Math.sin(tilt) * scaleY;
    const color = theme.echo;
    for (let column = firstColumn; column < firstColumn + floorColumns; column++) {
      for (let row = 0; row < floorRows; row++) {
        const seed = ((column * 12583 + row * 7309 + 48017) & 8191) / 8191;
        const u = (column + .24 * seed) * longitudinal - travel;
        const v = (row - 8 + .23 * seed) * .119;
        const x = centerX + u * xU + v * xV;
        const y = floorY + u * yU + v * yV;
        const edge = Math.min(1, x / 46, (width - x) / 46);
        const fade = 1 - (u / 1.95) ** 2 - (v / 1.02) ** 2;
        if (edge <= 0 || fade <= 0) continue;

        vertices[vertex++] = x;
        vertices[vertex++] = y;
        vertices[vertex++] = pointScale * (.98 + .72 * seed + .52 * (v + 1) / 2) * floorDotScale;
        vertices[vertex++] = color[0] / 255;
        vertices[vertex++] = color[1] / 255;
        vertices[vertex++] = color[2] / 255;
        vertices[vertex++] = Math.min(1, fade) ** .72 * edge * exposure * (.17 + .14 * seed);
      }
    }
    return vertex;
  }

  function paintCentauro(vertex, time, pan = 0, exposure = 1) {
    const { width, height, centerX, originY, scaleX, scale } = layout;
    const { pointScale } = brush;
    if (!exposure) return vertex;
    const current = CentauroMotion.sample(time);
    const recent = CentauroMotion.sample(time - .22);
    const energy = .73 * current.energy + .27 * recent.energy;
    const trailDelay = mix(.39, 1.26, energy);
    const trailSpread = mix(.18, 1.23, energy);
    const quality = renderer.isCanvas ? .65 : .95;
    const view = {
      width, height, travel: current.travel,
      centerX: centerX + pan + width * (.023 * current.energy + .011 * current.framing - .012),
      floorY: originY + (895 - 31 * current.focus) * scale,
      scaleX: Math.min(scaleX * 525, width * .495),
      scaleY: scale * 581,
      yaw: .589 + .130 * current.focus,
      tilt: .220 + .080 * current.focus,
    };

    vertex = paintCentauroFloor(vertex, view, pointScale, exposure);
    for (const layer of layers) {
      const echo = layer.delay > 0;
      const frame = echo ? CentauroMotion.sample(time - layer.delay * trailDelay) : current;
      const intensity = echo ? mix(.41, 1.08, energy) * Math.min(1, time / .30)
        : mix(.95, 1.12, current.energy);
      if (!intensity) continue;
      const layerView = { ...view, centerX: view.centerX + layer.spread * trailSpread * scaleX };
      centauro.paint(frame, layerView, quality * layer.density, !echo,
        (index, x, y, light, opacity, seed, edge, tint, prop) => {
          const particle = points.length + index;
          const disturbance = echo || prop ? 0 : scatter(particle, x, y, seed);
          if (!echo && !prop) {
            x += offsetsX[particle];
            y += offsetsY[particle];
          }
          const colorMix = echo ? .73 : 0;
          const ambientFade = Math.max(0, Math.min(1, x / 24, (width - x) / 24));
          vertices[vertex++] = x;
          vertices[vertex++] = y;
          vertices[vertex++] = pointScale * (1.43 + seed * .75 + light * .54 + edge * .23
            + tint * .26 + disturbance * .9) * (echo ? .84 : 1);
          for (let channel = 0; channel < 3; channel++) {
            const surface = mix(theme.shell[channel], theme.reflection[channel], light);
            const lit = mix(surface, theme.visor[channel], tint);
            vertices[vertex++] = mix(mix(lit, theme.echo[channel], colorMix),
              theme.pointer[channel], disturbance * .58) / 255;
          }
          const brightness = theme === themes.dark && !prop ? .84 + .25 * light : 1;
          vertices[vertex++] = Math.min(1, opacity * intensity * brightness + disturbance * .22)
            * layer.opacity * ambientFade * exposure;
        });
    }
    return vertex;
  }

  function clearOffsets(from = 0, to = particleCount) {
    offsetsX.fill(0, from, to);
    offsetsY.fill(0, from, to);
    velocityX.fill(0, from, to);
    velocityY.fill(0, from, to);
  }

  function draw(dt) {
    const { scale, width } = layout;
    brush.dt = dt;
    brush.radius = Math.max(61, 152 * scale);
    brush.radiusSquared = brush.radius * brush.radius;
    brush.spring = 92 * dt;
    brush.drag = Math.exp(-12.5 * dt);
    brush.pointScale = Math.max(.70, Math.min(1.28, scale / .67));
    brush.nearRobot = false;

    const time = frameTime % cycleSeconds;
    const travel = width * .86;
    const g1Visible = time < centauroStart || time >= centauroEnd;
    const centauroVisible = time >= g1End;
    let vertex = 0;

    if (time < g1End) {
      vertex = paintG1(vertex, time);
    } else if (time < centauroStart) {
      const pan = cameraEase((time - g1End) / panSeconds);
      vertex = paintG1(vertex, g1End - .00001, travel * pan, panExposure(1 - pan));
      vertex = paintCentauro(vertex, 0, -travel * (1 - pan), panExposure(pan));
    } else if (time < centauroEnd) {
      vertex = paintCentauro(vertex, time - centauroStart);
    } else {
      const pan = cameraEase((time - centauroEnd) / panSeconds);
      vertex = paintCentauro(vertex, CentauroMotion.end, travel * pan, panExposure(1 - pan));
      vertex = paintG1(vertex, 0, -travel * (1 - pan), panExposure(pan));
    }

    if (g1WasVisible && !g1Visible) clearOffsets(0, points.length);
    if (centauroWasVisible && !centauroVisible) clearOffsets(points.length);
    g1WasVisible = g1Visible;
    centauroWasVisible = centauroVisible;
    heroDots.setRobotHover(brush.nearRobot);
    renderer.draw(vertices.subarray(0, vertex));
  }

  function cameraEase(t) {
    return t ** 3 * (10 + t * (-15 + t * 6));
  }

  function panExposure(progress) {
    return cameraEase(Math.min(1, progress / .43));
  }

  function animate(now) {
    pendingFrame = 0;
    if (document.hidden || motionPreference.matches || !inView) return;
    const elapsed = lastFrame === undefined ? 17 : now - lastFrame;
    if (lastFrame === undefined || !renderer.isCanvas || elapsed >= 29) {
      const dt = Math.min(elapsed / 1000, .04);
      lastFrame = now;
      frameTime += elapsed / 1000;
      const drift = Math.exp(-7 * dt);
      pointer.driftX *= drift;
      pointer.driftY *= drift;
      draw(dt);
    }
    pendingFrame = requestAnimationFrame(animate);
  }

  function setAnimation() {
    cancelAnimationFrame(pendingFrame);
    lastFrame = undefined;
    if (motionPreference.matches) {
      releasePointer();
      clearOffsets();
      draw(0);
    } else if (!document.hidden && inView) {
      pendingFrame = requestAnimationFrame(animate);
    }
  }

  function useCanvasFallback() {
    const replacement = robot.cloneNode();
    robot.replaceWith(replacement);
    robot = replacement;
    renderer = createCanvasRenderer(robot);
    choosePoints();
    if (layout) resize();
  }

  try {
    renderer = createPointRenderer(robot, layers.length * particleCount + cratePoints.length + floorPoints);
    choosePoints();
    robot.addEventListener('webglcontextlost', useCanvasFallback, { once: true });
  } catch {
    useCanvasFallback();
  }

  hero.addEventListener('pointermove', event => {
    if (motionPreference.matches || (event.pointerType === 'touch' && !event.buttons)) return;
    if (!inView || !scene.contains(event.target)) {
      pointer.active = false;
      heroDots.setRobotHover(false);
      return;
    }

    const bounds = scene.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    pointer.driftX = pointer.active ? Math.max(-24, Math.min(24, (x - pointer.x) * .4)) : 0;
    pointer.driftY = pointer.active ? Math.max(-24, Math.min(24, (y - pointer.y) * .4)) : 0;
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
  }, { passive: true });

  function releasePointer() {
    pointer.active = false;
    heroDots.setRobotHover(false);
  }

  hero.addEventListener('pointerleave', releasePointer);
  window.addEventListener('pointercancel', releasePointer);
  window.addEventListener('blur', releasePointer);
  window.addEventListener('scroll', releasePointer, { passive: true });
  window.addEventListener('pointerup', event => {
    if (event.pointerType === 'touch') releasePointer();
  });

  window.addEventListener('portfolio-themechange', updateTheme);
  motionPreference.addEventListener('change', setAnimation);
  document.addEventListener('visibilitychange', setAnimation);
  new ResizeObserver(resize).observe(scene);
  new IntersectionObserver(([entry]) => {
    if (inView === entry.isIntersecting) return;
    inView = entry.isIntersecting;
    releasePointer();
    setAnimation();
  }).observe(scene);
  updateTheme();
  resize();
  setAnimation();
})();
