import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface Chess960State {
  kingFile: number; // 1..6
  queensideRookFile: number;
  kingsideRookFile: number;
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface Chess960CastleMove {
  from: Square;
  to: Square; // either g1/c1 OR the rook square itself (clicking rook to castle like Chess.com!)
  kingDest: Square;
  rookFrom: Square;
  rookDest: Square;
  side: 'K' | 'Q';
}

export function generateChess960Setup(): { fen: string; state: Chess960State } {
  const backRank: (PieceSymbol | null)[] = Array(8).fill(null);

  const evenCols = [0, 2, 4, 6];
  const oddCols = [1, 3, 5, 7];
  backRank[evenCols[Math.floor(Math.random() * evenCols.length)]] = 'b';
  backRank[oddCols[Math.floor(Math.random() * oddCols.length)]] = 'b';

  const getEmpty = () => backRank.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);

  const emptyQ = getEmpty();
  backRank[emptyQ[Math.floor(Math.random() * emptyQ.length)]] = 'q';

  for (let n = 0; n < 2; n++) {
    const emptyN = getEmpty();
    backRank[emptyN[Math.floor(Math.random() * emptyN.length)]] = 'n';
  }

  const remaining = getEmpty();
  const qRookFile = remaining[0];
  const kingFile = remaining[1];
  const kRookFile = remaining[2];
  backRank[qRookFile] = 'r';
  backRank[kingFile] = 'k';
  backRank[kRookFile] = 'r';

  const blackRankStr = backRank.join('');
  const whiteRankStr = blackRankStr.toUpperCase();
  // Keep '-' in chess.js standard castling field so chess.js doesn't enforce standard e1/h1/a1 rules;
  // we handle Chess960 castling cleanly via Chess960State!
  const fen = `${blackRankStr}/pppppppp/8/8/8/8/PPPPPPPP/${whiteRankStr} w - - 0 1`;

  return {
    fen,
    state: {
      kingFile,
      queensideRookFile: qRookFile,
      kingsideRookFile: kRookFile,
      wK: true,
      wQ: true,
      bK: true,
      bQ: true,
    },
  };
}

export function getChess960CastleMoves(
  chess: Chess,
  color: Color,
  state: Chess960State,
): Chess960CastleMove[] {
  const rank = color === 'w' ? '1' : '8';
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const kingSq = `${FILES[state.kingFile]}${rank}` as Square;
  const kingPiece = chess.get(kingSq);
  if (!kingPiece || kingPiece.type !== 'k' || kingPiece.color !== color) return [];
  if (chess.isCheck()) return [];

  const result: Chess960CastleMove[] = [];

  const trySide = (side: 'K' | 'Q', hasRight: boolean, rookFile: number, kingDestFile: number, rookDestFile: number) => {
    if (!hasRight) return;
    const rookSq = `${FILES[rookFile]}${rank}` as Square;
    const rookPiece = chess.get(rookSq);
    if (!rookPiece || rookPiece.type !== 'r' || rookPiece.color !== color) return;

    // 1. All squares between kingFile..kingDestFile and rookFile..rookDestFile (excluding kingSq & rookSq) must be empty
    const minF = Math.min(state.kingFile, kingDestFile, rookFile, rookDestFile);
    const maxF = Math.max(state.kingFile, kingDestFile, rookFile, rookDestFile);
    for (let f = minF; f <= maxF; f++) {
      const sq = `${FILES[f]}${rank}` as Square;
      if (sq === kingSq || sq === rookSq) continue;
      if (chess.get(sq)) return;
    }

    // 2. King path squares from kingFile..kingDestFile must not be attacked
    const kMin = Math.min(state.kingFile, kingDestFile);
    const kMax = Math.max(state.kingFile, kingDestFile);
    for (let f = kMin; f <= kMax; f++) {
      const sq = `${FILES[f]}${rank}` as Square;
      if (chess.isAttacked(sq, enemy)) return;
    }

    const kingDest = `${FILES[kingDestFile]}${rank}` as Square;
    const rookDest = `${FILES[rookDestFile]}${rank}` as Square;

    // Allow clicking kingDest (standard) AND clicking rookSq (Chess.com style!) when they differ
    result.push({
      from: kingSq,
      to: kingDest,
      kingDest,
      rookFrom: rookSq,
      rookDest,
      side,
    });
    if (rookSq !== kingDest) {
      result.push({
        from: kingSq,
        to: rookSq,
        kingDest,
        rookFrom: rookSq,
        rookDest,
        side,
      });
    }
  };

  trySide('K', color === 'w' ? state.wK : state.bK, state.kingsideRookFile, 6, 5);
  trySide('Q', color === 'w' ? state.wQ : state.bQ, state.queensideRookFile, 2, 3);

  return result;
}

export function applyChess960Castle(
  chess: Chess,
  castleMove: Chess960CastleMove,
  color: Color,
): void {
  chess.remove(castleMove.from);
  chess.remove(castleMove.rookFrom);
  chess.put({ type: 'k', color }, castleMove.kingDest);
  chess.put({ type: 'r', color }, castleMove.rookDest);

  const parts = chess.fen().split(' ');
  parts[1] = color === 'w' ? 'b' : 'w';
  parts[3] = '-';
  const half = parseInt(parts[4] || '0', 10) || 0;
  parts[4] = String(half + 1);
  if (color === 'b') {
    const full = parseInt(parts[5] || '1', 10) || 1;
    parts[5] = String(full + 1);
  }
  chess.load(parts.join(' '), { skipValidation: true });
}
