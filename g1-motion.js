const G1Motion = (() => {
  const TAU = Math.PI * 2;
  const paintingOrder = [3, 4, 5, 9, 10, 11, 2, 1, 0, 12, 13, 14, 6, 7, 8];
  const boneCount = 15;
  const matrixSize = 6;
  const chest = 1;
  const pelvis = 2;
  const hips = [164, 453];
  const waist = [165, 422];
  const neck = [163, 157];
  const centerX = 167;
  const crateOffset = -167;
  const groundReach = 54;
  const crateFloor = 936;

  const timing = {
    walkEnd: 3, runEnd: 6, settle: 6.32,
    reach: 7.08, lift: 7.24, carry: 8, stop: 11, setDown: 11.76,
    release: 12.02, end: 12.66,
  };
  const pickupDistance = 1386;
  const loopDistance = 1749;
  const track = [
    [0, 0, 0], [.36, 24, 125], [timing.walkEnd, 390, 140],
    [timing.runEnd, 1335, 310],
    [timing.settle, pickupDistance, 0], [timing.carry, pickupDistance, 0],
    [8.33, 1407, 127], [10.67, 1729, 124], [timing.stop, loopDistance, 0],
    [timing.end, loopDistance, 0],
  ];
  const framing = [
    [0, 35], [timing.walkEnd, 37], [timing.runEnd, -17],
    [timing.settle, -31], [timing.carry, 26],
    [timing.stop, -49], [timing.end, 35],
  ];

  function link(start, end) {
    return {
      length: Math.hypot(end[0] - start[0], end[1] - start[1]),
      angle: Math.atan2(end[1] - start[1], end[0] - start[0]),
    };
  }

  const arms = [
    { upper: 3, lower: 4, hand: 5, shoulder: [86, 224], elbow: [87, 376], wrist: [47, 478], phase: .5, grip: [-55, -36], palm: -.91 },
    { upper: 6, lower: 7, hand: 8, shoulder: [230, 207], elbow: [297, 361], wrist: [275, 471], phase: 0, grip: [53, -34], palm: .88 },
  ].map(arm => ({
    ...arm,
    upperLink: link(arm.shoulder, arm.elbow),
    lowerLink: link(arm.elbow, arm.wrist),
  }));

  const legs = [
    { thigh: 9, shin: 10, foot: 11, hip: [87, 499], knee: [105, 732], ankle: [87, 928], phase: .5 },
    { thigh: 12, shin: 13, foot: 14, hip: [204, 504], knee: [225, 741], ankle: [225, 953], phase: 0 },
  ].map(leg => ({
    ...leg,
    upperLink: link(leg.hip, leg.knee),
    lowerLink: link(leg.knee, leg.ankle),
  }));

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function progress(t, start, end) {
    return Math.max(0, Math.min(1, (t - start) / (end - start)));
  }

  function ease(t, start, end) {
    const weight = progress(t, start, end);
    return weight * weight * (3 - 2 * weight);
  }

  function hermite(a, b, tangentA, tangentB, t) {
    const squared = t * t;
    const cubed = squared * t;
    return (2 * cubed - 3 * squared + 1) * a + (-2 * cubed + 3 * squared) * b
      + (cubed - 2 * squared + t) * tangentA + (cubed - squared) * tangentB;
  }

  function trackDistance(t) {
    for (let index = 1; index < track.length; index++) {
      const [end, to, rateTo] = track[index];
      if (t > end) continue;
      const [start, from, rateFrom] = track[index - 1];
      const span = end - start;
      return hermite(from, to, span * rateFrom, span * rateTo, progress(t, start, end));
    }
    return loopDistance;
  }

  function screenLead(t) {
    for (let index = 1; index < framing.length; index++) {
      const [end, to] = framing[index];
      if (t > end) continue;
      const [start, from] = framing[index - 1];
      return mix(from, to, ease(t, start, end));
    }
    return framing[0][1];
  }

  function walkPhase(t) {
    const begin = timing.walkEnd - .34;
    const end = timing.walkEnd + .33;
    const ramp = progress(t, begin, end);
    // Integrate the cadence ramp so the feet keep their phase as the pace changes.
    const continuousRamp = (end - begin) * (ramp ** 3 - .5 * ramp ** 4) + Math.max(0, t - end);
    return .16 + .89 * t + .68 * continuousRamp;
  }

  function sample(time) {
    const cycleIndex = Math.floor(time / timing.end);
    const t = time - cycleIndex * timing.end;
    const run = ease(t, timing.walkEnd - .34, timing.walkEnd + .33)
      * (1 - ease(t, timing.runEnd - .08, timing.settle));
    const walk = ease(t, 0, .32) * (1 - ease(t, timing.runEnd - .12, timing.settle));
    const carry = ease(t, timing.carry, timing.carry + .24) * (1 - ease(t, timing.stop - .29, timing.stop));
    const stride = t < timing.carry ? walkPhase(t) : .25 + .87 * (t - timing.carry);
    const down = ease(t, timing.stop, timing.setDown);
    const lift = ease(t, timing.lift, timing.carry);
    const crouch = ease(t, timing.settle - .09, timing.reach) * (1 - lift)
      + down * (1 - ease(t, timing.release, timing.end));
    const grip = ease(t, timing.reach - .35, timing.reach) * (1 - ease(t, timing.setDown, timing.release));
    const deceleration = ease(t, timing.runEnd - .13, timing.settle);
    const braking = 4 * deceleration * (1 - deceleration);

    const distance = trackDistance(t);
    const worldX = -cycleIndex * loopDistance - distance;
    const heldHeight = lift * (1 - down);
    const crate = {
      x: -cycleIndex * loopDistance - Math.max(pickupDistance, Math.min(distance, loopDistance))
        + crateOffset - groundReach * (1 - heldHeight),
      y: mix(crateFloor, 442, heldHeight) + 4 * carry * Math.cos(stride * TAU * 2 - .5),
    };

    return {
      worldX, lead: screenLead(t), carry, locomotion: walk + carry, run, stride, crouch, grip,
      braking, crate,
      previousCrate: { x: -cycleIndex * loopDistance + crateOffset - groundReach, y: crateFloor },
    };
  }

  function setAffine(bones, index, pivot, x, y, a, b, c, d) {
    const start = index * matrixSize;
    bones[start] = a;
    bones[start + 1] = b;
    bones[start + 2] = c;
    bones[start + 3] = d;
    bones[start + 4] = x - a * pivot[0] - c * pivot[1];
    bones[start + 5] = y - b * pivot[0] - d * pivot[1];
  }

  function setBone(bones, index, pivot, x, y, angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    setAffine(bones, index, pivot, x, y, cos, sin, -sin, cos);
  }

  function mapX(bones, index, x, y) {
    const start = index * matrixSize;
    return bones[start] * x + bones[start + 2] * y + bones[start + 4];
  }

  function mapY(bones, index, x, y) {
    const start = index * matrixSize;
    return bones[start + 1] * x + bones[start + 3] * y + bones[start + 5];
  }

  function attach(bones, index, parent, pivot, angle) {
    setBone(bones, index, pivot,
      mapX(bones, parent, pivot[0], pivot[1]),
      mapY(bones, parent, pivot[0], pivot[1]), angle);
  }

  function solveJoint(x, y, targetX, targetY, first, second, bendSide) {
    const deltaX = targetX - x;
    const deltaY = targetY - y;
    const length = Math.hypot(deltaX, deltaY);
    const unitX = length > .001 ? deltaX / length : 0;
    const unitY = length > .001 ? deltaY / length : 1;
    const reach = Math.max(Math.abs(first.length - second.length) + .01,
      Math.min(length, first.length + second.length - .01));
    const along = (first.length ** 2 - second.length ** 2 + reach ** 2) / (2 * reach);
    const bend = bendSide * Math.sqrt(Math.max(0, first.length ** 2 - along ** 2));
    const middleX = x + along * unitX + bend * unitY;
    const middleY = y + along * unitY - bend * unitX;
    const endX = x + unitX * reach;
    const endY = y + unitY * reach;

    return {
      middleX, middleY, endX, endY,
      startAngle: Math.atan2(middleY - y, middleX - x) - first.angle,
      endAngle: Math.atan2(endY - middleY, endX - middleX) - second.angle,
    };
  }

  function footPath(phase, run) {
    const cycle = phase - Math.floor(phase);
    const stance = mix(.63, .43, run);
    const front = mix(-69, -128, run);
    const rear = mix(57, 112, run);
    if (cycle < stance) {
      return { x: mix(front, rear, cycle / stance), y: 0, pitch: 0 };
    }

    const t = (cycle - stance) / (1 - stance);
    const ramp = (rear - front) * (1 - stance) / stance;
    const lift = Math.sin(Math.PI * t);
    return {
      x: hermite(rear, front, ramp, ramp, t),
      y: -mix(57, 127, run) * lift ** 1.55,
      pitch: lift * (mix(.28, .51, run) - .70 * t),
    };
  }

  function poseLeg(bones, leg, frame) {
    const foot = footPath(frame.stride + leg.phase, frame.run);
    const hipX = mapX(bones, pelvis, leg.hip[0], leg.hip[1]);
    const hipY = mapY(bones, pelvis, leg.hip[0], leg.hip[1]);
    const fleet = 1 - .19 * frame.carry;
    const x = leg.ankle[0] + frame.locomotion * foot.x * fleet + 13 * frame.crouch;
    const y = leg.ankle[1] + frame.locomotion * foot.y * fleet;
    const joint = solveJoint(hipX, hipY, x, y, leg.upperLink, leg.lowerLink, -1);
    setBone(bones, leg.thigh, leg.hip, hipX, hipY, joint.startAngle);
    setBone(bones, leg.shin, leg.knee, joint.middleX, joint.middleY, joint.endAngle);
    setBone(bones, leg.foot, leg.ankle, joint.endX, joint.endY, frame.locomotion * foot.pitch);
  }

  function poseArm(bones, arm, frame, chestAngle) {
    const swing = Math.cos((frame.stride + arm.phase) * TAU - .46) * frame.locomotion;
    const upperAngle = chestAngle - .012 - mix(.29, .58, frame.run) * swing
      + .13 * frame.braking + .21 * frame.crouch;
    const lowerAngle = upperAngle + mix(.04, .68, frame.run) + .27 * Math.max(0, -swing);
    attach(bones, arm.upper, chest, arm.shoulder, upperAngle);
    attach(bones, arm.lower, arm.upper, arm.elbow, lowerAngle);
    attach(bones, arm.hand, arm.lower, arm.wrist, lowerAngle - .08 * swing);
    if (frame.grip <= 0) return;

    const shoulderX = mapX(bones, chest, arm.shoulder[0], arm.shoulder[1]);
    const shoulderY = mapY(bones, chest, arm.shoulder[0], arm.shoulder[1]);
    const gripX = centerX + frame.crate.x - frame.worldX + arm.grip[0];
    const gripY = frame.crate.y + arm.grip[1];
    const reachX = mix(mapX(bones, arm.lower, arm.wrist[0], arm.wrist[1]), gripX, frame.grip);
    const reachY = mix(mapY(bones, arm.lower, arm.wrist[0], arm.wrist[1]), gripY, frame.grip);
    const joint = solveJoint(shoulderX, shoulderY, reachX, reachY, arm.upperLink, arm.lowerLink, 1);
    setBone(bones, arm.upper, arm.shoulder, shoulderX, shoulderY, joint.startAngle);
    setBone(bones, arm.lower, arm.elbow, joint.middleX, joint.middleY, joint.endAngle);
    setBone(bones, arm.hand, arm.wrist, joint.endX, joint.endY,
      mix(lowerAngle - .08 * swing, arm.palm, frame.grip));
  }

  function pose(frame, bones) {
    const stride = frame.stride * TAU;
    const breath = frame.locomotion * Math.cos(stride * 2 - .66) * mix(5, 24, frame.run);
    const rootY = 8 + breath + 17 * frame.run + 28 * frame.braking + 289 * frame.crouch;
    const hipX = 19 * frame.crouch;
    const sway = 7 * frame.locomotion * Math.sin(stride);
    const hipAngle = .047 * frame.locomotion * Math.sin(stride - .32);
    const chestAngle = -.022 - .169 * frame.run + .032 * frame.locomotion * Math.sin(stride)
      - .06 * frame.braking;
    const hinge = frame.crouch;
    const cos = Math.cos(chestAngle);
    const sin = Math.sin(chestAngle);

    setBone(bones, pelvis, hips, hips[0] + hipX, hips[1] + rootY, hipAngle);
    setAffine(bones, chest, waist, waist[0] + hipX + sway - 7 * hinge, waist[1] + rootY,
      mix(cos, .94, hinge), mix(sin, -.035, hinge),
      mix(-sin, .715, hinge), mix(cos, .265, hinge));
    attach(bones, 0, chest, neck, chestAngle - .30 * hinge + .025 * frame.locomotion * Math.cos(stride));

    for (const arm of arms) poseArm(bones, arm, frame, chestAngle);
    for (const leg of legs) poseLeg(bones, leg, frame);
  }

  return { paintingOrder, mapX, mapY, sample, pose, boneCount, matrixSize, centerX, timing };
})();
