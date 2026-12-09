import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Color, PieceSymbol, Square } from 'chess.js';
import { Chess } from 'chess.js';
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
import type {
  ArenaBackgroundId,
  BattleMoveEvent,
  BattleVfxConfig,
  BoardThemeConfig,
  CameraPresetId,
  GameModeId,
  PieceAnimationStyleId,
} from '../types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const BOARD_SURFACE_Y = 0.22;
const SQUARE_SIZE = 1.0;

interface ChessArena3DProps {
  fen: string;
  mode: GameModeId;
  selectedSquare: Square | null;
  legalTargets: { to: Square; isCapture: boolean }[];
  lastMove: BattleMoveEvent | null;
  checkedKingSquare: Square | null;
  defeatedKingSquare: Square | null;
  flipped: boolean;
  theme: BoardThemeConfig;
  vfxStyle: BattleVfxConfig;
  cameraPreset: CameraPresetId;
  battleCamEnabled: boolean;
  pieceAnimStyle: PieceAnimationStyleId;
  arenaBgId: ArenaBackgroundId;
  isFullscreen?: boolean;
  animateMove?: boolean;
  unrevealedSquares?: Square[];
  viewerColor?: Color;
  revealAll?: boolean;
  setupHighlightSquares?: Square[];
  onSquareClick: (sq: Square) => void;
}

interface PieceEntry {
  mesh: THREE.Group;
  shadow: THREE.Mesh;
  type: PieceSymbol;
  color: Color;
  square: Square;
  targetPos: THREE.Vector3;
  isToppled?: boolean;
  isHungryKing?: boolean;
  isMasked?: boolean;
}

interface ActiveMoveAnimation {
  pieceKey: Square;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  impactPos: THREE.Vector3;
  impactThreshold: number;
  progress: number;
  duration: number;
  isKnight: boolean;
  isCapture: boolean;
  impactTriggered: boolean;
  capturedKey?: Square;
  capturedColorHex?: string;
  atomicSquares?: Square[];
  castleRookFrom?: Square;
  castleRookTo?: Square;
  castleRookFromPos?: THREE.Vector3;
  castleRookToPos?: THREE.Vector3;
  animStyle: PieceAnimationStyleId;
  evolvedTo?: PieceSymbol;
  evolvedColor?: Color;
}

function squareToWorld(sq: Square, target = new THREE.Vector3()): THREE.Vector3 {
  const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rankIdx = parseInt(sq[1], 10) - 1; // 0..7 (rank 1 = 0, rank 8 = 7)
  const x = (fileIdx - 3.5) * SQUARE_SIZE;
  const z = (3.5 - rankIdx) * SQUARE_SIZE; // rank 1 at +Z (White side), rank 8 at -Z (Black side)
  return target.set(x, BOARD_SURFACE_Y, z);
}

function getCameraTargetForPreset(preset: CameraPresetId, flipped: boolean): THREE.Vector3 {
  const dir = flipped ? -1 : 1;
  switch (preset) {
    case 'classic-3d':
      return new THREE.Vector3(0, 7.6, 7.2 * dir);
    case 'dynamic-battle':
      return new THREE.Vector3(1.4 * dir, 5.4, 7.6 * dir);
    case 'top-down':
      return new THREE.Vector3(0, 11.4, 1.3 * dir);
    case 'cinematic-low':
      return new THREE.Vector3(-3.4 * dir, 4.1, 7.5 * dir);
  }
}

const _camDesired = new THREE.Vector3();
const _shakeOffset = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();
const _tmpPos = new THREE.Vector3();

