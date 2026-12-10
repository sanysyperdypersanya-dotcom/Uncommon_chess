import * as THREE from 'three';
import type { Color, PieceSymbol } from 'chess.js';

export interface PieceMaterialSet {
  whiteBody: THREE.MeshPhysicalMaterial;
  whiteAccent: THREE.MeshStandardMaterial;
  blackBody: THREE.MeshPhysicalMaterial;
  blackAccent: THREE.MeshStandardMaterial;
  felt: THREE.MeshStandardMaterial;
  hungryGem: THREE.MeshPhysicalMaterial;
}

export function createPieceMaterialSet(
  whiteColor: string,
  whiteAccent: string,
  blackColor: string,
  blackAccent: string,
): PieceMaterialSet {
  return {
    whiteBody: new THREE.MeshPhysicalMaterial({
      color: whiteColor,
      roughness: 0.56,
      metalness: 0.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.48,
      envMapIntensity: 0.26,
    }),
    whiteAccent: new THREE.MeshStandardMaterial({
      color: whiteAccent,
      roughness: 0.30,
      metalness: 0.16,
      envMapIntensity: 0.34,
    }),
    blackBody: new THREE.MeshPhysicalMaterial({
      color: blackColor,
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: 0.14,
      clearcoatRoughness: 0.40,
      envMapIntensity: 0.36,
    }),
    blackAccent: new THREE.MeshStandardMaterial({
      color: blackAccent,
      roughness: 0.26,
      metalness: 0.18,
      envMapIntensity: 0.42,
    }),
    felt: new THREE.MeshStandardMaterial({
      color: 0x1a3824,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12,
    }),
    hungryGem: new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.48,
      roughness: 0.14,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.65,
    }),
  };
}

