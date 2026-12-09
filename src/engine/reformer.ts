import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

const EVOLUTION_NEXT: Partial<Record<PieceSymbol, PieceSymbol>> = {
  p: 'n',
  n: 'b',
  b: 'r',
  r: 'q',
};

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

export function getNextEvolutionPiece(piece: PieceSymbol): PieceSymbol | null {
  return EVOLUTION_NEXT[piece] ?? null;
}

export function hasReformerKingCrossedEquator(chess: Chess, color: Color): boolean {
  const kings = chess.findPiece({ type: 'k', color });
  const kingSq = kings[0];
  if (!kingSq) return false;
  const rank = parseInt(kingSq[1], 10);
  return color === 'w' ? rank >= 5 : rank <= 4;
}

function replacePiecePreserveFen(
  chess: Chess,
  sq: Square,
  newType: PieceSymbol,
  color: Color,
): void {
  const fenParts = chess.fen().split(' ');
  const turn = fenParts[1] || 'w';
  const castling = fenParts[2] || '-';
  const ep = fenParts[3] || '-';
  const halfMove = fenParts[4] || '0';
  const fullMove = fenParts[5] || '1';

  const temp = new Chess(chess.fen(), { skipValidation: true });
  temp.remove(sq);
  temp.put({ type: newType, color }, sq);

  const board = temp.board();
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    let rowStr = '';
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (!cell) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += cell.color === 'w' ? cell.type.toUpperCase() : cell.type;
      }
    }
    if (empty > 0) rowStr += String(empty);
    rows.push(rowStr);
  }

  const nextFen = `${rows.join('/')} ${turn} ${castling} ${ep} ${halfMove} ${fullMove}`;
  chess.load(nextFen, { skipValidation: true });
}

export interface AppliedReformerMove {
  moveResult: Move;
  evolvedFrom?: PieceSymbol;
  evolvedTo?: PieceSymbol;
  san: string;
  isCheck: boolean;
  isCheckmate: boolean;
}

export function applyReformerMove(
  chess: Chess,
  move: { from: Square; to: Square; promotion?: PieceSymbol },
): AppliedReformerMove | null {
  let moveResult: Move;
  try {
    moveResult = chess.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    });
  } catch {
    return null;
  }

  let evolvedFrom: PieceSymbol | undefined;
  let evolvedTo: PieceSymbol | undefined;

  if (
    moveResult.isCapture() &&
    !moveResult.isPromotion() &&
    hasReformerKingCrossedEquator(chess, moveResult.color)
  ) {
    const nextType = getNextEvolutionPiece(moveResult.piece);
    if (nextType) {
      evolvedFrom = moveResult.piece;
      evolvedTo = nextType;
      replacePiecePreserveFen(chess, moveResult.to, nextType, moveResult.color);
    }
  }

  const isCheck = chess.isCheck();
  const isCheckmate = chess.isCheckmate();
  let san = moveResult.san;
  if (evolvedTo) {
    const baseSan = moveResult.san.replace(/[+#]$/, '');
    const suffix = isCheckmate ? '#' : isCheck ? '+' : '';
    san = `${baseSan}=${evolvedTo.toUpperCase()}${suffix}`;
  }

  return {
    moveResult,
    evolvedFrom,
    evolvedTo,
    san,
    isCheck,
    isCheckmate,
  };
}

function evaluateReformerBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  let wCrossed = false;
  let bCrossed = false;
  let wQueensRooks = 0;
  let bQueensRooks = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      if (cell.type === 'q' || cell.type === 'r') {
        if (cell.color === 'w') wQueensRooks++;
        else bQueensRooks++;
      }
      let val = PIECE_VALUES[cell.type];
      if (cell.type === 'p') {
        const idx = cell.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
        val += PAWN_PST[idx];
      } else if (cell.type === 'k') {
        const rank = 8 - r;
        const ownRank = cell.color === 'w' ? rank : 9 - rank; // 1..8 from own side
        const crossed = ownRank >= 5;
        if (cell.color === 'w') wCrossed = crossed;
        else bCrossed = crossed;

        // Reward King crossing the equator to inspire evolutions, scaled carefully by danger
        const enemyHeavy = cell.color === 'w' ? bQueensRooks : wQueensRooks;
        const safetyScale = enemyHeavy >= 3 ? 0.6 : 1.0;
        if (crossed) {
          val += Math.round(70 * safetyScale);
        } else {
          val += Math.round((ownRank - 1) * 10 * safetyScale);
        }
        // Slight edge preference when not crossed yet so King doesn't drift randomly before marching
        const centerDist = Math.abs(r - 3.5) + Math.abs(c - 3.5);
        val += Math.round((7 - centerDist) * 4);
      } else {
        const centerDist = Math.abs(r - 3.5) + Math.abs(c - 3.5);
        val += Math.round((7 - centerDist) * 8);
      }

      score += cell.color === 'w' ? val : -val;
    }
  }

  // Slight extra positional pressure for active evolution aura when minor pieces/pawns exist
  if (wCrossed) score += 20;
  if (bCrossed) score -= 20;

  return score;
}

