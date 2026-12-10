import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { PieceSymbol } from 'chess.js';
import { ARENA_BACKGROUNDS } from '../data/puzzlesAndModes';
import {
  getFourPlayerBoardCells,
  getThreePlayerBoardCells,
  type MultiCellCoord,
} from '../engine/multiPlayerChess';
import type {
  ArenaBackgroundId,
  BattleVfxConfig,
  BoardMultiSnapshot,
  BoardThemeConfig,
  MultiPlayerSeatColor,
  PieceAnimationStyleId,
} from '../types/chess';

interface ChessBoardMulti2DProps {
  snapshot: BoardMultiSnapshot;
  selectedCell: string | null;
  legalTargets: { to: string; isCapture: boolean }[];
  flipped: boolean;
  theme: BoardThemeConfig;
  vfxStyle: BattleVfxConfig;
  pieceAnimStyle?: PieceAnimationStyleId;
  arenaBgId?: ArenaBackgroundId;
  isFullscreen?: boolean;
  animateMove?: boolean;
  canDrag?: boolean;
  onCellClick: (cellId: string) => void;
  onCellDrop?: (from: string, to: string) => void;
}

function getMultiPiecePalette(seatColor: MultiPlayerSeatColor, theme: BoardThemeConfig) {
  switch (seatColor) {
    case 'w':
      return { fill: theme.whitePieceColor, stroke: '#18181b', detail: '#27272a' };
    case 'b':
      return { fill: theme.blackPieceColor, stroke: '#09090b', detail: '#e4e4e7' };
    case 'r':
      return { fill: '#dc2626', stroke: '#450a0a', detail: '#fef08a' };
    case 'u':
      return { fill: '#2563eb', stroke: '#172554', detail: '#e0f2fe' };
    case 'y':
      return { fill: '#eab308', stroke: '#422006', detail: '#fef9c3' };
    case 'g':
      return { fill: '#16a34a', stroke: '#052e16', detail: '#dcfce7' };
  }
}

function MultiPieceSvg({
  type,
  color,
  theme,
  cx,
  cy,
  size,
  isSelected,
}: {
  type: PieceSymbol;
  color: MultiPlayerSeatColor;
  theme: BoardThemeConfig;
  cx: number;
  cy: number;
  size: number;
  isSelected: boolean;
}) {
  const { fill, stroke, detail } = getMultiPiecePalette(color, theme);
  const scale = (size / 45) * (isSelected ? 1.1 : 1.0);
  const dy = isSelected ? -size * 0.06 : 0;

  return (
    <g
      transform={`translate(${cx - (45 * scale) / 2}, ${cy - (45 * scale) / 2 + dy}) scale(${scale})`}
      className="pointer-events-none"
    >
      {type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      )}
      {type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M11 14h23" fill="none" stroke={detail} />
          <path d="M14 29.5h17M14 16.5h17" fill="none" stroke={detail} strokeWidth="1.1" />
        </g>
      )}
      {type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
          <circle cx="15" cy="15.5" r="1.2" fill={detail} stroke="none" />
        </g>
      )}
      {type === 'b' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.5" fill={fill} />
          <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke={detail} strokeWidth="1.4" fill="none" />
        </g>
      )}
      {type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.4" fill={fill} />
          <circle cx="14" cy="9" r="2.4" fill={fill} />
          <circle cx="22.5" cy="8" r="2.4" fill={fill} />
          <circle cx="31" cy="9" r="2.4" fill={fill} />
          <circle cx="39" cy="12" r="2.4" fill={fill} />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14l2 12z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke={detail} />
        </g>
      )}
      {type === 'k' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 11.63V6M20 8h5" stroke={detail} strokeWidth="2.1" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" fill="none" stroke={detail} />
        </g>
      )}
    </g>
  );
}

