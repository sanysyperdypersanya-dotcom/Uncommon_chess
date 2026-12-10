import type { PieceSymbol } from 'chess.js';
import type {
  BoardMultiSnapshot,
  GameOverInfo,
  MultiPlayerMoveEvent,
  MultiPlayerPieceState,
  MultiPlayerSeatColor,
  MultiPlayerSeatInfo,
} from '../types/chess';

export type MultiPlayerVariant = 'three-player' | 'four-player';

export interface MultiCellCoord {
  id: string;
  label: string;
  isLight: boolean;
  /** Normalized 2D/3D center in [-1, 1] x [-1, 1] (3P hex radius 1, 4P half-width 1) */
  cx: number;
  cy: number;
  /** Four polygon corners in normalized [-1, 1] space for exact rendering (both 2D SVG and 3D quads) */
  corners: [number, number][];
  // Structured coordinates
  arm?: 0 | 1 | 2;
  f?: number;
  r?: number;
  x?: number;
  y?: number;
}

interface InternalPiece {
  type: PieceSymbol;
  color: MultiPlayerSeatColor;
  /** Original arm (0, 1, 2) for 3P pawn movement direction */
  originArm?: 0 | 1 | 2;
}

interface InternalSeatState {
  color: MultiPlayerSeatColor;
  label: string;
  hex: string;
  alive: boolean;
  isHuman: boolean;
  points: number;
  capturedTypes: PieceSymbol[];
  hasKingMoved: boolean;
  hasKRookMoved: boolean;
  hasQRookMoved: boolean;
}

interface CandidateMove {
  from: string;
  to: string;
  promotion?: PieceSymbol;
  isCastle?: 'K' | 'Q';
  castleRookFrom?: string;
  castleRookTo?: string;
}

interface EngineUndoFrame {
  pieces: Map<string, InternalPiece>;
  seats: InternalSeatState[];
  turnIndex: number;
  moveCounter: number;
  lastMove: MultiPlayerMoveEvent | null;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const SEAT_DEFS_3P: Array<{ color: MultiPlayerSeatColor; label: string; hex: string }> = [
  { color: 'w', label: 'White', hex: '#f8fafc' },
  { color: 'r', label: 'Red', hex: '#dc2626' },
  { color: 'b', label: 'Black', hex: '#27272a' },
];

const SEAT_DEFS_4P: Array<{ color: MultiPlayerSeatColor; label: string; hex: string }> = [
  { color: 'r', label: 'Red', hex: '#dc2626' },
  { color: 'u', label: 'Blue', hex: '#2563eb' },
  { color: 'y', label: 'Yellow', hex: '#eab308' },
  { color: 'g', label: 'Green', hex: '#16a34a' },
];

// ============================================================================
// 1. DETERMINISTIC BOARD GEOMETRY (SHARED BY ENGINE, 2D SVG, AND 3D ARENA)
// ============================================================================

const SQRT3_2 = Math.sqrt(3) / 2;

function rotatePointCW(p: [number, number], angleRad: number): [number, number] {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
}

function lerpPt(a: [number, number], b: [number, number], t: number): [number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function bilerpQuad(
  bl: [number, number],
  br: [number, number],
  tl: [number, number],
  tr: [number, number],
  u: number,
  v: number,
): [number, number] {
  const bot = lerpPt(bl, br, u);
  const top = lerpPt(tl, tr, u);
  return lerpPt(bot, top, v);
}

let cached3PCells: MultiCellCoord[] | null = null;
let cached4PCells: MultiCellCoord[] | null = null;

export function getThreePlayerBoardCells(): MultiCellCoord[] {
  if (cached3PCells) return cached3PCells;

  // Regular hexagon of circumradius 1 centered at (0,0):
  // V0 = 0 deg, V1 = 60 deg (bottom-right), V2 = 120 deg (bottom-left),
  // V3 = 180 deg, V4 = 240 deg (top-left), V5 = 300 deg (top-right).
  const v1: [number, number] = [0.5, SQRT3_2];
  const v2: [number, number] = [-0.5, SQRT3_2];
  const v0: [number, number] = [1.0, 0.0];
  const v3: [number, number] = [-1.0, 0.0];
  const midBot: [number, number] = [0.0, SQRT3_2];
  const m0 = lerpPt(v0, v1, 0.5);
  const m1 = lerpPt(v2, v3, 0.5);
  const center: [number, number] = [0, 0];

  const cells: MultiCellCoord[] = [];
  const fileLetters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const armTags = ['W', 'R', 'B'];

  for (let arm = 0 as 0 | 1 | 2; arm < 3; arm = (arm + 1) as 0 | 1 | 2) {
    const angle = (arm * 2 * Math.PI) / 3;
    for (let r = 0; r < 4; r++) {
      for (let f = 0; f < 8; f++) {
        const isLeftHalf = f < 4;
        const bl = isLeftHalf ? v2 : midBot;
        const br = isLeftHalf ? midBot : v1;
        const tl = isLeftHalf ? m1 : center;
        const tr = isLeftHalf ? center : m0;
        const localF = isLeftHalf ? f : f - 4;
        const u0 = localF / 4;
        const u1 = (localF + 1) / 4;
        const vLow = r / 4;
        const vHigh = (r + 1) / 4;

        const c00 = rotatePointCW(bilerpQuad(bl, br, tl, tr, u0, vLow), angle);
        const c10 = rotatePointCW(bilerpQuad(bl, br, tl, tr, u1, vLow), angle);
        const c11 = rotatePointCW(bilerpQuad(bl, br, tl, tr, u1, vHigh), angle);
        const c01 = rotatePointCW(bilerpQuad(bl, br, tl, tr, u0, vHigh), angle);

        const cx = (c00[0] + c10[0] + c11[0] + c01[0]) * 0.25;
        const cy = (c00[1] + c10[1] + c11[1] + c01[1]) * 0.25;

        cells.push({
          id: `p${arm}_${f}_${r}`,
          label: `${armTags[arm]}${fileLetters[f]}${r + 1}`,
          isLight: (f + r) % 2 === 1,
          cx,
          cy,
          corners: [c00, c10, c11, c01],
          arm,
          f,
          r,
        });
      }
    }
  }

  cached3PCells = cells;
  return cells;
}

export function isFourPlayerValidXY(x: number, y: number): boolean {
  if (x < 0 || x > 13 || y < 0 || y > 13) return false;
  if ((x < 3 || x > 10) && (y < 3 || y > 10)) return false;
  return true;
}

export function getFourPlayerBoardCells(): MultiCellCoord[] {
  if (cached4PCells) return cached4PCells;

  const cells: MultiCellCoord[] = [];
  const step = 2 / 14; // normalized [-1, 1] width

  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 14; x++) {
      if (!isFourPlayerValidXY(x, y)) continue;
      // Screen coords: x goes -1..+1 left->right; y=0 at bottom (+1) -> y=13 at top (-1)
      const x0 = -1 + x * step;
      const x1 = x0 + step;
      const yBot = 1 - y * step;
      const yTop = yBot - step;

      cells.push({
        id: `c${x}_${y}`,
        label: `${String.fromCharCode(97 + x)}${y + 1}`,
        isLight: (x + y) % 2 === 0,
        cx: (x0 + x1) * 0.5,
        cy: (yBot + yTop) * 0.5,
        corners: [
          [x0, yBot],
          [x1, yBot],
          [x1, yTop],
          [x0, yTop],
        ],
        x,
        y,
      });
    }
  }

