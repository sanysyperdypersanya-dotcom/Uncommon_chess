import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface AtomicMove {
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
  explodedSquares: Square[];
  explodesOwnKing: boolean;
  explodesEnemyKing: boolean;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function sqToCoords(sq: Square): [number, number] {
  return [FILES.indexOf(sq[0] as (typeof FILES)[number]), parseInt(sq[1], 10) - 1];
}

function coordsToSq(f: number, r: number): Square | null {
  if (f < 0 || f > 7 || r < 0 || r > 7) return null;
  return `${FILES[f]}${r + 1}` as Square;
}

export function getSurroundingSquares(sq: Square): Square[] {
  const [f, r] = sqToCoords(sq);
  const res: Square[] = [];
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const n = coordsToSq(f + df, r + dr);
      if (n) res.push(n);
    }
  }
  return res;
}

export function findKingSquare(chess: Chess, color: Color): Square | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type === 'k' && p.color === color) {
        return `${FILES[c]}${8 - r}` as Square;
      }
    }
  }
  return null;
}

export function areKingsAdjacent(chess: Chess): boolean {
  const wk = findKingSquare(chess, 'w');
  const bk = findKingSquare(chess, 'b');
  if (!wk || !bk) return false;
  const [wf, wr] = sqToCoords(wk);
  const [bf, br] = sqToCoords(bk);
  return Math.abs(wf - bf) <= 1 && Math.abs(wr - br) <= 1;
}

