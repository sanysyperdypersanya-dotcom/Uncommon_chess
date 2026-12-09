import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface HungryKingsState {
  absorbed: { w: PieceSymbol[]; b: PieceSymbol[] };
  winner: Color | null;
}

export interface HungryMove {
  from: Square;
  to: Square;
  piece: PieceSymbol;
  color: Color;
  captured?: PieceSymbol;
  capturedColor?: Color;
  promotion?: PieceSymbol;
  isEnPassant: boolean;
  enPassantSquare?: Square;
  isCastle: boolean;
  castleRookFrom?: Square;
  castleRookTo?: Square;
}

interface BoardCell {
  type: PieceSymbol;
  color: Color;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const ABSORB_BONUS: Record<PieceSymbol, number> = {
  p: 65,
  n: 290,
  b: 310,
  r: 430,
  q: 720,
  k: 0,
};

function sqToCoords(sq: Square): [number, number] {
  return [FILES.indexOf(sq[0] as (typeof FILES)[number]), parseInt(sq[1], 10) - 1];
}

function coordsToSq(f: number, r: number): Square | null {
  if (f < 0 || f > 7 || r < 0 || r > 7) return null;
  return `${FILES[f]}${r + 1}` as Square;
}

function idxToCoords(idx: number): [number, number] {
  return [idx & 7, idx >> 3];
}

function coordsToIdx(f: number, r: number): number {
  return (r << 3) | f;
}

function sqToIdx(sq: Square): number {
  const [f, r] = sqToCoords(sq);
  return coordsToIdx(f, r);
}

function idxToSq(idx: number): Square {
  const [f, r] = idxToCoords(idx);
  return `${FILES[f]}${r + 1}` as Square;
}

function chessToGrid(chess: Chess): Array<BoardCell | null> {
  const grid: Array<BoardCell | null> = new Array(64).fill(null);
  const board = chess.board();
  // chess.board()[0] is rank 8 (r = 7), [7] is rank 1 (r = 0)
  for (let row = 0; row < 8; row++) {
    const r = 7 - row;
    for (let f = 0; f < 8; f++) {
      const p = board[row][f];
      if (p) {
        grid[coordsToIdx(f, r)] = { type: p.type, color: p.color };
      }
    }
  }
  return grid;
}

function findKingIdxOnGrid(grid: Array<BoardCell | null>, color: Color): number {
  for (let i = 0; i < 64; i++) {
    const c = grid[i];
    if (c && c.type === 'k' && c.color === color) return i;
  }
  return -1;
}

export function findHungryKingSquare(chess: Chess, color: Color): Square | null {
  const idx = findKingIdxOnGrid(chessToGrid(chess), color);
  return idx >= 0 ? idxToSq(idx) : null;
}

const KNIGHT_STEPS: ReadonlyArray<[number, number]> = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const DIAG_DIRS: ReadonlyArray<[number, number]> = [
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];

const ORTHO_DIRS: ReadonlyArray<[number, number]> = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
];

