import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export type MaskedSetupPhase = 'setup' | 'playing';

export interface MaskedSetupState {
  phase: MaskedSetupPhase;
  playerColor: Color;
  unrevealedSquares: Square[];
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

const STANDARD_BACK_ROW: PieceSymbol[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

export function getDeploymentSquares(color: Color): Square[] {
  const ranks = color === 'w' ? [1, 2] : [7, 8];
  const out: Square[] = [];
  for (const rank of ranks) {
    for (const file of FILES) {
      out.push(`${file}${rank}` as Square);
    }
  }
  return out;
}

export function isInDeploymentZone(sq: Square, color: Color): boolean {
  const rank = parseInt(sq[1], 10);
  return color === 'w' ? rank === 1 || rank === 2 : rank === 7 || rank === 8;
}

export function getAllOccupiedSquares(chess: Chess): Square[] {
  const board = chess.board();
  const occupied: Square[] = [];
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      if (board[r][f]) {
        occupied.push(`${FILES[f]}${8 - r}` as Square);
      }
    }
  }
  return occupied;
}

function buildFenFromBoard(chess: Chess, turn: Color, castling: string): string {
  const board = chess.board();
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
        const ch = cell.color === 'w' ? cell.type.toUpperCase() : cell.type;
        rowStr += ch;
      }
    }
    if (empty > 0) rowStr += String(empty);
    rows.push(rowStr);
  }
  return `${rows.join('/')} ${turn} ${castling || '-'} - 0 1`;
}

function computeValidCastlingRights(chess: Chess): string {
  let rights = '';
  const wKing = chess.get('e1');
  if (wKing?.type === 'k' && wKing.color === 'w') {
    const wKRook = chess.get('h1');
    const wQRook = chess.get('a1');
    if (wKRook?.type === 'r' && wKRook.color === 'w') rights += 'K';
    if (wQRook?.type === 'r' && wQRook.color === 'w') rights += 'Q';
  }
  const bKing = chess.get('e8');
  if (bKing?.type === 'k' && bKing.color === 'b') {
    const bKRook = chess.get('h8');
    const bQRook = chess.get('a8');
    if (bKRook?.type === 'r' && bKRook.color === 'b') rights += 'k';
    if (bQRook?.type === 'r' && bQRook.color === 'b') rights += 'q';
  }
  return rights || '-';
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function swapMaskedSetupSquares(chess: Chess, sqA: Square, sqB: Square, color: Color): boolean {
  if (sqA === sqB) return false;
  if (!isInDeploymentZone(sqA, color) || !isInDeploymentZone(sqB, color)) return false;

  const pieceA = chess.get(sqA);
  const pieceB = chess.get(sqB);
  if (!pieceA && !pieceB) return false;
  if (pieceA && pieceA.color !== color) return false;
  if (pieceB && pieceB.color !== color) return false;

  const tempChess = new Chess(chess.fen(), { skipValidation: true });
  tempChess.remove(sqA);
  tempChess.remove(sqB);
  if (pieceA) tempChess.put({ type: pieceA.type, color: pieceA.color }, sqB);
  if (pieceB) tempChess.put({ type: pieceB.type, color: pieceB.color }, sqA);

  const nextFen = buildFenFromBoard(tempChess, 'w', computeValidCastlingRights(tempChess));
  chess.load(nextFen, { skipValidation: true });
  return true;
}

export function resetMaskedSetupSideStandard(chess: Chess, color: Color): void {
  const temp = new Chess(chess.fen(), { skipValidation: true });
  const backRank = color === 'w' ? 1 : 8;
  const pawnRank = color === 'w' ? 2 : 7;

  for (const sq of getDeploymentSquares(color)) {
    temp.remove(sq);
  }

  for (let f = 0; f < 8; f++) {
    const bSq = `${FILES[f]}${backRank}` as Square;
    const pSq = `${FILES[f]}${pawnRank}` as Square;
    temp.put({ type: STANDARD_BACK_ROW[f], color }, bSq);
    temp.put({ type: 'p', color }, pSq);
  }

  chess.load(buildFenFromBoard(temp, 'w', computeValidCastlingRights(temp)), {
    skipValidation: true,
  });
}

export function randomizeMaskedSetupSide(
  chess: Chess,
  color: Color,
  backRankOnly = false,
): void {
  const temp = new Chess(chess.fen(), { skipValidation: true });
  const backRank = color === 'w' ? 1 : 8;
  const frontRank = color === 'w' ? 2 : 7;

  for (const sq of getDeploymentSquares(color)) {
    temp.remove(sq);
  }

  if (backRankOnly) {
    const officers = shuffleArray<PieceSymbol>(STANDARD_BACK_ROW);
    for (let f = 0; f < 8; f++) {
      const bSq = `${FILES[f]}${backRank}` as Square;
      const pSq = `${FILES[f]}${frontRank}` as Square;
      temp.put({ type: officers[f], color }, bSq);
      temp.put({ type: 'p', color }, pSq);
    }
  } else {
    // Full 16-square deceptive deployment: mix officers and pawns across both home ranks
    const allPieces: PieceSymbol[] = [
      ...STANDARD_BACK_ROW,
      'p', 'p', 'p', 'p', 'p', 'p', 'p', 'p',
    ];
    const squares = getDeploymentSquares(color);
    const shuffled = shuffleArray(allPieces);
    for (let i = 0; i < squares.length; i++) {
      temp.put({ type: shuffled[i], color }, squares[i]);
    }
  }

  chess.load(buildFenFromBoard(temp, 'w', computeValidCastlingRights(temp)), {
    skipValidation: true,
  });
}

function isSideInCheckInFen(fen: string, side: Color): boolean {
  const parts = fen.split(' ');
  parts[1] = side;
  const probe = new Chess(parts.join(' '), { skipValidation: true });
  return probe.isCheck();
}

export function finalizeMaskedSetupBattle(chess: Chess, state: MaskedSetupState): void {
  const aiColor: Color = state.playerColor === 'w' ? 'b' : 'w';

  // Generate a cunning, legal masked deployment for the opponent AI
  // ensuring neither King starts the match already in check.
  let chosenFen: string | null = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const candidate = new Chess(chess.fen(), { skipValidation: true });
    randomizeMaskedSetupSide(candidate, aiColor, attempt >= 25);

    const fen = buildFenFromBoard(candidate, 'w', computeValidCastlingRights(candidate));
    if (!isSideInCheckInFen(fen, 'w') && !isSideInCheckInFen(fen, 'b')) {
      chosenFen = fen;
      break;
    }
  }

  if (!chosenFen) {
    const fallback = new Chess(chess.fen(), { skipValidation: true });
    resetMaskedSetupSideStandard(fallback, aiColor);
    chosenFen = buildFenFromBoard(fallback, 'w', computeValidCastlingRights(fallback));
  }

  chess.load(chosenFen, { skipValidation: true });
  state.phase = 'playing';
  state.unrevealedSquares = getAllOccupiedSquares(chess);
}

