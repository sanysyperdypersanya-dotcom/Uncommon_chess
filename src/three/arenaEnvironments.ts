import * as THREE from 'three';
import type { ArenaBackgroundId, BoardThemeConfig } from '../types/chess';

interface SpectatorRig {
  group: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  phase: number;
  baseY: number;
  baseYaw: number;
}

interface AnimatedFlame {
  mesh: THREE.Mesh;
  light?: THREE.PointLight;
  baseIntensity: number;
  baseScale: number;
  phase: number;
}

interface SoaringBird {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  radius: number;
  height: number;
  speed: number;
  phase: number;
}

interface DriftingCloud {
  group: THREE.Group;
  baseZ: number;
  baseY: number;
  speed: number;
  span: number;
}

interface SwayingBanner {
  pivot: THREE.Group;
  phase: number;
}

interface OrbitingSatellite {
  pivot: THREE.Group;
  body: THREE.Mesh;
  speed: number;
  bobPhase: number;
}

interface ShootingStar {
  mesh: THREE.Mesh;
  active: boolean;
  progress: number;
  duration: number;
  cooldown: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
}

interface ParticleStream {
  points: THREE.Points;
  velocities: Float32Array;
  bounds: { minY: number; maxY: number; minR: number; maxR: number };
  mode: 'rise' | 'drift' | 'swirl';
}

interface SailingShip {
  group: THREE.Group;
  angle: number;
  radius: number;
  speed: number;
  baseY: number;
}

function createMarblePlazaTexture(
  baseHex: string,
  veinHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = veinHex;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 42; i++) {
    ctx.globalAlpha = 0.08 + (i % 4) * 0.04;
    ctx.beginPath();
    let x = (i * 97) % size;
    let y = (i * 53) % size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += ((i + s) % 2 === 0 ? 1 : -1) * (18 + ((i * 7 + s * 13) % 28));
      y += 14 + ((i * 11 + s * 5) % 24);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = anisotropy;
  return tex;
}

