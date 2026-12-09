import * as THREE from 'three';
import { createParticleGlowTexture } from './boardTextures';
import type { BattleVfxConfig } from '../types/chess';

interface ShardParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  maxRadius: number;
}

interface SlashArc {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  spinSpeed: number;
}

interface SparkBurst {
  points: THREE.Points;
  velocities: Float32Array;
  mat: THREE.PointsMaterial;
  age: number;
  maxAge: number;
}

interface FlashLight {
  light: THREE.PointLight;
  age: number;
  maxAge: number;
  peakIntensity: number;
}

interface BlastSphere {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  maxScale: number;
}

const _tmpVec = new THREE.Vector3();

export class BattleVfxManager {
  private group: THREE.Group;
  private shards: ShardParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private slashes: SlashArc[] = [];
  private sparks: SparkBurst[] = [];
  private flashes: FlashLight[] = [];
  private spheres: BlastSphere[] = [];

  private shardGeo: THREE.OctahedronGeometry;
  private torusGeo: THREE.TorusGeometry;
  private slashGeo: THREE.TorusGeometry;
  private sphereGeo: THREE.SphereGeometry;
  private glowTex: THREE.CanvasTexture;
  private boardSurfaceY: number;

  public shakeAmount = 0;

  constructor(scene: THREE.Scene, boardSurfaceY: number) {
    this.group = new THREE.Group();
    this.boardSurfaceY = boardSurfaceY;
    scene.add(this.group);

    this.shardGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.torusGeo = new THREE.TorusGeometry(0.42, 0.045, 10, 36);
    this.slashGeo = new THREE.TorusGeometry(0.65, 0.032, 8, 28, Math.PI * 1.15);
    this.sphereGeo = new THREE.SphereGeometry(0.45, 24, 18);
    this.glowTex = createParticleGlowTexture();
  }

  public triggerCaptureEffect(
    worldPos: THREE.Vector3,
    capturedPieceHex: string,
    vfxStyle: BattleVfxConfig,
    intensityMultiplier = 1.0,
  ) {
    const origin = new THREE.Vector3(worldPos.x, this.boardSurfaceY + 0.38, worldPos.z);

    // 1. Camera shake impulse
    this.shakeAmount = Math.min(0.42, this.shakeAmount + 0.16 * intensityMultiplier);

    // 2. Dynamic point light clash flash
    const light = new THREE.PointLight(vfxStyle.primaryColor, 6.5 * intensityMultiplier, 6.5, 2);
    light.position.copy(origin).setY(this.boardSurfaceY + 0.85);
    this.group.add(light);
    this.flashes.push({
      light,
      age: 0,
      maxAge: 0.42,
      peakIntensity: 6.5 * intensityMultiplier,
    });

    // 3. Expanding shockwave ring on the square
    const ringMat = new THREE.MeshBasicMaterial({
      color: vfxStyle.primaryColor,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.torusGeo, ringMat);
    ring.position.set(worldPos.x, this.boardSurfaceY + 0.04, worldPos.z);
    ring.rotation.x = Math.PI / 2;
    ring.scale.setScalar(0.25);
    this.group.add(ring);
    this.shockwaves.push({
      mesh: ring,
      mat: ringMat,
      age: 0,
      maxAge: 0.55,
      maxRadius: 2.3 * intensityMultiplier,
    });

    // 4. Crossed energy slash arcs
    for (let s = 0; s < 2; s++) {
      const slashMat = new THREE.MeshBasicMaterial({
        color: s === 0 ? vfxStyle.primaryColor : vfxStyle.secondaryColor,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const slash = new THREE.Mesh(this.slashGeo, slashMat);
      slash.position.copy(origin);
      slash.rotation.set(
        s === 0 ? Math.PI * 0.25 : -Math.PI * 0.28,
        Math.random() * Math.PI,
        s === 0 ? 0.4 : -0.4,
      );
      this.group.add(slash);
      this.slashes.push({
        mesh: slash,
        mat: slashMat,
        age: 0,
        maxAge: 0.36,
        spinSpeed: (s === 0 ? 1 : -1) * 14,
      });
    }

    // 5. Physical shattering debris shards
    const shardCount = Math.round(20 * intensityMultiplier);
    const pieceCol = new THREE.Color(capturedPieceHex);
    const glowCol = new THREE.Color(vfxStyle.primaryColor);

    for (let i = 0; i < shardCount; i++) {
      const isEmissive = i % 3 === 0;
      const mat = new THREE.MeshStandardMaterial({
        color: isEmissive ? glowCol : pieceCol,
        emissive: isEmissive ? glowCol : pieceCol,
        emissiveIntensity: isEmissive ? 1.8 : 0.15,
        roughness: 0.35,
        metalness: isEmissive ? 0.2 : 0.45,
      });
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      const angle = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = (2.2 + Math.random() * 3.8) * Math.min(1.4, intensityMultiplier);
      const scale = 0.65 + Math.random() * 0.95;

      mesh.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.28,
        this.boardSurfaceY + 0.18 + Math.random() * 0.55,
        worldPos.z + (Math.random() - 0.5) * 0.28,
      );
      mesh.scale.set(scale, scale * (0.7 + Math.random() * 0.8), scale);
      mesh.castShadow = false;
      this.group.add(mesh);

      this.shards.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          3.2 + Math.random() * 4.5,
          Math.sin(angle) * speed,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
        ),
        age: 0,
        maxAge: 0.75 + Math.random() * 0.45,
        startScale: scale,
      });
    }

