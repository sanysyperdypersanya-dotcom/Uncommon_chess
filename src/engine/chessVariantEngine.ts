import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { BattleMoveEvent, GameModeId, GameOverInfo } from '../types/chess';
import {
  applyBishopMoveToChess,
  BISHOP_CHECKERS_INITIAL_FEN,
  computeBestBishopMove,
  countBishopPieces,
  getBishopLegalMoves,
} from './bishopCheckers';
import {
  applyAtomicMove,
  computeBestAtomicMove,
  findKingSquare,
  formatAtomicSan,
  getAtomicLegalMoves,
  isAtomicInCheck,
} from './atomicChess';
import {
  applyChess960Castle,
  generateChess960Setup,
  getChess960CastleMoves,
  type Chess960State,
} from './chess960';
import {
  applyHungryMove,
  computeBestHungryMove,
  findHungryKingSquare,
  formatHungrySan,
  getHungryLegalMoves,
  isHungryInCheck,
  type HungryKingsState,
} from './hungryKings';
import {
  applyIronFistMove,
  computeBestIronFistMove,
  findIronFistKingSquare,
  getIronFistLegalMoves,
  skipIronFistMobilization,
  type IronFistState,
} from './ironFist';
import {
  applyMaskedSetupMove,
  computeBestMaskedSetupMove,
  finalizeMaskedSetupBattle,
  getAllOccupiedSquares,
  getDeploymentSquares,
  isInDeploymentZone,
  randomizeMaskedSetupSide,
  resetMaskedSetupSideStandard,
  swapMaskedSetupSquares,
  type MaskedSetupPhase,
  type MaskedSetupState,
} from './maskedSetup';
import {
  applyReformerMove,
  computeBestReformerMove,
  hasReformerKingCrossedEquator,
} from './reformer';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const KOTH_CENTER_SQUARES: Square[] = ['d4', 'e4', 'd5', 'e5'];
const PROLETARIAT_INITIAL_FEN = 'ppppkppp/pppppppp/8/8/8/8/PPPPPPPP/PPPPKPPP w - - 0 1';
const MONGOLIAN_INITIAL_FEN = 'rnbqkbnr/nnnnnnnn/8/8/8/8/NNNNNNNN/RNBQKBNR w KQkq - 0 1';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_PST = [
  0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5,  5, 10, 25, 25, 10,  5,  5,
  0,  0,  0, 20, 20,  0,  0,  0,
  5, -5,-10,  0,  0,-10, -5,  5,
  5, 10, 10,-20,-20, 10, 10,  5,
  0,  0,  0,  0,  0,  0,  0,  0,
];

const KNIGHT_PST = [
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 10, 15, 15, 10,  0,-30,
  -30,  5, 15, 20, 20, 15,  5,-30,
  -30,  0, 15, 20, 20, 15,  0,-30,
  -30,  5, 10, 15, 15, 10,  5,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50,
];

const BISHOP_PST = [
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5, 10, 10,  5,  0,-10,
  -10,  5,  5, 10, 10,  5,  5,-10,
  -10,  0, 10, 10, 10, 10,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  5,  0,  0,  0,  0,  5,-10,
  -20,-10,-10,-10,-10,-10,-10,-20,
];

const ROOK_PST = [
  0,  0,  0,  0,  0,  0,  0,  0,
  5, 10, 10, 10, 10, 10, 10,  5,
 -5,  0,  0,  0,  0,  0,  0, -5,
 -5,  0,  0,  0,  0,  0,  0, -5,
 -5,  0,  0,  0,  0,  0,  0, -5,
 -5,  0,  0,  0,  0,  0,  0, -5,
 -5,  0,  0,  0,  0,  0,  0, -5,
  0,  0,  0,  5,  5,  0,  0,  0,
];

const QUEEN_PST = [
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
   -5,  0,  5,  5,  5,  5,  0, -5,
    0,  0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20,
];

const KING_PST = [
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
   20, 20,  0,  0,  0,  0, 20, 20,
   20, 30, 10,  0,  0, 10, 30, 20,
];

function getPstValue(piece: PieceSymbol, color: Color, row: number, col: number): number {
  const idx = color === 'w' ? row * 8 + col : (7 - row) * 8 + col;
  switch (piece) {
    case 'p': return PAWN_PST[idx];
    case 'n': return KNIGHT_PST[idx];
    case 'b': return BISHOP_PST[idx];
    case 'r': return ROOK_PST[idx];
    case 'q': return QUEEN_PST[idx];
    case 'k': return KING_PST[idx];
  }
}

export class ChessVariantEngine {
  public chess: Chess;
  public mode: GameModeId;
  public checksDelivered: { w: number; b: number } = { w: 0, b: 0 };
  public atomicWinner: Color | null = null;
  public forcedMultiJumpSquare: Square | null = null;

  private bishopTurn: Color = 'w';
  private bishopUndoStack: Array<{ fen: string; turn: Color; forcedMultiJumpSquare: Square | null }> = [];
  private atomicUndoStack: Array<{ fen: string; winner: Color | null }> = [];
  private chess960State: Chess960State | null = null;
  private chess960UndoStack: Array<{ fen: string; state: Chess960State }> = [];
  private hungryState: HungryKingsState = { absorbed: { w: [], b: [] }, winner: null };
  private hungryUndoStack: Array<{ fen: string; state: HungryKingsState }> = [];
  private ironFistState: IronFistState = { mobilizationTurn: null };
  private ironFistUndoStack: Array<{ fen: string; state: IronFistState; isSkip?: boolean }> = [];
  private maskedState: MaskedSetupState = {
    phase: 'playing',
    playerColor: 'w',
    unrevealedSquares: [],
  };
  private maskedUndoStack: Array<{ fen: string; state: MaskedSetupState }> = [];
  private reformerUndoStack: string[] = [];
  private checksUndoStack: Array<{ w: number; b: number }> = [];
  private moveCounter = 0;

  constructor(mode: GameModeId = 'classic-ai', initialFen?: string, maskedPlayerColor: Color = 'w') {
    this.mode = mode;
    this.chess = new Chess();
    this.reset(mode, initialFen, maskedPlayerColor);
  }

  public getHungryAbilities(): { w: PieceSymbol[]; b: PieceSymbol[] } {
    return {
      w: [...this.hungryState.absorbed.w],
      b: [...this.hungryState.absorbed.b],
    };
  }

  public getIronFistMobilizationTurn(): Color | null {
    return this.mode === 'iron-fist' ? this.ironFistState.mobilizationTurn : null;
  }