function isGridSquareAttacked(
  grid: Array<BoardCell | null>,
  targetIdx: number,
  attackerColor: Color,
  absorbed: { w: PieceSymbol[]; b: PieceSymbol[] },
): boolean {
  const [tf, tr] = idxToCoords(targetIdx);
  const kingAbilities = absorbed[attackerColor];
  const kingHasKnight = kingAbilities.includes('n');
  const kingHasDiag = kingAbilities.includes('b') || kingAbilities.includes('q');
  const kingHasOrtho = kingAbilities.includes('r') || kingAbilities.includes('q');

  // 1. Pawns attacking diagonally forward into target
  const pawnFromOffset = attackerColor === 'w' ? -1 : 1;
  for (const df of [-1, 1]) {
    const nf = tf + df;
    const nr = tr + pawnFromOffset;
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      const p = grid[coordsToIdx(nf, nr)];
      if (p && p.color === attackerColor && p.type === 'p') return true;
    }
  }

  // 2. Knights (or Hungry King with absorbed Knight ability)
  for (const [df, dr] of KNIGHT_STEPS) {
    const nf = tf + df;
    const nr = tr + dr;
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      const p = grid[coordsToIdx(nf, nr)];
      if (p && p.color === attackerColor && (p.type === 'n' || (kingHasKnight && p.type === 'k'))) {
        return true;
      }
    }
  }

  // 3. Adjacent Hungry King (base 1-step)
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const nf = tf + df;
      const nr = tr + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        const p = grid[coordsToIdx(nf, nr)];
        if (p && p.color === attackerColor && p.type === 'k') return true;
      }
    }
  }

  // 4. Diagonal rays (Bishop / Queen / Hungry King with b or q)
  for (const [df, dr] of DIAG_DIRS) {
    let step = 1;
    while (true) {
      const nf = tf + df * step;
      const nr = tr + dr * step;
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break;
      const p = grid[coordsToIdx(nf, nr)];
      if (p) {
        if (
          p.color === attackerColor &&
          (p.type === 'b' || p.type === 'q' || (kingHasDiag && p.type === 'k'))
        ) {
          return true;
        }
        break;
      }
      step++;
    }
  }

  // 5. Orthogonal rays (Rook / Queen / Hungry King with r or q)
  for (const [df, dr] of ORTHO_DIRS) {
    let step = 1;
    while (true) {
      const nf = tf + df * step;
      const nr = tr + dr * step;
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break;
      const p = grid[coordsToIdx(nf, nr)];
      if (p) {
        if (
          p.color === attackerColor &&
          (p.type === 'r' || p.type === 'q' || (kingHasOrtho && p.type === 'k'))
        ) {
          return true;
        }
        break;
      }
      step++;
    }
  }

  return false;
}

export function isHungryInCheck(
  chess: Chess,
  color: Color,
  state: HungryKingsState,
): boolean {
  const grid = chessToGrid(chess);
  const kIdx = findKingIdxOnGrid(grid, color);
  if (kIdx < 0) return false;
  const enemy: Color = color === 'w' ? 'b' : 'w';
  return isGridSquareAttacked(grid, kIdx, enemy, state.absorbed);
}

