import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface IronFistState {
  mobilizationTurn: Color | null;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 22, 22, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

function sqToCoords(sq: Square): [number, number] {
  return [FILES.indexOf(sq[0] as (typeof FILES)[number]), parseInt(sq[1], 10) - 1];
}

export function chebyshevDist(sq1: Square, sq2: Square): number {
  const [f1, r1] = sqToCoords(sq1);
  const [f2, r2] = sqToCoords(sq2);
  return Math.max(Math.abs(f1 - f2), Math.abs(r1 - r2));
}

export function findIronFistKingSquare(chess: Chess, color: Color): Square | null {
  const kings = chess.findPiece({ type: 'k', color });
  return kings[0] ?? null;
}

export function isSquareInCommandZone(sq: Square, kingSq: Square | null): boolean {
  if (!kingSq) return false;
  return chebyshevDist(sq, kingSq) <= 2;
}

export function setIronFistFenTurn(fen: string, nextTurn: Color): string {
  const parts = fen.split(' ');
  parts[1] = nextTurn;
  parts[3] = '-';
  return parts.join(' ');
}

export function getIronFistMobilizationMoves(chess: Chess, color: Color): Move[] {
  const probe =
    chess.turn() === color
      ? chess
      : new Chess(setIronFistFenTurn(chess.fen(), color), { skipValidation: true });

  const moves = probe.moves({ verbose: true });
  return moves.filter((m) => {
    if (m.piece !== 'p') return false;
    if (m.isCapture() || m.isEnPassant()) return false;
    const fromRank = parseInt(m.from[1], 10);
    const toRank = parseInt(m.to[1], 10);
    return Math.abs(toRank - fromRank) === 1;
  });
}

export function getIronFistNormalMoves(chess: Chess, turn: Color, square?: Square): Move[] {
  const probe =
    chess.turn() === turn
      ? chess
      : new Chess(setIronFistFenTurn(chess.fen(), turn), { skipValidation: true });

  const kingSq = findIronFistKingSquare(probe, turn);
  const moves = square
    ? probe.moves({ square, verbose: true })
    : probe.moves({ verbose: true });

  return moves.filter((m) => {
    if (m.piece === 'k' || m.piece === 'p') return true;
    return isSquareInCommandZone(m.from, kingSq) && isSquareInCommandZone(m.to, kingSq);
  });
}

export function getIronFistLegalMoves(
  chess: Chess,
  turn: Color,
  state: IronFistState,
  square?: Square,
): Move[] {
  if (state.mobilizationTurn === turn) {
    const mob = getIronFistMobilizationMoves(chess, turn);
    return square ? mob.filter((m) => m.from === square) : mob;
  }
  return getIronFistNormalMoves(chess, turn, square);
}

export function applyIronFistMove(
  chess: Chess,
  move: Move,
  state: IronFistState,
): {
  moveResult: Move;
  wasMobilization: boolean;
  mobilizationContinues: boolean;
} {
  const wasMobilization = state.mobilizationTurn === move.color;
  const moveResult = chess.move({
    from: move.from,
    to: move.to,
    promotion: move.promotion,
  });

  if (wasMobilization) {
    state.mobilizationTurn = null;
    return { moveResult, wasMobilization: true, mobilizationContinues: false };
  }

  if (moveResult.piece === 'k') {
    const opponent: Color = moveResult.color === 'w' ? 'b' : 'w';
    const opponentMoves = getIronFistNormalMoves(chess, opponent);
    if (opponentMoves.length > 0) {
      const mobMoves = getIronFistMobilizationMoves(chess, moveResult.color);
      if (mobMoves.length > 0) {
        state.mobilizationTurn = moveResult.color;
        chess.load(setIronFistFenTurn(chess.fen(), moveResult.color), { skipValidation: true });
        return { moveResult, wasMobilization: false, mobilizationContinues: true };
      }
    }
  }

  state.mobilizationTurn = null;
  return { moveResult, wasMobilization: false, mobilizationContinues: false };
}

export function skipIronFistMobilization(chess: Chess, state: IronFistState): boolean {
  if (!state.mobilizationTurn) return false;
  const nextTurn: Color = state.mobilizationTurn === 'w' ? 'b' : 'w';
  state.mobilizationTurn = null;
  chess.load(setIronFistFenTurn(chess.fen(), nextTurn), { skipValidation: true });
  return true;
}

function evaluateIronFistHeuristic(chess: Chess): number {
  const wKingSq = findIronFistKingSquare(chess, 'w');
  const bKingSq = findIronFistKingSquare(chess, 'b');

  let score = 0;
  const board = chess.board();

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      const sq = `${FILES[c]}${8 - r}` as Square;
      let val = PIECE_VALUES[cell.type];

      if (cell.type === 'p') {
        const idx = cell.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
        val += PAWN_PST[idx];
      } else if (cell.type === 'k') {
        // Encourage active King advancing near center/officers while keeping edge safety
        const centerDist = Math.abs(r - 3.5) + Math.abs(c - 3.5);
        val += Math.round((7 - centerDist) * 8);
      } else {
        // Direct Command Zone cohesion bonus: outside officers are immobilized until the King nears them
        const ownKingSq = cell.color === 'w' ? wKingSq : bKingSq;
        if (isSquareInCommandZone(sq, ownKingSq)) {
          val += cell.type === 'q' ? 55 : cell.type === 'r' ? 40 : 30;
        } else {
          val -= 15;
        }
      }

      score += cell.color === 'w' ? val : -val;
    }
  }

  return score;
}

