import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { PieceSymbol } from 'chess.js';
import {
  createContactShadowTexture,
  createFrameTexture,
  createSquareTexture,
} from './boardTextures';
import {
  createMultiColorPieceMesh,
  createMultiPlayerPieceMaterialSet,
  disposeMultiPlayerPieceMaterialSet,
  type MultiSeatColorKey,
} from './pieceFactory';
import { BattleVfxManager } from './battleVfx';
import { ArenaEnvironmentManager } from './arenaEnvironments';
import {
  getFourPlayerBoardCells,
  getThreePlayerBoardCells,
  type MultiCellCoord,
} from '../engine/multiPlayerChess';
import type {
  ArenaBackgroundId,
  BattleVfxConfig,
  BoardMultiSnapshot,
  BoardThemeConfig,
  CameraPresetId,
  MultiPlayerSeatColor,
  PieceAnimationStyleId,
} from '../types/chess';

const WORLD_SCALE = 5.5;
const SURFACE_Y = 0.28;

interface ChessArenaMulti3DProps {
  snapshot: BoardMultiSnapshot;
  selectedCell: string | null;
  legalTargets: { to: string; isCapture: boolean }[];
  flipped: boolean;
  theme: BoardThemeConfig;
  vfxStyle: BattleVfxConfig;
  cameraPreset: CameraPresetId;
  pieceAnimStyle: PieceAnimationStyleId;
  arenaBgId: ArenaBackgroundId;
  isFullscreen?: boolean;
  animateMove?: boolean;
  onCellClick: (cellId: string) => void;
}

interface PieceEntryMulti {
  mesh: THREE.Group;
  shadow: THREE.Mesh;
  type: PieceSymbol;
  color: MultiPlayerSeatColor;
  cellId: string;
}

interface ActiveMoveAnimationMulti {
  pieceKey: string;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  impactPos: THREE.Vector3;
  progress: number;
  duration: number;
  isKnight: boolean;
  isCapture: boolean;
  impactTriggered: boolean;
  capturedColorHex?: string;
  animStyle: PieceAnimationStyleId;
}

function getCameraTargetForPresetMulti(preset: CameraPresetId, flipped: boolean): THREE.Vector3 {
  const dir = flipped ? -1 : 1;
  switch (preset) {
    case 'classic-3d':
      return new THREE.Vector3(0, 10.6, 10.8 * dir);
    case 'dynamic-battle':
      return new THREE.Vector3(2.4 * dir, 7.4, 11.4 * dir);
    case 'top-down':
      return new THREE.Vector3(0, 15.8, 1.8 * dir);
    case 'cinematic-low':
      return new THREE.Vector3(-4.6 * dir, 4.8, 11.2 * dir);
  }
}

function getPieceFacingYaw(
  variant: 'three-player' | 'four-player',
  color: MultiPlayerSeatColor,
): number {
  if (variant === 'three-player') {
    if (color === 'w') return 0;
    if (color === 'r') return (-2 * Math.PI) / 3;
    return (2 * Math.PI) / 3;
  }
  switch (color) {
    case 'r':
      return 0;
    case 'u':
      return -Math.PI / 2;
    case 'y':
      return Math.PI;
    case 'g':
      return Math.PI / 2;
    default:
      return 0;
  }
}

function getSeatColorHex(color: MultiPlayerSeatColor, theme: BoardThemeConfig): string {
  switch (color) {
    case 'w':
      return theme.whitePieceColor;
    case 'b':
      return theme.blackPieceColor;
    case 'r':
      return '#dc2626';
    case 'u':
      return '#2563eb';
    case 'y':
      return '#eab308';
    case 'g':
      return '#16a34a';
  }
}

const _rayMouse = new THREE.Vector2();
const _shakeOffset = new THREE.Vector3();