  public getIronFistCommandKingSquare(): Square | null {
    if (this.mode !== 'iron-fist') return null;
    return findIronFistKingSquare(this.chess, this.chess.turn());
  }

  public skipIronFistMobilizationTurn(): boolean {
    if (this.mode !== 'iron-fist' || !this.ironFistState.mobilizationTurn) return false;
    this.ironFistUndoStack.push({
      fen: this.chess.fen(),
      state: { ...this.ironFistState },
      isSkip: true,
    });
    return skipIronFistMobilization(this.chess, this.ironFistState);
  }

  public getMaskedSetupPhase(): MaskedSetupPhase | null {
    return this.mode === 'masked-setup' ? this.maskedState.phase : null;
  }

  public getMaskedUnrevealedSquares(): Square[] {
    return this.mode === 'masked-setup' ? [...this.maskedState.unrevealedSquares] : [];
  }

  public getMaskedDeploymentSquares(): Square[] {
    if (this.mode !== 'masked-setup' || this.maskedState.phase !== 'setup') return [];
    return getDeploymentSquares(this.maskedState.playerColor);
  }

  public swapMaskedSetupPieces(sqA: Square, sqB: Square): boolean {
    if (this.mode !== 'masked-setup' || this.maskedState.phase !== 'setup') return false;
    const swapped = swapMaskedSetupSquares(this.chess, sqA, sqB, this.maskedState.playerColor);
    if (swapped) {
      this.maskedState.unrevealedSquares = getAllOccupiedSquares(this.chess);
    }
    return swapped;
  }

  public randomizeMaskedSetup(backRankOnly = false): void {
    if (this.mode !== 'masked-setup' || this.maskedState.phase !== 'setup') return;
    randomizeMaskedSetupSide(this.chess, this.maskedState.playerColor, backRankOnly);
    this.maskedState.unrevealedSquares = getAllOccupiedSquares(this.chess);
  }

  public resetMaskedSetupStandard(): void {
    if (this.mode !== 'masked-setup' || this.maskedState.phase !== 'setup') return;
    resetMaskedSetupSideStandard(this.chess, this.maskedState.playerColor);
    this.maskedState.unrevealedSquares = getAllOccupiedSquares(this.chess);
  }

  public confirmMaskedSetupBattle(): void {
    if (this.mode !== 'masked-setup' || this.maskedState.phase !== 'setup') return;
    finalizeMaskedSetupBattle(this.chess, this.maskedState);
  }

  public hasReformerKingCrossed(color: Color): boolean {
    if (this.mode !== 'reformer') return false;
    return hasReformerKingCrossedEquator(this.chess, color);
  }

  public reset(mode: GameModeId, customFen?: string, maskedPlayerColor: Color = 'w') {
    this.mode = mode;
    this.checksDelivered = { w: 0, b: 0 };
    this.atomicWinner = null;
    this.forcedMultiJumpSquare = null;
    this.bishopTurn = 'w';
    this.bishopUndoStack = [];
    this.atomicUndoStack = [];
    this.chess960State = null;
    this.chess960UndoStack = [];
    this.hungryState = { absorbed: { w: [], b: [] }, winner: null };
    this.hungryUndoStack = [];
    this.ironFistState = { mobilizationTurn: null };
    this.ironFistUndoStack = [];
    this.maskedUndoStack = [];
    this.reformerUndoStack = [];
    this.checksUndoStack = [];
    this.moveCounter = 0;

    if (customFen) {
      this.chess = new Chess(customFen, { skipValidation: true });
    } else if (mode === 'chess960') {
      const setup = generateChess960Setup();
      this.chess960State = setup.state;
      this.chess = new Chess(setup.fen, { skipValidation: true });
    } else if (mode === 'bishop-checkers') {
      this.chess = new Chess(BISHOP_CHECKERS_INITIAL_FEN, { skipValidation: true });
    } else if (mode === 'proletariat') {
      this.chess = new Chess(PROLETARIAT_INITIAL_FEN, { skipValidation: true });
    } else if (mode === 'mongolian') {
      this.chess = new Chess(MONGOLIAN_INITIAL_FEN, { skipValidation: true });
    } else {
      this.chess = new Chess();
    }

    if (mode === 'masked-setup') {
      this.maskedState = {
        phase: customFen ? 'playing' : 'setup',
        playerColor: maskedPlayerColor,
        unrevealedSquares: getAllOccupiedSquares(this.chess),
      };
    } else {
      this.maskedState = {
        phase: 'playing',
        playerColor: 'w',
        unrevealedSquares: [],
      };
    }
  }

  public getTurn(): Color {
    if (this.mode === 'bishop-checkers') {
      return this.bishopTurn;
    }
    return this.chess.turn();
  }

  public getFen(): string {
    return this.chess.fen();
  }

  public getLegalMovesForSquare(square: Square): Move[] {
    if (
      this.atomicWinner ||
      this.hungryState.winner ||
      this.mode === 'bishop-checkers' ||
      this.mode === 'atomic' ||
      this.mode === 'hungry-kings' ||
      this.mode === 'iron-fist' ||
      (this.mode === 'masked-setup' && this.maskedState.phase === 'setup')
    ) {
      return [];
    }
    return this.chess.moves({ square, verbose: true });
  }