// Check if `targetSq` is attacked by any NON-KING piece of `attackerColor`
export function isSquareAttackedByNonKing(chess: Chess, targetSq: Square, attackerColor: Color): boolean {
  const [tf, tr] = sqToCoords(targetSq);

  // 1. Pawns
  const pawnDir = attackerColor === 'w' ? -1 : 1; // pawn attacking from rank behind target
  for (const df of [-1, 1]) {
    const sq = coordsToSq(tf + df, tr + pawnDir);
    if (sq) {
      const p = chess.get(sq);
      if (p && p.color === attackerColor && p.type === 'p') return true;
    }
  }

  // 2. Knights
  const knightSteps = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [df, dr] of knightSteps) {
    const sq = coordsToSq(tf + df, tr + dr);
    if (sq) {
      const p = chess.get(sq);
      if (p && p.color === attackerColor && p.type === 'n') return true;
    }
  }

  // 3. Diagonal rays (Bishop / Queen)
  for (const [df, dr] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    let step = 1;
    while (true) {
      const sq = coordsToSq(tf + df * step, tr + dr * step);
      if (!sq) break;
      const p = chess.get(sq);
      if (p) {
        if (p.color === attackerColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      step++;
    }
  }

  // 4. Orthogonal rays (Rook / Queen)
  for (const [df, dr] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let step = 1;
    while (true) {
      const sq = coordsToSq(tf + df * step, tr + dr * step);
      if (!sq) break;
      const p = chess.get(sq);
      if (p) {
        if (p.color === attackerColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      step++;
    }
  }

  return false;
}

// Official Chess.com / Lichess Atomic Check definition:
// A King is in check iff Kings are NOT adjacent and an enemy non-King piece attacks the King.
export function isAtomicInCheck(chess: Chess, kingColor: Color): boolean {
  const kingSq = findKingSquare(chess, kingColor);
  if (!kingSq) return false;
  if (areKingsAdjacent(chess)) return false;
  const enemyColor: Color = kingColor === 'w' ? 'b' : 'w';
  return isSquareAttackedByNonKing(chess, kingSq, enemyColor);
}

function getPseudoMovesForPiece(chess: Chess, sq: Square, piece: PieceSymbol, color: Color): AtomicMove[] {
  const [f, r] = sqToCoords(sq);
  const moves: AtomicMove[] = [];
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const fenParts = chess.fen().split(' ');
  const castling = fenParts[2] || '-';
  const epSquare = fenParts[3] !== '-' ? (fenParts[3] as Square) : null;

  const pushMove = (
    to: Square,
    captured?: PieceSymbol,
    promotion?: PieceSymbol,
    isEnPassant = false,
    enPassantSquare?: Square,
    isCastle = false,
    castleRookFrom?: Square,
    castleRookTo?: Square,
  ) => {
    moves.push({
      from: sq,
      to,
      piece,
      color,
      captured,
      capturedColor: captured ? enemy : undefined,
      promotion,
      isEnPassant,
      enPassantSquare,
      isCastle,
      castleRookFrom,
      castleRookTo,
      explodedSquares: [],
      explodesOwnKing: false,
      explodesEnemyKing: false,
    });
  };

  if (piece === 'p') {
    const dir = color === 'w' ? 1 : -1;
    const startRank = color === 'w' ? 1 : 6;
    const promoRank = color === 'w' ? 7 : 0;
    const promos: PieceSymbol[] = ['q', 'r', 'b', 'n'];

    // Forward 1
    const fwd1 = coordsToSq(f, r + dir);
    if (fwd1 && !chess.get(fwd1)) {
      if (r + dir === promoRank) {
        for (const pr of promos) pushMove(fwd1, undefined, pr);
      } else {
        pushMove(fwd1);
        // Forward 2
        if (r === startRank) {
          const fwd2 = coordsToSq(f, r + dir * 2);
          if (fwd2 && !chess.get(fwd2)) pushMove(fwd2);
        }
      }
    }

    // Diagonal captures + En Passant
    for (const df of [-1, 1]) {
      const capSq = coordsToSq(f + df, r + dir);
      if (!capSq) continue;
      const target = chess.get(capSq);
      if (target && target.color === enemy) {
        if (r + dir === promoRank) {
          for (const pr of promos) pushMove(capSq, target.type, pr);
        } else {
          pushMove(capSq, target.type);
        }
      } else if (epSquare && capSq === epSquare) {
        const epVictimSq = coordsToSq(f + df, r);
        if (epVictimSq) {
          const victim = chess.get(epVictimSq);
          if (victim && victim.color === enemy && victim.type === 'p') {
            pushMove(capSq, 'p', undefined, true, epVictimSq);
          }
        }
      }
    }
  } else if (piece === 'n') {
    const steps = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    for (const [df, dr] of steps) {
      const to = coordsToSq(f + df, r + dr);
      if (!to) continue;
      const target = chess.get(to);
      if (!target) pushMove(to);
      else if (target.color === enemy) pushMove(to, target.type);
    }
  } else if (piece === 'b' || piece === 'r' || piece === 'q') {
    const dirs: [number, number][] = [];
    if (piece === 'b' || piece === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    if (piece === 'r' || piece === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);

    for (const [df, dr] of dirs) {
      let step = 1;
      while (true) {
        const to = coordsToSq(f + df * step, r + dr * step);
        if (!to) break;
        const target = chess.get(to);
        if (!target) {
          pushMove(to);
        } else {
          if (target.color === enemy) pushMove(to, target.type);
          break;
        }
        step++;
      }
    }
  } else if (piece === 'k') {
    // Atomic King: can move 1 square to EMPTY squares (including adjacent to enemy King!), NEVER capture
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue;
        const to = coordsToSq(f + df, r + dr);
        if (!to) continue;
        if (!chess.get(to)) pushMove(to);
      }
    }

    // Castling (only if King not in check and castling rights exist)
    const homeRank = color === 'w' ? '1' : '8';
    const kingHome = `e${homeRank}` as Square;
    if (sq === kingHome && !isAtomicInCheck(chess, color)) {
      const kRight = color === 'w' ? 'K' : 'k';
      const qRight = color === 'w' ? 'Q' : 'q';

      if (castling.includes(kRight)) {
        const fSq = `f${homeRank}` as Square;
        const gSq = `g${homeRank}` as Square;
        const hSq = `h${homeRank}` as Square;
        const hPiece = chess.get(hSq);
        if (
          hPiece?.type === 'r' &&
          hPiece.color === color &&
          !chess.get(fSq) &&
          !chess.get(gSq) &&
          !isSquareAttackedByNonKing(chess, fSq, enemy) &&
          !isSquareAttackedByNonKing(chess, gSq, enemy)
        ) {
          pushMove(gSq, undefined, undefined, false, undefined, true, hSq, fSq);
        }
      }

      if (castling.includes(qRight)) {
        const dSq = `d${homeRank}` as Square;
        const cSq = `c${homeRank}` as Square;
        const bSq = `b${homeRank}` as Square;
        const aSq = `a${homeRank}` as Square;
        const aPiece = chess.get(aSq);
        if (
          aPiece?.type === 'r' &&
          aPiece.color === color &&
          !chess.get(dSq) &&
          !chess.get(cSq) &&
          !chess.get(bSq) &&
          !isSquareAttackedByNonKing(chess, dSq, enemy) &&
          !isSquareAttackedByNonKing(chess, cSq, enemy)
        ) {
          pushMove(cSq, undefined, undefined, false, undefined, true, aSq, dSq);
        }
      }
    }
  }

  return moves;
}

function updateFenPartsAfterAtomic(
  chess: Chess,
  move: AtomicMove,
  nextTurn: Color,
  prevCastling: string,
  halfMoves: number,
  fullMoveNumber: number,
): string {
  // Strip castling rights if King or corner Rooks moved or exploded
  let nextCastling = prevCastling;
  const affectedSquares = new Set<Square>([move.from, move.to, ...move.explodedSquares]);
  if (affectedSquares.has('e1')) nextCastling = nextCastling.replace(/[KQ]/g, '');
  if (affectedSquares.has('h1')) nextCastling = nextCastling.replace('K', '');
  if (affectedSquares.has('a1')) nextCastling = nextCastling.replace('Q', '');
  if (affectedSquares.has('e8')) nextCastling = nextCastling.replace(/[kq]/g, '');
  if (affectedSquares.has('h8')) nextCastling = nextCastling.replace('k', '');
  if (affectedSquares.has('a8')) nextCastling = nextCastling.replace('q', '');
  if (nextCastling === '') nextCastling = '-';

  // En passant square on double pawn push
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
  return `${boardFen} ${nextTurn} ${nextCastling} ${epOut} ${nextHalf} ${nextFull}`;
}

export function applyAtomicMove(
  chess: Chess,
  move: AtomicMove,
): { explodedSquares: Square[]; winner: Color | null } {
  const parts = chess.fen().split(' ');
  const prevCastling = parts[2] || '-';
  const halfMoves = parseInt(parts[4] || '0', 10) || 0;
  const fullMoveNumber = parseInt(parts[5] || '1', 10) || 1;
  const enemy: Color = move.color === 'w' ? 'b' : 'w';

  chess.remove(move.from);
  if (move.isEnPassant && move.enPassantSquare) {
    chess.remove(move.enPassantSquare);
  }

  const exploded: Square[] = [];
  let explodesOwnKing = false;
  let explodesEnemyKing = false;

  if (move.captured) {
    // Capturing piece and captured piece both explode on `move.to`
    chess.remove(move.to);
    exploded.push(move.to);

    const neighbors = getSurroundingSquares(move.to);
    for (const nSq of neighbors) {
      const p = chess.get(nSq);
      if (p && p.type !== 'p') {
        exploded.push(nSq);
        if (p.type === 'k') {
          if (p.color === move.color) explodesOwnKing = true;
          else explodesEnemyKing = true;
        }
        chess.remove(nSq);
      }
    }
  } else {
    chess.put({ type: move.promotion ?? move.piece, color: move.color }, move.to);
    if (move.isCastle && move.castleRookFrom && move.castleRookTo) {
      chess.remove(move.castleRookFrom);
      chess.put({ type: 'r', color: move.color }, move.castleRookTo);
    }
  }

  move.explodedSquares = exploded;
  move.explodesOwnKing = explodesOwnKing;
  move.explodesEnemyKing = explodesEnemyKing;

  const nextTurn = enemy;
  const nextFen = updateFenPartsAfterAtomic(chess, move, nextTurn, prevCastling, halfMoves, fullMoveNumber);
  chess.load(nextFen, { skipValidation: true });

  const winner: Color | null = explodesEnemyKing && !explodesOwnKing ? move.color : null;
  return { explodedSquares: exploded, winner };
}

export function getAtomicLegalMoves(chess: Chess, turn: Color, filterSquare?: Square): AtomicMove[] {
  const board = chess.board();
  const legal: AtomicMove[] = [];
  const snapshot = chess.fen();

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cell = board[row][col];
      if (!cell || cell.color !== turn) continue;
      const sq = `${FILES[col]}${8 - row}` as Square;
      if (filterSquare && sq !== filterSquare) continue;

      const pseudo = getPseudoMovesForPiece(chess, sq, cell.type, turn);
      for (const m of pseudo) {
        const res = applyAtomicMove(chess, m);
        const isLegal =
          !m.explodesOwnKing &&
          (m.explodesEnemyKing || !isAtomicInCheck(chess, turn));
        chess.load(snapshot, { skipValidation: true });

        if (isLegal) {
          m.explodedSquares = res.explodedSquares;
          legal.push(m);
        }
      }
    }
  }

  return legal;
}

