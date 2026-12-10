import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { ARENA_BACKGROUNDS } from '../data/puzzlesAndModes';
import type {
  ArenaBackgroundId,
  BattleMoveEvent,
  BattleVfxConfig,
  BoardThemeConfig,
  GameModeId,
  PieceAnimationStyleId,
} from '../types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const KOTH_CENTER_SQUARES = new Set<Square>(['d4', 'e4', 'd5', 'e5']);

interface ChessBoard2DProps {
  fen: string;
  mode: GameModeId;
  selectedSquare: Square | null;
  legalTargets: { to: Square; isCapture: boolean }[];
  lastMove: BattleMoveEvent | null;
  checkedKingSquare: Square | null;
  defeatedKingSquare: Square | null;
  flipped: boolean;
  theme: BoardThemeConfig;
  vfxStyle: BattleVfxConfig;
  pieceAnimStyle?: PieceAnimationStyleId;
  arenaBgId?: ArenaBackgroundId;
  isFullscreen?: boolean;
  animateMove?: boolean;
  unrevealedSquares?: Square[];
  viewerColor?: Color;
  revealAll?: boolean;
  setupHighlightSquares?: Square[];
  draggableColor?: Color | null;
  onSquareClick: (sq: Square) => void;
  onSquareDrop?: (from: Square, to: Square) => void;
}

function MaskedPieceSvg({ color, theme }: { color: Color; theme: BoardThemeConfig }) {
  const fill = color === 'w' ? theme.whitePieceColor : theme.blackPieceColor;
  const stroke = color === 'w' ? '#1c1c1e' : '#111113';
  const detailStroke = color === 'w' ? '#27272a' : '#d4d4d8';

  return (
    <svg
      viewBox="0 0 45 45"
      className="w-[82%] h-[82%] drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)] select-none pointer-events-none"
    >
      <path
        d="M11 39h23c0-5-2.5-8.5-5-11l-1-12c0-4.2-2.5-7-5.5-7s-5.5 2.8-5.5 7l-1 12c-2.5 2.5-5 6-5 11z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M15 28h15M16.5 16h12" fill="none" stroke={detailStroke} strokeWidth="1.3" />
      <text
        x="22.5"
        y="25.5"
        textAnchor="middle"
        fill={detailStroke}
        fontSize="11"
        fontWeight="700"
        fontFamily="monospace"
      >
        ?
      </text>
    </svg>
  );
}

function PieceSvg({
  type,
  color,
  theme,
  isHungryKing = false,
}: {
  type: PieceSymbol;
  color: Color;
  theme: BoardThemeConfig;
  isHungryKing?: boolean;
}) {
  const fill = color === 'w' ? theme.whitePieceColor : theme.blackPieceColor;
  const stroke = color === 'w' ? '#1c1c1e' : '#111113';
  const detailStroke = color === 'w' ? '#27272a' : '#d4d4d8';
  const ornamentFill = color === 'w' ? theme.whitePieceColor : theme.blackPieceColor;

  return (
    <svg
      viewBox="0 0 45 45"
      className="w-[82%] h-[82%] drop-shadow-[0_2px_3px_rgba(0,0,0,0.42)] select-none pointer-events-none"
    >
      {type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}

      {type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M11 14h23" fill="none" stroke={detailStroke} />
          {color === 'b' && (
            <path d="M12.5 31.5h20M14 29.5h17M14 16.5h17" fill="none" stroke={detailStroke} strokeWidth="1" />
          )}
        </g>
      )}

      {type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
          <circle cx="15" cy="15.5" r="1.1" fill={detailStroke} stroke="none" />
        </g>
      )}

      {type === 'b' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.5" fill={ornamentFill} />
          <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke={detailStroke} strokeWidth="1.4" fill="none" />
        </g>
      )}

      {type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.4" fill={ornamentFill} />
          <circle cx="14" cy="9" r="2.4" fill={ornamentFill} />
          <circle cx="22.5" cy="8" r="2.4" fill={ornamentFill} />
          <circle cx="31" cy="9" r="2.4" fill={ornamentFill} />
          <circle cx="39" cy="12" r="2.4" fill={ornamentFill} />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14l2 12z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke={detailStroke} />
        </g>
      )}

      {type === 'k' && isHungryKing && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          {/* Predator spiked crown */}
          <path d="M9.5 34.5c4.5 2.5 21.5 2.5 26 0l1.5-11-5 5.5-4.5-10-5 7.5-5-7.5-4.5 10-5-5.5 1.5 11z" />
          {/* Fanged jaw base */}
          <path d="M11.5 37.5c5.5 2.8 16.5 2.8 22 0v-3.5c-5.5 2-16.5 2-22 0v3.5z" />
          {/* Fang teeth notches */}
          <path d="M14 33l2.2-3 2.3 3 2-3.2 2 3.2 2-3.2 2 3.2 2.3-3 2.2 3" fill="none" stroke={detailStroke} strokeWidth="1.3" />
          {/* Crown ruby gem */}
          <polygon points="22.5,7 26.5,12.5 22.5,18 18.5,12.5" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.2" />
          <circle cx="9.5" cy="19.5" r="1.8" fill={ornamentFill} />
          <circle cx="35.5" cy="19.5" r="1.8" fill={ornamentFill} />
        </g>
      )}

      {type === 'k' && !isHungryKing && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 11.63V6M20 8h5" stroke={color === 'w' ? stroke : detailStroke} strokeWidth="2" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" fill="none" stroke={detailStroke} />
        </g>
      )}
    </svg>
  );
}

