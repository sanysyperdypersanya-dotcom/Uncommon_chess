import { Chess, type Color, type Square } from 'chess.js';

export const BISHOP_CHECKERS_INITIAL_FEN =
  '1b1b1b1b/b1b1b1b1/1b1b1b1b/8/8/B1B1B1B1/1B1B1B1B/B1B1B1B1 w - - 0 1';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const DIAGS: ReadonlyArray<[number, number]> = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
];

export interface BishopMove {
  from: Square;
  to: Square;
  piece: 'b' | 'q';
  color: Color;
  capturedSquare?: Square;
  capturedPiece?: 'b' | 'q';
  capturedColor?: Color;
  isPromotion: boolean;
}

function sqToCoords(sq: Square): [number, number] {
  return [FILES.indexOf(sq[0] as (typeof FILES)[number]), parseInt(sq[1], 10) - 1];
}

function coordsToSq(f: number, r: number): Square | null {
  if (f < 0 || f > 7 || r < 0 || r > 7) return null;
  return `${FILES[f]}${r + 1}` as Square;
}

function getCapturesFromSquare(chess: Chess, sq: Square, color: Color, pieceType: 'b' | 'q'): BishopMove[] {
  const [f, r] = sqToCoords(sq);
  const captures: BishopMove[] = [];
  const promoRank = color === 'w' ? 7 : 0;

  if (pieceType === 'b') {
    for (const [df, dr] of DIAGS) {
      const midSq = coordsToSq(f + df, r + dr);
      const landSq = coordsToSq(f + df * 2, r + dr * 2);
      if (!midSq || !landSq) continue;

      const midPiece = chess.get(midSq);
      const landPiece = chess.get(landSq);
      if (midPiece && midPiece.color !== color && !landPiece) {
        const [, landR] = sqToCoords(landSq);
        captures.push({
          from: sq,
          to: landSq,
          piece: 'b',
          color,
          capturedSquare: midSq,
          capturedPiece: midPiece.type === 'q' ? 'q' : 'b',
          capturedColor: midPiece.color,
          isPromotion: landR === promoRank,
        });
      }
    }
  } else {
    // Flying Damka (Queen-Bishop) capture along diagonals
    for (const [df, dr] of DIAGS) {
      let step = 1;
      let foundEnemySq: Square | null = null;
      let foundEnemyType: 'b' | 'q' = 'b';
      let foundEnemyColor: Color = color === 'w' ? 'b' : 'w';

      while (true) {
        const curSq = coordsToSq(f + df * step, r + dr * step);
        if (!curSq) break;
        const p = chess.get(curSq);

        if (!foundEnemySq) {
          if (!p) {
            step++;
            continue;
          }
          if (p.color === color) break; // blocked by own piece
          foundEnemySq = curSq;
          foundEnemyType = p.type === 'q' ? 'q' : 'b';
          foundEnemyColor = p.color;
          step++;
        } else {
          if (p) break; // second piece stops landing ray
          captures.push({
            from: sq,
            to: curSq,
            piece: 'q',
            color,
            capturedSquare: foundEnemySq,
            capturedPiece: foundEnemyType,
            capturedColor: foundEnemyColor,
            isPromotion: false,
          });
          step++;
        }
      }
    }
  }

  return captures;
}

function getQuietsFromSquare(chess: Chess, sq: Square, color: Color, pieceType: 'b' | 'q'): BishopMove[] {
  const [f, r] = sqToCoords(sq);
  const quiets: BishopMove[] = [];
  const promoRank = color === 'w' ? 7 : 0;

  if (pieceType === 'b') {
    const forwardDr = color === 'w' ? 1 : -1;
    for (const df of [-1, 1]) {
      const targetSq = coordsToSq(f + df, r + forwardDr);
      if (!targetSq) continue;
      if (!chess.get(targetSq)) {
        const [, tr] = sqToCoords(targetSq);
        quiets.push({
          from: sq,
          to: targetSq,
          piece: 'b',
          color,
          isPromotion: tr === promoRank,
        });
      }
    }
  } else {
    for (const [df, dr] of DIAGS) {
      let step = 1;
      while (true) {
        const targetSq = coordsToSq(f + df * step, r + dr * step);
        if (!targetSq) break;
        if (chess.get(targetSq)) break;
        quiets.push({
          from: sq,
          to: targetSq,
          piece: 'q',
          color,
          isPromotion: false,
        });
        step++;
      }
    }
  }

  return quiets;
}

export function getBishopLegalMoves(
  chess: Chess,
  turn: Color,
  forcedSquare: Square | null,
): BishopMove[] {
  const captures: BishopMove[] = [];
  const quiets: BishopMove[] = [];

  if (forcedSquare) {
    const p = chess.get(forcedSquare);
    if (!p || p.color !== turn) return [];
    const pieceType: 'b' | 'q' = p.type === 'q' ? 'q' : 'b';
    return getCapturesFromSquare(chess, forcedSquare, turn, pieceType);
  }

  const board = chess.board();
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cell = board[row][col];
      if (!cell || cell.color !== turn) continue;
      const sq = `${FILES[col]}${8 - row}` as Square;
      const pieceType: 'b' | 'q' = cell.type === 'q' ? 'q' : 'b';

      captures.push(...getCapturesFromSquare(chess, sq, turn, pieceType));
      if (captures.length === 0) {
        quiets.push(...getQuietsFromSquare(chess, sq, turn, pieceType));
      }
    }
  }

  return captures.length > 0 ? captures : quiets;
}

