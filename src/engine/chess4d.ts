import type { Color, PieceSymbol } from 'chess.js';
import type {
  Board4DSnapshot,
  Coord4D,
  GameOverInfo,
  MoveEvent4D,
  Piece4D,
  Square4DKey,
} from '../types/chess';

export const FILES_4D = ['a', 'b', 'c', 'd', 'e'] as const;
export const DIM_X = 5;
export const DIM_Y = 5;
export const DIM_Z = 2;
export const DIM_W = 2;
export const TOTAL_CELLS_4D = DIM_X * DIM_Y * DIM_Z * DIM_W; // 100

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 340,
  b: 380,
  r: 520,
  q: 980,
  k: 20000,
};

const START_COUNTS_4D: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 10,
};

export function coord4DToIndex(c: Coord4D): number {
  return ((c.w * DIM_Z + c.z) * DIM_Y + c.y) * DIM_X + c.x;
}

export function indexToCoord4D(idx: number): Coord4D {
  const x = idx % DIM_X;
  const r1 = Math.floor(idx / DIM_X);
  const y = r1 % DIM_Y;
  const r2 = Math.floor(r1 / DIM_Y);
  const z = r2 % DIM_Z;
  const w = Math.floor(r2 / DIM_Z);
  return { x, y, z, w };
}

export function isValidCoord4D(x: number, y: number, z: number, w: number): boolean {
  return x >= 0 && x < DIM_X && y >= 0 && y < DIM_Y && z >= 0 && z < DIM_Z && w >= 0 && w < DIM_W;
}

export function toSquare4DKey(c: Coord4D): Square4DKey {
  return `${FILES_4D[c.x]}${c.y + 1}z${c.z}w${c.w}`;
}

export function parseSquare4DKey(key: Square4DKey): Coord4D {
  const x = FILES_4D.indexOf(key[0] as (typeof FILES_4D)[number]);
  const y = parseInt(key[1], 10) - 1;
  const z = parseInt(key[3], 10);
  const w = parseInt(key[5], 10);
  return { x, y, z, w };
}

// Precompute 4D movement vectors
const ORTHO_DIRS_4D: Array<[number, number, number, number]> = [
  [1, 0, 0, 0],
  [-1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, -1, 0, 0],
  [0, 0, 1, 0],
  [0, 0, -1, 0],
  [0, 0, 0, 1],
  [0, 0, 0, -1],
];

const DIAG2_DIRS_4D: Array<[number, number, number, number]> = (() => {
  const dirs: Array<[number, number, number, number]> = [];
  for (let a = 0; a < 4; a++) {
    for (let b = a + 1; b < 4; b++) {
      for (const sa of [-1, 1]) {
        for (const sb of [-1, 1]) {
          const v: [number, number, number, number] = [0, 0, 0, 0];
          v[a] = sa;
          v[b] = sb;
          dirs.push(v);
        }
      }
    }
  }
  return dirs;
})();

const QUEEN_DIRS_4D = [...ORTHO_DIRS_4D, ...DIAG2_DIRS_4D];

const KNIGHT_VECTORS_4D: Array<[number, number, number, number]> = (() => {
  const vecs: Array<[number, number, number, number]> = [];
  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 4; b++) {
      if (a === b) continue;
      for (const sa of [-2, 2]) {
        for (const sb of [-1, 1]) {
          const v: [number, number, number, number] = [0, 0, 0, 0];
          v[a] = sa;
          v[b] = sb;
          vecs.push(v);
        }
      }
    }
  }
  return vecs;
})();

const KING_VECTORS_4D: Array<[number, number, number, number]> = (() => {
  const vecs: Array<[number, number, number, number]> = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dw = -1; dw <= 1; dw++) {
          if (dx === 0 && dy === 0 && dz === 0 && dw === 0) continue;
          vecs.push([dx, dy, dz, dw]);
        }
      }
    }
  }
  return vecs;
})();

function getPawnStepVectors(color: Color): Array<[number, number, number, number]> {
  const d = color === 'w' ? 1 : -1;
  return [
    [0, d, 0, 0],
    [0, 0, d, 0],
    [0, 0, 0, d],
  ];
}

function getPawnCaptureVectors(color: Color): Array<[number, number, number, number]> {
  const d = color === 'w' ? 1 : -1;
  return [
    [-1, d, 0, 0],
    [1, d, 0, 0],
    [-1, 0, d, 0],
    [1, 0, d, 0],
    [-1, 0, 0, d],
    [1, 0, 0, d],
    [0, d, d, 0],
    [0, d, 0, d],
  ];
}