export function applyMaskedSetupMove(
  chess: Chess,
  move: { from: Square; to: Square; promotion?: PieceSymbol },
  state: MaskedSetupState,
): Move | null {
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

  const nextHidden = new Set<Square>(state.unrevealedSquares);
  nextHidden.delete(move.from);
  nextHidden.delete(move.to);

  if (moveResult.isKingsideCastle()) {
    nextHidden.delete(moveResult.color === 'w' ? 'h1' : 'h8');
  } else if (moveResult.isQueensideCastle()) {
    nextHidden.delete(moveResult.color === 'w' ? 'a1' : 'a8');
  }

  if (moveResult.isEnPassant()) {
    const epRank = moveResult.color === 'w' ? '5' : '4';
    nextHidden.delete(`${move.to[0]}${epRank}` as Square);
  }

  state.unrevealedSquares = Array.from(nextHidden);
  return moveResult;
}

function evaluateMaskedBoardForAi(
  chess: Chess,
  aiColor: Color,
  unrevealedSet: Set<Square>,
): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      const sq = `${FILES[c]}${8 - r}` as Square;

      // Fairness: AI knows its own pieces and revealed opponent pieces,
      // but treats opponent's unrevealed pieces as average-value veiled threats.
      const isOpponentHidden = cell.color !== aiColor && unrevealedSet.has(sq);
      let val: number;
      if (isOpponentHidden) {
        val = 310;
      } else {
        val = PIECE_VALUES[cell.type];
        if (cell.type === 'p') {
          const idx = cell.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
          val += PAWN_PST[idx];
        } else {
          const centerDist = Math.abs(r - 3.5) + Math.abs(c - 3.5);
          val += Math.round((7 - centerDist) * (cell.type === 'k' ? -8 : 10));
        }
      }

      score += cell.color === 'w' ? val : -val;
    }
  }

  return score;
}