  public getLegalTargetsForSquare(square: Square): { to: Square; isCapture: boolean }[] {
    if (this.mode === 'bishop-checkers') {
      const bMoves = getBishopLegalMoves(this.chess, this.bishopTurn, this.forcedMultiJumpSquare).filter(
        (m) => m.from === square,
      );
      return bMoves.map((m) => ({ to: m.to, isCapture: Boolean(m.capturedSquare) }));
    }

    if (this.mode === 'atomic') {
      if (this.atomicWinner) return [];
      const aMoves = getAtomicLegalMoves(this.chess, this.chess.turn(), square);
      const deduped = new Map<Square, boolean>();
      for (const m of aMoves) {
        deduped.set(m.to, Boolean(m.captured) || (deduped.get(m.to) ?? false));
      }
      return Array.from(deduped.entries()).map(([to, isCapture]) => ({ to, isCapture }));
    }

    if (this.mode === 'hungry-kings') {
      if (this.hungryState.winner) return [];
      const hMoves = getHungryLegalMoves(this.chess, this.chess.turn(), this.hungryState, square);
      const deduped = new Map<Square, boolean>();
      for (const m of hMoves) {
        deduped.set(m.to, Boolean(m.captured) || (deduped.get(m.to) ?? false));
      }
      return Array.from(deduped.entries()).map(([to, isCapture]) => ({ to, isCapture }));
    }

    if (this.mode === 'iron-fist') {
      const iMoves = getIronFistLegalMoves(this.chess, this.chess.turn(), this.ironFistState, square);
      const deduped = new Map<Square, boolean>();
      for (const m of iMoves) {
        deduped.set(m.to, m.isCapture() || (deduped.get(m.to) ?? false));
      }
      return Array.from(deduped.entries()).map(([to, isCapture]) => ({ to, isCapture }));
    }

    if (this.mode === 'masked-setup' && this.maskedState.phase === 'setup') {
      const piece = this.chess.get(square);
      if (!piece || piece.color !== this.maskedState.playerColor || !isInDeploymentZone(square, piece.color)) {
        return [];
      }
      return getDeploymentSquares(this.maskedState.playerColor)
        .filter((sq) => sq !== square)
        .map((to) => ({ to, isCapture: false }));
    }

    const moves = this.getLegalMovesForSquare(square);
    const deduped = new Map<Square, boolean>();
    for (const m of moves) {
      deduped.set(m.to, m.isCapture() || (deduped.get(m.to) ?? false));
    }

    if (this.mode === 'chess960' && this.chess960State) {
      const castles = getChess960CastleMoves(this.chess, this.chess.turn(), this.chess960State).filter(
        (c) => c.from === square,
      );
      for (const c of castles) {
        if (!deduped.has(c.to)) deduped.set(c.to, false);
      }
    }

    return Array.from(deduped.entries()).map(([to, isCapture]) => ({ to, isCapture }));
  }

  public getAllLegalMoves(): Move[] {
    if (
      this.atomicWinner ||
      this.hungryState.winner ||
      this.mode === 'bishop-checkers' ||
      this.mode === 'atomic' ||
      this.mode === 'hungry-kings' ||
      this.mode === 'iron-fist' ||
      (this.mode === 'masked-setup' && this.maskedState.phase === 'setup')
    ) {
      return [];
    }
    return this.chess.moves({ verbose: true });
  }

