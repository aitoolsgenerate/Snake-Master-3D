import * as THREE from 'three';
import { ArenaThemeDef, FoodTypeId, SnakeSkinDef } from './types';

/**
 * Create a crisp procedural checkerboard/circuit canvas texture for the arena tiles.
 */
export function createTileSurfaceTexture(
  maxAnisotropy: number,
  style: 'clean' | 'circuit' | 'stone' | 'wafer' | 'metal',
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  if (style === 'circuit') {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size * 0.3, size * 0.5);
    ctx.lineTo(size * 0.4, size * 0.4);
    ctx.lineTo(size * 0.6, size * 0.4);
    ctx.stroke();
  } else if (style === 'stone') {
    for (let i = 0; i < 160; i++) {
      const shade = 215 + Math.floor(Math.random() * 40);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
      ctx.fillRect(
        Math.random() * size,
        Math.random() * size,
        4 + Math.random() * 14,
        4 + Math.random() * 14,
      );
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, size - 8, size - 8);
  } else if (style === 'wafer') {
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 4;
    for (let i = 32; i < size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else if (style === 'metal') {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, size - 16, size - 16);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    const r = 6;
    ctx.fillRect(18, 18, r, r);
    ctx.fillRect(size - 24, 18, r, r);
    ctx.fillRect(18, size - 24, r, r);
    ctx.fillRect(size - 24, size - 24, r, r);
  } else {
    // clean subtle bevel border
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, size - 12, size - 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Create a soft radial contact shadow texture so fruits, coins, and snake stay grounded.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build a composite 3D fruit or power-up mesh group (3-8 distinct parts).
 */
export function buildFoodGroup(
  type: FoodTypeId,
  shadowTex: THREE.CanvasTexture,
): { group: THREE.Group; inner: THREE.Group; ring?: THREE.Mesh } {
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);

  // Contact shadow disc grounded at y = 0.02
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  let ring: THREE.Mesh | undefined;

  if (type === 'apple' || type === 'golden_apple') {
    const isGold = type === 'golden_apple';
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: isGold ? 0xfbbf24 : 0xef4444,
      emissive: isGold ? 0xb45309 : 0x450a0a,
      emissiveIntensity: isGold ? 0.45 : 0.18,
      roughness: isGold ? 0.14 : 0.22,
      metalness: isGold ? 0.92 : 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const bodyGeo = new THREE.SphereGeometry(0.32, 22, 18);
    bodyGeo.scale(1, 0.88, 1);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.38;
    body.castShadow = true;
    inner.add(body);

    // Stem
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.04, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }),
    );
    stem.position.set(0, 0.68, 0);
    stem.rotation.z = 0.18;
    inner.add(stem);

    // Leaf
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.14, 0.12, 0.24, 0.02);
    leafShape.quadraticCurveTo(0.12, -0.09, 0, 0);
    const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
      depth: 0.02,
      bevelEnabled: false,
    });
    const leaf = new THREE.Mesh(
      leafGeo,
      new THREE.MeshStandardMaterial({
        color: isGold ? 0xfef08a : 0x22c55e,
        emissive: isGold ? 0xf59e0b : 0x15803d,
        emissiveIntensity: isGold ? 0.35 : 0.1,
        roughness: 0.4,
      }),
    );
    leaf.position.set(0.03, 0.72, 0);
    leaf.rotation.set(0.5, 0.2, 0.3);
    inner.add(leaf);

    if (isGold) {
      ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.03, 10, 32),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfbbf24,
          emissiveIntensity: 0.9,
          metalness: 0.8,
          roughness: 0.15,
        }),
      );
      ring.position.y = 0.38;
      ring.rotation.x = Math.PI / 2.6;
      inner.add(ring);
    }
  } else if (type === 'banana') {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.28, 0.25, 0),
      new THREE.Vector3(-0.1, 0.44, 0.04),
      new THREE.Vector3(0.14, 0.46, 0.04),
      new THREE.Vector3(0.3, 0.26, 0),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.11, 10, false);
    const bananaMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      emissive: 0x854d0e,
      emissiveIntensity: 0.15,
      roughness: 0.3,
      clearcoat: 0.5,
    });
    const body = new THREE.Mesh(tubeGeo, bananaMat);
    body.castShadow = true;
    inner.add(body);

    // Tips
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.8 });
    const tipA = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), tipMat);
    tipA.position.set(-0.29, 0.24, 0);
    const tipB = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.12, 8), tipMat);
    tipB.position.set(0.32, 0.22, 0);
    tipB.rotation.z = -2.2;
    inner.add(tipA, tipB);
  } else if (type === 'strawberry') {
    const berryMat = new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      emissive: 0x881337,
      emissiveIntensity: 0.2,
      roughness: 0.28,
      clearcoat: 0.6,
    });
    const berryGeo = new THREE.ConeGeometry(0.28, 0.52, 18);
    berryGeo.rotateX(Math.PI);
    const berry = new THREE.Mesh(berryGeo, berryMat);
    berry.position.y = 0.36;
    berry.castShadow = true;
    inner.add(berry);

    // Rounded shoulder
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), berryMat);
    shoulder.scale.set(1, 0.55, 1);
    shoulder.position.y = 0.52;
    inner.add(shoulder);

    // Calyx crown
    const calyxMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45 });
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const sepal = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 6), calyxMat);
      sepal.position.set(Math.cos(angle) * 0.1, 0.65, Math.sin(angle) * 0.1);
      sepal.rotation.z = -Math.cos(angle) * 1.1;
      sepal.rotation.x = Math.sin(angle) * 1.1;
      inner.add(sepal);
    }
  } else if (type === 'orange') {
    const orangeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf97316,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.18,
      roughness: 0.38,
      clearcoat: 0.4,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), orangeMat);
    orb.position.y = 0.38;
    orb.castShadow = true;
    inner.add(orb);

    const navel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 }),
    );
    navel.position.y = 0.7;
    inner.add(navel);

    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.03, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 }),
    );
    leaf.position.set(0.1, 0.72, 0);
    leaf.rotation.z = 0.35;
    inner.add(leaf);
  } else if (type === 'watermelon') {
    const rind = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 20, 16),
      new THREE.MeshPhysicalMaterial({
        color: 0x15803d,
        roughness: 0.32,
        clearcoat: 0.6,
      }),
    );
    rind.scale.set(1.12, 0.88, 0.92);
    rind.position.y = 0.38;
    rind.castShadow = true;
    inner.add(rind);

    // Stripes (2 subtle dark-green bands)
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x052e16, roughness: 0.45 });
    const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 24), bandMat);
    band1.position.y = 0.38;
    band1.rotation.y = Math.PI / 4;
    const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 24), bandMat);
    band2.position.y = 0.38;
    band2.rotation.y = -Math.PI / 4;
    inner.add(band1, band2);
  } else if (type === 'mega_bomb') {
    const bombMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.25,
      metalness: 0.65,
      roughness: 0.22,
      clearcoat: 0.9,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.32, 22, 18), bombMat);
    sphere.position.y = 0.38;
    sphere.castShadow = true;
    inner.add(sphere);

    // Golden metallic fuse collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.1, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        metalness: 0.9,
        roughness: 0.2,
      }),
    );
    collar.position.y = 0.7;
    inner.add(collar);

    // Curved fuse cord
    const fuseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.74, 0),
      new THREE.Vector3(0.08, 0.88, 0.04),
      new THREE.Vector3(0.2, 0.94, 0),
    ]);
    const fuse = new THREE.Mesh(
      new THREE.TubeGeometry(fuseCurve, 10, 0.028, 6, false),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }),
    );
    inner.add(fuse);

    // Glowing fiery spark at tip
    const spark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf97316,
        emissiveIntensity: 1.2,
        roughness: 0.1,
      }),
    );
    spark.position.set(0.21, 0.95, 0);
    inner.add(spark);

    // Golden bonus halo ring
    ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.032, 10, 28),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf97316,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      }),
    );
    ring.position.y = 0.38;
    ring.rotation.x = Math.PI / 2.4;
    inner.add(ring);
  } else {
    // energy_fruit
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.95,
        metalness: 0.3,
        roughness: 0.1,
        clearcoat: 1.0,
      }),
    );
    core.position.y = 0.42;
    core.castShadow = true;
    inner.add(core);

    ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.035, 10, 28),
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0xa855f7,
        emissiveIntensity: 1.0,
        roughness: 0.2,
      }),
    );
    ring.position.y = 0.42;
    ring.rotation.x = Math.PI / 3;
    inner.add(ring);
  }

  return { group: root, inner, ring };
}

