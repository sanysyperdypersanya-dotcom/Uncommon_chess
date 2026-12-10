import type { Color, PieceSymbol, Square } from 'chess.js';

export type GameModeId =
  | 'classic-ai'
  | 'blitz'
  | 'local-pvp'
  | 'chess960'
  | 'king-of-the-hill'
  | 'atomic'
  | 'three-check'
  | 'puzzles'
  | 'bishop-checkers'
  | 'chess-4d'
  | 'proletariat'
  | 'mongolian'
  | 'hungry-kings'
  | 'iron-fist'
  | 'masked-setup'
  | 'reformer'
  | 'three-player'
  | 'four-player';

export type ModeRarity = 'Common' | 'Uncommon';

export type BoardThemeId =
  | 'walnut'
  | 'emerald'
  | 'obsidian'
  | 'frost'
  | 'antique-marble'
  | 'crimson-velvet'
  | 'sapphire-ocean'
  | 'amethyst-royal'
  | 'sakura-wood'
  | 'cyber-neon';

export type BattleVfxStyleId = 'solar-clash' | 'crimson-fury' | 'arcane-emerald' | 'lightning-cyan';

export type CameraPresetId = 'classic-3d' | 'dynamic-battle' | 'top-down' | 'cinematic-low';

export type PieceAnimationStyleId = 'classic' | 'heroic-leap' | 'lightning-dash' | 'meteor-slam';

export type ArenaBackgroundId = 'studio' | 'antiquity' | 'royal-hall' | 'cosmic';

export interface PieceAnimationOption {
  id: PieceAnimationStyleId;
  name: string;
  description: string;
}

export interface ArenaBackgroundOption {
  id: ArenaBackgroundId;
  name: string;
  description: string;
  cssBackdrop: string;
  accentHex: string;
}

export type TimeControlId = '1+0' | '3+2' | '5+0' | '10+0' | 'unlimited';

export interface TimeControlOption {
  id: TimeControlId;
  label: string;
  initialSeconds: number;
  incrementSeconds: number;
  category: string;
}

export interface BotProfile {
  id: string;
  name: string;
  rating: number;
  depth: number;
  randomness: number; // 0 = optimal, higher = more human mistakes
  title: string;
  description: string;
  avatarBg: string;
  accentHex: string;
}

export interface GameModeMeta {
  id: GameModeId;
  rarity: ModeRarity;
  name: string;
  shortDesc: string;
  rulesSummary: string;
  category: 'Standard' | 'Speed' | 'Battle Modes' | 'Training' | 'Hybrid Games';
  defaultTimeControl: TimeControlId;
}

export interface BoardThemeConfig {
  id: BoardThemeId;
  name: string;
  lightSquare: string;
  darkSquare: string;
  frameColor: string;
  whitePieceColor: string;
  whiteAccentColor: string;
  blackPieceColor: string;
  blackAccentColor: string;
  arenaBg: string;
  fogColor: string;
  previewSwatches: [string, string, string];
  pattern?: 'grain' | 'marble' | 'circuit' | 'linen';
}

export interface BattleVfxConfig {
  id: BattleVfxStyleId;
  name: string;
  primaryColor: number;
  secondaryColor: number;
  cssAccent: string;
}

export interface BattleMoveEvent {
  id: number;
  from: Square;
  to: Square;
  piece: PieceSymbol;
  color: Color;
  san: string;
  captured?: PieceSymbol;
  capturedColor?: Color;
  capturedSquare?: Square;
  isCheck: boolean;
  isCheckmate: boolean;
  isCastle: boolean;
  castleRookFrom?: Square;
  castleRookTo?: Square;
  isPromotion: boolean;
  promotionPiece?: PieceSymbol;
  isEnPassant: boolean;
  enPassantSquare?: Square;
  atomicExplodedSquares?: Square[];
  kothVictory?: boolean;
  threeCheckVictory?: boolean;
  multiJumpContinues?: boolean;
  mobilizationContinues?: boolean;
  evolvedFrom?: PieceSymbol;
  evolvedTo?: PieceSymbol;
}