interface InternalMove4D {
  fromIdx: number;
  toIdx: number;
  piece: PieceSymbol;
  color: Color;
  captured?: PieceSymbol;
  capturedColor?: Color;
  promotion?: PieceSymbol;
}

interface UndoEntry4D {
  grid: Array<Piece4D | null>;
  turn: Color;
  halfMoveClock: number;
  lastMove: MoveEvent4D | null;
}

function createInitialGrid(): Array<Piece4D | null> {
  const grid: Array<Piece4D | null> = new Array(TOTAL_CELLS_4D).fill(null);

  const put = (x: number, y: number, z: number, w: number, type: PieceSymbol, color: Color) => {
    grid[coord4DToIndex({ x, y, z, w })] = { type, color };
  };

  // White Home Universe (Z0, W0)
  const whiteBack: PieceSymbol[] = ['r', 'n', 'k', 'q', 'b'];
  for (let x = 0; x < 5; x++) {
    put(x, 0, 0, 0, whiteBack[x], 'w');
    put(x, 1, 0, 0, 'p', 'w');
  }

  // White Upper Vanguard (Z1, W0)
  put(0, 0, 1, 0, 'b', 'w');
  put(2, 0, 1, 0, 'r', 'w');
  put(4, 0, 1, 0, 'n', 'w');
  for (let x = 0; x < 5; x++) {
    put(x, 1, 1, 0, 'p', 'w');
  }

  // Black Home Universe (Z1, W1)
  const blackBack: PieceSymbol[] = ['r', 'n', 'k', 'q', 'b'];
  for (let x = 0; x < 5; x++) {
    put(x, 4, 1, 1, blackBack[x], 'b');
    put(x, 3, 1, 1, 'p', 'b');
  }

  // Black Lower Vanguard (Z0, W1)
  put(0, 4, 0, 1, 'b', 'b');
  put(2, 4, 0, 1, 'r', 'b');
  put(4, 4, 0, 1, 'n', 'b');
  for (let x = 0; x < 5; x++) {
    put(x, 3, 0, 1, 'p', 'b');
  }

  return grid;
}

function findKingIndex(grid: Array<Piece4D | null>, color: Color): number {
  for (let i = 0; i < TOTAL_CELLS_4D; i++) {
    const p = grid[i];
    if (p && p.color === color && p.type === 'k') return i;
  }
  return -1;
}