export function evaluateIronFistBoard(chess: Chess, state: IronFistState): number {
  const turn = chess.turn();
  const legalNow = getIronFistLegalMoves(chess, turn, state);
  if (legalNow.length === 0) {
    if (chess.isCheck()) {
      return turn === 'w' ? -99999 : 99999;
    }
    return 0;
  }
  if (chess.isDraw()) return 0;
  return evaluateIronFistHeuristic(chess);
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => {
    const scoreA =
      (a.isCapture() ? 10 * PIECE_VALUES[a.captured!] - PIECE_VALUES[a.piece] : 0) +
      (a.isPromotion() ? 850 : 0) +
      (a.san.includes('+') ? 95 : 0) +
      (a.piece === 'k' ? 30 : 0);
    const scoreB =
      (b.isCapture() ? 10 * PIECE_VALUES[b.captured!] - PIECE_VALUES[b.piece] : 0) +
      (b.isPromotion() ? 850 : 0) +
      (b.san.includes('+') ? 95 : 0) +
      (b.piece === 'k' ? 30 : 0);
    return scoreB - scoreA;
  });
}

function minimaxIronFist(
  chess: Chess,
  state: IronFistState,
  depth: number,
  alpha: number,
  beta: number,
): number {
  if (chess.isDraw()) return 0;
  if (depth <= 0) {
    return evaluateIronFistHeuristic(chess);
  }

  const turn = chess.turn();
  const moves = orderMoves(getIronFistLegalMoves(chess, turn, state));
  if (moves.length === 0) {
    if (chess.isCheck()) {
      return turn === 'w' ? -99999 - depth : 99999 + depth;
    }
    return 0;
  }

  const isMax = turn === 'w';
  const snapshotFen = chess.fen();
  const snapshotMob = state.mobilizationTurn;
  const candidateMoves = moves.slice(0, 28);

  if (isMax) {
    let maxEval = -Infinity;
    for (const move of candidateMoves) {
      const res = applyIronFistMove(chess, move, state);
      const nextDepth = res.mobilizationContinues ? depth : depth - 1;
      const ev = minimaxIronFist(chess, state, Math.max(0, nextDepth), alpha, beta);
      chess.load(snapshotFen, { skipValidation: true });
      state.mobilizationTurn = snapshotMob;
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of candidateMoves) {
      const res = applyIronFistMove(chess, move, state);
      const nextDepth = res.mobilizationContinues ? depth : depth - 1;
      const ev = minimaxIronFist(chess, state, Math.max(0, nextDepth), alpha, beta);
      chess.load(snapshotFen, { skipValidation: true });
      state.mobilizationTurn = snapshotMob;
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function computeBestIronFistMove(
  chess: Chess,
  turn: Color,
  state: IronFistState,
  depth: number,
  randomness: number,
): { from?: Square; to?: Square; promotion?: PieceSymbol; skipMobilization?: boolean } | null {
  const scratch = new Chess(chess.fen(), { skipValidation: true });
  const scratchState: IronFistState = { mobilizationTurn: state.mobilizationTurn };

  if (scratchState.mobilizationTurn === turn) {
    const mobMoves = getIronFistMobilizationMoves(scratch, turn).filter(
      (m) => !m.promotion || m.promotion === 'q',
    );
    if (mobMoves.length === 0) {
      return { skipMobilization: true };
    }

    const isMax = turn === 'w';
    const baseFen = scratch.fen();
    let bestChoice: { move?: Move; skip?: boolean } = { move: mobMoves[0] };
    let bestScore = isMax ? -Infinity : Infinity;

    // Evaluate skipping mobilization
    skipIronFistMobilization(scratch, scratchState);
    const skipScore = minimaxIronFist(scratch, scratchState, 1, -Infinity, Infinity);
    scratch.load(baseFen, { skipValidation: true });
    scratchState.mobilizationTurn = turn;
    bestChoice = { skip: true };
    bestScore = skipScore;

    for (const m of mobMoves) {
      applyIronFistMove(scratch, m, scratchState);
      const ev = minimaxIronFist(scratch, scratchState, 1, -Infinity, Infinity);
      scratch.load(baseFen, { skipValidation: true });
      scratchState.mobilizationTurn = turn;
      const jitter = randomness > 0 ? (Math.random() - 0.5) * randomness * 90 : 0;
      const adj = ev + jitter;
      if (isMax ? adj > bestScore : adj < bestScore) {
        bestScore = adj;
        bestChoice = { move: m };
      }
    }

    if (bestChoice.skip || !bestChoice.move) {
      return { skipMobilization: true };
    }
    return {
      from: bestChoice.move.from,
      to: bestChoice.move.to,
      promotion: bestChoice.move.promotion,
    };
  }

  const moves = orderMoves(getIronFistNormalMoves(scratch, turn));
  if (moves.length === 0) return null;

  if (randomness > 0 && Math.random() < randomness) {
    const pool = moves.slice(0, Math.min(moves.length, 6));
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return { from: picked.from, to: picked.to, promotion: picked.promotion };
  }

  const isMax = turn === 'w';
  const searchDepth = moves.length > 22 ? Math.min(2, Math.max(1, depth)) : Math.max(1, depth);
  const baseFen = scratch.fen();
  let bestMove = moves[0];
  let bestScore = isMax ? -Infinity : Infinity;

  for (const move of moves) {
    const res = applyIronFistMove(scratch, move, scratchState);
    const nextDepth = res.mobilizationContinues ? searchDepth - 1 : Math.max(0, searchDepth - 1);
    const score = minimaxIronFist(scratch, scratchState, nextDepth, -Infinity, Infinity);
    scratch.load(baseFen, { skipValidation: true });
    scratchState.mobilizationTurn = null;

    const jitter = randomness > 0 ? (Math.random() - 0.5) * randomness * 120 : 0;
    const adjusted = score + jitter;
    if (isMax ? adjusted > bestScore : adjusted < bestScore) {
      bestScore = adjusted;
      bestMove = move;
    }
  }

  return {
    from: bestMove.from,
    to: bestMove.to,
    promotion: bestMove.promotion,
  };
}