  cached4PCells = cells;
  return cells;
}

// ============================================================================
// 2. 3-PLAYER Y-JUNCTION TOPOLOGY HELPERS
// ============================================================================

function parse3PCell(cellId: string): { arm: 0 | 1 | 2; f: number; r: number } {
  const parts = cellId.split('_');
  return {
    arm: Number(parts[0].slice(1)) as 0 | 1 | 2,
    f: Number(parts[1]),
    r: Number(parts[2]),
  };
}

function make3PCellId(arm: number, f: number, r: number): string {
  return `p${arm}_${f}_${r}`;
}

function stepOrtho3P(
  arm: 0 | 1 | 2,
  f: number,
  r: number,
  df: number,
  dr: number,
): { arm: 0 | 1 | 2; f: number; r: number; df: number; dr: number } | null {
  const nf = f + df;
  const nr = r + dr;
  if (nf < 0 || nf > 7 || nr < 0) return null;
  if (nr <= 3) {
    return { arm, f: nf, r: nr, df, dr };
  }
  // Stepping inward across r = 3 -> 4 (only possible when dr === +1)
  const nextArm = (f <= 3 ? (arm + 1) % 3 : (arm + 2) % 3) as 0 | 1 | 2;
  return {
    arm: nextArm,
    f: 7 - f,
    r: 3,
    df: 0,
    dr: -1,
  };
}

interface DiagStep3P {
  arm: 0 | 1 | 2;
  f: number;
  r: number;
  df: number;
  dr: number;
}

function stepDiagonal3P(
  arm: 0 | 1 | 2,
  f: number,
  r: number,
  df: number,
  dr: number,
): DiagStep3P[] {
  const nf = f + df;
  const nr = r + dr;
  if (nf < 0 || nf > 7 || nr < 0) return [];
  if (nr <= 3) {
    return [{ arm, f: nf, r: nr, df, dr }];
  }

  // Crossing r = 3 -> 4 (dr === +1)
  // Central 6-way hex apex: bifurcates into BOTH opposing arms
  if (f === 3 && df === 1) {
    return [
      { arm: ((arm + 1) % 3) as 0 | 1 | 2, f: 3, r: 3, df: -1, dr: -1 },
      { arm: ((arm + 2) % 3) as 0 | 1 | 2, f: 3, r: 3, df: -1, dr: -1 },
    ];
  }
  if (f === 4 && df === -1) {
    return [
      { arm: ((arm + 1) % 3) as 0 | 1 | 2, f: 4, r: 3, df: 1, dr: -1 },
      { arm: ((arm + 2) % 3) as 0 | 1 | 2, f: 4, r: 3, df: 1, dr: -1 },
    ];
  }

  // Non-center seam crossing: smooth color-preserving reflection into adjacent arm
  const nextArm = (f <= 3 ? (arm + 1) % 3 : (arm + 2) % 3) as 0 | 1 | 2;
  const targetF = 7 - f - df;
  if (targetF < 0 || targetF > 7) return [];
  return [{ arm: nextArm, f: targetF, r: 3, df: -df, dr: -1 }];
}

function getKnightTargets3P(fromId: string): string[] {
  const start = parse3PCell(fromId);
  const targets = new Set<string>();
  const orthoDirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  const perp = (df: number, dr: number): Array<[number, number]> =>
    df !== 0
      ? [
          [0, 1],
          [0, -1],
        ]
      : [
          [1, 0],
          [-1, 0],
        ];

  for (const [df1, dr1] of orthoDirs) {
    const s1 = stepOrtho3P(start.arm, start.f, start.r, df1, dr1);
    if (!s1) continue;

    // Path A: 2 straight + 1 perpendicular
    const s2 = stepOrtho3P(s1.arm, s1.f, s1.r, s1.df, s1.dr);
    if (s2) {
      for (const [pdf, pdr] of perp(s2.df, s2.dr)) {
        const s3 = stepOrtho3P(s2.arm, s2.f, s2.r, pdf, pdr);
        if (s3) {
          targets.add(make3PCellId(s3.arm, s3.f, s3.r));
        }
      }
    }

    // Path B: 1 straight + 2 perpendicular
    for (const [pdf, pdr] of perp(s1.df, s1.dr)) {
      const p1 = stepOrtho3P(s1.arm, s1.f, s1.r, pdf, pdr);
      if (!p1) continue;
      const p2 = stepOrtho3P(p1.arm, p1.f, p1.r, p1.df, p1.dr);
      if (p2) {
        targets.add(make3PCellId(p2.arm, p2.f, p2.r));
      }
    }
  }

  targets.delete(fromId);
  return Array.from(targets);
}

// ============================================================================
// 3. 4-PLAYER CROSS BOARD HELPERS
// ============================================================================

function parse4PCell(cellId: string): { x: number; y: number } {
  const [xs, ys] = cellId.slice(1).split('_');
  return { x: Number(xs), y: Number(ys) };
}

function make4PCellId(x: number, y: number): string {
  return `c${x}_${y}`;
}

