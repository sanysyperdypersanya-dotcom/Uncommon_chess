import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Color, PieceSymbol } from 'chess.js';
import {
  createContactShadowTexture,
  createCoordinateLabelTexture,
  createFrameTexture,
  createSquareTexture,
} from './boardTextures';
import {
  createChessPieceMesh,
  createPieceMaterialSet,
  type PieceMaterialSet,
} from './pieceFactory';
import { BattleVfxManager } from './battleVfx';
import { ArenaEnvironmentManager } from './arenaEnvironments';
import { FILES_4D, parseSquare4DKey, toSquare4DKey } from '../engine/chess4d';
import type {
  ArenaBackgroundId,
  BattleVfxConfig,
  Board4DSnapshot,
  BoardThemeConfig,
  CameraPresetId,
  Coord4D,
  PieceAnimationStyleId,
  Square4DKey,
} from '../types/chess';

const SQUARE_SIZE_4D = 0.78;
const W_OFFSET_X = 2.65; // W0 at -2.65, W1 at +2.65
const Z_SURFACE_Y: [number, number] = [0.34, 3.12]; // Z0 lower deck, Z1 upper deck
const PIECE_SCALE_4D = 0.74;

interface ChessArena4D3DProps {
  snapshot: Board4DSnapshot;
  selectedSquare: Square4DKey | null;
  legalTargets: { to: Square4DKey; isCapture: boolean }[];
  flipped: boolean;
  theme: BoardThemeConfig;
  vfxStyle: BattleVfxConfig;
  cameraPreset: CameraPresetId;
  pieceAnimStyle: PieceAnimationStyleId;
  arenaBgId: ArenaBackgroundId;
  isFullscreen?: boolean;
  animateMove?: boolean;
  onSquareClick: (sq: Square4DKey) => void;
}

interface PieceEntry4D {
  mesh: THREE.Group;
  shadow: THREE.Mesh;
  type: PieceSymbol;
  color: Color;
  key: Square4DKey;
  coord: Coord4D;
  targetPos: THREE.Vector3;
}

interface ActiveMoveAnimation4D {
  pieceKey: Square4DKey;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  impactPos: THREE.Vector3;
  toZ: number;
  progress: number;
  duration: number;
  isKnight: boolean;
  isCapture: boolean;
  impactTriggered: boolean;
  capturedColorHex?: string;
  animStyle: PieceAnimationStyleId;
}

function coord4DToWorld(c: Coord4D, target = new THREE.Vector3()): THREE.Vector3 {
  const boardCenterX = c.w === 0 ? -W_OFFSET_X : W_OFFSET_X;
  const x = boardCenterX + (c.x - 2) * SQUARE_SIZE_4D;
  const y = Z_SURFACE_Y[c.z];
  const z = (2 - c.y) * SQUARE_SIZE_4D; // y=0 (rank 1) at +Z (White side), y=4 (rank 5) at -Z
  return target.set(x, y, z);
}

function getCameraTargetForPreset4D(preset: CameraPresetId, flipped: boolean): THREE.Vector3 {
  const dir = flipped ? -1 : 1;
  switch (preset) {
    case 'classic-3d':
      return new THREE.Vector3(0, 9.2, 11.8 * dir);
    case 'dynamic-battle':
      return new THREE.Vector3(2.2 * dir, 6.8, 12.2 * dir);
    case 'top-down':
      return new THREE.Vector3(0, 15.2, 2.6 * dir);
    case 'cinematic-low':
      return new THREE.Vector3(-5.2 * dir, 4.8, 11.5 * dir);
  }
}

const _rayMouse = new THREE.Vector2();
const _tmpPos = new THREE.Vector3();
const _shakeOffset = new THREE.Vector3();