function getPseudoMovesOnGrid(
  grid: Array<BoardCell | null>,
  color: Color,
  castling: string,
  epSqStr: string,
  absorbed: { w: PieceSymbol[]; b: PieceSymbol[] },
  filterSquare?: Square,
): HungryMove[] {
  const moves: HungryMove[] = [];
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const epIdx = epSqStr !== '-' ? sqToIdx(epSqStr as Square) : -1;
  const filterIdx = filterSquare ? sqToIdx(filterSquare) : -1;
  const kingAbilities = absorbed[color];

  for (let idx = 0; idx < 64; idx++) {
    if (filterIdx >= 0 && idx !== filterIdx) continue;
    const cell = grid[idx];
    if (!cell || cell.color !== color) continue;

    const [f, r] = idxToCoords(idx);
    const fromSq = idxToSq(idx);

    const push = (
      toIdx: number,
      promotion?: PieceSymbol,
      isEnPassant = false,
      enPassantSquare?: Square,
      isCastle = false,
      castleRookFrom?: Square,
      castleRookTo?: Square,
    ) => {
      const target = grid[toIdx];
      let captured = target?.type;
      let capturedColor = target?.color;
      if (isEnPassant && enPassantSquare) {
        const epVictim = grid[sqToIdx(enPassantSquare)];
        captured = epVictim?.type ?? 'p';
        capturedColor = epVictim?.color ?? enemy;
      }
      moves.push({
        from: fromSq,
        to: idxToSq(toIdx),
        piece: cell.type,
        color,
        captured,
        capturedColor,
        promotion,
        isEnPassant,
        enPassantSquare,
        isCastle,
        castleRookFrom,
        castleRookTo,
      });
    };

    if (cell.type === 'p') {
      const dir = color === 'w' ? 1 : -1;
      const startRank = color === 'w' ? 1 : 6;
      const promoRank = color === 'w' ? 7 : 0;

      const oneR = r + dir;
      if (oneR >= 0 && oneR < 8) {
        const oneIdx = coordsToIdx(f, oneR);
        if (!grid[oneIdx]) {
          if (oneR === promoRank) {
            for (const pr of ['q', 'r', 'b', 'n'] as PieceSymbol[]) push(oneIdx, pr);
          } else {
            push(oneIdx);
            if (r === startRank) {
              const twoR = r + dir * 2;
              const twoIdx = coordsToIdx(f, twoR);
              if (!grid[twoIdx]) push(twoIdx);
            }
          }
        }

        for (const df of [-1, 1]) {
          const cf = f + df;
          if (cf < 0 || cf > 7) continue;
          const capIdx = coordsToIdx(cf, oneR);
          const target = grid[capIdx];
          if (target && target.color === enemy) {
            if (oneR === promoRank) {
              for (const pr of ['q', 'r', 'b', 'n'] as PieceSymbol[]) push(capIdx, pr);
            } else {
              push(capIdx);
            }
          } else if (capIdx === epIdx) {
            const epVictimSq = coordsToSq(cf, r);
            if (epVictimSq) {
              const epVictim = grid[sqToIdx(epVictimSq)];
              if (epVictim && epVictim.color === enemy && epVictim.type === 'p') {
                push(capIdx, undefined, true, epVictimSq);
              }
            }
          }
        }
      }
    } else if (cell.type === 'n') {
      for (const [df, dr] of KNIGHT_STEPS) {
        const nf = f + df;
        const nr = r + dr;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const nIdx = coordsToIdx(nf, nr);
        const target = grid[nIdx];
        if (!target || target.color === enemy) push(nIdx);
      }
    } else if (cell.type === 'b' || cell.type === 'r' || cell.type === 'q') {
      const dirs =
        cell.type === 'b'
          ? DIAG_DIRS
          : cell.type === 'r'
            ? ORTHO_DIRS
            : [...DIAG_DIRS, ...ORTHO_DIRS];
      for (const [df, dr] of dirs) {
        let step = 1;
        while (true) {
          const nf = f + df * step;
          const nr = r + dr * step;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break;
          const nIdx = coordsToIdx(nf, nr);
          const target = grid[nIdx];
          if (!target) {
            push(nIdx);
          } else {
            if (target.color === enemy) push(nIdx);
            break;
          }
          step++;
        }
      }
    } else if (cell.type === 'k') {
      // Hungry King: can capture BOTH enemy and friendly pieces on any reachable square!
      const seenTargets = new Set<number>();
      const pushKing = (toIdx: number) => {
        if (toIdx === idx || seenTargets.has(toIdx)) return;
        seenTargets.add(toIdx);
        push(toIdx);
      };

      // 1. Base King 1-step
      for (let df = -1; df <= 1; df++) {
        for (let dr = -1; dr <= 1; dr++) {
          if (df === 0 && dr === 0) continue;
          const nf = f + df;
          const nr = r + dr;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          pushKing(coordsToIdx(nf, nr));
        }
      }

      // 2. Absorbed Pawn: 2-square forward dash when path is clear
      if (kingAbilities.includes('p')) {
        const dir = color === 'w' ? 1 : -1;
        const r1 = r + dir;
        const r2 = r + dir * 2;
        if (r2 >= 0 && r2 < 8 && !grid[coordsToIdx(f, r1)]) {
          const destIdx = coordsToIdx(f, r2);
          if (!grid[destIdx]) {
            pushKing(destIdx);
          }
        }
      }

      // 3. Absorbed Knight
      if (kingAbilities.includes('n')) {
        for (const [df, dr] of KNIGHT_STEPS) {
          const nf = f + df;
          const nr = r + dr;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          pushKing(coordsToIdx(nf, nr));
        }
      }

      // 4. Absorbed Bishop / Queen diagonals
      if (kingAbilities.includes('b') || kingAbilities.includes('q')) {
        for (const [df, dr] of DIAG_DIRS) {
          let step = 1;
          while (true) {
            const nf = f + df * step;
            const nr = r + dr * step;
            if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break;
            const nIdx = coordsToIdx(nf, nr);
            pushKing(nIdx);
            if (grid[nIdx]) break; // stops after eating first ally or enemy
            step++;
          }
        }
      }

      // 5. Absorbed Rook / Queen orthogonals
      if (kingAbilities.includes('r') || kingAbilities.includes('q')) {
        for (const [df, dr] of ORTHO_DIRS) {
          let step = 1;
          while (true) {
            const nf = f + df * step;
            const nr = r + dr * step;
            if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break;
            const nIdx = coordsToIdx(nf, nr);
            pushKing(nIdx);
            if (grid[nIdx]) break;
            step++;
          }
        }
      }

      // 6. Standard Castling if King hasn't moved and not in check
      const homeRank = color === 'w' ? '1' : '8';
      const kingHome = `e${homeRank}` as Square;
      if (fromSq === kingHome && !isGridSquareAttacked(grid, idx, enemy, absorbed)) {
        const kRight = color === 'w' ? 'K' : 'k';
        const qRight = color === 'w' ? 'Q' : 'q';

        if (castling.includes(kRight)) {
          const fSq = `f${homeRank}` as Square;
          const gSq = `g${homeRank}` as Square;
          const hSq = `h${homeRank}` as Square;
          const hPiece = grid[sqToIdx(hSq)];
          if (
            hPiece?.type === 'r' &&
            hPiece.color === color &&
            !grid[sqToIdx(fSq)] &&
            !grid[sqToIdx(gSq)] &&
            !isGridSquareAttacked(grid, sqToIdx(fSq), enemy, absorbed) &&
            !isGridSquareAttacked(grid, sqToIdx(gSq), enemy, absorbed)
          ) {
            const gIdx = sqToIdx(gSq);
            if (!seenTargets.has(gIdx)) {
              seenTargets.add(gIdx);
              push(gIdx, undefined, false, undefined, true, hSq, fSq);
            }
          }
        }

        if (castling.includes(qRight)) {
          const dSq = `d${homeRank}` as Square;
          const cSq = `c${homeRank}` as Square;
          const bSq = `b${homeRank}` as Square;
          const aSq = `a${homeRank}` as Square;
          const aPiece = grid[sqToIdx(aSq)];
          if (
            aPiece?.type === 'r' &&
            aPiece.color === color &&
            !grid[sqToIdx(dSq)] &&
            !grid[sqToIdx(cSq)] &&
            !grid[sqToIdx(bSq)] &&
            !isGridSquareAttacked(grid, sqToIdx(dSq), enemy, absorbed) &&
            !isGridSquareAttacked(grid, sqToIdx(cSq), enemy, absorbed)
          ) {
            const cIdx = sqToIdx(cSq);
            if (!seenTargets.has(cIdx)) {
              seenTargets.add(cIdx);
              push(cIdx, undefined, false, undefined, true, aSq, dSq);
            }
          }
        }
      }
    }
  }

  return moves;
}

