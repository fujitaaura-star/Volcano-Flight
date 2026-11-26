// The picture: a golden-hour volcanic island in Three.js, built entirely
// from primitives — no textures, no models, no files beyond the vendored
// three.js itself. The aeroplane is cylinders, cones and boxes shaped like
// a plane, never a box; the terrain is a seeded heightfield with painted
// vertex colours; the sky is a small shader.
import * as THREE from 'three';
import { PALETTE, RUNWAY, VOLCANO, WORLD } from './config.js';

const DEG = Math.PI / 180;
/** Golden-hour sun, low in the west-southwest. */
const SUN_DIR = new THREE.Vector3(-0.82, 0.24, 0.42).normalize();

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function mix(a, b, t) {
  return a + (b - a) * t;
}

export function createRenderer(canvas, world) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xf2a56b, 500, 2900);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 9000);
  camera.rotation.order = 'YXZ';

  // --- Light: a low warm sun and a warm sky bounce. ---
  const sun = new THREE.DirectionalLight(0xffd9a0, 2.4);
  sun.position.copy(SUN_DIR).multiplyScalar(1000);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xffd9b0, 0x5a4632, 0.85));

  // --- Sky: a gradient dome with a glow around the sun. ---
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { sunDir: { value: SUN_DIR } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 sunDir;
      void main() {
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 horizon = vec3(1.0, 0.62, 0.32);
        vec3 mid = vec3(0.98, 0.55, 0.42);
        vec3 top = vec3(0.16, 0.28, 0.52);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, top, smoothstep(0.18, 0.75, h));
        float sun = pow(max(dot(normalize(vDir), sunDir), 0.0), 90.0);
        float halo = pow(max(dot(normalize(vDir), sunDir), 0.0), 7.0);
        col += vec3(1.0, 0.85, 0.55) * sun * 1.4 + vec3(1.0, 0.6, 0.3) * halo * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(5200, 28, 18), skyMat));

  // --- Sea: one wide disc under everything. ---
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(4200, 48),
    new THREE.MeshLambertMaterial({ color: 0x2e6f9e, transparent: true, opacity: 0.94 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0.4;
  scene.add(sea);

  // --- Terrain: a displaced plane with painted vertex colours. ---
  const SEG = 150;
  const terrainGeo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, SEG, SEG);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(PALETTE.sand);
  const grass = new THREE.Color(PALETTE.grass);
  const grassDry = new THREE.Color(PALETTE.grassDry);
  const rock = new THREE.Color(PALETTE.rock);
  const ash = new THREE.Color(PALETTE.ash);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = world.groundHeight(x, z);
    pos.setY(i, h);
    const dVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    if (h < 5.5) tmp.copy(sand);
    else if (dVolcano < VOLCANO.radius * 0.75) tmp.copy(ash).lerp(rock, clamp01((dVolcano - 120) / 200));
    else if (h > 150) tmp.copy(rock).lerp(grass, clamp01((220 - h) / 70));
    else {
      tmp.copy(grass).lerp(grassDry, clamp01((h - 40) / 90));
      // Dry patches where the noise is high.
      const dry = Math.sin(x * 0.021 + z * 0.017) * 0.5 + 0.5;
      tmp.lerp(grassDry, dry * 0.25);
    }
    // Darken the crater rim and the beach edge for definition.
    if (dVolcano < VOLCANO.craterRadius + 40 && h > 300) tmp.multiplyScalar(0.72);
    colours[i * 3] = tmp.r;
    colours[i * 3 + 1] = tmp.g;
    colours[i * 3 + 2] = tmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  terrainGeo.computeVertexNormals();
  scene.add(new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial({ vertexColors: true })));

  // --- Runway: asphalt strip, dashes, thresholds and edge lights. ---
  const runwayGroup = new THREE.Group();
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length),
    new THREE.MeshLambertMaterial({ color: 0x33373d }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(RUNWAY.x, RUNWAY.elevation + 0.15, RUNWAY.z);
  runwayGroup.add(strip);
  const dashGeo = new THREE.PlaneGeometry(1.2, 18);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf2f0e6 });
  for (let d = -RUNWAY.length / 2 + 40; d < RUNWAY.length / 2 - 30; d += 46) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(RUNWAY.x, RUNWAY.elevation + 0.3, RUNWAY.z + d);
    runwayGroup.add(dash);
  }
  const lightGeo = new THREE.SphereGeometry(0.7, 8, 6);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffb020 });
  for (let d = -RUNWAY.length / 2 + 10; d <= RUNWAY.length / 2 - 10; d += 50) {
    for (const side of [-1, 1]) {
      const light = new THREE.Mesh(lightGeo, lightMat);
      light.position.set(RUNWAY.x + side * (RUNWAY.width / 2 + 2), RUNWAY.elevation + 0.8, RUNWAY.z + d);
      runwayGroup.add(light);
    }
  }
  scene.add(runwayGroup);

  // --- Volcano: lava glow in the crater and rising smoke. ---
  const lava = new THREE.Mesh(
    new THREE.CircleGeometry(VOLCANO.craterRadius * 0.62, 24),
    new THREE.MeshBasicMaterial({ color: 0xff6a1f }),
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(VOLCANO.x, world.craterFloor + 2, VOLCANO.z);
  scene.add(lava);
  const lavaLight = new THREE.PointLight(0xff6a1f, 900, 420, 1.8);
  lavaLight.position.set(VOLCANO.x, world.craterFloor + 26, VOLCANO.z);
  scene.add(lavaLight);
  const smoke = [];
  const smokeGeo = new THREE.SphereGeometry(1, 10, 8);
  const smokeMat = new THREE.MeshLambertMaterial({ color: 0x8a8580, transparent: true, opacity: 0.55 });
  for (let i = 0; i < 14; i += 1) {
    const puff = new THREE.Mesh(smokeGeo, smokeMat.clone());
    puff.userData.phase = i / 14;
    scene.add(puff);
    smoke.push(puff);
  }

  // --- Trees: instanced trunks and cones. ---
  const treeCount = world.trees.length;
  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.35, 0.55, 3.2, 6),
    new THREE.MeshLambertMaterial({ color: 0x6b4a2f }),
    treeCount,
  );
  const crownMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.6, 7.5, 7),
    new THREE.MeshLambertMaterial({ color: 0x3f7a34 }),
    treeCount,
  );
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const sc = new THREE.Vector3();
  world.trees.forEach((tree, i) => {
    q.setFromAxisAngle(up, tree.tint * Math.PI * 2);
    m4.compose(new THREE.Vector3(tree.x, tree.y + 1.6 * tree.s, tree.z), q, new THREE.Vector3(tree.s, tree.s, tree.s));
    trunkMesh.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(tree.x, tree.y + (3.2 + 3.4) * tree.s, tree.z), q, sc.set(tree.s, tree.s, tree.s));
    crownMesh.setMatrixAt(i, m4);
  });
  scene.add(trunkMesh);
  scene.add(crownMesh);

  // --- Clouds: soft white billows drifting with the wind. Unlit, so the
  // orange sun and the brown hemisphere bounce cannot turn them brown —
  // the warm golden-hour tint comes from the colour itself, not the light.
  // Each cloud is a dome of round puffs (middle ones higher and bigger),
  // never a flat row: a row of flattened spheres reads as a brown strip,
  // a dome reads as a cloud.
  const cloudMats = [0xfffaf2, 0xfff3df, 0xffeed3].map(
    (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
  );
  const puffGeo = new THREE.SphereGeometry(1, 12, 10);
  // [x, y, z, size] as fractions of the cloud's scale.
  const puffLayout = [
    [-0.95, 0.0, 0.05, 0.5],
    [-0.5, 0.28, -0.15, 0.68],
    [0, 0.5, 0.05, 0.85],
    [0.5, 0.25, 0.15, 0.62],
    [0.95, 0.02, -0.05, 0.48],
  ];
  const clouds = world.clouds.map((c) => {
    const group = new THREE.Group();
    puffLayout.forEach(([lx, ly, lz, ls], i) => {
      const puff = new THREE.Mesh(puffGeo, cloudMats[i % cloudMats.length]);
      puff.position.set(lx * c.s, ly * c.s, lz * c.s);
      puff.scale.set(ls * c.s, ls * c.s * 0.62, ls * c.s * 0.8);
      group.add(puff);
    });
    group.position.set(c.x, c.y, c.z);
    group.userData.drift = c.drift;
    scene.add(group);
    return group;
  });

  // --- Hot-air balloons bobbing over the island. ---
  const balloons = world.balloons.map((b) => {
    const group = new THREE.Group();
    const envelope = new THREE.Mesh(new THREE.SphereGeometry(7, 14, 10), new THREE.MeshLambertMaterial({ color: b.hue }));
    envelope.scale.set(1, 1.15, 1);
    envelope.position.y = 6;
    const basket = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 3), new THREE.MeshLambertMaterial({ color: 0x6b4a2f }));
    group.add(envelope);
    group.add(basket);
    group.position.set(b.x, b.y, b.z);
    group.userData.baseY = b.y;
    group.userData.phase = b.x * 0.01;
    scene.add(group);
    return group;
  });

  // --- Village by the runway and the lighthouse at Beacon Point. ---
  for (const b of world.buildings) {
    const house = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.w * 0.8), new THREE.MeshLambertMaterial({ color: b.hue }));
    walls.position.y = b.h / 2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.72, b.h * 0.6, 4), new THREE.MeshLambertMaterial({ color: 0x8a4a30 }));
    roof.position.y = b.h + b.h * 0.3;
    roof.rotation.y = Math.PI / 4;
    house.add(walls);
    house.add(roof);
    house.position.set(b.x, b.y, b.z);
    scene.add(house);
  }
  const lighthouseGroup = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.2, 26, 10), new THREE.MeshLambertMaterial({ color: 0xf2f0e6 }));
  tower.position.y = 13;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.45, 5, 10), new THREE.MeshLambertMaterial({ color: 0xd8402e }));
  band.position.y = 15;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(2.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
  lamp.position.y = 27;
  lighthouseGroup.add(tower);
  lighthouseGroup.add(band);
  lighthouseGroup.add(lamp);
  lighthouseGroup.position.set(world.lighthouse.x, world.lighthouse.y, world.lighthouse.z);
  scene.add(lighthouseGroup);

  // --- Rings: one torus per ring, oriented along its course. ---
  const ringMeshes = [];
  for (const course of world.rings) {
    const list = course.rings.map((ring, i) => {
      const next = course.rings[(i + 1) % course.rings.length];
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(course.rings[0] ? 22 : 22, 1.7, 12, 40),
        new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.9 }),
      );
      mesh.position.set(ring.x, ring.y, ring.z);
      mesh.lookAt(next.x, next.y, next.z);
      mesh.userData.course = course.id;
      scene.add(mesh);
      return mesh;
    });
    ringMeshes.push(list);
  }

  // --- The aeroplane, built from primitives: fuselage, nose, canopy, wings,
  // tail, propeller and gear. It looks like a plane, not a box. ---
  const planeGroup = new THREE.Group();
  const red = new THREE.MeshLambertMaterial({ color: 0xd8402e });
  const white = new THREE.MeshLambertMaterial({ color: 0xf5f1e6 });
  const cream = new THREE.MeshLambertMaterial({ color: 0xf2c94c });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2f38 });
  const glass = new THREE.MeshPhongMaterial({ color: 0x1d3a5f, shininess: 120, specular: 0x99bbdd });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 5.4, 12), red);
  fuselage.rotation.x = Math.PI / 2;
  planeGroup.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 12), cream);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.4;
  planeGroup.add(nose);
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.6, 12), red);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.z = 3.4;
  planeGroup.add(tailCone);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8), glass);
  canopy.scale.set(0.92, 0.72, 1.7);
  canopy.position.set(0, 0.62, -1.1);
  planeGroup.add(canopy);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.18, 1.8), white);
  wing.position.set(0, -0.08, -0.4);
  wing.rotation.z = 0;
  planeGroup.add(wing);
  const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 1.6), red);
  wingTipL.position.set(-4.7, -0.08, -0.4);
  planeGroup.add(wingTipL);
  const wingTipR = wingTipL.clone();
  wingTipR.position.x = 4.7;
  planeGroup.add(wingTipR);
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.1), white);
  tailplane.position.set(0, 0.18, 3.6);
  planeGroup.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.6, 1.3), red);
  fin.position.set(0, 0.85, 3.6);
  planeGroup.add(fin);
  const prop = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 10), cream);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.4;
  prop.add(spinner);
  for (const angle of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 0.09), dark);
    blade.rotation.z = angle;
    prop.add(blade);
  }
  prop.position.z = -4.2;
  planeGroup.add(prop);
  const gearMat = dark;
  for (const [gx, gz] of [[-0.9, -1.2], [0.9, -1.2], [0, 2.6]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), gearMat);
    leg.position.set(gx, -0.9, gz);
    planeGroup.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), gearMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(gx, -1.45, gz);
    planeGroup.add(wheel);
  }
  planeGroup.rotation.order = 'YXZ';
  scene.add(planeGroup);

  // --- Camera rig state. ---
  let cinematicAngle = 0.6;
  const chasePos = new THREE.Vector3();
  const chaseLook = new THREE.Vector3();

  function resize(width, height) {
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }

  /**
   * Paint one frame. `view` is chase, cockpit or cinematic; `plane` is the
   * flight state; `missions` carries the rings; `time` is the scene clock.
   */
  function draw(plane, missions, view, time, dt) {
    // Aeroplane pose: heading -pitch -roll, in the order a pilot feels.
    planeGroup.position.set(plane.x, plane.y, plane.z);
    planeGroup.rotation.y = -plane.heading;
    planeGroup.rotation.x = plane.pitch;
    planeGroup.rotation.z = plane.onGround ? 0 : -plane.roll;
    prop.rotation.z += (2 + plane.throttle * 26) * dt;

    // Rings: the next one pulses amber, passed ones go green and dim.
    missions.courses.forEach((course, ci) => {
      course.rings.forEach((ring, ri) => {
        const mesh = ringMeshes[ci][ri];
        if (ring.passed) {
          mesh.material.color.setHex(0x58d68d);
          mesh.material.opacity = 0.3;
        } else if (course.active && ri === course.next) {
          mesh.material.color.setHex(0xffb020);
          mesh.material.opacity = 1;
          const s = 1 + Math.sin(time * 4.5) * 0.05;
          mesh.scale.set(s, s, s);
        } else {
          mesh.material.color.setHex(course.active ? 0xffb020 : 0xc98a3a);
          mesh.material.opacity = course.active ? 0.85 : 0.3;
          mesh.scale.set(1, 1, 1);
        }
      });
    });

    // Smoke rises, grows and fades, then starts again at the crater.
    for (const puff of smoke) {
      const life = (puff.userData.phase + time * 0.03) % 1;
      puff.position.set(
        VOLCANO.x + Math.sin(life * 9 + puff.userData.phase * 20) * 8,
        world.craterFloor + 6 + life * 95,
        VOLCANO.z + Math.cos(life * 7 + puff.userData.phase * 14) * 8,
      );
      const s = 4 + life * 16;
      puff.scale.set(s, s * 0.8, s);
      puff.material.opacity = 0.55 * (1 - life);
    }
    lavaLight.intensity = 800 + Math.sin(time * 2.3) * 140;

    // Clouds drift with the wind and wrap around the island.
    for (const cloud of clouds) {
      cloud.position.x += cloud.userData.drift * 2.2 * dt;
      if (cloud.position.x > WORLD.half * 1.3) cloud.position.x = -WORLD.half * 1.3;
    }
    // Balloons bob and drift.
    for (const balloon of balloons) {
      balloon.position.y = balloon.userData.baseY + Math.sin(time * 0.4 + balloon.userData.phase) * 6;
      balloon.position.x += 0.6 * dt;
      if (balloon.position.x > WORLD.half) balloon.position.x = -WORLD.half;
    }

    // Camera by view.
    const fx = Math.sin(plane.heading);
    const fz = -Math.cos(plane.heading);
    if (view === 'cockpit') {
      camera.position.set(plane.x + fx * 1.4, plane.y + 1.15, plane.z + fz * 1.4);
      camera.lookAt(plane.x + fx * 60, plane.y + Math.sin(plane.pitch) * 40 + 1, plane.z + fz * 60);
      camera.rotation.z = -plane.roll * 0.55;
    } else if (view === 'cinematic') {
      cinematicAngle += dt * 0.1;
      camera.position.set(
        plane.x + Math.sin(cinematicAngle) * 30,
        plane.y + 9 + Math.sin(time * 0.25) * 2.5,
        plane.z + Math.cos(cinematicAngle) * 30,
      );
      camera.lookAt(plane.x, plane.y, plane.z);
    } else if (view === 'over') {
      // The end-of-run portrait, for the landed screenshots: high and
      // south-west of the aeroplane, so the strip runs away north behind
      // it with the volcano over the ridge. The camera looks a touch
      // above the aeroplane, which puts the plane in the lower third of
      // the frame — clear of the result box in the middle.
      camera.position.set(plane.x - 22, plane.y + 17, plane.z + 30);
      camera.lookAt(plane.x, plane.y + 6, plane.z - 10);
    } else {
      chasePos.set(plane.x - fx * 15, plane.y + 5.2, plane.z - fz * 15);
      camera.position.lerp(chasePos, 1 - Math.pow(0.001, dt));
      chaseLook.set(plane.x + fx * 24, plane.y + Math.sin(plane.pitch) * 10, plane.z + fz * 24);
      camera.lookAt(chaseLook);
      camera.rotation.z = -plane.roll * 0.22;
    }

    renderer.render(scene, camera);
  }

  return { resize, draw, scene, camera, renderer };
}