    // 6. Spark fountain (Points)
    const sparkCount = Math.round(45 * intensityMultiplier);
    const positions = new Float32Array(sparkCount * 3);
    const velocities = new Float32Array(sparkCount * 3);

    for (let i = 0; i < sparkCount; i++) {
      positions[i * 3] = worldPos.x + (Math.random() - 0.5) * 0.2;
      positions[i * 3 + 1] = this.boardSurfaceY + 0.25 + Math.random() * 0.4;
      positions[i * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.2;

      const a = Math.random() * Math.PI * 2;
      const spd = (1.5 + Math.random() * 4.5) * intensityMultiplier;
      velocities[i * 3] = Math.cos(a) * spd;
      velocities[i * 3 + 1] = 2.5 + Math.random() * 5.2;
      velocities[i * 3 + 2] = Math.sin(a) * spd;
    }

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: vfxStyle.secondaryColor,
      size: 0.26,
      map: this.glowTex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(sparkGeo, sparkMat);
    this.group.add(points);
    this.sparks.push({
      points,
      velocities,
      mat: sparkMat,
      age: 0,
      maxAge: 0.75,
    });
  }

  public triggerAtomicBlast(worldPos: THREE.Vector3, vfxStyle: BattleVfxConfig) {
    this.triggerCaptureEffect(worldPos, '#ff6b00', vfxStyle, 1.85);
    this.shakeAmount = 0.48;

    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xff5500,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sphere = new THREE.Mesh(this.sphereGeo, sphereMat);
    sphere.position.set(worldPos.x, this.boardSurfaceY + 0.35, worldPos.z);
    sphere.scale.setScalar(0.3);
    this.group.add(sphere);
    this.spheres.push({
      mesh: sphere,
      mat: sphereMat,
      age: 0,
      maxAge: 0.55,
      maxScale: 4.2,
    });
  }

