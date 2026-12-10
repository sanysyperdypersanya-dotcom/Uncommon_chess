import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { Camera, Check, ChevronLeft, ChevronRight, EyeOff, FlipVertical, Maximize2, Minimize2, RotateCcw, Shuffle, TrendingUp } from 'lucide-react';
import { ChessVariantEngine } from './engine/chessVariantEngine';
import { Chess4DEngine } from './engine/chess4d';
import { MultiPlayerChessEngine } from './engine/multiPlayerChess';
import type { MaskedSetupPhase } from './engine/maskedSetup';
import { hasReformerKingCrossedEquator } from './engine/reformer';
import {
  BATTLE_VFX_STYLES,
  BOARD_THEMES,
  BOT_PROFILES,
  GAME_MODES,
  PUZZLES,
  TIME_CONTROLS,
} from './data/puzzlesAndModes';
import { ChessArena3D } from './three/ChessArena3D';
import { ChessArena4D3D } from './three/ChessArena4D3D';
import { ChessArenaMulti3D } from './three/ChessArenaMulti3D';
import { ChessBoard2D } from './components/ChessBoard2D';
import { ChessBoard4D2D } from './components/ChessBoard4D2D';
import { ChessBoardMulti2D } from './components/ChessBoardMulti2D';
import { LeftSidebar, type NavSection } from './components/LeftSidebar';
import { PlayerBar } from './components/PlayerBar';
import { MatchSidebar, type SidebarTab } from './components/MatchSidebar';
import { PuzzlesPanel } from './components/PuzzlesPanel';
import { VariantsCatalogView } from './components/VariantsCatalogView';
import { HistoryStatsView } from './components/HistoryStatsView';
import { PromotionModal } from './components/PromotionModal';
import { GameOverModal } from './components/GameOverModal';
import { soundEngine } from './utils/soundEngine';
import type {
  ArenaBackgroundId,
  BattleMoveEvent,
  BattleVfxStyleId,
  Board4DSnapshot,
  BoardMultiSnapshot,
  BoardThemeId,
  CameraPresetId,
  GameModeId,
  GameOverInfo,
  HistoryPlySnapshot,
  MatchRecord,
  MoveHistoryEntry,
  MultiPlayerSeatColor,
  PieceAnimationStyleId,
  PuzzleItem,
  Square4DKey,
  TimeControlId,
} from './types/chess';

const STORAGE_HISTORY_KEY = 'shaharena_match_history_v1';
const STORAGE_SOLVED_PUZZLES_KEY = 'shaharena_solved_puzzles_v1';

function loadMatchHistory(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as MatchRecord[]) : [];
  } catch {
    return [];
  }
}