function getLegalMovesInternal(
  grid: Array<BoardCell | null>,
  color: Color,
  castling: string,
  epSqStr: string,
  absorbed: { w: PieceSymbol[]; b: PieceSymbol[] },
  filterSquare?: Square,
): HungryMove[] {
  const pseudo = getPseudoMovesOnGrid(grid, color, castling, epSqStr, absorbed, filterSquare);
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const legal: HungryMove[] = [];

  for (const m of pseudo) {
    // Immediate win if capturing enemy King
    if (m.captured === 'k' && m.capturedColor === enemy) {
      legal.push(m);
      continue;
    }

    const fromIdx = sqToIdx(m.from);
    const toIdx = sqToIdx(m.to);
    const savedFrom = grid[fromIdx];
    const savedTo = grid[toIdx];
    let epVictimIdx = -1;
    let savedEp: BoardCell | null = null;
    let rookFromIdx = -1;
    let rookToIdx = -1;
    let savedRook: BoardCell | null = null;

    grid[fromIdx] = null;
    grid[toIdx] = { type: m.promotion ?? m.piece, color: m.color };

    if (m.isEnPassant && m.enPassantSquare) {
      epVictimIdx = sqToIdx(m.enPassantSquare);
      savedEp = grid[epVictimIdx];
      grid[epVictimIdx] = null;
    }

    if (m.isCastle && m.castleRookFrom && m.castleRookTo) {
      rookFromIdx = sqToIdx(m.castleRookFrom);
      rookToIdx = sqToIdx(m.castleRookTo);
      savedRook = grid[rookFromIdx];
      grid[rookFromIdx] = null;
      grid[rookToIdx] = savedRook;
    }

    const myKingIdx = findKingIdxOnGrid(grid, color);
    const safe = myKingIdx >= 0 && !isGridSquareAttacked(grid, myKingIdx, enemy, absorbed);

    // Restore grid in-place
    grid[fromIdx] = savedFrom;
    grid[toIdx] = savedTo;
    if (epVictimIdx >= 0) grid[epVictimIdx] = savedEp;
    if (rookFromIdx >= 0) {
      grid[rookFromIdx] = savedRook;
      grid[rookToIdx] = null;
    }

    if (safe) legal.push(m);
  }

  return legal;
}

