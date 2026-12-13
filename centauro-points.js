function createCentauroCloud() {
  const TAU = Math.PI * 2;
  const surfaces = new Map();
  const sampleStride = 8;
  const materials = {
    casing: { tint: .13, light: .62, contrast: .70, alpha: .97 },
    frame: { tint: 0, light: .12, contrast: .50, alpha: .89 },
    trim: { tint: .27, light: .77, contrast: .47, alpha: .98 },
    tire: { tint: 0, light: .04, contrast: .29, alpha: .91 },
    sensor: { tint: .85, light: .57, contrast: .39, alpha: 1 },
    table: { tint: .14, light: .47, contrast: .31, alpha: .57 },
    tabletop: { tint: .17, light: .60, contrast: .36, alpha: .76 },
    object: { tint: .57, light: .72, contrast: .41, alpha: 1 },
  };

  let randomState = 84203729;
  function random() {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  }

  function addPoint(points, x, y, z, nx, ny, nz, edge) {
    const length = Math.hypot(nx, ny, nz);
    points.push(x, y, z, nx / length, ny / length, nz / length, random(), edge);
  }

  function contour(angle, power) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [Math.sign(c) * Math.abs(c) ** power, Math.sign(s) * Math.abs(s) ** power];
  }

  function perimeter(power, rx, ry) {
    const segments = 144;
    const outline = [];
    let distance = 0;
    let previous = [1, 0];
    for (let segment = 0; segment <= segments; segment++) {
      const p = contour(TAU * segment / segments, power);
      distance += Math.hypot((p[0] - previous[0]) * rx, (p[1] - previous[1]) * ry);
      outline.push([distance, ...p]);
      previous = p;
    }
    return outline;
  }

  function loft(part, material, center, sections, power = .86, spacing = .022, angle = 0) {
    const pitch = part === 'table' || part === 'object' ? spacing : spacing * .84;
    const points = [];
    const [cx, cy, cz] = center;
    for (let section = 1; section < sections.length; section++) {
      const [z0, rx0, ry0] = sections[section - 1];
      const [z1, rx1, ry1] = sections[section];
      const height = z1 - z0;
      const outline = perimeter(power, (rx0 + rx1) * .5, (ry0 + ry1) * .5);
      const circumference = outline.at(-1)[0];
      const columns = Math.max(8, Math.round(circumference / pitch));
      const rows = Math.max(1, Math.round(Math.hypot(height, rx1 - rx0, ry1 - ry0) / pitch));
      for (let column = 0, entry = 1; column < columns; column++) {
        const target = circumference * (column + .45) / columns;
        while (outline[entry][0] < target) entry++;
        const [before, ax, ay] = outline[entry - 1];
        const [after, bx, by] = outline[entry];
        const u = (target - before) / (after - before);
        const x = ax + (bx - ax) * u;
        const y = ay + (by - ay) * u;
        for (let row = 0; row < rows; row++) {
          const v = (row + .24 + random() * .52) / rows;
          const rx = rx0 + (rx1 - rx0) * v;
          const ry = ry0 + (ry1 - ry0) * v;
          const nx = Math.sign(x) * Math.abs(x) ** (2 / power - 1) / rx;
          const ny = Math.sign(y) * Math.abs(y) ** (2 / power - 1) / ry;
          const nz = -(nx * x * (rx1 - rx0) + ny * y * (ry1 - ry0)) / height;
          const bevel = section === 1 || section === sections.length - 1;
          const jitter = (random() - .5) * pitch * .49;
          addPoint(points, x * rx + cx + jitter, y * ry + cy - jitter, z0 + cz + height * v, nx, ny, nz, bevel ? .72 : .10);
        }
      }
    }

    for (const face of [0, sections.length - 1]) {
      const [height, rx, ry] = sections[face];
      for (let x = -rx + pitch * .40; x < rx; x += pitch) {
        for (let y = -ry + pitch * .40; y < ry; y += pitch) {
          const u = x + (random() - .5) * pitch * .54;
          const v = y + (random() - .5) * pitch * .54;
          if (Math.abs(u / rx) ** (2 / power) + Math.abs(v / ry) ** (2 / power) > 1) continue;
          addPoint(points, cx + u, cy + v, cz + height, 0, 0, face === 0 ? -1 : 1, .08);
        }
      }
    }

    if (angle) {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      for (let i = 0; i < points.length; i += sampleStride) {
        const y = points[i + 1] - cy;
        const z = points[i + 2] - cz;
        const ny = points[i + 4];
        const nz = points[i + 5];
        points[i + 1] = cy + c * y - s * z;
        points[i + 2] = cz + s * y + c * z;
        points[i + 4] = c * ny - s * nz;
        points[i + 5] = s * ny + c * nz;
      }
    }

    const shapes = surfaces.get(part) || [];
    shapes.push({ material: materials[material], samples: Float32Array.from(points) });
    surfaces.set(part, shapes);
  }

  function housing(part, material, center, radii, bevel = .20, spacing = .013, angle = 0) {
    const [x, y, z] = radii;
    const rim = 1 - bevel;
    loft(part, material, center, [
      [-z, x * rim, y * rim], [-z + bevel * z, x, y],
      [z - bevel * z, x, y], [z, x * rim, y * rim],
    ], .30, spacing * 1.57, angle);
  }

  function ring(part, material, center, radius, halfDepth, spacing, angle = 0) {
    loft(part, material, center, [
      [-halfDepth, radius * .85, radius * .85],
      [-halfDepth * .62, radius, radius], [halfDepth * .62, radius, radius],
      [halfDepth, radius * .85, radius * .85],
    ], 1, spacing * 1.57, angle);
  }

  loft('body', 'frame', [-.061, 0, -.094], [
    [-.057, .403, .182], [-.028, .463, .224], [.027, .485, .233],
  ], .42, .0267);
  loft('body', 'casing', [-.081, 0, .015], [
    [-.073, .477, .213], [-.047, .527, .252], [.057, .514, .248], [.112, .436, .206],
  ], .41, .0204);
  housing('body', 'trim', [-.23, 0, .147], [.246, .164, .032], .30, .012);
  housing('body', 'casing', [-.236, 0, .183], [.214, .129, .024], .35, .011);
  housing('body', 'frame', [.273, 0, .153], [.146, .142, .061], .27, .014);
  for (const sign of [-1, 1]) {
    housing('body', 'frame', [-.123, sign * .226, -.006], [.32, .028, .024], .26, .014);
    housing('body', 'trim', [-.15, sign * .253, .018], [.272, .007, .012], .18, .011);
    housing('body', 'sensor', [-.306, sign * .253, .042], [.061, .009, .009], .23, .009);
    for (let i = 0; i < 4; i++) {
      housing('body', 'frame', [-.352 + .051 * i, sign * .068, .207], [.010, .048, .004], .28, .010);
    }
  }

  loft('chest', 'frame', [0, 0, 0], [
    [-.223, .101, .104], [-.171, .149, .143], [-.098, .156, .164],
    [.068, .141, .201], [.153, .133, .212], [.204, .104, .154],
    [.221, .068, .086],
  ], .46, .0188);
  loft('chest', 'casing', [-.034, 0, -.064], [
    [-.141, .086, .112], [-.104, .108, .154], [.092, .132, .187],
    [.167, .108, .145], [.193, .068, .103],
  ], .44, .0220);
  loft('chest', 'trim', [.099, 0, .032], [
    [-.100, .038, .082], [-.058, .046, .126], [.076, .041, .150], [.118, .033, .117],
  ], .41, .0173);
  housing('chest', 'frame', [.133, 0, .075], [.019, .085, .034], .29, .010);
  housing('chest', 'sensor', [.148, 0, .080], [.008, .059, .007], .22, .008);
  ring('chest', 'frame', [0, 0, .242], .064, .044, .010);
  ring('chest', 'trim', [0, 0, .276], .067, .012, .009);

  housing('head', 'frame', [0, 0, -.024], [.063, .070, .034], .26, .009);
  housing('head', 'casing', [.018, 0, .022], [.091, .109, .038], .40, .010);
  housing('head', 'frame', [.091, 0, .023], [.026, .087, .026], .30, .009);
  housing('head', 'sensor', [.113, 0, .025], [.010, .058, .008], .26, .007);
  for (const side of [-1, 1]) {
    ring('head', 'trim', [-.026, side * .102, .028], .042, .024, .009, Math.PI / 2);
    housing('head', 'trim', [-.047, side * .045, .075], [.026, .018, .030], .25, .010);
  }
  ring('head', 'frame', [-.036, 0, .104], .074, .017, .010);
  ring('head', 'trim', [-.036, 0, .123], .079, .012, .010);

  for (const side of ['near', 'far']) {
    loft(side + 'Arm', 'casing', [0, 0, 0], [
      [-.087, .060, .070], [-.048, .101, .111], [.039, .105, .114],
      [.135, .082, .090], [.239, .070, .070], [.283, .052, .056],
    ], .76, .0188);
    housing(side + 'Arm', 'frame', [.028, 0, .200], [.070, .062, .076], .24, .014);
    ring(side + 'Elbow', 'frame', [0, 0, 0], .079, .084, .012);
    ring(side + 'Elbow', 'trim', [0, 0, .079], .064, .015, .010);
    loft(side + 'Forearm', 'casing', [0, 0, .015], [
      [.015, .057, .061], [.066, .083, .076], [.159, .075, .067],
      [.216, .058, .059], [.252, .046, .046],
    ], .60, .0173);
    housing(side + 'Forearm', 'frame', [.042, 0, .138], [.046, .063, .069], .30, .013);
    ring(side + 'Forearm', 'frame', [0, 0, .263], .048, .031, .010);
    loft(side + 'Claw', 'frame', [0, 0, .010], [
      [-.023, .038, .045], [0, .059, .066], [.042, .058, .062], [.057, .045, .050],
    ], .58, .0157);
    ring(side + 'Claw', 'trim', [0, 0, -.018], .043, .010, .009);
    for (const jaw of ['Inner', 'Outer']) {
      housing(side + jaw, 'casing', [0, 0, .033], [.027, .016, .052], .34, .008);
      housing(side + jaw + 'Tip', 'frame', [0, 0, .010], [.028, .017, .023], .33, .007);
    }
  }

  for (const name of ['frontNear', 'frontFar', 'rearNear', 'rearFar']) {
    ring(name + 'Hip', 'frame', [0, 0, .023], .112, .075, .016);
    loft(name + 'Thigh', 'frame', [0, 0, 0], [
      [-.025, .081, .071], [.030, .111, .100], [.102, .124, .097],
      [.253, .097, .080], [.347, .084, .068], [.396, .061, .053],
    ], .64, .0204);
    loft(name + 'Thigh', 'casing', [-.011, .012, .022], [
      [.006, .067, .073], [.052, .107, .103], [.183, .105, .096],
      [.266, .081, .082], [.305, .058, .066],
    ], .48, .0220);
    for (const side of [-1, 1]) {
      housing(name + 'Thigh', 'trim', [.007, side * .088, .152], [.063, .012, .091], .29, .012);
    }
    ring(name + 'Knee', 'casing', [0, 0, 0], .085, .089, .012);
    ring(name + 'Knee', 'trim', [0, 0, .093], .065, .013, .011);
    ring(name + 'Knee', 'frame', [0, 0, .108], .034, .006, .010);
    loft(name + 'Shin', 'casing', [0, 0, 0], [
      [.062, .054, .057], [.113, .081, .068], [.179, .082, .070],
      [.269, .066, .061], [.345, .060, .055], [.396, .043, .046],
    ], .58, .0204);
    housing(name + 'Shin', 'frame', [.024, 0, .239], [.049, .056, .105], .38, .013);
    housing(name + 'Shin', 'trim', [.031, 0, .301], [.044, .053, .044], .27, .011);
    ring(name + 'Fork', 'frame', [0, 0, .049], .069, .024, .012);
    for (const side of [-1, 1]) {
      housing(name + 'Fork', 'casing', [0, side * .055, -.021], [.052, .014, .064], .26, .010);
    }
    loft(name + 'Wheel', 'tire', [0, 0, 0], [
      [-.043, .099, .099], [-.035, .113, .113], [-.023, .117, .117],
      [.023, .117, .117], [.035, .113, .113], [.043, .099, .099],
    ], 1, .011);
    for (const side of [-1, 1]) {
      ring(name + 'Wheel', 'trim', [0, 0, side * .043], .089, .008, .010);
      ring(name + 'Wheel', 'frame', [0, 0, side * .052], .069, .005, .010);
      ring(name + 'Wheel', 'casing', [0, 0, side * .060], .030, .010, .009);
      for (let spoke = 0; spoke < 6; spoke++) {
        const angle = TAU * spoke / 6;
        ring(name + 'Wheel', spoke === 0 ? 'sensor' : 'trim',
          [.051 * Math.cos(angle), .051 * Math.sin(angle), side * .058], .010, .004, .007);
      }
    }
  }

  housing('table', 'tabletop', [0, 0, .744], [.293, .363, .021], .33, .015);
  housing('table', 'table', [0, 0, .712], [.275, .342, .019], .22, .017);
  for (const x of [-.242, .242]) {
    for (const y of [-.309, .309]) {
      housing('table', 'table', [x, y, .350], [.021, .021, .346], .27, .023);
    }
  }
  housing('object', 'frame', [0, 0, 0], [.066, .035, .034], .26, .007);
  housing('object', 'object', [0, 0, 0], [.026, .037, .036], .18, .007);
  housing('object', 'trim', [.059, 0, .006], [.013, .035, .030], .30, .008);
  housing('object', 'sensor', [0, .036, .015], [.028, .004, .012], .25, .005);

  let size = 0;
  for (const shapes of surfaces.values()) {
    for (const shape of shapes) {
      shape.start = size;
      size += shape.samples.length / sampleStride;
    }
  }

  // A small depth grid preserves the silhouette where separate shells and legs overlap.
  const candidateStride = 7;
  const candidates = new Float32Array(size * candidateStride);
  const candidateIds = new Uint32Array(size);
  const candidateCells = new Int32Array(size);
  const candidateTints = new Float32Array(size);
  const candidateProps = new Uint8Array(size);
  let depthGrid = new Float32Array(0);

  function paint(frame, view, density, includeProps, emit) {
    const { width, height, centerX, floorY, scaleX, scaleY, yaw, tilt, travel } = view;
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const sinTilt = Math.sin(tilt);
    const cosTilt = Math.cos(tilt);
    const heightX = sinYaw * sinTilt;
    const heightY = cosYaw * sinTilt;
    const depthX = sinYaw * cosTilt;
    const depthY = cosYaw * cosTilt;
    const rig = CentauroMotion.pose(frame);
    const delta = frame.travel - travel;
    const cellSize = Math.max(2, Math.min(4, 8 * scaleX / 510));
    const columns = Math.ceil(width / cellSize) + 2;
    const rows = Math.ceil(height / cellSize) + 2;
    const cells = columns * rows;
    if (includeProps && depthGrid.length !== cells) depthGrid = new Float32Array(cells);
    if (includeProps) depthGrid.fill(-Infinity);

    let count = 0;
    for (const [part, shapes] of surfaces) {
      const prop = part === 'table' || part === 'object';
      if (prop && !includeProps) continue;
      const { origin, x: right, y: across, z: forward } = rig[part];
      const baseX = origin[0] + delta;
      const screenBaseX = centerX + scaleX * (-cosYaw * baseX + sinYaw * origin[1]);
      const screenBaseY = floorY + scaleY * (heightX * baseX + heightY * origin[1] - cosTilt * origin[2]);
      const depthBase = baseX * depthX + origin[1] * depthY + origin[2] * sinTilt;
      const axes = [right, across, forward];
      const [xu, xv, xw] = axes.map(([x, y]) => scaleX * (-cosYaw * x + sinYaw * y));
      const [yu, yv, yw] = axes.map(([x, y, z]) => scaleY * (heightX * x + heightY * y - cosTilt * z));
      const [du, dv, dw] = axes.map(([x, y, z]) => x * depthX + y * depthY + z * sinTilt);
      const [lu, lv, lw] = axes.map(([x, y, z]) => x * .41 - y * .22 + z * .89);
      for (const { material, samples, start } of shapes) {
        for (let i = 0; i < samples.length; i += sampleStride) {
          const seed = samples[i + 6];
          const edge = samples[i + 7];
          if (seed > density + edge * .12) continue;

          const u = samples[i];
          const v = samples[i + 1];
          const w = samples[i + 2];
          const a = samples[i + 3];
          const b = samples[i + 4];
          const c = samples[i + 5];
          const facing = a * du + b * dv + c * dw;
          if (facing < -.10) continue;

          const x = screenBaseX + u * xu + v * xv + w * xw;
          const y = screenBaseY + u * yu + v * yv + w * yw;
          if (x < -3 || x > width + 3 || y < -3 || y > height + 3) continue;

          const incidence = Math.max(0, a * lu + b * lv + c * lw);
          const light = Math.min(1, material.light + material.contrast * (incidence - .43)
            + .15 * edge + .12 * (seed - .45));
          const alpha = material.alpha * (.65 + .22 * Math.max(0, facing) + .12 * edge);
          const id = start + i / sampleStride;
          if (!includeProps) {
            emit(id, x, y, light, alpha, seed, edge, material.tint, prop);
            continue;
          }

          const cell = (1 + Math.floor(Math.max(0, x) / cellSize))
            + columns * (1 + Math.floor(Math.max(0, y) / cellSize));
          const depth = depthBase + u * du + v * dv + w * dw;
          depthGrid[cell] = Math.max(depthGrid[cell], depth);
          const offset = count * candidateStride;
          candidates[offset] = x;
          candidates[offset + 1] = y;
          candidates[offset + 2] = depth;
          candidates[offset + 3] = light;
          candidates[offset + 4] = alpha;
          candidates[offset + 5] = seed;
          candidates[offset + 6] = edge;
          candidateIds[count] = id;
          candidateCells[count] = cell;
          candidateTints[count] = material.tint;
          candidateProps[count++] = prop;
        }
      }
    }

    for (let i = 0; i < count; i++) {
      const offset = i * candidateStride;
      if (candidates[offset + 2] < depthGrid[candidateCells[i]] - .033) continue;
      emit(candidateIds[i], candidates[offset], candidates[offset + 1], candidates[offset + 3],
        candidates[offset + 4], candidates[offset + 5], candidates[offset + 6], candidateTints[i], candidateProps[i]);
    }
  }

  return { size, paint };
}