export interface MoveHistoryEntry {
  moveNumber: number;
  white?: {
    ply?: number;
    san: string;
    fen: string;
    isCapture: boolean;
    isCheck: boolean;
  };
  black?: {
    ply?: number;
    san: string;
    fen: string;
    isCapture: boolean;
    isCheck: boolean;
  };
}

export interface HistoryPlySnapshot {
  ply: number;
  fen: string;
  lastMove: BattleMoveEvent | null;
  checkedKingSquare: Square | null;
  defeatedKingSquare: Square | null;
  snapshot4d?: Board4DSnapshot;
  snapshotMulti?: BoardMultiSnapshot;
  unrevealedSquares?: Square[];
}

export interface PuzzleItem {
  id: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  theme: string;
  fen: string;
  solutionSan: string[]; // Sequence of expected player & opponent SAN moves (player moves at even indices 0, 2, ...)
  hint: string;
}

export interface MatchRecord {
  id: string;
  timestamp: number;
  modeId: GameModeId;
  modeName: string;
  opponentName: string;
  result: 'win' | 'loss' | 'draw';
  reason: string;
  movesCount: number;
  capturesCount: number;
  playerColor: Color;
}

export interface GameOverInfo {
  winner: Color | 'draw';
  title: string;
  reason: string;
}

export type Square4DKey = string; // e.g. 'c1z0w0'

export interface Coord4D {
  x: number; // 0..4 (a..e)
  y: number; // 0..4 (1..5)
  z: number; // 0..1 (Z0..Z1)
  w: number; // 0..1 (W0..W1)
}

export interface Piece4D {
  type: PieceSymbol;
  color: Color;
}

export interface MoveEvent4D {
  id: number;
  from: Square4DKey;
  to: Square4DKey;
  fromCoord: Coord4D;
  toCoord: Coord4D;
  piece: PieceSymbol;
  color: Color;
  san: string;
  captured?: PieceSymbol;
  capturedColor?: Color;
  isCheck: boolean;
  isCheckmate: boolean;
  isPromotion: boolean;
  promotionPiece?: PieceSymbol;
}

export interface Board4DSnapshot {
  pieces: Array<{ key: Square4DKey; coord: Coord4D; type: PieceSymbol; color: Color }>;
  turn: Color;
  checkedKingSquare: Square4DKey | null;
  defeatedKingSquare: Square4DKey | null;
  lastMove: MoveEvent4D | null;
}

export type MultiPlayerSeatColor = 'w' | 'r' | 'b' | 'u' | 'y' | 'g';

export interface MultiPlayerSeatInfo {
  color: MultiPlayerSeatColor;
  label: string;
  hex: string;
  alive: boolean;
  isHuman: boolean;
  points: number;
  capturedTypes: PieceSymbol[];
}

export interface MultiPlayerPieceState {
  cellId: string;
  type: PieceSymbol;
  color: MultiPlayerSeatColor;
}

export interface MultiPlayerMoveEvent {
  id: number;
  from: string;
  to: string;
  piece: PieceSymbol;
  color: MultiPlayerSeatColor;
  san: string;
  captured?: PieceSymbol;
  capturedColor?: MultiPlayerSeatColor;
  isCheck: boolean;
  eliminatedColor?: MultiPlayerSeatColor;
  isPromotion: boolean;
  promotionPiece?: PieceSymbol;
  castleRookFrom?: string;
  castleRookTo?: string;
}

export interface BoardMultiSnapshot {
  variant: 'three-player' | 'four-player';
  turnColor: MultiPlayerSeatColor;
  seats: MultiPlayerSeatInfo[];
  pieces: MultiPlayerPieceState[];
  checkedKingCells: string[];
  lastMove: MultiPlayerMoveEvent | null;
}