/**
 * Build a spinning 3D collectible gold coin.
 */
export function buildCoinGroup(shadowTex: THREE.CanvasTexture): {
  group: THREE.Group;
  coinMesh: THREE.Group;
} {
  const group = new THREE.Group();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.65, 0.65),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const coinMesh = new THREE.Group();
  coinMesh.position.y = 0.42;
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.3,
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.85,
  });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 20), goldMat);
  rim.rotation.x = Math.PI / 2;
  rim.castShadow = true;
  coinMesh.add(rim);

  const emblem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.6,
      metalness: 0.8,
      roughness: 0.2,
    }),
  );
  emblem.scale.set(0.8, 0.8, 0.55);
  coinMesh.add(emblem);

  group.add(coinMesh);
  return { group, coinMesh };
}

/**
 * Build a composite 3D static obstacle themed to the arena.
 */
export function buildStaticObstacleGroup(theme: ArenaThemeDef): THREE.Group {
  const g = new THREE.Group();

  const plinthMat = new THREE.MeshStandardMaterial({
    color: theme.borderHex,
    roughness: 0.65,
    metalness: 0.2,
  });
  const pillarMat = new THREE.MeshPhysicalMaterial({
    color: theme.id === 'candy' ? 0xf472b6 : theme.borderHex,
    roughness: theme.id === 'neon' || theme.id === 'space' ? 0.25 : 0.55,
    metalness: theme.id === 'neon' || theme.id === 'space' ? 0.7 : 0.15,
    clearcoat: theme.id === 'candy' ? 0.9 : 0.2,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: theme.borderGlowHex,
    emissive: theme.borderGlowHex,
    emissiveIntensity: theme.id === 'neon' || theme.id === 'space' ? 0.8 : 0.28,
    roughness: 0.3,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 0.88), plinthMat);
  base.position.y = 0.09;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.66, 0.68), pillarMat);
  core.position.y = 0.5;
  core.castShadow = true;
  core.receiveShadow = true;
  g.add(core);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.76), capMat);
  cap.position.y = 0.86;
  g.add(cap);

  return g;
}