function makeLathe(points: Array<[number, number]>, segments = 36): THREE.LatheGeometry {
  const vecs = points.map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved beveled castle merlon (arc segment) rotated to sit horizontally on the Rook parapet.
 */
function makeRookCrenelGeometry(): THREE.ExtrudeGeometry {
  const rIn = 0.205;
  const rOut = 0.302;
  const halfArc = 0.29;
  const shape = new THREE.Shape();

  const startAngle = Math.PI / 2 - halfArc;
  const endAngle = Math.PI / 2 + halfArc;
  shape.moveTo(Math.cos(startAngle) * rIn, Math.sin(startAngle) * rIn);
  shape.lineTo(Math.cos(startAngle) * rOut, Math.sin(startAngle) * rOut);
  shape.absarc(0, 0, rOut, startAngle, endAngle, false);
  shape.lineTo(Math.cos(endAngle) * rIn, Math.sin(endAngle) * rIn);
  shape.absarc(0, 0, rIn, endAngle, startAngle, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.125,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.011,
    bevelThickness: 0.013,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Carved Staunton Bishop mitre dome with a smooth diagonal cleft indented along the front-right.
 */
function makeBishopMitreGeometry(): THREE.LatheGeometry {
  const profile: Array<[number, number]> = [
    [0.0, 0.87],
    [0.165, 0.88],
    [0.198, 0.92],
    [0.218, 0.965],
    [0.224, 1.01],
    [0.216, 1.055],
    [0.196, 1.10],
    [0.168, 1.145],
    [0.132, 1.19],
    [0.092, 1.23],
    [0.052, 1.262],
    [0.026, 1.28],
    [0.0, 1.285],
  ];

  const geo = makeLathe(profile, 44);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Angled diagonal cleft plane facing front-right camera view
    const u = z * 0.90 + x * 0.43;
    const d = y - 1.075 - 0.92 * u;
    const halfWidth = 0.048;

    if (u > 0.015 && Math.abs(d) < halfWidth && y > 0.935 && y < 1.245) {
      const bell = Math.cos((d / halfWidth) * (Math.PI / 2));
      const sideFade = Math.min(1, (u - 0.015) / 0.085);
      const radialFactor = 1 - 0.48 * bell * sideFade;
      pos.setX(i, x * radialFactor);
      pos.setZ(i, z * radialFactor);
    }
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled Cross Pattée for the King's crown finial.
 */
function makeKingCrossGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Bottom pedestal tang -> flared lower arm -> waist -> left arm -> top arm -> right arm
  s.moveTo(-0.042, 0.0);
  s.lineTo(0.042, 0.0);
  s.lineTo(0.036, 0.075);
  s.lineTo(0.095, 0.082);
  s.lineTo(0.105, 0.145);
  s.lineTo(0.036, 0.138);
  s.lineTo(0.048, 0.228);
  s.lineTo(-0.048, 0.228);
  s.lineTo(-0.036, 0.138);
  s.lineTo(-0.105, 0.145);
  s.lineTo(-0.095, 0.082);
  s.lineTo(-0.036, 0.075);
  s.closePath();

  const depth = 0.046;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.011,
    bevelThickness: 0.011,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

// Shared cached geometries so all pieces share minimal GPU buffers
interface SharedPieceGeometries {
  feltPad: THREE.CylinderGeometry;
  pawnBody: THREE.LatheGeometry;
  pawnBaseRing: THREE.TorusGeometry;
  pawnCollar: THREE.TorusGeometry;
  pawnUpperLip: THREE.TorusGeometry;
  pawnHead: THREE.SphereGeometry;
  rookBody: THREE.LatheGeometry;
  rookBaseRing: THREE.TorusGeometry;
  rookCollar: THREE.TorusGeometry;
  rookCrenel: THREE.ExtrudeGeometry;
  rookInnerCap: THREE.CylinderGeometry;
  knightBase: THREE.LatheGeometry;
  knightBaseRing: THREE.TorusGeometry;
  knightCollar: THREE.TorusGeometry;
  knightHead: THREE.ExtrudeGeometry;
  knightMuzzle: THREE.ExtrudeGeometry;
  knightMane: THREE.ExtrudeGeometry;
  knightEar: THREE.ConeGeometry;
  bishopBody: THREE.LatheGeometry;
  bishopBaseRing: THREE.TorusGeometry;
  bishopCollar: THREE.TorusGeometry;
  bishopMitre: THREE.LatheGeometry;
  bishopFinial: THREE.LatheGeometry;
  queenBody: THREE.LatheGeometry;
  queenBaseRing: THREE.TorusGeometry;
  queenCollar: THREE.TorusGeometry;
  queenCrownRing: THREE.LatheGeometry;
  queenInnerDome: THREE.SphereGeometry;
  queenSpikePearl: THREE.LatheGeometry;
  queenOrb: THREE.LatheGeometry;
  kingBody: THREE.LatheGeometry;
  kingBaseRing: THREE.TorusGeometry;
  kingCollar: THREE.TorusGeometry;
  kingCrownBase: THREE.LatheGeometry;
  kingCrownDome: THREE.SphereGeometry;
  kingCrossOrb: THREE.SphereGeometry;
  kingCross: THREE.ExtrudeGeometry;
  hungryKingBody: THREE.LatheGeometry;
  hungryKingMawRing: THREE.LatheGeometry;
  hungryKingFang: THREE.ConeGeometry;
  hungryKingBlade: THREE.ExtrudeGeometry;
  hungryKingGem: THREE.OctahedronGeometry;
  maskedBody: THREE.LatheGeometry;
  maskedBaseRing: THREE.TorusGeometry;
  maskedCollar: THREE.TorusGeometry;
  maskedHoodCap: THREE.LatheGeometry;
  maskedCrest: THREE.OctahedronGeometry;
}

function makeHungryBladeGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.042, 0.0);
  s.lineTo(0.042, 0.0);
  s.lineTo(0.056, 0.12);
  s.lineTo(0.0, 0.27);
  s.lineTo(-0.056, 0.12);
  s.closePath();

  const depth = 0.026;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

let cachedGeos: SharedPieceGeometries | null = null;

function getSharedGeometries(): SharedPieceGeometries {
  if (cachedGeos) return cachedGeos;

  // Sculpted Knight Head Core (origin at neck center, base at y = -0.34, facing +X)
  const headShape = new THREE.Shape();
  headShape.moveTo(-0.18, -0.34);
  headShape.lineTo(0.18, -0.34);
  headShape.quadraticCurveTo(0.22, -0.14, 0.13, 0.04); // sculpted chest & throat
  headShape.quadraticCurveTo(0.20, 0.06, 0.25, 0.08); // jaw undercut
  headShape.lineTo(0.35, 0.13); // lower snout
  headShape.quadraticCurveTo(0.38, 0.22, 0.29, 0.27); // nose tip
  headShape.lineTo(0.15, 0.34); // bridge
  headShape.quadraticCurveTo(0.08, 0.42, 0.01, 0.45); // brow
  headShape.quadraticCurveTo(-0.10, 0.47, -0.15, 0.39); // crown
  headShape.quadraticCurveTo(-0.26, 0.12, -0.21, -0.20); // arched neck back
  headShape.closePath();

  const headDepth = 0.14;
  const knightHead = new THREE.ExtrudeGeometry(headShape, {
    depth: headDepth,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.044,
    bevelThickness: 0.044,
  });
  knightHead.translate(0, 0, -headDepth / 2);
  knightHead.computeVertexNormals();

  // Tapered forward muzzle & bridge layer (narrower laterally for 3D depth)
  const muzzleShape = new THREE.Shape();
  muzzleShape.moveTo(0.10, 0.06);
  muzzleShape.lineTo(0.34, 0.135);
  muzzleShape.quadraticCurveTo(0.385, 0.21, 0.29, 0.265);
  muzzleShape.lineTo(0.11, 0.34);
  muzzleShape.quadraticCurveTo(0.06, 0.22, 0.10, 0.06);
  muzzleShape.closePath();

  const muzzleDepth = 0.068;
  const knightMuzzle = new THREE.ExtrudeGeometry(muzzleShape, {
    depth: muzzleDepth,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.024,
    bevelThickness: 0.024,
  });
  knightMuzzle.translate(0, 0, -muzzleDepth / 2);
  knightMuzzle.computeVertexNormals();

  // Scalloped Staunton mane crest hugging the arched back of the neck
  const maneShape = new THREE.Shape();
  maneShape.moveTo(-0.20, -0.30);
  maneShape.quadraticCurveTo(-0.29, -0.20, -0.26, -0.14);
  maneShape.quadraticCurveTo(-0.31, -0.04, -0.27, 0.02);
  maneShape.quadraticCurveTo(-0.31, 0.12, -0.26, 0.18);
  maneShape.quadraticCurveTo(-0.28, 0.28, -0.22, 0.33);
  maneShape.quadraticCurveTo(-0.22, 0.41, -0.14, 0.42);
  maneShape.lineTo(-0.10, 0.36);
  maneShape.quadraticCurveTo(-0.21, 0.10, -0.15, -0.30);
  maneShape.closePath();

  const maneDepth = 0.056;
  const knightMane = new THREE.ExtrudeGeometry(maneShape, {
    depth: maneDepth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.016,
    bevelThickness: 0.016,
  });
  knightMane.translate(0, 0, -maneDepth / 2);
  knightMane.computeVertexNormals();

  const knightEar = new THREE.ConeGeometry(0.040, 0.155, 12);
  knightEar.scale(1.0, 1.0, 0.72);

  cachedGeos = {
    feltPad: new THREE.CylinderGeometry(0.37, 0.38, 0.03, 36),

    // PAWN
    pawnBody: makeLathe([
      [0.0, 0.02],
      [0.345, 0.02],
      [0.352, 0.075],
      [0.325, 0.105],
      [0.272, 0.138],
      [0.282, 0.162], // turned pedestal step
      [0.236, 0.205],
      [0.182, 0.35],
      [0.142, 0.52],
      [0.116, 0.675],
      [0.184, 0.715],
      [0.180, 0.742],
      [0.118, 0.768],
      [0.095, 0.79],
      [0.0, 0.80],
    ]),
    pawnBaseRing: new THREE.TorusGeometry(0.278, 0.016, 10, 32),
    pawnCollar: new THREE.TorusGeometry(0.176, 0.024, 12, 28),
    pawnUpperLip: new THREE.TorusGeometry(0.125, 0.015, 10, 26),
    pawnHead: new THREE.SphereGeometry(0.195, 28, 22),

    // ROOK
    rookBody: makeLathe([
      [0.0, 0.02],
      [0.385, 0.02],
      [0.392, 0.085],
      [0.355, 0.125],
      [0.305, 0.162],
      [0.315, 0.188],
      [0.262, 0.255],
      [0.240, 0.46],
      [0.250, 0.485], // subtle mid-tower masonry ring
      [0.234, 0.51],
      [0.222, 0.745],
      [0.278, 0.805],
      [0.302, 0.86],
      [0.304, 0.945],
      [0.215, 0.945],
      [0.0, 0.935],
    ]),
    rookBaseRing: new THREE.TorusGeometry(0.310, 0.018, 10, 34),
    rookCollar: new THREE.TorusGeometry(0.266, 0.025, 12, 32),
    rookCrenel: makeRookCrenelGeometry(),
    rookInnerCap: new THREE.CylinderGeometry(0.205, 0.205, 0.04, 28),

    // KNIGHT
    knightBase: makeLathe([
      [0.0, 0.02],
      [0.385, 0.02],
      [0.392, 0.085],
      [0.355, 0.125],
      [0.306, 0.165],
      [0.316, 0.195],
      [0.266, 0.265],
      [0.238, 0.325],
      [0.215, 0.355],
      [0.0, 0.355],
    ]),
    knightBaseRing: new THREE.TorusGeometry(0.310, 0.018, 10, 34),
    knightCollar: new THREE.TorusGeometry(0.244, 0.026, 12, 32),
    knightHead,
    knightMuzzle,
    knightMane,
    knightEar,

    // BISHOP
    bishopBody: makeLathe([
      [0.0, 0.02],
      [0.375, 0.02],
      [0.382, 0.082],
      [0.345, 0.12],
      [0.295, 0.158],
      [0.304, 0.182],
      [0.242, 0.255],
      [0.186, 0.47],
      [0.196, 0.495], // subtle turned waist bead
      [0.178, 0.52],
      [0.148, 0.72],
      [0.132, 0.825],
      [0.206, 0.858],
      [0.198, 0.885],
      [0.0, 0.89],
    ]),
    bishopBaseRing: new THREE.TorusGeometry(0.298, 0.017, 10, 34),
    bishopCollar: new THREE.TorusGeometry(0.202, 0.025, 12, 30),
    bishopMitre: makeBishopMitreGeometry(),
    bishopFinial: makeLathe([
      [0.0, 0.0],
      [0.056, 0.008],
      [0.036, 0.025],
      [0.068, 0.058],
      [0.062, 0.088],
      [0.024, 0.108],
      [0.0, 0.112],
    ], 22),

    // QUEEN
    queenBody: makeLathe([
      [0.0, 0.02],
      [0.405, 0.02],
      [0.412, 0.088],
      [0.375, 0.13],
      [0.320, 0.17],
      [0.330, 0.198],
      [0.265, 0.285],
      [0.212, 0.54],
      [0.222, 0.568], // turned waist bead
      [0.202, 0.595],
      [0.162, 0.84],
      [0.148, 1.00],
      [0.236, 1.045],
      [0.228, 1.085],
      [0.188, 1.13],
      [0.0, 1.15],
    ]),
    queenBaseRing: new THREE.TorusGeometry(0.324, 0.018, 10, 36),
    queenCollar: new THREE.TorusGeometry(0.228, 0.027, 12, 32),
    queenCrownRing: makeLathe([
      [0.0, 1.13],
      [0.182, 1.13],
      [0.212, 1.185],
      [0.258, 1.265],
      [0.240, 1.285],
      [0.205, 1.27],
      [0.175, 1.215],
      [0.0, 1.215],
    ], 32),
    queenInnerDome: new THREE.SphereGeometry(0.185, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    queenSpikePearl: makeLathe([
      [0.0, 0.0],
      [0.036, 0.0],
      [0.024, 0.06],
      [0.014, 0.118],
      [0.027, 0.140],
      [0.026, 0.160],
      [0.010, 0.172],
      [0.0, 0.174],
    ], 16),
    queenOrb: makeLathe([
      [0.0, 0.0],
      [0.064, 0.008],
      [0.042, 0.026],
      [0.082, 0.068],
      [0.076, 0.105],
      [0.034, 0.13],
      [0.0, 0.135],
    ], 22),

    // KING
    kingBody: makeLathe([
      [0.0, 0.02],
      [0.415, 0.02],
      [0.422, 0.092],
      [0.382, 0.135],
      [0.328, 0.178],
      [0.340, 0.208],
      [0.275, 0.30],
      [0.222, 0.58],
      [0.234, 0.61], // turned waist bead
      [0.212, 0.64],
      [0.174, 0.90],
      [0.158, 1.07],
      [0.254, 1.125],
      [0.246, 1.168],
      [0.204, 1.22],
      [0.0, 1.24],
    ]),
    kingBaseRing: new THREE.TorusGeometry(0.334, 0.019, 10, 36),
    kingCollar: new THREE.TorusGeometry(0.244, 0.028, 12, 32),
    kingCrownBase: makeLathe([
      [0.0, 1.22],
      [0.198, 1.22],
      [0.235, 1.28],
      [0.272, 1.365],
      [0.252, 1.385],
      [0.215, 1.365],
      [0.188, 1.305],
      [0.0, 1.305],
    ], 32),
    kingCrownDome: new THREE.SphereGeometry(0.195, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    kingCrossOrb: new THREE.SphereGeometry(0.056, 18, 14),
    kingCross: makeKingCrossGeometry(),

    // HUNGRY KING (Predator Crown & Maw)
    hungryKingBody: makeLathe([
      [0.0, 0.02],
      [0.425, 0.02],
      [0.432, 0.095],
      [0.39, 0.145],
      [0.335, 0.19],
      [0.352, 0.225],
      [0.275, 0.32],
      [0.235, 0.55],
      [0.268, 0.59], // heavier spiked rib waist
      [0.225, 0.635],
      [0.185, 0.89],
      [0.172, 1.05],
      [0.282, 1.115],
      [0.270, 1.165],
      [0.222, 1.225],
      [0.0, 1.235],
    ]),
    hungryKingMawRing: makeLathe([
      [0.0, 1.215],
      [0.218, 1.215],
      [0.275, 1.285],
      [0.308, 1.355],
      [0.276, 1.375],
      [0.225, 1.33],
      [0.185, 1.27],
      [0.0, 1.27],
    ], 32),
    hungryKingFang: new THREE.ConeGeometry(0.030, 0.135, 8),
    hungryKingBlade: makeHungryBladeGeometry(),
    hungryKingGem: new THREE.OctahedronGeometry(0.115, 0),

    // MASKED MYSTERY TOKEN (Veiled Unknown Piece)
    maskedBody: makeLathe([
      [0.0, 0.02],
      [0.375, 0.02],
      [0.382, 0.085],
      [0.345, 0.125],
      [0.295, 0.165],
      [0.305, 0.195],
      [0.268, 0.285],
      [0.242, 0.50],
      [0.228, 0.72],
      [0.252, 0.78],
      [0.224, 0.82],
      [0.0, 0.83],
    ], 32),
    maskedBaseRing: new THREE.TorusGeometry(0.300, 0.017, 10, 32),
    maskedCollar: new THREE.TorusGeometry(0.246, 0.024, 12, 32),
    maskedHoodCap: makeLathe([
      [0.0, 0.81],
      [0.220, 0.82],
      [0.238, 0.90],
      [0.212, 1.00],
      [0.155, 1.08],
      [0.082, 1.13],
      [0.0, 1.14],
    ], 8),
    maskedCrest: new THREE.OctahedronGeometry(0.092, 0),
  };

  return cachedGeos;
}

export function createChessPieceMesh(
  type: PieceSymbol,
  color: Color,
  materials: PieceMaterialSet,
  variant: 'standard' | 'hungry-king' | 'masked' = 'standard',
): THREE.Group {
  const geos = getSharedGeometries();
  const group = new THREE.Group();
  const bodyMat = color === 'w' ? materials.whiteBody : materials.blackBody;
  const accentMat = color === 'w' ? materials.whiteAccent : materials.blackAccent;

  // 1. Felt base pad (bottom-center pivot at y = 0)
  const felt = new THREE.Mesh(geos.feltPad, materials.felt);
  felt.position.y = 0.015;
  felt.receiveShadow = true;
  group.add(felt);

  if (variant === 'masked') {
    const body = new THREE.Mesh(geos.maskedBody, bodyMat);
    const baseRing = new THREE.Mesh(geos.maskedBaseRing, accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.175;

    const collar = new THREE.Mesh(geos.maskedCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.785;

    const hoodCap = new THREE.Mesh(geos.maskedHoodCap, bodyMat);
    const crest = new THREE.Mesh(geos.maskedCrest, accentMat);
    crest.scale.set(1.0, 1.35, 1.0);
    crest.position.y = 1.185;

    group.add(body, baseRing, collar, hoodCap, crest);
  } else if (type === 'p') {
    const body = new THREE.Mesh(geos.pawnBody, bodyMat);
    const baseRing = new THREE.Mesh(geos.pawnBaseRing, accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.155;

    const collar = new THREE.Mesh(geos.pawnCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.715;

    const upperLip = new THREE.Mesh(geos.pawnUpperLip, accentMat);
    upperLip.rotation.x = Math.PI / 2;
    upperLip.position.y = 0.772;

    const head = new THREE.Mesh(geos.pawnHead, bodyMat);
    head.scale.set(1.0, 1.06, 1.0);
    head.position.y = 0.935;

    group.add(body, baseRing, collar, upperLip, head);
  } else if (type === 'r') {
    const body = new THREE.Mesh(geos.rookBody, bodyMat);
    const baseRing = new THREE.Mesh(geos.rookBaseRing, accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.175;

    const collar = new THREE.Mesh(geos.rookCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.805;

    const cap = new THREE.Mesh(geos.rookInnerCap, accentMat);
    cap.position.y = 0.935;
    group.add(body, baseRing, collar, cap);

    // 6 curved beveled battlement merlons around the circular rim
    for (let i = 0; i < 6; i++) {
      const crenel = new THREE.Mesh(geos.rookCrenel, bodyMat);
      crenel.position.y = 0.945;
      crenel.rotation.y = (i / 6) * Math.PI * 2;
      group.add(crenel);
    }
  } else if (type === 'n') {
    const base = new THREE.Mesh(geos.knightBase, bodyMat);
    const baseRing = new THREE.Mesh(geos.knightBaseRing, accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.18;

    const collar = new THREE.Mesh(geos.knightCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.345;

    const headPivot = new THREE.Group();
    headPivot.position.y = 0.69;
    // Rotate knight to face opponent (-Z for White, +Z for Black)
    headPivot.rotation.y = color === 'w' ? Math.PI / 2 : -Math.PI / 2;

    const head = new THREE.Mesh(geos.knightHead, bodyMat);
    const muzzle = new THREE.Mesh(geos.knightMuzzle, bodyMat);
    const mane = new THREE.Mesh(geos.knightMane, accentMat);

    const earL = new THREE.Mesh(geos.knightEar, bodyMat);
    earL.position.set(-0.075, 0.46, 0.068);
    earL.rotation.set(0.14, 0, -0.16);

    const earR = new THREE.Mesh(geos.knightEar, bodyMat);
    earR.position.set(-0.075, 0.46, -0.068);
    earR.rotation.set(-0.14, 0, -0.16);

    headPivot.add(head, muzzle, mane, earL, earR);
    group.add(base, baseRing, collar, headPivot);
  } else if (type === 'b') {
    const body = new THREE.Mesh(geos.bishopBody, bodyMat);
    const baseRing = new THREE.Mesh(geos.bishopBaseRing, accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.17;

    const collar = new THREE.Mesh(geos.bishopCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.858;

    const mitre = new THREE.Mesh(geos.bishopMitre, bodyMat);
    // Orient cleft toward each player's front-right diagonal
    mitre.rotation.y = color === 'w' ? 0 : Math.PI;

    const finial = new THREE.Mesh(geos.bishopFinial, accentMat);
    finial.position.y = 1.28;

    group.add(body, baseRing, collar, mitre, finial);
  } else if (type === 'q') {
    const body = new THREE.Mesh(geos.queenBody, bodyMat);
    const baseRing = new THREE.Mesh(geos.queenBaseRing, accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.184;

    const collar = new THREE.Mesh(geos.queenCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.045;

    const crownRing = new THREE.Mesh(geos.queenCrownRing, accentMat);
    const innerDome = new THREE.Mesh(geos.queenInnerDome, bodyMat);
    innerDome.position.y = 1.21;

    const orb = new THREE.Mesh(geos.queenOrb, accentMat);
    orb.position.y = 1.375;

    group.add(body, baseRing, collar, crownRing, innerDome, orb);

    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const spike = new THREE.Mesh(geos.queenSpikePearl, bodyMat);
      spike.position.set(Math.cos(angle) * 0.228, 1.265, Math.sin(angle) * 0.228);
      spike.rotation.z = -Math.cos(angle) * 0.18;
      spike.rotation.x = Math.sin(angle) * 0.18;
      group.add(spike);
    }
  } else if (type === 'k' && variant === 'hungry-king') {
    const body = new THREE.Mesh(geos.hungryKingBody, bodyMat);
    const baseRing = new THREE.Mesh(geos.kingBaseRing, accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.202;

    const collar = new THREE.Mesh(geos.kingCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.115;

    const mawRing = new THREE.Mesh(geos.hungryKingMawRing, accentMat);
    const gem = new THREE.Mesh(geos.hungryKingGem, materials.hungryGem);
    gem.scale.set(1.0, 1.28, 1.0);
    gem.position.y = 1.445;

    group.add(body, baseRing, collar, mawRing, gem);

    // 6 tall flared predator crown blades
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(geos.hungryKingBlade, bodyMat);
      blade.position.set(Math.cos(angle) * 0.265, 1.315, Math.sin(angle) * 0.265);
      blade.rotation.y = -angle + Math.PI / 2;
      blade.rotation.x = 0.22; // flare blades outward
      group.add(blade);
    }

    // 8 inner fangs pointing slightly inward toward the core ruby
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const fang = new THREE.Mesh(geos.hungryKingFang, accentMat);
      fang.position.set(Math.cos(angle) * 0.21, 1.335, Math.sin(angle) * 0.21);
      fang.rotation.z = Math.cos(angle) * 0.34;
      fang.rotation.x = -Math.sin(angle) * 0.34;
      group.add(fang);
    }
  } else if (type === 'k') {
    const body = new THREE.Mesh(geos.kingBody, bodyMat);
    const baseRing = new THREE.Mesh(geos.kingBaseRing, accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.194;

    const collar = new THREE.Mesh(geos.kingCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.125;

    const crownBase = new THREE.Mesh(geos.kingCrownBase, accentMat);
    const crownDome = new THREE.Mesh(geos.kingCrownDome, bodyMat);
    crownDome.position.y = 1.295;

    const crossOrb = new THREE.Mesh(geos.kingCrossOrb, accentMat);
    crossOrb.position.y = 1.435;

    const cross = new THREE.Mesh(geos.kingCross, accentMat);
    cross.position.y = 1.475;

    group.add(body, baseRing, collar, crownBase, crownDome, crossOrb, cross);
  }

  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  // Scale slightly so base fits cleanly inside a 1.0x1.0 unit square
  group.scale.setScalar(0.92);
  return group;
}

export type MultiSeatColorKey = 'w' | 'r' | 'b' | 'u' | 'y' | 'g';

export interface MultiPlayerPieceMaterialSet {
  felt: THREE.MeshStandardMaterial;
  byColor: Record<
    MultiSeatColorKey,
    {
      body: THREE.MeshPhysicalMaterial;
      accent: THREE.MeshStandardMaterial;
    }
  >;
}

export function createMultiPlayerPieceMaterialSet(
  whiteColor: string,
  whiteAccent: string,
  blackColor: string,
  blackAccent: string,
): MultiPlayerPieceMaterialSet {
  const makePair = (
    bodyHex: string,
    accentHex: string,
    roughness = 0.36,
    clearcoat = 0.28,
  ) => ({
    body: new THREE.MeshPhysicalMaterial({
      color: bodyHex,
      roughness,
      metalness: 0.04,
      clearcoat,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.34,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.28,
      metalness: 0.22,
      envMapIntensity: 0.4,
    }),
  });

  return {
    felt: new THREE.MeshStandardMaterial({
      color: 0x1a3824,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12,
    }),
    byColor: {
      w: makePair(whiteColor, whiteAccent, 0.52, 0.1),
      b: makePair(blackColor, blackAccent, 0.42, 0.16),
      r: makePair('#dc2626', '#fbbf24', 0.34, 0.32),
      u: makePair('#2563eb', '#e2e8f0', 0.34, 0.32),
      y: makePair('#eab308', '#78350f', 0.34, 0.32),
      g: makePair('#16a34a', '#fef08a', 0.34, 0.32),
    },
  };
}

export function disposeMultiPlayerPieceMaterialSet(set: MultiPlayerPieceMaterialSet): void {
  set.felt.dispose();
  (Object.keys(set.byColor) as MultiSeatColorKey[]).forEach((k) => {
    set.byColor[k].body.dispose();
    set.byColor[k].accent.dispose();
  });
}

export function createMultiColorPieceMesh(
  type: PieceSymbol,
  seatColor: MultiSeatColorKey,
  materials: MultiPlayerPieceMaterialSet,
  facingYaw = 0,
): THREE.Group {
  const pair = materials.byColor[seatColor];
  const proxySet: PieceMaterialSet = {
    whiteBody: pair.body,
    whiteAccent: pair.accent,
    blackBody: pair.body,
    blackAccent: pair.accent,
    felt: materials.felt,
    hungryGem: pair.accent as unknown as THREE.MeshPhysicalMaterial,
  };
  const group = createChessPieceMesh(type, 'w', proxySet, 'standard');
  group.rotation.y = facingYaw;
  return group;
}