export function ChessArena4D3D({
  snapshot,
  selectedSquare,
  legalTargets,
  flipped,
  theme,
  vfxStyle,
  cameraPreset,
  pieceAnimStyle,
  arenaBgId,
  isFullscreen = false,
  animateMove = true,
  onSquareClick,
}: ChessArena4D3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const onSquareClickRef = useRef(onSquareClick);
  onSquareClickRef.current = onSquareClick;

  const propsRef = useRef({
    snapshot,
    selectedSquare,
    legalTargets,
    flipped,
    theme,
    vfxStyle,
    cameraPreset,
    pieceAnimStyle,
    arenaBgId,
    animateMove,
  });
  propsRef.current = {
    snapshot,
    selectedSquare,
    legalTargets,
    flipped,
    theme,
    vfxStyle,
    cameraPreset,
    pieceAnimStyle,
    arenaBgId,
    animateMove,
  };

  const sceneApiRef = useRef<{
    syncBoardFromSnapshot: (snap: Board4DSnapshot, shouldAnimate?: boolean) => void;
    updateHighlights: () => void;
    applyTheme: (t: BoardThemeConfig) => void;
    applyEnvironment: (bgId: ArenaBackgroundId, t: BoardThemeConfig) => void;
    triggerCameraPreset: (preset: CameraPresetId, isFlipped: boolean) => void;
  } | null>(null);

  const prevMoveIdRef = useRef<number>(snapshot.lastMove?.id ?? -1);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.64;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(propsRef.current.theme.arenaBg);
    scene.fog = new THREE.FogExp2(propsRef.current.theme.fogColor, 0.018);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.22;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
    const initCam = getCameraTargetForPreset4D(propsRef.current.cameraPreset, propsRef.current.flipped);
    camera.position.copy(initCam);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.65, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 6.5;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.enablePan = false;
    controls.update();

    let scriptedCameraActive = false;
    const scriptedCameraTarget = initCam.clone();
    controls.addEventListener('start', () => {
      scriptedCameraActive = false;
    });

    // Calm Studio 3-Point Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xdbe4f0, 0x16161a, 0.28);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf1f5f9, 0.66);
    keyLight.position.set(7.5, 14.5, 7.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    const sd = 8.2;
    keyLight.shadow.camera.left = -sd;
    keyLight.shadow.camera.right = sd;
    keyLight.shadow.camera.top = sd;
    keyLight.shadow.camera.bottom = -sd;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 34;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.24);
    rimLight.position.set(-7, 8, -8);
    scene.add(rimLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const envManager = new ArenaEnvironmentManager(scene, maxAnisotropy);
    envManager.setEnvironment(propsRef.current.arenaBgId, propsRef.current.theme);

    // 4 Boards (5x5 each) arranged as 2x2 Tesseract (W0/W1 in X, Z0/Z1 in Y)
    let lightSqTex = createSquareTexture(
      propsRef.current.theme.lightSquare,
      true,
      maxAnisotropy,
      propsRef.current.theme.pattern,
    );
    let darkSqTex = createSquareTexture(
      propsRef.current.theme.darkSquare,
      false,
      maxAnisotropy,
      propsRef.current.theme.pattern,
    );

    const lightSqMat = new THREE.MeshStandardMaterial({
      map: lightSqTex,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.16,
    });
    const darkSqMat = new THREE.MeshStandardMaterial({
      map: darkSqTex,
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.2,
    });

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createFrameTexture(propsRef.current.theme.frameColor, maxAnisotropy),
      roughness: 0.56,
      metalness: 0.1,
      envMapIntensity: 0.4,
    });
    const inlayMat = new THREE.MeshStandardMaterial({
      color: 0x9e7f42,
      roughness: 0.42,
      metalness: 0.72,
      envMapIntensity: 0.55,
    });

    const boardSpan = SQUARE_SIZE_4D * 5; // 3.9
    const frameSpan = boardSpan + 0.56; // 4.46
    const frameGeo = new THREE.BoxGeometry(frameSpan, 0.14, frameSpan);
    const inlayGeo = new THREE.BoxGeometry(boardSpan + 0.08, 0.03, boardSpan + 0.08);
    const squareGeo = new THREE.BoxGeometry(SQUARE_SIZE_4D, 0.035, SQUARE_SIZE_4D);

    const coordPlaneGeo = new THREE.PlaneGeometry(0.32, 0.32);
    const labelBannerGeo = new THREE.PlaneGeometry(1.15, 0.32);
    const coordMatBase = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const clickableSquares: THREE.Object3D[] = [];
    const disposableMeshes: THREE.Material[] = [];

    for (const w of [0, 1]) {
      const cx = w === 0 ? -W_OFFSET_X : W_OFFSET_X;
      for (const z of [0, 1]) {
        const surfY = Z_SURFACE_Y[z];

        const frameMesh = new THREE.Mesh(frameGeo, frameMat);
        frameMesh.position.set(cx, surfY - 0.09, 0);
        frameMesh.receiveShadow = true;
        frameMesh.castShadow = z === 0;
        scene.add(frameMesh);

        const inlayMesh = new THREE.Mesh(inlayGeo, inlayMat);
        inlayMesh.position.set(cx, surfY - 0.025, 0);
        scene.add(inlayMesh);

        // Slice Plaque Label (W0·Z0, etc.)
        const bannerMat = coordMatBase.clone();
        bannerMat.map = createCoordinateLabelTexture(`W${w}·Z${z}`, '#f5e6c8', maxAnisotropy);
        disposableMeshes.push(bannerMat);
        const banner = new THREE.Mesh(labelBannerGeo, bannerMat);
        banner.rotation.x = -Math.PI / 2;
        banner.position.set(cx, surfY - 0.014, frameSpan / 2 - 0.14);
        scene.add(banner);

        for (let y = 0; y < 5; y++) {
          for (let x = 0; x < 5; x++) {
            const key = toSquare4DKey({ x, y, z, w });
            const isLight = (x + y + z + w) % 2 === 1;
            const sqMesh = new THREE.Mesh(squareGeo, isLight ? lightSqMat : darkSqMat);
            const pos = coord4DToWorld({ x, y, z, w }, _tmpPos);
            sqMesh.position.set(pos.x, surfY - 0.018, pos.z);
            sqMesh.receiveShadow = true;
            sqMesh.userData.square4d = key;
            scene.add(sqMesh);
            clickableSquares.push(sqMesh);
          }
        }

        // File & Rank micro-coords on rim
        for (let i = 0; i < 5; i++) {
          const fMat = coordMatBase.clone();
          fMat.map = createCoordinateLabelTexture(FILES_4D[i].toUpperCase(), '#cfc7b8', maxAnisotropy);
          disposableMeshes.push(fMat);
          const fMesh = new THREE.Mesh(coordPlaneGeo, fMat);
          fMesh.rotation.x = -Math.PI / 2;
          fMesh.position.set(cx + (i - 2) * SQUARE_SIZE_4D, surfY - 0.014, boardSpan / 2 + 0.14);
          scene.add(fMesh);

          const rMat = coordMatBase.clone();
          rMat.map = createCoordinateLabelTexture(String(i + 1), '#cfc7b8', maxAnisotropy);
          disposableMeshes.push(rMat);
          const rMesh = new THREE.Mesh(coordPlaneGeo, rMat);
          rMesh.rotation.x = -Math.PI / 2;
          rMesh.position.set(cx - boardSpan / 2 - 0.14, surfY - 0.014, (2 - i) * SQUARE_SIZE_4D);
          scene.add(rMesh);
        }
      }
    }

    // Tesseract frame connectors (Z0 <-> Z1 corner pillars & W0 <-> W1 energy rails)
    const pillarHeight = Z_SURFACE_Y[1] - Z_SURFACE_Y[0] - 0.14;
    const pillarGeo = new THREE.CylinderGeometry(0.032, 0.032, pillarHeight, 12);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.42,
      roughness: 0.35,
      metalness: 0.5,
    });
    const cornerOff = frameSpan / 2 - 0.08;
    for (const w of [0, 1]) {
      const cx = w === 0 ? -W_OFFSET_X : W_OFFSET_X;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pillar = new THREE.Mesh(pillarGeo, pillarMat);
          pillar.position.set(
            cx + sx * cornerOff,
            (Z_SURFACE_Y[0] + Z_SURFACE_Y[1]) * 0.5 - 0.08,
            sz * cornerOff,
          );
          scene.add(pillar);
        }
      }
    }

    const wBridgeLen = W_OFFSET_X * 2 - frameSpan;
    const wBridgeGeo = new THREE.CylinderGeometry(0.025, 0.025, wBridgeLen, 10);
    wBridgeGeo.rotateZ(Math.PI / 2);
    for (const z of [0, 1]) {
      for (const sz of [-1, 1]) {
        const bridge = new THREE.Mesh(wBridgeGeo, pillarMat);
        bridge.position.set(0, Z_SURFACE_Y[z] - 0.08, sz * cornerOff);
        scene.add(bridge);
      }
    }

    // Selection, Last Move, Check, Hover & Legal 4D markers
    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);

    const flatPlaneGeo = new THREE.PlaneGeometry(SQUARE_SIZE_4D * 0.94, SQUARE_SIZE_4D * 0.94);
    const selectOverlayMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const selectOverlay = new THREE.Mesh(flatPlaneGeo, selectOverlayMat);
    selectOverlay.rotation.x = -Math.PI / 2;
    selectOverlay.visible = false;
    overlayGroup.add(selectOverlay);

    const hoverOverlayMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const hoverOverlay = new THREE.Mesh(flatPlaneGeo, hoverOverlayMat);
    hoverOverlay.rotation.x = -Math.PI / 2;
    hoverOverlay.visible = false;
    overlayGroup.add(hoverOverlay);

    const lastMoveMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const lastFromOverlay = new THREE.Mesh(flatPlaneGeo, lastMoveMat);
    lastFromOverlay.rotation.x = -Math.PI / 2;
    lastFromOverlay.visible = false;
    const lastToOverlay = lastFromOverlay.clone();
    overlayGroup.add(lastFromOverlay, lastToOverlay);

    const checkRingGeo = new THREE.RingGeometry(0.24, 0.36, 32);
    const checkRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const checkRing = new THREE.Mesh(checkRingGeo, checkRingMat);
    checkRing.rotation.x = -Math.PI / 2;
    checkRing.visible = false;
    overlayGroup.add(checkRing);

    const quietDotGeo = new THREE.CircleGeometry(0.12, 20);
    const quietDotMat = new THREE.MeshBasicMaterial({
      color: 0x81b64c,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const captureTargetGeo = new THREE.RingGeometry(0.23, 0.34, 24);
    const captureTargetMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hyperRayMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
    });
    const legalMarkersGroup = new THREE.Group();
    const hyperRaysGroup = new THREE.Group();
    overlayGroup.add(legalMarkersGroup, hyperRaysGroup);

    // Pieces & Contact Shadows
    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);

    const pieceMaterials: PieceMaterialSet = createPieceMaterialSet(
      propsRef.current.theme.whitePieceColor,
      propsRef.current.theme.whiteAccentColor,
      propsRef.current.theme.blackPieceColor,
      propsRef.current.theme.blackAccentColor,
    );

    const contactShadowGeo = new THREE.PlaneGeometry(0.72, 0.72);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    });

    const activePieces = new Map<Square4DKey, PieceEntry4D>();
    let activeAnim: ActiveMoveAnimation4D | null = null;
    const vfxZ0 = new BattleVfxManager(scene, Z_SURFACE_Y[0]);
    const vfxZ1 = new BattleVfxManager(scene, Z_SURFACE_Y[1]);

    const removePieceAt = (key: Square4DKey) => {
      const entry = activePieces.get(key);
      if (!entry) return;
      piecesGroup.remove(entry.mesh);
      piecesGroup.remove(entry.shadow);
      activePieces.delete(key);
    };

    const spawnPieceAt = (key: Square4DKey, coord: Coord4D, type: PieceSymbol, color: Color) => {
      removePieceAt(key);
      const mesh = createChessPieceMesh(type, color, pieceMaterials);
      mesh.scale.setScalar(PIECE_SCALE_4D);
      const pos = coord4DToWorld(coord);
      mesh.position.copy(pos);

      const shadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(pos.x, pos.y + 0.002, pos.z);

      piecesGroup.add(shadow, mesh);
      activePieces.set(key, {
        mesh,
        shadow,
        type,
        color,
        key,
        coord,
        targetPos: pos.clone(),
      });
    };

    const reconcileWithSnapshot = (snap: Board4DSnapshot, skipKeys: Set<Square4DKey> = new Set()) => {
      const desired = new Map<Square4DKey, (typeof snap.pieces)[number]>();
      for (const p of snap.pieces) desired.set(p.key, p);

      for (const key of Array.from(activePieces.keys())) {
        if (skipKeys.has(key)) continue;
        const want = desired.get(key);
        const have = activePieces.get(key)!;
        if (!want || want.type !== have.type || want.color !== have.color) {
          removePieceAt(key);
        } else {
          have.mesh.rotation.set(0, 0, 0);
          have.targetPos.copy(coord4DToWorld(want.coord));
          have.mesh.position.set(have.targetPos.x, have.targetPos.y, have.targetPos.z);
          have.shadow.position.set(have.targetPos.x, have.targetPos.y + 0.002, have.targetPos.z);
        }
      }

      for (const [key, want] of desired.entries()) {
        if (skipKeys.has(key)) continue;
        if (!activePieces.has(key)) {
          spawnPieceAt(key, want.coord, want.type, want.color);
        }
      }
    };

    const syncBoardFromSnapshot = (snap: Board4DSnapshot, shouldAnimate = true) => {
      if (activeAnim) {
        const prevAttacker = activePieces.get(activeAnim.pieceKey);
        const orphanVictim = prevAttacker?.mesh.userData.pendingVictim as PieceEntry4D | undefined;
        if (prevAttacker && orphanVictim) {
          piecesGroup.remove(orphanVictim.mesh);
          piecesGroup.remove(orphanVictim.shadow);
          delete prevAttacker.mesh.userData.pendingVictim;
        }
        activeAnim = null;
      }

      const moveEvt = snap.lastMove;
      if (!moveEvt) {
        prevMoveIdRef.current = -1;
        reconcileWithSnapshot(snap);
        return;
      }
      if (!shouldAnimate) {
        prevMoveIdRef.current = moveEvt.id;
        reconcileWithSnapshot(snap);
        return;
      }
      if (moveEvt.id === prevMoveIdRef.current) {
        reconcileWithSnapshot(snap);
        return;
      }
      prevMoveIdRef.current = moveEvt.id;

      const movingPiece = activePieces.get(moveEvt.from);
      if (!movingPiece) {
        reconcileWithSnapshot(snap);
        return;
      }

      if (moveEvt.isPromotion && moveEvt.promotionPiece) {
        const prevPos = movingPiece.mesh.position.clone();
        spawnPieceAt(moveEvt.from, moveEvt.fromCoord, moveEvt.promotionPiece, moveEvt.color);
        const upgraded = activePieces.get(moveEvt.from)!;
        upgraded.mesh.position.copy(prevPos);
      }

      const attacker = activePieces.get(moveEvt.from)!;
      activePieces.delete(moveEvt.from);

      const capturedEntry = moveEvt.captured ? activePieces.get(moveEvt.to) : undefined;
      if (capturedEntry) {
        activePieces.delete(moveEvt.to);
      }

      attacker.key = moveEvt.to;
      attacker.coord = moveEvt.toCoord;
      const toPos = coord4DToWorld(moveEvt.toCoord);
      attacker.targetPos.copy(toPos);
      activePieces.set(moveEvt.to, attacker);

      if (capturedEntry) {
        attacker.mesh.userData.pendingVictim = capturedEntry;
      }

      const skip = new Set<Square4DKey>([moveEvt.to]);
      reconcileWithSnapshot(snap, skip);

      const capturedColorHex =
        moveEvt.capturedColor === 'w'
          ? propsRef.current.theme.whitePieceColor
          : propsRef.current.theme.blackPieceColor;

      const animStyle = propsRef.current.pieceAnimStyle;
      const baseDuration =
        animStyle === 'lightning-dash'
          ? moveEvt.captured
            ? 0.28
            : 0.18
          : animStyle === 'heroic-leap' || animStyle === 'meteor-slam'
            ? moveEvt.captured
              ? 0.52
              : 0.38
            : moveEvt.captured
              ? 0.42
              : 0.26;

      activeAnim = {
        pieceKey: moveEvt.to,
        fromPos: attacker.mesh.position.clone(),
        toPos,
        impactPos: toPos.clone(),
        toZ: moveEvt.toCoord.z,
        progress: 0,
        duration: baseDuration,
        isKnight: moveEvt.piece === 'n',
        isCapture: Boolean(moveEvt.captured),
        impactTriggered: false,
        capturedColorHex,
        animStyle,
      };

      envManager.triggerSpectatorReaction(
        toPos,
        Boolean(moveEvt.captured || moveEvt.isCheck || moveEvt.isCheckmate),
      );

      if (moveEvt.isCheckmate) {
        const mgr = moveEvt.toCoord.z === 1 ? vfxZ1 : vfxZ0;
        mgr.triggerVictoryBurst(toPos, propsRef.current.vfxStyle.primaryColor);
      }
    };

    const updateHighlights = () => {
      const { selectedSquare: sel, legalTargets: targets, snapshot: snap } = propsRef.current;

      if (sel) {
        const p = coord4DToWorld(parseSquare4DKey(sel), _tmpPos);
        selectOverlay.position.set(p.x, p.y + 0.006, p.z);
        selectOverlay.visible = true;
      } else {
        selectOverlay.visible = false;
      }

      if (snap.lastMove) {
        const pf = coord4DToWorld(snap.lastMove.fromCoord, _tmpPos);
        lastFromOverlay.position.set(pf.x, pf.y + 0.004, pf.z);
        lastFromOverlay.visible = true;
        const pt = coord4DToWorld(snap.lastMove.toCoord, _tmpPos);
        lastToOverlay.position.set(pt.x, pt.y + 0.004, pt.z);
        lastToOverlay.visible = true;
      } else {
        lastFromOverlay.visible = false;
        lastToOverlay.visible = false;
      }

      if (snap.checkedKingSquare) {
        const pk = coord4DToWorld(parseSquare4DKey(snap.checkedKingSquare), _tmpPos);
        checkRing.position.set(pk.x, pk.y + 0.012, pk.z);
        checkRing.visible = true;
      } else {
        checkRing.visible = false;
      }

      while (legalMarkersGroup.children.length > 0) {
        legalMarkersGroup.remove(legalMarkersGroup.children[0]);
      }
      while (hyperRaysGroup.children.length > 0) {
        const line = hyperRaysGroup.children[0] as THREE.Line;
        hyperRaysGroup.remove(line);
        line.geometry.dispose();
      }

      const selCoord = sel ? parseSquare4DKey(sel) : null;
      const selWorld = selCoord ? coord4DToWorld(selCoord) : null;

      for (const t of targets) {
        const tc = parseSquare4DKey(t.to);
        const p = coord4DToWorld(tc, _tmpPos);
        const marker = new THREE.Mesh(
          t.isCapture ? captureTargetGeo : quietDotGeo,
          t.isCapture ? captureTargetMat : quietDotMat,
        );
        marker.rotation.x = -Math.PI / 2;
        marker.position.set(p.x, p.y + 0.011, p.z);
        legalMarkersGroup.add(marker);

        // Draw subtle hyper-ray link to cross-dimensional targets (different Z or W)
        if (selCoord && selWorld && (tc.z !== selCoord.z || tc.w !== selCoord.w)) {
          const rayGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(selWorld.x, selWorld.y + 0.28, selWorld.z),
            new THREE.Vector3(p.x, p.y + 0.06, p.z),
          ]);
          const ray = new THREE.Line(rayGeo, hyperRayMat);
          hyperRaysGroup.add(ray);
        }
      }
    };

    const applyTheme = (t: BoardThemeConfig) => {
      if (propsRef.current.arenaBgId === 'studio') {
        scene.background = new THREE.Color(t.arenaBg);
        scene.fog = new THREE.FogExp2(t.fogColor, 0.018);
      }
      const newLight = createSquareTexture(t.lightSquare, true, maxAnisotropy, t.pattern);
      const newDark = createSquareTexture(t.darkSquare, false, maxAnisotropy, t.pattern);
      lightSqMat.map = newLight;
      lightSqMat.needsUpdate = true;
      darkSqMat.map = newDark;
      darkSqMat.needsUpdate = true;
      lightSqTex.dispose();
      darkSqTex.dispose();
      lightSqTex = newLight;
      darkSqTex = newDark;

      const newFrame = createFrameTexture(t.frameColor, maxAnisotropy);
      frameMat.map?.dispose();
      frameMat.map = newFrame;
      frameMat.needsUpdate = true;

      pieceMaterials.whiteBody.color.set(t.whitePieceColor);
      pieceMaterials.whiteAccent.color.set(t.whiteAccentColor);
      pieceMaterials.blackBody.color.set(t.blackPieceColor);
      pieceMaterials.blackAccent.color.set(t.blackAccentColor);
    };

    const applyEnvironment = (bgId: ArenaBackgroundId, t: BoardThemeConfig) => {
      envManager.setEnvironment(bgId, t);
    };

    const triggerCameraPreset = (preset: CameraPresetId, isFlipped: boolean) => {
      scriptedCameraTarget.copy(getCameraTargetForPreset4D(preset, isFlipped));
      scriptedCameraActive = true;
    };

    sceneApiRef.current = {
      syncBoardFromSnapshot,
      updateHighlights,
      applyTheme,
      applyEnvironment,
      triggerCameraPreset,
    };

    prevMoveIdRef.current = propsRef.current.snapshot.lastMove?.id ?? -1;
    reconcileWithSnapshot(propsRef.current.snapshot);
    updateHighlights();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTime = 0;

    const getSquareFromEvent = (clientX: number, clientY: number): Square4DKey | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayMouse, camera);

      const pieceObjects: THREE.Object3D[] = [];
      activePieces.forEach((entry) => pieceObjects.push(entry.mesh));
      const pieceHits = raycaster.intersectObjects(pieceObjects, true);
      if (pieceHits.length > 0) {
        let obj: THREE.Object3D | null = pieceHits[0].object;
        while (obj && obj.parent && obj.parent !== piecesGroup) {
          obj = obj.parent;
        }
        for (const [key, entry] of activePieces.entries()) {
          if (entry.mesh === obj) return key;
        }
      }

      const sqHits = raycaster.intersectObjects(clickableSquares, false);
      if (sqHits.length > 0) {
        return sqHits[0].object.userData.square4d as Square4DKey;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return;
      const key = getSquareFromEvent(e.clientX, e.clientY);
      if (key) {
        onSquareClickRef.current(key);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 35) return;
      lastHoverTime = now;
      const key = getSquareFromEvent(e.clientX, e.clientY);
      if (key) {
        const p = coord4DToWorld(parseSquare4DKey(key), _tmpPos);
        hoverOverlay.position.set(p.x, p.y + 0.005, p.z);
        hoverOverlay.visible = true;
        renderer.domElement.style.cursor = 'pointer';
      } else {
        hoverOverlay.visible = false;
        renderer.domElement.style.cursor = 'grab';
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, entry.contentRect.width);
      const h = Math.max(1, entry.contentRect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      if (activeAnim) {
        const anim = activeAnim;
        anim.progress += dt / anim.duration;
        const t = Math.min(1, anim.progress);
        const entry = activePieces.get(anim.pieceKey);

        if (entry) {
          const ease =
            anim.animStyle === 'lightning-dash'
              ? 1 - Math.pow(1 - t, 5)
              : 1 - Math.pow(1 - t, 3);
          entry.mesh.position.lerpVectors(anim.fromPos, anim.toPos, ease);

          const extraArc =
            anim.animStyle === 'meteor-slam'
              ? Math.sin(t * Math.PI) * 1.85
              : anim.animStyle === 'heroic-leap'
                ? Math.sin(t * Math.PI) * 1.45
                : anim.animStyle === 'lightning-dash'
                  ? Math.sin(t * Math.PI) * 0.25
                  : Math.sin(t * Math.PI) * (anim.isKnight ? 1.15 : 0.45);
          entry.mesh.position.y += extraArc;

          if (anim.animStyle === 'lightning-dash') {
            entry.mesh.rotation.y = t * Math.PI * 2;
          }

          const shadowFloorY = Math.min(anim.fromPos.y, anim.toPos.y);
          entry.shadow.position.set(
            entry.mesh.position.x,
            anim.toPos.y + 0.002,
            entry.mesh.position.z,
          );
          entry.shadow.visible = Math.abs(entry.mesh.position.y - shadowFloorY) < 0.85;

          if (anim.isCapture && !anim.impactTriggered && t >= 0.76) {
            anim.impactTriggered = true;
            const victim = entry.mesh.userData.pendingVictim as PieceEntry4D | undefined;
            if (victim) {
              piecesGroup.remove(victim.mesh);
              piecesGroup.remove(victim.shadow);
              delete entry.mesh.userData.pendingVictim;
            }
            const mgr = anim.toZ === 1 ? vfxZ1 : vfxZ0;
            mgr.triggerCaptureEffect(
              anim.impactPos,
              anim.capturedColorHex || '#e5e7eb',
              propsRef.current.vfxStyle,
              1.05,
            );
          }
        }

        if (t >= 1) {
          if (entry) {
            entry.mesh.position.copy(anim.toPos);
            entry.mesh.rotation.set(0, 0, 0);
            entry.shadow.position.set(anim.toPos.x, anim.toPos.y + 0.002, anim.toPos.z);
            entry.shadow.visible = true;
          }
          activeAnim = null;
          reconcileWithSnapshot(propsRef.current.snapshot);
        }
      }

      const selKey = propsRef.current.selectedSquare;
      const defKey = propsRef.current.snapshot.defeatedKingSquare;

      activePieces.forEach((entry, key) => {
        if (activeAnim && key === activeAnim.pieceKey) return;
        const baseSurfY = Z_SURFACE_Y[entry.coord.z];
        const isSelected = key === selKey;
        const desiredY = isSelected ? baseSurfY + 0.22 + Math.sin(elapsed * 5) * 0.03 : baseSurfY;
        entry.mesh.position.y = THREE.MathUtils.damp(entry.mesh.position.y, desiredY, 14, dt);

        if (defKey && key === defKey) {
          entry.mesh.rotation.z = THREE.MathUtils.damp(entry.mesh.rotation.z, Math.PI / 2.2, 7, dt);
          entry.mesh.position.y = THREE.MathUtils.damp(entry.mesh.position.y, baseSurfY + 0.12, 7, dt);
        } else {
          entry.mesh.rotation.z = THREE.MathUtils.damp(entry.mesh.rotation.z, 0, 12, dt);
        }
      });

      if (checkRing.visible) {
        checkRing.scale.setScalar(0.94 + Math.sin(elapsed * 7) * 0.1);
      }

      vfxZ0.update(dt);
      vfxZ1.update(dt);
      envManager.update(dt, elapsed);

      if (scriptedCameraActive) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, scriptedCameraTarget.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, scriptedCameraTarget.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, scriptedCameraTarget.z, 5.5, dt);
        if (camera.position.distanceToSquared(scriptedCameraTarget) < 0.002) {
          camera.position.copy(scriptedCameraTarget);
          scriptedCameraActive = false;
        }
      }

      controls.update();

      const totalShake = Math.max(vfxZ0.shakeAmount, vfxZ1.shakeAmount);
      if (totalShake > 0.001) {
        _shakeOffset.set(
          (Math.random() - 0.5) * totalShake,
          (Math.random() - 0.5) * totalShake * 0.7,
          (Math.random() - 0.5) * totalShake,
        );
        camera.position.add(_shakeOffset);
        renderer.render(scene, camera);
        camera.position.sub(_shakeOffset);
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      while (hyperRaysGroup.children.length > 0) {
        const line = hyperRaysGroup.children[0] as THREE.Line;
        hyperRaysGroup.remove(line);
        line.geometry.dispose();
      }
      disposableMeshes.forEach((m) => {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      });
      coordMatBase.dispose();
      selectOverlayMat.dispose();
      hoverOverlayMat.dispose();
      lastMoveMat.dispose();
      checkRingMat.dispose();
      quietDotMat.dispose();
      captureTargetMat.dispose();
      hyperRayMat.dispose();
      pillarMat.dispose();
      inlayMat.dispose();
      frameGeo.dispose();
      inlayGeo.dispose();
      squareGeo.dispose();
      coordPlaneGeo.dispose();
      labelBannerGeo.dispose();
      pillarGeo.dispose();
      wBridgeGeo.dispose();
      flatPlaneGeo.dispose();
      checkRingGeo.dispose();
      quietDotGeo.dispose();
      captureTargetGeo.dispose();
      contactShadowGeo.dispose();
      controls.dispose();
      vfxZ0.dispose();
      vfxZ1.dispose();
      envManager.dispose();
      envTex.dispose();
      lightSqTex.dispose();
      darkSqTex.dispose();
      lightSqMat.dispose();
      darkSqMat.dispose();
      frameMat.map?.dispose();
      frameMat.dispose();
      contactShadowMat.map?.dispose();
      contactShadowMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneApiRef.current?.syncBoardFromSnapshot(snapshot, animateMove);
  }, [snapshot, animateMove]);

  useEffect(() => {
    sceneApiRef.current?.updateHighlights();
  }, [selectedSquare, legalTargets, snapshot]);

  useEffect(() => {
    sceneApiRef.current?.applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    sceneApiRef.current?.applyEnvironment(arenaBgId, theme);
  }, [arenaBgId, theme]);

  useEffect(() => {
    sceneApiRef.current?.triggerCameraPreset(cameraPreset, flipped);
  }, [cameraPreset, flipped]);

  return (
    <div
      className={`relative w-full h-full min-h-[360px] select-none overflow-hidden bg-[#1c1b18] ${
        isFullscreen ? '' : 'rounded-xl border border-[#3a3733]'
      }`}
    >
      <div ref={mountRef} className="w-full h-full" />
      <div className="pointer-events-none absolute top-2.5 left-3 z-10 text-[11px] font-mono text-[#e7e1d5]/85">
        4D Hypercube · W0 / W1 × Z0 / Z1
      </div>
      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1c1b18] text-center p-6">
          <p className="text-base font-semibold text-white mb-2">3D context temporarily suspended</p>
          <p className="text-sm text-[#a6a29a]">Refresh the page or wait for WebGL to recover.</p>
        </div>
      )}
    </div>
  );
}
