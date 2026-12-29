function createHeroDots(canvas, hero, motionPreference) {
  const context = canvas.getContext('2d');
  const surface = hero.parentElement;
  const focus = { x: 0, y: 0, strength: 0 };
  const opacitySteps = 16;
  const dotScale = 4;
  let columns = [];
  let pointer = null;
  let robotHover = false;
  let width = 0;
  let height = 0;
  let heroHeight = 0;
  let centerY = 0;
  let firstRow = 0;
  let spacing = 25;
  let fadeStart = 0;
  let fadeLength = 1;
  let paintedOffset;
  let ink;
  let highlight;
  let frame = 0;
  let lastTime;
  let waveTime = 0;

  function measure() {
    const { left, top } = canvas.getBoundingClientRect();
    return { left, top, offset: Math.max(0, top - surface.getBoundingClientRect().top) };
  }

  function paint({ left, top, offset }) {
    if (!width || !height || !heroHeight) return;
    paintedOffset = offset;
    context.clearRect(0, 0, width, height);

    const focusX = focus.x - left;
    const focusY = focus.y - top + offset;
    const hoverRadius = width < 832 ? 124 : 156;
    const flow = .46 * waveTime + .32 * Math.sin(.43 * waveTime);
    const returnFlow = .35 * waveTime + .26 * Math.sin(.39 * waveTime);
    const fills = Array.from({ length: opacitySteps + 1 }, () => new Path2D());
    const highlights = [];
    // The sticky viewport draws a moving slice of the same page-space lattice.
    const row = Math.max(0, Math.ceil((offset - firstRow - 8) / spacing));
    for (let worldY = firstRow + row * spacing; worldY <= offset + height + 8; worldY += spacing) {
      const t = Math.max(0, Math.min(1, (worldY - fadeStart) / fadeLength));
      const fade = t * t * (3 - 2 * t);
      const wave = 1 - fade;
      const vertical = (worldY - centerY) / (heroHeight * .72);

      for (const column of columns) {
        const forward = wave * (.5 + .5 * Math.sin(column.forward + worldY * .49 / 42 - flow)) ** 3;
        const backward = wave * (.5 + .5 * Math.sin(column.backward - worldY * .57 / 51 + returnFlow)) ** 3;
        const crest = .58 * forward + .42 * backward;
        let x = column.x + 1.75 * forward - 1.35 * backward;
        let y = worldY + 1.05 * forward + .90 * backward;
        let strength = 0;

        if (focus.strength > 0) {
          const dx = x - focusX;
          const dy = y - focusY;
          const distance = Math.max(1, Math.hypot(dx, dy));
          strength = focus.strength * Math.max(0, 1 - distance / hoverRadius) ** 1.7;
          const shift = 4.4 * strength / distance;
          x += (dx - dy * .24) * shift;
          y += (dy + dx * .24) * shift;
        }

        y -= offset;
        const radius = (.84 + .18 * crest + strength * .21) * dotScale;
        const distance = Math.hypot(column.horizontal, vertical);
        const homeOpacity = Math.max(.05, Math.min(1, (1.04 - distance) * 1.32)) * (.65 + .50 * crest);
        const stillOpacity = .40 - .10 * Math.abs(column.horizontal);
        const opacity = Math.min(1, wave * homeOpacity + fade * stillOpacity);
        const fill = fills[Math.round(opacity * opacitySteps)];
        fill.moveTo(x + radius, y);
        fill.arc(x, y, radius, 0, 2 * Math.PI);
        if (strength > .01) highlights.push({ x, y, strength });
      }
    }

    context.fillStyle = ink;
    for (let step = 1; step <= opacitySteps; step++) {
      context.globalAlpha = step / opacitySteps;
      context.fill(fills[step]);
    }

    context.fillStyle = highlight;
    for (const { x, y, strength } of highlights) {
      context.globalAlpha = strength * .72;
      context.beginPath();
      context.arc(x, y, (.90 + strength * .76) * dotScale, 0, 2 * Math.PI);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function updateTheme() {
    const style = getComputedStyle(canvas);
    ink = style.getPropertyValue('--matrix-ink').trim();
    highlight = style.getPropertyValue('--matrix-highlight').trim();
    paint(measure());
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    heroHeight = hero.clientHeight;
    if (!width || !height || !heroHeight) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    surface.style.setProperty('--hero-height', `${heroHeight}px`);

    const compact = width < 832;
    spacing = compact ? 25 : 30;
    centerY = heroHeight * (compact ? .65 : .46);
    firstRow = (heroHeight % spacing + spacing) / 2;
    fadeStart = .84 * heroHeight;
    fadeLength = Math.max(190, .64 * heroHeight);
    columns = [];
    for (let x = (width % spacing + spacing) / 2; x < width; x += spacing) {
      columns.push({
        x,
        horizontal: (x - width * .65) / (width * .75),
        forward: x * .87 / 42,
        backward: x * .82 / 51,
      });
    }
    updateTheme();
    schedule();
  }

  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(animate);
  }

  function animate(now) {
    frame = 0;
    const viewport = measure();
    const wavesVisible = viewport.offset < fadeStart + fadeLength + 8;
    const active = pointer !== null && !pointer.onGlass && !robotHover;
    const moving = !motionPreference.matches && (wavesVisible || active || focus.strength > 0);
    const elapsed = lastTime === undefined ? 32 : now - lastTime;
    const advance = moving && elapsed >= 31;
    if (advance) {
      const dt = Math.min(.064, elapsed / 1000);
      lastTime = now;
      if (wavesVisible) waveTime += dt;
      const goal = active ? 1 : 0;
      if (active && focus.strength === 0) {
        focus.x = pointer.x;
        focus.y = pointer.y;
      }
      focus.strength += (goal - focus.strength) * (1 - Math.exp(-14 * dt));
      if (Math.abs(goal - focus.strength) < .01) focus.strength = goal;
      if (active) {
        const amount = 1 - Math.exp(-21 * dt);
        focus.x += (pointer.x - focus.x) * amount;
        focus.y += (pointer.y - focus.y) * amount;
      }
    }
    if (advance || viewport.offset !== paintedOffset) paint(viewport);
    if (moving) schedule();
    else lastTime = undefined;
  }

  function syncPlayback() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = undefined;
    if (motionPreference.matches || document.hidden) {
      pointer = null;
      focus.strength = 0;
      paint(measure());
    }
    schedule();
  }

  function move(event) {
    if (motionPreference.matches || event.pointerType === 'touch') return;
    pointer = {
      x: event.clientX,
      y: event.clientY,
      onGlass: Boolean(event.target.closest('[data-dot-glass]')),
    };
    schedule();
  }

  function leave() {
    pointer = null;
    robotHover = false;
    schedule();
  }

  function scroll() {
    if (pointer) {
      const target = document.elementFromPoint(pointer.x, pointer.y);
      if (surface.contains(target)) pointer.onGlass = Boolean(target.closest('[data-dot-glass]'));
      else leave();
    }
    schedule();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  observer.observe(hero);
  surface.addEventListener('pointermove', move, { passive: true });
  surface.addEventListener('pointerleave', leave);
  window.addEventListener('pointercancel', leave);
  window.addEventListener('blur', leave);
  window.addEventListener('scroll', scroll, { passive: true });
  motionPreference.addEventListener('change', syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);
  resize();

  return {
    setRobotHover(active) {
      robotHover = active;
    },
    updateTheme,
  };
}