function orderReformerMoves(
  moves: Move[],
  turn: Color,
  kingCrossed: boolean,
): Move[] {
  return moves.sort((a, b) => {
    const evoA =
      kingCrossed && a.isCapture() && !a.isPromotion() && EVOLUTION_NEXT[a.piece]
        ? PIECE_VALUES[EVOLUTION_NEXT[a.piece]!] - PIECE_VALUES[a.piece]
        : 0;
    const evoB =
      kingCrossed && b.isCapture() && !b.isPromotion() && EVOLUTION_NEXT[b.piece]
        ? PIECE_VALUES[EVOLUTION_NEXT[b.piece]!] - PIECE_VALUES[b.piece]
        : 0;

    const kAdvanceA =
      !kingCrossed && a.piece === 'k'
        ? (turn === 'w' ? parseInt(a.to[1], 10) - parseInt(a.from[1], 10) : parseInt(a.from[1], 10) - parseInt(a.to[1], 10)) * 35
        : 0;
    const kAdvanceB =
      !kingCrossed && b.piece === 'k'
        ? (turn === 'w' ? parseInt(b.to[1], 10) - parseInt(b.from[1], 10) : parseInt(b.from[1], 10) - parseInt(b.to[1], 10)) * 35
        : 0;

    const scoreA =
      (a.isCapture() ? 10 * PIECE_VALUES[a.captured!] - PIECE_VALUES[a.piece] : 0) +
      evoA * 3 +
      kAdvanceA +
      (a.isPromotion() ? 800 : 0) +
      (a.san.includes('+') ? 90 : 0);
    const scoreB =
      (b.isCapture() ? 10 * PIECE_VALUES[b.captured!] - PIECE_VALUES[b.piece] : 0) +
      evoB * 3 +
      kAdvanceB +
      (b.isPromotion() ? 800 : 0) +
      (b.san.includes('+') ? 90 : 0);
    return scoreB - scoreA;
  });
}

function minimaxReformer(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
): number {
  if (depth <= 0 || chess.isGameOver()) {
    return evaluateReformerBoard(chess);
  }

  const turn = chess.turn();
  const crossed = hasReformerKingCrossedEquator(chess, turn);
  const moves = orderReformerMoves(chess.moves({ verbose: true }), turn, crossed);
  if (moves.length === 0) {
    return evaluateReformerBoard(chess);
  }

  const isMax = turn === 'w';
  const snapshotFen = chess.fen();
  const candidateMoves = moves.slice(0, 28);

  if (isMax) {
    let maxEval = -Infinity;
    for (const move of candidateMoves) {
      applyReformerMove(chess, {
        from: move.from,
        to: move.to,
        promotion: move.isPromotion() ? move.promotion : undefined,
      });
      const ev = minimaxReformer(chess, depth - 1, alpha, beta);
      chess.load(snapshotFen, { skipValidation: true });
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of candidateMoves) {
      applyReformerMove(chess, {
        from: move.from,
        to: move.to,
        promotion: move.isPromotion() ? move.promotion : undefined,
      });
      const ev = minimaxReformer(chess, depth - 1, alpha, beta);
      chess.load(snapshotFen, { skipValidation: true });
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function computeBestReformerMove(
  chess: Chess,
  depth: number,
  randomness: number,
): { from: Square; to: Square; promotion?: PieceSymbol } | null {
  const scratch = new Chess(chess.fen(), { skipValidation: true });
  const turn = scratch.turn();
  const crossed = hasReformerKingCrossedEquator(scratch, turn);
  const moves = orderReformerMoves(scratch.moves({ verbose: true }), turn, crossed);
  if (moves.length === 0) return null;

  if (randomness > 0 && Math.random() < randomness) {
    const pool = moves.slice(0, Math.min(moves.length, 6));
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return { from: picked.from, to: picked.to, promotion: picked.promotion };
  }

  const isMax = turn === 'w';
  const searchDepth = moves.length > 26 ? Math.min(2, Math.max(1, depth)) : Math.max(1, depth);
  const baseFen = scratch.fen();
  let bestMove = moves[0];
  let bestScore = isMax ? -Infinity : Infinity;

  for (const move of moves.slice(0, 32)) {
    applyReformerMove(scratch, {
      from: move.from,
      to: move.to,
      promotion: move.isPromotion() ? move.promotion : undefined,
    });
    const score = minimaxReformer(scratch, Math.max(0, searchDepth - 1), -Infinity, Infinity);
    scratch.load(baseFen, { skipValidation: true });

    const jitter = randomness > 0 ? (Math.random() - 0.5) * randomness * 110 : 0;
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