export function getHungryLegalMoves(
  chess: Chess,
  color: Color,
  state: HungryKingsState,
  filterSquare?: Square,
): HungryMove[] {
  if (state.winner) return [];
  const parts = chess.fen().split(' ');
  const castling = parts[2] || '-';
  const epSqStr = parts[3] || '-';
  const grid = chessToGrid(chess);
  return getLegalMovesInternal(grid, color, castling, epSqStr, state.absorbed, filterSquare);
}

export function applyHungryMove(
  chess: Chess,
  move: HungryMove,
  state: HungryKingsState,
): void {
  const parts = chess.fen().split(' ');
  const prevCastling = parts[2] || '-';
  const halfMoves = parseInt(parts[4] || '0', 10) || 0;
  const fullMoveNumber = parseInt(parts[5] || '1', 10) || 1;
  const enemy: Color = move.color === 'w' ? 'b' : 'w';

  chess.remove(move.from);
  if (move.isEnPassant && move.enPassantSquare) {
    chess.remove(move.enPassantSquare);
  }
  chess.put({ type: move.promotion ?? move.piece, color: move.color }, move.to);

  if (move.isCastle && move.castleRookFrom && move.castleRookTo) {
    const rook = chess.remove(move.castleRookFrom);
    if (rook) chess.put(rook, move.castleRookTo);
  }

  // Hungry King power absorption!
  if (move.piece === 'k' && move.captured) {
    if (move.captured === 'k' && move.capturedColor === enemy) {
      state.winner = move.color;
    } else if (move.captured !== 'k' && !state.absorbed[move.color].includes(move.captured)) {
      state.absorbed[move.color] = [...state.absorbed[move.color], move.captured];
    }
  }

  let nextCastling = prevCastling;
  const touched = new Set<Square>([move.from, move.to]);
  if (touched.has('e1')) nextCastling = nextCastling.replace(/[KQ]/g, '');
  if (touched.has('h1')) nextCastling = nextCastling.replace('K', '');
  if (touched.has('a1')) nextCastling = nextCastling.replace('Q', '');
  if (touched.has('e8')) nextCastling = nextCastling.replace(/[kq]/g, '');
  if (touched.has('h8')) nextCastling = nextCastling.replace('k', '');
  if (touched.has('a8')) nextCastling = nextCastling.replace('q', '');
  if (nextCastling === '') nextCastling = '-';

  let epOut = '-';
  if (move.piece === 'p') {
    const [ff, fr] = sqToCoords(move.from);
    const [, tr] = sqToCoords(move.to);
    if (Math.abs(tr - fr) === 2) {
      const midSq = coordsToSq(ff, (fr + tr) / 2);
      if (midSq) epOut = midSq;
    }
  }

  const nextHalf = move.piece === 'p' || move.captured ? 0 : halfMoves + 1;
  const nextFull = move.color === 'b' ? fullMoveNumber + 1 : fullMoveNumber;
  const boardFen = chess.fen().split(' ')[0];
  chess.load(`${boardFen} ${enemy} ${nextCastling} ${epOut} ${nextHalf} ${nextFull}`, {
    skipValidation: true,
  });
}