/**
 * Build a composite moving hazard block with warning beacon.
 */
export function buildMovingObstacleGroup(): { group: THREE.Group; beacon: THREE.Mesh } {
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.42, 0.2, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 }),
  );
  base.position.y = 0.14;
  base.castShadow = true;
  group.add(base);

  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.46, 0.64),
    new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.5, roughness: 0.35 }),
  );
  chassis.position.y = 0.46;
  chassis.castShadow = true;
  group.add(chassis);

  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: 0xef4444,
      emissiveIntensity: 1.0,
      roughness: 0.15,
    }),
  );
  beacon.position.y = 0.82;
  group.add(beacon);

  return { group, beacon };
}

/**
 * Build a composite 3D Snake Head with animated eyes, pupils, eyelids, crest, and flicking forked tongue.
 */
export function buildSnakeHead(skin: SnakeSkinDef): {
  headGroup: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  leftPupil: THREE.Mesh;
  rightPupil: THREE.Mesh;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  tongueGroup: THREE.Group;
  crestMesh: THREE.Mesh;
} {
  const headGroup = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(skin.primaryHex),
    emissive: new THREE.Color(skin.glowHex),
    emissiveIntensity: skin.emissiveIntensity,
    metalness: skin.metalness,
    roughness: skin.roughness,
    clearcoat: skin.clearcoat,
    clearcoatRoughness: 0.15,
    flatShading: skin.pattern === 'faceted',
  });

  const bellyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.bellyHex),
    roughness: 0.4,
    metalness: skin.metalness * 0.4,
  });

  // 1. Main sculpted snout/skull (+Z is forward direction in local head coords)
  const skullGeo =
    skin.pattern === 'faceted'
      ? new THREE.DodecahedronGeometry(0.45, 0)
      : new THREE.SphereGeometry(0.44, 22, 18);
  skullGeo.scale(1.02, 0.84, 1.18);
  const skull = new THREE.Mesh(skullGeo, bodyMat);
  skull.position.set(0, 0.42, 0.04);
  skull.castShadow = true;
  headGroup.add(skull);

  // 2. Lower jaw / belly plate
  const jawGeo = new THREE.BoxGeometry(0.62, 0.18, 0.72);
  const jaw = new THREE.Mesh(jawGeo, bellyMat);
  jaw.position.set(0, 0.2, 0.06);
  headGroup.add(jaw);

  // 3. Dorsal crest / crown trim
  const crestMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.secondaryHex),
    emissive: new THREE.Color(skin.glowHex),
    emissiveIntensity: skin.emissiveIntensity * 1.4,
    metalness: skin.metalness,
    roughness: 0.22,
  });
  const crestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.52), crestMat);
  crestMesh.position.set(0, 0.78, -0.05);
  headGroup.add(crestMesh);

  // 4. Eyes (left & right) with sclera, tracking pupil, and blink eyelid
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.15,
    emissive: 0xffffff,
    emissiveIntensity: 0.12,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.eyeHex),
    emissive: skin.id === 'neon' || skin.id === 'red_fire' ? new THREE.Color(skin.eyeHex) : 0x000000,
    emissiveIntensity: skin.id === 'neon' ? 0.9 : 0.2,
    roughness: 0.1,
  });

  const eyeScale = skin.id === 'cartoon' || skin.id === 'sunny_kid' ? 1.28 : 1.0;

  const leftEyeSocket = new THREE.Group();
  leftEyeSocket.position.set(-0.26, 0.62, 0.24);
  leftEyeSocket.scale.setScalar(eyeScale);
  const leftSclera = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), scleraMat);
  const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), pupilMat);
  leftPupil.position.set(0, 0.02, 0.09);
  const leftEyelid = new THREE.Mesh(
    new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    bodyMat,
  );
  leftEyelid.rotation.x = -Math.PI * 0.5;
  leftEyelid.scale.y = 0.05;
  leftEyeSocket.add(leftSclera, leftPupil, leftEyelid);

  const rightEyeSocket = new THREE.Group();
  rightEyeSocket.position.set(0.26, 0.62, 0.24);
  rightEyeSocket.scale.setScalar(eyeScale);
  const rightSclera = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), scleraMat);
  const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), pupilMat);
  rightPupil.position.set(0, 0.02, 0.09);
  const rightEyelid = new THREE.Mesh(
    new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    bodyMat,
  );
  rightEyelid.rotation.x = -Math.PI * 0.5;
  rightEyelid.scale.y = 0.05;
  rightEyeSocket.add(rightSclera, rightPupil, rightEyelid);

  headGroup.add(leftEyeSocket, rightEyeSocket);

  // 5. Animated forked tongue
  const tongueGroup = new THREE.Group();
  tongueGroup.position.set(0, 0.24, 0.52);
  const tongueMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0x9f1239,
    emissiveIntensity: 0.3,
    roughness: 0.3,
  });
  const tongueStem = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.24), tongueMat);
  tongueStem.position.z = 0.1;
  const forkL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.12), tongueMat);
  forkL.position.set(-0.04, 0, 0.24);
  forkL.rotation.y = -0.45;
  const forkR = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.12), tongueMat);
  forkR.position.set(0.04, 0, 0.24);
  forkR.rotation.y = 0.45;
  tongueGroup.add(tongueStem, forkL, forkR);
  headGroup.add(tongueGroup);

  return {
    headGroup,
    bodyMat,
    leftPupil,
    rightPupil,
    leftEyelid,
    rightEyelid,
    tongueGroup,
    crestMesh,
  };
}