function get4PForwardVec(color: MultiPlayerSeatColor): [number, number] {
  switch (color) {
    case 'r':
      return [0, 1];
    case 'u':
      return [1, 0];
    case 'y':
      return [0, -1];
    case 'g':
      return [-1, 0];
    default:
      return [0, 1];
  }
}

function is4PPawnStart(x: number, y: number, color: MultiPlayerSeatColor): boolean {
  switch (color) {
    case 'r':
      return y === 1 && x >= 3 && x <= 10;
    case 'u':
      return x === 1 && y >= 3 && y <= 10;
    case 'y':
      return y === 12 && x >= 3 && x <= 10;
    case 'g':
      return x === 12 && y >= 3 && y <= 10;
    default:
      return false;
  }
}

function is4PPromotionSquare(x: number, y: number, color: MultiPlayerSeatColor): boolean {
  switch (color) {
    case 'r':
      return y >= 10;
    case 'u':
      return x >= 10;
    case 'y':
      return y <= 3;
    case 'g':
      return x <= 3;
    default:
      return false;
  }
}

// ============================================================================
// 4. MULTI-PLAYER CHESS ENGINE
// ============================================================================

export class MultiPlayerChessEngine {
  public variant: MultiPlayerVariant;
  private allHuman = false;
  private pieces = new Map<string, InternalPiece>();
  private seats: InternalSeatState[] = [];
  private turnIndex = 0;
  private moveCounter = 0;
  private lastMove: MultiPlayerMoveEvent | null = null;
  private undoStack: EngineUndoFrame[] = [];

  constructor(variant: MultiPlayerVariant = 'three-player', allHuman = false) {
    this.variant = variant;
    this.reset(variant, allHuman);
  }