export function formatAtomicSan(move: AtomicMove, isCheck: boolean, isMateOrWin: boolean): string {
  if (move.isCastle) {
    const base = move.castleRookFrom?.startsWith('h') ? 'O-O' : 'O-O-O';
    return base + (isMateOrWin ? '#' : isCheck ? '+' : '');
  }
  const piecePrefix = move.piece === 'p' ? (move.captured ? move.from[0] : '') : move.piece.toUpperCase();
  const cap = move.captured ? 'x' : '';
  const promo = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
  const suffix = isMateOrWin ? '#' : isCheck ? '+' : '';
  return `${piecePrefix}${cap}${move.to}${promo}${suffix}`;
}

function evaluateAtomicBoard(chess: Chess): number {
  const wk = findKingSquare(chess, 'w');
  const bk = findKingSquare(chess, 'b');
  if (!wk && !bk) return 0;
  if (!bk) return 99999;
  if (!wk) return -99999;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell || cell.type === 'k') continue;
      const centerBonus = Math.round((7 - (Math.abs(r - 3.5) + Math.abs(c - 3.5))) * 6);
      const val = PIECE_VALUES[cell.type] + centerBonus;
      score += cell.color === 'w' ? val : -val;
    }
  }
  return score;
}

function orderAtomicMoves(moves: AtomicMove[]): AtomicMove[] {
  return moves.sort((a, b) => {
    const sA = (a.explodesEnemyKing ? 50000 : 0) + (a.captured ? 10 * PIECE_VALUES[a.captured] - PIECE_VALUES[a.piece] : 0) + (a.promotion ? 800 : 0);
    const sB = (b.explodesEnemyKing ? 50000 : 0) + (b.captured ? 10 * PIECE_VALUES[b.captured] - PIECE_VALUES[b.piece] : 0) + (b.promotion ? 800 : 0);
    return sB - sA;
  });
}