  public makeMove(from: Square, to: Square, promotion?: PieceSymbol): BattleMoveEvent | null {
    if (this.atomicWinner || this.hungryState.winner) return null;

    // 1. Bishop Checkers
    if (this.mode === 'bishop-checkers') {
      const legalB = getBishopLegalMoves(this.chess, this.bishopTurn, this.forcedMultiJumpSquare).find(
        (m) => m.from === from && m.to === to,
      );
      if (!legalB) return null;

      this.bishopUndoStack.push({
        fen: this.chess.fen(),
        turn: this.bishopTurn,
        forcedMultiJumpSquare: this.forcedMultiJumpSquare,
      });

      const res = applyBishopMoveToChess(this.chess, legalB);
      this.bishopTurn = res.nextTurn;
      this.forcedMultiJumpSquare = res.forcedMultiJumpSquare;
      this.moveCounter += 1;

      const isCapture = Boolean(legalB.capturedSquare);
      const san = `${from}${isCapture ? '×' : '-'}${to}${legalB.isPromotion ? '=Q' : ''}`;

      return {
        id: this.moveCounter,
        from,
        to,
        piece: legalB.piece,
        color: legalB.color,
        san,
        captured: legalB.capturedPiece,
        capturedColor: legalB.capturedColor,
        capturedSquare: legalB.capturedSquare,
        isCheck: false,
        isCheckmate: false,
        isCastle: false,
        isPromotion: legalB.isPromotion,
        promotionPiece: legalB.isPromotion ? 'q' : undefined,
        isEnPassant: false,
        multiJumpContinues: Boolean(res.forcedMultiJumpSquare),
      };
    }

    // 2. Atomic Chess (100% authentic Chess.com rules)
    if (this.mode === 'atomic') {
      const currentTurn = this.chess.turn();
      const legalA = getAtomicLegalMoves(this.chess, currentTurn, from).find(
        (m) => m.to === to && (!m.promotion || m.promotion === (promotion || 'q')),
      );
      if (!legalA) return null;

      this.atomicUndoStack.push({ fen: this.chess.fen(), winner: this.atomicWinner });

      const res = applyAtomicMove(this.chess, legalA);
      this.atomicWinner = res.winner;
      this.moveCounter += 1;

      const nextTurn = this.chess.turn();
      const enemyInCheck = !this.atomicWinner && isAtomicInCheck(this.chess, nextTurn);
      const enemyHasMoves = !this.atomicWinner && getAtomicLegalMoves(this.chess, nextTurn).length > 0;
      const isMate = Boolean(this.atomicWinner) || (enemyInCheck && !enemyHasMoves);
      const san = formatAtomicSan(legalA, enemyInCheck, isMate);

      return {
        id: this.moveCounter,
        from,
        to,
        piece: legalA.piece,
        color: legalA.color,
        san,
        captured: legalA.captured,
        capturedColor: legalA.capturedColor,
        isCheck: enemyInCheck,
        isCheckmate: isMate,
        isCastle: legalA.isCastle,
        castleRookFrom: legalA.castleRookFrom,
        castleRookTo: legalA.castleRookTo,
        isPromotion: Boolean(legalA.promotion),
        promotionPiece: legalA.promotion,
        isEnPassant: legalA.isEnPassant,
        enPassantSquare: legalA.enPassantSquare,
        atomicExplodedSquares: res.explodedSquares.length > 0 ? res.explodedSquares : undefined,
      };
    }

    // 2b. Hungry Kings (King eats ally/enemy & absorbs moves)
    if (this.mode === 'hungry-kings') {
      const currentTurn = this.chess.turn();
      const legalH = getHungryLegalMoves(this.chess, currentTurn, this.hungryState, from).find(
        (m) => m.to === to && (!m.promotion || m.promotion === (promotion || 'q')),
      );
      if (!legalH) return null;

      this.hungryUndoStack.push({
        fen: this.chess.fen(),
        state: {
          absorbed: {
            w: [...this.hungryState.absorbed.w],
            b: [...this.hungryState.absorbed.b],
          },
          winner: this.hungryState.winner,
        },
      });

      applyHungryMove(this.chess, legalH, this.hungryState);
      this.moveCounter += 1;

      const nextTurn = this.chess.turn();
      const enemyInCheck =
        !this.hungryState.winner && isHungryInCheck(this.chess, nextTurn, this.hungryState);
      const enemyHasMoves =
        !this.hungryState.winner &&
        getHungryLegalMoves(this.chess, nextTurn, this.hungryState).length > 0;
      const isMate = Boolean(this.hungryState.winner) || (enemyInCheck && !enemyHasMoves);
      const san = formatHungrySan(legalH, enemyInCheck, isMate);

      return {
        id: this.moveCounter,
        from,
        to,
        piece: legalH.piece,
        color: legalH.color,
        san,
        captured: legalH.captured,
        capturedColor: legalH.capturedColor,
        isCheck: enemyInCheck,
        isCheckmate: isMate,
        isCastle: legalH.isCastle,
        castleRookFrom: legalH.castleRookFrom,
        castleRookTo: legalH.castleRookTo,
        isPromotion: Boolean(legalH.promotion),
        promotionPiece: legalH.promotion,
        isEnPassant: legalH.isEnPassant,
        enPassantSquare: legalH.enPassantSquare,
      };
    }

    // 2c. Iron Fist (Direct Command Zone & Forced Mobilization)
    if (this.mode === 'iron-fist') {
      const currentTurn = this.chess.turn();
      const legalIF = getIronFistLegalMoves(this.chess, currentTurn, this.ironFistState, from).find(
        (m) => m.to === to && (!m.isPromotion() || (promotion ? m.promotion === promotion : m.promotion === 'q')),
      );
      if (!legalIF) return null;

      this.ironFistUndoStack.push({
        fen: this.chess.fen(),
        state: { ...this.ironFistState },
      });

      const res = applyIronFistMove(this.chess, legalIF, this.ironFistState);
      const moveResult = res.moveResult;
      this.moveCounter += 1;

      const isEnPassant = moveResult.isEnPassant();
      const isCastle = moveResult.isKingsideCastle() || moveResult.isQueensideCastle();
      let castleRookFrom: Square | undefined;
      let castleRookTo: Square | undefined;
      if (moveResult.isKingsideCastle()) {
        castleRookFrom = moveResult.color === 'w' ? 'h1' : 'h8';
        castleRookTo = moveResult.color === 'w' ? 'f1' : 'f8';
      } else if (moveResult.isQueensideCastle()) {
        castleRookFrom = moveResult.color === 'w' ? 'a1' : 'a8';
        castleRookTo = moveResult.color === 'w' ? 'd1' : 'd8';
      }

      let enPassantSquare: Square | undefined;
      if (isEnPassant) {
        const rank = moveResult.color === 'w' ? '5' : '4';
        enPassantSquare = `${to[0]}${rank}` as Square;
      }

      const isCheck = this.chess.isCheck();
      const isCheckmate =
        !res.mobilizationContinues &&
        isCheck &&
        getIronFistLegalMoves(this.chess, this.chess.turn(), this.ironFistState).length === 0;

      return {
        id: this.moveCounter,
        from,
        to,
        piece: moveResult.piece,
        color: moveResult.color,
        san: moveResult.san,
        captured: moveResult.captured,
        capturedColor: moveResult.captured ? (moveResult.color === 'w' ? 'b' : 'w') : undefined,
        isCheck,
        isCheckmate,
        isCastle,
        castleRookFrom,
        castleRookTo,
        isPromotion: moveResult.isPromotion(),
        promotionPiece: moveResult.promotion,
        isEnPassant,
        enPassantSquare,
        mobilizationContinues: res.mobilizationContinues,
      };
    }

    // 2d. Masked Setup (Custom deployment + hidden identities until first move)
    if (this.mode === 'masked-setup') {
      if (this.maskedState.phase !== 'playing') return null;

      const legalM = this.getLegalMovesForSquare(from).find(
        (m) => m.to === to && (!m.isPromotion() || (promotion ? m.promotion === promotion : m.promotion === 'q')),
      );
      if (!legalM) return null;

      this.maskedUndoStack.push({
        fen: this.chess.fen(),
        state: {
          phase: this.maskedState.phase,
          playerColor: this.maskedState.playerColor,
          unrevealedSquares: [...this.maskedState.unrevealedSquares],
        },
      });

      const moveResult = applyMaskedSetupMove(
        this.chess,
        {
          from,
          to,
          promotion: legalM.isPromotion() ? (promotion || 'q') : undefined,
        },
        this.maskedState,
      );
      if (!moveResult) {
        this.maskedUndoStack.pop();
        return null;
      }

      this.moveCounter += 1;
      const isEnPassant = moveResult.isEnPassant();
      const isCastle = moveResult.isKingsideCastle() || moveResult.isQueensideCastle();
      let castleRookFrom: Square | undefined;
      let castleRookTo: Square | undefined;
      if (moveResult.isKingsideCastle()) {
        castleRookFrom = moveResult.color === 'w' ? 'h1' : 'h8';
        castleRookTo = moveResult.color === 'w' ? 'f1' : 'f8';
      } else if (moveResult.isQueensideCastle()) {
        castleRookFrom = moveResult.color === 'w' ? 'a1' : 'a8';
        castleRookTo = moveResult.color === 'w' ? 'd1' : 'd8';
      }

      let enPassantSquare: Square | undefined;
      if (isEnPassant) {
        const rank = moveResult.color === 'w' ? '5' : '4';
        enPassantSquare = `${to[0]}${rank}` as Square;
      }

      return {
        id: this.moveCounter,
        from,
        to,
        piece: moveResult.piece,
        color: moveResult.color,
        san: moveResult.san,
        captured: moveResult.captured,
        capturedColor: moveResult.captured ? (moveResult.color === 'w' ? 'b' : 'w') : undefined,
        isCheck: this.chess.isCheck(),
        isCheckmate: this.chess.isCheckmate(),
        isCastle,
        castleRookFrom,
        castleRookTo,
        isPromotion: moveResult.isPromotion(),
        promotionPiece: moveResult.promotion,
        isEnPassant,
        enPassantSquare,
      };
    }

    // 2e. Reformer (Capture evolves piece P->N->B->R->Q if King crossed the equator)
    if (this.mode === 'reformer') {
      const legalR = this.getLegalMovesForSquare(from).find(
        (m) => m.to === to && (!m.isPromotion() || (promotion ? m.promotion === promotion : m.promotion === 'q')),
      );
      if (!legalR) return null;

      this.reformerUndoStack.push(this.chess.fen());
      const res = applyReformerMove(this.chess, {
        from,
        to,
        promotion: legalR.isPromotion() ? (promotion || 'q') : undefined,
      });
      if (!res) {
        this.reformerUndoStack.pop();
        return null;
      }

      const moveResult = res.moveResult;
      this.moveCounter += 1;
      const isEnPassant = moveResult.isEnPassant();
      const isCastle = moveResult.isKingsideCastle() || moveResult.isQueensideCastle();
      let castleRookFrom: Square | undefined;
      let castleRookTo: Square | undefined;
      if (moveResult.isKingsideCastle()) {
        castleRookFrom = moveResult.color === 'w' ? 'h1' : 'h8';
        castleRookTo = moveResult.color === 'w' ? 'f1' : 'f8';
      } else if (moveResult.isQueensideCastle()) {
        castleRookFrom = moveResult.color === 'w' ? 'a1' : 'a8';
        castleRookTo = moveResult.color === 'w' ? 'd1' : 'd8';
      }

      let enPassantSquare: Square | undefined;
      if (isEnPassant) {
        const rank = moveResult.color === 'w' ? '5' : '4';
        enPassantSquare = `${to[0]}${rank}` as Square;
      }

      return {
        id: this.moveCounter,
        from,
        to,
        piece: moveResult.piece,
        color: moveResult.color,
        san: res.san,
        captured: moveResult.captured,
        capturedColor: moveResult.captured ? (moveResult.color === 'w' ? 'b' : 'w') : undefined,
        isCheck: res.isCheck,
        isCheckmate: res.isCheckmate,
        isCastle,
        castleRookFrom,
        castleRookTo,
        isPromotion: moveResult.isPromotion(),
        promotionPiece: moveResult.promotion,
        isEnPassant,
        enPassantSquare,
        evolvedFrom: res.evolvedFrom,
        evolvedTo: res.evolvedTo,
      };
    }

    // 3. Chess960 Castling Check
    if (this.mode === 'chess960' && this.chess960State) {
      const currentTurn = this.chess.turn();
      const castle960 = getChess960CastleMoves(this.chess, currentTurn, this.chess960State).find(
        (c) => c.from === from && c.to === to,
      );
      if (castle960) {
        this.chess960UndoStack.push({
          fen: this.chess.fen(),
          state: { ...this.chess960State },
        });

        applyChess960Castle(this.chess, castle960, currentTurn);
        if (currentTurn === 'w') {
          this.chess960State.wK = false;
          this.chess960State.wQ = false;
        } else {
          this.chess960State.bK = false;
          this.chess960State.bQ = false;
        }

        this.moveCounter += 1;
        const isCheck = this.chess.isCheck();
        const isCheckmate = this.chess.isCheckmate();
        const san = (castle960.side === 'K' ? 'O-O' : 'O-O-O') + (isCheckmate ? '#' : isCheck ? '+' : '');

        return {
          id: this.moveCounter,
          from: castle960.from,
          to: castle960.kingDest,
          piece: 'k',
          color: currentTurn,
          san,
          isCheck,
          isCheckmate,
          isCastle: true,
          castleRookFrom: castle960.rookFrom,
          castleRookTo: castle960.rookDest,
          isPromotion: false,
          isEnPassant: false,
        };
      }
    }

    // 4. Standard / Chess960 normal moves / KOTH / Three-Check / Blitz / Puzzles
    const legal = this.getLegalMovesForSquare(from).find(
      (m) => m.to === to && (!m.isPromotion() || (promotion ? m.promotion === promotion : m.promotion === 'q')),
    );
    if (!legal) return null;

    if (this.mode === 'chess960' && this.chess960State) {
      this.chess960UndoStack.push({
        fen: this.chess.fen(),
        state: { ...this.chess960State },
      });
    }
    this.checksUndoStack.push({ ...this.checksDelivered });

    let moveResult: Move;
    try {
      moveResult = this.chess.move({
        from,
        to,
        promotion: legal.isPromotion() ? (promotion || 'q') : undefined,
      });
    } catch {
      if (this.mode === 'chess960') this.chess960UndoStack.pop();
      this.checksUndoStack.pop();
      return null;
    }

    // Update Chess960 castling rights if King or Rook moved/captured
    if (this.mode === 'chess960' && this.chess960State) {
      const st = this.chess960State;
      const wKingSq = `${FILES[st.kingFile]}1` as Square;
      const bKingSq = `${FILES[st.kingFile]}8` as Square;
      const wKSq = `${FILES[st.kingsideRookFile]}1` as Square;
      const wQSq = `${FILES[st.queensideRookFile]}1` as Square;
      const bKSq = `${FILES[st.kingsideRookFile]}8` as Square;
      const bQSq = `${FILES[st.queensideRookFile]}8` as Square;

      if (from === wKingSq) { st.wK = false; st.wQ = false; }
      if (from === bKingSq) { st.bK = false; st.bQ = false; }
      if (from === wKSq || to === wKSq) st.wK = false;
      if (from === wQSq || to === wQSq) st.wQ = false;
      if (from === bKSq || to === bKSq) st.bK = false;
      if (from === bQSq || to === bQSq) st.bQ = false;
    }

    this.moveCounter += 1;
    const isEnPassant = moveResult.isEnPassant();
    const isCastle = moveResult.isKingsideCastle() || moveResult.isQueensideCastle();

    let castleRookFrom: Square | undefined;
    let castleRookTo: Square | undefined;
    if (moveResult.isKingsideCastle()) {
      castleRookFrom = moveResult.color === 'w' ? 'h1' : 'h8';
      castleRookTo = moveResult.color === 'w' ? 'f1' : 'f8';
    } else if (moveResult.isQueensideCastle()) {
      castleRookFrom = moveResult.color === 'w' ? 'a1' : 'a8';
      castleRookTo = moveResult.color === 'w' ? 'd1' : 'd8';
    }

    let enPassantSquare: Square | undefined;
    if (isEnPassant) {
      const rank = moveResult.color === 'w' ? '5' : '4';
      enPassantSquare = `${to[0]}${rank}` as Square;
    }

    const isCheck = this.chess.isCheck();
    if (isCheck) {
      this.checksDelivered[moveResult.color] += 1;
    }

    const kothVictory =
      this.mode === 'king-of-the-hill' &&
      moveResult.piece === 'k' &&
      KOTH_CENTER_SQUARES.includes(to);

    const threeCheckVictory =
      this.mode === 'three-check' && this.checksDelivered[moveResult.color] >= 3;

    const isCheckmate = this.chess.isCheckmate();

    return {
      id: this.moveCounter,
      from,
      to,
      piece: moveResult.piece,
      color: moveResult.color,
      san: moveResult.san,
      captured: moveResult.captured,
      capturedColor: moveResult.captured ? (moveResult.color === 'w' ? 'b' : 'w') : undefined,
      isCheck,
      isCheckmate,
      isCastle,
      castleRookFrom,
      castleRookTo,
      isPromotion: moveResult.isPromotion(),
      promotionPiece: moveResult.promotion,
      isEnPassant,
      enPassantSquare,
      kothVictory,
      threeCheckVictory,
    };
  }