export function ChessArenaMulti3D({
  snapshot,
  selectedCell,
  legalTargets,
  flipped,
  theme,
  vfxStyle,
  cameraPreset,
  pieceAnimStyle,
  arenaBgId,
  isFullscreen = false,
  animateMove = true,
  onCellClick,
}: ChessArenaMulti3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const onCellClickRef = useRef(onCellClick);
  onCellClickRef.current = onCellClick;

  const propsRef = useRef({
    snapshot,
    selectedCell,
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
    selectedCell,
    legalTargets,
    flipped,
    theme,
    vfxStyle,
    cameraPreset,
    pieceAnimStyle,
    arenaBgId,
    animateMove,
  };

  const cells: MultiCellCoord[] = useMemo(
    () =>
      snapshot.variant === 'three-player'
        ? getThreePlayerBoardCells()
        : getFourPlayerBoardCells(),
    [snapshot.variant],
  );

  const cellMap = useMemo(() => {
    const m = new Map<string, MultiCellCoord>();
    for (const c of cells) m.set(c.id, c);
    return m;
  }, [cells]);

  const sceneApiRef = useRef<{
    syncBoardFromSnapshot: (snap: BoardMultiSnapshot, shouldAnimate?: boolean) => void;
    updateHighlights: () => void;
    applyTheme: (t: BoardThemeConfig) => void;
    applyEnvironment: (bgId: ArenaBackgroundId, t: BoardThemeConfig) => void;
    triggerCameraPreset: (preset: CameraPresetId, isFlipped: boolean) => void;
  } | null>(null);

  const prevMoveIdRef = useRef<number>(snapshot.lastMove?.id ?? -1);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const variant = propsRef.current.snapshot.variant;
    const pieceScale = variant === 'three-player' ? 0.56 : 0.66;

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
    renderer.toneMappingExposure = 0.68;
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
    scene.fog = new THREE.FogExp2(propsRef.current.theme.fogColor, 0.016);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.24;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
    const initCam = getCameraTargetForPresetMulti(
      propsRef.current.cameraPreset,
      propsRef.current.flipped,
    );
    camera.position.copy(initCam);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.25, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 6.5;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.1;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.enablePan = false;
    controls.update();

    let scriptedCameraActive = false;
    const scriptedCameraTarget = initCam.clone();
    controls.addEventListener('start', () => {
      scriptedCameraActive = false;
    });

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xdbe4f0, 0x16161a, 0.32);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf1f5f9, 0.68);
    keyLight.position.set(8, 15, 8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    const sd = 8.4;
    keyLight.shadow.camera.left = -sd;
    keyLight.shadow.camera.right = sd;
    keyLight.shadow.camera.top = sd;
    keyLight.shadow.camera.bottom = -sd;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.26);
    rimLight.position.set(-7, 9, -9);
    scene.add(rimLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const envManager = new ArenaEnvironmentManager(scene, maxAnisotropy);
    envManager.setEnvironment(propsRef.current.arenaBgId, propsRef.current.theme);

    const vfx = new BattleVfxManager(scene, SURFACE_Y);

    // Textures & Materials
    const t = propsRef.current.theme;
    let lightSqTex = createSquareTexture(t.lightSquare, true, maxAnisotropy, t.pattern);
    let darkSqTex = createSquareTexture(t.darkSquare, false, maxAnisotropy, t.pattern);

    const lightSqMat = new THREE.MeshPhysicalMaterial({
      map: lightSqTex,
      roughness: 0.36,
      metalness: 0.02,
      clearcoat: 0.28,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.32,
    });
    const darkSqMat = new THREE.MeshPhysicalMaterial({
      map: darkSqTex,
      roughness: 0.38,
      metalness: 0.02,
      clearcoat: 0.28,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.32,
    });
    const frameTex = createFrameTexture(t.frameColor, maxAnisotropy);
    const frameMat = new THREE.MeshStandardMaterial({
      map: frameTex,
      roughness: 0.56,
      metalness: 0.06,
      envMapIntensity: 0.22,
    });

    const pieceMaterials = createMultiPlayerPieceMaterialSet(
      t.whitePieceColor,
      t.whiteAccentColor,
      t.blackPieceColor,
      t.blackAccentColor,
    );

    const contactShadowTex = createContactShadowTexture();
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const contactShadowGeo = new THREE.PlaneGeometry(pieceScale * 1.15, pieceScale * 1.15);

    // Build sculpted outer plinth
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];

    const makePlinthPoints = (): [number, number][] => {
      if (variant === 'three-player') {
        const s = 1.09 * WORLD_SCALE;
        const s3 = (Math.sqrt(3) / 2) * s;
        return [
          [s, 0],
          [0.5 * s, s3],
          [-0.5 * s, s3],
          [-s, 0],
          [-0.5 * s, -s3],
          [0.5 * s, -s3],
        ];
      }
      const w = 1.07 * WORLD_SCALE;
      const arm = (4 / 7 + 0.065) * WORLD_SCALE;
      return [
        [-arm, w],
        [arm, w],
        [arm, arm],
        [w, arm],
        [w, -arm],
        [arm, -arm],
        [arm, -w],
        [-arm, -w],
        [-arm, -arm],
        [-w, -arm],
        [-w, arm],
        [-arm, arm],
      ];
    };

    const plinthPts = makePlinthPoints();
    const plinthShape = new THREE.Shape();
    plinthShape.moveTo(plinthPts[0][0], -plinthPts[0][1]);
    for (let i = 1; i < plinthPts.length; i++) {
      plinthShape.lineTo(plinthPts[i][0], -plinthPts[i][1]);
    }
    plinthShape.closePath();

    const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    plinthGeo.rotateX(-Math.PI / 2);
    plinthGeo.computeVertexNormals();
    disposableGeos.push(plinthGeo);

    const plinthMesh = new THREE.Mesh(plinthGeo, frameMat);
    plinthMesh.position.y = -0.02;
    plinthMesh.receiveShadow = true;
    plinthMesh.castShadow = true;
    boardGroup.add(plinthMesh);

    // Seat colored border strips along each seat's back edge
    const addSeatStrip = (a: [number, number], b: [number, number], hex: string) => {
      const p1 = new THREE.Vector3(a[0] * WORLD_SCALE, SURFACE_Y + 0.015, a[1] * WORLD_SCALE);
      const p2 = new THREE.Vector3(b[0] * WORLD_SCALE, SURFACE_Y + 0.015, b[1] * WORLD_SCALE);
      const len = p1.distanceTo(p2);
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      const geo = new THREE.BoxGeometry(len, 0.04, 0.09);
      const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.35, metalness: 0.15 });
      disposableGeos.push(geo);
      disposableMats.push(mat);
      const strip = new THREE.Mesh(geo, mat);
      strip.position.copy(mid);
      strip.rotation.y = -Math.atan2(p2.z - p1.z, p2.x - p1.x);
      boardGroup.add(strip);
    };

    if (variant === 'three-player') {
      const s3 = Math.sqrt(3) / 2;
      const off = 1.035;
      addSeatStrip([-0.5 * off, s3 * off], [0.5 * off, s3 * off], '#f8fafc');
      addSeatStrip([-0.5 * off, -s3 * off], [-1 * off, 0], '#dc2626');
      addSeatStrip([1 * off, 0], [0.5 * off, -s3 * off], '#27272a');
    } else {
      const arm = 4 / 7;
      const off = 1.03;
      addSeatStrip([-arm, off], [arm, off], '#dc2626');
      addSeatStrip([-off, arm], [-off, -arm], '#2563eb');
      addSeatStrip([-arm, -off], [arm, -off], '#eab308');
      addSeatStrip([off, arm], [off, -arm], '#16a34a');
    }

    // Build clickable board tile meshes
    const clickableSquares: THREE.Mesh[] = [];
    const tileOverlays = new Map<string, THREE.Mesh>();

    const selectMat = new THREE.MeshBasicMaterial({
      color: 0xf5e042,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const lastMoveMat = new THREE.MeshBasicMaterial({
      color: 0xf5e042,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const hoverMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    disposableMats.push(selectMat, lastMoveMat, hoverMat);

    for (const cell of cells) {
      const sh = new THREE.Shape();
      sh.moveTo(cell.corners[0][0] * WORLD_SCALE, -cell.corners[0][1] * WORLD_SCALE);
      for (let i = 1; i < cell.corners.length; i++) {
        sh.lineTo(cell.corners[i][0] * WORLD_SCALE, -cell.corners[i][1] * WORLD_SCALE);
      }
      sh.closePath();

      const tileGeo = new THREE.ExtrudeGeometry(sh, {
        depth: 0.045,
        bevelEnabled: false,
      });
      tileGeo.rotateX(-Math.PI / 2);
      tileGeo.computeVertexNormals();
      disposableGeos.push(tileGeo);

      const tileMesh = new THREE.Mesh(tileGeo, cell.isLight ? lightSqMat : darkSqMat);
      tileMesh.position.y = SURFACE_Y - 0.045;
      tileMesh.receiveShadow = true;
      tileMesh.userData.cellId = cell.id;
      boardGroup.add(tileMesh);
      clickableSquares.push(tileMesh);

      const ovGeo = new THREE.ShapeGeometry(sh);
      ovGeo.rotateX(-Math.PI / 2);
      disposableGeos.push(ovGeo);
      const ovMesh = new THREE.Mesh(ovGeo, selectMat);
      ovMesh.position.y = SURFACE_Y + 0.004;
      ovMesh.visible = false;
      boardGroup.add(ovMesh);
      tileOverlays.set(cell.id, ovMesh);
    }

    const hoverHighlightGroup = new THREE.Group();
    boardGroup.add(hoverHighlightGroup);

    const legalMarkersGroup = new THREE.Group();
    boardGroup.add(legalMarkersGroup);

    const quietDotGeo = new THREE.CylinderGeometry(pieceScale * 0.22, pieceScale * 0.22, 0.014, 18);
    const quietDotMat = new THREE.MeshBasicMaterial({
      color: 0x161614,
      transparent: true,
      opacity: 0.38,
    });
    const captureRingGeo = new THREE.RingGeometry(pieceScale * 0.34, pieceScale * 0.48, 28);
    captureRingGeo.rotateX(-Math.PI / 2);
    const captureRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const checkRingGeo = new THREE.RingGeometry(pieceScale * 0.38, pieceScale * 0.56, 32);
    checkRingGeo.rotateX(-Math.PI / 2);
    const checkRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    disposableGeos.push(quietDotGeo, captureRingGeo, checkRingGeo);
    disposableMats.push(quietDotMat, captureRingMat, checkRingMat);

    const checkRingsGroup = new THREE.Group();
    boardGroup.add(checkRingsGroup);

    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);

    const activePieces = new Map<string, PieceEntryMulti>();
    let activeAnim: ActiveMoveAnimationMulti | null = null;

    const cellWorldPos = (cellId: string): THREE.Vector3 => {
      const c = cellMap.get(cellId);
      if (!c) return new THREE.Vector3(0, SURFACE_Y, 0);
      return new THREE.Vector3(c.cx * WORLD_SCALE, SURFACE_Y, c.cy * WORLD_SCALE);
    };

    const clearAllPieces = () => {
      activePieces.forEach((entry) => {
        piecesGroup.remove(entry.mesh);
        piecesGroup.remove(entry.shadow);
      });
      activePieces.clear();
    };

    const reconcileWithSnapshot = (snap: BoardMultiSnapshot) => {
      clearAllPieces();
      for (const p of snap.pieces) {
        const pos = cellWorldPos(p.cellId);
        const yaw = getPieceFacingYaw(snap.variant, p.color);
        const mesh = createMultiColorPieceMesh(
          p.type,
          p.color as MultiSeatColorKey,
          pieceMaterials,
          yaw,
        );
        mesh.scale.setScalar(pieceScale);
        mesh.position.copy(pos);
        piecesGroup.add(mesh);

        const shadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(pos.x, SURFACE_Y + 0.002, pos.z);
        piecesGroup.add(shadow);

        activePieces.set(p.cellId, {
          mesh,
          shadow,
          type: p.type,
          color: p.color,
          cellId: p.cellId,
        });
      }
    };

    const syncBoardFromSnapshot = (snap: BoardMultiSnapshot, shouldAnimate = true) => {
      const lm = snap.lastMove;
      if (!lm) {
        prevMoveIdRef.current = -1;
        activeAnim = null;
        reconcileWithSnapshot(snap);
        return;
      }
      if (lm.id === prevMoveIdRef.current) {
        if (!activeAnim) reconcileWithSnapshot(snap);
        return;
      }
      prevMoveIdRef.current = lm.id;

      if (!shouldAnimate) {
        activeAnim = null;
        reconcileWithSnapshot(snap);
        return;
      }

      const movingEntry = activePieces.get(lm.from);
      if (!movingEntry) {
        activeAnim = null;
        reconcileWithSnapshot(snap);
        return;
      }

      const fromPos = movingEntry.mesh.position.clone();
      const toPos = cellWorldPos(lm.to);
      const victim = activePieces.get(lm.to);
      if (victim && victim !== movingEntry) {
        movingEntry.mesh.userData.pendingVictim = victim;
      }

      activePieces.delete(lm.from);
      activePieces.set(lm.to, movingEntry);
      movingEntry.cellId = lm.to;

      if (lm.castleRookFrom && lm.castleRookTo) {
        const rook = activePieces.get(lm.castleRookFrom);
        if (rook) {
          const rPos = cellWorldPos(lm.castleRookTo);
          activePieces.delete(lm.castleRookFrom);
          activePieces.set(lm.castleRookTo, rook);
          rook.cellId = lm.castleRookTo;
          rook.mesh.position.copy(rPos);
          rook.shadow.position.set(rPos.x, SURFACE_Y + 0.002, rPos.z);
        }
      }

      const style = propsRef.current.pieceAnimStyle;
      const duration =
        style === 'lightning-dash'
          ? 0.22
          : style === 'heroic-leap' || style === 'meteor-slam'
            ? 0.42
            : 0.30;

      activeAnim = {
        pieceKey: lm.to,
        fromPos,
        toPos,
        impactPos: toPos.clone(),
        progress: 0,
        duration,
        isKnight: lm.piece === 'n',
        isCapture: Boolean(lm.captured) || Boolean(lm.eliminatedColor),
        impactTriggered: false,
        capturedColorHex: lm.capturedColor
          ? getSeatColorHex(lm.capturedColor, propsRef.current.theme)
          : getSeatColorHex(lm.color, propsRef.current.theme),
        animStyle: style,
      };
    };

    const updateHighlights = () => {
      const { selectedCell: sel, legalTargets: targets, snapshot: snap } = propsRef.current;

      tileOverlays.forEach((ov, cellId) => {
        if (cellId === sel) {
          ov.material = selectMat;
          ov.visible = true;
        } else if (snap.lastMove && (snap.lastMove.from === cellId || snap.lastMove.to === cellId)) {
          ov.material = lastMoveMat;
          ov.visible = true;
        } else {
          ov.visible = false;
        }
      });

      while (legalMarkersGroup.children.length > 0) {
        legalMarkersGroup.remove(legalMarkersGroup.children[0]);
      }

      for (const target of targets) {
        const p = cellWorldPos(target.to);
        if (target.isCapture) {
          const ring = new THREE.Mesh(captureRingGeo, captureRingMat);
          ring.position.set(p.x, SURFACE_Y + 0.008, p.z);
          legalMarkersGroup.add(ring);
        } else {
          const dot = new THREE.Mesh(quietDotGeo, quietDotMat);
          dot.position.set(p.x, SURFACE_Y + 0.008, p.z);
          legalMarkersGroup.add(dot);
        }
      }

      while (checkRingsGroup.children.length > 0) {
        checkRingsGroup.remove(checkRingsGroup.children[0]);
      }
      for (const kCell of snap.checkedKingCells) {
        const p = cellWorldPos(kCell);
        const ring = new THREE.Mesh(checkRingGeo, checkRingMat);
        ring.position.set(p.x, SURFACE_Y + 0.01, p.z);
        checkRingsGroup.add(ring);
      }
    };

    const applyTheme = (nextTheme: BoardThemeConfig) => {
      scene.background = new THREE.Color(nextTheme.arenaBg);
      scene.fog = new THREE.FogExp2(nextTheme.fogColor, 0.016);

      const newLight = createSquareTexture(
        nextTheme.lightSquare,
        true,
        maxAnisotropy,
        nextTheme.pattern,
      );
      const newDark = createSquareTexture(
        nextTheme.darkSquare,
        false,
        maxAnisotropy,
        nextTheme.pattern,
      );
      lightSqMat.map = newLight;
      lightSqMat.needsUpdate = true;
      darkSqMat.map = newDark;
      darkSqMat.needsUpdate = true;
      lightSqTex.dispose();
      darkSqTex.dispose();
      lightSqTex = newLight;
      darkSqTex = newDark;

      const newFrame = createFrameTexture(nextTheme.frameColor, maxAnisotropy);
      frameMat.map?.dispose();
      frameMat.map = newFrame;
      frameMat.needsUpdate = true;

      pieceMaterials.byColor.w.body.color.set(nextTheme.whitePieceColor);
      pieceMaterials.byColor.w.accent.color.set(nextTheme.whiteAccentColor);
      pieceMaterials.byColor.b.body.color.set(nextTheme.blackPieceColor);
      pieceMaterials.byColor.b.accent.color.set(nextTheme.blackAccentColor);
    };

    const applyEnvironment = (bgId: ArenaBackgroundId, th: BoardThemeConfig) => {
      envManager.setEnvironment(bgId, th);
    };

    const triggerCameraPreset = (preset: CameraPresetId, isFlipped: boolean) => {
      scriptedCameraTarget.copy(getCameraTargetForPresetMulti(preset, isFlipped));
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
    let hoverCellId: string | null = null;
    const hoverMesh = new THREE.Mesh(new THREE.RingGeometry(pieceScale * 0.42, pieceScale * 0.50, 24), hoverMat);
    hoverMesh.rotation.x = -Math.PI / 2;
    hoverMesh.visible = false;
    hoverHighlightGroup.add(hoverMesh);
    disposableGeos.push(hoverMesh.geometry);

    const getCellFromEvent = (clientX: number, clientY: number): string | null => {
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
        for (const [cid, entry] of activePieces.entries()) {
          if (entry.mesh === obj) return cid;
        }
      }

      const sqHits = raycaster.intersectObjects(clickableSquares, false);
      if (sqHits.length > 0) {
        return sqHits[0].object.userData.cellId as string;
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
      const cid = getCellFromEvent(e.clientX, e.clientY);
      if (cid) onCellClickRef.current(cid);
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 35) return;
      lastHoverTime = now;
      const cid = getCellFromEvent(e.clientX, e.clientY);
      if (cid !== hoverCellId) {
        hoverCellId = cid;
        if (cid) {
          const p = cellWorldPos(cid);
          hoverMesh.position.set(p.x, SURFACE_Y + 0.006, p.z);
          hoverMesh.visible = true;
          renderer.domElement.style.cursor = 'pointer';
        } else {
          hoverMesh.visible = false;
          renderer.domElement.style.cursor = 'grab';
        }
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
        const tVal = Math.min(1, anim.progress);
        const entry = activePieces.get(anim.pieceKey);

        if (entry) {
          const ease =
            anim.animStyle === 'lightning-dash'
              ? 1 - Math.pow(1 - tVal, 5)
              : 1 - Math.pow(1 - tVal, 3);
          entry.mesh.position.lerpVectors(anim.fromPos, anim.toPos, ease);

          const extraArc =
            anim.animStyle === 'meteor-slam'
              ? Math.sin(tVal * Math.PI) * 1.75
              : anim.animStyle === 'heroic-leap'
                ? Math.sin(tVal * Math.PI) * 1.35
                : anim.animStyle === 'lightning-dash'
                  ? Math.sin(tVal * Math.PI) * 0.25
                  : Math.sin(tVal * Math.PI) * (anim.isKnight ? 1.1 : 0.42);
          entry.mesh.position.y += extraArc;

          entry.shadow.position.set(
            entry.mesh.position.x,
            SURFACE_Y + 0.002,
            entry.mesh.position.z,
          );
          entry.shadow.visible = entry.mesh.position.y - SURFACE_Y < 0.85;

          if (anim.isCapture && !anim.impactTriggered && tVal >= 0.76) {
            anim.impactTriggered = true;
            const victim = entry.mesh.userData.pendingVictim as PieceEntryMulti | undefined;
            if (victim) {
              piecesGroup.remove(victim.mesh);
              piecesGroup.remove(victim.shadow);
              delete entry.mesh.userData.pendingVictim;
            }
            vfx.triggerCaptureEffect(
              anim.impactPos,
              anim.capturedColorHex || '#e5e7eb',
              propsRef.current.vfxStyle,
              1.05,
            );
          }
        }

        if (tVal >= 1) {
          activeAnim = null;
          reconcileWithSnapshot(propsRef.current.snapshot);
        }
      }

      const selKey = propsRef.current.selectedCell;
      activePieces.forEach((entry, key) => {
        if (activeAnim && key === activeAnim.pieceKey) return;
        const isSelected = key === selKey;
        const desiredY = isSelected ? SURFACE_Y + 0.2 + Math.sin(elapsed * 5) * 0.03 : SURFACE_Y;
        entry.mesh.position.y = THREE.MathUtils.damp(entry.mesh.position.y, desiredY, 14, dt);
      });

      checkRingsGroup.children.forEach((ring) => {
        ring.scale.setScalar(0.94 + Math.sin(elapsed * 7) * 0.1);
      });

      vfx.update(dt);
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

      if (vfx.shakeAmount > 0.001) {
        _shakeOffset.set(
          (Math.random() - 0.5) * vfx.shakeAmount,
          (Math.random() - 0.5) * vfx.shakeAmount * 0.7,
          (Math.random() - 0.5) * vfx.shakeAmount,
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
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      contactShadowGeo.dispose();
      contactShadowMat.map?.dispose();
      contactShadowMat.dispose();
      lightSqTex.dispose();
      darkSqTex.dispose();
      lightSqMat.dispose();
      darkSqMat.dispose();
      frameMat.map?.dispose();
      frameMat.dispose();
      disposeMultiPlayerPieceMaterialSet(pieceMaterials);
      controls.dispose();
      vfx.dispose();
      envManager.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, [cellMap, cells]);

  useEffect(() => {
    sceneApiRef.current?.syncBoardFromSnapshot(snapshot, animateMove);
  }, [snapshot, animateMove]);

  useEffect(() => {
    sceneApiRef.current?.updateHighlights();
  }, [selectedCell, legalTargets, snapshot]);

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
        {snapshot.variant === 'three-player'
          ? '3-Player Hex Y-Board · 96 Squares'
          : '4-Player Cross Arena · 160 Squares'}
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
