const CentauroMotion = (() => {
  const wheelEnd = 3;
  const stepDuration = 5;
  const stepEnd = wheelEnd + stepDuration;
  const reachEnd = stepEnd + 1.85;
  const gripEnd = stepEnd + 2.30;
  const liftEnd = stepEnd + 4.05;
  const end = stepEnd + 4.55;
  const wheelRadius = .117;
  const stepSpeed = 1.08 / stepDuration;

  function stepAt(progress) {
    return wheelEnd + stepDuration * progress;
  }

  const track = [
    [0, 0, 0], [.58, .16, .47], [2.22, .97, .46], [wheelEnd, 1.22, 0],
    [stepAt(.1375), 1.295, stepSpeed], [stepAt(.8575), 2.045, stepSpeed], [stepEnd, 2.125, 0],
  ];
  const stop = track.at(-1)[1];
  const footfalls = [
    { name: 'frontNear', front: 1, side: 1, swings: [[0, .1225], [.37, .49], [.775, .8925]] },
    { name: 'frontFar', front: 1, side: -1, swings: [[.1725, .29], [.56, .6825], [.8875, .995]] },
    { name: 'rearNear', front: -1, side: 1, swings: [[.2175, .3425], [.6275, .745], [.875, .9925]] },
    { name: 'rearFar', front: -1, side: -1, swings: [[.0525, .1725], [.44, .56], [.80, .9325]] },
  ].map(leg => ({ ...leg, swings: leg.swings.map(swing => swing.map(stepAt)) }));
  const up = [0, 0, 1];
  const across = [0, 1, 0];

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function ease(t, start, stop) {
    const u = Math.max(0, Math.min(1, (t - start) / (stop - start)));
    return u * u * (3 - 2 * u);
  }

  function add(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  }

  function subtract(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  function times(v, factor) {
    return [v[0] * factor, v[1] * factor, v[2] * factor];
  }

  function blend(a, b, t) {
    return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  function normalize(v) {
    return times(v, 1 / Math.hypot(...v));
  }

  function basis(origin, direction = up, yHint = across) {
    const z = normalize(direction);
    const x = normalize(cross(yHint, z));
    return { origin, x, y: cross(z, x), z };
  }

  function transform({ origin, x, y, z }, point) {
    return add(origin, add(times(x, point[0]), add(times(y, point[1]), times(z, point[2]))));
  }

  function distance(t) {
    for (let i = 1; i < track.length; i++) {
      const [to, b, slopeB] = track[i];
      if (t > to) continue;
      const [from, a, slopeA] = track[i - 1];
      const span = to - from;
      const u = Math.max(0, (t - from) / span);
      return mix(a, b, u * u * (3 - 2 * u))
        + span * u * (1 - u) * ((1 - u) * slopeA - u * slopeB);
    }
    return stop;
  }

  function solveJoint(origin, target, upper, lower, pole) {
    const delta = subtract(target, origin);
    const axis = normalize(delta);
    const bend = normalize(subtract(pole, times(axis, dot(pole, axis))));
    const span = Math.min(Math.hypot(...delta), upper + lower - .001);
    const projection = (upper ** 2 - lower ** 2 + span ** 2) / (2 * span);
    const arc = Math.sqrt(Math.max(0, upper ** 2 - projection ** 2));
    return add(origin, add(times(axis, projection), times(bend, arc)));
  }

  function footPose(t, travel, { front, side, swings }) {
    const restX = front > 0 ? .64 : -.72;
    const restY = side * (front > 0 ? .48 : .46);
    if (t <= wheelEnd) return [restX, restY, wheelRadius];

    let anchor = distance(wheelEnd);
    for (let i = 0; i < swings.length; i++) {
      const [start, end] = swings[i];
      if (t < start) break;
      const next = i === swings.length - 1 ? stop : distance(end + .11 * stepDuration);
      if (t < end) {
        const u = (t - start) / (end - start);
        const lift = Math.sin(Math.PI * u) ** 2;
        return [
          restX + mix(anchor, next, ease(t, start, end)) - travel,
          restY + side * .016 * lift,
          wheelRadius + (front > 0 ? .14 : .112) * lift,
        ];
      }
      anchor = next;
    }
    return [restX + anchor - travel, restY, wheelRadius];
  }

  function poseLeg(rig, leg, t, travel, body) {
    const { name, side, front } = leg;
    const hip = transform(body, [front > 0 ? .373 : -.431, side * .20, -.044]);
    const foot = footPose(t, travel, leg);
    const steer = side * front * (.13 * (foot[2] - wheelRadius) / .14 + .065);
    const knee = solveJoint(hip, foot, .407, .410, [-front * .76, side * .79, .48]);
    const spin = distance(Math.min(t, wheelEnd)) / wheelRadius;
    const wheelAxis = [-Math.sin(steer), Math.cos(steer), 0];
    const wheelForward = [Math.cos(steer), Math.sin(steer), 0];
    const fork = basis(add(foot, [0, 0, .065]), up, wheelAxis);
    rig[name + 'Hip'] = basis(hip, up, across);
    rig[name + 'Thigh'] = basis(hip, subtract(knee, hip), across);
    rig[name + 'Shin'] = basis(foot, subtract(knee, foot), across);
    rig[name + 'Knee'] = basis(knee, across, up);
    rig[name + 'Fork'] = fork;
    rig[name + 'Wheel'] = basis(foot, wheelAxis,
      add(times(up, -Math.cos(spin)), times(wheelForward, -Math.sin(spin))));
  }

  function poseArm(rig, side, chest, t, bodyObject) {
    const name = side > 0 ? 'near' : 'far';
    const shoulder = transform(chest, [.008, side * .219, .125]);
    const tuck = side < 0 ? ease(t, stepAt(.725), stepEnd) : 0;
    const idle = transform(chest, [mix(.255, .082, tuck), side * mix(.283, .221, tuck),
      mix(-.120, .055, tuck) + .010 * Math.sin(t * 2 + side)]);
    const reach = side > 0 ? ease(t, stepEnd, reachEnd) : 0;
    const hold = side > 0 ? ease(t, reachEnd, gripEnd) : 0;
    const lift = side > 0 ? ease(t, gripEnd, liftEnd) : 0;
    const direction = normalize(blend([mix(.79, .39, tuck), -.23 * side, mix(.55, .89, tuck)],
      normalize([.91, -.018, mix(-.34, .02, lift)]), reach));
    const wrist = blend(idle, subtract(bodyObject, times(direction, .139)), reach);
    const elbow = solveJoint(shoulder, wrist, .313, .304, [-.27, side * .57, -1]);
    const claw = basis(wrist, direction, across);
    rig[name + 'Arm'] = basis(shoulder, subtract(elbow, shoulder), across);
    rig[name + 'Elbow'] = basis(elbow, across, up);
    rig[name + 'Forearm'] = basis(elbow, subtract(wrist, elbow), across);
    rig[name + 'Claw'] = claw;
    for (const finger of [-1, 1]) {
      const spread = mix(.060, .034, hold);
      const hinge = transform(claw, [0, .033 * finger, .043]);
      const tip = transform(claw, [0, spread * finger, .130]);
      const key = name + (finger > 0 ? 'Outer' : 'Inner');
      rig[key] = basis(hinge, subtract(tip, hinge), claw.y);
      rig[key + 'Tip'] = basis(tip, transformDirection(claw, [0, -.19 * finger, 1]), claw.y);
    }
  }

  function transformDirection({ x, y, z }, local) {
    return add(times(x, local[0]), add(times(y, local[1]), times(z, local[2])));
  }

  function sample(time) {
    const t = Math.max(0, Math.min(end, time));
    const travel = distance(t);
    const speed = (distance(t + .025) - distance(t - .025)) / .05;
    const steps = ease(t, wheelEnd, stepAt(.14)) * (1 - ease(t, stepAt(.90), stepEnd));
    return {
      t, travel, energy: Math.min(.82, speed * 1.5 + steps * .23),
      framing: ease(t, stepAt(.445), stepEnd + .64),
      focus: ease(t, stepEnd, stepEnd + 2.08),
    };
  }

  function pose({ t, travel }) {
    const steps = ease(t, wheelEnd, stepAt(.145)) * (1 - ease(t, stepAt(.895), stepEnd));
    const stride = (t - wheelEnd) * Math.PI * 2 / (.38 * stepDuration);
    const lift = ease(t, gripEnd, liftEnd);
    const reach = ease(t, stepEnd, reachEnd) * (1 - .68 * lift);
    const body = basis([
      .016 * reach, .015 * steps * Math.sin(stride), .754 - .012 * steps + .012 * steps * Math.cos(stride * 2),
    ], [.027 * steps * Math.sin(stride), .041 * steps * Math.cos(stride), 1]);
    const chest = basis(transform(body, [.265, 0, .351]), [.22 * reach, -.029 * reach, 1]);
    const head = basis(transform(chest, [.016, 0, .305]), [.034 - .14 * reach, .022 * reach, 1]);
    const table = basis([stop + 1.059 - travel, -.012, 0]);
    const object = [
      stop + mix(.922, .932, lift) - travel,
      mix(.200, .208, lift),
      mix(.801, 1.188, lift),
    ];
    const rig = { body, chest, head, table, object: basis(object, [.18 * lift, -.20 * lift, 1]) };
    for (const leg of footfalls) poseLeg(rig, leg, t, travel, body);
    poseArm(rig, -1, chest, t, object);
    poseArm(rig, 1, chest, t, object);
    return rig;
  }

  return { end, sample, pose };
})();