export interface SpectatorKidRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  phase: number;
  baseY: number;
}

/**
 * Build a happy seated little spectator kid (8-part composite Group) watching the arena.
 */
export function buildSpectatorKid(opts: {
  shirtHex: string;
  pantsHex: string;
  skinHex: string;
  capHex: string;
  phase: number;
}): SpectatorKidRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinHex, roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirtHex, roughness: 0.45 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pantsHex, roughness: 0.65 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const capMat = new THREE.MeshStandardMaterial({ color: opts.capHex, roughness: 0.4 });

  // Torso (seated on bench at y = 0.38)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.22, 6, 12), shirtMat);
  torso.position.y = 0.56;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Seated legs & sneakers dangling forward (+Z)
  const legGeo = new THREE.CylinderGeometry(0.065, 0.06, 0.34, 8);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(-0.11, 0.34, 0.22);
  legL.rotation.x = Math.PI / 2.3;
  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(0.11, 0.34, 0.22);
  legR.rotation.x = Math.PI / 2.3;

  const shoeGeo = new THREE.BoxGeometry(0.12, 0.1, 0.18);
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(-0.11, 0.22, 0.38);
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.position.set(0.11, 0.22, 0.38);
  bodyGroup.add(legL, legR, shoeL, shoeR);

  // Arms pivoted at shoulders for cheering animation
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.22, 4, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.26, 0.68, 0.02);
  const leftArmMesh = new THREE.Mesh(armGeo, shirtMat);
  leftArmMesh.position.y = -0.1;
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
  leftHand.position.y = -0.24;
  leftArm.add(leftArmMesh, leftHand);
  leftArm.rotation.z = 0.35;

  const rightArm = new THREE.Group();
  rightArm.position.set(0.26, 0.68, 0.02);
  const rightArmMesh = new THREE.Mesh(armGeo, shirtMat);
  rightArmMesh.position.y = -0.1;
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
  rightHand.position.y = -0.24;
  rightArm.add(rightArmMesh, rightHand);
  rightArm.rotation.z = -0.35;
  bodyGroup.add(leftArm, rightArm);

  // Head group (turns to watch snake)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.94, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Cute cap dome + visor
  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.252, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    capMat,
  );
  capDome.position.y = 0.03;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.16), capMat);
  visor.position.set(0, 0.08, 0.21);
  headGroup.add(capDome, visor);

  // Bright happy eyes & rosy cheeks
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
  eyeL.position.set(-0.085, 0.02, 0.215);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
  eyeR.position.set(0.085, 0.02, 0.215);

  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.6 });
  const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), cheekMat);
  cheekL.scale.set(1, 0.65, 0.5);
  cheekL.position.set(-0.14, -0.05, 0.195);
  const cheekR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), cheekMat);
  cheekR.scale.set(1, 0.65, 0.5);
  cheekR.position.set(0.14, -0.05, 0.195);

  // Happy smile arc
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.065, 0.015, 6, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.4 }),
  );
  smile.position.set(0, -0.06, 0.22);
  smile.rotation.z = Math.PI;
  headGroup.add(eyeL, eyeR, cheekL, cheekR, smile);

  bodyGroup.add(headGroup);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    phase: opts.phase,
    baseY: 0,
  };
}

/**
 * Build a wooden garden bench for the little spectators to sit on.
 */
export function buildSpectatorBench(length: number): THREE.Group {
  const bench = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.4 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(length, 0.1, 0.65), woodMat);
  seat.position.y = 0.28;
  seat.castShadow = true;
  seat.receiveShadow = true;
  bench.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(length, 0.34, 0.09), woodMat);
  backrest.position.set(0, 0.55, -0.28);
  backrest.castShadow = true;
  bench.add(backrest);

  const legOffsets = [-length * 0.42, length * 0.42];
  for (const lx of legOffsets) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.52), legMat);
    leg.position.set(lx, 0.04, 0);
    bench.add(leg);
  }
  return bench;
}