  public reset(variant: MultiPlayerVariant = this.variant, allHuman = this.allHuman): void {
    this.variant = variant;
    this.allHuman = allHuman;
    this.pieces.clear();
    this.undoStack = [];
    this.moveCounter = 0;
    this.lastMove = null;
    this.turnIndex = 0;

    if (variant === 'three-player') {
      this.seats = SEAT_DEFS_3P.map((def, idx) => ({
        color: def.color,
        label: def.label,
        hex: def.hex,
        alive: true,
        isHuman: allHuman ? true : idx === 0,
        points: 0,
        capturedTypes: [],
        hasKingMoved: false,
        hasKRookMoved: false,
        hasQRookMoved: false,
      }));

      const backOrder: PieceSymbol[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
      for (let arm = 0 as 0 | 1 | 2; arm < 3; arm = (arm + 1) as 0 | 1 | 2) {
        const seatColor = SEAT_DEFS_3P[arm].color;
        for (let f = 0; f < 8; f++) {
          this.pieces.set(make3PCellId(arm, f, 0), { type: backOrder[f], color: seatColor });
          this.pieces.set(make3PCellId(arm, f, 1), {
            type: 'p',
            color: seatColor,
            originArm: arm,
          });
        }
      }
    } else {
      this.seats = SEAT_DEFS_4P.map((def, idx) => ({
        color: def.color,
        label: def.label,
        hex: def.hex,
        alive: true,
        isHuman: allHuman ? true : idx === 0,
        points: 0,
        capturedTypes: [],
        hasKingMoved: false,
        hasKRookMoved: false,
        hasQRookMoved: false,
      }));

      const redYellowOrder: PieceSymbol[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
      // Red (Bottom y=0, facing +y): King at x=7, Queen at x=6
      for (let i = 0; i < 8; i++) {
        const x = 3 + i;
        this.pieces.set(make4PCellId(x, 0), { type: redYellowOrder[i], color: 'r' });
        this.pieces.set(make4PCellId(x, 1), { type: 'p', color: 'r' });
      }

      // Blue (Left x=0, facing +x): clockwise 90 deg from Red -> King at y=7, Queen at y=6
      for (let i = 0; i < 8; i++) {
        const y = 3 + i;
        this.pieces.set(make4PCellId(0, y), { type: redYellowOrder[i], color: 'u' });
        this.pieces.set(make4PCellId(1, y), { type: 'p', color: 'u' });
      }

      // Yellow (Top y=13, facing -y): rotated 180 deg -> King at x=6, Queen at x=7
      for (let i = 0; i < 8; i++) {
        const x = 3 + i;
        this.pieces.set(make4PCellId(x, 13), { type: redYellowOrder[7 - i], color: 'y' });
        this.pieces.set(make4PCellId(x, 12), { type: 'p', color: 'y' });
      }

      // Green (Right x=13, facing -x): rotated 270 deg -> King at y=6, Queen at y=7
      for (let i = 0; i < 8; i++) {
        const y = 3 + i;
        this.pieces.set(make4PCellId(13, y), { type: redYellowOrder[7 - i], color: 'g' });
        this.pieces.set(make4PCellId(12, y), { type: 'p', color: 'g' });
      }
    }
  }

  public setAllHuman(allHuman: boolean): void {
    this.allHuman = allHuman;
    this.seats.forEach((s, idx) => {
      s.isHuman = allHuman ? true : idx === 0;
    });
  }

  public isAllHuman(): boolean {
    return this.allHuman;
  }

  public getTurnColor(): MultiPlayerSeatColor {
    return this.seats[this.turnIndex]?.color ?? this.seats[0].color;
  }

  public isTurnHuman(): boolean {
    return this.seats[this.turnIndex]?.isHuman ?? true;
  }

  public getPieceAt(cellId: string): MultiPlayerPieceState | null {
    const p = this.pieces.get(cellId);
    if (!p) return null;
    return { cellId, type: p.type, color: p.color };
  }

  public getSeats(): MultiPlayerSeatInfo[] {
    return this.seats.map((s) => ({
      color: s.color,
      label: s.label,
      hex: s.hex,
      alive: s.alive,
      isHuman: s.isHuman,
      points: s.points,
      capturedTypes: [...s.capturedTypes],
    }));
  }

  public getCheckedKingCells(): string[] {
    const checked: string[] = [];
    for (const s of this.seats) {
      if (!s.alive) continue;
      if (this.isKingInCheck(s.color)) {
        const kCell = this.findKingCell(s.color);
        if (kCell) checked.push(kCell);
      }
    }
    return checked;
  }

  public getSnapshot(): BoardMultiSnapshot {
    const pieces: MultiPlayerPieceState[] = [];
    this.pieces.forEach((p, cellId) => {
      pieces.push({ cellId, type: p.type, color: p.color });
    });

    return {
      variant: this.variant,
      turnColor: this.getTurnColor(),
      seats: this.getSeats(),
      pieces,
      checkedKingCells: this.getCheckedKingCells(),
      lastMove: this.lastMove ? { ...this.lastMove } : null,
    };
  }

  public getLegalTargetsForCell(fromId: string): { to: string; isCapture: boolean }[] {
    const piece = this.pieces.get(fromId);
    const activeColor = this.getTurnColor();
    if (!piece || piece.color !== activeColor) return [];

    const candidates = this.getLegalCandidateMoves(activeColor).filter((m) => m.from === fromId);
    const seen = new Map<string, boolean>();
    for (const c of candidates) {
      const targetPiece = this.pieces.get(c.to);
      seen.set(c.to, Boolean(targetPiece && targetPiece.color !== activeColor));
    }
    return Array.from(seen.entries()).map(([to, isCapture]) => ({ to, isCapture }));
  }

  public isPromotionMove(fromId: string, toId: string): boolean {
    const piece = this.pieces.get(fromId);
    if (!piece || piece.type !== 'p') return false;

    if (this.variant === 'three-player') {
      const originArm = piece.originArm ?? (piece.color === 'w' ? 0 : piece.color === 'r' ? 1 : 2);
      const dest = parse3PCell(toId);
      return dest.arm !== originArm && dest.r === 0;
    } else {
      const dest = parse4PCell(toId);
      return is4PPromotionSquare(dest.x, dest.y, piece.color);
    }
  }

  public makeMove(fromId: string, toId: string, promotion: PieceSymbol = 'q'): MultiPlayerMoveEvent | null {
    const activeSeat = this.seats[this.turnIndex];
    if (!activeSeat || !activeSeat.alive) return null;

    const legal = this.getLegalCandidateMoves(activeSeat.color);
    const chosen = legal.find((m) => m.from === fromId && m.to === toId && (!m.promotion || m.promotion === promotion))
      ?? legal.find((m) => m.from === fromId && m.to === toId);
    if (!chosen) return null;

    // Push undo snapshot before mutating
    this.undoStack.push({
      pieces: this.clonePiecesMap(),
      seats: this.seats.map((s) => ({ ...s, capturedTypes: [...s.capturedTypes] })),
      turnIndex: this.turnIndex,
      moveCounter: this.moveCounter,
      lastMove: this.lastMove ? { ...this.lastMove } : null,
    });

    const movingPiece = this.pieces.get(fromId)!;
    const victimPiece = this.pieces.get(toId);
    const promoType = this.isPromotionMove(fromId, toId) ? promotion : undefined;

    // Update castling flags
    if (movingPiece.type === 'k') {
      activeSeat.hasKingMoved = true;
    } else if (movingPiece.type === 'r') {
      this.markRookMovedIfOrigin(activeSeat, fromId);
    }

    if (victimPiece && victimPiece.type === 'r') {
      const victimSeat = this.seats.find((s) => s.color === victimPiece.color);
      if (victimSeat) this.markRookMovedIfOrigin(victimSeat, toId);
    }

    // Apply main piece move
    this.pieces.delete(fromId);
    this.pieces.set(toId, {
      type: promoType ?? movingPiece.type,
      color: movingPiece.color,
      originArm: movingPiece.originArm,
    });

    // Apply castling rook move
    if (chosen.isCastle && chosen.castleRookFrom && chosen.castleRookTo) {
      const rook = this.pieces.get(chosen.castleRookFrom);
      if (rook) {
        this.pieces.delete(chosen.castleRookFrom);
        this.pieces.set(chosen.castleRookTo, rook);
      }
    }

    // Scoring for capture
    if (victimPiece) {
      activeSeat.capturedTypes.push(victimPiece.type);
      activeSeat.points += PIECE_VALUES[victimPiece.type] ?? 0;
    }

    // Advance clockwise to next living seat and eliminate any checkmated/stalemated seats
    let eliminatedColor: MultiPlayerSeatColor | undefined;
    const livingCountBeforeAdvance = this.seats.filter((s) => s.alive).length;
    if (livingCountBeforeAdvance > 1) {
      let checks = 0;
      let nextIdx = (this.turnIndex + 1) % this.seats.length;
      while (checks < this.seats.length) {
        const candidateSeat = this.seats[nextIdx];
        if (candidateSeat.alive) {
          const nextMoves = this.getLegalCandidateMoves(candidateSeat.color);
          if (nextMoves.length === 0) {
            // Seat is checkmated or stalemated -> eliminate & remove pieces
            const wasInCheck = this.isKingInCheck(candidateSeat.color);
            candidateSeat.alive = false;
            if (!eliminatedColor) eliminatedColor = candidateSeat.color;
            if (wasInCheck) {
              activeSeat.points += 20;
            }
            this.removeAllPiecesOfColor(candidateSeat.color);

            if (this.seats.filter((s) => s.alive).length <= 1) {
              this.turnIndex = nextIdx;
              break;
            }
          } else {
            this.turnIndex = nextIdx;
            break;
          }
        }
        nextIdx = (nextIdx + 1) % this.seats.length;
        checks++;
      }

      // If only 1 survivor left, ensure turnIndex points to survivor
      const survivorIdx = this.seats.findIndex((s) => s.alive);
      if (this.seats.filter((s) => s.alive).length === 1 && survivorIdx >= 0) {
        this.turnIndex = survivorIdx;
      }
    }

    this.moveCounter += 1;
    const anyOpponentInCheck = this.seats.some(
      (s) => s.alive && s.color !== activeSeat.color && this.isKingInCheck(s.color),
    );
    const san = this.formatMoveSan(
      movingPiece.type,
      fromId,
      toId,
      Boolean(victimPiece),
      chosen.isCastle,
      promoType,
      anyOpponentInCheck,
      Boolean(eliminatedColor),
    );

    const evt: MultiPlayerMoveEvent = {
      id: this.moveCounter,
      from: fromId,
      to: toId,
      piece: movingPiece.type,
      color: activeSeat.color,
      san,
      captured: victimPiece?.type,
      capturedColor: victimPiece?.color,
      isCheck: anyOpponentInCheck,
      eliminatedColor,
      isPromotion: Boolean(promoType),
      promotionPiece: promoType,
      castleRookFrom: chosen.castleRookFrom,
      castleRookTo: chosen.castleRookTo,
    };

    this.lastMove = evt;
    return evt;
  }

  public undoLastSteps(steps = 1): number {
    let undone = 0;
    while (undone < steps && this.undoStack.length > 0) {
      const frame = this.undoStack.pop()!;
      this.pieces = frame.pieces;
      this.seats = frame.seats;
      this.turnIndex = frame.turnIndex;
      this.moveCounter = frame.moveCounter;
      this.lastMove = frame.lastMove;
      undone++;
    }
    return undone;
  }

  public getGameOverInfo(): GameOverInfo | null {
    const alive = this.seats.filter((s) => s.alive);
    if (alive.length > 1) return null;

    if (alive.length === 1) {
      const winnerSeat = alive[0];
      const isPrimaryUser = winnerSeat.color === this.seats[0].color || this.allHuman;
      return {
        winner: isPrimaryUser ? 'w' : 'b',
        title: `${winnerSeat.label} Wins!`,
        reason: `${winnerSeat.label} is the last ruler standing (${winnerSeat.points} pts)`,
      };
    }

    return {
      winner: 'draw',
      title: 'Draw',
      reason: 'No living players remaining',
    };
  }

  public computeBestBotMove(
    depth = 1,
    randomness = 0.25,
  ): { from: string; to: string; promotion?: PieceSymbol } | null {
    const activeSeat = this.seats[this.turnIndex];
    if (!activeSeat || !activeSeat.alive) return null;

    const legal = this.getLegalCandidateMoves(activeSeat.color);
    if (legal.length === 0) return null;

    // Group promotion variants to prefer queen unless needed
    const filtered = legal.filter((m) => !m.promotion || m.promotion === 'q');
    const pool = filtered.length > 0 ? filtered : legal;

    let bestMove = pool[0];
    let bestScore = -Infinity;

    for (const move of pool) {
      const score = this.evaluateBotMove(activeSeat.color, move, depth) + (Math.random() - 0.5) * randomness * 1.4;
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }

    return { from: bestMove.from, to: bestMove.to, promotion: bestMove.promotion };
  }

  // ============================================================================
  // INTERNAL LEGALITY & MOVE GENERATION
  // ============================================================================

  private clonePiecesMap(): Map<string, InternalPiece> {
    const m = new Map<string, InternalPiece>();
    this.pieces.forEach((p, k) => m.set(k, { ...p }));
    return m;
  }

  private removeAllPiecesOfColor(color: MultiPlayerSeatColor): void {
    for (const [k, p] of Array.from(this.pieces.entries())) {
      if (p.color === color) {
        this.pieces.delete(k);
      }
    }
  }

  private findKingCell(color: MultiPlayerSeatColor): string | null {
    for (const [cellId, p] of this.pieces.entries()) {
      if (p.color === color && p.type === 'k') return cellId;
    }
    return null;
  }

  private isKingInCheck(color: MultiPlayerSeatColor): boolean {
    const kCell = this.findKingCell(color);
    if (!kCell) return false;
    return this.isCellAttackedByAnyEnemy(kCell, color);
  }

  private isCellAttackedByAnyEnemy(targetCell: string, defenderColor: MultiPlayerSeatColor): boolean {
    for (const seat of this.seats) {
      if (!seat.alive || seat.color === defenderColor) continue;
      if (this.doesSideAttackCell(seat.color, targetCell)) return true;
    }
    return false;
  }

  private doesSideAttackCell(attackerColor: MultiPlayerSeatColor, targetCell: string): boolean {
    for (const [cellId, p] of this.pieces.entries()) {
      if (p.color !== attackerColor) continue;
      const attacks = this.getPseudoAttacksForPiece(cellId, p);
      if (attacks.includes(targetCell)) return true;
    }
    return false;
  }

  private getPseudoAttacksForPiece(fromId: string, piece: InternalPiece): string[] {
    if (this.variant === 'three-player') {
      return this.getPseudoTargets3P(fromId, piece, true);
    }
    return this.getPseudoTargets4P(fromId, piece, true);
  }

  private getLegalCandidateMoves(color: MultiPlayerSeatColor): CandidateMove[] {
    const result: CandidateMove[] = [];

    for (const [fromId, piece] of Array.from(this.pieces.entries())) {
      if (piece.color !== color) continue;

      const pseudoTos =
        this.variant === 'three-player'
          ? this.getPseudoTargets3P(fromId, piece, false)
          : this.getPseudoTargets4P(fromId, piece, false);

      for (const toId of pseudoTos) {
        if (!this.leavesKingSafe(color, fromId, toId)) continue;
        if (this.isPromotionMove(fromId, toId)) {
          for (const promo of ['q', 'r', 'b', 'n'] as PieceSymbol[]) {
            result.push({ from: fromId, to: toId, promotion: promo });
          }
        } else {
          result.push({ from: fromId, to: toId });
        }
      }

      if (piece.type === 'k') {
        const castles = this.getCastlingMovesForKing(color, fromId);
        result.push(...castles);
      }
    }

    return result;
  }

  private leavesKingSafe(
    color: MultiPlayerSeatColor,
    fromId: string,
    toId: string,
    rookFrom?: string,
    rookTo?: string,
  ): boolean {
    const moving = this.pieces.get(fromId);
    if (!moving) return false;
    const captured = this.pieces.get(toId);
    const rook = rookFrom ? this.pieces.get(rookFrom) : undefined;

    this.pieces.delete(fromId);
    this.pieces.set(toId, moving);
    if (rookFrom && rookTo && rook) {
      this.pieces.delete(rookFrom);
      this.pieces.set(rookTo, rook);
    }

    const safe = !this.isKingInCheck(color);

    // Restore
    this.pieces.set(fromId, moving);
    if (captured) this.pieces.set(toId, captured);
    else this.pieces.delete(toId);
    if (rookFrom && rookTo && rook) {
      this.pieces.set(rookFrom, rook);
      this.pieces.delete(rookTo);
    }

    return safe;
  }

  private markRookMovedIfOrigin(seat: InternalSeatState, cellId: string): void {
    if (this.variant === 'three-player') {
      const arm = seat.color === 'w' ? 0 : seat.color === 'r' ? 1 : 2;
      if (cellId === make3PCellId(arm, 0, 0)) seat.hasQRookMoved = true;
      if (cellId === make3PCellId(arm, 7, 0)) seat.hasKRookMoved = true;
    } else {
      switch (seat.color) {
        case 'r':
          if (cellId === make4PCellId(3, 0)) seat.hasQRookMoved = true;
          if (cellId === make4PCellId(10, 0)) seat.hasKRookMoved = true;
          break;
        case 'u':
          if (cellId === make4PCellId(0, 3)) seat.hasQRookMoved = true;
          if (cellId === make4PCellId(0, 10)) seat.hasKRookMoved = true;
          break;
        case 'y':
          if (cellId === make4PCellId(10, 13)) seat.hasQRookMoved = true;
          if (cellId === make4PCellId(3, 13)) seat.hasKRookMoved = true;
          break;
        case 'g':
          if (cellId === make4PCellId(13, 10)) seat.hasQRookMoved = true;
          if (cellId === make4PCellId(13, 3)) seat.hasKRookMoved = true;
          break;
      }
    }
  }

  private getCastlingMovesForKing(color: MultiPlayerSeatColor, kingFrom: string): CandidateMove[] {
    const seat = this.seats.find((s) => s.color === color);
    if (!seat || seat.hasKingMoved || this.isKingInCheck(color)) return [];

    const out: CandidateMove[] = [];

    const tryCastle = (
      kind: 'K' | 'Q',
      rookOrig: string,
      kingStep1: string,
      kingDest: string,
      emptyChecks: string[],
    ) => {
      if (kind === 'K' && seat.hasKRookMoved) return;
      if (kind === 'Q' && seat.hasQRookMoved) return;
      const rookPiece = this.pieces.get(rookOrig);
      if (!rookPiece || rookPiece.type !== 'r' || rookPiece.color !== color) return;
      for (const sq of emptyChecks) {
        if (this.pieces.has(sq)) return;
      }
      if (this.isCellAttackedByAnyEnemy(kingStep1, color)) return;
      if (this.isCellAttackedByAnyEnemy(kingDest, color)) return;
      if (!this.leavesKingSafe(color, kingFrom, kingDest, rookOrig, kingStep1)) return;
      out.push({
        from: kingFrom,
        to: kingDest,
        isCastle: kind,
        castleRookFrom: rookOrig,
        castleRookTo: kingStep1,
      });
    };

    if (this.variant === 'three-player') {
      const arm = color === 'w' ? 0 : color === 'r' ? 1 : 2;
      if (kingFrom !== make3PCellId(arm, 4, 0)) return out;
      tryCastle(
        'K',
        make3PCellId(arm, 7, 0),
        make3PCellId(arm, 5, 0),
        make3PCellId(arm, 6, 0),
        [make3PCellId(arm, 5, 0), make3PCellId(arm, 6, 0)],
      );
      tryCastle(
        'Q',
        make3PCellId(arm, 0, 0),
        make3PCellId(arm, 3, 0),
        make3PCellId(arm, 2, 0),
        [make3PCellId(arm, 1, 0), make3PCellId(arm, 2, 0), make3PCellId(arm, 3, 0)],
      );
      return out;
    }

    // 4-player castling along each player's back rank
    switch (color) {
      case 'r':
        if (kingFrom === make4PCellId(7, 0)) {
          tryCastle('K', make4PCellId(10, 0), make4PCellId(8, 0), make4PCellId(9, 0), [
            make4PCellId(8, 0),
            make4PCellId(9, 0),
          ]);
          tryCastle('Q', make4PCellId(3, 0), make4PCellId(6, 0), make4PCellId(5, 0), [
            make4PCellId(4, 0),
            make4PCellId(5, 0),
            make4PCellId(6, 0),
          ]);
        }
        break;
      case 'u':
        if (kingFrom === make4PCellId(0, 7)) {
          tryCastle('K', make4PCellId(0, 10), make4PCellId(0, 8), make4PCellId(0, 9), [
            make4PCellId(0, 8),
            make4PCellId(0, 9),
          ]);
          tryCastle('Q', make4PCellId(0, 3), make4PCellId(0, 6), make4PCellId(0, 5), [
            make4PCellId(0, 4),
            make4PCellId(0, 5),
            make4PCellId(0, 6),
          ]);
        }
        break;
      case 'y':
        if (kingFrom === make4PCellId(6, 13)) {
          tryCastle('K', make4PCellId(3, 13), make4PCellId(5, 13), make4PCellId(4, 13), [
            make4PCellId(5, 13),
            make4PCellId(4, 13),
          ]);
          tryCastle('Q', make4PCellId(10, 13), make4PCellId(7, 13), make4PCellId(8, 13), [
            make4PCellId(9, 13),
            make4PCellId(8, 13),
            make4PCellId(7, 13),
          ]);
        }
        break;
      case 'g':
        if (kingFrom === make4PCellId(13, 6)) {
          tryCastle('K', make4PCellId(13, 3), make4PCellId(13, 5), make4PCellId(13, 4), [
            make4PCellId(13, 5),
            make4PCellId(13, 4),
          ]);
          tryCastle('Q', make4PCellId(13, 10), make4PCellId(13, 7), make4PCellId(13, 8), [
            make4PCellId(13, 9),
            make4PCellId(13, 8),
            make4PCellId(13, 7),
          ]);
        }
        break;
    }
    return out;
  }

  // --------------------------------------------------------------------------
  // 3-PLAYER PSEUDO-LEGAL MOVE GENERATION
  // --------------------------------------------------------------------------

  private getPseudoTargets3P(fromId: string, piece: InternalPiece, attacksOnly: boolean): string[] {
    const start = parse3PCell(fromId);
    const results = new Set<string>();

    const traceOrthoRay = (df: number, dr: number, maxSteps = 16) => {
      let cur = { arm: start.arm, f: start.f, r: start.r, df, dr };
      const seen = new Set<string>([fromId]);
      for (let i = 0; i < maxSteps; i++) {
        const nxt = stepOrtho3P(cur.arm, cur.f, cur.r, cur.df, cur.dr);
        if (!nxt) break;
        const nid = make3PCellId(nxt.arm, nxt.f, nxt.r);
        if (seen.has(nid)) break;
        seen.add(nid);
        const occ = this.pieces.get(nid);
        if (!occ) {
          results.add(nid);
          cur = nxt;
        } else {
          if (occ.color !== piece.color) results.add(nid);
          break;
        }
      }
    };

    const traceDiagRay = (
      arm: 0 | 1 | 2,
      f: number,
      r: number,
      df: number,
      dr: number,
      stepsLeft: number,
      visited: Set<string>,
    ) => {
      if (stepsLeft <= 0) return;
      const branches = stepDiagonal3P(arm, f, r, df, dr);
      for (const nxt of branches) {
        const nid = make3PCellId(nxt.arm, nxt.f, nxt.r);
        if (visited.has(nid)) continue;
        const occ = this.pieces.get(nid);
        if (!occ) {
          results.add(nid);
          const nextVisited = new Set(visited);
          nextVisited.add(nid);
          traceDiagRay(nxt.arm, nxt.f, nxt.r, nxt.df, nxt.dr, stepsLeft - 1, nextVisited);
        } else if (occ.color !== piece.color) {
          results.add(nid);
        }
      }
    };

    if (piece.type === 'p') {
      const originArm = piece.originArm ?? (piece.color === 'w' ? 0 : piece.color === 'r' ? 1 : 2);
      const forwardDr = start.arm === originArm ? 1 : -1;

      if (!attacksOnly) {
        const s1 = stepOrtho3P(start.arm, start.f, start.r, 0, forwardDr);
        if (s1) {
          const s1Id = make3PCellId(s1.arm, s1.f, s1.r);
          if (!this.pieces.has(s1Id)) {
            results.add(s1Id);
            if (start.arm === originArm && start.r === 1) {
              const s2 = stepOrtho3P(s1.arm, s1.f, s1.r, s1.df, s1.dr);
              if (s2) {
                const s2Id = make3PCellId(s2.arm, s2.f, s2.r);
                if (!this.pieces.has(s2Id)) results.add(s2Id);
              }
            }
          }
        }
      }

      for (const df of [-1, 1]) {
        const diagHits = stepDiagonal3P(start.arm, start.f, start.r, df, forwardDr);
        for (const hit of diagHits) {
          const hitId = make3PCellId(hit.arm, hit.f, hit.r);
          if (attacksOnly) {
            results.add(hitId);
          } else {
            const occ = this.pieces.get(hitId);
            if (occ && occ.color !== piece.color) results.add(hitId);
          }
        }
      }
    } else if (piece.type === 'n') {
      for (const nid of getKnightTargets3P(fromId)) {
        const occ = this.pieces.get(nid);
        if (!occ || occ.color !== piece.color) results.add(nid);
      }
    } else if (piece.type === 'r') {
      traceOrthoRay(1, 0);
      traceOrthoRay(-1, 0);
      traceOrthoRay(0, 1);
      traceOrthoRay(0, -1);
    } else if (piece.type === 'b') {
      const initVisited = new Set<string>([fromId]);
      traceDiagRay(start.arm, start.f, start.r, 1, 1, 12, initVisited);
      traceDiagRay(start.arm, start.f, start.r, -1, 1, 12, initVisited);
      traceDiagRay(start.arm, start.f, start.r, 1, -1, 12, initVisited);
      traceDiagRay(start.arm, start.f, start.r, -1, -1, 12, initVisited);
    } else if (piece.type === 'q') {
      traceOrthoRay(1, 0);
      traceOrthoRay(-1, 0);
      traceOrthoRay(0, 1);
      traceOrthoRay(0, -1);
      const initVisited = new Set<string>([fromId]);
      traceDiagRay(start.arm, start.f, start.r, 1, 1, 12, initVisited);
      traceDiagRay(start.arm, start.f, start.r, -1, 1, 12, initVisited);
      traceDiagRay(start.arm, start.f, start.r, 1, -1, 12, initVisited);
      traceDiagRay(start.arm, start.f, start.r, -1, -1, 12, initVisited);
    } else if (piece.type === 'k') {
      traceOrthoRay(1, 0, 1);
      traceOrthoRay(-1, 0, 1);
      traceOrthoRay(0, 1, 1);
      traceOrthoRay(0, -1, 1);
      const initVisited = new Set<string>([fromId]);
      traceDiagRay(start.arm, start.f, start.r, 1, 1, 1, initVisited);
      traceDiagRay(start.arm, start.f, start.r, -1, 1, 1, initVisited);
      traceDiagRay(start.arm, start.f, start.r, 1, -1, 1, initVisited);
      traceDiagRay(start.arm, start.f, start.r, -1, -1, 1, initVisited);
    }

    return Array.from(results);
  }

  // --------------------------------------------------------------------------
  // 4-PLAYER CROSS BOARD PSEUDO-LEGAL MOVE GENERATION
  // --------------------------------------------------------------------------

  private getPseudoTargets4P(fromId: string, piece: InternalPiece, attacksOnly: boolean): string[] {
    const { x, y } = parse4PCell(fromId);
    const results: string[] = [];

    const addRay = (dx: number, dy: number, maxSteps = 14) => {
      for (let step = 1; step <= maxSteps; step++) {
        const nx = x + dx * step;
        const ny = y + dy * step;
        if (!isFourPlayerValidXY(nx, ny)) break;
        const nid = make4PCellId(nx, ny);
        const occ = this.pieces.get(nid);
        if (!occ) {
          results.push(nid);
        } else {
          if (occ.color !== piece.color) results.push(nid);
          break;
        }
      }
    };

    if (piece.type === 'p') {
      const [fx, fy] = get4PForwardVec(piece.color);
      if (!attacksOnly) {
        const nx = x + fx;
        const ny = y + fy;
        if (isFourPlayerValidXY(nx, ny)) {
          const nid1 = make4PCellId(nx, ny);
          if (!this.pieces.has(nid1)) {
            results.push(nid1);
            if (is4PPawnStart(x, y, piece.color)) {
              const nx2 = x + fx * 2;
              const ny2 = y + fy * 2;
              if (isFourPlayerValidXY(nx2, ny2)) {
                const nid2 = make4PCellId(nx2, ny2);
                if (!this.pieces.has(nid2)) results.push(nid2);
              }
            }
          }
        }
      }

      // Lateral capture offsets perpendicular to forward direction
      const perps: Array<[number, number]> = fx === 0 ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
      for (const [px, py] of perps) {
        const cx = x + fx + px;
        const cy = y + fy + py;
        if (!isFourPlayerValidXY(cx, cy)) continue;
        const cid = make4PCellId(cx, cy);
        if (attacksOnly) {
          results.push(cid);
        } else {
          const occ = this.pieces.get(cid);
          if (occ && occ.color !== piece.color) results.push(cid);
        }
      }
    } else if (piece.type === 'n') {
      const deltas: Array<[number, number]> = [
        [1, 2],
        [2, 1],
        [-1, 2],
        [-2, 1],
        [1, -2],
        [2, -1],
        [-1, -2],
        [-2, -1],
      ];
      for (const [dx, dy] of deltas) {
        const nx = x + dx;
        const ny = y + dy;
        if (!isFourPlayerValidXY(nx, ny)) continue;
        const nid = make4PCellId(nx, ny);
        const occ = this.pieces.get(nid);
        if (!occ || occ.color !== piece.color) results.push(nid);
      }
    } else if (piece.type === 'r') {
      addRay(1, 0);
      addRay(-1, 0);
      addRay(0, 1);
      addRay(0, -1);
    } else if (piece.type === 'b') {
      addRay(1, 1);
      addRay(-1, 1);
      addRay(1, -1);
      addRay(-1, -1);
    } else if (piece.type === 'q') {
      addRay(1, 0);
      addRay(-1, 0);
      addRay(0, 1);
      addRay(0, -1);
      addRay(1, 1);
      addRay(-1, 1);
      addRay(1, -1);
      addRay(-1, -1);
    } else if (piece.type === 'k') {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          addRay(dx, dy, 1);
        }
      }
    }

    return results;
  }