function loadSolvedPuzzles(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_SOLVED_PUZZLES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const engineRef = useRef<ChessVariantEngine>(new ChessVariantEngine('classic-ai'));
  const engine4dRef = useRef<Chess4DEngine>(new Chess4DEngine());
  const engineMultiRef = useRef<MultiPlayerChessEngine>(new MultiPlayerChessEngine('three-player'));
  const botTimerRef = useRef<number | null>(null);
  const puzzleReplyTimerRef = useRef<number | null>(null);
  const replayTimerRef = useRef<number | null>(null);

  // Navigation & layout state
  const [navSection, setNavSection] = useState<NavSection>('play');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('setup');
  const [isBoardFullscreen, setIsBoardFullscreen] = useState(false);
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Match setup state
  const [activeMode, setActiveMode] = useState<GameModeId>('classic-ai');
  const [setupMode, setSetupMode] = useState<GameModeId>('classic-ai');
  const [selectedBotId, setSelectedBotId] = useState<string>('tactician');
  const [timeControlId, setTimeControlId] = useState<TimeControlId>('10+0');
  const [playerColorChoice, setPlayerColorChoice] = useState<Color | 'random'>('w');
  const [playerColor, setPlayerColor] = useState<Color>('w');

  // 2D / 3D Visuals & Camera state
  const [boardViewMode, setBoardViewMode] = useState<'2d' | '3d'>('3d');
  const [boardThemeId, setBoardThemeId] = useState<BoardThemeId>('emerald');
  const [vfxStyleId, setVfxStyleId] = useState<BattleVfxStyleId>('solar-clash');
  const [pieceAnimStyle, setPieceAnimStyle] = useState<PieceAnimationStyleId>('classic');
  const [arenaBgId, setArenaBgId] = useState<ArenaBackgroundId>('antiquity');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('classic-3d');
  const [battleCamEnabled, setBattleCamEnabled] = useState(false);
  const [autoFlipPvp, setAutoFlipPvp] = useState(false);
  const [flipped, setFlipped] = useState(false);

  // Live game state mirrored from engine
  const [fen, setFen] = useState<string>(() => engineRef.current.getFen());
  const [turn, setTurn] = useState<Color>('w');
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<{ to: Square; isCapture: boolean }[]>([]);
  const [lastMove, setLastMove] = useState<BattleMoveEvent | null>(null);
  const [movesHistory, setMovesHistory] = useState<MoveHistoryEntry[]>([]);
  const [capturesCount, setCapturesCount] = useState(0);
  const [halfMovePlies, setHalfMovePlies] = useState(0);
  const [checksDelivered, setChecksDelivered] = useState<{ w: number; b: number }>({ w: 0, b: 0 });
  const [hungryAbilities, setHungryAbilities] = useState<{ w: PieceSymbol[]; b: PieceSymbol[] }>({
    w: [],
    b: [],
  });
  const [ironFistMobilizationTurn, setIronFistMobilizationTurn] = useState<Color | null>(null);
  const [maskedPhase, setMaskedPhase] = useState<MaskedSetupPhase | null>(null);
  const [unrevealedSquares, setUnrevealedSquares] = useState<Square[]>([]);
  const [checkedKingSquare, setCheckedKingSquare] = useState<Square | null>(null);
  const [defeatedKingSquare, setDefeatedKingSquare] = useState<Square | null>(null);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [gameOver, setGameOver] = useState<GameOverInfo | null>(null);
  const [showGameOverModal, setShowGameOverModal] = useState(false);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square; color: Color } | null>(null);
  const [plySnapshots, setPlySnapshots] = useState<HistoryPlySnapshot[]>(() => [
    {
      ply: 0,
      fen: engineRef.current.getFen(),
      lastMove: null,
      checkedKingSquare: null,
      defeatedKingSquare: null,
    },
  ]);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [animateBoardMove, setAnimateBoardMove] = useState<boolean>(true);

  // Live 4D Chess state
  const [snapshot4d, setSnapshot4d] = useState<Board4DSnapshot>(() => engine4dRef.current.getSnapshot());
  const [selectedSquare4d, setSelectedSquare4d] = useState<Square4DKey | null>(null);
  const [legalTargets4d, setLegalTargets4d] = useState<{ to: Square4DKey; isCapture: boolean }[]>([]);
  const [pendingPromotion4d, setPendingPromotion4d] = useState<{
    from: Square4DKey;
    to: Square4DKey;
    color: Color;
  } | null>(null);

  // Live 3-Player & 4-Player Chess state
  const [multiAllHuman, setMultiAllHuman] = useState<boolean>(false);
  const [snapshotMulti, setSnapshotMulti] = useState<BoardMultiSnapshot>(() =>
    engineMultiRef.current.getSnapshot(),
  );
  const [selectedCellMulti, setSelectedCellMulti] = useState<string | null>(null);
  const [legalTargetsMulti, setLegalTargetsMulti] = useState<{ to: string; isCapture: boolean }[]>([]);
  const [pendingPromotionMulti, setPendingPromotionMulti] = useState<{
    from: string;
    to: string;
    color: MultiPlayerSeatColor;
  } | null>(null);

  // Clocks
  const [whiteTime, setWhiteTime] = useState<number | null>(600);
  const [blackTime, setBlackTime] = useState<number | null>(600);

  // Puzzles state
  const [currentPuzzle, setCurrentPuzzle] = useState<PuzzleItem>(PUZZLES[0]);
  const [puzzleStepIndex, setPuzzleStepIndex] = useState(0);
  const [puzzleStatus, setPuzzleStatus] = useState<'solving' | 'wrong' | 'solved'>('solving');
  const [solvedPuzzleIds, setSolvedPuzzleIds] = useState<string[]>(loadSolvedPuzzles);
  const [puzzleStreak, setPuzzleStreak] = useState(0);

  // Persistent History
  const [matchHistory, setMatchHistory] = useState<MatchRecord[]>(loadMatchHistory);

  const activeBot = useMemo(
    () => BOT_PROFILES.find((b) => b.id === selectedBotId) ?? BOT_PROFILES[1],
    [selectedBotId],
  );
  const activeTheme = useMemo(
    () => BOARD_THEMES.find((t) => t.id === boardThemeId) ?? BOARD_THEMES[0],
    [boardThemeId],
  );
  const activeVfx = useMemo(
    () => BATTLE_VFX_STYLES.find((v) => v.id === vfxStyleId) ?? BATTLE_VFX_STYLES[0],
    [vfxStyleId],
  );
  const activeTimeControl = useMemo(
    () => TIME_CONTROLS.find((t) => t.id === timeControlId) ?? TIME_CONTROLS[3],
    [timeControlId],
  );
  const activeModeMeta = useMemo(
    () => GAME_MODES.find((m) => m.id === activeMode) ?? GAME_MODES[0],
    [activeMode],
  );

  const clearPendingTimers = useCallback(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (puzzleReplyTimerRef.current !== null) {
      window.clearTimeout(puzzleReplyTimerRef.current);
      puzzleReplyTimerRef.current = null;
    }
    if (replayTimerRef.current !== null) {
      window.clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearPendingTimers, [clearPendingTimers]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsBoardFullscreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isBoardFullscreen) {
        setIsBoardFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isBoardFullscreen]);

  const handleToggleFullscreen = useCallback(() => {
    if (isBoardFullscreen) {
      setIsBoardFullscreen(false);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } else {
      if (navSection !== 'play' && navSection !== 'puzzles') {
        setNavSection('play');
      }
      setIsBoardFullscreen(true);
      window.requestAnimationFrame(() => {
        boardContainerRef.current?.requestFullscreen?.().catch(() => {
          // Fallback to fixed full-viewport board overlay when iframe blocks native Fullscreen API
        });
      });
    }
  }, [isBoardFullscreen, navSection]);

  const recordFinishedMatch = useCallback(
    (info: GameOverInfo, totalMoves: number, totalCaptures: number, modeId: GameModeId, pColor: Color) => {
      if (modeId === 'puzzles') return;
      const modeName = GAME_MODES.find((m) => m.id === modeId)?.name ?? 'Classic';
      const opponentName = modeId === 'local-pvp' ? 'Player 2' : activeBot.name;
      const result: MatchRecord['result'] =
        info.winner === 'draw' ? 'draw' : info.winner === pColor ? 'win' : 'loss';

      const newRec: MatchRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        modeId,
        modeName,
        opponentName,
        result,
        reason: info.reason,
        movesCount: totalMoves,
        capturesCount: totalCaptures,
        playerColor: pColor,
      };

      setMatchHistory((prev) => {
        const updated = [newRec, ...prev].slice(0, 40);
        try {
          localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(updated));
        } catch {
          // ignore storage quota
        }
        return updated;
      });
    },
    [activeBot.name],
  );

  const startNewGame = useCallback(
    (overrideMode?: GameModeId, overrideTc?: TimeControlId) => {
      clearPendingTimers();
      const targetMode = overrideMode ?? setupMode;
      const targetTcId = overrideTc ?? timeControlId;
      const tc = TIME_CONTROLS.find((t) => t.id === targetTcId) ?? TIME_CONTROLS[3];

      const resolvedColor: Color =
        targetMode === 'local-pvp' ||
        targetMode === 'puzzles' ||
        targetMode === 'three-player' ||
        targetMode === 'four-player'
          ? 'w'
          : playerColorChoice === 'random'
            ? Math.random() < 0.5
              ? 'w'
              : 'b'
            : playerColorChoice;

      if (targetMode === 'three-player' || targetMode === 'four-player') {
        engineMultiRef.current.reset(targetMode, multiAllHuman);
        const initMulti = engineMultiRef.current.getSnapshot();
        setSnapshotMulti(initMulti);
        setSelectedCellMulti(null);
        setLegalTargetsMulti([]);
        setPendingPromotionMulti(null);
        setPlySnapshots([
          {
            ply: 0,
            fen: targetMode,
            lastMove: null,
            checkedKingSquare: null,
            defeatedKingSquare: null,
            snapshotMulti: initMulti,
          },
        ]);
      } else if (targetMode === 'chess-4d') {
        engine4dRef.current.reset();
        const init4d = engine4dRef.current.getSnapshot();
        setSnapshot4d(init4d);
        setSelectedSquare4d(null);
        setLegalTargets4d([]);
        setPendingPromotion4d(null);
        setPlySnapshots([
          {
            ply: 0,
            fen: '4d',
            lastMove: null,
            checkedKingSquare: null,
            defeatedKingSquare: null,
            snapshot4d: init4d,
          },
        ]);
      } else {
        engineRef.current.reset(targetMode, undefined, resolvedColor);
        const initUnrevealed = engineRef.current.getMaskedUnrevealedSquares();
        setPlySnapshots([
          {
            ply: 0,
            fen: engineRef.current.getFen(),
            lastMove: null,
            checkedKingSquare: null,
            defeatedKingSquare: null,
            unrevealedSquares: initUnrevealed,
          },
        ]);
      }
      setActiveMode(targetMode);
      setSetupMode(targetMode);
      setPlayerColor(resolvedColor);
      setFlipped(resolvedColor === 'b');
      setFen(engineRef.current.getFen());
      setTurn('w');
      setSelectedSquare(null);
      setLegalTargets([]);
      setLastMove(null);
      setMovesHistory([]);
      setReviewPly(null);
      setAnimateBoardMove(false);
      setCapturesCount(0);
      setHalfMovePlies(0);
      setChecksDelivered({ w: 0, b: 0 });
      setHungryAbilities({ w: [], b: [] });
      setIronFistMobilizationTurn(null);
      setMaskedPhase(engineRef.current.getMaskedSetupPhase());
      setUnrevealedSquares(engineRef.current.getMaskedUnrevealedSquares());
      setCheckedKingSquare(null);
      setDefeatedKingSquare(null);
      setIsBotThinking(false);
      setGameOver(null);
      setShowGameOverModal(false);
      setPendingPromotion(null);

      if (
        tc.initialSeconds > 0 &&
        targetMode !== 'puzzles' &&
        targetMode !== 'three-player' &&
        targetMode !== 'four-player'
      ) {
        setWhiteTime(tc.initialSeconds);
        setBlackTime(tc.initialSeconds);
      } else {
        setWhiteTime(null);
        setBlackTime(null);
      }
      setSidebarTab('moves');
    },
    [clearPendingTimers, multiAllHuman, playerColorChoice, setupMode, timeControlId],
  );

  const loadPuzzle = useCallback(
    (puzzle: PuzzleItem) => {
      clearPendingTimers();
      engineRef.current.reset('puzzles', puzzle.fen);
      const initFen = engineRef.current.getFen();
      const initCheckSq = engineRef.current.getCheckedKingSquare();
      setActiveMode('puzzles');
      setCurrentPuzzle(puzzle);
      setPuzzleStepIndex(0);
      setPuzzleStatus('solving');
      setPlayerColor('w');
      setFlipped(false);
      setFen(initFen);
      setTurn(engineRef.current.getTurn());
      setSelectedSquare(null);
      setLegalTargets([]);
      setLastMove(null);
      setMovesHistory([]);
      setReviewPly(null);
      setAnimateBoardMove(false);
      setPlySnapshots([
        {
          ply: 0,
          fen: initFen,
          lastMove: null,
          checkedKingSquare: initCheckSq,
          defeatedKingSquare: null,
        },
      ]);
      setCapturesCount(0);
      setHalfMovePlies(0);
      setChecksDelivered({ w: 0, b: 0 });
      setHungryAbilities({ w: [], b: [] });
      setIronFistMobilizationTurn(null);
      setMaskedPhase(null);
      setUnrevealedSquares([]);
      setCheckedKingSquare(initCheckSq);
      setDefeatedKingSquare(null);
      setIsBotThinking(false);
      setGameOver(null);
      setShowGameOverModal(false);
      setWhiteTime(null);
      setBlackTime(null);
    },
    [clearPendingTimers],
  );

  const executeMoveOnEngine = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol) => {
      const engine = engineRef.current;
      const moveEvt = engine.makeMove(from, to, promotion);
      if (!moveEvt) return null;

      // Play procedural Web Audio SFX
      if (moveEvt.atomicExplodedSquares && moveEvt.atomicExplodedSquares.length > 0) {
        soundEngine.playAtomicExplosion();
      } else if (moveEvt.captured) {
        soundEngine.playCapture();
      } else if (moveEvt.isCastle) {
        soundEngine.playCastle();
      } else {
        soundEngine.playMove();
      }

      if (moveEvt.isCheck && !moveEvt.isCheckmate) {
        window.setTimeout(() => soundEngine.playCheck(), 90);
      }

      const nextFen = engine.getFen();
      const nextTurn = engine.getTurn();
      const newHalfPlies = halfMovePlies + 1;
      const newCaptures = capturesCount + (moveEvt.captured ? 1 : 0);
      const nextCheckedKingSq = engine.getCheckedKingSquare();

      let nextDefeatedKingSq: Square | null = null;
      if (moveEvt.isCheckmate) {
        const loserColor: Color = moveEvt.color === 'w' ? 'b' : 'w';
        const loserKings = engine.chess.findPiece({ type: 'k', color: loserColor });
        if (loserKings[0]) nextDefeatedKingSq = loserKings[0];
      }

      if (reviewPly === null) {
        setAnimateBoardMove(true);
      }
      setFen(nextFen);
      setTurn(nextTurn);
      setLastMove(moveEvt);
      if (moveEvt.multiJumpContinues && (activeMode === 'local-pvp' || nextTurn === playerColor)) {
        setSelectedSquare(moveEvt.to);
        setLegalTargets(engine.getLegalTargetsForSquare(moveEvt.to));
      } else {
        setSelectedSquare(null);
        setLegalTargets([]);
      }
      setHalfMovePlies(newHalfPlies);
      setCapturesCount(newCaptures);
      const nextUnrevealed = engine.getMaskedUnrevealedSquares();
      setChecksDelivered({ ...engine.checksDelivered });
      setHungryAbilities(engine.getHungryAbilities());
      setIronFistMobilizationTurn(engine.getIronFistMobilizationTurn());
      setMaskedPhase(engine.getMaskedSetupPhase());
      setUnrevealedSquares(nextUnrevealed);
      setCheckedKingSquare(nextCheckedKingSq);
      setPlySnapshots((prev) => [
        ...prev,
        {
          ply: prev.length,
          fen: nextFen,
          lastMove: moveEvt,
          checkedKingSquare: nextCheckedKingSq,
          defeatedKingSquare: nextDefeatedKingSq,
          unrevealedSquares: nextUnrevealed,
        },
      ]);

      // Append SAN to tabular history
      setMovesHistory((prev) => {
        const copy = [...prev];
        if (moveEvt.color === 'w') {
          copy.push({
            moveNumber: copy.length + 1,
            white: {
              ply: newHalfPlies,
              san: moveEvt.san,
              fen: nextFen,
              isCapture: Boolean(moveEvt.captured),
              isCheck: moveEvt.isCheck,
            },
          });
        } else {
          if (copy.length === 0 || copy[copy.length - 1].black) {
            copy.push({
              moveNumber: copy.length + 1,
              black: {
                ply: newHalfPlies,
                san: moveEvt.san,
                fen: nextFen,
                isCapture: Boolean(moveEvt.captured),
                isCheck: moveEvt.isCheck,
              },
            });
          } else {
            const last = { ...copy[copy.length - 1] };
            last.black = {
              ply: newHalfPlies,
              san: moveEvt.san,
              fen: nextFen,
              isCapture: Boolean(moveEvt.captured),
              isCheck: moveEvt.isCheck,
            };
            copy[copy.length - 1] = last;
          }
        }
        return copy;
      });

      // Add clock increment
      if (activeTimeControl.incrementSeconds > 0 && activeMode !== 'puzzles') {
        if (moveEvt.color === 'w') {
          setWhiteTime((t) => (t !== null ? t + activeTimeControl.incrementSeconds : null));
        } else {
          setBlackTime((t) => (t !== null ? t + activeTimeControl.incrementSeconds : null));
        }
      }

      // Auto-flip in local 2P duel if enabled
      if (activeMode === 'local-pvp' && autoFlipPvp) {
        setFlipped(nextTurn === 'b');
      }

      // Check Puzzle logic
      if (activeMode === 'puzzles') {
        const expectedSan = currentPuzzle.solutionSan[puzzleStepIndex];
        const cleanGot = moveEvt.san.replace(/[+#]/g, '');
        const cleanExp = expectedSan ? expectedSan.replace(/[+#]/g, '') : '';
        const isCorrect =
          moveEvt.isCheckmate || (expectedSan && (moveEvt.san === expectedSan || cleanGot === cleanExp));

        if (!isCorrect) {
          setPuzzleStatus('wrong');
          setPuzzleStreak(0);
          puzzleReplyTimerRef.current = window.setTimeout(() => {
            // Undo back to step start
            engine.chess.undo();
            setAnimateBoardMove(false);
            setFen(engine.getFen());
            setTurn(engine.getTurn());
            setCheckedKingSquare(engine.getCheckedKingSquare());
            setPlySnapshots((prev) => {
              const sliced = prev.slice(0, Math.max(1, prev.length - 1));
              setLastMove(sliced[sliced.length - 1]?.lastMove ?? null);
              return sliced;
            });
            setHalfMovePlies((p) => Math.max(0, p - 1));
            setMovesHistory((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (!last) return next;
              if (last.black) {
                next[next.length - 1] = { moveNumber: last.moveNumber, white: last.white };
              } else {
                next.pop();
              }
              return next;
            });
          }, 420);
          return moveEvt;
        }

        const nextStep = puzzleStepIndex + 1;
        if (moveEvt.isCheckmate || nextStep >= currentPuzzle.solutionSan.length) {
          setPuzzleStatus('solved');
          setPuzzleStreak((s) => s + 1);
          soundEngine.playVictory();
          if (nextDefeatedKingSq) {
            setDefeatedKingSquare(nextDefeatedKingSq);
          }
          setSolvedPuzzleIds((prev) => {
            if (prev.includes(currentPuzzle.id)) return prev;
            const updated = [...prev, currentPuzzle.id];
            try {
              localStorage.setItem(STORAGE_SOLVED_PUZZLES_KEY, JSON.stringify(updated));
            } catch {
              // ignore
            }
            return updated;
          });
        } else {
          // Schedule opponent's forced puzzle reply
          const replySan = currentPuzzle.solutionSan[nextStep];
          setPuzzleStepIndex(nextStep);
          puzzleReplyTimerRef.current = window.setTimeout(() => {
            const legal = engine.getAllLegalMoves();
            const replyMove = legal.find(
              (m) => m.san === replySan || m.san.replace(/[+#]/g, '') === replySan.replace(/[+#]/g, ''),
            );
            if (replyMove) {
              const rEvt = engine.makeMove(replyMove.from, replyMove.to, replyMove.promotion);
              if (rEvt) {
                if (rEvt.captured) soundEngine.playCapture();
                else soundEngine.playMove();
                const rFen = engine.getFen();
                const rChk = engine.getCheckedKingSquare();
                setAnimateBoardMove(true);
                setFen(rFen);
                setTurn(engine.getTurn());
                setLastMove(rEvt);
                setCheckedKingSquare(rChk);
                setHalfMovePlies((p) => p + 1);
                setPlySnapshots((prev) => [
                  ...prev,
                  {
                    ply: prev.length,
                    fen: rFen,
                    lastMove: rEvt,
                    checkedKingSquare: rChk,
                    defeatedKingSquare: null,
                  },
                ]);
                setPuzzleStepIndex(nextStep + 1);
              }
            }
          }, 450);
        }
        return moveEvt;
      }

      // Check standard / variant Game Over
      const overInfo = engine.getGameOverInfo();
      if (overInfo) {
        setGameOver(overInfo);
        setShowGameOverModal(true);
        const totalMovesCount = Math.ceil(newHalfPlies / 2);
        recordFinishedMatch(overInfo, totalMovesCount, newCaptures, activeMode, playerColor);

        if (overInfo.winner === playerColor || activeMode === 'local-pvp') {
          soundEngine.playVictory();
        } else if (overInfo.winner !== 'draw') {
          soundEngine.playDefeat();
        }

        if (nextDefeatedKingSq) {
          setDefeatedKingSquare(nextDefeatedKingSq);
        }
      }

      return moveEvt;
    },
    [
      activeMode,
      activeTimeControl.incrementSeconds,
      autoFlipPvp,
      capturesCount,
      currentPuzzle,
      halfMovePlies,
      playerColor,
      puzzleStepIndex,
      recordFinishedMatch,
      reviewPly,
    ],
  );

  const executeMoveOn4DEngine = useCallback(
    (from: Square4DKey, to: Square4DKey, promotion?: PieceSymbol) => {
      const engine4d = engine4dRef.current;
      const moveEvt = engine4d.makeMove(from, to, promotion);
      if (!moveEvt) return null;

      if (moveEvt.captured) {
        soundEngine.playCapture();
      } else {
        soundEngine.playMove();
      }
      if (moveEvt.isCheck && !moveEvt.isCheckmate) {
        window.setTimeout(() => soundEngine.playCheck(), 90);
      }

      const nextSnap = engine4d.getSnapshot();
      const nextTurn = nextSnap.turn;
      const newHalfPlies = halfMovePlies + 1;
      const newCaptures = capturesCount + (moveEvt.captured ? 1 : 0);

      if (reviewPly === null) {
        setAnimateBoardMove(true);
      }
      setSnapshot4d(nextSnap);
      setTurn(nextTurn);
      setSelectedSquare4d(null);
      setLegalTargets4d([]);
      setHalfMovePlies(newHalfPlies);
      setCapturesCount(newCaptures);
      setPlySnapshots((prev) => [
        ...prev,
        {
          ply: prev.length,
          fen: '4d',
          lastMove: null,
          checkedKingSquare: null,
          defeatedKingSquare: null,
          snapshot4d: nextSnap,
        },
      ]);

      setMovesHistory((prev) => {
        const copy = [...prev];
        if (moveEvt.color === 'w') {
          copy.push({
            moveNumber: copy.length + 1,
            white: {
              ply: newHalfPlies,
              san: moveEvt.san,
              fen: '4d',
              isCapture: Boolean(moveEvt.captured),
              isCheck: moveEvt.isCheck,
            },
          });
        } else if (copy.length === 0 || copy[copy.length - 1].black) {
          copy.push({
            moveNumber: copy.length + 1,
            black: {
              ply: newHalfPlies,
              san: moveEvt.san,
              fen: '4d',
              isCapture: Boolean(moveEvt.captured),
              isCheck: moveEvt.isCheck,
            },
          });
        } else {
          const last = { ...copy[copy.length - 1] };
          last.black = {
            ply: newHalfPlies,
            san: moveEvt.san,
            fen: '4d',
            isCapture: Boolean(moveEvt.captured),
            isCheck: moveEvt.isCheck,
          };
          copy[copy.length - 1] = last;
        }
        return copy;
      });

      if (activeTimeControl.incrementSeconds > 0) {
        if (moveEvt.color === 'w') {
          setWhiteTime((t) => (t !== null ? t + activeTimeControl.incrementSeconds : null));
        } else {
          setBlackTime((t) => (t !== null ? t + activeTimeControl.incrementSeconds : null));
        }
      }

      const overInfo = engine4d.getGameOverInfo();
      if (overInfo) {
        setGameOver(overInfo);
        setShowGameOverModal(true);
        const totalMovesCount = Math.ceil(newHalfPlies / 2);
        recordFinishedMatch(overInfo, totalMovesCount, newCaptures, activeMode, playerColor);
        if (overInfo.winner === playerColor) {
          soundEngine.playVictory();
        } else if (overInfo.winner !== 'draw') {
          soundEngine.playDefeat();
        }
      }

      return moveEvt;
    },
    [
      activeMode,
      activeTimeControl.incrementSeconds,
      capturesCount,
      halfMovePlies,
      playerColor,
      recordFinishedMatch,
      reviewPly,
    ],
  );

  const executeMoveOnMultiEngine = useCallback(
    (from: string, to: string, promotion?: PieceSymbol) => {
      const engineMulti = engineMultiRef.current;
      const moveEvt = engineMulti.makeMove(from, to, promotion);
      if (!moveEvt) return null;

      if (moveEvt.captured || moveEvt.eliminatedColor) {
        soundEngine.playCapture();
      } else if (moveEvt.castleRookFrom) {
        soundEngine.playCastle();
      } else {
        soundEngine.playMove();
      }
      if (moveEvt.isCheck && !moveEvt.eliminatedColor) {
        window.setTimeout(() => soundEngine.playCheck(), 90);
      }

      const nextSnap = engineMulti.getSnapshot();
      const newHalfPlies = halfMovePlies + 1;
      const newCaptures = capturesCount + (moveEvt.captured ? 1 : 0);

      if (reviewPly === null) {
        setAnimateBoardMove(true);
      }
      setSnapshotMulti(nextSnap);
      setSelectedCellMulti(null);
      setLegalTargetsMulti([]);
      setHalfMovePlies(newHalfPlies);
      setCapturesCount(newCaptures);
      setPlySnapshots((prev) => [
        ...prev,
        {
          ply: prev.length,
          fen: nextSnap.variant,
          lastMove: null,
          checkedKingSquare: null,
          defeatedKingSquare: null,
          snapshotMulti: nextSnap,
        },
      ]);

      const seatTagMap: Record<MultiPlayerSeatColor, string> = {
        w: 'W',
        r: 'R',
        b: 'B',
        u: 'U',
        y: 'Y',
        g: 'G',
      };
      const taggedSan = `${seatTagMap[moveEvt.color]}:${moveEvt.san}`;
      setMovesHistory((prev) => {
        const copy = [...prev];
        if (copy.length === 0 || copy[copy.length - 1].black) {
          copy.push({
            moveNumber: copy.length + 1,
            white: {
              ply: newHalfPlies,
              san: taggedSan,
              fen: nextSnap.variant,
              isCapture: Boolean(moveEvt.captured),
              isCheck: moveEvt.isCheck,
            },
          });
        } else {
          const last = { ...copy[copy.length - 1] };
          last.black = {
            ply: newHalfPlies,
            san: taggedSan,
            fen: nextSnap.variant,
            isCapture: Boolean(moveEvt.captured),
            isCheck: moveEvt.isCheck,
          };
          copy[copy.length - 1] = last;
        }
        return copy;
      });

      const overInfo = engineMulti.getGameOverInfo();
      if (overInfo) {
        setGameOver(overInfo);
        setShowGameOverModal(true);
        const totalMovesCount = Math.ceil(newHalfPlies / 2);
        recordFinishedMatch(overInfo, totalMovesCount, newCaptures, activeMode, 'w');
        if (overInfo.winner === 'w') {
          soundEngine.playVictory();
        } else if (overInfo.winner !== 'draw') {
          soundEngine.playDefeat();
        }
      }

      return moveEvt;
    },
    [activeMode, capturesCount, halfMovePlies, recordFinishedMatch, reviewPly],
  );

  const handleSkipMobilization = useCallback(() => {
    if (gameOver || activeMode !== 'iron-fist') return;
    const engine = engineRef.current;
    if (!engine.skipIronFistMobilizationTurn()) return;

    soundEngine.playMove();
    const nextFen = engine.getFen();
    const nextTurn = engine.getTurn();
    const nextCheckedKingSq = engine.getCheckedKingSquare();

    setAnimateBoardMove(false);
    setFen(nextFen);
    setTurn(nextTurn);
    setSelectedSquare(null);
    setLegalTargets([]);
    setIronFistMobilizationTurn(engine.getIronFistMobilizationTurn());
    setCheckedKingSquare(nextCheckedKingSq);

    const overInfo = engine.getGameOverInfo();
    if (overInfo) {
      setGameOver(overInfo);
      setShowGameOverModal(true);
      const totalMovesCount = Math.ceil(halfMovePlies / 2);
      recordFinishedMatch(overInfo, totalMovesCount, capturesCount, activeMode, playerColor);
      if (overInfo.winner === playerColor) {
        soundEngine.playVictory();
      } else if (overInfo.winner !== 'draw') {
        soundEngine.playDefeat();
      }
    }
  }, [activeMode, capturesCount, gameOver, halfMovePlies, playerColor, recordFinishedMatch]);

  const handleRandomizeMaskedSetup = useCallback(() => {
    if (activeMode !== 'masked-setup' || maskedPhase !== 'setup') return;
    const engine = engineRef.current;
    engine.randomizeMaskedSetup(false);
    const nextFen = engine.getFen();
    const nextUnrev = engine.getMaskedUnrevealedSquares();
    soundEngine.playMove();
    setAnimateBoardMove(false);
    setFen(nextFen);
    setSelectedSquare(null);
    setLegalTargets([]);
    setUnrevealedSquares(nextUnrev);
    setPlySnapshots([
      {
        ply: 0,
        fen: nextFen,
        lastMove: null,
        checkedKingSquare: null,
        defeatedKingSquare: null,
        unrevealedSquares: nextUnrev,
      },
    ]);
  }, [activeMode, maskedPhase]);

  const handleResetMaskedSetup = useCallback(() => {
    if (activeMode !== 'masked-setup' || maskedPhase !== 'setup') return;
    const engine = engineRef.current;
    engine.resetMaskedSetupStandard();
    const nextFen = engine.getFen();
    const nextUnrev = engine.getMaskedUnrevealedSquares();
    soundEngine.playMove();
    setAnimateBoardMove(false);
    setFen(nextFen);
    setSelectedSquare(null);
    setLegalTargets([]);
    setUnrevealedSquares(nextUnrev);
    setPlySnapshots([
      {
        ply: 0,
        fen: nextFen,
        lastMove: null,
        checkedKingSquare: null,
        defeatedKingSquare: null,
        unrevealedSquares: nextUnrev,
      },
    ]);
  }, [activeMode, maskedPhase]);

  const handleConfirmMaskedSetup = useCallback(() => {
    if (activeMode !== 'masked-setup' || maskedPhase !== 'setup') return;
    const engine = engineRef.current;
    engine.confirmMaskedSetupBattle();
    const nextFen = engine.getFen();
    const nextUnrev = engine.getMaskedUnrevealedSquares();
    soundEngine.playCastle();
    setAnimateBoardMove(false);
    setFen(nextFen);
    setTurn(engine.getTurn());
    setSelectedSquare(null);
    setLegalTargets([]);
    setMaskedPhase(engine.getMaskedSetupPhase());
    setUnrevealedSquares(nextUnrev);
    setCheckedKingSquare(engine.getCheckedKingSquare());
    setPlySnapshots([
      {
        ply: 0,
        fen: nextFen,
        lastMove: null,
        checkedKingSquare: engine.getCheckedKingSquare(),
        defeatedKingSquare: null,
        unrevealedSquares: nextUnrev,
      },
    ]);
  }, [activeMode, maskedPhase]);

  // Trigger AI Bot turn automatically
  useEffect(() => {
    if (activeMode === 'local-pvp' || activeMode === 'puzzles') return;
    if (activeMode === 'masked-setup' && maskedPhase !== 'playing') return;
    if (gameOver || pendingPromotion || pendingPromotion4d || pendingPromotionMulti) return;

    const isMulti = activeMode === 'three-player' || activeMode === 'four-player';
    if (isMulti) {
      if (engineMultiRef.current.isTurnHuman()) return;
      setIsBotThinking(true);
      botTimerRef.current = window.setTimeout(() => {
        const bestMulti = engineMultiRef.current.computeBestBotMove(
          activeBot.depth,
          activeBot.randomness,
        );
        setIsBotThinking(false);
        if (bestMulti) {
          executeMoveOnMultiEngine(bestMulti.from, bestMulti.to, bestMulti.promotion);
        }
      }, 520);
      return () => {
        if (botTimerRef.current !== null) {
          window.clearTimeout(botTimerRef.current);
          botTimerRef.current = null;
        }
      };
    }

    if (turn === playerColor) return;

    setIsBotThinking(true);
    botTimerRef.current = window.setTimeout(() => {
      if (activeMode === 'chess-4d') {
        const best4d = engine4dRef.current.computeBestBotMove(activeBot.depth, activeBot.randomness);
        setIsBotThinking(false);
        if (best4d) {
          executeMoveOn4DEngine(best4d.from, best4d.to, best4d.promotion);
        }
        return;
      }

      const best = engineRef.current.computeBestBotMove(activeBot.depth, activeBot.randomness);
      setIsBotThinking(false);
      if (best) {
        if (best.skipMobilization) {
          handleSkipMobilization();
        } else if (best.from && best.to) {
          executeMoveOnEngine(best.from, best.to, best.promotion);
        }
      }
    }, 520);

    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [
    activeBot.depth,
    activeBot.randomness,
    activeMode,
    executeMoveOn4DEngine,
    executeMoveOnEngine,
    executeMoveOnMultiEngine,
    gameOver,
    halfMovePlies,
    handleSkipMobilization,
    maskedPhase,
    multiAllHuman,
    pendingPromotion,
    pendingPromotion4d,
    pendingPromotionMulti,
    playerColor,
    snapshotMulti.turnColor,
    turn,
  ]);

  // Countdown Clocks
  useEffect(() => {
    if (
      activeMode === 'puzzles' ||
      activeMode === 'three-player' ||
      activeMode === 'four-player' ||
      gameOver ||
      halfMovePlies === 0
    ) {
      return;
    }
    if (activeMode === 'masked-setup' && maskedPhase === 'setup') return;
    if (whiteTime === null || blackTime === null) return;

    const interval = window.setInterval(() => {
      if (turn === 'w') {
        setWhiteTime((prev) => {
          if (prev === null) return null;
          if (prev <= 1) {
            const info: GameOverInfo = {
              winner: 'b',
              title: 'Time Out! Black Wins',
              reason: 'White ran out of time',
            };
            setGameOver(info);
            setShowGameOverModal(true);
            soundEngine.playDefeat();
            recordFinishedMatch(info, Math.ceil(halfMovePlies / 2), capturesCount, activeMode, playerColor);
            return 0;
          }
          return prev - 1;
        });
      } else {
        setBlackTime((prev) => {
          if (prev === null) return null;
          if (prev <= 1) {
            const info: GameOverInfo = {
              winner: 'w',
              title: 'Time Out! White Wins',
              reason: 'Black ran out of time',
            };
            setGameOver(info);
            setShowGameOverModal(true);
            soundEngine.playVictory();
            recordFinishedMatch(info, Math.ceil(halfMovePlies / 2), capturesCount, activeMode, playerColor);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [activeMode, blackTime, capturesCount, gameOver, halfMovePlies, playerColor, recordFinishedMatch, turn, whiteTime]);

  const totalPlies = Math.max(0, plySnapshots.length - 1);
  const isReviewing = reviewPly !== null && reviewPly < totalPlies;
  const activePly = isReviewing ? Math.max(0, reviewPly) : totalPlies;
  const displayedSnapshot = plySnapshots[activePly] ?? plySnapshots[plySnapshots.length - 1];
  const displayedFen = isReviewing && displayedSnapshot ? displayedSnapshot.fen : fen;
  const displayedLastMove = isReviewing && displayedSnapshot ? displayedSnapshot.lastMove : lastMove;
  const displayedCheckedKing =
    isReviewing && displayedSnapshot ? displayedSnapshot.checkedKingSquare : checkedKingSquare;
  const displayedDefeatedKing =
    isReviewing && displayedSnapshot ? displayedSnapshot.defeatedKingSquare : defeatedKingSquare;
  const displayedSelectedSquare = isReviewing ? null : selectedSquare;
  const displayedLegalTargets = isReviewing ? [] : legalTargets;
  const displayedUnrevealedSquares =
    isReviewing && displayedSnapshot?.unrevealedSquares
      ? displayedSnapshot.unrevealedSquares
      : unrevealedSquares;
  const setupHighlightSquares = useMemo(() => {
    if (activeMode !== 'masked-setup' || maskedPhase !== 'setup' || isReviewing) return [];
    void fen;
    return engineRef.current.getMaskedDeploymentSquares();
  }, [activeMode, fen, isReviewing, maskedPhase]);
  const reformerStatus = useMemo(() => {
    if (activeMode !== 'reformer' || !displayedFen || displayedFen === '4d') {
      return { side: 'w' as Color, crossed: false };
    }
    const parser = new Chess(displayedFen, { skipValidation: true });
    return {
      side: playerColor,
      crossed: hasReformerKingCrossedEquator(parser, playerColor),
    };
  }, [activeMode, displayedFen, playerColor]);
  const displayedSnapshot4d =
    isReviewing && displayedSnapshot?.snapshot4d ? displayedSnapshot.snapshot4d : snapshot4d;
  const displayedSelectedSquare4d = isReviewing ? null : selectedSquare4d;
  const displayedLegalTargets4d = isReviewing ? [] : legalTargets4d;
  const displayedSnapshotMulti =
    isReviewing && displayedSnapshot?.snapshotMulti ? displayedSnapshot.snapshotMulti : snapshotMulti;
  const displayedSelectedCellMulti = isReviewing ? null : selectedCellMulti;
  const displayedLegalTargetsMulti = isReviewing ? [] : legalTargetsMulti;
  const isMultiMode = activeMode === 'three-player' || activeMode === 'four-player';

  const stepToPly = useCallback(
    (target: number | null) => {
      if (replayTimerRef.current !== null) {
        window.clearTimeout(replayTimerRef.current);
        replayTimerRef.current = null;
      }
      if (totalPlies === 0) {
        setAnimateBoardMove(false);
        setReviewPly(null);
        return;
      }
      if (target === null || target >= totalPlies) {
        const isSingleForward = activePly === totalPlies - 1;
        setAnimateBoardMove(isSingleForward);
        setReviewPly(null);
        return;
      }
      const clamped = Math.max(0, Math.min(target, totalPlies));
      const isSingleForward = clamped === activePly + 1;
      setAnimateBoardMove(isSingleForward);
      setReviewPly(clamped);
    },
    [activePly, totalPlies],
  );

  const handleReplayLastMove = useCallback(() => {
    if (replayTimerRef.current !== null) {
      window.clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    if (totalPlies <= 0) return;

    const targetPly = isReviewing ? (activePly > 0 ? activePly : 1) : totalPlies;
    const fromPly = Math.max(0, targetPly - 1);

    setAnimateBoardMove(false);
    setReviewPly(fromPly);

    replayTimerRef.current = window.setTimeout(() => {
      replayTimerRef.current = null;
      setAnimateBoardMove(true);
      setReviewPly(targetPly >= totalPlies ? null : targetPly);
    }, 240);
  }, [activePly, isReviewing, totalPlies]);

  // Keyboard shortcuts for non-destructive move inspection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (navSection !== 'play' && navSection !== 'puzzles') return;
      if (pendingPromotion || pendingPromotion4d || pendingPromotionMulti) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft' && totalPlies > 0) {
        e.preventDefault();
        stepToPly(Math.max(0, activePly - 1));
      } else if (e.key === 'ArrowRight' && isReviewing) {
        e.preventDefault();
        stepToPly(activePly + 1 >= totalPlies ? null : activePly + 1);
      } else if (e.key === 'Home' && totalPlies > 0) {
        e.preventDefault();
        stepToPly(0);
      } else if (e.key === 'End' && isReviewing) {
        e.preventDefault();
        stepToPly(null);
      } else if (e.key === 'Escape' && isReviewing && !isBoardFullscreen) {
        stepToPly(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePly,
    isBoardFullscreen,
    isReviewing,
    navSection,
    pendingPromotion,
    pendingPromotion4d,
    pendingPromotionMulti,
    stepToPly,
    totalPlies,
  ]);

  const handleSquareClick = useCallback(
    (sq: Square) => {
      if (isReviewing) {
        stepToPly(null);
        return;
      }
      if (gameOver || isBotThinking || pendingPromotion) return;
      if (activeMode === 'puzzles' && puzzleStatus === 'solved') return;

      const engine = engineRef.current;

      // Masked Setup Arrangement Phase: click two pieces in deployment zone to swap
      if (activeMode === 'masked-setup' && maskedPhase === 'setup') {
        const deployZone = engine.getMaskedDeploymentSquares();
        if (!deployZone.includes(sq)) {
          setSelectedSquare(null);
          setLegalTargets([]);
          return;
        }
        if (selectedSquare === sq) {
          setSelectedSquare(null);
          setLegalTargets([]);
          return;
        }
        if (selectedSquare && legalTargets.some((t) => t.to === sq)) {
          if (engine.swapMaskedSetupPieces(selectedSquare, sq)) {
            soundEngine.playMove();
            const nextFen = engine.getFen();
            const nextUnrev = engine.getMaskedUnrevealedSquares();
            setAnimateBoardMove(false);
            setFen(nextFen);
            setUnrevealedSquares(nextUnrev);
            setPlySnapshots([
              {
                ply: 0,
                fen: nextFen,
                lastMove: null,
                checkedKingSquare: null,
                defeatedKingSquare: null,
                unrevealedSquares: nextUnrev,
              },
            ]);
          }
          setSelectedSquare(null);
          setLegalTargets([]);
          return;
        }
        const clickedPiece = engine.chess.get(sq);
        if (clickedPiece && clickedPiece.color === playerColor) {
          setSelectedSquare(sq);
          setLegalTargets(engine.getLegalTargetsForSquare(sq));
        }
        return;
      }

      // Ensure it is human player's turn
      if (activeMode !== 'local-pvp' && turn !== playerColor) return;

      // 1. If a square is already selected and clicked square is a legal target -> Move!
      if (selectedSquare) {
        const matchTarget = legalTargets.find((t) => t.to === sq);
        if (matchTarget) {
          const piece = engine.chess.get(selectedSquare);
          const isPromoRank =
            activeMode !== 'bishop-checkers' &&
            piece?.type === 'p' &&
            ((piece.color === 'w' && sq[1] === '8') || (piece.color === 'b' && sq[1] === '1'));

          if (isPromoRank) {
            setPendingPromotion({ from: selectedSquare, to: sq, color: piece.color });
            return;
          }

          executeMoveOnEngine(selectedSquare, sq);
          return;
        }
      }

      // If a multi-jump chain is active in Bishop Checkers, lock selection to that jumping piece
      if (engine.mode === 'bishop-checkers' && engine.forcedMultiJumpSquare) {
        const forcedSq = engine.forcedMultiJumpSquare;
        setSelectedSquare(forcedSq);
        setLegalTargets(engine.getLegalTargetsForSquare(forcedSq));
        return;
      }

      // 2. Otherwise try selecting a piece belonging to the current turn
      const clickedPiece = engine.chess.get(sq);
      if (clickedPiece && clickedPiece.color === turn) {
        if (selectedSquare === sq) {
          setSelectedSquare(null);
          setLegalTargets([]);
          return;
        }
        const targets = engine.getLegalTargetsForSquare(sq);
        setSelectedSquare(sq);
        setLegalTargets(targets);
      } else {
        setSelectedSquare(null);
        setLegalTargets([]);
      }
    },
    [
      activeMode,
      executeMoveOnEngine,
      gameOver,
      isBotThinking,
      isReviewing,
      legalTargets,
      maskedPhase,
      pendingPromotion,
      playerColor,
      puzzleStatus,
      selectedSquare,
      stepToPly,
      turn,
    ],
  );

  const handleSquare4DClick = useCallback(
    (sq: Square4DKey) => {
      if (isReviewing) {
        stepToPly(null);
        return;
      }
      if (gameOver || isBotThinking || pendingPromotion4d) return;
      if (turn !== playerColor) return;

      const engine4d = engine4dRef.current;

      if (selectedSquare4d) {
        const matchTarget = legalTargets4d.find((t) => t.to === sq);
        if (matchTarget) {
          if (engine4d.isPromotionMove(selectedSquare4d, sq)) {
            const p = engine4d.getPieceAt(selectedSquare4d);
            setPendingPromotion4d({ from: selectedSquare4d, to: sq, color: p?.color ?? turn });
            return;
          }
          executeMoveOn4DEngine(selectedSquare4d, sq);
          return;
        }
      }

      const clickedPiece = engine4d.getPieceAt(sq);
      if (clickedPiece && clickedPiece.color === turn) {
        if (selectedSquare4d === sq) {
          setSelectedSquare4d(null);
          setLegalTargets4d([]);
          return;
        }
        setSelectedSquare4d(sq);
        setLegalTargets4d(engine4d.getLegalTargetsForSquare(sq));
      } else {
        setSelectedSquare4d(null);
        setLegalTargets4d([]);
      }
    },
    [
      executeMoveOn4DEngine,
      gameOver,
      isBotThinking,
      isReviewing,
      legalTargets4d,
      pendingPromotion4d,
      playerColor,
      selectedSquare4d,
      stepToPly,
      turn,
    ],
  );

  const handleCellMultiClick = useCallback(
    (cellId: string) => {
      if (isReviewing) {
        stepToPly(null);
        return;
      }
      if (gameOver || isBotThinking || pendingPromotionMulti) return;
      const engineMulti = engineMultiRef.current;
      if (!engineMulti.isTurnHuman()) return;

      if (selectedCellMulti) {
        const matchTarget = legalTargetsMulti.find((t) => t.to === cellId);
        if (matchTarget) {
          if (engineMulti.isPromotionMove(selectedCellMulti, cellId)) {
            const p = engineMulti.getPieceAt(selectedCellMulti);
            setPendingPromotionMulti({
              from: selectedCellMulti,
              to: cellId,
              color: p?.color ?? engineMulti.getTurnColor(),
            });
            return;
          }
          executeMoveOnMultiEngine(selectedCellMulti, cellId);
          return;
        }
      }

      const clicked = engineMulti.getPieceAt(cellId);
      const activeSeatColor = engineMulti.getTurnColor();
      if (clicked && clicked.color === activeSeatColor) {
        if (selectedCellMulti === cellId) {
          setSelectedCellMulti(null);
          setLegalTargetsMulti([]);
          return;
        }
        setSelectedCellMulti(cellId);
        setLegalTargetsMulti(engineMulti.getLegalTargetsForCell(cellId));
      } else {
        setSelectedCellMulti(null);
        setLegalTargetsMulti([]);
      }
    },
    [
      executeMoveOnMultiEngine,
      gameOver,
      isBotThinking,
      isReviewing,
      legalTargetsMulti,
      pendingPromotionMulti,
      selectedCellMulti,
      stepToPly,
    ],
  );

  const handleSquareDrop = useCallback(
    (from: Square, to: Square) => {
      if (isReviewing || gameOver || isBotThinking || pendingPromotion) return;
      if (activeMode === 'puzzles' && puzzleStatus === 'solved') return;
      if (from === to) return;

      const engine = engineRef.current;

      if (activeMode === 'masked-setup' && maskedPhase === 'setup') {
        const deployZone = engine.getMaskedDeploymentSquares();
        if (!deployZone.includes(from) || !deployZone.includes(to)) return;
        const fromPiece = engine.chess.get(from);
        if (!fromPiece || fromPiece.color !== playerColor) return;
        if (engine.swapMaskedSetupPieces(from, to)) {
          soundEngine.playMove();
          const nextFen = engine.getFen();
          const nextUnrev = engine.getMaskedUnrevealedSquares();
          setAnimateBoardMove(false);
          setFen(nextFen);
          setUnrevealedSquares(nextUnrev);
          setPlySnapshots([
            {
              ply: 0,
              fen: nextFen,
              lastMove: null,
              checkedKingSquare: null,
              defeatedKingSquare: null,
              unrevealedSquares: nextUnrev,
            },
          ]);
        }
        setSelectedSquare(null);
        setLegalTargets([]);
        return;
      }

      if (activeMode !== 'local-pvp' && turn !== playerColor) return;
      if (engine.mode === 'bishop-checkers' && engine.forcedMultiJumpSquare && engine.forcedMultiJumpSquare !== from) {
        return;
      }

      const piece = engine.chess.get(from);
      if (!piece || piece.color !== turn) return;

      const targets = engine.getLegalTargetsForSquare(from);
      if (!targets.some((t) => t.to === to)) {
        setSelectedSquare(null);
        setLegalTargets([]);
        return;
      }

      const isPromoRank =
        activeMode !== 'bishop-checkers' &&
        piece.type === 'p' &&
        ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'));

      if (isPromoRank) {
        setPendingPromotion({ from, to, color: piece.color });
        return;
      }

      executeMoveOnEngine(from, to);
    },
    [
      activeMode,
      executeMoveOnEngine,
      gameOver,
      isBotThinking,
      isReviewing,
      maskedPhase,
      pendingPromotion,
      playerColor,
      puzzleStatus,
      turn,
    ],
  );

  const handleSquare4DDrop = useCallback(
    (from: Square4DKey, to: Square4DKey) => {
      if (isReviewing || gameOver || isBotThinking || pendingPromotion4d) return;
      if (turn !== playerColor || from === to) return;

      const engine4d = engine4dRef.current;
      const piece = engine4d.getPieceAt(from);
      if (!piece || piece.color !== turn) return;

      const targets = engine4d.getLegalTargetsForSquare(from);
      if (!targets.some((t) => t.to === to)) {
        setSelectedSquare4d(null);
        setLegalTargets4d([]);
        return;
      }

      if (engine4d.isPromotionMove(from, to)) {
        setPendingPromotion4d({ from, to, color: piece.color });
        return;
      }

      executeMoveOn4DEngine(from, to);
    },
    [executeMoveOn4DEngine, gameOver, isBotThinking, isReviewing, pendingPromotion4d, playerColor, turn],
  );

  const handleCellMultiDrop = useCallback(
    (from: string, to: string) => {
      if (isReviewing || gameOver || isBotThinking || pendingPromotionMulti) return;
      if (from === to) return;

      const engineMulti = engineMultiRef.current;
      if (!engineMulti.isTurnHuman()) return;

      const activeSeatColor = engineMulti.getTurnColor();
      const piece = engineMulti.getPieceAt(from);
      if (!piece || piece.color !== activeSeatColor) return;

      const targets = engineMulti.getLegalTargetsForCell(from);
      if (!targets.some((t) => t.to === to)) {
        setSelectedCellMulti(null);
        setLegalTargetsMulti([]);
        return;
      }

      if (engineMulti.isPromotionMove(from, to)) {
        setPendingPromotionMulti({ from, to, color: piece.color });
        return;
      }

      executeMoveOnMultiEngine(from, to);
    },
    [executeMoveOnMultiEngine, gameOver, isBotThinking, isReviewing, pendingPromotionMulti],
  );

  const handleToggleMultiAllHuman = useCallback(() => {
    const next = !multiAllHuman;
    setMultiAllHuman(next);
    engineMultiRef.current.setAllHuman(next);
    setSnapshotMulti(engineMultiRef.current.getSnapshot());
  }, [multiAllHuman]);

  const handleUndoMove = () => {
    if (gameOver || isBotThinking || activeMode === 'puzzles') return;
    if (replayTimerRef.current !== null) {
      window.clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    setReviewPly(null);
    setAnimateBoardMove(false);

    if (activeMode === 'three-player' || activeMode === 'four-player') {
      const engineMulti = engineMultiRef.current;
      let undone = engineMulti.undoLastSteps(1);
      if (!multiAllHuman) {
        while (!engineMulti.isTurnHuman() && halfMovePlies - undone > 0) {
          const more = engineMulti.undoLastSteps(1);
          if (more === 0) break;
          undone += more;
        }
      }
      if (undone === 0) return;
      setSnapshotMulti(engineMulti.getSnapshot());
      setSelectedCellMulti(null);
      setLegalTargetsMulti([]);
      setHalfMovePlies((p) => Math.max(0, p - undone));
      setPlySnapshots((prev) => prev.slice(0, Math.max(1, prev.length - undone)));
      setMovesHistory((prev) => {
        const next = [...prev];
        for (let i = 0; i < undone; i++) {
          const last = next[next.length - 1];
          if (!last) break;
          if (last.black) {
            next[next.length - 1] = { moveNumber: last.moveNumber, white: last.white };
          } else {
            next.pop();
          }
        }
        return next;
      });
      return;
    }

    if (activeMode === 'chess-4d') {
      const undone = engine4dRef.current.undoLastSteps(2);
      if (undone === 0) return;
      const snap = engine4dRef.current.getSnapshot();
      setSnapshot4d(snap);
      setTurn(snap.turn);
      setSelectedSquare4d(null);
      setLegalTargets4d([]);
      setHalfMovePlies((p) => Math.max(0, p - undone));
      setPlySnapshots((prev) => prev.slice(0, Math.max(1, prev.length - undone)));
      setMovesHistory((prev) => {
        const next = [...prev];
        for (let i = 0; i < undone; i++) {
          const last = next[next.length - 1];
          if (!last) break;
          if (last.black) {
            next[next.length - 1] = { moveNumber: last.moveNumber, white: last.white };
          } else {
            next.pop();
          }
        }
        return next;
      });
      return;
    }

    const engine = engineRef.current;
    const steps = activeMode === 'local-pvp' ? 1 : 2;
    const undone = engine.undoLastSteps(steps);
    if (undone === 0) return;

    setFen(engine.getFen());
    setTurn(engine.getTurn());
    setSelectedSquare(engine.forcedMultiJumpSquare);
    setLegalTargets(
      engine.forcedMultiJumpSquare ? engine.getLegalTargetsForSquare(engine.forcedMultiJumpSquare) : [],
    );
    setCheckedKingSquare(engine.getCheckedKingSquare());
    setDefeatedKingSquare(null);
    setChecksDelivered({ ...engine.checksDelivered });
    setHungryAbilities(engine.getHungryAbilities());
    setIronFistMobilizationTurn(engine.getIronFistMobilizationTurn());
    setMaskedPhase(engine.getMaskedSetupPhase());
    setUnrevealedSquares(engine.getMaskedUnrevealedSquares());
    setHalfMovePlies((p) => Math.max(0, p - undone));
    setPlySnapshots((prev) => {
      const sliced = prev.slice(0, Math.max(1, prev.length - undone));
      setLastMove(sliced[sliced.length - 1]?.lastMove ?? null);
      return sliced;
    });

    if (
      activeMode === 'bishop-checkers' ||
      activeMode === 'atomic' ||
      activeMode === 'chess960' ||
      activeMode === 'hungry-kings' ||
      activeMode === 'iron-fist' ||
      activeMode === 'masked-setup' ||
      activeMode === 'reformer'
    ) {
      setMovesHistory((prev) => {
        const next = [...prev];
        for (let i = 0; i < undone; i++) {
          const last = next[next.length - 1];
          if (!last) break;
          if (last.black && last.white) {
            next[next.length - 1] = { moveNumber: last.moveNumber, white: last.white };
          } else {
            next.pop();
          }
        }
        return next;
      });
      return;
    }

    // Rebuild movesHistory cleanly from chess.history()
    const verboseHistory = engine.chess.history({ verbose: true });
    const rebuilt: MoveHistoryEntry[] = [];
    for (let i = 0; i < verboseHistory.length; i += 2) {
      const wMove = verboseHistory[i];
      const bMove = verboseHistory[i + 1];
      rebuilt.push({
        moveNumber: rebuilt.length + 1,
        white: wMove
          ? {
              ply: i + 1,
              san: wMove.san,
              fen: wMove.after,
              isCapture: wMove.isCapture(),
              isCheck: wMove.san.includes('+'),
            }
          : undefined,
        black: bMove
          ? {
              ply: i + 2,
              san: bMove.san,
              fen: bMove.after,
              isCapture: bMove.isCapture(),
              isCheck: bMove.san.includes('+'),
            }
          : undefined,
      });
    }
    setMovesHistory(rebuilt);
  };

  const handleResign = () => {
    if (gameOver || activeMode === 'puzzles') return;
    clearPendingTimers();
    if (activeMode === 'three-player' || activeMode === 'four-player') {
      const activeSeat = snapshotMulti.seats.find((s) => s.color === snapshotMulti.turnColor);
      const info: GameOverInfo = {
        winner: 'b',
        title: `${activeSeat?.label ?? 'Player'} Resigned`,
        reason: 'Match ended by resignation',
      };
      setGameOver(info);
      setShowGameOverModal(true);
      soundEngine.playDefeat();
      recordFinishedMatch(info, Math.ceil(halfMovePlies / 2), capturesCount, activeMode, 'w');
      return;
    }
    const winner: Color = activeMode === 'local-pvp' ? (turn === 'w' ? 'b' : 'w') : playerColor === 'w' ? 'b' : 'w';
    const info: GameOverInfo = {
      winner,
      title: winner === 'w' ? 'White Wins' : 'Black Wins',
      reason: 'Player resigned',
    };
    setGameOver(info);
    setShowGameOverModal(true);
    soundEngine.playDefeat();
    recordFinishedMatch(info, Math.ceil(halfMovePlies / 2), capturesCount, activeMode, playerColor);
  };

  const handleOfferDraw = () => {
    if (gameOver || activeMode === 'puzzles') return;
    clearPendingTimers();
    const info: GameOverInfo = {
      winner: 'draw',
      title: 'Draw by Agreement',
      reason: 'Players agreed to a draw',
    };
    setGameOver(info);
    setShowGameOverModal(true);
    recordFinishedMatch(info, Math.ceil(halfMovePlies / 2), capturesCount, activeMode, playerColor);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEngine.setEnabled(next);
  };

  const handleNavChange = (section: NavSection) => {
    setNavSection(section);
    if (section === 'puzzles') {
      loadPuzzle(currentPuzzle);
    }
  };

  const handleLaunchVariantFromCatalog = (modeId: GameModeId) => {
    if (modeId === 'puzzles') {
      setNavSection('puzzles');
      loadPuzzle(currentPuzzle);
      return;
    }
    const modeMeta = GAME_MODES.find((m) => m.id === modeId);
    const tc = modeMeta?.defaultTimeControl ?? '10+0';
    setTimeControlId(tc);
    setSetupMode(modeId);
    setNavSection('play');
    startNewGame(modeId, tc);
  };

  const material = useMemo(() => {
    void fen;
    void snapshot4d;
    if (activeMode === 'chess-4d') {
      return engine4dRef.current.getMaterialSummary();
    }
    return engineRef.current.getMaterialSummary();
  }, [activeMode, fen, snapshot4d]);

  const topColor: Color = flipped ? 'w' : 'b';
  const bottomColor: Color = flipped ? 'b' : 'w';

  const getPlayerProps = (sideColor: Color) => {
    const isHumanSide = activeMode === 'local-pvp' || activeMode === 'puzzles' || sideColor === playerColor;
    const name =
      activeMode === 'puzzles'
        ? sideColor === 'w'
          ? 'You (Attack)'
          : 'Puzzle Defense'
        : activeMode === 'local-pvp'
          ? sideColor === 'w'
            ? 'Player 1'
            : 'Player 2'
          : isHumanSide
            ? 'You'
            : activeBot.name;

    const subtitle =
      activeMode === 'puzzles'
        ? currentPuzzle.difficulty
        : activeMode === 'local-pvp'
          ? sideColor === 'w'
            ? 'White'
            : 'Black'
          : isHumanSide
            ? sideColor === 'w'
              ? 'White'
              : 'Black'
            : `${activeBot.rating} · ${activeBot.title}`;

    const captured = sideColor === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = sideColor === 'w' ? material.advantageWhite : -material.advantageWhite;
    const clock = sideColor === 'w' ? whiteTime : blackTime;

    return {
      name,
      subtitle,
      color: sideColor,
      isActiveTurn: !gameOver && turn === sideColor,
      isThinking: !gameOver && isBotThinking && !isHumanSide,
      capturedPieces: captured,
      materialAdvantage: adv,
      timeRemainingSeconds: clock,
      checksDelivered: checksDelivered[sideColor],
      showChecksCounter: activeMode === 'three-check',
      absorbedAbilities: hungryAbilities[sideColor],
      showAbsorbedAbilities: activeMode === 'hungry-kings',
      avatarBg: isHumanSide ? '#3b3833' : activeBot.avatarBg,
    };
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col lg:flex-row bg-[#1e1d1a] text-[#f0efe9] overflow-x-hidden lg:overflow-hidden">
      <LeftSidebar
        activeSection={navSection}
        onSelectSection={handleNavChange}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        zenMode={isBoardFullscreen}
        onToggleZen={handleToggleFullscreen}
      />

      {navSection === 'variants' ? (
        <VariantsCatalogView activeMode={activeMode} onLaunchMode={handleLaunchVariantFromCatalog} />
      ) : navSection === 'history' ? (
        <HistoryStatsView
          records={matchHistory}
          onClearHistory={() => {
            setMatchHistory([]);
            localStorage.removeItem(STORAGE_HISTORY_KEY);
          }}
          onStartPlay={() => setNavSection('play')}
        />
      ) : (
        <main className="flex-1 flex flex-col lg:flex-row gap-4 p-3 sm:p-4 lg:p-5 min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* Center Arena Column */}
          <section className="flex-1 flex flex-col gap-2.5 min-w-0 lg:min-h-0">
            {/* Compact Arena Status + Quick 2D/3D, Camera & Top-Right Fullscreen Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 text-xs text-[#b5b0a6] min-w-0">
                <span className="font-display font-bold text-white whitespace-nowrap">{activeModeMeta.name}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[220px] sm:max-w-md">{activeModeMeta.shortDesc}</span>
              </div>

              <div className="flex items-center gap-1.5 ml-auto flex-wrap justify-end">
                {/* Non-destructive Move Inspection & Opponent Move Replay */}
                {totalPlies > 0 && (
                  <div
                    className="flex items-center p-0.5 rounded-md bg-[#262421] border border-[#383530]"
                    role="group"
                    aria-label="Inspect move history"
                  >
                    <button
                      onClick={() => stepToPly(Math.max(0, activePly - 1))}
                      disabled={activePly <= 0}
                      className="p-1 rounded text-[#d6d2c9] hover:text-white hover:bg-[#322f2a] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                      title="Step back one move to see before opponent moved (game turn stays)"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => stepToPly(activePly + 1 >= totalPlies ? null : activePly + 1)}
                      disabled={!isReviewing}
                      className="p-1 rounded text-[#d6d2c9] hover:text-white hover:bg-[#322f2a] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                      title="Step forward one move"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={handleReplayLastMove}
                      className="flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-semibold text-[#f59e0b] hover:bg-[#322f2a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      title="Replay move to watch how the opponent moved (game turn stays)"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span className="hidden md:inline">Replay</span>
                    </button>
                    {isReviewing && (
                      <button
                        onClick={() => stepToPly(null)}
                        className="ml-0.5 px-2 py-0.5 rounded bg-[#81b64c] hover:bg-[#93c75e] text-[#151910] text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title={`Viewing move ${activePly}/${totalPlies}. Click to return to live turn (${turn === 'w' ? 'White' : 'Black'})`}
                      >
                        Live ({activePly}/{totalPlies})
                      </button>
                    )}
                  </div>
                )}

                {/* 2D | 3D Switcher (Chess.com 2D or 3D Arena) */}
                <div
                  className="flex items-center p-0.5 rounded-md bg-[#262421] border border-[#383530]"
                  role="group"
                  aria-label="Board display mode"
                >
                  <button
                    onClick={() => setBoardViewMode('2d')}
                    className={`px-2 py-1 rounded text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      boardViewMode === '2d'
                        ? 'bg-[#81b64c] text-[#151910]'
                        : 'text-[#b5b0a6] hover:text-white'
                    }`}
                    title="Classic Chess.com-style 2D view"
                  >
                    2D
                  </button>
                  <button
                    onClick={() => setBoardViewMode('3d')}
                    className={`px-2 py-1 rounded text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      boardViewMode === '3d'
                        ? 'bg-[#81b64c] text-[#151910]'
                        : 'text-[#b5b0a6] hover:text-white'
                    }`}
                    title="Interactive 3D Arena"
                  >
                    3D
                  </button>
                </div>

                {boardViewMode === '3d' && (
                  <button
                    onClick={() =>
                      setCameraPreset((prev) =>
                        prev === 'classic-3d'
                          ? 'dynamic-battle'
                          : prev === 'dynamic-battle'
                            ? 'top-down'
                            : 'classic-3d',
                      )
                    }
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#262421] border border-[#383530] hover:border-[#4e4a42] text-xs font-semibold text-[#d6d2c9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    title="Switch 3D camera"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#81b64c]" />
                    <span className="hidden sm:inline">Angle</span>
                  </button>
                )}

                <button
                  onClick={() => setFlipped((f) => !f)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#262421] border border-[#383530] hover:border-[#4e4a42] text-xs font-semibold text-[#d6d2c9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Flip board"
                >
                  <FlipVertical className="w-3.5 h-3.5 text-[#f59e0b]" />
                  <span className="hidden sm:inline">Flip</span>
                </button>

                <button
                  onClick={handleToggleFullscreen}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#262421] border border-[#383530] hover:border-[#81b64c] text-xs font-semibold text-[#f0efe9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Expand board to fullscreen"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[#81b64c]" />
                  <span className="hidden sm:inline">Fullscreen</span>
                </button>
              </div>
            </div>

            {/* Opponent Bar or Multi-Player Seat Strip */}
            {isMultiMode ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className={`flex-1 grid gap-1.5 min-w-0 ${
                    displayedSnapshotMulti.seats.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  {displayedSnapshotMulti.seats.map((seat) => {
                    const isTurn = !gameOver && displayedSnapshotMulti.turnColor === seat.color;
                    return (
                      <div
                        key={seat.color}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-xs transition-colors ${
                          !seat.alive
                            ? 'bg-[#1c1b18] border-[#2e2c28] opacity-45'
                            : isTurn
                              ? 'bg-[#2c2a24] border-[#81b64c]'
                              : 'bg-[#24221e] border-[#35322d]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                            style={{ backgroundColor: seat.hex }}
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate leading-tight">{seat.label}</div>
                            <div className="text-[10px] text-[#9c978d] leading-tight">
                              {!seat.alive
                                ? 'Eliminated'
                                : seat.isHuman
                                  ? 'Human'
                                  : isTurn && isBotThinking
                                    ? 'Thinking...'
                                    : activeBot.name}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[#e2dfd7] shrink-0">
                          {seat.points}p
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div
                  className="flex items-center p-0.5 rounded-md bg-[#262421] border border-[#383530] shrink-0"
                  role="group"
                  aria-label="Multi-player control mode"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (multiAllHuman) handleToggleMultiAllHuman();
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      !multiAllHuman
                        ? 'bg-[#81b64c] text-[#151910]'
                        : 'text-[#b5b0a6] hover:text-white'
                    }`}
                  >
                    vs Bots
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!multiAllHuman) handleToggleMultiAllHuman();
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      multiAllHuman
                        ? 'bg-[#81b64c] text-[#151910]'
                        : 'text-[#b5b0a6] hover:text-white'
                    }`}
                  >
                    Pass &amp; Play
                  </button>
                </div>
              </div>
            ) : (
              <PlayerBar {...getPlayerProps(topColor)} />
            )}

            {activeMode === 'iron-fist' &&
              ironFistMobilizationTurn === playerColor &&
              !gameOver &&
              !isReviewing && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#2b261d] border border-[#f59e0b]/60 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-sm bg-[#f59e0b] shrink-0" />
                    <span className="font-semibold text-[#f59e0b] whitespace-nowrap">Forced Mobilization:</span>
                    <span className="text-[#e7e2d8] truncate">
                      Push any friendly pawn 1 square forward, or skip.
                    </span>
                  </div>
                  <button
                    onClick={handleSkipMobilization}
                    className="px-2.5 py-1 rounded bg-[#383226] hover:bg-[#494131] border border-[#f59e0b]/45 text-[#fde68a] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    Skip Mobilization
                  </button>
                </div>
              )}

            {activeMode === 'masked-setup' && maskedPhase === 'setup' && !gameOver && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#232824] border border-[#81b64c]/60 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <EyeOff className="w-3.5 h-3.5 text-[#81b64c] shrink-0" />
                  <span className="font-semibold text-[#d9f99d] whitespace-nowrap">Masked Setup:</span>
                  <span className="text-[#d6d2c9] truncate">
                    Click two pieces in your territory to swap them.
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={handleRandomizeMaskedSetup}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#2d322e] hover:bg-[#3a403b] border border-[#454d47] text-[#e7e2d8] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <Shuffle className="w-3 h-3" />
                    <span>Shuffle</span>
                  </button>
                  <button
                    onClick={handleResetMaskedSetup}
                    className="px-2.5 py-1 rounded bg-[#2d322e] hover:bg-[#3a403b] border border-[#454d47] text-[#e7e2d8] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    Standard
                  </button>
                  <button
                    onClick={handleConfirmMaskedSetup}
                    className="flex items-center gap-1 px-3 py-1 rounded bg-[#81b64c] hover:bg-[#93c75e] text-[#151910] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Start Battle</span>
                  </button>
                </div>
              </div>
            )}

            {activeMode === 'reformer' && !gameOver && (
              <div
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md border text-xs ${
                  reformerStatus.crossed
                    ? 'bg-[#1c2b24] border-[#10b981]/60'
                    : 'bg-[#2a241b] border-[#f59e0b]/45'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <TrendingUp
                    className={`w-3.5 h-3.5 shrink-0 ${
                      reformerStatus.crossed ? 'text-[#34d399]' : 'text-[#fbbf24]'
                    }`}
                  />
                  <span
                    className={`font-semibold whitespace-nowrap ${
                      reformerStatus.crossed ? 'text-[#6ee7b7]' : 'text-[#fde68a]'
                    }`}
                  >
                    {reformerStatus.crossed ? 'Evolution Aura Active:' : 'Reformer Goal:'}
                  </span>
                  <span className="text-[#e2dfd7] truncate">
                    {reformerStatus.crossed
                      ? 'Your King crossed the equator — any capture evolves your piece (P → N → B → R → Q).'
                      : `Lead your King past the equator (${
                          reformerStatus.side === 'w' ? 'rank 5+' : 'rank 4-'
                        }) to unlock capture evolutions.`}
                  </span>
                </div>
              </div>
            )}

            {/* Dedicated Board Container (goes fullscreen itself without menus/sidebars/bars) */}
            <div
              ref={boardContainerRef}
              className={
                isBoardFullscreen
                  ? 'fixed inset-0 z-50 w-screen h-screen bg-[#1c1b18]'
                  : 'w-full aspect-square min-h-[320px] lg:aspect-auto lg:flex-1 lg:min-h-[380px] relative'
              }
            >
              {isBoardFullscreen && (
                <div className="absolute top-3 right-3 z-40 flex items-center gap-1.5 flex-wrap justify-end">
                  {activeMode === 'masked-setup' && maskedPhase === 'setup' && !gameOver && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={handleRandomizeMaskedSetup}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#262421]/95 hover:bg-[#322f2a] border border-[#383530] text-xs font-semibold text-[#e7e2d8] shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Shuffle className="w-3 h-3" />
                        <span>Shuffle</span>
                      </button>
                      <button
                        onClick={handleConfirmMaskedSetup}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#81b64c] hover:bg-[#93c75e] text-xs font-bold text-[#151910] shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Start Battle</span>
                      </button>
                    </div>
                  )}
                  {activeMode === 'iron-fist' &&
                    ironFistMobilizationTurn === playerColor &&
                    !gameOver &&
                    !isReviewing && (
                      <button
                        onClick={handleSkipMobilization}
                        className="px-2.5 py-1.5 rounded-md bg-[#2b261d]/95 hover:bg-[#3a3326] border border-[#f59e0b]/60 text-xs font-semibold text-[#fde68a] shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Forced Mobilization · Skip
                      </button>
                    )}
                  {totalPlies > 0 && (
                    <div
                      className="flex items-center p-0.5 rounded-md bg-[#262421]/95 border border-[#383530] shadow-lg"
                      role="group"
                      aria-label="Inspect move history"
                    >
                      <button
                        onClick={() => stepToPly(Math.max(0, activePly - 1))}
                        disabled={activePly <= 0}
                        className="p-1 rounded text-[#d6d2c9] hover:text-white hover:bg-[#322f2a] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                        title="Step back one move (game turn stays)"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => stepToPly(activePly + 1 >= totalPlies ? null : activePly + 1)}
                        disabled={!isReviewing}
                        className="p-1 rounded text-[#d6d2c9] hover:text-white hover:bg-[#322f2a] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                        title="Step forward one move"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={handleReplayLastMove}
                        className="flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-semibold text-[#f59e0b] hover:bg-[#322f2a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title="Replay move (game turn stays)"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span className="hidden sm:inline">Replay</span>
                      </button>
                      {isReviewing && (
                        <button
                          onClick={() => stepToPly(null)}
                          className="ml-0.5 px-2 py-0.5 rounded bg-[#81b64c] hover:bg-[#93c75e] text-[#151910] text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Live ({activePly}/{totalPlies})
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    className="flex items-center p-0.5 rounded-md bg-[#262421]/95 border border-[#383530] shadow-lg"
                    role="group"
                    aria-label="Board display mode"
                  >
                    <button
                      onClick={() => setBoardViewMode('2d')}
                      className={`px-2 py-1 rounded text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        boardViewMode === '2d'
                          ? 'bg-[#81b64c] text-[#151910]'
                          : 'text-[#b5b0a6] hover:text-white'
                      }`}
                    >
                      2D
                    </button>
                    <button
                      onClick={() => setBoardViewMode('3d')}
                      className={`px-2 py-1 rounded text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        boardViewMode === '3d'
                          ? 'bg-[#81b64c] text-[#151910]'
                          : 'text-[#b5b0a6] hover:text-white'
                      }`}
                    >
                      3D
                    </button>
                  </div>

                  {boardViewMode === '3d' && (
                    <button
                      onClick={() =>
                        setCameraPreset((prev) =>
                          prev === 'classic-3d'
                            ? 'dynamic-battle'
                            : prev === 'dynamic-battle'
                              ? 'top-down'
                              : 'classic-3d',
                        )
                      }
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#262421]/95 border border-[#383530] hover:border-[#4e4a42] text-xs font-semibold text-[#d6d2c9] shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      title="Switch 3D camera"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#81b64c]" />
                      <span className="hidden sm:inline">Angle</span>
                    </button>
                  )}

                  <button
                    onClick={() => setFlipped((f) => !f)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#262421]/95 border border-[#383530] hover:border-[#4e4a42] text-xs font-semibold text-[#d6d2c9] shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    title="Flip board"
                  >
                    <FlipVertical className="w-3.5 h-3.5 text-[#f59e0b]" />
                    <span className="hidden sm:inline">Flip</span>
                  </button>

                  <button
                    onClick={handleToggleFullscreen}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#262421]/95 border border-[#383530] hover:border-[#81b64c] text-xs font-semibold text-[#f0efe9] shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    title="Exit board fullscreen"
                  >
                    <Minimize2 className="w-3.5 h-3.5 text-[#81b64c]" />
                    <span>Exit Fullscreen</span>
                  </button>
                </div>
              )}

              {isMultiMode ? (
                boardViewMode === '2d' ? (
                  <ChessBoardMulti2D
                    key={`multi-2d-${displayedSnapshotMulti.variant}`}
                    snapshot={displayedSnapshotMulti}
                    selectedCell={displayedSelectedCellMulti}
                    legalTargets={displayedLegalTargetsMulti}
                    flipped={flipped}
                    theme={activeTheme}
                    vfxStyle={activeVfx}
                    pieceAnimStyle={pieceAnimStyle}
                    arenaBgId={arenaBgId}
                    isFullscreen={isBoardFullscreen}
                    animateMove={animateBoardMove}
                    canDrag={!isReviewing && !gameOver && !isBotThinking && !pendingPromotionMulti && engineMultiRef.current.isTurnHuman()}
                    onCellClick={handleCellMultiClick}
                    onCellDrop={handleCellMultiDrop}
                  />
                ) : (
                  <ChessArenaMulti3D
                    key={`multi-3d-${displayedSnapshotMulti.variant}`}
                    snapshot={displayedSnapshotMulti}
                    selectedCell={displayedSelectedCellMulti}
                    legalTargets={displayedLegalTargetsMulti}
                    flipped={flipped}
                    theme={activeTheme}
                    vfxStyle={activeVfx}
                    cameraPreset={cameraPreset}
                    pieceAnimStyle={pieceAnimStyle}
                    arenaBgId={arenaBgId}
                    isFullscreen={isBoardFullscreen}
                    animateMove={animateBoardMove}
                    onCellClick={handleCellMultiClick}
                  />
                )
              ) : activeMode === 'chess-4d' ? (
                boardViewMode === '2d' ? (
                  <ChessBoard4D2D
                    snapshot={displayedSnapshot4d}
                    selectedSquare={displayedSelectedSquare4d}
                    legalTargets={displayedLegalTargets4d}
                    flipped={flipped}
                    theme={activeTheme}
                    vfxStyle={activeVfx}
                    pieceAnimStyle={pieceAnimStyle}
                    arenaBgId={arenaBgId}
                    isFullscreen={isBoardFullscreen}
                    animateMove={animateBoardMove}
                    draggableColor={!isReviewing && !gameOver && !isBotThinking && !pendingPromotion4d && turn === playerColor ? turn : null}
                    onSquareClick={handleSquare4DClick}
                    onSquareDrop={handleSquare4DDrop}
                  />
                ) : (
                  <ChessArena4D3D
                    snapshot={displayedSnapshot4d}
                    selectedSquare={displayedSelectedSquare4d}
                    legalTargets={displayedLegalTargets4d}
                    flipped={flipped}
                    theme={activeTheme}
                    vfxStyle={activeVfx}
                    cameraPreset={cameraPreset}
                    pieceAnimStyle={pieceAnimStyle}
                    arenaBgId={arenaBgId}
                    isFullscreen={isBoardFullscreen}
                    animateMove={animateBoardMove}
                    onSquareClick={handleSquare4DClick}
                  />
                )
              ) : boardViewMode === '2d' ? (
                <ChessBoard2D
                  fen={displayedFen}
                  mode={activeMode}
                  selectedSquare={displayedSelectedSquare}
                  legalTargets={displayedLegalTargets}
                  lastMove={displayedLastMove}
                  checkedKingSquare={displayedCheckedKing}
                  defeatedKingSquare={displayedDefeatedKing}
                  flipped={flipped}
                  theme={activeTheme}
                  vfxStyle={activeVfx}
                  pieceAnimStyle={pieceAnimStyle}
                  arenaBgId={arenaBgId}
                  isFullscreen={isBoardFullscreen}
                  animateMove={animateBoardMove}
                  unrevealedSquares={displayedUnrevealedSquares}
                  viewerColor={playerColor}
                  revealAll={Boolean(gameOver)}
                  setupHighlightSquares={setupHighlightSquares}
                  draggableColor={
                    isReviewing || gameOver || isBotThinking || pendingPromotion || (activeMode === 'puzzles' && puzzleStatus === 'solved')
                      ? null
                      : activeMode === 'masked-setup' && maskedPhase === 'setup'
                        ? playerColor
                        : activeMode === 'local-pvp' || turn === playerColor
                          ? turn
                          : null
                  }
                  onSquareClick={handleSquareClick}
                  onSquareDrop={handleSquareDrop}
                />
              ) : (
                <ChessArena3D
                  fen={displayedFen}
                  mode={activeMode}
                  selectedSquare={displayedSelectedSquare}
                  legalTargets={displayedLegalTargets}
                  lastMove={displayedLastMove}
                  checkedKingSquare={displayedCheckedKing}
                  defeatedKingSquare={displayedDefeatedKing}
                  flipped={flipped}
                  theme={activeTheme}
                  vfxStyle={activeVfx}
                  cameraPreset={cameraPreset}
                  battleCamEnabled={battleCamEnabled}
                  pieceAnimStyle={pieceAnimStyle}
                  arenaBgId={arenaBgId}
                  isFullscreen={isBoardFullscreen}
                  animateMove={animateBoardMove}
                  unrevealedSquares={displayedUnrevealedSquares}
                  viewerColor={playerColor}
                  revealAll={Boolean(gameOver)}
                  setupHighlightSquares={setupHighlightSquares}
                  onSquareClick={handleSquareClick}
                />
              )}

              {/* Modals kept inside boardContainerRef so they stay visible inside native fullscreen */}
              {pendingPromotion && (
                <PromotionModal
                  color={pendingPromotion.color}
                  onSelect={(piece) => {
                    const { from, to } = pendingPromotion;
                    setPendingPromotion(null);
                    executeMoveOnEngine(from, to, piece);
                  }}
                  onCancel={() => {
                    setPendingPromotion(null);
                    setSelectedSquare(null);
                    setLegalTargets([]);
                  }}
                />
              )}

              {pendingPromotion4d && (
                <PromotionModal
                  color={pendingPromotion4d.color}
                  onSelect={(piece) => {
                    const { from, to } = pendingPromotion4d;
                    setPendingPromotion4d(null);
                    executeMoveOn4DEngine(from, to, piece);
                  }}
                  onCancel={() => {
                    setPendingPromotion4d(null);
                    setSelectedSquare4d(null);
                    setLegalTargets4d([]);
                  }}
                />
              )}

              {pendingPromotionMulti && (
                <PromotionModal
                  color={pendingPromotionMulti.color === 'b' ? 'b' : 'w'}
                  onSelect={(piece) => {
                    const { from, to } = pendingPromotionMulti;
                    setPendingPromotionMulti(null);
                    executeMoveOnMultiEngine(from, to, piece);
                  }}
                  onCancel={() => {
                    setPendingPromotionMulti(null);
                    setSelectedCellMulti(null);
                    setLegalTargetsMulti([]);
                  }}
                />
              )}

              {gameOver && showGameOverModal && (
                <GameOverModal
                  info={gameOver}
                  movesCount={Math.ceil(halfMovePlies / 2)}
                  capturesCount={capturesCount}
                  onRematch={() => startNewGame(activeMode)}
                  onClose={() => setShowGameOverModal(false)}
                />
              )}
            </div>

            {/* Player Bar (2-player modes only; multi-player uses unified Seat Strip above) */}
            {!isMultiMode && <PlayerBar {...getPlayerProps(bottomColor)} />}
          </section>

          {/* Right Chess.com Sidebar */}
          {activeMode === 'puzzles' || navSection === 'puzzles' ? (
            <PuzzlesPanel
              currentPuzzle={currentPuzzle}
              puzzleStatus={puzzleStatus}
              solvedIds={solvedPuzzleIds}
              streak={puzzleStreak}
              onSelectPuzzle={loadPuzzle}
              onRetryPuzzle={() => loadPuzzle(currentPuzzle)}
              onNextPuzzle={() => {
                const idx = PUZZLES.findIndex((p) => p.id === currentPuzzle.id);
                const next = PUZZLES[(idx + 1) % PUZZLES.length];
                loadPuzzle(next);
              }}
            />
          ) : (
            <MatchSidebar
              activeTab={sidebarTab}
              onTabChange={setSidebarTab}
              selectedMode={setupMode}
              onSelectMode={(m) => {
                setSetupMode(m);
                const meta = GAME_MODES.find((gm) => gm.id === m);
                if (meta) setTimeControlId(meta.defaultTimeControl);
              }}
              selectedBotId={selectedBotId}
              onSelectBot={setSelectedBotId}
              selectedTimeControl={timeControlId}
              onSelectTimeControl={setTimeControlId}
              playerColorChoice={playerColorChoice}
              onSelectColorChoice={setPlayerColorChoice}
              onStartNewGame={() => startNewGame()}
              moves={movesHistory}
              activePly={activePly}
              totalPlies={totalPlies}
              isReviewing={isReviewing}
              liveTurn={turn}
              onStepToPly={stepToPly}
              onReplayLastMove={handleReplayLastMove}
              isGameOver={Boolean(gameOver)}
              canUndo={halfMovePlies > 0}
              onUndoMove={handleUndoMove}
              onResign={handleResign}
              onOfferDraw={handleOfferDraw}
              onFlipBoard={() => setFlipped((f) => !f)}
              boardViewMode={boardViewMode}
              onSelectBoardViewMode={setBoardViewMode}
              boardThemeId={boardThemeId}
              onSelectBoardTheme={setBoardThemeId}
              vfxStyleId={vfxStyleId}
              onSelectVfxStyle={setVfxStyleId}
              pieceAnimStyle={pieceAnimStyle}
              onSelectPieceAnimStyle={setPieceAnimStyle}
              arenaBgId={arenaBgId}
              onSelectArenaBg={setArenaBgId}
              cameraPreset={cameraPreset}
              onSelectCameraPreset={setCameraPreset}
              battleCamEnabled={battleCamEnabled}
              onToggleBattleCam={() => setBattleCamEnabled((v) => !v)}
              autoFlipPvp={autoFlipPvp}
              onToggleAutoFlipPvp={() => setAutoFlipPvp((v) => !v)}
            />
          )}
        </main>
      )}
    </div>
  );
}
