import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ARENA_THEMES, FOOD_ITEMS, LEVELS, SNAKE_SKINS } from './catalog';
import { soundEngine } from './audio';
import {
  buildCoinGroup,
  buildFoodGroup,
  buildMovingObstacleGroup,
  buildSnakeHead,
  buildSpectatorBench,
  buildSpectatorKid,
  buildStaticObstacleGroup,
  createContactShadowTexture,
  createTileSurfaceTexture,
  SpectatorKidRig,
} from './models3d';
import {
  ArenaThemeDef,
  ArenaThemeId,
  CameraPreset,
  Direction,
  FoodDef,
  FoodTypeId,
  GameModeId,
  GridPos,
  LiveHudState,
  MovingObstacleRuntime,
  MovingObstacleSpec,
  SnakeSkinDef,
  SnakeSkinId,
} from './types';

// Pre-allocated math helpers for zero GC inside the animation loop
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();

interface SpawnedFood {
  def: FoodDef;
  pos: GridPos;
  group: THREE.Group;
  inner: THREE.Group;
  ring?: THREE.Mesh;
  expiresAtSec: number | null;
}

interface SpawnedCoin {
  pos: GridPos;
  group: THREE.Group;
  coinMesh: THREE.Group;
  expiresAtSec: number;
}

interface ParticleSlot {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface RunStartConfig {
  mode: GameModeId;
  level: number;
  arena: ArenaThemeId;
  skin: SnakeSkinId;
  highScore: number;
  cameraPreset: CameraPreset;
  speedFactor?: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: LiveHudState) => void;
  onFoodEaten: (food: FoodDef, pointsEarned: number, coinsEarned: number) => void;
  onCoinCollected: (coins: number) => void;
  onGameOver: (hud: LiveHudState) => void;
  onVictory: (hud: LiveHudState) => void;
}

const MAX_SEGMENTS = 420;
const PARTICLE_POOL_SIZE = 96;

export class SnakeEngine3D {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;
  private shadowTex: THREE.CanvasTexture;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private elapsedSec = 0;

  // Lighting
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private headGlowLight: THREE.PointLight;

  // Scene groups
  private arenaGroup = new THREE.Group();
  private obstaclesGroup = new THREE.Group();
  private pickupsGroup = new THREE.Group();
  private decorGroup = new THREE.Group();
  private particleGroup = new THREE.Group();
  private groundPlane: THREE.Mesh;

  // Snake 3D objects
  private currentSkin: SnakeSkinDef = SNAKE_SKINS[0];
  private headRig: ReturnType<typeof buildSnakeHead>;
  private bodyMesh: THREE.InstancedMesh;
  private bodyMat: THREE.MeshPhysicalMaterial;
  private stripeMesh: THREE.InstancedMesh;
  private stripeMat: THREE.MeshStandardMaterial;

  // Particle pool
  private particles: ParticleSlot[] = [];

  // Run state
  private isDemoMode = true;
  private isPaused = false;
  private isEnded = false;
  private mode: GameModeId = 'classic';
  private level = 1;
  private arenaId: ArenaThemeId = 'classic';
  private cameraPreset: CameraPreset = 'angled';
  private gridSize = 16;
  private baseSpeed = 5.4;
  private speedRampPerFood = 0.1;
  private currentSpeed = 5.4;
  private speedFactor = 1.0;
  private targetScore = 80;
  private highScore = 0;

  private score = 0;
  private coinsThisRun = 0;
  private fruitsThisRun = 0;
  private comboCount = 0;
  private lastEatTimeSec = -10;
  private timeRemainingSec: number | null = null;
  private lastTickSecond = -1;
  private energyBoostRemainingSec = 0;

  // Grid snake state
  private currSnake: GridPos[] = [];
  private prevSnake: GridPos[] = [];
  private pendingGrowth = 0;
  private currentDir: Direction = 'RIGHT';
  private dirQueue: Direction[] = [];
  private tickProgress = 0;

  // Obstacles & pickups
  private staticObstacles: GridPos[] = [];
  private staticObstacleSet = new Set<string>();
  private movingObstacles: Array<{
    runtime: MovingObstacleRuntime;
    group: THREE.Group;
    beacon: THREE.Mesh;
  }> = [];

  private primaryFood: SpawnedFood | null = null;
  private bonusFood: SpawnedFood | null = null;
  private coins: SpawnedCoin[] = [];
  private nextCoinSpawnSec = 5;
  private nextBonusSpawnSec = 14;

  // Juice & animations
  private spectatorKids: SpectatorKidRig[] = [];
  private kidsCheerTimerSec = 0;
  private hitstopRemainingSec = 0;
  private shakeIntensity = 0;
  private headEatBounce = 0;
  private blinkTimerSec = 2.5;
  private blinkState = 0;
  private cameraLookPos = new THREE.Vector3(0, 0, 0);
  private cameraCurrPos = new THREE.Vector3(0, 16, 13);
  private deathReason = '';
  private contextLost = false;

