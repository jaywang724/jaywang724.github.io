(() => {
  const descriptions = {
    'anymal-d': [
      'ANYmal-D',
      'An ANYbotics quadruped built for inspection and autonomy research. The configuration pictured carries an arm for mobile manipulation.',
    ],
    'cardiovascular-intervention': [
      'Cardiovascular Intervention Robot',
      'A remotely controlled robot designed to maneuver catheters and guidewires during vascular procedures.',
    ],
    'centauro': [
      'CENTAURO',
      'IIT’s hybrid robot combines four wheeled legs with a humanoid torso and two arms to move and manipulate objects across varied terrain.',
    ],
    'coman': [
      'COMAN',
      'A compliant humanoid developed at IIT to study walking, balance, and physical interaction.',
    ],
    'da-vinci': [
      'da Vinci',
      'A surgeon-controlled system that translates hand movements at a console into precise motions of articulated surgical instruments.',
    ],
    'dji-mavic-pro': [
      'DJI Mavic Pro',
      'A foldable quadcopter with a stabilized camera for aerial imaging.',
    ],
    'franka-panda': [
      'Franka Panda',
      'A seven-axis collaborative arm with joint torque sensing, often used in research on grasping, manipulation, and robot learning.',
    ],
    'hip-knee-exoskeleton': [
      'Hip–Knee Exoskeleton',
      'A wearable robot with powered hip and knee joints designed to assist lower-limb movement.',
    ],
    'hotel-delivery': [
      'Hotel Delivery Robot',
      'A wheeled service robot with a cargo compartment for delivering items from the front desk to guest rooms.',
    ],
    'hrp-4': [
      'HRP-4',
      'A slim humanoid developed by AIST and Kawada Industries as a research platform for whole-body motion and tasks in human environments.',
    ],
    'icub': [
      'iCub',
      'A child-sized humanoid developed at IIT to study embodied cognition, manipulation, and human–robot interaction.',
    ],
    'kuka-iiwa': [
      'KUKA LBR iiwa',
      'A seven-axis collaborative arm with joint torque sensing for tasks that require controlled physical contact.',
    ],
    'kyon': [
      'Kyon',
      'A wheel-legged quadruped from IIT with two arms for bimanual tasks. It can roll or step as it moves through different environments.',
    ],
    'lerobot-so101': [
      'LeRobot SO-101',
      'An open-source, 3D-printed desktop arm for recording demonstrations and testing imitation learning policies.',
    ],
    'line-follower': [
      'Line-Following Robot',
      'A small wheeled robot that uses downward-facing sensors to detect and follow a marked path.',
    ],
    'relax': [
      'RELAX',
      'An IIT HHCM mobile cobot that combines a custom high-payload arm and a MiR250 base for collaborative manipulation.',
    ],
    'scara': [
      'SCARA Robot',
      'A robot arm with horizontal rotary joints and a vertical axis for fast pick-and-place and assembly tasks.',
    ],
    'spot': [
      'Spot',
      'Boston Dynamics’ quadruped for carrying sensors, inspecting sites, and collecting data on varied terrain.',
    ],
    'toyota-hsr': [
      'Toyota HSR',
      'Toyota’s Human Support Robot combines a wheeled base, a lift column, and an arm to retrieve and handle objects in everyday environments.',
    ],
    'turtlebot': [
      'TurtleBot',
      'A compact ROS mobile robot platform for experiments in mapping, localization, and autonomous navigation.',
    ],
    'unitree-g1': [
      'Unitree G1',
      'A compact humanoid platform for developing whole-body control, locomotion, and manipulation.',
    ],
    'unitree-go2': [
      'Unitree Go2',
      'A compact quadruped with onboard range sensing for navigation and locomotion experiments.',
    ],
    'universal-robots': [
      'Universal Robots Arm',
      'A collaborative arm from the UR series for workcell automation, including tasks such as pick-and-place.',
    ],
  };

  const section = document.querySelector('#robots');
  const stage = section.querySelector('.robots-stage');
  const profile = section.querySelector('.robot-profile');
  const profileCopy = section.querySelector('.robot-profile-copy');
  const title = section.querySelector('#robot-profile-name');
  const description = section.querySelector('#robot-profile-description');
  const picker = section.querySelector('#robot-picker');
  const silhouettes = section.querySelector('#robot-silhouettes');
  const hits = section.querySelector('#robot-hits');
  const picture = stage.querySelector('img');
  const spotlight = section.querySelector('#robot-spotlight');
  const spotlightShape = section.querySelector('#robot-spotlight-shape');
  const ring = section.querySelector('#robot-ring');
  const svg = 'http://www.w3.org/2000/svg';
  const defaultTitle = title.textContent;
  const defaultDescription = description.textContent;

  const silhouetteFragment = document.createDocumentFragment();
  const hitFragment = document.createDocumentFragment();
  const options = document.createDocumentFragment();
  const profileSizes = document.createDocumentFragment();

  for (const [id, [name, text]] of Object.entries(descriptions)) {
    const shape = document.createElementNS(svg, 'path');
    shape.id = 'robot-shape-' + id;
    shape.setAttribute('d', RobotPortraitRegions[id]);
    shape.setAttribute('fill-rule', 'evenodd');
    silhouetteFragment.append(shape);

    const hit = document.createElementNS(svg, 'use');
    hit.setAttribute('href', '#' + shape.id);
    hit.classList.add('robot-hit');
    hit.dataset.robotId = id;
    hitFragment.append(hit);

    options.append(new Option(name, id));
    const sample = document.createElement('div');
    sample.className = 'robot-profile-measure';
    sample.setAttribute('aria-hidden', 'true');
    const sampleTitle = document.createElement('h3');
    sampleTitle.textContent = name;
    const sampleDescription = document.createElement('p');
    sampleDescription.textContent = text;
    sample.append(sampleTitle, sampleDescription);
    profileSizes.append(sample);
  }

  silhouettes.append(silhouetteFragment);
  stage.dataset.portraitReady = '';
  hits.append(hitFragment);
  picker.append(options);
  // Reserve the room required by every profile so the portrait stays put on hover.
  profileCopy.append(profileSizes);
  profile.hidden = false;

  let hovered = '';
  let selected = '';
  let showing = '';

  function renderProfile() {
    const id = hovered || selected;
    if (id === showing) return;
    showing = id;
    if (id) {
      const reference = '#robot-shape-' + id;
      if (!spotlight.hasAttribute('href')) spotlight.setAttribute('href', picture.src);
      spotlightShape.setAttribute('href', reference);
      ring.setAttribute('href', reference);
      stage.dataset.activeRobot = id;
      [title.textContent, description.textContent] = descriptions[id];
    } else {
      delete stage.dataset.activeRobot;
      title.textContent = defaultTitle;
      description.textContent = defaultDescription;
    }
  }

  function selectRobot(id) {
    selected = id;
    picker.value = id;
    renderProfile();
  }

  function robotAtEvent(event) {
    return event.target.closest('[data-robot-id]')?.dataset.robotId || '';
  }

  function clearHover() {
    hovered = '';
    renderProfile();
  }

  stage.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    hovered = robotAtEvent(event);
    renderProfile();
  });
  stage.addEventListener('pointerleave', clearHover);
  stage.addEventListener('pointercancel', clearHover);
  stage.addEventListener('click', event => {
    const id = robotAtEvent(event);
    selectRobot(id === selected ? '' : id);
  });

  picker.addEventListener('change', () => selectRobot(picker.value));
  section.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !(hovered || selected)) return;
    hovered = '';
    selectRobot('');
  });
})();