export function formatHungrySan(
  move: HungryMove,
  isCheck: boolean,
  isCheckmate: boolean,
): string {
  const suffix = isCheckmate ? '#' : isCheck ? '+' : '';
  if (move.isCastle) {
    return (move.to[0] === 'g' ? 'O-O' : 'O-O-O') + suffix;
  }
  const promo = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
  if (move.piece === 'p') {
    if (move.captured) return `${move.from[0]}x${move.to}${promo}${suffix}`;
    return `${move.to}${promo}${suffix}`;
  }
  const pieceLetter = move.piece.toUpperCase();
  const capMark = move.captured ? (move.capturedColor === move.color ? '×' : 'x') : '';
  return `${pieceLetter}${move.from}${capMark}${move.to}${suffix}`;
}

// ---------- AI Search for Hungry Kings ----------

function evaluateGrid(
  grid: Array<BoardCell | null>,
  absorbed: { w: PieceSymbol[]; b: PieceSymbol[] },
): number {
  let wKing = false;
  let bKing = false;
  let score = 0;

  for (let i = 0; i < 64; i++) {
    const p = grid[i];
    if (!p) continue;
    if (p.type === 'k') {
      if (p.color === 'w') wKing = true;
      else bKing = true;
    }
    const [f, r] = idxToCoords(i);
    const centerDist = Math.abs(f - 3.5) + Math.abs(r - 3.5);
    const centerBonus = Math.round((7 - centerDist) * (p.type === 'k' ? 10 : 6));
    const pawnAdv = p.type === 'p' ? (p.color === 'w' ? r * 12 : (7 - r) * 12) : 0;
    const val = PIECE_VALUES[p.type] + centerBonus + pawnAdv;
    score += p.color === 'w' ? val : -val;
  }

  if (!wKing) return -99999;
  if (!bKing) return 99999;

  for (const ab of absorbed.w) score += ABSORB_BONUS[ab];
  for (const ab of absorbed.b) score -= ABSORB_BONUS[ab];

  return score;
}

function orderHungryMoves(
  moves: HungryMove[],
  absorbed: { w: PieceSymbol[]; b: PieceSymbol[] },
): HungryMove[] {
  return moves.sort((a, b) => {
    const scoreMove = (m: HungryMove): number => {
      let s = 0;
      if (m.captured) {
        if (m.capturedColor !== m.color) {
          s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
          if (m.piece === 'k' && !absorbed[m.color].includes(m.captured)) {
            s += ABSORB_BONUS[m.captured] * 2;
          }
        } else {
          // Devouring friendly piece: prioritize absorbing Queen/Rook/Bishop/Knight over wasting a piece already absorbed
          const alreadyHas = absorbed[m.color].includes(m.captured);
          s += alreadyHas ? -600 : ABSORB_BONUS[m.captured] - PIECE_VALUES[m.captured] + 150;
        }
      }
      if (m.promotion) s += 800;
      return s;
    };
    return scoreMove(b) - scoreMove(a);
  });
}