  // --------------------------------------------------------------------------
  // BOT SCORING & SAN FORMATTING
  // --------------------------------------------------------------------------

  private evaluateBotMove(color: MultiPlayerSeatColor, move: CandidateMove, depth: number): number {
    const captured = this.pieces.get(move.to);
    const moving = this.pieces.get(move.from)!;
    let score = 0;

    if (captured) {
      // Reward capturing high-value enemy pieces (MVV-LVA)
      score += (PIECE_VALUES[captured.type] ?? 0) * 12 - (PIECE_VALUES[moving.type] ?? 0) * 0.4;
    }
    if (move.promotion) {
      score += 90;
    }
    if (move.isCastle) {
      score += 6;
    }

    // Center attraction bonus
    if (this.variant === 'three-player') {
      const dest = parse3PCell(move.to);
      score += dest.r * 0.35;
    } else {
      const dest = parse4PCell(move.to);
      const distCenter = Math.abs(dest.x - 6.5) + Math.abs(dest.y - 6.5);
      score += (13 - distCenter) * 0.25;
    }

    // Simulate 1-ply lookahead for check/checkmate & exposure safety
    const rook = move.castleRookFrom ? this.pieces.get(move.castleRookFrom) : undefined;
    this.pieces.delete(move.from);
    this.pieces.set(move.to, {
      type: move.promotion ?? moving.type,
      color: moving.color,
      originArm: moving.originArm,
    });
    if (move.castleRookFrom && move.castleRookTo && rook) {
      this.pieces.delete(move.castleRookFrom);
      this.pieces.set(move.castleRookTo, rook);
    }

    // Bonus for checking or checkmating opponents
    for (const s of this.seats) {
      if (!s.alive || s.color === color) continue;
      if (this.isKingInCheck(s.color)) {
        score += 4.5;
        if (depth >= 2 && this.getLegalCandidateMoves(s.color).length === 0) {
          score += 200; // Checkmate elimination!
        }
      }
    }

    // Penalty if destination square is hanging to enemy attack
    if (this.isCellAttackedByAnyEnemy(move.to, color)) {
      const myVal = PIECE_VALUES[move.promotion ?? moving.type] ?? 1;
      score -= myVal * (depth >= 2 ? 7.5 : 4.0);
    }

    // Restore board
    this.pieces.set(move.from, moving);
    if (captured) this.pieces.set(move.to, captured);
    else this.pieces.delete(move.to);
    if (move.castleRookFrom && move.castleRookTo && rook) {
      this.pieces.set(move.castleRookFrom, rook);
      this.pieces.delete(move.castleRookTo);
    }

    return score;
  }