export function ChessBoardMulti2D({
  snapshot,
  selectedCell,
  legalTargets,
  flipped,
  theme,
  vfxStyle,
  arenaBgId = 'studio',
  isFullscreen = false,
  animateMove = true,
  canDrag = true,
  onCellClick,
  onCellDrop,
}: ChessBoardMulti2DProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [boardPx, setBoardPx] = useState(420);
  const [impactBurstCell, setImpactBurstCell] = useState<string | null>(null);
  const prevMoveIdRef = useRef<number>(snapshot.lastMove?.id ?? -1);
  const animateMoveRef = useRef(animateMove);
  animateMoveRef.current = animateMove;
  const floatingDragRef = useRef<HTMLDivElement | null>(null);
  const suppressClickRef = useRef<{ cellId: string; until: number } | null>(null);
  const activeDragCleanupRef = useRef<(() => void) | null>(null);
  const onCellClickRef = useRef(onCellClick);
  const onCellDropRef = useRef(onCellDrop);
  onCellClickRef.current = onCellClick;
  onCellDropRef.current = onCellDrop;
  const [dragVisual, setDragVisual] = useState<{
    from: string;
    type: PieceSymbol;
    color: MultiPlayerSeatColor;
    startX: number;
    startY: number;
    overCell: string | null;
  } | null>(null);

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
    const sync = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w <= 0 || h <= 0) return;
      const pad = isFullscreen ? 28 : 16;
      setBoardPx(Math.max(240, Math.floor(Math.min(w, h) - pad)));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  useEffect(() => {
    const lm = snapshot.lastMove;
    if (!lm) {
      prevMoveIdRef.current = -1;
      return;
    }
    if (lm.id === prevMoveIdRef.current) return;
    prevMoveIdRef.current = lm.id;
    if (!animateMoveRef.current) return;
    if (lm.captured || lm.eliminatedColor) {
      setImpactBurstCell(lm.to);
      const timer = window.setTimeout(() => setImpactBurstCell(null), 480);
      return () => window.clearTimeout(timer);
    }
  }, [snapshot.lastMove]);

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const sync = () => {
      if (wrapper.clientWidth > 0 && wrapper.clientHeight > 0) {
        canvas.width = wrapper.clientWidth;
        canvas.height = wrapper.clientHeight;
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(wrapper);

    const motes = Array.from({ length: 28 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.02,
      vy: -(0.014 + Math.random() * 0.025),
      r: 1 + (i % 3) * 0.6,
      phase: i * 0.85,
    }));

    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now * 0.001;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const m of motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < -0.02) m.y = 1.02;
        if (m.x < -0.02) m.x = 1.02;
        if (m.x > 1.02) m.x = -0.02;
        ctx.globalAlpha = 0.24 + 0.32 * Math.abs(Math.sin(t * 2 + m.phase));
        ctx.fillStyle = activeArenaBg.accentHex;
        ctx.beginPath();
        ctx.arc(m.x * canvas.width, m.y * canvas.height, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [activeArenaBg.accentHex]);

  const cells: MultiCellCoord[] = useMemo(
    () =>
      snapshot.variant === 'three-player'
        ? getThreePlayerBoardCells()
        : getFourPlayerBoardCells(),
    [snapshot.variant],
  );

  const pieceMap = useMemo(() => {
    const m = new Map<string, { type: PieceSymbol; color: MultiPlayerSeatColor }>();
    for (const p of snapshot.pieces) m.set(p.cellId, { type: p.type, color: p.color });
    return m;
  }, [snapshot.pieces]);

  const legalMap = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const t of legalTargets) m.set(t.to, t.isCapture);
    return m;
  }, [legalTargets]);

  const checkedSet = useMemo(() => new Set(snapshot.checkedKingCells), [snapshot.checkedKingCells]);

  const hitTestCell = (clientX: number, clientY: number): string | null => {
    const el = document.elementFromPoint(clientX, clientY);
    const cell = el?.closest('[data-board-sq]') as Element | null;
    return cell?.getAttribute('data-board-sq') ?? null;
  };

  const handleCellPointerDown = (
    e: ReactPointerEvent<SVGGElement>,
    cellId: string,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!canDrag) {
      suppressClickRef.current = null;
      return;
    }
    const piece = pieceMap.get(cellId);
    const isLegalTarget = legalMap.has(cellId);
    if (!piece || piece.color !== snapshot.turnColor || isLegalTarget) {
      suppressClickRef.current = null;
      return;
    }

    e.preventDefault();
    const wasSelected = selectedCell === cellId;
    suppressClickRef.current = { cellId, until: performance.now() + 800 };
    if (!wasSelected) {
      onCellClickRef.current(cellId);
    }

    const startX = e.clientX;
    const startY = e.clientY;
    let dragActivated = false;
    let currentOver: string | null = cellId;

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!dragActivated && dist > 7) {
        dragActivated = true;
        document.body.style.cursor = 'grabbing';
        currentOver = hitTestCell(ev.clientX, ev.clientY);
        setDragVisual({
          from: cellId,
          type: piece.type,
          color: piece.color,
          startX: ev.clientX,
          startY: ev.clientY,
          overCell: currentOver,
        });
        return;
      }

      if (dragActivated) {
        if (floatingDragRef.current) {
          floatingDragRef.current.style.transform = `translate3d(${ev.clientX}px, ${ev.clientY}px, 0)`;
        }
        const nextOver = hitTestCell(ev.clientX, ev.clientY);
        if (nextOver !== currentOver) {
          currentOver = nextOver;
          setDragVisual((prev) => (prev ? { ...prev, overCell: nextOver } : prev));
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
      const dropCell = hitTestCell(ev.clientX, ev.clientY);
      setDragVisual(null);
      suppressClickRef.current = { cellId, until: performance.now() + 800 };

      if (!wasDragging) {
        if (wasSelected) onCellClickRef.current(cellId);
        return;
      }

      if (dropCell && dropCell !== cellId) {
        if (onCellDropRef.current) {
          onCellDropRef.current(cellId, dropCell);
        } else {
          onCellClickRef.current(dropCell);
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

  const orient = (pt: [number, number]): [number, number] =>
    flipped ? [-pt[0], -pt[1]] : pt;

  const vfxHex = `#${vfxStyle.primaryColor.toString(16).padStart(6, '0')}`;
  const pieceBoxSize = snapshot.variant === 'three-player' ? 0.145 : 0.125;
  const dotRadius = snapshot.variant === 'three-player' ? 0.026 : 0.024;
  const ringRadius = snapshot.variant === 'three-player' ? 0.056 : 0.054;

  // Frame polygon in normalized coordinates
  const framePoints = useMemo(() => {
    if (snapshot.variant === 'three-player') {
      const s = 1.06;
      const s3 = (Math.sqrt(3) / 2) * s;
      const pts: [number, number][] = [
        [s, 0],
        [0.5 * s, s3],
        [-0.5 * s, s3],
        [-s, 0],
        [-0.5 * s, -s3],
        [0.5 * s, -s3],
      ];
      return pts.map(([x, y]) => `${x},${y}`).join(' ');
    }
    const w = 1.05;
    const inW = (14 / 14) * (4 / 7) + 0.05; // 3/7 -> 4/7 inner arm half width = 4/7 = 0.5714
    const arm = 4 / 7 + 0.05;
    const pts: [number, number][] = [
      [-arm, w],
      [arm, w],
      [arm, arm],
      [w, arm],
      [w, -arm],
      [arm, -arm],
      [arm, -w],
      [-arm, -w],
      [-arm, -arm],
      [-w, -arm],
      [-w, arm],
      [-arm, arm],
    ];
    void inW;
    return pts.map(([x, y]) => `${x},${y}`).join(' ');
  }, [snapshot.variant]);

  // Seat back-edge accent segments
  const seatEdges = useMemo(() => {
    if (snapshot.variant === 'three-player') {
      const s3 = Math.sqrt(3) / 2;
      const raw: Array<{ a: [number, number]; b: [number, number]; hex: string }> = [
        { a: [-0.5, s3], b: [0.5, s3], hex: '#f8fafc' },
        { a: [-0.5, -s3], b: [-1, 0], hex: '#dc2626' },
        { a: [1, 0], b: [0.5, -s3], hex: '#27272a' },
      ];
      return raw.map((seg) => ({
        a: orient(seg.a),
        b: orient(seg.b),
        hex: seg.hex,
      }));
    }
    const arm = 4 / 7;
    const raw: Array<{ a: [number, number]; b: [number, number]; hex: string }> = [
      { a: [-arm, 1], b: [arm, 1], hex: '#dc2626' },
      { a: [-1, arm], b: [-1, -arm], hex: '#2563eb' },
      { a: [-arm, -1], b: [arm, -1], hex: '#eab308' },
      { a: [1, arm], b: [1, -arm], hex: '#16a34a' },
    ];
    return raw.map((seg) => ({
      a: orient(seg.a),
      b: orient(seg.b),
      hex: seg.hex,
    }));
  }, [flipped, snapshot.variant]);

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full h-full flex items-center justify-center select-none overflow-hidden ${
        isFullscreen ? 'p-2 sm:p-4' : 'p-2 sm:p-3 rounded-xl border border-[#3a3733]'
      }`}
      style={{ background: activeArenaBg.cssBackdrop }}
    >
      <canvas ref={bgCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-0" />

      <svg
        viewBox="-1.12 -1.12 2.24 2.24"
        width={boardPx}
        height={boardPx}
        className="relative z-10 drop-shadow-[0_18px_36px_rgba(0,0,0,0.55)] touch-none"
      >
        <defs>
          <radialGradient id="multiCheckGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.9" />
            <stop offset="65%" stopColor="#ef4444" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer sculpted board frame */}
        <polygon
          points={framePoints}
          fill={theme.frameColor}
          stroke="#11100e"
          strokeWidth="0.015"
          strokeLinejoin="round"
        />

        {/* Board tiles */}
        {cells.map((cell) => {
          const pts = cell.corners.map((c) => orient(c));
          const pointsStr = pts.map(([x, y]) => `${x},${y}`).join(' ');
          const [cx, cy] = orient([cell.cx, cell.cy]);
          const isSelected = selectedCell === cell.id;
          const isLast = snapshot.lastMove?.from === cell.id || snapshot.lastMove?.to === cell.id;
          const isChecked = checkedSet.has(cell.id);
          const isBurst = impactBurstCell === cell.id;
          const isDragOver = dragVisual !== null && dragVisual.overCell === cell.id;
          const p = pieceMap.get(cell.id);
          const isDraggable =
            canDrag && Boolean(p) && p!.color === snapshot.turnColor && !legalMap.has(cell.id);
          const baseColor = cell.isLight ? theme.lightSquare : theme.darkSquare;

          return (
            <g
              key={cell.id}
              data-board-sq={cell.id}
              onPointerDown={(e) => handleCellPointerDown(e, cell.id)}
              onClick={() => {
                if (
                  suppressClickRef.current &&
                  suppressClickRef.current.cellId === cell.id &&
                  performance.now() <= suppressClickRef.current.until
                ) {
                  suppressClickRef.current = null;
                  return;
                }
                suppressClickRef.current = null;
                onCellClick(cell.id);
              }}
              className={
                dragVisual ? 'cursor-grabbing' : isDraggable ? 'cursor-grab' : 'cursor-pointer'
              }
            >
              <polygon
                points={pointsStr}
                fill={baseColor}
                stroke={isDragOver ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.22)'}
                strokeWidth={isDragOver ? '0.014' : '0.004'}
              />
              {(isSelected || isLast) && (
                <polygon
                  points={pointsStr}
                  fill={isSelected ? 'rgba(245, 224, 66, 0.56)' : 'rgba(245, 224, 66, 0.34)'}
                  className="pointer-events-none"
                />
              )}
              {isChecked && (
                <circle cx={cx} cy={cy} r={ringRadius * 1.45} fill="url(#multiCheckGlow)" className="pointer-events-none" />
              )}
              {isBurst && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={ringRadius * 1.5}
                  fill={vfxHex}
                  fillOpacity="0.48"
                  className="pointer-events-none animate-ping"
                />
              )}
            </g>
          );
        })}

        {/* Seat kingdom border accents */}
        {seatEdges.map((edge, idx) => (
          <line
            key={`edge-${idx}`}
            x1={edge.a[0]}
            y1={edge.a[1]}
            x2={edge.b[0]}
            y2={edge.b[1]}
            stroke={edge.hex}
            strokeWidth="0.022"
            strokeLinecap="round"
            className="pointer-events-none"
          />
        ))}

        {/* Pieces */}
        {cells.map((cell) => {
          const p = pieceMap.get(cell.id);
          if (!p || dragVisual?.from === cell.id) return null;
          const [cx, cy] = orient([cell.cx, cell.cy]);
          return (
            <MultiPieceSvg
              key={`piece-${cell.id}`}
              type={p.type}
              color={p.color}
              theme={theme}
              cx={cx}
              cy={cy}
              size={pieceBoxSize}
              isSelected={selectedCell === cell.id}
            />
          );
        })}

        {/* Legal move hints */}
        {cells.map((cell) => {
          if (!legalMap.has(cell.id)) return null;
          const isCapture = legalMap.get(cell.id) === true;
          const [cx, cy] = orient([cell.cx, cell.cy]);
          return isCapture ? (
            <circle
              key={`legal-${cell.id}`}
              cx={cx}
              cy={cy}
              r={ringRadius}
              fill="none"
              stroke="rgba(0,0,0,0.42)"
              strokeWidth="0.015"
              className="pointer-events-none"
            />
          ) : (
            <circle
              key={`legal-${cell.id}`}
              cx={cx}
              cy={cy}
              r={dotRadius}
              fill="rgba(0,0,0,0.34)"
              className="pointer-events-none"
            />
          );
        })}
      </svg>

      {dragVisual && (
        <div
          ref={floatingDragRef}
          className="fixed top-0 left-0 pointer-events-none z-50"
          style={{
            width: `${(pieceBoxSize / 2.24) * boardPx * 1.18}px`,
            height: `${(pieceBoxSize / 2.24) * boardPx * 1.18}px`,
            marginLeft: `${-((pieceBoxSize / 2.24) * boardPx * 1.18) / 2}px`,
            marginTop: `${-((pieceBoxSize / 2.24) * boardPx * 1.18) / 2}px`,
            transform: `translate3d(${dragVisual.startX}px, ${dragVisual.startY}px, 0)`,
            filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.55))',
          }}
        >
          <svg viewBox="0 0 45 45" className="w-full h-full">
            <MultiPieceSvg
              type={dragVisual.type}
              color={dragVisual.color}
              theme={theme}
              cx={22.5}
              cy={22.5}
              size={45}
              isSelected={false}
            />
          </svg>
        </div>
      )}
    </div>
  );
}