export function ChessArena3D({
  fen,
  mode,
  selectedSquare,
  legalTargets,
  lastMove,
  checkedKingSquare,
  defeatedKingSquare,
  flipped,
  theme,
  vfxStyle,
  cameraPreset,
  battleCamEnabled,
  pieceAnimStyle,
  arenaBgId,
  isFullscreen = false,
  animateMove = true,
  unrevealedSquares = [],
  viewerColor = 'w',
  revealAll = false,
  setupHighlightSquares = [],
  onSquareClick,
}: ChessArena3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Refs for syncing React props cleanly into the long-lived Three.js animation loop
  const onSquareClickRef = useRef(onSquareClick);
  onSquareClickRef.current = onSquareClick;

  const propsRef = useRef({
    fen,
    mode,
    selectedSquare,
    legalTargets,
    lastMove,
    checkedKingSquare,
    defeatedKingSquare,
    flipped,
    theme,
    vfxStyle,
    cameraPreset,
    battleCamEnabled,
    pieceAnimStyle,
    arenaBgId,
    animateMove,
    unrevealedSquares,
    viewerColor,
    revealAll,
    setupHighlightSquares,
  });
  propsRef.current = {
    fen,
    mode,
    selectedSquare,
    legalTargets,
    lastMove,
    checkedKingSquare,
    defeatedKingSquare,
    flipped,
    theme,
    vfxStyle,
    cameraPreset,
    battleCamEnabled,
    pieceAnimStyle,
    arenaBgId,
    animateMove,
    unrevealedSquares,
    viewerColor,
    revealAll,
    setupHighlightSquares,
  };

  // Controller handle exposed from mount effect to prop-sync effects
  const sceneApiRef = useRef<{
    syncBoardFromFen: (newFen: string, moveEvt: BattleMoveEvent | null, shouldAnimate?: boolean) => void;
    updateHighlights: () => void;
    applyTheme: (t: BoardThemeConfig) => void;
    applyEnvironment: (bgId: ArenaBackgroundId, t: BoardThemeConfig) => void;
    triggerCameraPreset: (preset: CameraPresetId, isFlipped: boolean) => void;
  } | null>(null);

  const prevMoveIdRef = useRef<number>(-1);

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
    scene.fog = new THREE.FogExp2(propsRef.current.theme.fogColor, 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.22;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    const initCam = getCameraTargetForPreset(propsRef.current.cameraPreset, propsRef.current.flipped);
    camera.position.copy(initCam);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, BOARD_SURFACE_Y + 0.25, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5.2;
    controls.maxDistance = 17;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.enablePan = false;
    controls.update();

    let scriptedCameraActive = false;
    const scriptedCameraTarget = initCam.clone();
    let battleCamRestoreTimer = 0;

    controls.addEventListener('start', () => {
      scriptedCameraActive = false;
      battleCamRestoreTimer = 0;
    });

    // Calm Studio 3-Point Lighting Rig (zero glare, crisp sculpted shadows)
    const hemiLight = new THREE.HemisphereLight(0xdbe4f0, 0x16161a, 0.26);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf1f5f9, 0.68);
    keyLight.position.set(6.5, 11.5, 6.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    const d = 6.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.22);
    rimLight.position.set(-6, 6.5, -7);
    scene.add(rimLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // Modular 3D Environment Manager (Studio, Antiquity with 3D Columns & Spectators, Royal Hall, Cosmic)
    const envManager = new ArenaEnvironmentManager(scene, maxAnisotropy);
    envManager.setEnvironment(propsRef.current.arenaBgId, propsRef.current.theme);

    // Chessboard Frame
    const frameGeo = new THREE.BoxGeometry(9.05, 0.36, 9.05);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createFrameTexture(propsRef.current.theme.frameColor, maxAnisotropy),
      roughness: 0.56,
      metalness: 0.08,
      envMapIntensity: 0.42,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.y = 0.02;
    frameMesh.receiveShadow = true;
    frameMesh.castShadow = true;
    scene.add(frameMesh);

    // Inner brass inlay rim around the 8x8 grid
    const inlayGeo = new THREE.BoxGeometry(8.14, 0.04, 8.14);
    const inlayMat = new THREE.MeshStandardMaterial({
      color: 0x9e7f42,
      roughness: 0.42,
      metalness: 0.72,
      envMapIntensity: 0.55,
    });
    const inlayMesh = new THREE.Mesh(inlayGeo, inlayMat);
    inlayMesh.position.y = 0.19;
    scene.add(inlayMesh);

    // Coordinate labels on frame rim
    const coordMeshes: THREE.Mesh[] = [];
    const coordPlaneGeo = new THREE.PlaneGeometry(0.42, 0.42);
    const coordMatBase = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    for (let i = 0; i < 8; i++) {
      const fileMat = coordMatBase.clone();
      fileMat.map = createCoordinateLabelTexture(FILES[i].toUpperCase(), '#d6cfc2', maxAnisotropy);
      const fileLabelBottom = new THREE.Mesh(coordPlaneGeo, fileMat);
      fileLabelBottom.rotation.x = -Math.PI / 2;
      fileLabelBottom.position.set((i - 3.5) * SQUARE_SIZE, 0.205, 4.30);
      scene.add(fileLabelBottom);
      coordMeshes.push(fileLabelBottom);

      const rankNum = String(i + 1);
      const rankMat = coordMatBase.clone();
      rankMat.map = createCoordinateLabelTexture(rankNum, '#d6cfc2', maxAnisotropy);
      const rankLabelLeft = new THREE.Mesh(coordPlaneGeo, rankMat);
      rankLabelLeft.rotation.x = -Math.PI / 2;
      rankLabelLeft.position.set(-4.30, 0.205, (3.5 - i) * SQUARE_SIZE);
      scene.add(rankLabelLeft);
      coordMeshes.push(rankLabelLeft);
    }

    // 64 Squares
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

    const squareGeo = new THREE.BoxGeometry(SQUARE_SIZE, 0.04, SQUARE_SIZE);
    const squareMeshes = new Map<Square, THREE.Mesh>();
    const clickableSquares: THREE.Object3D[] = [];

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${r + 1}` as Square;
        const isLight = (r + f) % 2 === 1;
        const sqMesh = new THREE.Mesh(squareGeo, isLight ? lightSqMat : darkSqMat);
        const pos = squareToWorld(sq);
        sqMesh.position.set(pos.x, BOARD_SURFACE_Y - 0.02, pos.z);
        sqMesh.receiveShadow = true;
        sqMesh.userData.square = sq;
        scene.add(sqMesh);
        squareMeshes.set(sq, sqMesh);
        clickableSquares.push(sqMesh);
      }
    }

    // Overlay markers (selected, hover, lastMove, legal moves, KOTH center, check)
    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);

    const flatPlaneGeo = new THREE.PlaneGeometry(0.96, 0.96);
    const selectOverlayMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const selectOverlay = new THREE.Mesh(flatPlaneGeo, selectOverlayMat);
    selectOverlay.rotation.x = -Math.PI / 2;
    selectOverlay.position.y = BOARD_SURFACE_Y + 0.006;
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
    hoverOverlay.position.y = BOARD_SURFACE_Y + 0.005;
    hoverOverlay.visible = false;
    overlayGroup.add(hoverOverlay);

    const lastMoveMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const lastFromOverlay = new THREE.Mesh(flatPlaneGeo, lastMoveMat);
    lastFromOverlay.rotation.x = -Math.PI / 2;
    lastFromOverlay.position.y = BOARD_SURFACE_Y + 0.004;
    lastFromOverlay.visible = false;
    const lastToOverlay = lastFromOverlay.clone();
    overlayGroup.add(lastFromOverlay, lastToOverlay);

    // Check Danger Ring
    const checkRingGeo = new THREE.RingGeometry(0.32, 0.46, 32);
    const checkRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const checkRing = new THREE.Mesh(checkRingGeo, checkRingMat);
    checkRing.rotation.x = -Math.PI / 2;
    checkRing.position.y = BOARD_SURFACE_Y + 0.014;
    checkRing.visible = false;
    overlayGroup.add(checkRing);

    // KOTH Center Golden Shrine Markers
    const kothGroup = new THREE.Group();
    const kothRingGeo = new THREE.RingGeometry(0.38, 0.45, 4);
    const kothRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    (['d4', 'e4', 'd5', 'e5'] as Square[]).forEach((sq) => {
      const m = new THREE.Mesh(kothRingGeo, kothRingMat);
      const p = squareToWorld(sq);
      m.position.set(p.x, BOARD_SURFACE_Y + 0.008, p.z);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.PI / 4;
      kothGroup.add(m);
    });
    overlayGroup.add(kothGroup);

    // Iron Fist 5x5 Direct Command Zone perimeter around active King
    const ironFistZoneGroup = new THREE.Group();
    ironFistZoneGroup.visible = false;
    const ironZoneFillMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const ironZoneFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ironZoneFillMat);
    ironZoneFill.rotation.x = -Math.PI / 2;
    ironZoneFill.position.y = BOARD_SURFACE_Y + 0.005;

    const ironEdgeMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const ironEdgeGeo = new THREE.PlaneGeometry(1, 1);
    const ironEdgeTop = new THREE.Mesh(ironEdgeGeo, ironEdgeMat);
    const ironEdgeBottom = new THREE.Mesh(ironEdgeGeo, ironEdgeMat);
    const ironEdgeLeft = new THREE.Mesh(ironEdgeGeo, ironEdgeMat);
    const ironEdgeRight = new THREE.Mesh(ironEdgeGeo, ironEdgeMat);
    [ironEdgeTop, ironEdgeBottom, ironEdgeLeft, ironEdgeRight].forEach((m) => {
      m.rotation.x = -Math.PI / 2;
      m.position.y = BOARD_SURFACE_Y + 0.008;
    });
    ironFistZoneGroup.add(ironZoneFill, ironEdgeTop, ironEdgeBottom, ironEdgeLeft, ironEdgeRight);
    overlayGroup.add(ironFistZoneGroup);

    // Reformer equator divider line & King aura rings
    const reformerGroup = new THREE.Group();
    reformerGroup.visible = false;
    const equatorMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const equatorStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(SQUARE_SIZE * 8, 0.065),
      equatorMat,
    );
    equatorStrip.rotation.x = -Math.PI / 2;
    equatorStrip.position.set(0, BOARD_SURFACE_Y + 0.006, 0);

    const reformerAuraGeo = new THREE.RingGeometry(0.41, 0.49, 32);
    const reformerAuraMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const wReformerAura = new THREE.Mesh(reformerAuraGeo, reformerAuraMat);
    wReformerAura.rotation.x = -Math.PI / 2;
    wReformerAura.position.y = BOARD_SURFACE_Y + 0.007;
    wReformerAura.visible = false;

    const bReformerAura = new THREE.Mesh(reformerAuraGeo, reformerAuraMat);
    bReformerAura.rotation.x = -Math.PI / 2;
    bReformerAura.position.y = BOARD_SURFACE_Y + 0.007;
    bReformerAura.visible = false;

    reformerGroup.add(equatorStrip, wReformerAura, bReformerAura);
    overlayGroup.add(reformerGroup);

    // Legal move marker pool
    const quietDotGeo = new THREE.CircleGeometry(0.15, 24);
    const quietDotMat = new THREE.MeshBasicMaterial({
      color: 0x81b64c,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const captureTargetGeo = new THREE.RingGeometry(0.31, 0.44, 28);
    const captureTargetMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const legalMarkersGroup = new THREE.Group();
    overlayGroup.add(legalMarkersGroup);

    // Masked Setup overlays: veiled rings for player's own hidden pieces + deployment zone tiles
    const ownVeilRingGeo = new THREE.RingGeometry(0.36, 0.43, 24);
    const ownVeilRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ownVeilGroup = new THREE.Group();
    overlayGroup.add(ownVeilGroup);

    const setupTileMat = new THREE.MeshBasicMaterial({
      color: 0x81b64c,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const setupZoneGroup = new THREE.Group();
    overlayGroup.add(setupZoneGroup);

    // Pieces & Contact Shadows
    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);

    let pieceMaterials: PieceMaterialSet = createPieceMaterialSet(
      propsRef.current.theme.whitePieceColor,
      propsRef.current.theme.whiteAccentColor,
      propsRef.current.theme.blackPieceColor,
      propsRef.current.theme.blackAccentColor,
    );

    const contactShadowGeo = new THREE.PlaneGeometry(0.92, 0.92);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    });

    const activePieces = new Map<Square, PieceEntry>();
    let activeAnim: ActiveMoveAnimation | null = null;
    const vfx = new BattleVfxManager(scene, BOARD_SURFACE_Y);

    const removePieceAt = (sq: Square) => {
      const entry = activePieces.get(sq);
      if (!entry) return;
      piecesGroup.remove(entry.mesh);
      piecesGroup.remove(entry.shadow);
      activePieces.delete(sq);
    };

    const spawnPieceAt = (sq: Square, type: PieceSymbol, color: Color, forceRevealed = false) => {
      removePieceAt(sq);
      const { mode: curMode, unrevealedSquares: unrev, viewerColor: viewClr, revealAll: revAll } =
        propsRef.current;
      const isHungryKing = curMode === 'hungry-kings' && type === 'k';
      const isMasked =
        !forceRevealed &&
        curMode === 'masked-setup' &&
        !revAll &&
        color !== viewClr &&
        unrev.includes(sq);
      const mesh = createChessPieceMesh(
        type,
        color,
        pieceMaterials,
        isMasked ? 'masked' : isHungryKing ? 'hungry-king' : 'standard',
      );
      const pos = squareToWorld(sq);
      mesh.position.copy(pos);

      const shadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(pos.x, BOARD_SURFACE_Y + 0.002, pos.z);

      piecesGroup.add(shadow, mesh);
      activePieces.set(sq, {
        mesh,
        shadow,
        type,
        color,
        square: sq,
        targetPos: pos.clone(),
        isHungryKing,
        isMasked,
      });
    };

    const reconcileWithFen = (fenStr: string, skipSquares: Set<Square> = new Set()) => {
      const boardParser = new Chess(fenStr, { skipValidation: true });
      const board = boardParser.board();
      const desired = new Map<Square, { type: PieceSymbol; color: Color }>();

      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const cell = board[r][f];
          if (cell) {
            const sq = `${FILES[f]}${8 - r}` as Square;
            desired.set(sq, { type: cell.type, color: cell.color });
          }
        }
      }

      const { mode: curMode, unrevealedSquares: unrev, viewerColor: viewClr, revealAll: revAll } =
        propsRef.current;
      const hungryMode = curMode === 'hungry-kings';
      const unrevSet = new Set(unrev);
      for (const sq of Array.from(activePieces.keys())) {
        if (skipSquares.has(sq)) continue;
        const want = desired.get(sq);
        const have = activePieces.get(sq)!;
        const wantHungry = hungryMode && want?.type === 'k';
        const wantMasked =
          Boolean(want) &&
          curMode === 'masked-setup' &&
          !revAll &&
          want!.color !== viewClr &&
          unrevSet.has(sq);
        if (
          !want ||
          want.type !== have.type ||
          want.color !== have.color ||
          Boolean(have.isHungryKing) !== wantHungry ||
          Boolean(have.isMasked) !== wantMasked
        ) {
          removePieceAt(sq);
        } else {
          have.isToppled = false;
          have.mesh.rotation.set(0, 0, 0);
          have.targetPos.copy(squareToWorld(sq));
          have.mesh.position.x = have.targetPos.x;
          have.mesh.position.z = have.targetPos.z;
          have.shadow.position.set(have.targetPos.x, BOARD_SURFACE_Y + 0.002, have.targetPos.z);
        }
      }

      for (const [sq, want] of desired.entries()) {
        if (skipSquares.has(sq)) continue;
        if (!activePieces.has(sq)) {
          spawnPieceAt(sq, want.type, want.color);
        }
      }
    };

    const syncBoardFromFen = (newFen: string, moveEvt: BattleMoveEvent | null, shouldAnimate = true) => {
      // Complete any previous animation immediately before starting new one
      if (activeAnim) {
        const prevAttacker = activePieces.get(activeAnim.pieceKey);
        const orphanVictim = prevAttacker?.mesh.userData.pendingVictim as PieceEntry | undefined;
        if (prevAttacker && orphanVictim) {
          piecesGroup.remove(orphanVictim.mesh);
          piecesGroup.remove(orphanVictim.shadow);
          delete prevAttacker.mesh.userData.pendingVictim;
        }
        activeAnim = null;
      }

      if (!moveEvt) {
        prevMoveIdRef.current = -1;
        reconcileWithFen(newFen);
        return;
      }
      if (!shouldAnimate) {
        prevMoveIdRef.current = moveEvt.id;
        reconcileWithFen(newFen);
        return;
      }
      if (moveEvt.id === prevMoveIdRef.current) {
        reconcileWithFen(newFen);
        return;
      }
      prevMoveIdRef.current = moveEvt.id;

      const movingPiece = activePieces.get(moveEvt.from);
      if (!movingPiece) {
        reconcileWithFen(newFen);
        return;
      }

      // If promotion or Masked Setup first-move reveal happened, upgrade mesh before animating
      if (moveEvt.isPromotion && moveEvt.promotionPiece) {
        const fromPos = movingPiece.mesh.position.clone();
        spawnPieceAt(moveEvt.from, moveEvt.promotionPiece, moveEvt.color, true);
        const upgraded = activePieces.get(moveEvt.from)!;
        upgraded.mesh.position.copy(fromPos);
      } else if (movingPiece.isMasked) {
        const fromPos = movingPiece.mesh.position.clone();
        spawnPieceAt(moveEvt.from, moveEvt.piece, moveEvt.color, true);
        const revealed = activePieces.get(moveEvt.from)!;
        revealed.mesh.position.copy(fromPos);
      }

      const attacker = activePieces.get(moveEvt.from)!;
      activePieces.delete(moveEvt.from);

      // Handle en passant & jump-capture (Bishop Checkers) captured piece square
      const capturedSq =
        moveEvt.capturedSquare ??
        (moveEvt.isEnPassant && moveEvt.enPassantSquare ? moveEvt.enPassantSquare : moveEvt.to);
      const capturedEntry = moveEvt.captured ? activePieces.get(capturedSq) : undefined;

      // Temporarily park moving piece under its destination key
      // Keep captured piece in place until impact moment!
      const tempCaptured = capturedEntry;
      if (tempCaptured && capturedSq !== moveEvt.to) {
        // En passant: target square is empty, pawn is at capturedSq
      } else if (tempCaptured && capturedSq === moveEvt.to) {
        // Store under a temporary sentinel or handle via activeAnim
        activePieces.delete(moveEvt.to);
      }

      attacker.square = moveEvt.to;
      attacker.targetPos.copy(squareToWorld(moveEvt.to));
      activePieces.set(moveEvt.to, attacker);

      // Also keep capturedEntry accessible for impact destruction
      if (tempCaptured) {
        // Put back in scene (already in piecesGroup), we will remove its mesh on impact!
        if (capturedSq !== moveEvt.to) {
          activePieces.delete(capturedSq);
        }
      }

      // Handle castling rook
      let rookFromPos: THREE.Vector3 | undefined;
      let rookToPos: THREE.Vector3 | undefined;
      if (moveEvt.isCastle && moveEvt.castleRookFrom && moveEvt.castleRookTo) {
        const rook = activePieces.get(moveEvt.castleRookFrom);
        if (rook) {
          activePieces.delete(moveEvt.castleRookFrom);
          rook.square = moveEvt.castleRookTo;
          rookFromPos = rook.mesh.position.clone();
          rookToPos = squareToWorld(moveEvt.castleRookTo);
          rook.targetPos.copy(rookToPos);
          activePieces.set(moveEvt.castleRookTo, rook);
        }
      }

      // Reconcile any other squares (not involved in the animation)
      const skip = new Set<Square>([moveEvt.to]);
      if (moveEvt.castleRookTo) skip.add(moveEvt.castleRookTo);
      if (moveEvt.atomicExplodedSquares) {
        moveEvt.atomicExplodedSquares.forEach((s) => skip.add(s));
      }
      reconcileWithFen(newFen, skip);

      const capturedColorHex =
        moveEvt.capturedColor === 'w'
          ? propsRef.current.theme.whitePieceColor
          : propsRef.current.theme.blackPieceColor;

      // Attach tempCaptured reference onto userData for clean impact shatter
      if (tempCaptured) {
        attacker.mesh.userData.pendingVictim = tempCaptured;
      }

      const toPos = squareToWorld(moveEvt.to);
      const impactPos = squareToWorld(capturedSq);
      const isJumpOver = Boolean(moveEvt.capturedSquare && moveEvt.capturedSquare !== moveEvt.to);
      const animStyle = propsRef.current.pieceAnimStyle;
      const baseDuration =
        animStyle === 'lightning-dash'
          ? moveEvt.captured
            ? 0.28
            : 0.16
          : animStyle === 'heroic-leap'
            ? moveEvt.captured
              ? 0.50
              : 0.36
            : animStyle === 'meteor-slam'
              ? moveEvt.captured
                ? 0.52
                : 0.38
              : moveEvt.captured
                ? 0.42
                : 0.24;

      activeAnim = {
        pieceKey: moveEvt.to,
        fromPos: attacker.mesh.position.clone(),
        toPos,
        impactPos,
        impactThreshold: animStyle === 'meteor-slam' ? 0.86 : isJumpOver ? 0.48 : 0.72,
        progress: 0,
        duration: baseDuration,
        isKnight: moveEvt.piece === 'n' || isJumpOver,
        isCapture: Boolean(moveEvt.captured),
        impactTriggered: false,
        capturedKey: tempCaptured ? capturedSq : undefined,
        capturedColorHex,
        atomicSquares: moveEvt.atomicExplodedSquares,
        castleRookFrom: moveEvt.castleRookFrom,
        castleRookTo: moveEvt.castleRookTo,
        castleRookFromPos: rookFromPos,
        castleRookToPos: rookToPos,
        animStyle,
        evolvedTo: moveEvt.evolvedTo,
        evolvedColor: moveEvt.color,
      };

      envManager.triggerSpectatorReaction(
        toPos,
        Boolean(moveEvt.captured || moveEvt.isCheck || moveEvt.isCheckmate),
      );

      // Optional dynamic battle camera zoom toward impact square
      if (moveEvt.captured && propsRef.current.battleCamEnabled) {
        const baseCam = getCameraTargetForPreset(
          propsRef.current.cameraPreset,
          propsRef.current.flipped,
        );
        _camDesired.copy(toPos).lerp(baseCam, 0.72);
        _camDesired.y = Math.max(4.3, baseCam.y - 1.1);
        scriptedCameraTarget.copy(_camDesired);
        scriptedCameraActive = true;
        battleCamRestoreTimer = 1.05;
      }

      if (moveEvt.isCheckmate || moveEvt.kothVictory || moveEvt.threeCheckVictory) {
        vfx.triggerVictoryBurst(toPos, propsRef.current.vfxStyle.primaryColor);
      }
    };

    const updateHighlights = () => {
      const {
        selectedSquare: sel,
        legalTargets: targets,
        lastMove: lm,
        checkedKingSquare: chkSq,
        mode: curMode,
        fen: curFen,
      } = propsRef.current;

      kothGroup.visible = curMode === 'king-of-the-hill';

      if (curMode === 'iron-fist') {
        const parts = curFen.split(' ');
        const rows = (parts[0] || '').split('/');
        const targetChar = parts[1] === 'b' ? 'k' : 'K';
        let kf = -1;
        let kr = -1;
        for (let rIdx = 0; rIdx < rows.length && kf < 0; rIdx++) {
          let fIdx = 0;
          for (const ch of rows[rIdx]) {
            if (ch >= '1' && ch <= '8') {
              fIdx += parseInt(ch, 10);
            } else {
              if (ch === targetChar) {
                kf = fIdx;
                kr = 7 - rIdx;
                break;
              }
              fIdx += 1;
            }
          }
        }
        if (kf >= 0 && kr >= 0) {
          const minF = Math.max(0, kf - 2);
          const maxF = Math.min(7, kf + 2);
          const minR = Math.max(0, kr - 2);
          const maxR = Math.min(7, kr + 2);
          const cx = ((minF + maxF) / 2 - 3.5) * SQUARE_SIZE;
          const cz = (3.5 - (minR + maxR) / 2) * SQUARE_SIZE;
          const w = (maxF - minF + 1) * SQUARE_SIZE;
          const d = (maxR - minR + 1) * SQUARE_SIZE;
          const t = 0.055;

          ironZoneFill.position.set(cx, BOARD_SURFACE_Y + 0.005, cz);
          ironZoneFill.scale.set(w, d, 1);

          ironEdgeTop.position.set(cx, BOARD_SURFACE_Y + 0.008, cz - d / 2 + t / 2);
          ironEdgeTop.scale.set(w, t, 1);

          ironEdgeBottom.position.set(cx, BOARD_SURFACE_Y + 0.008, cz + d / 2 - t / 2);
          ironEdgeBottom.scale.set(w, t, 1);

          ironEdgeLeft.position.set(cx - w / 2 + t / 2, BOARD_SURFACE_Y + 0.008, cz);
          ironEdgeLeft.scale.set(t, d, 1);

          ironEdgeRight.position.set(cx + w / 2 - t / 2, BOARD_SURFACE_Y + 0.008, cz);
          ironEdgeRight.scale.set(t, d, 1);

          ironFistZoneGroup.visible = true;
        } else {
          ironFistZoneGroup.visible = false;
        }
      } else {
        ironFistZoneGroup.visible = false;
      }

      if (curMode === 'reformer') {
        const boardParser = new Chess(curFen, { skipValidation: true });
        const activeTurn: Color = curFen.split(' ')[1] === 'b' ? 'b' : 'w';
        const wKings = boardParser.findPiece({ type: 'k', color: 'w' });
        const bKings = boardParser.findPiece({ type: 'k', color: 'b' });
        const wKingSq = wKings[0];
        const bKingSq = bKings[0];
        const wCrossed = Boolean(wKingSq && parseInt(wKingSq[1], 10) >= 5);
        const bCrossed = Boolean(bKingSq && parseInt(bKingSq[1], 10) <= 4);

        if (wCrossed && wKingSq) {
          const p = squareToWorld(wKingSq, _tmpPos);
          wReformerAura.position.set(p.x, BOARD_SURFACE_Y + 0.007, p.z);
          wReformerAura.visible = true;
        } else {
          wReformerAura.visible = false;
        }

        if (bCrossed && bKingSq) {
          const p = squareToWorld(bKingSq, _tmpPos);
          bReformerAura.position.set(p.x, BOARD_SURFACE_Y + 0.007, p.z);
          bReformerAura.visible = true;
        } else {
          bReformerAura.visible = false;
        }

        const activeCrossed = activeTurn === 'w' ? wCrossed : bCrossed;
        equatorMat.color.setHex(activeCrossed ? 0x10b981 : 0xf59e0b);
        reformerGroup.visible = true;
      } else {
        reformerGroup.visible = false;
      }

      if (sel) {
        const p = squareToWorld(sel, _tmpPos);
        selectOverlay.position.set(p.x, BOARD_SURFACE_Y + 0.006, p.z);
        selectOverlay.visible = true;
      } else {
        selectOverlay.visible = false;
      }

      if (lm) {
        const pf = squareToWorld(lm.from, _tmpPos);
        lastFromOverlay.position.set(pf.x, BOARD_SURFACE_Y + 0.004, pf.z);
        lastFromOverlay.visible = true;
        const pt = squareToWorld(lm.to, _tmpPos);
        lastToOverlay.position.set(pt.x, BOARD_SURFACE_Y + 0.004, pt.z);
        lastToOverlay.visible = true;
      } else {
        lastFromOverlay.visible = false;
        lastToOverlay.visible = false;
      }

      if (chkSq) {
        const pk = squareToWorld(chkSq, _tmpPos);
        checkRing.position.set(pk.x, BOARD_SURFACE_Y + 0.014, pk.z);
        checkRing.visible = true;
      } else {
        checkRing.visible = false;
      }

      // Rebuild legal markers
      while (legalMarkersGroup.children.length > 0) {
        legalMarkersGroup.remove(legalMarkersGroup.children[0]);
      }
      for (const t of targets) {
        const p = squareToWorld(t.to, _tmpPos);
        const marker = new THREE.Mesh(
          t.isCapture ? captureTargetGeo : quietDotGeo,
          t.isCapture ? captureTargetMat : quietDotMat,
        );
        marker.rotation.x = -Math.PI / 2;
        marker.position.set(p.x, BOARD_SURFACE_Y + 0.012, p.z);
        legalMarkersGroup.add(marker);
      }

      // Masked Setup: setup zone tiles + subtle ring around player's own unrevealed pieces
      while (setupZoneGroup.children.length > 0) {
        setupZoneGroup.remove(setupZoneGroup.children[0]);
      }
      for (const sq of propsRef.current.setupHighlightSquares) {
        const p = squareToWorld(sq, _tmpPos);
        const tile = new THREE.Mesh(flatPlaneGeo, setupTileMat);
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(p.x, BOARD_SURFACE_Y + 0.005, p.z);
        setupZoneGroup.add(tile);
      }

      while (ownVeilGroup.children.length > 0) {
        ownVeilGroup.remove(ownVeilGroup.children[0]);
      }
      if (curMode === 'masked-setup' && !propsRef.current.revealAll) {
        const boardParser = new Chess(curFen, { skipValidation: true });
        for (const sq of propsRef.current.unrevealedSquares) {
          const pc = boardParser.get(sq);
          if (pc && pc.color === propsRef.current.viewerColor) {
            const p = squareToWorld(sq, _tmpPos);
            const ring = new THREE.Mesh(ownVeilRingGeo, ownVeilRingMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(p.x, BOARD_SURFACE_Y + 0.011, p.z);
            ownVeilGroup.add(ring);
          }
        }
      }
    };

    const applyTheme = (t: BoardThemeConfig) => {
      if (propsRef.current.arenaBgId === 'studio') {
        scene.background = new THREE.Color(t.arenaBg);
        scene.fog = new THREE.FogExp2(t.fogColor, 0.022);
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
      scriptedCameraTarget.copy(getCameraTargetForPreset(preset, isFlipped));
      scriptedCameraActive = true;
      battleCamRestoreTimer = 0;
    };

    sceneApiRef.current = {
      syncBoardFromFen,
      updateHighlights,
      applyTheme,
      applyEnvironment,
      triggerCameraPreset,
    };

    // Initial board build (mark any pre-existing lastMove as already applied on mount)
    prevMoveIdRef.current = propsRef.current.lastMove?.id ?? -1;
    reconcileWithFen(propsRef.current.fen);
    updateHighlights();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for Click & Hover
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTime = 0;

    const getSquareFromEvent = (clientX: number, clientY: number): Square | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayMouse, camera);

      // Intersect both board squares AND piece meshes so clicking directly on a piece selects its square!
      const pieceObjects: THREE.Object3D[] = [];
      activePieces.forEach((entry) => pieceObjects.push(entry.mesh));

      const pieceHits = raycaster.intersectObjects(pieceObjects, true);
      if (pieceHits.length > 0) {
        let obj: THREE.Object3D | null = pieceHits[0].object;
        while (obj && obj.parent && obj.parent !== piecesGroup) {
          obj = obj.parent;
        }
        for (const [sq, entry] of activePieces.entries()) {
          if (entry.mesh === obj) return sq;
        }
      }

      const sqHits = raycaster.intersectObjects(clickableSquares, false);
      if (sqHits.length > 0) {
        return sqHits[0].object.userData.square as Square;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // Ignore orbit drags
      const sq = getSquareFromEvent(e.clientX, e.clientY);
      if (sq) {
        onSquareClickRef.current(sq);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 35) return;
      lastHoverTime = now;
      const sq = getSquareFromEvent(e.clientX, e.clientY);
      if (sq) {
        const p = squareToWorld(sq, _tmpPos);
        hoverOverlay.position.set(p.x, BOARD_SURFACE_Y + 0.005, p.z);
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

    // ResizeObserver for smooth layout / Zen mode transitions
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

    // Animation loop (Software WebGL paced with afterDraw)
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

      // 1. Update Active Move / Battle Capture Animation
      if (activeAnim) {
        const anim = activeAnim;
        anim.progress += dt / anim.duration;
        const t = Math.min(1, anim.progress);
        const entry = activePieces.get(anim.pieceKey);

        if (entry) {
          if (anim.animStyle === 'lightning-dash') {
            const ease = 1 - Math.pow(1 - t, 5);
            entry.mesh.position.lerpVectors(anim.fromPos, anim.toPos, ease);
            entry.mesh.position.y = BOARD_SURFACE_Y + Math.sin(t * Math.PI) * 0.24;
            entry.mesh.rotation.y = t * Math.PI * 2;
          } else if (anim.animStyle === 'heroic-leap') {
            const ease = 1 - Math.pow(1 - t, 3);
            entry.mesh.position.lerpVectors(anim.fromPos, anim.toPos, ease);
            const arcH = anim.isCapture ? 2.15 : 1.55;
            entry.mesh.position.y = BOARD_SURFACE_Y + Math.sin(t * Math.PI) * arcH;
            const dx = anim.toPos.x - anim.fromPos.x;
            const dz = anim.toPos.z - anim.fromPos.z;
            const tilt = Math.sin(t * Math.PI) * 0.28;
            entry.mesh.rotation.x = dz * tilt * 0.22;
            entry.mesh.rotation.z = -dx * tilt * 0.22;
          } else if (anim.animStyle === 'meteor-slam') {
            if (t < 0.72) {
              const p = t / 0.72;
              const horiz = 1 - Math.pow(1 - p, 2);
              entry.mesh.position.lerpVectors(anim.fromPos, anim.toPos, horiz);
              entry.mesh.position.y = BOARD_SURFACE_Y + Math.sin(p * Math.PI * 0.55) * 2.55;
            } else {
              const drop = (t - 0.72) / 0.28;
              const dropCurve = drop * drop;
              entry.mesh.position.copy(anim.toPos);
              entry.mesh.position.y = BOARD_SURFACE_Y + (1 - dropCurve) * 2.45;
            }
          } else {
            // Classic smooth glide
            const ease = 1 - Math.pow(1 - t, 3);
            entry.mesh.position.lerpVectors(anim.fromPos, anim.toPos, ease);
            const arcHeight = anim.isKnight ? 1.35 : anim.isCapture ? 0.95 : 0.25;
            entry.mesh.position.y = BOARD_SURFACE_Y + Math.sin(t * Math.PI) * arcHeight;
            if (anim.isCapture) {
              const dx = anim.toPos.x - anim.fromPos.x;
              const dz = anim.toPos.z - anim.fromPos.z;
              const lunge = Math.sin(t * Math.PI) * 0.24;
              entry.mesh.rotation.x = dz * lunge * 0.25;
              entry.mesh.rotation.z = -dx * lunge * 0.25;
            }
          }

          entry.shadow.position.set(entry.mesh.position.x, BOARD_SURFACE_Y + 0.002, entry.mesh.position.z);

          // Trigger shatter/VFX at impact moment
          if (anim.isCapture && !anim.impactTriggered && t >= anim.impactThreshold) {
            anim.impactTriggered = true;
            const victim = entry.mesh.userData.pendingVictim as PieceEntry | undefined;
            if (victim) {
              piecesGroup.remove(victim.mesh);
              piecesGroup.remove(victim.shadow);
              delete entry.mesh.userData.pendingVictim;
            }

            if (anim.atomicSquares && anim.atomicSquares.length > 0) {
              vfx.triggerAtomicBlast(anim.impactPos, propsRef.current.vfxStyle);
              for (const expSq of anim.atomicSquares) {
                removePieceAt(expSq);
              }
            } else {
              vfx.triggerCaptureEffect(
                anim.impactPos,
                anim.capturedColorHex || '#e5e7eb',
                propsRef.current.vfxStyle,
                anim.animStyle === 'meteor-slam' ? 1.35 : 1.15,
              );
              if (anim.evolvedTo && anim.evolvedColor) {
                vfx.triggerVictoryBurst(anim.impactPos, 0x10b981);
                const curPos = entry.mesh.position.clone();
                const curRotY = entry.mesh.rotation.y;
                spawnPieceAt(anim.pieceKey, anim.evolvedTo, anim.evolvedColor, true);
                const morphed = activePieces.get(anim.pieceKey);
                if (morphed) {
                  morphed.mesh.position.copy(curPos);
                  morphed.mesh.rotation.y = curRotY;
                }
              }
            }
          }
        }

        // Castling rook simultaneous glide
        if (anim.castleRookTo && anim.castleRookFromPos && anim.castleRookToPos) {
          const rook = activePieces.get(anim.castleRookTo);
          if (rook) {
            const ease = 1 - Math.pow(1 - t, 3);
            rook.mesh.position.lerpVectors(anim.castleRookFromPos, anim.castleRookToPos, ease);
            rook.mesh.position.y = BOARD_SURFACE_Y + Math.sin(t * Math.PI) * 0.35;
            rook.shadow.position.set(rook.mesh.position.x, BOARD_SURFACE_Y + 0.002, rook.mesh.position.z);
          }
        }

        if (t >= 1) {
          if (entry) {
            entry.mesh.position.copy(anim.toPos);
            entry.mesh.rotation.set(0, 0, 0);
            entry.shadow.position.set(anim.toPos.x, BOARD_SURFACE_Y + 0.002, anim.toPos.z);
          }
          if (anim.castleRookTo && anim.castleRookToPos) {
            const rook = activePieces.get(anim.castleRookTo);
            if (rook) {
              rook.mesh.position.copy(anim.castleRookToPos);
              rook.shadow.position.set(
                anim.castleRookToPos.x,
                BOARD_SURFACE_Y + 0.002,
                anim.castleRookToPos.z,
              );
            }
          }
          activeAnim = null;
          // Final safety reconcile
          reconcileWithFen(propsRef.current.fen);
        }
      }

      // 2. Smooth piece selection lift & checkmate defeated king topple
      const selSq = propsRef.current.selectedSquare;
      const defKingSq = propsRef.current.defeatedKingSquare;

      activePieces.forEach((entry, sq) => {
        if (activeAnim && (sq === activeAnim.pieceKey || sq === activeAnim.castleRookTo)) return;

        const isSelected = sq === selSq;
        const desiredY = isSelected ? BOARD_SURFACE_Y + 0.24 + Math.sin(elapsed * 5) * 0.03 : BOARD_SURFACE_Y;
        entry.mesh.position.y = THREE.MathUtils.damp(entry.mesh.position.y, desiredY, 14, dt);

        if (defKingSq && sq === defKingSq) {
          entry.mesh.rotation.z = THREE.MathUtils.damp(entry.mesh.rotation.z, Math.PI / 2.2, 7, dt);
          entry.mesh.position.y = THREE.MathUtils.damp(entry.mesh.position.y, BOARD_SURFACE_Y + 0.14, 7, dt);
        } else {
          entry.mesh.rotation.z = THREE.MathUtils.damp(entry.mesh.rotation.z, 0, 12, dt);
        }
      });

      // 3. Pulse check ring & legal capture rings subtly
      if (checkRing.visible) {
        const pulse = 0.94 + Math.sin(elapsed * 7) * 0.1;
        checkRing.scale.setScalar(pulse);
      }

      // 4. Update Battle VFX particles, shards & 3D Environment spectators/flames
      vfx.update(dt);
      envManager.update(dt, elapsed);

      // 5. Scripted Camera Preset / Battle Cam Return
      if (battleCamRestoreTimer > 0) {
        battleCamRestoreTimer -= dt;
        if (battleCamRestoreTimer <= 0) {
          scriptedCameraTarget.copy(
            getCameraTargetForPreset(propsRef.current.cameraPreset, propsRef.current.flipped),
          );
          scriptedCameraActive = true;
        }
      }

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

      // Apply camera impact shake cleanly during render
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
      controls.dispose();
      vfx.dispose();
      envManager.dispose();
      envTex.dispose();
      lightSqTex.dispose();
      darkSqTex.dispose();
      frameMat.map?.dispose();
      contactShadowMat.map?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  // Sync FEN + Battle Move Animation + Variant King / Masked Piece Appearance
  useEffect(() => {
    sceneApiRef.current?.syncBoardFromFen(fen, lastMove, animateMove);
  }, [fen, lastMove, mode, animateMove, unrevealedSquares, viewerColor, revealAll]);

  // Sync Selection, Legal Moves, Check, KOTH, Iron Fist & Masked Setup Markers
  useEffect(() => {
    sceneApiRef.current?.updateHighlights();
  }, [
    selectedSquare,
    legalTargets,
    lastMove,
    checkedKingSquare,
    mode,
    fen,
    unrevealedSquares,
    viewerColor,
    revealAll,
    setupHighlightSquares,
  ]);

  // Sync Board 3D Material Theme
  useEffect(() => {
    sceneApiRef.current?.applyTheme(theme);
  }, [theme]);

  // Sync Arena Background Environment
  useEffect(() => {
    sceneApiRef.current?.applyEnvironment(arenaBgId, theme);
  }, [arenaBgId, theme]);

  // Sync Camera Preset or Board Flip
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
      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1c1b18] text-center p-6">
          <p className="text-base font-semibold text-white mb-2">3D context temporarily suspended</p>
          <p className="text-sm text-[#a6a29a]">Refresh the page or wait for WebGL to recover.</p>
        </div>
      )}
    </div>
  );
}