export function setFenTurn(fen: string, nextTurn: Color): string {
  const parts = fen.split(' ');
  parts[1] = nextTurn;
  return parts.join(' ');
}

export function applyBishopMoveToChess(
  chess: Chess,
  move: BishopMove,
): { nextTurn: Color; forcedMultiJumpSquare: Square | null } {
  chess.remove(move.from);
  if (move.capturedSquare) {
    chess.remove(move.capturedSquare);
  }
  const placedType: 'b' | 'q' = move.isPromotion ? 'q' : move.piece;
  chess.put({ type: placedType, color: move.color }, move.to);

  let nextTurn: Color = move.color === 'w' ? 'b' : 'w';
  let forcedMultiJumpSquare: Square | null = null;

  if (move.capturedSquare) {
    const followUps = getCapturesFromSquare(chess, move.to, move.color, placedType);
    if (followUps.length > 0) {
      nextTurn = move.color;
      forcedMultiJumpSquare = move.to;
    }
  }

  const updatedFen = setFenTurn(chess.fen(), nextTurn);
  chess.load(updatedFen, { skipValidation: true });

  return { nextTurn, forcedMultiJumpSquare };
}

export function countBishopPieces(chess: Chess): { w: number; b: number; wQueens: number; bQueens: number } {
  let w = 0;
  let b = 0;
  let wQueens = 0;
  let bQueens = 0;
  const board = chess.board();

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      if (cell.color === 'w') {
        w++;
        if (cell.type === 'q') wQueens++;
      } else {
        b++;
        if (cell.type === 'q') bQueens++;
      }
    }
  }
  return { w, b, wQueens, bQueens };
}

function evaluateBishopBoard(chess: Chess): number {
  let score = 0;
  let wCount = 0;
  let bCount = 0;
  const board = chess.board();

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cell = board[row][col];
      if (!cell) continue;

      const isQueen = cell.type === 'q';
      const base = isQueen ? 340 : 100;
      const rankFromWhite = 7 - row; // 0..7
      const advance = isQueen ? 0 : cell.color === 'w' ? rankFromWhite * 8 : (7 - rankFromWhite) * 8;
      const centerDist = Math.abs(col - 3.5) + Math.abs(row - 3.5);
      const centerBonus = Math.round((7 - centerDist) * 5);

      const val = base + advance + centerBonus;
      if (cell.color === 'w') {
        score += val;
        wCount++;
      } else {
        score -= val;
        bCount++;
      }
    }
  }

  if (bCount === 0) return 99999;
  if (wCount === 0) return -99999;
  return score;
}

function bishopMinimax(
  chess: Chess,
  turn: Color,
  forcedSquare: Square | null,
  depth: number,
  alpha: number,
  beta: number,
): number {
  const moves = getBishopLegalMoves(chess, turn, forcedSquare);
  if (moves.length === 0) {
    return turn === 'w' ? -99999 : 99999;
  }
  if (depth === 0) {
    return evaluateBishopBoard(chess);
  }

  const isMax = turn === 'w';
  const snapshot = chess.fen();

  if (isMax) {
    let best = -Infinity;
    for (const m of moves) {
      const res = applyBishopMoveToChess(chess, m);
      const nextDepth = res.nextTurn === turn ? depth : depth - 1;
      const ev = bishopMinimax(chess, res.nextTurn, res.forcedMultiJumpSquare, nextDepth, alpha, beta);
      chess.load(snapshot, { skipValidation: true });
      if (ev > best) best = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const res = applyBishopMoveToChess(chess, m);
      const nextDepth = res.nextTurn === turn ? depth : depth - 1;
      const ev = bishopMinimax(chess, res.nextTurn, res.forcedMultiJumpSquare, nextDepth, alpha, beta);
      chess.load(snapshot, { skipValidation: true });
      if (ev < best) best = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function computeBestBishopMove(
  chess: Chess,
  turn: Color,
  forcedSquare: Square | null,
  depth: number,
  randomness: number,
): BishopMove | null {
  const moves = getBishopLegalMoves(chess, turn, forcedSquare);
  if (moves.length === 0) return null;

  if (randomness > 0 && Math.random() < randomness) {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  const isMax = turn === 'w';
  const searchDepth = Math.min(4, depth + 1);
  const snapshot = chess.fen();

  let bestMove = moves[0];
  let bestScore = isMax ? -Infinity : Infinity;

  for (const m of moves) {
    const res = applyBishopMoveToChess(chess, m);
    const ev = bishopMinimax(
      chess,
      res.nextTurn,
      res.forcedMultiJumpSquare,
      Math.max(0, searchDepth - 1),
      -Infinity,
      Infinity,
    );
    chess.load(snapshot, { skipValidation: true });

    const jitter = randomness > 0 ? (Math.random() - 0.5) * randomness * 75 : 0;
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