interface Particle2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

interface Ring2D {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export function ChessBoard2D({
  fen,
  mode,
  selectedSquare,
  legalTargets,
  lastMove,
  checkedKingSquare,
  defeatedKingSquare,
  flipped,
  theme,
  vfxStyle,
  pieceAnimStyle = 'classic',
  arenaBgId = 'studio',
  isFullscreen = false,
  animateMove = true,
  unrevealedSquares = [],
  viewerColor = 'w',
  revealAll = false,
  setupHighlightSquares = [],
  draggableColor,
  onSquareClick,
  onSquareDrop,
}: ChessBoard2DProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [boardPx, setBoardPx] = useState<number>(340);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle2D[]>([]);
  const ringsRef = useRef<Ring2D[]>([]);
  const prevMoveIdRef = useRef<number>(lastMove?.id ?? -1);
  const prevAnimMoveIdRef = useRef<number>(lastMove?.id ?? -1);
  const rafRef = useRef<number | null>(null);
  const moveAnimRafRef = useRef<number | null>(null);
  const animPieceRef = useRef<HTMLDivElement | null>(null);

  const floatingDragRef = useRef<HTMLDivElement | null>(null);
  const suppressClickRef = useRef<{ sq: Square; until: number } | null>(null);
  const suppressNextSlideRef = useRef<boolean>(false);
  const activeDragCleanupRef = useRef<(() => void) | null>(null);
  const [dragVisual, setDragVisual] = useState<{
    from: Square;
    type: PieceSymbol;
    color: Color;
    isMasked: boolean;
    startX: number;
    startY: number;
    overSq: Square | null;
  } | null>(null);

  const boardPxRef = useRef(boardPx);
  const flippedRef = useRef(flipped);
  const pieceAnimStyleRef = useRef(pieceAnimStyle);
  const animateMoveRef = useRef(animateMove);
  const onSquareClickRef = useRef(onSquareClick);
  const onSquareDropRef = useRef(onSquareDrop);
  boardPxRef.current = boardPx;
  flippedRef.current = flipped;
  pieceAnimStyleRef.current = pieceAnimStyle;
  animateMoveRef.current = animateMove;
  onSquareClickRef.current = onSquareClick;
  onSquareDropRef.current = onSquareDrop;

  useEffect(() => {
    return () => {
      activeDragCleanupRef.current?.();
      activeDragCleanupRef.current = null;
    };
  }, []);

  const activeArenaBg = useMemo(
    () => ARENA_BACKGROUNDS.find((bg) => bg.id === arenaBgId) ?? ARENA_BACKGROUNDS[0],
    [arenaBgId],
  );

  useLayoutEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w <= 0 || h <= 0) return;
      const pad = isFullscreen ? 20 : 12;
      const next = Math.max(200, Math.floor(Math.min(w, h) - pad));
      setBoardPx((prev) => (prev === next ? prev : next));
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  const boardMap = useMemo(() => {
    const parser = new Chess(fen, { skipValidation: true });
    const grid = parser.board();
    const map = new Map<Square, { type: PieceSymbol; color: Color }>();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = grid[r][f];
        if (cell) {
          const sq = `${FILES[f]}${8 - r}` as Square;
          map.set(sq, { type: cell.type, color: cell.color });
        }
      }
    }
    return map;
  }, [fen]);

  const commandKingCoords = useMemo(() => {
    if (mode !== 'iron-fist') return null;
    const activeTurn: Color = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    for (const [sq, p] of boardMap.entries()) {
      if (p.type === 'k' && p.color === activeTurn) {
        const f = FILES.indexOf(sq[0] as (typeof FILES)[number]);
        const r = parseInt(sq[1], 10) - 1;
        return {
          minF: Math.max(0, f - 2),
          maxF: Math.min(7, f + 2),
          minR: Math.max(0, r - 2),
          maxR: Math.min(7, r + 2),
        };
      }
    }
    return null;
  }, [boardMap, fen, mode]);

  const reformerKingSquares = useMemo(() => {
    if (mode !== 'reformer') return { activeSet: new Set<Square>(), anyActiveTurnCrossed: false };
    const activeTurn: Color = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const activeSet = new Set<Square>();
    let anyActiveTurnCrossed = false;
    for (const [sq, p] of boardMap.entries()) {
      if (p.type !== 'k') continue;
      const rank = parseInt(sq[1], 10);
      const crossed = p.color === 'w' ? rank >= 5 : rank <= 4;
      if (crossed) {
        activeSet.add(sq);
        if (p.color === activeTurn) anyActiveTurnCrossed = true;
      }
    }
    return { activeSet, anyActiveTurnCrossed };
  }, [boardMap, fen, mode]);

  const legalMap = useMemo(() => {
    const m = new Map<Square, boolean>();
    for (const t of legalTargets) m.set(t.to, t.isCapture);
    return m;
  }, [legalTargets]);

  const unrevealedSet = useMemo(() => new Set<Square>(unrevealedSquares), [unrevealedSquares]);
  const setupHighlightSet = useMemo(
    () => new Set<Square>(setupHighlightSquares),
    [setupHighlightSquares],
  );
  const legalMapRef = useRef(legalMap);
  legalMapRef.current = legalMap;
  const activeTurn: Color = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const effectiveDraggableColor =
    draggableColor === undefined ? activeTurn : draggableColor;

  const hitTestSquare = (clientX: number, clientY: number): Square | null => {
    const el = document.elementFromPoint(clientX, clientY);
    const cell = el?.closest('[data-board-sq]') as HTMLElement | null;
    return (cell?.dataset.boardSq as Square | undefined) ?? null;
  };

  const handleSquarePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    sq: Square,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const piece = boardMap.get(sq);
    const isLegalTarget = legalMap.has(sq);
    const isDraggablePiece =
      Boolean(piece) &&
      effectiveDraggableColor !== null &&
      piece!.color === effectiveDraggableColor &&
      !isLegalTarget;

    if (!isDraggablePiece || !piece) {
      suppressClickRef.current = null;
      return;
    }

    e.preventDefault();
    const wasSelected = selectedSquare === sq;
    suppressClickRef.current = { sq, until: performance.now() + 800 };

    if (!wasSelected) {
      onSquareClickRef.current(sq);
    }

    const startX = e.clientX;
    const startY = e.clientY;
    let dragActivated = false;
    let currentOverSq: Square | null = sq;
    const isMasked =
      mode === 'masked-setup' &&
      !revealAll &&
      piece.color !== viewerColor &&
      unrevealedSet.has(sq);

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!dragActivated && dist > 7) {
        dragActivated = true;
        document.body.style.cursor = 'grabbing';
        currentOverSq = hitTestSquare(ev.clientX, ev.clientY);
        setDragVisual({
          from: sq,
          type: piece.type,
          color: piece.color,
          isMasked,
          startX: ev.clientX,
          startY: ev.clientY,
          overSq: currentOverSq,
        });
        return;
      }

      if (dragActivated) {
        if (floatingDragRef.current) {
          floatingDragRef.current.style.transform = `translate3d(${ev.clientX}px, ${ev.clientY}px, 0)`;
        }
        const nextOver = hitTestSquare(ev.clientX, ev.clientY);
        if (nextOver !== currentOverSq) {
          currentOverSq = nextOver;
          setDragVisual((prev) => (prev ? { ...prev, overSq: nextOver } : prev));
        }
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      document.body.style.cursor = '';
      if (activeDragCleanupRef.current === cleanup) {
        activeDragCleanupRef.current = null;
      }
    };
    activeDragCleanupRef.current?.();
    activeDragCleanupRef.current = cleanup;

    const onUp = (ev: PointerEvent) => {
      cleanup();
      const wasDragging = dragActivated;
      const dropSq = hitTestSquare(ev.clientX, ev.clientY);
      setDragVisual(null);
      suppressClickRef.current = { sq, until: performance.now() + 800 };

      if (!wasDragging) {
        if (wasSelected) {
          onSquareClickRef.current(sq);
        }
        return;
      }

      if (dropSq && dropSq !== sq) {
        if (legalMapRef.current.has(dropSq)) {
          suppressNextSlideRef.current = true;
          requestAnimationFrame(() => {
            suppressNextSlideRef.current = false;
          });
        }
        if (onSquareDropRef.current) {
          onSquareDropRef.current(sq, dropSq);
        } else {
          onSquareClickRef.current(dropSq);
        }
      }
    };

    const onCancel = () => {
      cleanup();
      suppressClickRef.current = null;
      setDragVisual(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  // Trigger 2D battle capture / atomic explosion particle burst
  useEffect(() => {
    if (!lastMove) {
      prevMoveIdRef.current = -1;
      return;
    }
    if (lastMove.id === prevMoveIdRef.current) return;
    prevMoveIdRef.current = lastMove.id;
    if (!animateMoveRef.current) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const isAtomic = Boolean(lastMove.atomicExplodedSquares && lastMove.atomicExplodedSquares.length > 0);
    if (!lastMove.captured && !isAtomic && !lastMove.isCheckmate) return;

    const targetSq = lastMove.capturedSquare ?? lastMove.to;
    const fIdx = FILES.indexOf(targetSq[0] as (typeof FILES)[number]);
    const rIdx = parseInt(targetSq[1], 10) - 1;
    const col = flipped ? 7 - fIdx : fIdx;
    const row = flipped ? rIdx : 7 - rIdx;

    const w = canvas.width || 640;
    const cellSize = w / 8;
    const cx = (col + 0.5) * cellSize;
    const cy = (row + 0.5) * cellSize;

    const isEvolution = Boolean(lastMove.evolvedTo);
    const primary = `#${vfxStyle.primaryColor.toString(16).padStart(6, '0')}`;
    const secondary = `#${vfxStyle.secondaryColor.toString(16).padStart(6, '0')}`;

    ringsRef.current.push({
      x: cx,
      y: cy,
      radius: cellSize * 0.15,
      maxRadius: cellSize * (isAtomic ? 2.4 : isEvolution ? 1.75 : 1.35),
      color: isAtomic ? '#ff5500' : isEvolution ? '#10b981' : primary,
      life: 0,
      maxLife: isAtomic ? 0.58 : isEvolution ? 0.52 : 0.42,
    });

    if (isEvolution) {
      ringsRef.current.push({
        x: cx,
        y: cy,
        radius: cellSize * 0.1,
        maxRadius: cellSize * 1.25,
        color: '#fbbf24',
        life: 0,
        maxLife: 0.46,
      });
    }

    const count = isAtomic ? 46 : isEvolution ? 32 : 24;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (85 + Math.random() * 210) * (isAtomic ? 1.45 : isEvolution ? 1.2 : 1);
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 3 + Math.random() * 5,
        color: isEvolution
          ? i % 3 === 0
            ? '#fbbf24'
            : i % 2 === 0
              ? '#10b981'
              : '#ffffff'
          : i % 3 === 0
            ? secondary
            : i % 2 === 0
              ? primary
              : '#ffffff',
        alpha: 1,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }

    if (rafRef.current === null) {
      let lastTs = performance.now();
      const step = (now: number) => {
        const dt = Math.min((now - lastTs) / 1000, 0.05);
        lastTs = now;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        for (let i = ringsRef.current.length - 1; i >= 0; i--) {
          const r = ringsRef.current[i];
          r.life += dt;
          if (r.life >= r.maxLife) {
            ringsRef.current.splice(i, 1);
            continue;
          }
          const t = r.life / r.maxLife;
          const eased = 1 - Math.pow(1 - t, 3);
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.radius + eased * r.maxRadius, 0, Math.PI * 2);
          ctx.strokeStyle = r.color;
          ctx.globalAlpha = 1 - t;
          ctx.lineWidth = 5 * (1 - t);
          ctx.stroke();
        }

        for (let i = particlesRef.current.length - 1; i >= 0; i--) {
          const p = particlesRef.current[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            particlesRef.current.splice(i, 1);
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy *= 0.94;
          const t = p.life / p.maxLife;
          ctx.globalAlpha = 1 - t;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - t * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.globalAlpha = 1;
        if (ringsRef.current.length > 0 || particlesRef.current.length > 0) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
        }
      };
      rafRef.current = requestAnimationFrame(step);
    }
  }, [flipped, lastMove, vfxStyle]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Trigger smooth 2D piece movement animation based on selected pieceAnimStyle
  useLayoutEffect(() => {
    if (moveAnimRafRef.current !== null) {
      cancelAnimationFrame(moveAnimRafRef.current);
      moveAnimRafRef.current = null;
    }

    const el = animPieceRef.current;
    if (el) {
      el.style.transform = '';
      el.style.transition = '';
      el.style.zIndex = '';
    }

    if (!lastMove) {
      prevAnimMoveIdRef.current = -1;
      return;
    }
    if (lastMove.id === prevAnimMoveIdRef.current) return;
    prevAnimMoveIdRef.current = lastMove.id;
    if (suppressNextSlideRef.current) {
      suppressNextSlideRef.current = false;
      return;
    }
    if (!animateMoveRef.current) return;

    if (!el) return;

    const isFlipped = flippedRef.current;
    const activeStyle = pieceAnimStyleRef.current;
    const cellPx = boardPxRef.current / 8;

    const fromFile = FILES.indexOf(lastMove.from[0] as (typeof FILES)[number]);
    const fromRank = parseInt(lastMove.from[1], 10) - 1;
    const toFile = FILES.indexOf(lastMove.to[0] as (typeof FILES)[number]);
    const toRank = parseInt(lastMove.to[1], 10) - 1;

    const fromCol = isFlipped ? 7 - fromFile : fromFile;
    const fromRow = isFlipped ? fromRank : 7 - fromRank;
    const toCol = isFlipped ? 7 - toFile : toFile;
    const toRow = isFlipped ? toRank : 7 - toRank;

    const startDx = (fromCol - toCol) * cellPx;
    const startDy = (fromRow - toRow) * cellPx;

    const durationMs =
      activeStyle === 'lightning-dash'
        ? 175
        : activeStyle === 'heroic-leap'
          ? 340
          : activeStyle === 'meteor-slam'
            ? 360
            : 220;

    el.style.transition = 'none';
    el.style.zIndex = '25';
    el.style.transform = `translate3d(${startDx}px, ${startDy}px, 0)`;

    const startTime = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      let x = 0;
      let y = 0;
      let scale = 1;
      let rot = 0;

      if (activeStyle === 'classic') {
        const ease = 1 - Math.pow(1 - t, 3);
        x = startDx * (1 - ease);
        y = startDy * (1 - ease);
        scale = 1 + 0.06 * Math.sin(t * Math.PI);
      } else if (activeStyle === 'heroic-leap') {
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        x = startDx * (1 - ease);
        y = startDy * (1 - ease) - cellPx * 0.48 * Math.sin(t * Math.PI);
        scale = 1 + 0.28 * Math.sin(t * Math.PI);
        rot = Math.sin(t * Math.PI) * (startDx >= 0 ? -7 : 7);
      } else if (activeStyle === 'lightning-dash') {
        const ease = 1 - Math.pow(1 - t, 5);
        x = startDx * (1 - ease);
        y = startDy * (1 - ease);
        scale = 1 + 0.14 * Math.sin(t * Math.PI);
        rot = (1 - ease) * (startDx >= 0 ? -12 : 12);
      } else {
        // meteor-slam
        if (t < 0.42) {
          const u = t / 0.42;
          const easeU = 1 - Math.pow(1 - u, 2);
          x = startDx * (1 - easeU * 0.38);
          y = startDy * (1 - easeU * 0.38) - cellPx * 0.56 * easeU;
          scale = 1 + 0.34 * easeU;
        } else {
          const u = (t - 0.42) / 0.58;
          const easeD = Math.pow(u, 2.3);
          const midX = startDx * 0.62;
          const midY = startDy * 0.62 - cellPx * 0.56;
          x = midX * (1 - easeD);
          y = midY * (1 - easeD);
          scale = u > 0.85 ? 1 - 0.08 * Math.sin(((u - 0.85) / 0.15) * Math.PI) : 1.34 * (1 - easeD) + easeD;
        }
      }

      if (t < 1) {
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
        moveAnimRafRef.current = requestAnimationFrame(step);
      } else {
        el.style.transform = '';
        el.style.transition = '';
        el.style.zIndex = '';
        moveAnimRafRef.current = null;
      }
    };

    moveAnimRafRef.current = requestAnimationFrame(step);
    return () => {
      if (moveAnimRafRef.current !== null) {
        cancelAnimationFrame(moveAnimRafRef.current);
        moveAnimRafRef.current = null;
      }
      el.style.transform = '';
      el.style.transition = '';
      el.style.zIndex = '';
    };
  }, [lastMove]);

  // Lively ambient 2D backdrop animation matching the selected ArenaBackgroundId
  useEffect(() => {
    const bgCanvas = bgCanvasRef.current;
    const wrapper = wrapperRef.current;
    if (!bgCanvas || !wrapper) return;

    const syncCanvasSize = () => {
      const w = wrapper.clientWidth;
      const h = wrapper.clientHeight;
      if (w > 0 && h > 0) {
        bgCanvas.width = w;
        bgCanvas.height = h;
      }
    };
    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(wrapper);

    const motes = Array.from({ length: 42 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.03,
      vy: arenaBgId === 'royal-hall' || arenaBgId === 'antiquity' ? -(0.02 + Math.random() * 0.05) : (Math.random() - 0.5) * 0.02,
      r: 1.1 + (i % 4) * 0.75,
      phase: i * 0.85,
    }));

    const birds = Array.from({ length: 3 }, (_, i) => ({
      x: (i * 0.35) % 1,
      y: 0.1 + i * 0.09,
      speed: 0.045 + i * 0.015,
      phase: i * 1.9,
    }));

    let meteor = { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, cooldown: 1.2 };
    let animId = 0;
    let lastTs = performance.now();

    const drawBackdrop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const t = now * 0.001;
      const ctx = bgCanvas.getContext('2d');
      if (!ctx) return;

      const w = bgCanvas.width;
      const h = bgCanvas.height;
      ctx.clearRect(0, 0, w, h);

      if (arenaBgId === 'studio') {
        // Sweeping stage spotlight beams
        for (let i = 0; i < 2; i++) {
          const cx = w * (i === 0 ? 0.15 : 0.85);
          const sway = Math.sin(t * 0.65 + i * 2) * w * 0.14;
          const grad = ctx.createLinearGradient(cx, 0, cx + sway, h);
          grad.addColorStop(0, 'rgba(167, 243, 208, 0.09)');
          grad.addColorStop(1, 'rgba(167, 243, 208, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(cx - 24, 0);
          ctx.lineTo(cx + 24, 0);
          ctx.lineTo(cx + sway + 140, h);
          ctx.lineTo(cx + sway - 140, h);
          ctx.closePath();
          ctx.fill();
        }
      }

      if (arenaBgId === 'antiquity' || arenaBgId === 'royal-hall') {
        // Warm flickering torch glows on both flanks
        for (const side of [0.06, 0.94]) {
          const flicker = 0.85 + Math.sin(t * 9 + side * 10) * 0.15;
          const gx = w * side;
          const gy = h * 0.62;
          const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, Math.min(w, h) * 0.28 * flicker);
          grad.addColorStop(0, arenaBgId === 'royal-hall' ? 'rgba(251, 146, 60, 0.22)' : 'rgba(255, 183, 77, 0.18)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }
      }

      if (arenaBgId === 'antiquity') {
        // Soft drifting clouds across the calm blue Greek sky
        ctx.fillStyle = 'rgba(226, 238, 248, 0.22)';
        for (let i = 0; i < 4; i++) {
          const cx = ((t * (12 + i * 3) + i * 190) % (w + 180)) - 90;
          const cy = h * (0.1 + (i % 2) * 0.09);
          ctx.beginPath();
          ctx.arc(cx, cy, 22, 0, Math.PI * 2);
          ctx.arc(cx + 18, cy - 6, 26, 0, Math.PI * 2);
          ctx.arc(cx + 38, cy, 20, 0, Math.PI * 2);
          ctx.fill();
        }

        // Gentle sea horizon shimmer waves
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
        ctx.lineWidth = 1.5;
        for (let r = 0; r < 4; r++) {
          const wy = h * (0.52 + r * 0.08);
          ctx.beginPath();
          for (let wx = 0; wx <= w; wx += 28) {
            const yOff = Math.sin(wx * 0.025 + t * 1.4 + r) * 3;
            if (wx === 0) ctx.moveTo(wx, wy + yOff);
            else ctx.lineTo(wx, wy + yOff);
          }
          ctx.stroke();
        }

        // Gliding temple bird silhouettes across the upper sky
        ctx.strokeStyle = 'rgba(245, 240, 230, 0.42)';
        ctx.lineWidth = 1.6;
        for (const b of birds) {
          b.x += b.speed * dt;
          if (b.x > 1.08) b.x = -0.08;
          const bx = b.x * w;
          const by = b.y * h + Math.sin(t * 2 + b.phase) * 8;
          const flap = Math.sin(t * 7 + b.phase) * 5;
          ctx.beginPath();
          ctx.moveTo(bx - 10, by - flap);
          ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
          ctx.quadraticCurveTo(bx + 4, by - 4, bx + 10, by - flap);
          ctx.stroke();
        }
      }

      if (arenaBgId === 'cosmic') {
        // Slow rotating subtle orbital arc + shooting star
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate(t * 0.08);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(w, h) * 0.44, 0, Math.PI * 0.65);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(129, 140, 248, 0.15)';
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(w, h) * 0.48, Math.PI, Math.PI * 1.6);
        ctx.stroke();
        ctx.restore();

        if (!meteor.active) {
          meteor.cooldown -= dt;
          if (meteor.cooldown <= 0) {
            meteor = {
              active: true,
              x: Math.random() * w * 0.5,
              y: Math.random() * h * 0.35,
              vx: w * 0.65,
              vy: h * 0.28,
              life: 0,
              cooldown: 2.4 + Math.random() * 2.5,
            };
          }
        } else {
          meteor.life += dt;
          meteor.x += meteor.vx * dt;
          meteor.y += meteor.vy * dt;
          const grad = ctx.createLinearGradient(
            meteor.x,
            meteor.y,
            meteor.x - meteor.vx * 0.14,
            meteor.y - meteor.vy * 0.14,
          );
          grad.addColorStop(0, 'rgba(224, 242, 254, 0.85)');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(meteor.x, meteor.y);
          ctx.lineTo(meteor.x - meteor.vx * 0.14, meteor.y - meteor.vy * 0.14);
          ctx.stroke();
          if (meteor.life > 0.85) meteor.active = false;
        }
      }

      // Floating embers / stars / motes
      for (const m of motes) {
        m.x += m.vx * dt + Math.sin(t + m.phase) * 0.005 * dt;
        m.y += m.vy * dt;
        if (m.y < -0.02) m.y = 1.02;
        if (m.y > 1.02) m.y = -0.02;
        if (m.x < -0.02) m.x = 1.02;
        if (m.x > 1.02) m.x = -0.02;

        const twinkle = 0.35 + 0.45 * Math.abs(Math.sin(t * 2.1 + m.phase));
        ctx.globalAlpha = twinkle;
        ctx.fillStyle =
          arenaBgId === 'cosmic'
            ? m.phase % 2 > 1
              ? '#bae6fd'
              : '#c7d2fe'
            : arenaBgId === 'royal-hall'
              ? '#fb923c'
              : arenaBgId === 'antiquity'
                ? '#fde68a'
                : '#d9f99d';
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      animId = requestAnimationFrame(drawBackdrop);
    };

    animId = requestAnimationFrame(drawBackdrop);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, [arenaBgId]);

  const rows = flipped ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <div
      ref={wrapperRef}
      className={`absolute inset-0 w-full h-full flex items-center justify-center select-none overflow-hidden transition-colors duration-300 ${
        isFullscreen ? 'p-2 sm:p-4' : 'p-1 sm:p-2 rounded-xl border border-[#3a3733]'
      }`}
      style={{ background: activeArenaBg.cssBackdrop }}
    >
      {/* Live animated backdrop particles & ambient elements */}
      <canvas
        ref={bgCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
      />

      {/* Subtle classical column silhouettes in 2D Antiquity backdrop */}
      {arenaBgId === 'antiquity' && (
        <div className="absolute inset-0 pointer-events-none flex items-end justify-between px-4 sm:px-8 opacity-20">
          {[0, 1].map((side) => (
            <svg key={side} viewBox="0 0 80 320" className="h-[88%] w-auto text-[#e7e1d5]" fill="currentColor">
              <rect x="6" y="16" width="68" height="14" rx="2" />
              <circle cx="14" cy="36" r="10" />
              <circle cx="66" cy="36" r="10" />
              <rect x="18" y="34" width="44" height="248" />
              <rect x="10" y="282" width="60" height="16" rx="2" />
              <rect x="4" y="298" width="72" height="18" rx="2" />
            </svg>
          ))}
        </div>
      )}

      <div
        className="relative z-10 rounded-md overflow-hidden shadow-2xl border-4 shrink-0"
        style={{ width: `${boardPx}px`, height: `${boardPx}px`, borderColor: theme.frameColor }}
      >
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full touch-none">
          {rows.map((rIdx, visRow) =>
            cols.map((fIdx, visCol) => {
              const sq = `${FILES[fIdx]}${rIdx + 1}` as Square;
              const isLight = (rIdx + fIdx) % 2 === 1;
              const baseBg = isLight ? theme.lightSquare : theme.darkSquare;
              const coordColor = isLight ? theme.darkSquare : theme.lightSquare;
              const piece = boardMap.get(sq);
              const isSelected = selectedSquare === sq;
              const isLastFrom = lastMove?.from === sq;
              const isLastTo = lastMove?.to === sq;
              const isLegal = legalMap.has(sq);
              const isCaptureTarget = legalMap.get(sq) === true;
              const isChecked = checkedKingSquare === sq;
              const isDefeated = defeatedKingSquare === sq;
              const isKothCenter = mode === 'king-of-the-hill' && KOTH_CENTER_SQUARES.has(sq);
              const isDragSource = dragVisual?.from === sq;
              const isDragOver = dragVisual !== null && dragVisual.overSq === sq;
              const isDraggable =
                Boolean(piece) &&
                effectiveDraggableColor !== null &&
                piece!.color === effectiveDraggableColor &&
                !isLegal;
              const inCommandZone =
                commandKingCoords !== null &&
                fIdx >= commandKingCoords.minF &&
                fIdx <= commandKingCoords.maxF &&
                rIdx >= commandKingCoords.minR &&
                rIdx <= commandKingCoords.maxR;
              const cmdTop =
                inCommandZone &&
                commandKingCoords !== null &&
                (flipped ? rIdx === commandKingCoords.minR : rIdx === commandKingCoords.maxR);
              const cmdBottom =
                inCommandZone &&
                commandKingCoords !== null &&
                (flipped ? rIdx === commandKingCoords.maxR : rIdx === commandKingCoords.minR);
              const cmdLeft =
                inCommandZone &&
                commandKingCoords !== null &&
                (flipped ? fIdx === commandKingCoords.maxF : fIdx === commandKingCoords.minF);
              const cmdRight =
                inCommandZone &&
                commandKingCoords !== null &&
                (flipped ? fIdx === commandKingCoords.minF : fIdx === commandKingCoords.maxF);

              return (
                <button
                  key={sq}
                  type="button"
                  data-board-sq={sq}
                  onPointerDown={(e) => handleSquarePointerDown(e, sq)}
                  onKeyDown={() => {
                    suppressClickRef.current = null;
                  }}
                  onClick={() => {
                    if (
                      suppressClickRef.current &&
                      suppressClickRef.current.sq === sq &&
                      performance.now() <= suppressClickRef.current.until
                    ) {
                      suppressClickRef.current = null;
                      return;
                    }
                    suppressClickRef.current = null;
                    onSquareClick(sq);
                  }}
                  className={`relative flex items-center justify-center w-full h-full focus:outline-none ${
                    dragVisual ? 'cursor-grabbing' : isDraggable ? 'cursor-grab' : 'cursor-pointer'
                  }`}
                  style={{ backgroundColor: baseBg }}
                >
                  {/* Last move & selection overlays (Chess.com tint) */}
                  {(isSelected || isLastFrom || isLastTo) && (
                    <span
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: isSelected
                          ? 'rgba(245, 224, 66, 0.56)'
                          : 'rgba(245, 224, 66, 0.36)',
                      }}
                    />
                  )}

                  {/* Iron Fist 5x5 Direct Command Zone perimeter */}
                  {inCommandZone && (
                    <span
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: 'rgba(245, 158, 11, 0.08)',
                        borderTop: cmdTop ? '2px solid rgba(245, 158, 11, 0.72)' : undefined,
                        borderBottom: cmdBottom ? '2px solid rgba(245, 158, 11, 0.72)' : undefined,
                        borderLeft: cmdLeft ? '2px solid rgba(245, 158, 11, 0.72)' : undefined,
                        borderRight: cmdRight ? '2px solid rgba(245, 158, 11, 0.72)' : undefined,
                      }}
                    />
                  )}

                  {/* King of the Hill center marker */}
                  {isKothCenter && (
                    <span className="absolute inset-1.5 border-2 border-dashed border-amber-400/80 rounded-sm pointer-events-none" />
                  )}

                  {/* Reformer aura ring on King when across the equator */}
                  {reformerKingSquares.activeSet.has(sq) && (
                    <span className="absolute inset-1 rounded-full border-2 border-emerald-400/85 shadow-[0_0_10px_rgba(16,185,129,0.55)] pointer-events-none" />
                  )}

                  {/* Check radial danger glow */}
                  {isChecked && (
                    <span
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(239,68,68,0.88) 0%, rgba(239,68,68,0.35) 55%, transparent 78%)',
                      }}
                    />
                  )}

                  {/* Rank coordinate (left edge) */}
                  {visCol === 0 && (
                    <span
                      className="absolute top-0.5 left-1 text-[10px] sm:text-xs font-mono font-bold leading-none pointer-events-none"
                      style={{ color: coordColor }}
                    >
                      {rIdx + 1}
                    </span>
                  )}

                  {/* File coordinate (bottom edge) */}
                  {visRow === 7 && (
                    <span
                      className="absolute bottom-0.5 right-1 text-[10px] sm:text-xs font-mono font-bold leading-none pointer-events-none"
                      style={{ color: coordColor }}
                    >
                      {FILES[fIdx]}
                    </span>
                  )}

                  {/* Setup deployment territory highlight */}
                  {setupHighlightSet.has(sq) && !isSelected && (
                    <span
                      className="absolute inset-0 pointer-events-none"
                      style={{ backgroundColor: 'rgba(129, 182, 76, 0.20)' }}
                    />
                  )}

                  {/* Piece SVG (Masked if unrevealed enemy piece in Masked Setup) */}
                  {piece && (
                    <div
                      ref={isLastTo ? animPieceRef : undefined}
                      className={`relative z-10 w-full h-full flex items-center justify-center transition-transform duration-150 ${
                        isSelected && !isDragSource ? '-translate-y-0.5 scale-105' : ''
                      } ${isDefeated ? 'rotate-90 opacity-75' : ''} ${
                        isDragSource ? 'opacity-0' : ''
                      }`}
                    >
                      {mode === 'masked-setup' &&
                      !revealAll &&
                      piece.color !== viewerColor &&
                      unrevealedSet.has(sq) ? (
                        <MaskedPieceSvg color={piece.color} theme={theme} />
                      ) : (
                        <>
                          <PieceSvg
                            type={piece.type}
                            color={piece.color}
                            theme={theme}
                            isHungryKing={mode === 'hungry-kings'}
                          />
                          {mode === 'masked-setup' &&
                            !revealAll &&
                            piece.color === viewerColor &&
                            unrevealedSet.has(sq) && (
                              <span
                                className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-sm bg-[#1f2937]/90 border border-[#38bdf8]/70 text-[#7dd3fc] text-[9px] font-mono font-bold flex items-center justify-center leading-none pointer-events-none"
                                title="Hidden from opponent until moved"
                              >
                                ?
                              </span>
                            )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Chess.com drag-over drop ring */}
                  {isDragOver && (
                    <span
                      className="absolute inset-0 z-20 pointer-events-none"
                      style={{
                        boxShadow: 'inset 0 0 0 3px rgba(255, 255, 255, 0.72)',
                      }}
                    />
                  )}

                  {/* Chess.com legal move indicator */}
                  {isLegal && !isCaptureTarget && (
                    <span className="relative z-20 w-[28%] h-[28%] rounded-full bg-black/22 pointer-events-none" />
                  )}

                  {/* Legal capture ring */}
                  {isLegal && isCaptureTarget && (
                    <span className="absolute inset-[7%] z-20 rounded-full border-[4px] border-black/28 pointer-events-none" />
                  )}
                </button>
              );
            }),
          )}
        </div>

        {/* Reformer Equator Line (between rank 4 and rank 5) */}
        {mode === 'reformer' && (
          <div
            className="pointer-events-none absolute left-0 right-0 z-20 -translate-y-1/2"
            style={{
              top: '50%',
              height: '3px',
              backgroundColor: reformerKingSquares.anyActiveTurnCrossed
                ? 'rgba(16, 185, 129, 0.85)'
                : 'rgba(245, 158, 11, 0.72)',
              boxShadow: reformerKingSquares.anyActiveTurnCrossed
                ? '0 0 10px rgba(16, 185, 129, 0.75)'
                : '0 0 6px rgba(245, 158, 11, 0.5)',
            }}
          />
        )}

        {/* Interactive 2D Capture VFX Canvas */}
        <canvas
          ref={canvasRef}
          width={640}
          height={640}
          className="absolute inset-0 w-full h-full pointer-events-none z-30"
        />
      </div>

      {/* Floating Chess.com-style dragged piece centered under cursor */}
      {dragVisual && (
        <div
          ref={floatingDragRef}
          className="fixed top-0 left-0 pointer-events-none z-50"
          style={{
            width: `${(boardPx / 8) * 1.15}px`,
            height: `${(boardPx / 8) * 1.15}px`,
            marginLeft: `${-((boardPx / 8) * 1.15) / 2}px`,
            marginTop: `${-((boardPx / 8) * 1.15) / 2}px`,
            transform: `translate3d(${dragVisual.startX}px, ${dragVisual.startY}px, 0)`,
            filter: 'drop-shadow(0 10px 16px rgba(0,0,0,0.55))',
          }}
        >
          <div className="w-full h-full flex items-center justify-center">
            {dragVisual.isMasked ? (
              <MaskedPieceSvg color={dragVisual.color} theme={theme} />
            ) : (
              <PieceSvg
                type={dragVisual.type}
                color={dragVisual.color}
                theme={theme}
                isHungryKing={mode === 'hungry-kings'}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