  public triggerVictoryBurst(worldPos: THREE.Vector3, colorHex: number) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.torusGeo, ringMat);
    ring.position.set(worldPos.x, this.boardSurfaceY + 0.08, worldPos.z);
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
    this.shockwaves.push({
      mesh: ring,
      mat: ringMat,
      age: 0,
      maxAge: 1.1,
      maxRadius: 4.5,
    });

    const sparkCount = 80;
    const positions = new Float32Array(sparkCount * 3);
    const velocities = new Float32Array(sparkCount * 3);

    for (let i = 0; i < sparkCount; i++) {
      positions[i * 3] = worldPos.x;
      positions[i * 3 + 1] = this.boardSurfaceY + 0.4;
      positions[i * 3 + 2] = worldPos.z;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 4.2;
      velocities[i * 3] = Math.cos(a) * spd;
      velocities[i * 3 + 1] = 4.0 + Math.random() * 6.0;
      velocities[i * 3 + 2] = Math.sin(a) * spd;
    }

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.32,
      map: this.glowTex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(sparkGeo, sparkMat);
    this.group.add(points);
    this.sparks.push({
      points,
      velocities,
      mat: sparkMat,
      age: 0,
      maxAge: 1.35,
    });
  }

  public hasActiveEffects(): boolean {
    return (
      this.shards.length > 0 ||
      this.shockwaves.length > 0 ||
      this.slashes.length > 0 ||
      this.sparks.length > 0 ||
      this.flashes.length > 0 ||
      this.spheres.length > 0 ||
      this.shakeAmount > 0.002
    );
  }

  public update(dt: number) {
    // Decay camera shake
    this.shakeAmount *= Math.exp(-10 * dt);
    if (this.shakeAmount < 0.001) this.shakeAmount = 0;

    // Update shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.group.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.shards.splice(i, 1);
        continue;
      }

      s.vel.y -= 17.5 * dt;
      _tmpVec.copy(s.vel).multiplyScalar(dt);
      s.mesh.position.add(_tmpVec);

      if (s.mesh.position.y < this.boardSurfaceY + 0.06) {
        s.mesh.position.y = this.boardSurfaceY + 0.06;
        s.vel.y = Math.abs(s.vel.y) * 0.42;
        s.vel.x *= 0.72;
        s.vel.z *= 0.72;
      }

      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;

      const t = s.age / s.maxAge;
      const fadeScale = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
      s.mesh.scale.setScalar(Math.max(0.01, s.startScale * fadeScale));
    }

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const r = this.shockwaves[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.group.remove(r.mesh);
        r.mat.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = r.age / r.maxAge;
      const eased = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.25 + eased * r.maxRadius);
      r.mat.opacity = 1 - t;
    }

    // Update slashes
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.age += dt;
      if (sl.age >= sl.maxAge) {
        this.group.remove(sl.mesh);
        sl.mat.dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      const t = sl.age / sl.maxAge;
      sl.mesh.rotation.z += sl.spinSpeed * dt;
      sl.mesh.scale.setScalar(0.6 + t * 1.45);
      sl.mat.opacity = (1 - t) * 0.95;
    }

    // Update sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        this.group.remove(sp.points);
        sp.points.geometry.dispose();
        sp.mat.dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      const posAttr = sp.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const count = arr.length / 3;
      for (let k = 0; k < count; k++) {
        sp.velocities[k * 3 + 1] -= 11.5 * dt;
        arr[k * 3] += sp.velocities[k * 3] * dt;
        arr[k * 3 + 1] += sp.velocities[k * 3 + 1] * dt;
        arr[k * 3 + 2] += sp.velocities[k * 3 + 2] * dt;

        if (arr[k * 3 + 1] < this.boardSurfaceY + 0.03) {
          arr[k * 3 + 1] = this.boardSurfaceY + 0.03;
          sp.velocities[k * 3 + 1] *= -0.35;
        }
      }
      posAttr.needsUpdate = true;
      sp.mat.opacity = Math.max(0, 1 - sp.age / sp.maxAge);
    }

    // Update blast spheres
    for (let i = this.spheres.length - 1; i >= 0; i--) {
      const bs = this.spheres[i];
      bs.age += dt;
      if (bs.age >= bs.maxAge) {
        this.group.remove(bs.mesh);
        bs.mat.dispose();
        this.spheres.splice(i, 1);
        continue;
      }
      const t = bs.age / bs.maxAge;
      const eased = 1 - Math.pow(1 - t, 2);
      bs.mesh.scale.setScalar(0.3 + eased * bs.maxScale);
      bs.mat.opacity = (1 - t) * 0.78;
    }

    // Update flash lights
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i];
      fl.age += dt;
      if (fl.age >= fl.maxAge) {
        this.group.remove(fl.light);
        fl.light.dispose();
        this.flashes.splice(i, 1);
        continue;
      }
      const t = fl.age / fl.maxAge;
      fl.light.intensity = fl.peakIntensity * Math.pow(1 - t, 2);
    }
  }

  public dispose() {
    this.shardGeo.dispose();
    this.torusGeo.dispose();
    this.slashGeo.dispose();
    this.sphereGeo.dispose();
    this.glowTex.dispose();
  }
}