function updateCastlingStr(prev: string, from: Square, to: Square): string {
  let c = prev;
  if (from === 'e1' || to === 'e1') c = c.replace(/[KQ]/g, '');
  if (from === 'h1' || to === 'h1') c = c.replace('K', '');
  if (from === 'a1' || to === 'a1') c = c.replace('Q', '');
  if (from === 'e8' || to === 'e8') c = c.replace(/[kq]/g, '');
  if (from === 'h8' || to === 'h8') c = c.replace('k', '');
  if (from === 'a8' || to === 'a8') c = c.replace('q', '');
  return c === '' ? '-' : c;
}

function minimaxGrid(
  grid: Array<BoardCell | null>,
  turn: Color,
  castling: string,
  epSqStr: string,
  absorbed: { w: PieceSymbol[]; b: PieceSymbol[] },
  depth: number,
  alpha: number,
  beta: number,
): number {
  const moves = orderHungryMoves(
    getLegalMovesInternal(grid, turn, castling, epSqStr, absorbed),
    absorbed,
  );
  const enemy: Color = turn === 'w' ? 'b' : 'w';

  if (moves.length === 0) {
    const myK = findKingIdxOnGrid(grid, turn);
    const inCheck = myK >= 0 && isGridSquareAttacked(grid, myK, enemy, absorbed);
    if (inCheck) return turn === 'w' ? -99999 - depth : 99999 + depth;
    return 0;
  }

  if (depth === 0) {
    return evaluateGrid(grid, absorbed);
  }

  const isMax = turn === 'w';
  let best = isMax ? -Infinity : Infinity;

  for (const m of moves) {
    if (m.captured === 'k' && m.capturedColor === enemy) {
      return isMax ? 99999 : -99999;
    }

    const fromIdx = sqToIdx(m.from);
    const toIdx = sqToIdx(m.to);
    const savedFrom = grid[fromIdx];
    const savedTo = grid[toIdx];
    let epVictimIdx = -1;
    let savedEp: BoardCell | null = null;
    let rookFromIdx = -1;
    let rookToIdx = -1;
    let savedRook: BoardCell | null = null;
    let addedAbility = false;

    grid[fromIdx] = null;
    grid[toIdx] = { type: m.promotion ?? m.piece, color: m.color };

    if (m.isEnPassant && m.enPassantSquare) {
      epVictimIdx = sqToIdx(m.enPassantSquare);
      savedEp = grid[epVictimIdx];
      grid[epVictimIdx] = null;
    }
    if (m.isCastle && m.castleRookFrom && m.castleRookTo) {
      rookFromIdx = sqToIdx(m.castleRookFrom);
      rookToIdx = sqToIdx(m.castleRookTo);
      savedRook = grid[rookFromIdx];
      grid[rookFromIdx] = null;
      grid[rookToIdx] = savedRook;
    }

    if (m.piece === 'k' && m.captured && m.captured !== 'k') {
      if (!absorbed[m.color].includes(m.captured)) {
        absorbed[m.color].push(m.captured);
        addedAbility = true;
      }
    }

    let nextEp = '-';
    if (m.piece === 'p') {
      const [ff, fr] = sqToCoords(m.from);
      const [, tr] = sqToCoords(m.to);
      if (Math.abs(tr - fr) === 2) {
        const mid = coordsToSq(ff, (fr + tr) / 2);
        if (mid) nextEp = mid;
      }
    }
    const nextCastling = updateCastlingStr(castling, m.from, m.to);

    const ev = minimaxGrid(grid, enemy, nextCastling, nextEp, absorbed, depth - 1, alpha, beta);

    // Restore
    if (addedAbility) absorbed[m.color].pop();
    grid[fromIdx] = savedFrom;
    grid[toIdx] = savedTo;
    if (epVictimIdx >= 0) grid[epVictimIdx] = savedEp;
    if (rookFromIdx >= 0) {
      grid[rookFromIdx] = savedRook;
      grid[rookToIdx] = null;
    }

    if (isMax) {
      if (ev > best) best = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    } else {
      if (ev < best) best = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
  }

  return best;
}

export function computeBestHungryMove(
  chess: Chess,
  turn: Color,
  state: HungryKingsState,
  depth: number,
  randomness: number,
): HungryMove | null {
  const parts = chess.fen().split(' ');
  const castling = parts[2] || '-';
  const epSqStr = parts[3] || '-';
  const grid = chessToGrid(chess);
  const absorbedClone: { w: PieceSymbol[]; b: PieceSymbol[] } = {
    w: [...state.absorbed.w],
    b: [...state.absorbed.b],
  };

  const moves = orderHungryMoves(
    getLegalMovesInternal(grid, turn, castling, epSqStr, absorbedClone),
    absorbedClone,
  );
  if (moves.length === 0) return null;

  if (randomness > 0 && Math.random() < randomness) {
    const pool = moves.slice(0, Math.min(moves.length, 6));
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const searchDepth = Math.min(Math.max(0, depth - 1), 1); // 2-ply total keeps high-mobility Kings snappy
  const isMax = turn === 'w';
  const enemy: Color = turn === 'w' ? 'b' : 'w';
  let bestMove = moves[0];
  let bestScore = isMax ? -Infinity : Infinity;

  for (const m of moves) {
    if (m.captured === 'k' && m.capturedColor === enemy) {
      return m;
    }

    const fromIdx = sqToIdx(m.from);
    const toIdx = sqToIdx(m.to);
    const savedFrom = grid[fromIdx];
    const savedTo = grid[toIdx];
    let epVictimIdx = -1;
    let savedEp: BoardCell | null = null;
    let rookFromIdx = -1;
    let rookToIdx = -1;
    let savedRook: BoardCell | null = null;
    let addedAbility = false;

    grid[fromIdx] = null;
    grid[toIdx] = { type: m.promotion ?? m.piece, color: m.color };
    if (m.isEnPassant && m.enPassantSquare) {
      epVictimIdx = sqToIdx(m.enPassantSquare);
      savedEp = grid[epVictimIdx];
      grid[epVictimIdx] = null;
    }
    if (m.isCastle && m.castleRookFrom && m.castleRookTo) {
      rookFromIdx = sqToIdx(m.castleRookFrom);
      rookToIdx = sqToIdx(m.castleRookTo);
      savedRook = grid[rookFromIdx];
      grid[rookFromIdx] = null;
      grid[rookToIdx] = savedRook;
    }
    if (m.piece === 'k' && m.captured && m.captured !== 'k') {
      if (!absorbedClone[m.color].includes(m.captured)) {
        absorbedClone[m.color].push(m.captured);
        addedAbility = true;
      }
    }

    let nextEp = '-';
    if (m.piece === 'p') {
      const [ff, fr] = sqToCoords(m.from);
      const [, tr] = sqToCoords(m.to);
      if (Math.abs(tr - fr) === 2) {
        const mid = coordsToSq(ff, (fr + tr) / 2);
        if (mid) nextEp = mid;
      }
    }
    const nextCastling = updateCastlingStr(castling, m.from, m.to);

    const score = minimaxGrid(
      grid,
      enemy,
      nextCastling,
      nextEp,
      absorbedClone,
      searchDepth,
      -Infinity,
      Infinity,
    );

    if (addedAbility) absorbedClone[m.color].pop();
    grid[fromIdx] = savedFrom;
    grid[toIdx] = savedTo;
    if (epVictimIdx >= 0) grid[epVictimIdx] = savedEp;
    if (rookFromIdx >= 0) {
      grid[rookFromIdx] = savedRook;
      grid[rookToIdx] = null;
    }

    const jitter = randomness > 0 ? (Math.random() - 0.5) * randomness * 120 : 0;
    const adjusted = score + jitter;

    if (isMax) {
      if (adjusted > bestScore) {
        bestScore = adjusted;
        bestMove = m;
      }
    } else {
      if (adjusted < bestScore) {
        bestScore = adjusted;
        bestMove = m;
      }
    }
  }

  return bestMove;
}