function isIndexAttackedBy(grid: Array<Piece4D | null>, targetIdx: number, attacker: Color): boolean {
  const c = indexToCoord4D(targetIdx);

  // Knights
  for (const [dx, dy, dz, dw] of KNIGHT_VECTORS_4D) {
    const nx = c.x + dx;
    const ny = c.y + dy;
    const nz = c.z + dz;
    const nw = c.w + dw;
    if (!isValidCoord4D(nx, ny, nz, nw)) continue;
    const p = grid[coord4DToIndex({ x: nx, y: ny, z: nz, w: nw })];
    if (p && p.color === attacker && p.type === 'n') return true;
  }

  // Kings
  for (const [dx, dy, dz, dw] of KING_VECTORS_4D) {
    const nx = c.x + dx;
    const ny = c.y + dy;
    const nz = c.z + dz;
    const nw = c.w + dw;
    if (!isValidCoord4D(nx, ny, nz, nw)) continue;
    const p = grid[coord4DToIndex({ x: nx, y: ny, z: nz, w: nw })];
    if (p && p.color === attacker && p.type === 'k') return true;
  }

  // Pawns (reverse attacker capture offsets)
  for (const [dx, dy, dz, dw] of getPawnCaptureVectors(attacker)) {
    const nx = c.x - dx;
    const ny = c.y - dy;
    const nz = c.z - dz;
    const nw = c.w - dw;
    if (!isValidCoord4D(nx, ny, nz, nw)) continue;
    const p = grid[coord4DToIndex({ x: nx, y: ny, z: nz, w: nw })];
    if (p && p.color === attacker && p.type === 'p') return true;
  }

  // Ortho sliders (Rook, Queen)
  for (const [dx, dy, dz, dw] of ORTHO_DIRS_4D) {
    let step = 1;
    while (true) {
      const nx = c.x + dx * step;
      const ny = c.y + dy * step;
      const nz = c.z + dz * step;
      const nw = c.w + dw * step;
      if (!isValidCoord4D(nx, ny, nz, nw)) break;
      const p = grid[coord4DToIndex({ x: nx, y: ny, z: nz, w: nw })];
      if (p) {
        if (p.color === attacker && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      step++;
    }
  }

  // 2-axis diagonal sliders (Bishop, Queen)
  for (const [dx, dy, dz, dw] of DIAG2_DIRS_4D) {
    let step = 1;
    while (true) {
      const nx = c.x + dx * step;
      const ny = c.y + dy * step;
      const nz = c.z + dz * step;
      const nw = c.w + dw * step;
      if (!isValidCoord4D(nx, ny, nz, nw)) break;
      const p = grid[coord4DToIndex({ x: nx, y: ny, z: nz, w: nw })];
      if (p) {
        if (p.color === attacker && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      step++;
    }
  }

  return false;
}

function isInCheck(grid: Array<Piece4D | null>, color: Color): boolean {
  const kIdx = findKingIndex(grid, color);
  if (kIdx < 0) return true;
  const opp: Color = color === 'w' ? 'b' : 'w';
  return isIndexAttackedBy(grid, kIdx, opp);
}

function generatePseudoMovesForIndex(
  grid: Array<Piece4D | null>,
  fromIdx: number,
  color: Color,
): InternalMove4D[] {
  const piece = grid[fromIdx];
  if (!piece || piece.color !== color) return [];

  const c = indexToCoord4D(fromIdx);
  const moves: InternalMove4D[] = [];
  const promoRank = color === 'w' ? 4 : 0;

  if (piece.type === 'p') {
    for (const [dx, dy, dz, dw] of getPawnStepVectors(color)) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      const nz = c.z + dz;
      const nw = c.w + dw;
      if (!isValidCoord4D(nx, ny, nz, nw)) continue;
      const toIdx = coord4DToIndex({ x: nx, y: ny, z: nz, w: nw });
      if (!grid[toIdx]) {
        if (ny === promoRank) {
          for (const promo of ['q', 'r', 'b', 'n'] as PieceSymbol[]) {
            moves.push({ fromIdx, toIdx, piece: 'p', color, promotion: promo });
          }
        } else {
          moves.push({ fromIdx, toIdx, piece: 'p', color });
        }
      }
    }

    for (const [dx, dy, dz, dw] of getPawnCaptureVectors(color)) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      const nz = c.z + dz;
      const nw = c.w + dw;
      if (!isValidCoord4D(nx, ny, nz, nw)) continue;
      const toIdx = coord4DToIndex({ x: nx, y: ny, z: nz, w: nw });
      const target = grid[toIdx];
      if (target && target.color !== color) {
        if (ny === promoRank) {
          for (const promo of ['q', 'r', 'b', 'n'] as PieceSymbol[]) {
            moves.push({
              fromIdx,
              toIdx,
              piece: 'p',
              color,
              captured: target.type,
              capturedColor: target.color,
              promotion: promo,
            });
          }
        } else {
          moves.push({
            fromIdx,
            toIdx,
            piece: 'p',
            color,
            captured: target.type,
            capturedColor: target.color,
          });
        }
      }
    }
    return moves;
  }

  if (piece.type === 'n' || piece.type === 'k') {
    const vecs = piece.type === 'n' ? KNIGHT_VECTORS_4D : KING_VECTORS_4D;
    for (const [dx, dy, dz, dw] of vecs) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      const nz = c.z + dz;
      const nw = c.w + dw;
      if (!isValidCoord4D(nx, ny, nz, nw)) continue;
      const toIdx = coord4DToIndex({ x: nx, y: ny, z: nz, w: nw });
      const target = grid[toIdx];
      if (!target) {
        moves.push({ fromIdx, toIdx, piece: piece.type, color });
      } else if (target.color !== color) {
        moves.push({
          fromIdx,
          toIdx,
          piece: piece.type,
          color,
          captured: target.type,
          capturedColor: target.color,
        });
      }
    }
    return moves;
  }

  const dirs =
    piece.type === 'r' ? ORTHO_DIRS_4D : piece.type === 'b' ? DIAG2_DIRS_4D : QUEEN_DIRS_4D;
  for (const [dx, dy, dz, dw] of dirs) {
    let step = 1;
    while (true) {
      const nx = c.x + dx * step;
      const ny = c.y + dy * step;
      const nz = c.z + dz * step;
      const nw = c.w + dw * step;
      if (!isValidCoord4D(nx, ny, nz, nw)) break;
      const toIdx = coord4DToIndex({ x: nx, y: ny, z: nz, w: nw });
      const target = grid[toIdx];
      if (!target) {
        moves.push({ fromIdx, toIdx, piece: piece.type, color });
      } else {
        if (target.color !== color) {
          moves.push({
            fromIdx,
            toIdx,
            piece: piece.type,
            color,
            captured: target.type,
            capturedColor: target.color,
          });
        }
        break;
      }
      step++;
    }
  }

  return moves;
}

function getAllLegalMoves(grid: Array<Piece4D | null>, color: Color): InternalMove4D[] {
  const legal: InternalMove4D[] = [];
  for (let idx = 0; idx < TOTAL_CELLS_4D; idx++) {
    const p = grid[idx];
    if (!p || p.color !== color) continue;
    const pseudo = generatePseudoMovesForIndex(grid, idx, color);
    for (const m of pseudo) {
      const prevFrom = grid[m.fromIdx];
      const prevTo = grid[m.toIdx];
      grid[m.toIdx] = m.promotion ? { type: m.promotion, color: m.color } : prevFrom;
      grid[m.fromIdx] = null;

      if (!isInCheck(grid, color)) {
        legal.push(m);
      }

      grid[m.fromIdx] = prevFrom;
      grid[m.toIdx] = prevTo;
    }
  }
  return legal;
}

function evaluateGrid4D(grid: Array<Piece4D | null>): number {
  let score = 0;
  for (let i = 0; i < TOTAL_CELLS_4D; i++) {
    const p = grid[i];
    if (!p) continue;
    const c = indexToCoord4D(i);
    let val = PIECE_VALUES[p.type];

    // Positional hyper-center & advancement bonuses
    const centerDist = Math.abs(c.x - 2) + Math.abs(c.y - 2);
    if (p.type === 'p') {
      const progress = p.color === 'w' ? c.y + c.z + c.w : (4 - c.y) + (1 - c.z) + (1 - c.w);
      val += progress * 14;
      if (c.x === 2) val += 10;
    } else if (p.type === 'k') {
      // Keep king relatively shielded on edge early, penalize exposed center
      val -= (4 - centerDist) * 8;
    } else {
      val += (4 - centerDist) * 10;
    }

    score += p.color === 'w' ? val : -val;
  }
  return score;
}

function orderMoves4D(moves: InternalMove4D[]): InternalMove4D[] {
  return moves.sort((a, b) => {
    const sa =
      (a.captured ? 10 * PIECE_VALUES[a.captured] - PIECE_VALUES[a.piece] : 0) +
      (a.promotion ? PIECE_VALUES[a.promotion] : 0);
    const sb =
      (b.captured ? 10 * PIECE_VALUES[b.captured] - PIECE_VALUES[b.piece] : 0) +
      (b.promotion ? PIECE_VALUES[b.promotion] : 0);
    return sb - sa;
  });
}

function formatSan4D(m: InternalMove4D, isCheck: boolean, isCheckmate: boolean): string {
  const fromC = indexToCoord4D(m.fromIdx);
  const toC = indexToCoord4D(m.toIdx);
  const pieceLetter = m.piece === 'p' ? '' : m.piece.toUpperCase();
  const fromStr = `${FILES_4D[fromC.x]}${fromC.y + 1}`;
  const toStr = `${FILES_4D[toC.x]}${toC.y + 1}`;
  const sliceChanged = fromC.z !== toC.z || fromC.w !== toC.w;
  const sliceSuffix = sliceChanged ? `[${toC.z},${toC.w}]` : '';
  const sep = m.captured ? '×' : '-';
  const promo = m.promotion ? `=${m.promotion.toUpperCase()}` : '';
  const checkSuffix = isCheckmate ? '#' : isCheck ? '+' : '';
  return `${pieceLetter}${fromStr}${sep}${toStr}${sliceSuffix}${promo}${checkSuffix}`;
}

export class Chess4DEngine {
  private grid: Array<Piece4D | null>;
  private turn: Color = 'w';
  private moveCounter = 0;
  private halfMoveClock = 0;
  private lastMove: MoveEvent4D | null = null;
  private undoStack: UndoEntry4D[] = [];

  constructor() {
    this.grid = createInitialGrid();
  }

  public reset() {
    this.grid = createInitialGrid();
    this.turn = 'w';
    this.moveCounter = 0;
    this.halfMoveClock = 0;
    this.lastMove = null;
    this.undoStack = [];
  }

  public getTurn(): Color {
    return this.turn;
  }

  public getPieceAt(key: Square4DKey): Piece4D | null {
    const coord = parseSquare4DKey(key);
    if (!isValidCoord4D(coord.x, coord.y, coord.z, coord.w)) return null;
    return this.grid[coord4DToIndex(coord)];
  }

  public isPromotionMove(from: Square4DKey, to: Square4DKey): boolean {
    const piece = this.getPieceAt(from);
    if (!piece || piece.type !== 'p') return false;
    const toC = parseSquare4DKey(to);
    return (piece.color === 'w' && toC.y === 4) || (piece.color === 'b' && toC.y === 0);
  }

  public getLegalTargetsForSquare(key: Square4DKey): { to: Square4DKey; isCapture: boolean }[] {
    const coord = parseSquare4DKey(key);
    if (!isValidCoord4D(coord.x, coord.y, coord.z, coord.w)) return [];
    const fromIdx = coord4DToIndex(coord);
    const piece = this.grid[fromIdx];
    if (!piece || piece.color !== this.turn) return [];

    const pseudo = generatePseudoMovesForIndex(this.grid, fromIdx, this.turn);
    const targets = new Map<Square4DKey, boolean>();

    for (const m of pseudo) {
      const prevFrom = this.grid[m.fromIdx];
      const prevTo = this.grid[m.toIdx];
      this.grid[m.toIdx] = m.promotion ? { type: m.promotion, color: m.color } : prevFrom;
      this.grid[m.fromIdx] = null;

      if (!isInCheck(this.grid, this.turn)) {
        const toKey = toSquare4DKey(indexToCoord4D(m.toIdx));
        targets.set(toKey, Boolean(m.captured) || (targets.get(toKey) ?? false));
      }

      this.grid[m.fromIdx] = prevFrom;
      this.grid[m.toIdx] = prevTo;
    }

    return Array.from(targets.entries()).map(([to, isCapture]) => ({ to, isCapture }));
  }

  public makeMove(from: Square4DKey, to: Square4DKey, promotion?: PieceSymbol): MoveEvent4D | null {
    const fromC = parseSquare4DKey(from);
    const toC = parseSquare4DKey(to);
    if (!isValidCoord4D(fromC.x, fromC.y, fromC.z, fromC.w)) return null;
    if (!isValidCoord4D(toC.x, toC.y, toC.z, toC.w)) return null;

    const fromIdx = coord4DToIndex(fromC);
    const toIdx = coord4DToIndex(toC);
    const legal = getAllLegalMoves(this.grid, this.turn);

    const match = legal.find(
      (m) =>
        m.fromIdx === fromIdx &&
        m.toIdx === toIdx &&
        (!m.promotion || m.promotion === (promotion ?? 'q')),
    );
    if (!match) return null;

    this.undoStack.push({
      grid: this.grid.map((p) => (p ? { ...p } : null)),
      turn: this.turn,
      halfMoveClock: this.halfMoveClock,
      lastMove: this.lastMove,
    });

    const movingPiece = this.grid[fromIdx]!;
    this.grid[toIdx] = match.promotion ? { type: match.promotion, color: this.turn } : movingPiece;
    this.grid[fromIdx] = null;

    if (match.piece === 'p' || match.captured) {
      this.halfMoveClock = 0;
    } else {
      this.halfMoveClock += 1;
    }

    const opp: Color = this.turn === 'w' ? 'b' : 'w';
    const oppInCheck = isInCheck(this.grid, opp);
    const oppLegal = getAllLegalMoves(this.grid, opp);
    const isCheckmate = oppInCheck && oppLegal.length === 0;

    this.moveCounter += 1;
    const evt: MoveEvent4D = {
      id: this.moveCounter,
      from,
      to,
      fromCoord: fromC,
      toCoord: toC,
      piece: match.piece,
      color: this.turn,
      san: formatSan4D(match, oppInCheck, isCheckmate),
      captured: match.captured,
      capturedColor: match.capturedColor,
      isCheck: oppInCheck,
      isCheckmate,
      isPromotion: Boolean(match.promotion),
      promotionPiece: match.promotion,
    };

    this.turn = opp;
    this.lastMove = evt;
    return evt;
  }

  public undoLastSteps(steps: number): number {
    let undone = 0;
    for (let i = 0; i < steps; i++) {
      const snap = this.undoStack.pop();
      if (!snap) break;
      this.grid = snap.grid;
      this.turn = snap.turn;
      this.halfMoveClock = snap.halfMoveClock;
      this.lastMove = snap.lastMove;
      undone++;
    }
    return undone;
  }

  public getCheckedKingSquare(): Square4DKey | null {
    if (!isInCheck(this.grid, this.turn)) return null;
    const kIdx = findKingIndex(this.grid, this.turn);
    return kIdx >= 0 ? toSquare4DKey(indexToCoord4D(kIdx)) : null;
  }

  public getGameOverInfo(): GameOverInfo | null {
    if (this.halfMoveClock >= 90) {
      return {
        winner: 'draw',
        title: 'Draw in 4D Space',
        reason: '90 half-moves without a capture or pawn push',
      };
    }

    const legal = getAllLegalMoves(this.grid, this.turn);
    if (legal.length === 0) {
      if (isInCheck(this.grid, this.turn)) {
        const winner: Color = this.turn === 'w' ? 'b' : 'w';
        return {
          winner,
          title: winner === 'w' ? 'Hyper-Mate! White Wins' : 'Hyper-Mate! Black Wins',
          reason: `${this.turn === 'w' ? 'White' : 'Black'} King is checkmated across all 4 dimensions`,
        };
      }
      return {
        winner: 'draw',
        title: 'Stalemate in 4D Space',
        reason: 'Side to move has no legal moves remaining',
      };
    }

    // Check insufficient material (only Kings remaining)
    let nonKingCount = 0;
    for (let i = 0; i < TOTAL_CELLS_4D; i++) {
      const p = this.grid[i];
      if (p && p.type !== 'k') nonKingCount++;
    }
    if (nonKingCount === 0) {
      return {
        winner: 'draw',
        title: 'Draw: Insufficient Material',
        reason: 'Only Kings remain across all 4 planes',
      };
    }

    return null;
  }

  public getSnapshot(): Board4DSnapshot {
    const pieces: Board4DSnapshot['pieces'] = [];
    for (let i = 0; i < TOTAL_CELLS_4D; i++) {
      const p = this.grid[i];
      if (!p) continue;
      const coord = indexToCoord4D(i);
      pieces.push({
        key: toSquare4DKey(coord),
        coord,
        type: p.type,
        color: p.color,
      });
    }
    const over = this.getGameOverInfo();
    const defeatedKingSquare =
      over && over.winner !== 'draw'
        ? (() => {
            const loser: Color = over.winner === 'w' ? 'b' : 'w';
            const kIdx = findKingIndex(this.grid, loser);
            return kIdx >= 0 ? toSquare4DKey(indexToCoord4D(kIdx)) : null;
          })()
        : null;

    return {
      pieces,
      turn: this.turn,
      checkedKingSquare: this.getCheckedKingSquare(),
      defeatedKingSquare,
      lastMove: this.lastMove,
    };
  }

  public getMaterialSummary(): {
    capturedByWhite: PieceSymbol[];
    capturedByBlack: PieceSymbol[];
    advantageWhite: number;
  } {
    const present: Record<Color, Record<PieceSymbol, number>> = {
      w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
      b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    };
    const matValues: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    let scoreW = 0;
    let scoreB = 0;

    for (let i = 0; i < TOTAL_CELLS_4D; i++) {
      const p = this.grid[i];
      if (!p) continue;
      present[p.color][p.type]++;
      if (p.color === 'w') scoreW += matValues[p.type];
      else scoreB += matValues[p.type];
    }

    const capturedByWhite: PieceSymbol[] = [];
    const capturedByBlack: PieceSymbol[] = [];
    for (const type of ['q', 'r', 'b', 'n', 'p'] as Array<Exclude<PieceSymbol, 'k'>>) {
      const lostB = Math.max(0, START_COUNTS_4D[type] - present.b[type]);
      for (let i = 0; i < lostB; i++) capturedByWhite.push(type);
      const lostW = Math.max(0, START_COUNTS_4D[type] - present.w[type]);
      for (let i = 0; i < lostW; i++) capturedByBlack.push(type);
    }

    return {
      capturedByWhite,
      capturedByBlack,
      advantageWhite: scoreW - scoreB,
    };
  }

  private minimax(
    grid: Array<Piece4D | null>,
    depth: number,
    alpha: number,
    beta: number,
    turn: Color,
  ): number {
    if (depth <= 0) {
      return evaluateGrid4D(grid);
    }

    const moves = orderMoves4D(getAllLegalMoves(grid, turn));
    if (moves.length === 0) {
      if (isInCheck(grid, turn)) {
        return turn === 'w' ? -99000 - depth : 99000 + depth;
      }
      return 0;
    }

    // Cap branching at deeper plies to keep UI responsive (<50ms)
    const sliceLimit = depth >= 2 ? 26 : 36;
    const candidateMoves = moves.slice(0, sliceLimit);
    const nextTurn: Color = turn === 'w' ? 'b' : 'w';

    if (turn === 'w') {
      let best = -Infinity;
      for (const m of candidateMoves) {
        const prevFrom = grid[m.fromIdx];
        const prevTo = grid[m.toIdx];
        grid[m.toIdx] = m.promotion ? { type: m.promotion, color: m.color } : prevFrom;
        grid[m.fromIdx] = null;

        const val = this.minimax(grid, depth - 1, alpha, beta, nextTurn);

        grid[m.fromIdx] = prevFrom;
        grid[m.toIdx] = prevTo;

        if (val > best) best = val;
        if (val > alpha) alpha = val;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of candidateMoves) {
        const prevFrom = grid[m.fromIdx];
        const prevTo = grid[m.toIdx];
        grid[m.toIdx] = m.promotion ? { type: m.promotion, color: m.color } : prevFrom;
        grid[m.fromIdx] = null;

        const val = this.minimax(grid, depth - 1, alpha, beta, nextTurn);

        grid[m.fromIdx] = prevFrom;
        grid[m.toIdx] = prevTo;

        if (val < best) best = val;
        if (val < beta) beta = val;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  public computeBestBotMove(
    depth: number,
    randomness: number,
  ): { from: Square4DKey; to: Square4DKey; promotion?: PieceSymbol } | null {
    const moves = orderMoves4D(getAllLegalMoves(this.grid, this.turn));
    if (moves.length === 0) return null;

    if (randomness > 0 && Math.random() < randomness) {
      const pool = moves.slice(0, Math.min(moves.length, 7));
      const picked = pool[Math.floor(Math.random() * pool.length)];
      return {
        from: toSquare4DKey(indexToCoord4D(picked.fromIdx)),
        to: toSquare4DKey(indexToCoord4D(picked.toIdx)),
        promotion: picked.promotion,
      };
    }

    const searchGrid = this.grid.map((p) => (p ? { ...p } : null));
    const searchDepth = Math.min(2, Math.max(1, depth)) - 1;
    const isMax = this.turn === 'w';
    const nextTurn: Color = isMax ? 'b' : 'w';

    let bestMove = moves[0];
    let bestScore = isMax ? -Infinity : Infinity;
    const topCandidates = moves.slice(0, 38);

    for (const m of topCandidates) {
      const prevFrom = searchGrid[m.fromIdx];
      const prevTo = searchGrid[m.toIdx];
      searchGrid[m.toIdx] = m.promotion ? { type: m.promotion, color: m.color } : prevFrom;
      searchGrid[m.fromIdx] = null;

      let score = this.minimax(searchGrid, searchDepth, -Infinity, Infinity, nextTurn);
      if (isInCheck(searchGrid, nextTurn)) {
        score += isMax ? 65 : -65;
      }

      searchGrid[m.fromIdx] = prevFrom;
      searchGrid[m.toIdx] = prevTo;

      const jitter = randomness > 0 ? (Math.random() - 0.5) * randomness * 130 : 0;
      const adjusted = score + jitter;

      if (isMax ? adjusted > bestScore : adjusted < bestScore) {
        bestScore = adjusted;
        bestMove = m;
      }
    }

    return {
      from: toSquare4DKey(indexToCoord4D(bestMove.fromIdx)),
      to: toSquare4DKey(indexToCoord4D(bestMove.toIdx)),
      promotion: bestMove.promotion,
    };
  }
}