  public undoLastSteps(steps: number): number {
    if (this.mode === 'bishop-checkers') {
      let undone = 0;
      for (let i = 0; i < steps; i++) {
        const snap = this.bishopUndoStack.pop();
        if (!snap) break;
        this.chess.load(snap.fen, { skipValidation: true });
        this.bishopTurn = snap.turn;
        this.forcedMultiJumpSquare = snap.forcedMultiJumpSquare;
        undone++;
      }
      return undone;
    }

    if (this.mode === 'reformer') {
      let undone = 0;
      for (let i = 0; i < steps; i++) {
        const prevFen = this.reformerUndoStack.pop();
        if (!prevFen) break;
        this.chess.load(prevFen, { skipValidation: true });
        undone++;
      }
      return undone;
    }

    if (this.mode === 'atomic') {
      let undone = 0;
      for (let i = 0; i < steps; i++) {
        const snap = this.atomicUndoStack.pop();
        if (!snap) break;
        this.chess.load(snap.fen, { skipValidation: true });
        this.atomicWinner = snap.winner;
        undone++;
      }
      return undone;
    }

    if (this.mode === 'chess960') {
      let undone = 0;
      for (let i = 0; i < steps; i++) {
        const snap = this.chess960UndoStack.pop();
        if (!snap) break;
        this.chess.load(snap.fen, { skipValidation: true });
        this.chess960State = { ...snap.state };
        undone++;
      }
      return undone;
    }

    if (this.mode === 'hungry-kings') {
      let undone = 0;
      for (let i = 0; i < steps; i++) {
        const snap = this.hungryUndoStack.pop();
        if (!snap) break;
        this.chess.load(snap.fen, { skipValidation: true });
        this.hungryState = {
          absorbed: {
            w: [...snap.state.absorbed.w],
            b: [...snap.state.absorbed.b],
          },
          winner: snap.state.winner,
        };
        undone++;
      }
      return undone;
    }

    if (this.mode === 'iron-fist') {
      let undone = 0;
      while (undone < steps) {
        const snap = this.ironFistUndoStack.pop();
        if (!snap) break;
        this.chess.load(snap.fen, { skipValidation: true });
        this.ironFistState = { ...snap.state };
        if (!snap.isSkip) {
          undone++;
        }
      }
      return undone;
    }

    if (this.mode === 'masked-setup') {
      let undone = 0;
      for (let i = 0; i < steps; i++) {
        const snap = this.maskedUndoStack.pop();
        if (!snap) break;
        this.chess.load(snap.fen, { skipValidation: true });
        this.maskedState = {
          phase: snap.state.phase,
          playerColor: snap.state.playerColor,
          unrevealedSquares: [...snap.state.unrevealedSquares],
        };
        undone++;
      }
      return undone;
    }

    let undone = 0;
    for (let i = 0; i < steps; i++) {
      if (this.chess.undo()) {
        const prevChecks = this.checksUndoStack.pop();
        if (prevChecks) this.checksDelivered = prevChecks;
        undone++;
      }
    }
    return undone;
  }