function createSkyGradientTexture(
  topHex: string,
  midHex: string,
  horizonHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.45, midHex);
  grad.addColorStop(0.58, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSeaTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b5574';
  ctx.fillRect(0, 0, size, size);

  // Subtle wave ripples (non-glaring calm Aegean tone)
  for (let i = 0; i < 180; i++) {
    const x = (i * 73) % size;
    const y = (i * 41) % size;
    const len = 18 + (i % 5) * 8;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(130, 196, 224, 0.16)' : 'rgba(14, 48, 70, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y - 3, x + len, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = anisotropy;
  return tex;
}

function createGlowSpriteTexture(hexCore: string, hexEdge: string): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, hexCore);
  grad.addColorStop(0.45, hexEdge);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ArenaEnvironmentManager {
  private scene: THREE.Scene;
  private envGroup: THREE.Group;
  private maxAnisotropy: number;
  private currentBgId: ArenaBackgroundId = 'studio';

  private spectators: SpectatorRig[] = [];
  private flames: AnimatedFlame[] = [];
  private orbitRings: THREE.Mesh[] = [];
  private birds: SoaringBird[] = [];
  private clouds: DriftingCloud[] = [];
  private banners: SwayingBanner[] = [];
  private chandeliers: THREE.Group[] = [];
  private satellites: OrbitingSatellite[] = [];
  private shootingStars: ShootingStar[] = [];
  private particleStreams: ParticleStream[] = [];
  private sweepBeams: THREE.Group[] = [];
  private starfield: THREE.Points | null = null;
  private seaTexture: THREE.CanvasTexture | null = null;
  private seaMesh: THREE.Mesh | null = null;
  private ships: SailingShip[] = [];
  private floatingPylons: THREE.Mesh[] = [];

  private cheerTimer = 0;
  private focusTarget = new THREE.Vector3(0, 0.25, 0);

  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];
  private disposableTexs: THREE.Texture[] = [];

  constructor(scene: THREE.Scene, maxAnisotropy: number) {
    this.scene = scene;
    this.maxAnisotropy = maxAnisotropy;
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);
  }

  public triggerSpectatorReaction(targetWorldPos: THREE.Vector3, cheer = false) {
    this.focusTarget.copy(targetWorldPos);
    if (cheer) {
      this.cheerTimer = 1.95;
    }
  }

  public setEnvironment(bgId: ArenaBackgroundId, theme: BoardThemeConfig) {
    this.currentBgId = bgId;
    this.clear();

    if (bgId === 'studio') {
      this.scene.background = new THREE.Color(theme.arenaBg);
      this.scene.fog = new THREE.FogExp2(theme.fogColor, 0.02);
      this.buildStudioPedestal();
      return;
    }

    if (bgId === 'antiquity') {
      this.scene.background = new THREE.Color('#4a769c');
      this.scene.fog = new THREE.FogExp2('#638bab', 0.0082);
      this.buildAntiquityColonnade();
      return;
    }

    if (bgId === 'royal-hall') {
      this.scene.background = new THREE.Color('#1a1215');
      this.scene.fog = new THREE.FogExp2('#1a1215', 0.018);
      this.buildRoyalHall();
      return;
    }

    this.scene.background = new THREE.Color('#070b14');
    this.scene.fog = new THREE.FogExp2('#070b14', 0.01);
    this.buildCosmicObservatory();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMats.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.disposableTexs.push(t);
    return t;
  }

  private createParticleStream(
    count: number,
    colorHex: string,
    size: number,
    bounds: { minY: number; maxY: number; minR: number; maxR: number },
    mode: 'rise' | 'drift' | 'swirl',
    opacity = 0.75,
  ) {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = bounds.minR + Math.random() * (bounds.maxR - bounds.minR);
      const ang = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = bounds.minY + Math.random() * (bounds.maxY - bounds.minY);
      positions[i * 3 + 2] = Math.sin(ang) * r;

      velocities[i * 3] = (Math.random() - 0.5) * 0.45;
      velocities[i * 3 + 1] = mode === 'rise' ? 0.55 + Math.random() * 0.95 : (Math.random() - 0.5) * 0.25;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.45;
    }

    const spriteTex = this.trackTex(createGlowSpriteTexture('#ffffff', colorHex));
    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = this.trackMat(
      new THREE.PointsMaterial({
        map: spriteTex,
        color: colorHex,
        size,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );

    const points = new THREE.Points(geo, mat);
    this.envGroup.add(points);
    this.particleStreams.push({ points, velocities, bounds, mode });
  }

  private buildStudioPedestal() {
    const floorGeo = this.trackGeo(new THREE.CylinderGeometry(18, 18, 0.4, 48));
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x181715,
        roughness: 0.88,
        metalness: 0.08,
        envMapIntensity: 0.2,
      }),
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.36;
    floor.receiveShadow = true;

    const ringGeo = this.trackGeo(new THREE.TorusGeometry(6.65, 0.045, 12, 64));
    const ringMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8a6d3b,
        roughness: 0.35,
        metalness: 0.78,
        envMapIntensity: 0.35,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.14;

    // Rotating tournament halo arcs around the floor
    const arcGeo = this.trackGeo(new THREE.TorusGeometry(7.6, 0.03, 10, 48, Math.PI * 0.42));
    const arcMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x81b64c,
        emissive: 0x3b591e,
        emissiveIntensity: 0.6,
        roughness: 0.35,
        metalness: 0.5,
      }),
    );
    for (let i = 0; i < 3; i++) {
      const arc = new THREE.Mesh(arcGeo, arcMat);
      arc.rotation.x = Math.PI / 2;
      arc.rotation.z = (i * Math.PI * 2) / 3;
      arc.position.y = -0.12;
      this.envGroup.add(arc);
      this.orbitRings.push(arc);
    }

    // Floating illuminated tournament pylons around the arena perimeter
    const pylonGeo = this.trackGeo(new THREE.OctahedronGeometry(0.28, 0));
    const pylonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x81b64c,
        emissive: 0x4d7a24,
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.55,
      }),
    );
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(Math.cos(ang) * 7.8, 0.7, Math.sin(ang) * 7.8);
      this.envGroup.add(pylon);
      this.floatingPylons.push(pylon);
    }

    // 2 Gentle sweeping stage volumetric light cones around outer perimeter
    const beamGeo = this.trackGeo(new THREE.ConeGeometry(2.6, 12, 24, 1, true));
    const beamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xa7f3d0,
        transparent: true,
        opacity: 0.04,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    for (let i = 0; i < 2; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(i === 0 ? -9.5 : 9.5, 9.5, -7.5);
      const cone = new THREE.Mesh(beamGeo, beamMat);
      cone.position.y = -6;
      pivot.add(cone);
      pivot.rotation.z = i === 0 ? -0.35 : 0.35;
      pivot.rotation.x = 0.28;
      this.envGroup.add(pivot);
      this.sweepBeams.push(pivot);
    }

    this.envGroup.add(floor, ring);

    this.createParticleStream(
      85,
      '#d9f99d',
      0.2,
      { minY: 0.1, maxY: 6.5, minR: 5.5, maxR: 12.5 },
      'rise',
      0.5,
    );
  }

  private buildAntiquityColonnade() {
    // 1. Calm Mediterranean Blue Sky Dome (deep azure zenith -> soft misty horizon, never glaring)
    const skyTex = this.trackTex(createSkyGradientTexture('#244f7c', '#4576a3', '#7ea8c7'));
    const skyGeo = this.trackGeo(new THREE.SphereGeometry(72, 32, 20));
    const skyMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.BackSide,
        fog: false,
      }),
    );
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.envGroup.add(skyDome);

    // 2. Distant Animated Aegean Sea surrounding the coastal cliff acropolis
    const seaTex = this.trackTex(createSeaTexture(this.maxAnisotropy));
    this.seaTexture = seaTex;
    const seaGeo = this.trackGeo(new THREE.PlaneGeometry(160, 160, 28, 28));
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: seaTex,
        color: '#256c8e',
        roughness: 0.42,
        metalness: 0.18,
        envMapIntensity: 0.28,
      }),
    );
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.position.y = -2.35;
    sea.receiveShadow = true;
    this.seaMesh = sea;
    this.envGroup.add(sea);

    // Subtle sea foam ring hugging the cliff waterline
    const foamGeo = this.trackGeo(new THREE.RingGeometry(15.2, 16.5, 48));
    foamGeo.rotateX(-Math.PI / 2);
    const foamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#bfe3f2',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );
    const foamRing = new THREE.Mesh(foamGeo, foamMat);
    foamRing.position.y = -2.28;
    this.envGroup.add(foamRing);

    // Distant Aegean island silhouettes on the far sea horizon
    const islandMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#5a6f7d',
        roughness: 0.92,
        metalness: 0,
        envMapIntensity: 0.12,
      }),
    );
    const islandGeo = this.trackGeo(new THREE.ConeGeometry(8.5, 4.2, 9));
    const islandSpots: Array<[number, number, number, number]> = [
      [-32, -38, 1.4, 1.0],
      [28, -42, 1.8, 1.2],
      [-2, -48, 2.2, 1.4],
    ];
    islandSpots.forEach(([ix, iz, sx, sy]) => {
      const isl = new THREE.Mesh(islandGeo, islandMat);
      isl.position.set(ix, -1.6, iz);
      isl.scale.set(sx, sy, 0.85);
      this.envGroup.add(isl);
    });

    // 3. Coastal Acropolis Marble Terrace & Rocky Cliff Base
    const plazaTex = this.trackTex(
      createMarblePlazaTexture('#857d6e', '#595246', this.maxAnisotropy),
    );
    const plazaGeo = this.trackGeo(new THREE.CylinderGeometry(13.8, 15.6, 2.2, 40));
    const plazaMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: plazaTex,
        roughness: 0.9,
        metalness: 0.0,
        envMapIntensity: 0.14,
      }),
    );
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.y = -1.26;
    plaza.receiveShadow = true;
    this.envGroup.add(plaza);

    // Shared Greek stone & foliage materials
    const rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#6b6459', roughness: 0.94, metalness: 0.0, envMapIntensity: 0.1 }),
    );
    const limestoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#8a8274', roughness: 0.88, metalness: 0.0, envMapIntensity: 0.16 }),
    );
    const marbleShaftMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#aba293', roughness: 0.72, metalness: 0.02, envMapIntensity: 0.2 }),
    );
    const marbleTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#9c9384', roughness: 0.78, metalness: 0.02, envMapIntensity: 0.18 }),
    );
    const terracottaMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#8f4c36', roughness: 0.86, metalness: 0.02, envMapIntensity: 0.14 }),
    );
    const cypressMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#2b4a2f', roughness: 0.9, metalness: 0.0, envMapIntensity: 0.12 }),
    );
    const trunkMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#4d3929', roughness: 0.92, metalness: 0.0, envMapIntensity: 0.1 }),
    );
    const bronzeMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#6b4f30', roughness: 0.52, metalness: 0.65, envMapIntensity: 0.35 }),
    );
    const flameMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#ff9d2e' }));

    // 4. Rocky cliff outcrops & boulders ringing the acropolis terrace (keeps front center open)
    const rockGeo = this.trackGeo(new THREE.DodecahedronGeometry(1.15, 1));
    const cliffAngles = [
      -2.7, -2.35, -2.0, -1.7, -1.4, -1.1, -0.8, -0.45, 0.45, 0.8, 1.15, 1.5, 2.0, 2.4, 2.75,
    ];
    cliffAngles.forEach((ang, idx) => {
      const dist = 12.6 + (idx % 3) * 1.1;
      const rx = Math.sin(ang) * dist;
      const rz = -Math.cos(ang) * dist;
      const rock = new THREE.Mesh(rockGeo, idx % 2 === 0 ? rockMat : limestoneMat);
      rock.position.set(rx, -1.15 + (idx % 2) * 0.35, rz);
      rock.rotation.set(idx * 0.7, idx * 1.3, idx * 0.4);
      rock.scale.set(1.2 + (idx % 3) * 0.45, 0.85 + (idx % 2) * 0.5, 1.1 + ((idx + 1) % 3) * 0.35);
      rock.receiveShadow = true;
      rock.castShadow = true;
      this.envGroup.add(rock);
    });

    // Mediterranean Cypress Trees framing the cliff terrace
    const cyConeGeo = this.trackGeo(new THREE.ConeGeometry(0.42, 2.6, 10));
    const cyTrunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 0.8, 8));
    const cypressSpots: Array<[number, number, number]> = [
      [-10.4, -7.5, 1.1],
      [-11.2, -1.2, 0.95],
      [10.6, -6.8, 1.05],
      [11.4, 1.8, 0.9],
      [-7.2, -11.4, 1.15],
      [7.4, -11.2, 1.0],
    ];
    cypressSpots.forEach(([cx, cz, sc]) => {
      const tree = new THREE.Group();
      tree.position.set(cx, -0.18, cz);
      const trunk = new THREE.Mesh(cyTrunkGeo, trunkMat);
      trunk.position.y = 0.4;
      const foliage = new THREE.Mesh(cyConeGeo, cypressMat);
      foliage.position.y = 1.85;
      foliage.castShadow = true;
      tree.add(trunk, foliage);
      tree.scale.setScalar(sc);
      this.envGroup.add(tree);
    });

    // 5. Flanking Stepped Marble Tiers & Ionic Colonnade around Chessboard
    const tierBoxGeo1 = this.trackGeo(new THREE.BoxGeometry(2.6, 0.32, 16.5));
    const tierBoxGeo2 = this.trackGeo(new THREE.BoxGeometry(2.0, 0.64, 16.5));
    for (const side of [-1, 1]) {
      const t1 = new THREE.Mesh(tierBoxGeo1, limestoneMat);
      t1.position.set(side * 6.4, -0.02, 0);
      t1.receiveShadow = true;

      const t2 = new THREE.Mesh(tierBoxGeo2, marbleTrimMat);
      t2.position.set(side * 8.1, 0.14, 0);
      t2.receiveShadow = true;
      this.envGroup.add(t1, t2);
    }

    const rearTier1 = this.trackGeo(new THREE.BoxGeometry(15.2, 0.34, 2.4));
    const rearTier2 = this.trackGeo(new THREE.BoxGeometry(16.8, 0.68, 2.0));
    const r1 = new THREE.Mesh(rearTier1, limestoneMat);
    r1.position.set(0, -0.01, -7.1);
    r1.receiveShadow = true;
    const r2 = new THREE.Mesh(rearTier2, marbleTrimMat);
    r2.position.set(0, 0.16, -8.8);
    r2.receiveShadow = true;
    this.envGroup.add(r1, r2);

    // Shared Ionic column geometries
    const plinthGeo = this.trackGeo(new THREE.BoxGeometry(1.05, 0.28, 1.05));
    const torusBaseGeo = this.trackGeo(new THREE.TorusGeometry(0.36, 0.08, 10, 22));
    const shaftGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.36, 0.0),
          new THREE.Vector2(0.35, 0.8),
          new THREE.Vector2(0.32, 2.2),
          new THREE.Vector2(0.28, 3.6),
          new THREE.Vector2(0.31, 3.72),
          new THREE.Vector2(0.0, 3.72),
        ],
        20,
      ),
    );
    const echinusGeo = this.trackGeo(new THREE.CylinderGeometry(0.46, 0.29, 0.24, 20));
    const abacusGeo = this.trackGeo(new THREE.BoxGeometry(1.04, 0.2, 1.04));
    const voluteGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.96, 14));

    const addColumn = (parent: THREE.Object3D, x: number, y: number, z: number, scale = 1) => {
      const colGroup = new THREE.Group();
      colGroup.position.set(x, y, z);

      const plinth = new THREE.Mesh(plinthGeo, limestoneMat);
      plinth.position.y = 0.14;

      const baseRing = new THREE.Mesh(torusBaseGeo, marbleTrimMat);
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.33;

      const shaft = new THREE.Mesh(shaftGeo, marbleShaftMat);
      shaft.position.y = 0.34;
      shaft.castShadow = true;
      shaft.receiveShadow = true;

      const echinus = new THREE.Mesh(echinusGeo, marbleTrimMat);
      echinus.position.y = 4.18;

      const abacus = new THREE.Mesh(abacusGeo, marbleShaftMat);
      abacus.position.y = 4.4;

      const voluteL = new THREE.Mesh(voluteGeo, marbleTrimMat);
      voluteL.rotation.x = Math.PI / 2;
      voluteL.position.set(-0.34, 4.26, 0);

      const voluteR = new THREE.Mesh(voluteGeo, marbleTrimMat);
      voluteR.rotation.x = Math.PI / 2;
      voluteR.position.set(0.34, 4.26, 0);

      colGroup.add(plinth, baseRing, shaft, echinus, abacus, voluteL, voluteR);
      colGroup.scale.setScalar(scale);
      parent.add(colGroup);
    };

    const flankZs = [-7.8, -4.6, -1.4, 1.8, 5.0];
    for (const side of [-1, 1]) {
      for (const zPos of flankZs) {
        addColumn(this.envGroup, side * 8.2, 0.46, zPos);
      }
      const beamGeo = this.trackGeo(new THREE.BoxGeometry(1.15, 0.56, 14.2));
      const beam = new THREE.Mesh(beamGeo, marbleShaftMat);
      beam.position.set(side * 8.2, 5.24, -1.4);
      beam.castShadow = true;
      this.envGroup.add(beam);
    }

    for (const xPos of [-4.6, -1.6, 1.6, 4.6]) {
      addColumn(this.envGroup, xPos, 0.48, -9.0);
    }
    const rearBeamGeo = this.trackGeo(new THREE.BoxGeometry(17.5, 0.62, 1.15));
    const rearBeam = new THREE.Mesh(rearBeamGeo, marbleShaftMat);
    rearBeam.position.set(0, 5.26, -9.0);
    this.envGroup.add(rearBeam);

    // 6. Two Distant Greek Temples on Coastal Cliffs Overlooking the Sea
    // Left Temple: Parthenon-style pediment sanctuary on distant rocky hill
    const templeA = new THREE.Group();
    templeA.position.set(-14.5, 0.4, -18.5);
    templeA.rotation.y = 0.42;

    const hillGeoA = this.trackGeo(new THREE.CylinderGeometry(5.5, 7.2, 2.8, 12));
    const hillA = new THREE.Mesh(hillGeoA, rockMat);
    hillA.position.y = -1.4;
    templeA.add(hillA);

    const stylobateGeo = this.trackGeo(new THREE.BoxGeometry(7.2, 0.6, 5.2));
    const stylobate = new THREE.Mesh(stylobateGeo, limestoneMat);
    stylobate.position.y = 0.3;
    templeA.add(stylobate);

    for (const cx of [-2.8, -1.0, 1.0, 2.8]) {
      addColumn(templeA, cx, 0.6, 1.9, 0.72);
      addColumn(templeA, cx, 0.6, -1.9, 0.72);
    }
    const cellaGeo = this.trackGeo(new THREE.BoxGeometry(4.4, 2.6, 2.6));
    const cella = new THREE.Mesh(cellaGeo, marbleTrimMat);
    cella.position.y = 1.9;
    templeA.add(cella);

    // Pediment triangular roof (ExtrudeGeometry)
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-3.8, 0);
    pedShape.lineTo(3.8, 0);
    pedShape.lineTo(0, 1.45);
    pedShape.closePath();
    const pedGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(pedShape, { depth: 5.2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06 }),
    );
    pedGeo.center();
    const pedMesh = new THREE.Mesh(pedGeo, terracottaMat);
    pedMesh.position.y = 4.45;
    templeA.add(pedMesh);
    this.envGroup.add(templeA);

    // Right Temple: Circular Greek Tholos Sanctuary overlooking the eastern sea
    const templeB = new THREE.Group();
    templeB.position.set(15.2, 0.15, -16.8);
    const hillGeoB = this.trackGeo(new THREE.CylinderGeometry(4.2, 5.6, 2.5, 12));
    const hillB = new THREE.Mesh(hillGeoB, rockMat);
    hillB.position.y = -1.25;
    templeB.add(hillB);

    const tholosBaseGeo = this.trackGeo(new THREE.CylinderGeometry(3.2, 3.5, 0.55, 24));
    const tholosBase = new THREE.Mesh(tholosBaseGeo, limestoneMat);
    tholosBase.position.y = 0.27;
    templeB.add(tholosBase);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addColumn(templeB, Math.cos(a) * 2.35, 0.55, Math.sin(a) * 2.35, 0.68);
    }
    const tholosRoofGeo = this.trackGeo(new THREE.ConeGeometry(3.45, 1.35, 24));
    const tholosRoof = new THREE.Mesh(tholosRoofGeo, terracottaMat);
    tholosRoof.position.y = 4.25;
    templeB.add(tholosRoof);
    this.envGroup.add(templeB);

    // Fallen ancient column drums / ruins near rocks
    const drumGeo = this.trackGeo(new THREE.CylinderGeometry(0.32, 0.34, 0.85, 16));
    const drum1 = new THREE.Mesh(drumGeo, marbleShaftMat);
    drum1.position.set(-10.8, 0.1, 4.2);
    drum1.rotation.set(Math.PI / 2.2, 0.4, 0.8);
    const drum2 = new THREE.Mesh(drumGeo, marbleTrimMat);
    drum2.position.set(10.6, 0.08, -3.5);
    drum2.rotation.set(Math.PI / 2.1, -0.5, 0.3);
    this.envGroup.add(drum1, drum2);

    // 7. Distant Greek Sailing Ships cruising across the Aegean Sea
    const hullGeo = this.trackGeo(new THREE.BoxGeometry(2.6, 0.55, 0.85));
    const mastGeo = this.trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 2.3, 8));
    const sailGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 1.55, 1.45));
    const hullMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.85 }));
    const sailMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#dcd5c7', roughness: 0.9, envMapIntensity: 0.15 }));

    for (let i = 0; i < 2; i++) {
      const ship = new THREE.Group();
      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.position.y = 0.25;
      const mast = new THREE.Mesh(mastGeo, hullMat);
      mast.position.y = 1.4;
      const sail = new THREE.Mesh(sailGeo, sailMat);
      sail.position.set(0.15, 1.55, 0);
      sail.rotation.y = 0.3;
      ship.add(hull, mast, sail);
      this.envGroup.add(ship);

      this.ships.push({
        group: ship,
        angle: i === 0 ? -0.45 : 0.75,
        radius: 26 + i * 7,
        speed: i === 0 ? 0.032 : -0.025,
        baseY: -2.25,
      });
    }

    // 8. 4 Bronze torch braziers with flickering glow lights
    const standGeo = this.trackGeo(new THREE.CylinderGeometry(0.11, 0.22, 1.05, 12));
    const bowlGeo = this.trackGeo(new THREE.CylinderGeometry(0.32, 0.14, 0.24, 16));
    const flameGeo = this.trackGeo(new THREE.ConeGeometry(0.16, 0.44, 10));

    const brazierSpots: Array<[number, number]> = [
      [-5.6, -5.8],
      [5.6, -5.8],
      [-5.6, 5.4],
      [5.6, 5.4],
    ];
    brazierSpots.forEach(([bx, bz], idx) => {
      const bGroup = new THREE.Group();
      bGroup.position.set(bx, 0.14, bz);
      const stand = new THREE.Mesh(standGeo, bronzeMat);
      stand.position.y = 0.52;
      const bowl = new THREE.Mesh(bowlGeo, bronzeMat);
      bowl.position.y = 1.12;
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.y = 1.38;

      const fireLight = new THREE.PointLight('#ff9a3c', 0.45, 4.5, 2);
      fireLight.position.set(0, 1.65, 0);

      bGroup.add(stand, bowl, flame, fireLight);
      this.envGroup.add(bGroup);
      this.flames.push({ mesh: flame, light: fireLight, baseIntensity: 0.45, baseScale: 1, phase: idx * 1.7 });
    });

    // 9. 23 Composite 3D Spectators watching the game
    const togaColors = ['#d8d0bc', '#a84732', '#b0863b', '#526140', '#633554', '#3f5369'];
    const skinMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#c89b7e', roughness: 0.74, metalness: 0.0, envMapIntensity: 0.15 }),
    );
    const hairMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#2b241f', roughness: 0.88, metalness: 0.0 }),
    );
    const robeGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.24, 0.0),
          new THREE.Vector2(0.21, 0.48),
          new THREE.Vector2(0.19, 0.92),
          new THREE.Vector2(0.14, 1.06),
          new THREE.Vector2(0.0, 1.06),
        ],
        14,
      ),
    );
    const sashGeo = this.trackGeo(new THREE.TorusGeometry(0.19, 0.045, 8, 16));
    const headGeo = this.trackGeo(new THREE.SphereGeometry(0.14, 14, 12));
    const hairGeo = this.trackGeo(
      new THREE.SphereGeometry(0.146, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    );
    const armGeo = this.trackGeo(new THREE.CapsuleGeometry(0.048, 0.34, 4, 8));

    const togaMats = togaColors.map((hex) =>
      this.trackMat(
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82, metalness: 0.0, envMapIntensity: 0.14 }),
      ),
    );

    const addSpectator = (x: number, y: number, z: number, idx: number) => {
      const fig = new THREE.Group();
      fig.position.set(x, y, z);

      const robeMat = togaMats[idx % togaMats.length];
      const sashMat = togaMats[(idx + 2) % togaMats.length];

      const robe = new THREE.Mesh(robeGeo, robeMat);
      robe.castShadow = true;
      robe.receiveShadow = true;

      const sash = new THREE.Mesh(sashGeo, sashMat);
      sash.position.y = 0.88;
      sash.rotation.set(Math.PI * 0.32, 0, 0.35);

      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 1.22;

      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.y = 1.24;
      hair.rotation.x = -0.15;

      const leftArm = new THREE.Mesh(armGeo, robeMat);
      leftArm.position.set(-0.23, 0.84, 0.03);
      leftArm.rotation.z = 0.14;

      const rightArm = new THREE.Mesh(armGeo, robeMat);
      rightArm.position.set(0.23, 0.84, 0.03);
      rightArm.rotation.z = -0.14;

      fig.add(robe, sash, head, hair, leftArm, rightArm);
      fig.lookAt(0, y, 0);

      const scaleVar = 0.92 + (idx % 5) * 0.04;
      fig.scale.setScalar(scaleVar);

      this.envGroup.add(fig);
      this.spectators.push({
        group: fig,
        head,
        leftArm,
        rightArm,
        phase: idx * 0.9,
        baseY: y,
        baseYaw: fig.rotation.y,
      });
    };

    const flankCrowdZs = [-5.4, -3.2, -1.0, 1.2, 3.4];
    let specIdx = 0;
    for (const zPos of flankCrowdZs) {
      addSpectator(-5.95, 0.14, zPos, specIdx++);
      addSpectator(5.95, 0.14, zPos, specIdx++);
    }
    for (const zPos of [-6.0, -3.0, 0.0, 3.0]) {
      addSpectator(-7.25, 0.46, zPos, specIdx++);
      addSpectator(7.25, 0.46, zPos, specIdx++);
    }
    for (const xPos of [-3.6, -1.8, 0.0, 1.8, 3.6]) {
      addSpectator(xPos, 0.16, -6.55, specIdx++);
    }

    // 10. 5 Soaring white seabirds / doves circling above the cliffs & temples
    const birdMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#e6e2d8', roughness: 0.72, metalness: 0.0, envMapIntensity: 0.15 }),
    );
    const birdBodyGeo = this.trackGeo(new THREE.CapsuleGeometry(0.06, 0.24, 4, 8));
    const wingGeo = this.trackGeo(new THREE.BoxGeometry(0.38, 0.025, 0.16));

    for (let i = 0; i < 5; i++) {
      const birdGroup = new THREE.Group();
      const body = new THREE.Mesh(birdBodyGeo, birdMat);
      body.rotation.x = Math.PI / 2;

      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.position.set(-0.2, 0.02, 0);
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.position.set(0.2, 0.02, 0);

      birdGroup.add(body, leftWing, rightWing);
      this.envGroup.add(birdGroup);

      this.birds.push({
        group: birdGroup,
        leftWing,
        rightWing,
        radius: 7.5 + i * 1.4,
        height: 6.2 + (i % 3) * 1.0,
        speed: 0.32 + i * 0.05,
        phase: i * 1.25,
      });
    }

    // 11. 8 Drifting Clouds across the blue sky dome
    const cloudMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#c4d2e0',
        roughness: 0.96,
        metalness: 0,
        transparent: true,
        opacity: 0.78,
        envMapIntensity: 0.12,
      }),
    );
    const puffGeo = this.trackGeo(new THREE.SphereGeometry(1.3, 12, 10));
    for (let i = 0; i < 8; i++) {
      const cGroup = new THREE.Group();
      for (let p = 0; p < 4; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set((p - 1.5) * 1.2, p === 1 || p === 2 ? 0.38 : 0, (p % 2) * 0.35);
        puff.scale.set(1.3, 0.72, 0.95);
        cGroup.add(puff);
      }
      const zPos = -20 - (i % 4) * 5.2;
      const yPos = 7.4 + (i % 3) * 1.8;
      cGroup.position.set(-28 + i * 8, yPos, zPos);
      this.envGroup.add(cGroup);
      this.clouds.push({
        group: cGroup,
        baseZ: zPos,
        baseY: yPos,
        speed: 0.48 + (i % 3) * 0.18,
        span: 34,
      });
    }

    // Torch embers + sunlit golden dust motes
    this.createParticleStream(
      65,
      '#ffb347',
      0.22,
      { minY: 1.2, maxY: 5.8, minR: 5.0, maxR: 8.4 },
      'rise',
      0.78,
    );
    this.createParticleStream(
      55,
      '#fde68a',
      0.16,
      { minY: 0.4, maxY: 6.0, minR: 4.5, maxR: 10.5 },
      'drift',
      0.4,
    );
  }

  private buildRoyalHall() {
    const stoneTex = this.trackTex(
      createMarblePlazaTexture('#2a2526', '#141112', this.maxAnisotropy),
    );
    const floorGeo = this.trackGeo(new THREE.CylinderGeometry(26, 26, 0.4, 48));
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.84, metalness: 0.06, envMapIntensity: 0.2 }),
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.36;
    floor.receiveShadow = true;
    this.envGroup.add(floor);

    const pillarMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#3b3436', roughness: 0.8, metalness: 0.08, envMapIntensity: 0.2 }),
    );
    const bannerMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.88, metalness: 0.02, envMapIntensity: 0.15 }),
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#8f7036', roughness: 0.42, metalness: 0.72, envMapIntensity: 0.4 }),
    );
    const flameMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: '#ff8a1f' }),
    );
    const stainedGlassMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: '#993a32', transparent: true, opacity: 0.42 }),
    );

    const pillarGeo = this.trackGeo(new THREE.BoxGeometry(0.9, 6.2, 0.9));
    const capGeo = this.trackGeo(new THREE.BoxGeometry(1.25, 0.35, 1.25));
    const bannerGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 2.8, 1.1));
    const rodGeo = this.trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 10));
    const sconceGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.06, 0.36, 10));
    const flameGeo = this.trackGeo(new THREE.ConeGeometry(0.12, 0.36, 10));
    const windowGeo = this.trackGeo(new THREE.BoxGeometry(0.1, 4.2, 1.4));

    let bannerIdx = 0;
    for (const side of [-1, 1]) {
      for (const zPos of [-6.5, -2.2, 2.2, 6.5]) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.position.set(side * 7.8, 2.8, zPos);
        p.castShadow = true;
        const cap = new THREE.Mesh(capGeo, pillarMat);
        cap.position.set(side * 7.8, 5.9, zPos);

        const rod = new THREE.Mesh(rodGeo, goldMat);
        rod.rotation.x = Math.PI / 2;
        rod.position.set(side * 7.22, 4.5, zPos);

        const bannerPivot = new THREE.Group();
        bannerPivot.position.set(side * 7.25, 4.5, zPos);
        const banner = new THREE.Mesh(bannerGeo, bannerMat);
        banner.position.y = -1.4;
        bannerPivot.add(banner);
        this.banners.push({ pivot: bannerPivot, phase: bannerIdx * 1.15 });

        const sconce = new THREE.Mesh(sconceGeo, goldMat);
        sconce.position.set(side * 7.28, 2.35, zPos + 0.55);
        const flame = new THREE.Mesh(flameGeo, flameMat);
        flame.position.set(side * 7.28, 2.68, zPos + 0.55);
        this.flames.push({ mesh: flame, baseIntensity: 0.7, baseScale: 1, phase: bannerIdx * 1.9 });

        if (zPos === -2.2 || zPos === 2.2) {
          const light = new THREE.PointLight('#ff8c38', 0.65, 5.0, 2);
          light.position.set(side * 7.1, 2.85, zPos + 0.55);
          this.envGroup.add(light);
          this.flames[this.flames.length - 1].light = light;
        }

        // Tall cathedral stained-glass panels between stone pillars
        if (zPos !== 6.5) {
          const win = new THREE.Mesh(windowGeo, stainedGlassMat);
          win.position.set(side * 9.8, 3.3, zPos + 2.1);
          this.envGroup.add(win);
        }

        bannerIdx++;
        this.envGroup.add(p, cap, rod, bannerPivot, sconce, flame);
      }
    }

    // 2 Gently swaying wrought-iron overhead chandeliers along rear gallery
    const hoopGeo = this.trackGeo(new THREE.TorusGeometry(0.95, 0.05, 8, 24));
    const chainGeo = this.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 6));
    const candleGeo = this.trackGeo(new THREE.ConeGeometry(0.08, 0.24, 8));
    for (const cx of [-4.2, 4.2]) {
      const ch = new THREE.Group();
      ch.position.set(cx, 7.6, -6.2);
      const chain = new THREE.Mesh(chainGeo, goldMat);
      chain.position.y = -1.25;
      const hoop = new THREE.Mesh(hoopGeo, goldMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = -2.5;
      ch.add(chain, hoop);
      for (let c = 0; c < 6; c++) {
        const a = (c / 6) * Math.PI * 2;
        const fl = new THREE.Mesh(candleGeo, flameMat);
        fl.position.set(Math.cos(a) * 0.95, -2.35, Math.sin(a) * 0.95);
        ch.add(fl);
      }
      this.envGroup.add(ch);
      this.chandeliers.push(ch);
    }

    this.createParticleStream(
      95,
      '#fb923c',
      0.22,
      { minY: 0.4, maxY: 6.5, minR: 5.0, maxR: 9.0 },
      'rise',
      0.8,
    );
  }

  private buildCosmicObservatory() {
    const daisGeo = this.trackGeo(new THREE.CylinderGeometry(6.2, 6.8, 0.36, 48));
    const daisMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#141926', roughness: 0.48, metalness: 0.4, envMapIntensity: 0.3 }),
    );
    const dais = new THREE.Mesh(daisGeo, daisMat);
    dais.position.y = -0.34;
    dais.receiveShadow = true;
    this.envGroup.add(dais);

    // Distant ringed planet hanging majestically in deep space
    const planetGroup = new THREE.Group();
    planetGroup.position.set(-18, 8.5, -28);
    const planetGeo = this.trackGeo(new THREE.SphereGeometry(4.2, 24, 20));
    const planetMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#314c78',
        emissive: '#10203b',
        emissiveIntensity: 0.45,
        roughness: 0.75,
        metalness: 0.1,
        envMapIntensity: 0.25,
      }),
    );
    const planet = new THREE.Mesh(planetGeo, planetMat);
    const pRingGeo = this.trackGeo(new THREE.RingGeometry(5.5, 8.2, 48));
    const pRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#60a5fa',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35,
      }),
    );
    const pRing = new THREE.Mesh(pRingGeo, pRingMat);
    pRing.rotation.set(Math.PI * 0.36, 0.22, 0.18);
    planetGroup.add(planet, pRing);
    this.envGroup.add(planetGroup);

    const ringMat1 = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.8,
        envMapIntensity: 0.45,
      }),
    );
    const ringMat2 = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#818cf8',
        emissive: '#4f46e5',
        emissiveIntensity: 0.32,
        roughness: 0.35,
        metalness: 0.75,
        envMapIntensity: 0.45,
      }),
    );

    const r1Geo = this.trackGeo(new THREE.TorusGeometry(7.2, 0.055, 12, 72));
    const r2Geo = this.trackGeo(new THREE.TorusGeometry(8.5, 0.045, 12, 72));
    const r1 = new THREE.Mesh(r1Geo, ringMat1);
    r1.rotation.x = Math.PI / 2 + 0.14;
    r1.position.y = 0.15;

    const r2 = new THREE.Mesh(r2Geo, ringMat2);
    r2.rotation.x = Math.PI / 2 - 0.18;
    r2.rotation.y = 0.35;
    r2.position.y = 0.55;

    this.envGroup.add(r1, r2);
    this.orbitRings.push(r1, r2);

    // 4 Orbiting crystal moons/satellites traveling around the arena
    const satGeo = this.trackGeo(new THREE.OctahedronGeometry(0.28, 1));
    const satRingGeo = this.trackGeo(new THREE.TorusGeometry(0.45, 0.025, 8, 24));
    const satColors = ['#38bdf8', '#a78bfa', '#f472b6', '#34d399'];

    satColors.forEach((hex, idx) => {
      const pivot = new THREE.Group();
      const satMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.48,
          roughness: 0.25,
          metalness: 0.7,
        }),
      );
      const body = new THREE.Mesh(satGeo, satMat);
      const miniRing = new THREE.Mesh(satRingGeo, satMat);
      miniRing.rotation.x = Math.PI * 0.38;
      body.add(miniRing);

      const radius = 7.2 + (idx % 2) * 1.45;
      body.position.set(radius, 0.55 + (idx % 3) * 0.45, 0);
      pivot.rotation.y = (idx * Math.PI) / 2;
      pivot.add(body);
      this.envGroup.add(pivot);

      this.satellites.push({
        pivot,
        body,
        speed: (idx % 2 === 0 ? 1 : -1) * (0.28 + idx * 0.06),
        bobPhase: idx * 1.3,
      });
    });

    // 3 Shooting stars periodically streaking across the distant sky
    const meteorGeo = this.trackGeo(new THREE.CylinderGeometry(0.02, 0.09, 2.2, 8));
    meteorGeo.rotateZ(Math.PI / 2);
    const meteorMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.85 }),
    );
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(meteorGeo, meteorMat);
      m.visible = false;
      this.envGroup.add(m);
      this.shootingStars.push({
        mesh: m,
        active: false,
        progress: 0,
        duration: 0.85,
        cooldown: 1.0 + i * 1.6,
        startPos: new THREE.Vector3(),
        endPos: new THREE.Vector3(),
      });
    }

    // Starfield dome (rotates slowly)
    const count = 650;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 17 + Math.random() * 24;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) - 2;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starsGeo = this.trackGeo(new THREE.BufferGeometry());
    starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starsMat = this.trackMat(
      new THREE.PointsMaterial({ color: '#dbeafe', size: 0.17, sizeAttenuation: true }),
    );
    const stars = new THREE.Points(starsGeo, starsMat);
    this.starfield = stars;
    this.envGroup.add(stars);

    this.createParticleStream(
      90,
      '#38bdf8',
      0.24,
      { minY: -0.4, maxY: 4.5, minR: 6.2, maxR: 10.5 },
      'swirl',
      0.7,
    );
  }

  public update(dt: number, elapsed: number) {
    if (this.cheerTimer > 0) {
      this.cheerTimer = Math.max(0, this.cheerTimer - dt);
    }

    for (let s = 0; s < this.particleStreams.length; s++) {
      const stream = this.particleStreams[s];
      const posAttr = stream.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const count = arr.length / 3;

      for (let i = 0; i < count; i++) {
        const ix = i * 3;
        if (stream.mode === 'rise') {
          arr[ix] += stream.velocities[ix] * dt + Math.sin(elapsed * 1.4 + i) * 0.08 * dt;
          arr[ix + 1] += stream.velocities[ix + 1] * dt;
          arr[ix + 2] += stream.velocities[ix + 2] * dt;
          if (arr[ix + 1] > stream.bounds.maxY) {
            const r = stream.bounds.minR + Math.random() * (stream.bounds.maxR - stream.bounds.minR);
            const ang = Math.random() * Math.PI * 2;
            arr[ix] = Math.cos(ang) * r;
            arr[ix + 1] = stream.bounds.minY;
            arr[ix + 2] = Math.sin(ang) * r;
          }
        } else if (stream.mode === 'swirl') {
          const x = arr[ix];
          const z = arr[ix + 2];
          const rot = dt * 0.22;
          const cos = Math.cos(rot);
          const sin = Math.sin(rot);
          arr[ix] = x * cos - z * sin;
          arr[ix + 2] = x * sin + z * cos;
          arr[ix + 1] += Math.sin(elapsed * 1.8 + i) * 0.18 * dt;
        } else {
          arr[ix] += Math.sin(elapsed * 0.7 + i) * 0.16 * dt;
          arr[ix + 1] += Math.cos(elapsed * 0.9 + i * 0.5) * 0.1 * dt;
          arr[ix + 2] += Math.cos(elapsed * 0.6 + i) * 0.16 * dt;
        }
      }
      posAttr.needsUpdate = true;
    }

    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      const flicker =
        0.86 + Math.sin(elapsed * 12 + f.phase) * 0.16 + Math.cos(elapsed * 19 + f.phase) * 0.1;
      f.mesh.scale.set(0.95 + Math.sin(elapsed * 9 + f.phase) * 0.08, flicker, 1);
      f.mesh.rotation.y = elapsed * 2.5 + f.phase;
      if (f.light) {
        f.light.intensity = f.baseIntensity * (0.85 + Math.sin(elapsed * 14 + f.phase) * 0.2);
      }
    }

    if (this.currentBgId === 'studio') {
      for (let i = 0; i < this.orbitRings.length; i++) {
        this.orbitRings[i].rotation.z += dt * 0.14;
      }
      for (let i = 0; i < this.floatingPylons.length; i++) {
        const py = this.floatingPylons[i];
        py.rotation.y += dt * 0.9;
        py.position.y = 0.75 + Math.sin(elapsed * 2.1 + i * 1.1) * 0.18;
      }
      for (let i = 0; i < this.sweepBeams.length; i++) {
        const sign = i === 0 ? 1 : -1;
        this.sweepBeams[i].rotation.z = sign * (-0.32 + Math.sin(elapsed * 0.55 + i) * 0.18);
        this.sweepBeams[i].rotation.x = 0.28 + Math.cos(elapsed * 0.42 + i) * 0.12;
      }
    }

    if (this.currentBgId === 'antiquity') {
      // Gentle sea texture scroll & subtle surface swell
      if (this.seaTexture) {
        this.seaTexture.offset.x += dt * 0.014;
        this.seaTexture.offset.y += dt * 0.008;
      }
      if (this.seaMesh) {
        this.seaMesh.position.y = -2.35 + Math.sin(elapsed * 0.9) * 0.04;
      }

      // Cruising Greek ships on the distant sea
      for (let i = 0; i < this.ships.length; i++) {
        const sh = this.ships[i];
        sh.angle += sh.speed * dt;
        const sx = Math.sin(sh.angle) * sh.radius;
        const sz = -Math.cos(sh.angle) * sh.radius;
        sh.group.position.set(sx, sh.baseY + Math.sin(elapsed * 1.8 + i) * 0.06, sz);
        sh.group.rotation.y = -sh.angle + (sh.speed > 0 ? 0 : Math.PI);
        sh.group.rotation.z = Math.sin(elapsed * 1.4 + i) * 0.04;
      }

      const isCheering = this.cheerTimer > 0;
      for (let i = 0; i < this.spectators.length; i++) {
        const sp = this.spectators[i];
        const bob = Math.sin(elapsed * 2.4 + sp.phase) * 0.018;
        const jump = isCheering ? Math.abs(Math.sin(elapsed * 9.0 + sp.phase)) * 0.1 : 0;
        sp.group.position.y = sp.baseY + bob + jump;
        sp.group.rotation.z = Math.sin(elapsed * 1.4 + sp.phase) * 0.025;
        sp.head.rotation.y = Math.sin(elapsed * 1.05 + sp.phase) * 0.18;

        if (isCheering) {
          const raise = 1.95 + Math.sin(elapsed * 13 + sp.phase) * 0.38;
          sp.leftArm.rotation.z = THREE.MathUtils.damp(sp.leftArm.rotation.z, raise, 12, dt);
          sp.rightArm.rotation.z = THREE.MathUtils.damp(sp.rightArm.rotation.z, -raise, 12, dt);
        } else {
          const idleArm = 0.14 + Math.sin(elapsed * 1.8 + sp.phase) * 0.05;
          sp.leftArm.rotation.z = THREE.MathUtils.damp(sp.leftArm.rotation.z, idleArm, 8, dt);
          sp.rightArm.rotation.z = THREE.MathUtils.damp(sp.rightArm.rotation.z, -idleArm, 8, dt);
        }
      }

      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        const ang = elapsed * b.speed + b.phase;
        const x = Math.cos(ang) * b.radius;
        const z = Math.sin(ang) * b.radius - 1.2;
        const y = b.height + Math.sin(elapsed * 1.8 + b.phase) * 0.35;
        b.group.position.set(x, y, z);
        b.group.rotation.y = -ang;
        const flap = Math.sin(elapsed * 12 + b.phase) * 0.55;
        b.leftWing.rotation.z = flap;
        b.rightWing.rotation.z = -flap;
      }

      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.group.position.x += c.speed * dt;
        c.group.position.y = c.baseY + Math.sin(elapsed * 0.4 + i) * 0.18;
        if (c.group.position.x > c.span) {
          c.group.position.x = -c.span;
        }
      }
    }

    if (this.currentBgId === 'royal-hall') {
      for (let i = 0; i < this.banners.length; i++) {
        const b = this.banners[i];
        b.pivot.rotation.z = Math.sin(elapsed * 1.7 + b.phase) * 0.065;
        b.pivot.rotation.x = Math.cos(elapsed * 1.2 + b.phase) * 0.03;
      }
      for (let i = 0; i < this.chandeliers.length; i++) {
        const ch = this.chandeliers[i];
        ch.rotation.z = Math.sin(elapsed * 0.9 + i * 2) * 0.035;
      }
    }

    if (this.currentBgId === 'cosmic') {
      for (let i = 0; i < this.orbitRings.length; i++) {
        this.orbitRings[i].rotation.z += dt * (i === 0 ? 0.14 : -0.1);
      }
      if (this.starfield) {
        this.starfield.rotation.y += dt * 0.015;
      }
      for (let i = 0; i < this.satellites.length; i++) {
        const sat = this.satellites[i];
        sat.pivot.rotation.y += sat.speed * dt;
        sat.body.rotation.y += dt * 1.4;
        sat.body.rotation.x += dt * 0.7;
        sat.body.position.y = 0.55 + Math.sin(elapsed * 2 + sat.bobPhase) * 0.32;
      }
      for (let i = 0; i < this.shootingStars.length; i++) {
        const st = this.shootingStars[i];
        if (!st.active) {
          st.cooldown -= dt;
          if (st.cooldown <= 0) {
            st.active = true;
            st.progress = 0;
            st.duration = 0.75 + Math.random() * 0.45;
            const startX = -16 + Math.random() * 14;
            const startY = 8 + Math.random() * 7;
            const startZ = -18 - Math.random() * 8;
            st.startPos.set(startX, startY, startZ);
            st.endPos.set(startX + 14 + Math.random() * 6, startY - 5 - Math.random() * 3, startZ + 4);
            st.mesh.position.copy(st.startPos);
            st.mesh.lookAt(st.endPos);
            st.mesh.rotateY(Math.PI / 2);
            st.mesh.visible = true;
          }
        } else {
          st.progress += dt / st.duration;
          if (st.progress >= 1) {
            st.active = false;
            st.mesh.visible = false;
            st.cooldown = 2.2 + Math.random() * 3.2;
          } else {
            st.mesh.position.lerpVectors(st.startPos, st.endPos, st.progress);
          }
        }
      }
    }
  }

  public clear() {
    while (this.envGroup.children.length > 0) {
      this.envGroup.remove(this.envGroup.children[0]);
    }
    this.spectators = [];
    this.flames = [];
    this.orbitRings = [];
    this.birds = [];
    this.clouds = [];
    this.banners = [];
    this.chandeliers = [];
    this.satellites = [];
    this.shootingStars = [];
    this.particleStreams = [];
    this.sweepBeams = [];
    this.starfield = null;
    this.seaTexture = null;
    this.seaMesh = null;
    this.ships = [];
    this.floatingPylons = [];
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
    for (const t of this.disposableTexs) t.dispose();
    this.disposableGeos = [];
    this.disposableMats = [];
    this.disposableTexs = [];
  }

  public dispose() {
    this.clear();
    this.scene.remove(this.envGroup);
  }
}