  private getCellShortLabel(cellId: string): string {
    if (this.variant === 'three-player') {
      const { arm, f, r } = parse3PCell(cellId);
      const armTags = ['W', 'R', 'B'];
      const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
      return `${armTags[arm]}${files[f]}${r + 1}`;
    }
    const { x, y } = parse4PCell(cellId);
    return `${String.fromCharCode(97 + x)}${y + 1}`;
  }

  private formatMoveSan(
    piece: PieceSymbol,
    fromId: string,
    toId: string,
    isCapture: boolean,
    isCastle: 'K' | 'Q' | undefined,
    promo: PieceSymbol | undefined,
    isCheck: boolean,
    eliminated: boolean,
  ): string {
    if (isCastle === 'K') return `O-O${eliminated ? '#' : isCheck ? '+' : ''}`;
    if (isCastle === 'Q') return `O-O-O${eliminated ? '#' : isCheck ? '+' : ''}`;
    const dest = this.getCellShortLabel(toId);
    const prefix =
      piece === 'p'
        ? isCapture
          ? `${this.getCellShortLabel(fromId).slice(0, 2)}x`
          : ''
        : `${piece.toUpperCase()}${isCapture ? 'x' : ''}`;
    const promoStr = promo ? `=${promo.toUpperCase()}` : '';
    const suffix = eliminated ? '#' : isCheck ? '+' : '';
    return `${prefix}${dest}${promoStr}${suffix}`;
  }
}