  public getCheckedKingSquare(): Square | null {
    if (this.mode === 'bishop-checkers') return null;
    if (this.mode === 'masked-setup' && this.maskedState.phase === 'setup') return null;
    if (this.mode === 'atomic') {
      if (this.atomicWinner) return null;
      const turn = this.chess.turn();
      if (!isAtomicInCheck(this.chess, turn)) return null;
      return findKingSquare(this.chess, turn);
    }
    if (this.mode === 'hungry-kings') {
      if (this.hungryState.winner) return null;
      const turn = this.chess.turn();
      if (!isHungryInCheck(this.chess, turn, this.hungryState)) return null;
      return findHungryKingSquare(this.chess, turn);
    }
    if (!this.chess.isCheck()) return null;
    const kings = this.chess.findPiece({ type: 'k', color: this.chess.turn() });
    const kingSq = kings[0] ?? null;
    if (
      this.mode === 'masked-setup' &&
      kingSq &&
      this.chess.turn() !== this.maskedState.playerColor &&
      this.maskedState.unrevealedSquares.includes(kingSq)
    ) {
      return null;
    }
    return kingSq;
  }

  public getGameOverInfo(): GameOverInfo | null {
    if (this.mode === 'masked-setup' && this.maskedState.phase === 'setup') {
      return null;
    }
    if (this.mode === 'bishop-checkers') {
      const counts = countBishopPieces(this.chess);
      if (counts.b === 0) {
        return {
          winner: 'w',
          title: 'White Wins!',
          reason: 'All black bishops and queens were captured',
        };
      }
      if (counts.w === 0) {
        return {
          winner: 'b',
          title: 'Black Wins!',
          reason: 'All white bishops and queens were captured',
        };
      }
      const nextMoves = getBishopLegalMoves(this.chess, this.bishopTurn, this.forcedMultiJumpSquare);
      if (nextMoves.length === 0) {
        const winner: Color = this.bishopTurn === 'w' ? 'b' : 'w';
        return {
          winner,
          title: winner === 'w' ? 'White Wins!' : 'Black Wins!',
          reason: 'Opponent has no legal moves left',
        };
      }
      return null;
    }

    if (this.mode === 'atomic') {
      if (this.atomicWinner) {
        return {
          winner: this.atomicWinner,
          title: this.atomicWinner === 'w' ? 'White Wins!' : 'Black Wins!',
          reason: 'Atomic explosion destroyed the enemy King',
        };
      }
      const turn = this.chess.turn();
      const legal = getAtomicLegalMoves(this.chess, turn);
      if (legal.length === 0) {
        if (isAtomicInCheck(this.chess, turn)) {
          const winner: Color = turn === 'w' ? 'b' : 'w';
          return {
            winner,
            title: winner === 'w' ? 'Checkmate! White Wins' : 'Checkmate! Black Wins',
            reason: 'Atomic checkmate on the board',
          };
        }
        return {
          winner: 'draw',
          title: 'Draw (Stalemate)',
          reason: 'Player has no legal moves remaining',
        };
      }
      return null;
    }

    if (this.mode === 'hungry-kings') {
      if (this.hungryState.winner) {
        return {
          winner: this.hungryState.winner,
          title: this.hungryState.winner === 'w' ? 'White Wins!' : 'Black Wins!',
          reason: 'Hungry King devoured the enemy King',
        };
      }
      const turn = this.chess.turn();
      const legal = getHungryLegalMoves(this.chess, turn, this.hungryState);
      if (legal.length === 0) {
        if (isHungryInCheck(this.chess, turn, this.hungryState)) {
          const winner: Color = turn === 'w' ? 'b' : 'w';
          return {
            winner,
            title: winner === 'w' ? 'Checkmate! White Wins' : 'Checkmate! Black Wins',
            reason: 'Hungry King checkmate on the board',
          };
        }
        return {
          winner: 'draw',
          title: 'Draw (Stalemate)',
          reason: 'Player has no legal moves remaining',
        };
      }
      return null;
    }

    if (this.mode === 'iron-fist') {
      if (this.ironFistState.mobilizationTurn) return null;
      const turn = this.chess.turn();
      const legal = getIronFistLegalMoves(this.chess, turn, this.ironFistState);
      if (legal.length === 0) {
        if (this.chess.isCheck()) {
          const winner: Color = turn === 'w' ? 'b' : 'w';
          return {
            winner,
            title: winner === 'w' ? 'Checkmate! White Wins' : 'Checkmate! Black Wins',
            reason: 'Iron Fist checkmate on the board',
          };
        }
        return {
          winner: 'draw',
          title: 'Draw (Stalemate)',
          reason: 'No legal moves remaining within Command Zone',
        };
      }
      if (this.chess.isThreefoldRepetition()) {
        return { winner: 'draw', title: 'Draw', reason: 'Threefold repetition' };
      }
      if (this.chess.isInsufficientMaterial()) {
        return { winner: 'draw', title: 'Draw', reason: 'Insufficient material to checkmate' };
      }
      if (this.chess.isDraw()) {
        return { winner: 'draw', title: 'Draw', reason: '50-move rule' };
      }
      return null;
    }

    if (this.mode === 'king-of-the-hill') {
      const whiteKings = this.chess.findPiece({ type: 'k', color: 'w' });
      const blackKings = this.chess.findPiece({ type: 'k', color: 'b' });
      if (whiteKings[0] && KOTH_CENTER_SQUARES.includes(whiteKings[0])) {
        return {
          winner: 'w',
          title: 'White Wins!',
          reason: 'King reached the center summit of the arena',
        };
      }
      if (blackKings[0] && KOTH_CENTER_SQUARES.includes(blackKings[0])) {
        return {
          winner: 'b',
          title: 'Black Wins!',
          reason: 'King reached the center summit of the arena',
        };
      }
    }

    if (this.mode === 'three-check') {
      if (this.checksDelivered.w >= 3) {
        return {
          winner: 'w',
          title: 'White Wins!',
          reason: 'Delivered 3 checks to the enemy King',
        };
      }
      if (this.checksDelivered.b >= 3) {
        return {
          winner: 'b',
          title: 'Black Wins!',
          reason: 'Delivered 3 checks to the enemy King',
        };
      }
    }

    if (this.chess.isCheckmate()) {
      const winner = this.chess.turn() === 'w' ? 'b' : 'w';
      return {
        winner,
        title: winner === 'w' ? 'Checkmate! White Wins' : 'Checkmate! Black Wins',
        reason: 'Classic checkmate on the board',
      };
    }

    if (this.chess.isStalemate()) {
      return {
        winner: 'draw',
        title: 'Draw (Stalemate)',
        reason: 'Player has no legal moves remaining',
      };
    }

    if (this.chess.isThreefoldRepetition()) {
      return {
        winner: 'draw',
        title: 'Draw',
        reason: 'Threefold repetition',
      };
    }

    if (this.chess.isInsufficientMaterial()) {
      return {
        winner: 'draw',
        title: 'Draw',
        reason: 'Insufficient material to checkmate',
      };
    }

    if (this.chess.isDraw()) {
      return {
        winner: 'draw',
        title: 'Draw',
        reason: '50-move rule',
      };
    }

    return null;
  }