function atomicMinimax(
  chess: Chess,
  turn: Color,
  depth: number,
  alpha: number,
  beta: number,
): number {
  const wk = findKingSquare(chess, 'w');
  const bk = findKingSquare(chess, 'b');
  if (!wk) return -99999;
  if (!bk) return 99999;

  const moves = orderAtomicMoves(getAtomicLegalMoves(chess, turn));
  if (moves.length === 0) {
    if (isAtomicInCheck(chess, turn)) {
      return turn === 'w' ? -99999 : 99999;
    }
    return 0; // stalemate
  }
  if (depth === 0) return evaluateAtomicBoard(chess);

  const snapshot = chess.fen();
  const isMax = turn === 'w';

  if (isMax) {
    let best = -Infinity;
    for (const m of moves) {
      const res = applyAtomicMove(chess, m);
      const ev = res.winner === 'w' ? 99999 : atomicMinimax(chess, 'b', depth - 1, alpha, beta);
      chess.load(snapshot, { skipValidation: true });
      if (ev > best) best = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const res = applyAtomicMove(chess, m);
      const ev = res.winner === 'b' ? -99999 : atomicMinimax(chess, 'w', depth - 1, alpha, beta);
      chess.load(snapshot, { skipValidation: true });
      if (ev < best) best = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function computeBestAtomicMove(
  chess: Chess,
  turn: Color,
  depth: number,
  randomness: number,
): AtomicMove | null {
  const moves = orderAtomicMoves(getAtomicLegalMoves(chess, turn));
  if (moves.length === 0) return null;

  // Immediate win check
  const winMove = moves.find((m) => m.explodesEnemyKing);
  if (winMove) return winMove;

  if (randomness > 0 && Math.random() < randomness) {
    const pool = moves.slice(0, Math.min(moves.length, 5));
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const snapshot = chess.fen();
  const isMax = turn === 'w';
  let bestMove = moves[0];
  let bestScore = isMax ? -Infinity : Infinity;

  for (const m of moves) {
    const res = applyAtomicMove(chess, m);
    const ev =
      res.winner === turn
        ? isMax ? 99999 : -99999
        : atomicMinimax(chess, turn === 'w' ? 'b' : 'w', Math.max(0, depth - 1), -Infinity, Infinity);
    chess.load(snapshot, { skipValidation: true });

    const jitter = randomness > 0 ? (Math.random() - 0.5) * randomness * 100 : 0;
    const score = ev + jitter;

    if (isMax) {
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
    } else {
      if (score < bestScore) {
        bestScore = score;
        bestMove = m;
      }
    }
  }

  return bestMove;
}