  // Touch swipe tracking
  private touchStartX = 0;
  private touchStartY = 0;
  private touchConsumed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);
    this.shadowTex = createContactShadowTexture();

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);

    this.scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const aspect = (container.clientWidth || 1) / (container.clientHeight || 1);
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.2, 220);
    this.camera.position.copy(this.cameraCurrPos);
    this.camera.lookAt(0, 0, 0);

    // Three-point warm/cool lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x86efac, 0x064e3b, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff7ed, 1.85);
    this.keyLight.position.set(10, 22, 12);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 55;
    const d = 15;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.7);
    this.rimLight.position.set(-12, 10, -14);
    this.scene.add(this.rimLight);

    this.headGlowLight = new THREE.PointLight(0x34d399, 1.2, 6, 1.8);
    this.headGlowLight.position.set(0, 1.2, 0);
    this.scene.add(this.headGlowLight);

    // Extended surrounding terrain floor (grounded world, never floating void)
    this.groundPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 220),
      new THREE.MeshStandardMaterial({
        color: 0x0a1714,
        roughness: 0.92,
        metalness: 0.05,
      }),
    );
    this.groundPlane.rotation.x = -Math.PI / 2;
    this.groundPlane.position.y = -0.25;
    this.groundPlane.receiveShadow = true;
    this.scene.add(this.groundPlane);

    this.scene.add(this.arenaGroup);
    this.scene.add(this.decorGroup);
    this.scene.add(this.obstaclesGroup);
    this.scene.add(this.pickupsGroup);
    this.scene.add(this.particleGroup);

    // Snake head + instanced body meshes
    this.headRig = buildSnakeHead(this.currentSkin);
    this.scene.add(this.headRig.headGroup);

    const segGeo = new THREE.SphereGeometry(0.42, 16, 14);
    segGeo.scale(1, 0.85, 1.05);
    this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.15,
      clearcoat: 0.65,
      emissive: new THREE.Color(this.currentSkin.glowHex),
      emissiveIntensity: 0.15,
    });
    this.bodyMesh = new THREE.InstancedMesh(segGeo, this.bodyMat, MAX_SEGMENTS);
    this.bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bodyMesh.castShadow = !this.isSoftwareGl;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.frustumCulled = false;
    this.scene.add(this.bodyMesh);

    const stripeGeo = new THREE.TorusGeometry(0.38, 0.06, 8, 16);
    this.stripeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.4,
      emissive: new THREE.Color(this.currentSkin.glowHex),
      emissiveIntensity: 0.4,
    });
    this.stripeMesh = new THREE.InstancedMesh(stripeGeo, this.stripeMat, MAX_SEGMENTS);
    this.stripeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.stripeMesh.frustumCulled = false;
    this.scene.add(this.stripeMesh);

    // Initialize pooled particles
    const pGeo = new THREE.OctahedronGeometry(0.14, 0);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const pMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.6,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(pGeo, pMat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.6,
      });
    }

    // Bind events
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('blur', this.onWindowBlur);
    canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.onTouchEnd, { passive: true });

    // Start live showcase demo immediately with bright kid-friendly skin
    this.startDemo('classic', 'sunny_kid');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
  };

  private onWindowBlur = (): void => {
    // Keep pause state clean if user switches away mid-run
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.isDemoMode || this.isEnded || this.isPaused) return;
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        e.preventDefault();
        this.queueDirection('UP');
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        this.queueDirection('DOWN');
        break;
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        this.queueDirection('LEFT');
        break;
      case 'ArrowRight':
      case 'KeyD':
        e.preventDefault();
        this.queueDirection('RIGHT');
        break;
    }
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (this.isDemoMode || this.isEnded || this.isPaused) return;
    e.preventDefault();
    if (e.touches.length > 0) {
      this.touchStartX = e.touches[0].clientX;
      this.touchStartY = e.touches[0].clientY;
      this.touchConsumed = false;
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (this.isDemoMode || this.isEnded || this.isPaused) return;
    if (e.touches.length === 0) return;
    e.preventDefault();
    const dx = e.touches[0].clientX - this.touchStartX;
    const dy = e.touches[0].clientY - this.touchStartY;
    const threshold = 16;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    this.touchConsumed = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      this.queueDirection(dy > 0 ? 'DOWN' : 'UP');
    }
    this.touchStartX = e.touches[0].clientX;
    this.touchStartY = e.touches[0].clientY;
  };

  private onTouchEnd = (e: TouchEvent): void => {
    if (this.isDemoMode || this.isEnded || this.isPaused || this.touchConsumed) return;
    if (e.changedTouches.length === 0) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - this.touchStartX;
    const dy = touch.clientY - this.touchStartY;
    const swipeThreshold = 15;

    if (Math.abs(dx) >= swipeThreshold || Math.abs(dy) >= swipeThreshold) {
      if (Math.abs(dx) > Math.abs(dy)) {
        this.queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
      } else {
        this.queueDirection(dy > 0 ? 'DOWN' : 'UP');
      }
      return;
    }

    // Tap-to-Turn: steer toward where the player tapped relative to the snake head
    const rect = this.renderer.domElement.getBoundingClientRect();
    _v3A.copy(this.headRig.headGroup.position).project(this.camera);
    const headScreenX = rect.left + (_v3A.x + 1) * 0.5 * rect.width;
    const headScreenY = rect.top + (-_v3A.y + 1) * 0.5 * rect.height;
    const tapDx = touch.clientX - headScreenX;
    const tapDy = touch.clientY - headScreenY;

    if (Math.hypot(tapDx, tapDy) < 12) return;

    const isHorizontal = this.currentDir === 'LEFT' || this.currentDir === 'RIGHT';
    const primary: Direction =
      Math.abs(tapDx) > Math.abs(tapDy)
        ? tapDx > 0
          ? 'RIGHT'
          : 'LEFT'
        : tapDy > 0
          ? 'DOWN'
          : 'UP';
    const opposite: Record<Direction, Direction> = {
      UP: 'DOWN',
      DOWN: 'UP',
      LEFT: 'RIGHT',
      RIGHT: 'LEFT',
    };

    if (primary !== this.currentDir && primary !== opposite[this.currentDir]) {
      this.queueDirection(primary);
    } else if (isHorizontal) {
      this.queueDirection(tapDy >= 0 ? 'DOWN' : 'UP');
    } else {
      this.queueDirection(tapDx >= 0 ? 'RIGHT' : 'LEFT');
    }
  };

  public queueDirection(dir: Direction): void {
    if (this.isDemoMode || this.isPaused || this.isEnded) return;
    const lastPlanned =
      this.dirQueue.length > 0 ? this.dirQueue[this.dirQueue.length - 1] : this.currentDir;

    if (dir === lastPlanned) return;
    if (
      (dir === 'UP' && lastPlanned === 'DOWN') ||
      (dir === 'DOWN' && lastPlanned === 'UP') ||
      (dir === 'LEFT' && lastPlanned === 'RIGHT') ||
      (dir === 'RIGHT' && lastPlanned === 'LEFT')
    ) {
      return; // Strictly prevent 180-degree self-reversal
    }

    if (this.dirQueue.length < 2) {
      this.dirQueue.push(dir);
      soundEngine.playTurn();
    }
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
  }

  public setSpeedFactor(factor: number): void {
    this.speedFactor = Math.max(0.5, Math.min(2.0, Number(factor.toFixed(2))));
    this.emitHud();
  }

  public setSkin(skinId: SnakeSkinId): void {
    const found = SNAKE_SKINS.find((s) => s.id === skinId) ?? SNAKE_SKINS[0];
    this.currentSkin = found;

    // Rebuild composite snake head for the new skin
    this.scene.remove(this.headRig.headGroup);
    this.disposeObject(this.headRig.headGroup);
    this.headRig = buildSnakeHead(found);
    this.scene.add(this.headRig.headGroup);

    this.bodyMat.emissive.set(found.glowHex);
    this.bodyMat.emissiveIntensity = found.emissiveIntensity;
    this.bodyMat.metalness = found.metalness;
    this.bodyMat.roughness = found.roughness;
    this.bodyMat.clearcoat = found.clearcoat;
    this.bodyMat.flatShading = found.pattern === 'faceted';
    this.bodyMat.needsUpdate = true;

    this.stripeMat.emissive.set(found.glowHex);
    this.stripeMat.emissiveIntensity = found.emissiveIntensity * 1.4;
    this.headGlowLight.color.set(found.glowHex);
  }

  public previewArenaAndSkin(arenaId: ArenaThemeId, skinId: SnakeSkinId): void {
    this.setSkin(skinId);
    if (this.isDemoMode && this.arenaId !== arenaId) {
      this.startDemo(arenaId, skinId);
    }
  }

  public startDemo(arenaId: ArenaThemeId, skinId: SnakeSkinId): void {
    this.isDemoMode = true;
    this.isPaused = false;
    this.isEnded = false;
    this.mode = 'endless';
    this.level = 1;
    this.arenaId = arenaId;
    this.gridSize = 16;
    this.baseSpeed = 5.4;
    this.currentSpeed = 5.4;
    this.speedRampPerFood = 0;
    this.staticObstacles = [];
    this.movingObstacles = [];
    this.setSkin(skinId);
    this.buildArenaEnvironment(ARENA_THEMES[arenaId], this.gridSize);
    this.resetSnakeAndPickups();
  }

  public startRun(config: RunStartConfig): void {
    this.isDemoMode = false;
    this.isPaused = false;
    this.isEnded = false;
    this.mode = config.mode;
    this.level = config.level;
    this.cameraPreset = config.cameraPreset;
    if (config.speedFactor !== undefined) {
      this.speedFactor = Math.max(0.5, Math.min(2.0, config.speedFactor));
    }
    this.highScore = config.highScore;
    this.deathReason = '';

    const levelDef = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, config.level - 1))];

    if (config.mode === 'classic') {
      this.arenaId = levelDef.arena;
      this.gridSize = levelDef.gridSize;
      this.baseSpeed = levelDef.baseSpeed;
      this.speedRampPerFood = levelDef.speedRampPerFood;
      this.targetScore = levelDef.targetScore;
      this.staticObstacles = [...levelDef.staticObstacles];
      this.setupMovingObstacles(levelDef.movingObstacles);
      this.timeRemainingSec = null;
    } else if (config.mode === 'time') {
      this.arenaId = config.arena;
      this.gridSize = 18;
      this.baseSpeed = 6.2;
      this.speedRampPerFood = 0.08;
      this.targetScore = 0;
      this.staticObstacles = [];
      this.setupMovingObstacles([]);
      this.timeRemainingSec = 90;
    } else if (config.mode === 'endless') {
      this.arenaId = config.arena;
      this.gridSize = 18;
      this.baseSpeed = 5.6;
      this.speedRampPerFood = 0.09;
      this.targetScore = 0;
      this.staticObstacles = [];
      this.setupMovingObstacles([]);
      this.timeRemainingSec = null;
    } else if (config.mode === 'obstacle') {
      this.arenaId = config.arena;
      this.gridSize = 18;
      this.baseSpeed = 5.8;
      this.speedRampPerFood = 0.09;
      this.targetScore = 0;
      const half = Math.floor(this.gridSize / 2);
      const obs: GridPos[] = [
        { x: 3, z: 3 },
        { x: 3, z: 4 },
        { x: 14, z: 3 },
        { x: 14, z: 4 },
        { x: 3, z: 14 },
        { x: 3, z: 13 },
        { x: 14, z: 14 },
        { x: 14, z: 13 },
        { x: half - 4, z: half },
        { x: half + 4, z: half },
      ];
      this.staticObstacles = obs;
      this.setupMovingObstacles([
        { id: 'obs_m1', start: { x: 2, z: 5 }, end: { x: 15, z: 5 }, speedCellsPerSec: 1.9 },
        { id: 'obs_m2', start: { x: 2, z: 12 }, end: { x: 15, z: 12 }, speedCellsPerSec: 2.2 },
      ]);
      this.timeRemainingSec = null;
    } else {
      // speed mode
      this.arenaId = config.arena;
      this.gridSize = 18;
      this.baseSpeed = 7.0;
      this.speedRampPerFood = 0.24;
      this.targetScore = 0;
      this.staticObstacles = [];
      this.setupMovingObstacles([]);
      this.timeRemainingSec = null;
    }

    this.currentSpeed = this.baseSpeed;
    this.score = 0;
    this.coinsThisRun = 0;
    this.fruitsThisRun = 0;
    this.comboCount = 0;
    this.energyBoostRemainingSec = 0;
    this.lastTickSecond = -1;
    this.hitstopRemainingSec = 0;
    this.shakeIntensity = 0;

    this.setSkin(config.skin);
    this.buildArenaEnvironment(ARENA_THEMES[this.arenaId], this.gridSize);
    this.resetSnakeAndPickups();
    this.emitHud();
  }

  private setupMovingObstacles(specs: MovingObstacleSpec[]): void {
    this.clearGroup(this.obstaclesGroup);
    this.movingObstacles = [];
    this.staticObstacleSet = new Set(this.staticObstacles.map((o) => `${o.x},${o.z}`));

    const theme = ARENA_THEMES[this.arenaId];
    for (const pos of this.staticObstacles) {
      const mesh = buildStaticObstacleGroup(theme);
      const w = this.gridToWorld(pos.x, pos.z);
      mesh.position.set(w.x, 0, w.z);
      this.obstaclesGroup.add(mesh);
    }

    for (const spec of specs) {
      const { group, beacon } = buildMovingObstacleGroup();
      const startW = this.gridToWorld(spec.start.x, spec.start.z);
      const endW = this.gridToWorld(spec.end.x, spec.end.z);
      group.position.set(startW.x, 0, startW.z);
      this.obstaclesGroup.add(group);

      // Visual patrol rail on the floor so moving hazards are clearly telegraphed
      const dx = endW.x - startW.x;
      const dz = endW.z - startW.z;
      const dist = Math.hypot(dx, dz);
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.16, dist), 0.03, 0.16),
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.38,
        }),
      );
      rail.position.set((startW.x + endW.x) * 0.5, 0.025, (startW.z + endW.z) * 0.5);
      if (Math.abs(dz) > Math.abs(dx)) {
        rail.rotation.y = Math.PI / 2;
      }
      this.obstaclesGroup.add(rail);

      this.movingObstacles.push({
        runtime: {
          id: spec.id,
          start: spec.start,
          end: spec.end,
          speedCellsPerSec: spec.speedCellsPerSec,
          progress: 0,
          dir: 1,
          currentCell: { ...spec.start },
          worldX: startW.x,
          worldZ: startW.z,
        },
        group,
        beacon,
      });
    }
  }

  private buildArenaEnvironment(theme: ArenaThemeDef, gridSize: number): void {
    this.clearGroup(this.arenaGroup);
    this.clearGroup(this.decorGroup);
    this.spectatorKids = [];

    this.scene.background = new THREE.Color(theme.skyHex);
    this.scene.fog = new THREE.FogExp2(theme.fogHex, 0.0105);
    this.hemiLight.color.set(theme.ambientSkyHex);
    this.hemiLight.groundColor.set(theme.ambientGroundHex);
    this.keyLight.color.set(theme.keyLightHex);
    (this.groundPlane.material as THREE.MeshStandardMaterial).color.set(theme.groundHex);

    // 1. Arena foundation slab
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(gridSize + 1.2, 0.4, gridSize + 1.2),
      new THREE.MeshStandardMaterial({
        color: theme.borderHex,
        roughness: 0.75,
        metalness: 0.18,
      }),
    );
    slab.position.y = -0.22;
    slab.receiveShadow = true;
    this.arenaGroup.add(slab);

    // 2. Instanced checkerboard tiles
    const texStyle =
      theme.id === 'neon'
        ? 'circuit'
        : theme.id === 'jungle'
          ? 'stone'
          : theme.id === 'candy'
            ? 'wafer'
            : theme.id === 'space'
              ? 'metal'
              : 'clean';
    const tileTex = createTileSurfaceTexture(this.maxAnisotropy, texStyle);
    const tileGeo = new THREE.BoxGeometry(0.95, 0.08, 0.95);
    const tileMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tileTex,
      roughness: theme.id === 'neon' || theme.id === 'space' ? 0.35 : 0.65,
      metalness: theme.id === 'space' ? 0.45 : theme.id === 'neon' ? 0.25 : 0.06,
    });
    const tileCount = gridSize * gridSize;
    const tileInstanced = new THREE.InstancedMesh(tileGeo, tileMat, tileCount);
    tileInstanced.receiveShadow = true;

    const colA = new THREE.Color(theme.tileAHex);
    const colB = new THREE.Color(theme.tileBHex);
    let idx = 0;
    for (let x = 0; x < gridSize; x++) {
      for (let z = 0; z < gridSize; z++) {
        const w = this.gridToWorld(x, z);
        _dummy.position.set(w.x, -0.02, w.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        tileInstanced.setMatrixAt(idx, _dummy.matrix);
        tileInstanced.setColorAt(idx, (x + z) % 2 === 0 ? colA : colB);
        idx++;
      }
    }
    tileInstanced.instanceMatrix.needsUpdate = true;
    if (tileInstanced.instanceColor) tileInstanced.instanceColor.needsUpdate = true;
    tileInstanced.computeBoundingSphere();
    this.arenaGroup.add(tileInstanced);

    // 3. Raised 4-wall border + glowing rim + 4 corner towers
    const wallMat = new THREE.MeshPhysicalMaterial({
      color: theme.borderHex,
      roughness: 0.45,
      metalness: theme.id === 'space' || theme.id === 'neon' ? 0.65 : 0.15,
      clearcoat: theme.id === 'candy' ? 0.85 : 0.25,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: theme.borderGlowHex,
      emissive: theme.borderGlowHex,
      emissiveIntensity: theme.id === 'neon' || theme.id === 'space' ? 0.95 : 0.4,
      roughness: 0.2,
    });

    const halfExtent = gridSize * 0.5 + 0.35;
    const railLen = gridSize + 0.7;

    const borders: Array<[number, number, number, number]> = [
      [0, -halfExtent, railLen, 0.55],
      [0, halfExtent, railLen, 0.55],
      [-halfExtent, 0, 0.55, railLen],
      [halfExtent, 0, 0.55, railLen],
    ];
    for (const [bx, bz, bw, bd] of borders) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.52, bd), wallMat);
      wall.position.set(bx, 0.22, bz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.arenaGroup.add(wall);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(bw > 1 ? bw - 0.1 : 0.12, 0.08, bd > 1 ? bd - 0.1 : 0.12),
        glowMat,
      );
      trim.position.set(bx, 0.5, bz);
      this.arenaGroup.add(trim);
    }

    const corners: Array<[number, number]> = [
      [-halfExtent, -halfExtent],
      [halfExtent, -halfExtent],
      [-halfExtent, halfExtent],
      [halfExtent, halfExtent],
    ];
    for (const [cx, cz] of corners) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.85), wallMat);
      post.position.set(cx, 0.44, cz);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), glowMat);
      cap.position.set(cx, 1.15, cz);
      this.arenaGroup.add(post, cap);
    }

    // 4. Outer environmental props (perimeter world depth)
    this.buildOuterEnvironmentProps(theme, halfExtent);

    // Rebuild static obstacles if any
    if (this.staticObstacles.length > 0 && !this.isDemoMode) {
      this.setupMovingObstacles(
        this.movingObstacles.map((m) => ({
          id: m.runtime.id,
          start: m.runtime.start,
          end: m.runtime.end,
          speedCellsPerSec: m.runtime.speedCellsPerSec,
        })),
      );
    }
  }

  private buildOuterEnvironmentProps(theme: ArenaThemeDef, arenaRadius: number): void {
    const propCount = 42;
    if (theme.id === 'space') {
      const starCount = 340;
      const pos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = arenaRadius + 4 + Math.random() * 52;
        pos[i * 3] = Math.cos(ang) * r;
        pos[i * 3 + 1] = -2 + Math.random() * 16;
        pos[i * 3 + 2] = Math.sin(ang) * r;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const stars = new THREE.Points(
        geo,
        new THREE.PointsMaterial({ color: 0xc7d2fe, size: 0.25, sizeAttenuation: true }),
      );
      this.decorGroup.add(stars);
    }

    // 1. Multi-layered 3D Trees (trunk + 3 overlapping foliage puffs per tree)
    const isOrganic = theme.id === 'classic' || theme.id === 'jungle';
    const trunkGeo =
      theme.id === 'neon'
        ? new THREE.BoxGeometry(0.6, 3.0, 0.6)
        : theme.id === 'candy'
          ? new THREE.CylinderGeometry(0.18, 0.22, 2.2, 12)
          : new THREE.CylinderGeometry(0.18, 0.38, 2.2, 8);

    const crownGeo =
      theme.id === 'neon'
        ? new THREE.BoxGeometry(1.1, 0.35, 1.1)
        : theme.id === 'space'
          ? new THREE.OctahedronGeometry(0.85, 0)
          : new THREE.DodecahedronGeometry(0.95, 1);

    const trunkMat = new THREE.MeshStandardMaterial({
      color:
        theme.id === 'neon'
          ? 0x1e293b
          : theme.id === 'candy'
            ? 0xfff1f2
            : theme.id === 'space'
              ? 0x334155
              : 0x6b4423,
      roughness: 0.78,
    });

    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: theme.id === 'neon' ? 0x06b6d4 : theme.id === 'space' ? 0x312e81 : 0x0a2e16,
      emissiveIntensity: theme.id === 'neon' ? 0.85 : theme.id === 'space' ? 0.35 : 0.08,
      roughness: isOrganic ? 0.62 : 0.38,
      metalness: theme.id === 'space' ? 0.35 : 0.04,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, propCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, propCount * 3);
    trunks.castShadow = !this.isSoftwareGl;
    crowns.castShadow = !this.isSoftwareGl;
    crowns.receiveShadow = true;

    const paletteOrganic =
      theme.id === 'jungle'
        ? ['#15803d', '#65a30d', '#22c55e', '#4d7c0f', '#16a34a']
        : ['#16a34a', '#22c55e', '#4ade80', '#15803d', '#10b981'];
    const paletteCandy = ['#f472b6', '#fb7185', '#67e8f9', '#fde047', '#c084fc'];
    const paletteNeon = ['#22d3ee', '#a855f7', '#38bdf8', '#f472b6'];
    const paletteSpace = ['#818cf8', '#6366f1', '#38bdf8', '#a855f7'];
    const canopyPalette =
      theme.id === 'candy'
        ? paletteCandy
        : theme.id === 'neon'
          ? paletteNeon
          : theme.id === 'space'
            ? paletteSpace
            : paletteOrganic;

    const isNearBench = (px: number, pz: number): boolean => {
      const backZ = -(arenaRadius + 1.45);
      if (Math.abs(px) < 4.0 && Math.abs(pz - backZ) < 1.15) return true;
      const sideX = arenaRadius + 1.45;
      if (Math.abs(pz) < 3.4 && (Math.abs(px - sideX) < 1.15 || Math.abs(px + sideX) < 1.15)) {
        return true;
      }
      return false;
    };

    for (let i = 0; i < propCount; i++) {
      // Deterministic organic distribution avoiding exact overlap
      const ang = (i / propCount) * Math.PI * 2 + ((i * 37) % 10) * 0.035;
      let ringDist = arenaRadius + 2.75 + (i % 5) * 2.5 + ((i * 13) % 7) * 0.25;
      let px = Math.cos(ang) * ringDist;
      let pz = Math.sin(ang) * ringDist;
      if (isNearBench(px, pz)) {
        ringDist += 2.0;
        px = Math.cos(ang) * ringDist;
        pz = Math.sin(ang) * ringDist;
      }
      const sc = 0.85 + (i % 4) * 0.24;

      _dummy.position.set(px, 0.85 * sc - 0.25, pz);
      _dummy.rotation.set(0, ang, 0);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      trunks.setMatrixAt(i, _dummy.matrix);

      // 3-tier canopy puffs per tree
      const puffs: Array<[number, number, number, number]> = [
        [0, 1.95 * sc, 0, 1.15 * sc],
        [Math.cos(ang + 1.2) * 0.42 * sc, 2.55 * sc, Math.sin(ang + 1.2) * 0.42 * sc, 0.88 * sc],
        [Math.cos(ang - 1.4) * 0.25 * sc, 3.05 * sc, Math.sin(ang - 1.4) * 0.25 * sc, 0.72 * sc],
      ];

      for (let p = 0; p < 3; p++) {
        const [ox, py, oz, pScale] = puffs[p];
        _dummy.position.set(px + ox, py, pz + oz);
        _dummy.rotation.set(p * 0.3, ang + p * 0.9, p * 0.2);
        _dummy.scale.set(pScale, pScale * (theme.id === 'neon' ? 0.7 : 0.92), pScale);
        _dummy.updateMatrix();
        const cIdx = i * 3 + p;
        crowns.setMatrixAt(cIdx, _dummy.matrix);
        _color.set(canopyPalette[(i + p) % canopyPalette.length]);
        crowns.setColorAt(cIdx, _color);
      }
    }

    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.decorGroup.add(trunks, crowns);

    // 2. Rounded Leafy Shrubs / Bushes around the perimeter
    const bushCount = 34;
    const bushGeo = new THREE.DodecahedronGeometry(0.55, 1);
    const bushMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.7,
    });
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    bushes.receiveShadow = true;
    for (let i = 0; i < bushCount; i++) {
      const ang = (i / bushCount) * Math.PI * 2 + 0.19;
      let dist = arenaRadius + 1.75 + (i % 3) * 1.9;
      let bx = Math.cos(ang) * dist;
      let bz = Math.sin(ang) * dist;
      if (isNearBench(bx, bz)) {
        dist += 1.9;
        bx = Math.cos(ang) * dist;
        bz = Math.sin(ang) * dist;
      }
      const sc = 0.75 + (i % 3) * 0.25;
      _dummy.position.set(bx, 0.22 * sc - 0.2, bz);
      _dummy.rotation.set(0, ang * 2, 0);
      _dummy.scale.set(sc * 1.2, sc * 0.8, sc * 1.1);
      _dummy.updateMatrix();
      bushes.setMatrixAt(i, _dummy.matrix);
      _color.set(canopyPalette[i % canopyPalette.length]);
      bushes.setColorAt(i, _color);
    }
    bushes.instanceMatrix.needsUpdate = true;
    if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
    bushes.computeBoundingSphere();
    this.decorGroup.add(bushes);

    // 3. Blooming 3D Wildflowers scattered around the arena border & meadow
    const flowerCount = 140;
    const stemGeo = new THREE.CylinderGeometry(0.025, 0.035, 0.42, 6);
    const leafGeo = new THREE.BoxGeometry(0.22, 0.025, 0.075);
    const petalGeo = new THREE.CylinderGeometry(0.24, 0.06, 0.1, 5);
    const centerGeo = new THREE.SphereGeometry(0.085, 8, 8);

    const stemMat = new THREE.MeshStandardMaterial({
      color: theme.id === 'neon' || theme.id === 'space' ? 0x0e7490 : 0x16a34a,
      roughness: 0.65,
    });
    const flowerLeafMat = new THREE.MeshStandardMaterial({
      color: theme.id === 'neon' || theme.id === 'space' ? 0x06b6d4 : 0x22c55e,
      roughness: 0.55,
    });
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: theme.id === 'neon' || theme.id === 'space' ? 0x38bdf8 : 0x111111,
      emissiveIntensity: theme.id === 'neon' || theme.id === 'space' ? 0.45 : 0.08,
      roughness: 0.35,
    });
    const centerMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });

    const stems = new THREE.InstancedMesh(stemGeo, stemMat, flowerCount);
    const fLeaves = new THREE.InstancedMesh(leafGeo, flowerLeafMat, flowerCount);
    const petals = new THREE.InstancedMesh(petalGeo, petalMat, flowerCount);
    const centers = new THREE.InstancedMesh(centerGeo, centerMat, flowerCount);

    const flowerPalette =
      theme.id === 'neon'
        ? ['#22d3ee', '#f472b6', '#a855f7', '#38bdf8']
        : theme.id === 'space'
          ? ['#818cf8', '#38bdf8', '#c084fc', '#f472b6']
          : ['#f43f5e', '#facc15', '#fb7185', '#a855f7', '#38bdf8', '#ffffff', '#fb923c'];

    for (let i = 0; i < flowerCount; i++) {
      // Cluster flowers nicely along all 4 sides outside the arena border and between trees
      const ang = (i / flowerCount) * Math.PI * 2 + ((i * 29) % 11) * 0.025;
      let dist = arenaRadius + 1.05 + (i % 7) * 1.45 + ((i * 17) % 5) * 0.25;
      let fx = Math.cos(ang) * dist;
      let fz = Math.sin(ang) * dist;
      if (isNearBench(fx, fz)) {
        dist += 1.6;
        fx = Math.cos(ang) * dist;
        fz = Math.sin(ang) * dist;
      }
      const sc = 0.8 + (i % 4) * 0.16;
      const tiltX = ((i % 5) - 2) * 0.06;
      const tiltZ = (((i * 3) % 5) - 2) * 0.06;

      _dummy.position.set(fx, -0.04 * sc, fz);
      _dummy.rotation.set(tiltX, ang, tiltZ);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      stems.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(fx, -0.14, fz);
      _dummy.rotation.set(0.25, ang + 0.6, 0.2);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      fLeaves.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(fx, 0.17 * sc, fz);
      _dummy.rotation.set(tiltX, i * 0.7, tiltZ);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      petals.setMatrixAt(i, _dummy.matrix);
      _color.set(flowerPalette[i % flowerPalette.length]);
      petals.setColorAt(i, _color);

      _dummy.position.set(fx, 0.21 * sc, fz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      centers.setMatrixAt(i, _dummy.matrix);
    }

    stems.instanceMatrix.needsUpdate = true;
    fLeaves.instanceMatrix.needsUpdate = true;
    petals.instanceMatrix.needsUpdate = true;
    centers.instanceMatrix.needsUpdate = true;
    if (petals.instanceColor) petals.instanceColor.needsUpdate = true;
    stems.computeBoundingSphere();
    fLeaves.computeBoundingSphere();
    petals.computeBoundingSphere();
    centers.computeBoundingSphere();
    this.decorGroup.add(stems, fLeaves, petals, centers);

    // 4. Cute little spectator kids seated on garden benches watching the snake happily
    const kidOutfits = [
      { shirt: '#ef4444', pants: '#1d4ed8', skin: '#f5c6a5', cap: '#facc15' },
      { shirt: '#ec4899', pants: '#4338ca', skin: '#e8b490', cap: '#38bdf8' },
      { shirt: '#22c55e', pants: '#1e293b', skin: '#f7d1b4', cap: '#fb923c' },
      { shirt: '#38bdf8', pants: '#334155', skin: '#d99b72', cap: '#f43f5e' },
      { shirt: '#facc15', pants: '#0f766e', skin: '#f5c6a5', cap: '#a855f7' },
      { shirt: '#a855f7', pants: '#1e40af', skin: '#eab38f', cap: '#22c55e' },
    ];

    const benchConfigs: Array<{ x: number; z: number; rotY: number; length: number; slots: number[] }> = [
      { x: 0, z: -(arenaRadius + 1.45), rotY: 0, length: 6.6, slots: [-2.2, -0.75, 0.75, 2.2] },
      { x: -(arenaRadius + 1.45), z: 0, rotY: Math.PI / 2, length: 5.2, slots: [-1.55, 0, 1.55] },
      { x: arenaRadius + 1.45, z: 0, rotY: -Math.PI / 2, length: 5.2, slots: [-1.55, 0, 1.55] },
    ];

    let kidIdx = 0;
    for (const cfg of benchConfigs) {
      const bench = buildSpectatorBench(cfg.length);
      bench.position.set(cfg.x, -0.06, cfg.z);
      bench.rotation.y = cfg.rotY;
      this.decorGroup.add(bench);

      const cosR = Math.cos(cfg.rotY);
      const sinR = Math.sin(cfg.rotY);

      for (const offset of cfg.slots) {
        const outfit = kidOutfits[kidIdx % kidOutfits.length];
        const rig = buildSpectatorKid({
          shirtHex: outfit.shirt,
          pantsHex: outfit.pants,
          skinHex: outfit.skin,
          capHex: outfit.cap,
          phase: kidIdx * 0.95,
        });
        const kx = cfg.x + cosR * offset;
        const kz = cfg.z - sinR * offset;
        rig.root.position.set(kx, -0.06, kz);
        rig.root.rotation.y = cfg.rotY;
        this.decorGroup.add(rig.root);
        this.spectatorKids.push(rig);
        kidIdx++;
      }
    }
  }

  private resetSnakeAndPickups(): void {
    this.clearGroup(this.pickupsGroup);
    this.primaryFood = null;
    this.bonusFood = null;
    this.coins = [];

    const mid = Math.floor(this.gridSize / 2);
    this.currSnake = [
      { x: mid, z: mid },
      { x: mid - 1, z: mid },
      { x: mid - 2, z: mid },
      { x: mid - 3, z: mid },
    ];
    this.prevSnake = this.currSnake.map((p) => ({ ...p }));
    this.pendingGrowth = 0;
    this.currentDir = 'RIGHT';
    this.dirQueue = [];
    this.tickProgress = 0;
    this.nextCoinSpawnSec = this.elapsedSec + 4;
    this.nextBonusSpawnSec = this.elapsedSec + 7;

    this.spawnPrimaryFood();
  }

  private gridToWorld(gx: number, gz: number): { x: number; z: number } {
    const half = (this.gridSize - 1) / 2;
    return { x: gx - half, z: gz - half };
  }

  private isCellOccupied(gx: number, gz: number): boolean {
    if (this.staticObstacleSet.has(`${gx},${gz}`)) return true;
    for (const seg of this.currSnake) {
      if (seg.x === gx && seg.z === gz) return true;
    }
    for (const mob of this.movingObstacles) {
      if (mob.runtime.currentCell.x === gx && mob.runtime.currentCell.z === gz) return true;
      // Avoid spawning inside moving obstacle path
      const minX = Math.min(mob.runtime.start.x, mob.runtime.end.x);
      const maxX = Math.max(mob.runtime.start.x, mob.runtime.end.x);
      const minZ = Math.min(mob.runtime.start.z, mob.runtime.end.z);
      const maxZ = Math.max(mob.runtime.start.z, mob.runtime.end.z);
      if (gx >= minX && gx <= maxX && gz >= minZ && gz <= maxZ) return true;
    }
    if (this.primaryFood && this.primaryFood.pos.x === gx && this.primaryFood.pos.z === gz) {
      return true;
    }
    if (this.bonusFood && this.bonusFood.pos.x === gx && this.bonusFood.pos.z === gz) {
      return true;
    }
    for (const c of this.coins) {
      if (c.pos.x === gx && c.pos.z === gz) return true;
    }
    return false;
  }

  private findFreeCell(): GridPos | null {
    const free: GridPos[] = [];
    for (let x = 0; x < this.gridSize; x++) {
      for (let z = 0; z < this.gridSize; z++) {
        if (!this.isCellOccupied(x, z)) {
          free.push({ x, z });
        }
      }
    }
    if (free.length === 0) return null;
    return free[Math.floor(Math.random() * free.length)];
  }

  private pickWeightedStandardFood(): FoodDef {
    const pool = [
      FOOD_ITEMS.apple,
      FOOD_ITEMS.banana,
      FOOD_ITEMS.strawberry,
      FOOD_ITEMS.orange,
      FOOD_ITEMS.watermelon,
    ];
    const total = pool.reduce((sum, f) => sum + f.spawnWeight, 0);
    let r = Math.random() * total;
    for (const f of pool) {
      r -= f.spawnWeight;
      if (r <= 0) return f;
    }
    return FOOD_ITEMS.apple;
  }

  private spawnPrimaryFood(): void {
    const cell = this.findFreeCell();
    if (!cell) return;
    const def = this.pickWeightedStandardFood();
    const { group, inner, ring } = buildFoodGroup(def.id as FoodTypeId, this.shadowTex);
    const w = this.gridToWorld(cell.x, cell.z);
    group.position.set(w.x, 0, w.z);
    this.pickupsGroup.add(group);
    this.primaryFood = { def, pos: cell, group, inner, ring, expiresAtSec: null };
  }

  private spawnBonusFood(): void {
    if (this.bonusFood || this.isDemoMode) return;
    const cell = this.findFreeCell();
    if (!cell) return;
    const r = Math.random();
    const def =
      r < 0.45
        ? FOOD_ITEMS.mega_bomb
        : r < 0.75
          ? FOOD_ITEMS.golden_apple
          : FOOD_ITEMS.energy_fruit;
    const { group, inner, ring } = buildFoodGroup(def.id as FoodTypeId, this.shadowTex);
    const w = this.gridToWorld(cell.x, cell.z);
    group.position.set(w.x, 0, w.z);
    this.pickupsGroup.add(group);
    this.bonusFood = {
      def,
      pos: cell,
      group,
      inner,
      ring,
      expiresAtSec: this.elapsedSec + (def.durationSec ?? 9),
    };
  }

  private spawnCoin(): void {
    if (this.coins.length >= 2 || this.isDemoMode) return;
    const cell = this.findFreeCell();
    if (!cell) return;
    const { group, coinMesh } = buildCoinGroup(this.shadowTex);
    const w = this.gridToWorld(cell.x, cell.z);
    group.position.set(w.x, 0, w.z);
    this.pickupsGroup.add(group);
    this.coins.push({
      pos: cell,
      group,
      coinMesh,
      expiresAtSec: this.elapsedSec + 14,
    });
  }

  private spawnBurst(wx: number, wz: number, colorHex: string, count = 14): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.28;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 4.5;
      p.vx = Math.cos(ang) * spd;
      p.vy = 2.8 + Math.random() * 3.8;
      p.vz = Math.sin(ang) * spd;
      p.mesh.position.set(wx, 0.45, wz);
      p.mesh.scale.setScalar(1);
      const mat = p.mesh.material as THREE.MeshStandardMaterial;
      mat.color.set(colorHex);
      mat.emissive.set(colorHex);
      p.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private chooseDemoDirection(): Direction {
    const head = this.currSnake[0];
    const target = this.primaryFood ? this.primaryFood.pos : { x: 8, z: 8 };
    const candidates: Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
    const opposite: Record<Direction, Direction> = {
      UP: 'DOWN',
      DOWN: 'UP',
      LEFT: 'RIGHT',
      RIGHT: 'LEFT',
    };

    const valid = candidates.filter((dir) => {
      if (dir === opposite[this.currentDir]) return false;
      const nx = head.x + (dir === 'RIGHT' ? 1 : dir === 'LEFT' ? -1 : 0);
      const nz = head.z + (dir === 'DOWN' ? 1 : dir === 'UP' ? -1 : 0);
      if (nx < 0 || nz < 0 || nx >= this.gridSize || nz >= this.gridSize) return false;
      for (let i = 0; i < this.currSnake.length - 1; i++) {
        if (this.currSnake[i].x === nx && this.currSnake[i].z === nz) return false;
      }
      return true;
    });

    if (valid.length === 0) return this.currentDir;
    valid.sort((a, b) => {
      const ax = head.x + (a === 'RIGHT' ? 1 : a === 'LEFT' ? -1 : 0);
      const az = head.z + (a === 'DOWN' ? 1 : a === 'UP' ? -1 : 0);
      const bx = head.x + (b === 'RIGHT' ? 1 : b === 'LEFT' ? -1 : 0);
      const bz = head.z + (b === 'DOWN' ? 1 : b === 'UP' ? -1 : 0);
      const da = Math.abs(ax - target.x) + Math.abs(az - target.z);
      const db = Math.abs(bx - target.x) + Math.abs(bz - target.z);
      return da - db;
    });
    return valid[0];
  }

  private stepSimulation(): void {
    if (this.isDemoMode) {
      this.currentDir = this.chooseDemoDirection();
    } else if (this.dirQueue.length > 0) {
      this.currentDir = this.dirQueue.shift()!;
    }

    this.prevSnake = this.currSnake.map((p) => ({ ...p }));

    const head = this.currSnake[0];
    const nextHead: GridPos = {
      x: head.x + (this.currentDir === 'RIGHT' ? 1 : this.currentDir === 'LEFT' ? -1 : 0),
      z: head.z + (this.currentDir === 'DOWN' ? 1 : this.currentDir === 'UP' ? -1 : 0),
    };

    // Wall collision
    if (
      nextHead.x < 0 ||
      nextHead.z < 0 ||
      nextHead.x >= this.gridSize ||
      nextHead.z >= this.gridSize
    ) {
      if (this.isDemoMode) {
        this.resetSnakeAndPickups();
        return;
      }
      this.triggerGameOver('Crashed into the arena wall');
      return;
    }

    // Static obstacle collision
    if (this.staticObstacleSet.has(`${nextHead.x},${nextHead.z}`)) {
      this.triggerGameOver('Collided with an arena barrier');
      return;
    }

    // Moving obstacle collision
    for (const mob of this.movingObstacles) {
      if (mob.runtime.currentCell.x === nextHead.x && mob.runtime.currentCell.z === nextHead.z) {
        this.triggerGameOver('Struck by a patrolling hazard');
        return;
      }
    }

    // Self collision (tail tip moves away unless growing)
    const checkLen = this.pendingGrowth > 0 ? this.currSnake.length : this.currSnake.length - 1;
    for (let i = 0; i < checkLen; i++) {
      if (this.currSnake[i].x === nextHead.x && this.currSnake[i].z === nextHead.z) {
        if (this.isDemoMode) {
          this.resetSnakeAndPickups();
          return;
        }
        this.triggerGameOver('Ran into your own tail');
        return;
      }
    }

    // Move snake
    this.currSnake.unshift(nextHead);
    if (this.pendingGrowth > 0) {
      this.pendingGrowth--;
      // Duplicate tail in prevSnake so new tail smoothly emerges
      this.prevSnake.push({ ...this.prevSnake[this.prevSnake.length - 1] });
    } else {
      this.currSnake.pop();
    }

    // Check Primary Food
    if (this.primaryFood && nextHead.x === this.primaryFood.pos.x && nextHead.z === this.primaryFood.pos.z) {
      this.handleFoodPickup(this.primaryFood, false);
    }

    // Check Bonus Food
    if (this.bonusFood && nextHead.x === this.bonusFood.pos.x && nextHead.z === this.bonusFood.pos.z) {
      this.handleFoodPickup(this.bonusFood, true);
    }

    // Check Coins (or magnet pull during energy boost!)
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      const dist = Math.abs(c.pos.x - nextHead.x) + Math.abs(c.pos.z - nextHead.z);
      const magnetRadius = this.energyBoostRemainingSec > 0 ? 2 : 0;
      if (dist <= magnetRadius) {
        this.pickupsGroup.remove(c.group);
        this.disposeObject(c.group);
        this.coins.splice(i, 1);
        const w = this.gridToWorld(c.pos.x, c.pos.z);
        this.spawnBurst(w.x, w.z, '#fbbf24', 12);
        if (!this.isDemoMode) {
          this.coinsThisRun += 10;
          soundEngine.playCoin();
          this.callbacks.onCoinCollected(10);
          this.emitHud();
        }
      }
    }
  }

  private handleFoodPickup(food: SpawnedFood, isBonus: boolean): void {
    const w = this.gridToWorld(food.pos.x, food.pos.z);
    this.spawnBurst(w.x, w.z, food.def.colorHex, isBonus ? 22 : 14);
    this.pickupsGroup.remove(food.group);
    this.disposeObject(food.group);

    if (isBonus) {
      this.bonusFood = null;
    } else {
      this.primaryFood = null;
      this.spawnPrimaryFood();
    }

    this.pendingGrowth += food.def.growth;
    this.headEatBounce = 1.0;
    this.kidsCheerTimerSec = Math.max(
      this.kidsCheerTimerSec,
      food.def.id === 'mega_bomb' ? 2.4 : 1.35,
    );

    if (this.isDemoMode) {
      if (this.currSnake.length > 18) {
        this.currSnake = this.currSnake.slice(0, 8);
        this.prevSnake = this.currSnake.map((p) => ({ ...p }));
      }
      return;
    }

    // Combo tracking
    if (this.elapsedSec - this.lastEatTimeSec <= 3.2) {
      this.comboCount = Math.min(8, this.comboCount + 1);
    } else {
      this.comboCount = 1;
    }
    this.lastEatTimeSec = this.elapsedSec;

    if (food.def.id === 'mega_bomb') {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
      this.spawnBurst(w.x, w.z, '#facc15', 26);
      soundEngine.playBombBonus();
    } else if (food.def.grantsPowerup) {
      this.energyBoostRemainingSec = 8.0;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
      soundEngine.playPowerup();
    } else {
      soundEngine.playEat(this.comboCount, isBonus);
    }

    if (this.mode === 'time' && isBonus && this.timeRemainingSec !== null) {
      this.timeRemainingSec += 3;
    }

    const mult = this.energyBoostRemainingSec > 0 ? 2 : 1;
    const comboBonus = this.comboCount > 1 ? (this.comboCount - 1) * 5 : 0;
    const pointsEarned = (food.def.points + comboBonus) * mult;
    const coinsEarned = food.def.bonusCoins * mult;

    this.score += pointsEarned;
    this.coinsThisRun += coinsEarned;
    this.fruitsThisRun += 1;
    this.currentSpeed = Math.min(16.5, this.currentSpeed + this.speedRampPerFood);

    this.callbacks.onFoodEaten(food.def, pointsEarned, coinsEarned);
    this.emitHud();

    // Check Classic Mode level victory
    if (this.mode === 'classic' && this.targetScore > 0 && this.score >= this.targetScore) {
      this.triggerVictory();
    }
  }

  private triggerVictory(): void {
    if (this.isEnded) return;
    this.isEnded = true;
    soundEngine.playVictory();
    const headW = this.gridToWorld(this.currSnake[0].x, this.currSnake[0].z);
    this.spawnBurst(headW.x, headW.z, '#34d399', 30);
    this.emitHud();
    this.callbacks.onVictory(this.buildHudSnapshot());
  }

  private triggerGameOver(reason: string): void {
    if (this.isEnded) return;
    this.isEnded = true;
    this.deathReason = reason;
    this.hitstopRemainingSec = 0.06;
    this.shakeIntensity = 0.42;
    soundEngine.playGameOver();

    const headW = this.gridToWorld(this.currSnake[0].x, this.currSnake[0].z);
    this.spawnBurst(headW.x, headW.z, '#ef4444', 28);
    this.emitHud();
    this.callbacks.onGameOver(this.buildHudSnapshot());
  }

  private buildHudSnapshot(): LiveHudState {
    return {
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      length: this.currSnake.length,
      coinsThisRun: this.coinsThisRun,
      fruitsThisRun: this.fruitsThisRun,
      level: this.level,
      targetScore: this.targetScore,
      mode: this.mode,
      arena: this.arenaId,
      timeRemainingSec: this.timeRemainingSec !== null ? Math.max(0, Math.ceil(this.timeRemainingSec)) : null,
      energyBoostRemainingSec: Math.max(0, this.energyBoostRemainingSec),
      comboCount: this.comboCount,
      speedMultiplier: Number(((this.currentSpeed * this.speedFactor) / 5.4).toFixed(2)),
      newRecord: this.score > this.highScore && this.score > 0,
      deathReason: this.deathReason || undefined,
    };
  }

  private emitHud(): void {
    if (this.isDemoMode) return;
    this.callbacks.onHudUpdate(this.buildHudSnapshot());
  }

  private updateMovingObstacles(dt: number): void {
    for (const mob of this.movingObstacles) {
      const r = mob.runtime;
      const laneCells = Math.max(1, Math.hypot(r.end.x - r.start.x, r.end.z - r.start.z));
      r.progress += r.dir * (r.speedCellsPerSec / laneCells) * dt;
      if (r.progress >= 1) {
        r.progress = 1;
        r.dir = -1;
      } else if (r.progress <= 0) {
        r.progress = 0;
        r.dir = 1;
      }
      const gx = r.start.x + (r.end.x - r.start.x) * r.progress;
      const gz = r.start.z + (r.end.z - r.start.z) * r.progress;
      r.currentCell.x = Math.round(gx);
      r.currentCell.z = Math.round(gz);
      const w = this.gridToWorld(gx, gz);
      r.worldX = w.x;
      r.worldZ = w.z;
      mob.group.position.set(w.x, 0, w.z);
      mob.beacon.rotation.y += dt * 3.5;

      // Check real-time sweep collision with snake head
      if (!this.isDemoMode && !this.isEnded && this.currSnake.length > 0) {
        const hw = this.gridToWorld(this.currSnake[0].x, this.currSnake[0].z);
        if (Math.hypot(hw.x - w.x, hw.z - w.z) < 0.56) {
          this.triggerGameOver('Struck by a patrolling hazard');
        }
      }
    }
  }

  private updateSnakeVisuals(dt: number): void {
    if (this.currSnake.length === 0) return;

    const alpha = this.isPaused || this.isEnded ? 1 : Math.min(1, this.tickProgress);
    const total = Math.min(MAX_SEGMENTS, this.currSnake.length);
    const skin = this.currentSkin;

    // 1. Position & orient head
    const currH = this.gridToWorld(this.currSnake[0].x, this.currSnake[0].z);
    const prevH = this.gridToWorld(this.prevSnake[0].x, this.prevSnake[0].z);
    const hx = THREE.MathUtils.lerp(prevH.x, currH.x, alpha);
    const hz = THREE.MathUtils.lerp(prevH.z, currH.z, alpha);

    this.headEatBounce = THREE.MathUtils.damp(this.headEatBounce, 0, 12, dt);
    const headScale = 1 + this.headEatBounce * 0.24;

    this.headRig.headGroup.position.set(hx, 0.04, hz);
    this.headRig.headGroup.scale.setScalar(headScale);

    const targetYaw =
      this.currentDir === 'RIGHT'
        ? Math.PI / 2
        : this.currentDir === 'LEFT'
          ? -Math.PI / 2
          : this.currentDir === 'DOWN'
            ? 0
            : Math.PI;

    // Smooth shortest-angle yaw interpolation
    let diff = targetYaw - this.headRig.headGroup.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.headRig.headGroup.rotation.y += diff * Math.min(1, dt * 18);

    // Subtle energy boost aura pulse on crest & glow light
    if (this.energyBoostRemainingSec > 0) {
      this.headGlowLight.intensity = 2.6 + Math.sin(this.elapsedSec * 14) * 0.6;
      this.headGlowLight.color.set('#22d3ee');
    } else {
      this.headGlowLight.intensity = 1.1;
      this.headGlowLight.color.set(skin.glowHex);
    }
    this.headGlowLight.position.set(hx, 1.0, hz);

    // Eye blink & tracking
    this.blinkTimerSec -= dt;
    if (this.blinkTimerSec <= 0) {
      this.blinkState = 1;
      this.blinkTimerSec = 2.4 + Math.random() * 2.5;
    }
    if (this.blinkState > 0) {
      this.blinkState = Math.max(0, this.blinkState - dt * 7);
      const lidScale = Math.sin(this.blinkState * Math.PI);
      this.headRig.leftEyelid.scale.y = 0.05 + lidScale * 0.95;
      this.headRig.rightEyelid.scale.y = 0.05 + lidScale * 0.95;
    }

    // Track pupils subtly toward primary food
    if (this.primaryFood) {
      const fw = this.gridToWorld(this.primaryFood.pos.x, this.primaryFood.pos.z);
      const dx = fw.x - hx;
      const dz = fw.z - hz;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const lookOffset = THREE.MathUtils.clamp(dx / len, -1, 1) * 0.028;
      this.headRig.leftPupil.position.x = lookOffset;
      this.headRig.rightPupil.position.x = lookOffset;
    }

    // Flick forked tongue periodically
    const tongueCycle = (this.elapsedSec * 2.2) % 3.0;
    const tongueOut = tongueCycle < 0.42 ? Math.sin((tongueCycle / 0.42) * Math.PI) : 0;
    this.headRig.tongueGroup.scale.z = 0.1 + tongueOut * 1.1;
    this.headRig.tongueGroup.visible = tongueOut > 0.05;

    // 2. Position & color instanced body segments (from index 1 .. total-1)
    let bodyCount = 0;
    let stripeCount = 0;
    const priCol = _v3A;
    const secCol = _v3B;
    _color.set(skin.primaryHex);
    priCol.set(_color.r, _color.g, _color.b);
    _color.set(skin.secondaryHex);
    secCol.set(_color.r, _color.g, _color.b);

    for (let i = 1; i < total; i++) {
      const curr = this.gridToWorld(this.currSnake[i].x, this.currSnake[i].z);
      const prev = this.gridToWorld(
        (this.prevSnake[i] ?? this.currSnake[i]).x,
        (this.prevSnake[i] ?? this.currSnake[i]).z,
      );
      const sx = THREE.MathUtils.lerp(prev.x, curr.x, alpha);
      const sz = THREE.MathUtils.lerp(prev.z, curr.z, alpha);

      // Taper last few tail segments
      const tailRatio = (total - i) / Math.max(1, total);
      const taper = i > total - 4 ? 0.56 + (total - i) * 0.12 : 1.0;
      const waveY = 0.37 + Math.sin(this.elapsedSec * 6 - i * 0.65) * 0.03;

      // Facing direction toward previous segment
      const ahead = this.gridToWorld(this.currSnake[i - 1].x, this.currSnake[i - 1].z);
      const prevAhead = this.gridToWorld(
        (this.prevSnake[i - 1] ?? this.currSnake[i - 1]).x,
        (this.prevSnake[i - 1] ?? this.currSnake[i - 1]).z,
      );
      const ax = THREE.MathUtils.lerp(prevAhead.x, ahead.x, alpha);
      const az = THREE.MathUtils.lerp(prevAhead.z, ahead.z, alpha);
      const segYaw = Math.atan2(ax - sx, az - sz);

      _dummy.position.set(sx, waveY, sz);
      _dummy.rotation.set(0, segYaw, 0);
      _dummy.scale.setScalar(taper * 0.94);
      _dummy.updateMatrix();
      this.bodyMesh.setMatrixAt(bodyCount, _dummy.matrix);

      // Compute segment color according to skin pattern
      if (skin.pattern === 'rainbow') {
        const hue = ((i * 0.085 - this.elapsedSec * 0.35) % 1 + 1) % 1;
        _color.setHSL(hue, 0.88, 0.56);
      } else if (skin.pattern === 'gradient') {
        const t = 1 - tailRatio;
        _color.setRGB(
          THREE.MathUtils.lerp(priCol.x, secCol.x, t),
          THREE.MathUtils.lerp(priCol.y, secCol.y, t),
          THREE.MathUtils.lerp(priCol.z, secCol.z, t),
        );
      } else if (skin.pattern === 'striped') {
        if (i % 2 === 0) _color.set(skin.primaryHex);
        else _color.set(skin.secondaryHex);
      } else if (skin.pattern === 'neon_trim') {
        _color.set(skin.secondaryHex);
      } else {
        _color.set(i % 2 === 0 ? skin.primaryHex : skin.secondaryHex);
      }
      this.bodyMesh.setColorAt(bodyCount, _color);
      bodyCount++;

      // Accent ring on every 2nd segment (or every segment for Neon/Electric/Diamond)
      if (skin.pattern === 'neon_trim' || i % 2 === 1) {
        _dummy.position.set(sx, waveY, sz);
        _dummy.rotation.set(0, segYaw, 0);
        _dummy.scale.setScalar(taper * 0.95);
        _dummy.updateMatrix();
        this.stripeMesh.setMatrixAt(stripeCount, _dummy.matrix);
        _color.set(skin.pattern === 'neon_trim' ? skin.primaryHex : skin.glowHex);
        this.stripeMesh.setColorAt(stripeCount, _color);
        stripeCount++;
      }
    }

    this.bodyMesh.count = bodyCount;
    this.bodyMesh.instanceMatrix.needsUpdate = true;
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;

    this.stripeMesh.count = stripeCount;
    this.stripeMesh.instanceMatrix.needsUpdate = true;
    if (this.stripeMesh.instanceColor) this.stripeMesh.instanceColor.needsUpdate = true;
  }

  private updatePickupsAndParticles(dt: number): void {
    const animateFood = (f: SpawnedFood | null) => {
      if (!f) return;
      f.inner.position.y = Math.sin(this.elapsedSec * 3.4) * 0.08;
      f.inner.rotation.y += dt * 1.6;
      if (f.ring) {
        f.ring.rotation.z += dt * 2.8;
      }
    };
    animateFood(this.primaryFood);
    animateFood(this.bonusFood);

    // Expire bonus food
    if (this.bonusFood && this.bonusFood.expiresAtSec !== null && this.elapsedSec >= this.bonusFood.expiresAtSec) {
      this.pickupsGroup.remove(this.bonusFood.group);
      this.disposeObject(this.bonusFood.group);
      this.bonusFood = null;
    }

    // Spin & expire coins
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.coinMesh.rotation.y += dt * 3.1;
      c.coinMesh.position.y = 0.42 + Math.sin(this.elapsedSec * 4 + i) * 0.07;
      if (this.elapsedSec >= c.expiresAtSec) {
        this.pickupsGroup.remove(c.group);
        this.disposeObject(c.group);
        this.coins.splice(i, 1);
      }
    }

    // Update particles
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 11.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.06, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
      const remain = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(remain);
    }
  }

  private updateSpectatorKids(dt: number): void {
    if (this.spectatorKids.length === 0) return;
    this.kidsCheerTimerSec = Math.max(0, this.kidsCheerTimerSec - dt);
    const cheer = Math.min(1, this.kidsCheerTimerSec);
    const t = this.elapsedSec;
    const headPos = this.headRig.headGroup.position;

    for (const kid of this.spectatorKids) {
      // Face head smoothly toward snake
      const dx = headPos.x - kid.root.position.x;
      const dz = headPos.z - kid.root.position.z;
      let relYaw = Math.atan2(dx, dz) - kid.root.rotation.y;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      const clampedYaw = THREE.MathUtils.clamp(relYaw, -0.58, 0.58);
      kid.headGroup.rotation.y = THREE.MathUtils.damp(kid.headGroup.rotation.y, clampedYaw, 6, dt);

      if (cheer > 0.05) {
        const bounce = Math.abs(Math.sin(t * 9.5 + kid.phase)) * 0.15 * cheer;
        kid.bodyGroup.position.y = kid.baseY + bounce;
        const wave = Math.sin(t * 14 + kid.phase) * 0.42;
        kid.leftArm.rotation.z = THREE.MathUtils.damp(kid.leftArm.rotation.z, 2.15 + wave * cheer, 12, dt);
        kid.rightArm.rotation.z = THREE.MathUtils.damp(
          kid.rightArm.rotation.z,
          -(2.15 - wave * cheer),
          12,
          dt,
        );
        kid.headGroup.rotation.x = Math.sin(t * 10 + kid.phase) * 0.12 * cheer;
      } else {
        kid.bodyGroup.position.y = kid.baseY + Math.sin(t * 2.5 + kid.phase) * 0.025;
        kid.leftArm.rotation.z = THREE.MathUtils.damp(
          kid.leftArm.rotation.z,
          0.35 + Math.sin(t * 2.5 + kid.phase) * 0.1,
          8,
          dt,
        );
        kid.rightArm.rotation.z = THREE.MathUtils.damp(
          kid.rightArm.rotation.z,
          -0.35 - Math.sin(t * 2.5 + kid.phase) * 0.1,
          8,
          dt,
        );
        kid.headGroup.rotation.x = 0.05 + Math.sin(t * 2.1 + kid.phase) * 0.04;
      }
    }
  }

  private updateCamera(dt: number): void {
    const aspect = (this.container.clientWidth || 1) / (this.container.clientHeight || 1);
    const portraitFactor = aspect < 1 ? Math.min(1.55, 1.05 / Math.max(0.55, aspect)) : 1.0;

    if (this.isDemoMode) {
      const ang = this.elapsedSec * 0.18;
      const dist = (this.gridSize * 0.92 + 5) * portraitFactor;
      const tx = Math.sin(ang) * 4.5;
      const tz = Math.cos(ang) * dist * 0.72;
      const ty = this.gridSize * 0.78 * portraitFactor;
      this.cameraCurrPos.x = THREE.MathUtils.damp(this.cameraCurrPos.x, tx, 4, dt);
      this.cameraCurrPos.y = THREE.MathUtils.damp(this.cameraCurrPos.y, ty, 4, dt);
      this.cameraCurrPos.z = THREE.MathUtils.damp(this.cameraCurrPos.z, tz, 4, dt);
      this.cameraLookPos.set(0, 0, 0);
    } else {
      const headPos = this.headRig.headGroup.position;
      const followX = headPos.x * 0.18;
      const followZ = headPos.z * 0.14;

      const portraitLiftZ = aspect < 1 ? 2.1 : 0;

      if (this.cameraPreset === 'overhead') {
        const ty = (this.gridSize * 1.18 + 3.5) * portraitFactor;
        this.cameraCurrPos.x = THREE.MathUtils.damp(this.cameraCurrPos.x, followX * 0.5, 6, dt);
        this.cameraCurrPos.y = THREE.MathUtils.damp(this.cameraCurrPos.y, ty, 6, dt);
        this.cameraCurrPos.z = THREE.MathUtils.damp(this.cameraCurrPos.z, 3.8 + portraitLiftZ + followZ * 0.5, 6, dt);
        this.cameraLookPos.x = THREE.MathUtils.damp(this.cameraLookPos.x, followX * 0.35, 6, dt);
        this.cameraLookPos.z = THREE.MathUtils.damp(this.cameraLookPos.z, portraitLiftZ + followZ * 0.35, 6, dt);
      } else {
        // Ergonomic angled 3D arcade view: unobstructed arena + rich 3D depth
        const ty = (this.gridSize * 0.9 + 2.5) * portraitFactor;
        const tz = (this.gridSize * 0.74 + 2.0) * portraitFactor + portraitLiftZ;
        this.cameraCurrPos.x = THREE.MathUtils.damp(this.cameraCurrPos.x, followX, 6, dt);
        this.cameraCurrPos.y = THREE.MathUtils.damp(this.cameraCurrPos.y, ty, 6, dt);
        this.cameraCurrPos.z = THREE.MathUtils.damp(this.cameraCurrPos.z, tz + followZ, 6, dt);
        this.cameraLookPos.x = THREE.MathUtils.damp(this.cameraLookPos.x, followX * 0.55, 6, dt);
        this.cameraLookPos.z = THREE.MathUtils.damp(this.cameraLookPos.z, portraitLiftZ + followZ * 0.55, 6, dt);
      }
    }

    // Decaying camera shake
    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.005) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    }

    this.camera.position.set(
      this.cameraCurrPos.x + sx,
      this.cameraCurrPos.y + sy,
      this.cameraCurrPos.z,
    );
    this.camera.lookAt(this.cameraLookPos.x, 0, this.cameraLookPos.z);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);

    if (!this.isPaused && !this.contextLost) {
      if (this.hitstopRemainingSec > 0) {
        this.hitstopRemainingSec -= dt;
      } else {
        this.elapsedSec += dt;

        if (!this.isEnded) {
          // Speed Challenge continuous velocity ramp
          if (!this.isDemoMode && this.mode === 'speed') {
            this.currentSpeed = Math.min(17.5, this.currentSpeed + dt * 0.085);
          }

          // Time Challenge countdown
          if (!this.isDemoMode && this.mode === 'time' && this.timeRemainingSec !== null) {
            this.timeRemainingSec -= dt;
            const sec = Math.max(0, Math.ceil(this.timeRemainingSec));
            if (sec !== this.lastTickSecond) {
              this.lastTickSecond = sec;
              if (sec <= 10 && sec > 0) {
                soundEngine.playTick();
              }
              this.emitHud();
            }
            if (this.timeRemainingSec <= 0) {
              this.timeRemainingSec = 0;
              this.triggerVictory();
            }
          }

          // Energy boost countdown
          if (this.energyBoostRemainingSec > 0) {
            this.energyBoostRemainingSec = Math.max(0, this.energyBoostRemainingSec - dt);
            if (Math.floor(this.energyBoostRemainingSec * 4) !== Math.floor((this.energyBoostRemainingSec + dt) * 4)) {
              this.emitHud();
            }
          }

          // Periodic coins & bonus fruits
          if (!this.isDemoMode) {
            if (this.elapsedSec >= this.nextCoinSpawnSec) {
              this.spawnCoin();
              this.nextCoinSpawnSec = this.elapsedSec + 7 + Math.random() * 5;
            }
            if (this.elapsedSec >= this.nextBonusSpawnSec) {
              this.spawnBonusFood();
              this.nextBonusSpawnSec = this.elapsedSec + 9 + Math.random() * 5;
            }
          }

          // Step grid simulation
          const effectiveSpeed = Math.max(2.0, Math.min(22.0, this.currentSpeed * this.speedFactor));
          this.tickProgress += dt * effectiveSpeed;
          while (this.tickProgress >= 1 && !this.isEnded) {
            this.tickProgress -= 1;
            this.stepSimulation();
          }

          this.updateMovingObstacles(dt);
        }

        this.updateSnakeVisuals(dt);
        this.updatePickupsAndParticles(dt);
        this.updateSpectatorKids(dt);
      }
    }

    this.updateCamera(dt);

    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }

    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } catch {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      this.disposeObject(child);
    }
  }

  private disposeObject(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh || (child as THREE.Points).isPoints) {
        const m = child as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => {
            mat.dispose();
          });
        } else if (m.material) {
          m.material.dispose();
        }
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('blur', this.onWindowBlur);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    canvas.removeEventListener('touchstart', this.onTouchStart);
    canvas.removeEventListener('touchmove', this.onTouchMove);
    canvas.removeEventListener('touchend', this.onTouchEnd);

    this.shadowTex.dispose();
    this.disposeObject(this.scene);
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