  public getMaterialSummary(): {
    capturedByWhite: PieceSymbol[];
    capturedByBlack: PieceSymbol[];
    advantageWhite: number;
  } {
    if (this.mode === 'bishop-checkers') {
      const counts = countBishopPieces(this.chess);
      const lostBlack = Math.max(0, 12 - counts.b);
      const lostWhite = Math.max(0, 12 - counts.w);
      const capturedByWhite: PieceSymbol[] = Array.from({ length: lostBlack }, () => 'b');
      const capturedByBlack: PieceSymbol[] = Array.from({ length: lostWhite }, () => 'b');
      const whiteScore = (counts.w - counts.wQueens) * 3 + counts.wQueens * 9;
      const blackScore = (counts.b - counts.bQueens) * 3 + counts.bQueens * 9;
      return {
        capturedByWhite,
        capturedByBlack,
        advantageWhite: whiteScore - blackScore,
      };
    }

    const startCounts: Record<PieceSymbol, number> =
      this.mode === 'proletariat'
        ? { p: 15, n: 0, b: 0, r: 0, q: 0, k: 1 }
        : this.mode === 'mongolian'
          ? { p: 0, n: 10, b: 2, r: 2, q: 1, k: 1 }
          : { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
    const currentWhite: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
    const currentBlack: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

    const board = this.chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece) continue;
        if (piece.color === 'w') currentWhite[piece.type]++;
        else currentBlack[piece.type]++;
      }
    }

    const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
    const capturedByWhite: PieceSymbol[] = [];
    const capturedByBlack: PieceSymbol[] = [];
    let whiteMat = 0;
    let blackMat = 0;

    for (const t of order) {
      const val = Math.round(PIECE_VALUES[t] / 100);
      whiteMat += currentWhite[t] * val;
      blackMat += currentBlack[t] * val;

      const missingBlack = Math.max(0, startCounts[t] - currentBlack[t]);
      for (let i = 0; i < missingBlack; i++) capturedByWhite.push(t);

      const missingWhite = Math.max(0, startCounts[t] - currentWhite[t]);
      for (let i = 0; i < missingWhite; i++) capturedByBlack.push(t);
    }

    return {
      capturedByWhite,
      capturedByBlack,
      advantageWhite: whiteMat - blackMat,
    };
  }

  private evaluateBoard(): number {
    if (this.chess.isCheckmate()) {
      return this.chess.turn() === 'w' ? -99999 : 99999;
    }
    if (this.chess.isDraw()) return 0;

    let score = 0;
    const board = this.chess.board();

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        const base = PIECE_VALUES[cell.type];
        const pst = getPstValue(cell.type, cell.color, r, c);
        let bonus = 0;
        if (this.mode === 'king-of-the-hill' && cell.type === 'k') {
          const distCenter = Math.abs(r - 3.5) + Math.abs(c - 3.5);
          bonus = Math.round((7 - distCenter) * 45);
          const sq = `${FILES[c]}${8 - r}` as Square;
          if (KOTH_CENTER_SQUARES.includes(sq)) bonus += 9000;
        }
        const total = base + pst + bonus;
        score += cell.color === 'w' ? total : -total;
      }
    }

    if (this.mode === 'three-check') {
      score += (this.checksDelivered.w - this.checksDelivered.b) * 220;
    }

    return score;
  }

  private orderMoves(moves: Move[]): Move[] {
    return moves.sort((a, b) => {
      const scoreA =
        (a.isCapture() ? 10 * PIECE_VALUES[a.captured!] - PIECE_VALUES[a.piece] : 0) +
        (a.isPromotion() ? 800 : 0) +
        (a.san.includes('+') ? 90 : 0);
      const scoreB =
        (b.isCapture() ? 10 * PIECE_VALUES[b.captured!] - PIECE_VALUES[b.piece] : 0) +
        (b.isPromotion() ? 800 : 0) +
        (b.san.includes('+') ? 90 : 0);
      return scoreB - scoreA;
    });
  }

  private minimax(depth: number, alpha: number, beta: number, isMaximizing: boolean): number {
    if (depth === 0 || this.chess.isGameOver()) {
      return this.evaluateBoard();
    }

    const moves = this.orderMoves(this.getAllLegalMoves());
    if (moves.length === 0) return this.evaluateBoard();

    if (isMaximizing) {
      let maxEval = -Infinity;
      for (const move of moves) {
        this.chess.move(move);
        if (this.mode === 'three-check' && this.chess.isCheck()) {
          this.checksDelivered.w++;
        }
        const ev =
          this.mode === 'three-check' && this.checksDelivered.w >= 3
            ? 99999
            : this.minimax(depth - 1, alpha, beta, false);
        if (this.mode === 'three-check' && this.chess.isCheck()) {
          this.checksDelivered.w--;
        }
        this.chess.undo();
        if (ev > maxEval) maxEval = ev;
        if (ev > alpha) alpha = ev;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const move of moves) {
        this.chess.move(move);
        if (this.mode === 'three-check' && this.chess.isCheck()) {
          this.checksDelivered.b++;
        }
        const ev =
          this.mode === 'three-check' && this.checksDelivered.b >= 3
            ? -99999
            : this.minimax(depth - 1, alpha, beta, true);
        if (this.mode === 'three-check' && this.chess.isCheck()) {
          this.checksDelivered.b--;
        }
        this.chess.undo();
        if (ev < minEval) minEval = ev;
        if (ev < beta) beta = ev;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  public computeBestBotMove(
    depth: number,
    randomness: number,
  ): { from?: Square; to?: Square; promotion?: PieceSymbol; skipMobilization?: boolean } | null {
    if (this.mode === 'bishop-checkers') {
      const bestB = computeBestBishopMove(
        this.chess,
        this.bishopTurn,
        this.forcedMultiJumpSquare,
        depth,
        randomness,
      );
      return bestB ? { from: bestB.from, to: bestB.to } : null;
    }

    if (this.mode === 'atomic') {
      const bestA = computeBestAtomicMove(this.chess, this.chess.turn(), depth, randomness);
      return bestA ? { from: bestA.from, to: bestA.to, promotion: bestA.promotion } : null;
    }

    if (this.mode === 'hungry-kings') {
      const bestH = computeBestHungryMove(
        this.chess,
        this.chess.turn(),
        this.hungryState,
        depth,
        randomness,
      );
      return bestH ? { from: bestH.from, to: bestH.to, promotion: bestH.promotion } : null;
    }

    if (this.mode === 'iron-fist') {
      return computeBestIronFistMove(
        this.chess,
        this.chess.turn(),
        this.ironFistState,
        depth,
        randomness,
      );
    }

    if (this.mode === 'masked-setup') {
      return computeBestMaskedSetupMove(this.chess, this.maskedState, depth, randomness);
    }

    if (this.mode === 'reformer') {
      return computeBestReformerMove(this.chess, depth, randomness);
    }

    const moves = this.orderMoves(this.getAllLegalMoves());
    if (moves.length === 0) return null;

    if (randomness > 0 && Math.random() < randomness) {
      const pool = moves.slice(0, Math.min(moves.length, 6));
      const picked = pool[Math.floor(Math.random() * pool.length)];
      return { from: picked.from, to: picked.to, promotion: picked.promotion };
    }

    const isMaximizing = this.chess.turn() === 'w';
    let bestMove = moves[0];
    let bestScore = isMaximizing ? -Infinity : Infinity;
    const snapshotFen = this.chess.fen();

    for (const move of moves) {
      if (
        this.mode === 'king-of-the-hill' &&
        move.piece === 'k' &&
        KOTH_CENTER_SQUARES.includes(move.to)
      ) {
        return { from: move.from, to: move.to, promotion: move.promotion };
      }

      this.chess.move(move);
      const gaveCheck = this.chess.isCheck();
      if (this.mode === 'three-check' && gaveCheck) {
        this.checksDelivered[move.color]++;
        if (this.checksDelivered[move.color] >= 3) {
          this.checksDelivered[move.color]--;
          this.chess.undo();
          return { from: move.from, to: move.to, promotion: move.promotion };
        }
      }

      const score = this.minimax(Math.max(0, depth - 1), -Infinity, Infinity, !isMaximizing);

      if (this.mode === 'three-check' && gaveCheck) {
        this.checksDelivered[move.color]--;
      }
      this.chess.undo();

      const jitter = randomness > 0 ? (Math.random() - 0.5) * randomness * 120 : 0;
      const adjusted = score + jitter;

      if (isMaximizing) {
        if (adjusted > bestScore) {
          bestScore = adjusted;
          bestMove = move;
        }
      } else {
        if (adjusted < bestScore) {
          bestScore = adjusted;
          bestMove = move;
        }
      }
    }

    if (this.chess.fen() !== snapshotFen) {
      this.chess.load(snapshotFen, { skipValidation: true });
    }

    return { from: bestMove.from, to: bestMove.to, promotion: bestMove.promotion };
  }
}