function orderMoves(moves: Move[], aiColor: Color, unrevealedSet: Set<Square>): Move[] {
  const captureVal = (m: Move): number => {
    if (!m.isCapture()) return 0;
    if (m.color === aiColor && unrevealedSet.has(m.to)) {
      return 310;
    }
    return PIECE_VALUES[m.captured!];
  };
  return moves.sort((a, b) => {
    const scoreA =
      (a.isCapture() ? 10 * captureVal(a) - PIECE_VALUES[a.piece] : 0) +
      (a.isPromotion() ? 800 : 0) +
      (a.san.includes('+') ? 90 : 0);
    const scoreB =
      (b.isCapture() ? 10 * captureVal(b) - PIECE_VALUES[b.piece] : 0) +
      (b.isPromotion() ? 800 : 0) +
      (b.san.includes('+') ? 90 : 0);
    return scoreB - scoreA;
  });
}

function minimaxMasked(
  chess: Chess,
  aiColor: Color,
  unrevealedSet: Set<Square>,
  depth: number,
  alpha: number,
  beta: number,
  isMaximizing: boolean,
): number {
  if (depth <= 0 || chess.isGameOver()) {
    return evaluateMaskedBoardForAi(chess, aiColor, unrevealedSet);
  }

  const moves = orderMoves(chess.moves({ verbose: true }), aiColor, unrevealedSet);
  if (moves.length === 0) {
    return evaluateMaskedBoardForAi(chess, aiColor, unrevealedSet);
  }

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const move of moves.slice(0, 28)) {
      const hadFrom = unrevealedSet.delete(move.from);
      const hadTo = unrevealedSet.delete(move.to);
      chess.move(move);
      const ev = minimaxMasked(chess, aiColor, unrevealedSet, depth - 1, alpha, beta, false);
      chess.undo();
      if (hadFrom) unrevealedSet.add(move.from);
      if (hadTo) unrevealedSet.add(move.to);
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves.slice(0, 28)) {
      const hadFrom = unrevealedSet.delete(move.from);
      const hadTo = unrevealedSet.delete(move.to);
      chess.move(move);
      const ev = minimaxMasked(chess, aiColor, unrevealedSet, depth - 1, alpha, beta, true);
      chess.undo();
      if (hadFrom) unrevealedSet.add(move.from);
      if (hadTo) unrevealedSet.add(move.to);
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function computeBestMaskedSetupMove(
  chess: Chess,
  state: MaskedSetupState,
  depth: number,
  randomness: number,
): { from: Square; to: Square; promotion?: PieceSymbol } | null {
  if (state.phase !== 'playing') return null;

  const aiColor = chess.turn();
  const unrevealedSet = new Set<Square>(state.unrevealedSquares);
  const moves = orderMoves(chess.moves({ verbose: true }), aiColor, unrevealedSet);
  if (moves.length === 0) return null;

  if (randomness > 0 && Math.random() < randomness) {
    const pool = moves.slice(0, Math.min(moves.length, 6));
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return { from: picked.from, to: picked.to, promotion: picked.promotion };
  }

  const isMax = aiColor === 'w';
  let bestMove = moves[0];
  let bestScore = isMax ? -Infinity : Infinity;

  for (const move of moves.slice(0, 32)) {
    const hadFrom = unrevealedSet.delete(move.from);
    const hadTo = unrevealedSet.delete(move.to);
    chess.move(move);
    const score = minimaxMasked(chess, aiColor, unrevealedSet, Math.max(0, depth - 1), -Infinity, Infinity, !isMax);
    chess.undo();
    if (hadFrom) unrevealedSet.add(move.from);
    if (hadTo) unrevealedSet.add(move.to);

    const jitter = randomness > 0 ? (Math.random() - 0.5) * randomness * 110 : 0;
    const adjusted = score + jitter;
    if (isMax ? adjusted > bestScore : adjusted < bestScore) {
      bestScore = adjusted;
      bestMove = move;
    }
  }

  return { from: bestMove.from, to: bestMove.to, promotion: bestMove.promotion };
}
