import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Color, PieceSymbol } from 'chess.js';
import { ARENA_BACKGROUNDS } from '../data/puzzlesAndModes';
import { FILES_4D, toSquare4DKey } from '../engine/chess4d';
import type {
  ArenaBackgroundId,
  BattleVfxConfig,
  Board4DSnapshot,
  BoardThemeConfig,
  PieceAnimationStyleId,
  Square4DKey,
} from '../types/chess';

interface ChessBoard4D2DProps {
  snapshot: Board4DSnapshot;
  selectedSquare: Square4DKey | null;
  legalTargets: { to: Square4DKey; isCapture: boolean }[];
  flipped: boolean;
  theme: BoardThemeConfig;
  vfxStyle: BattleVfxConfig;
  pieceAnimStyle?: PieceAnimationStyleId;
  arenaBgId?: ArenaBackgroundId;
  isFullscreen?: boolean;
  animateMove?: boolean;
  draggableColor?: Color | null;
  onSquareClick: (sq: Square4DKey) => void;
  onSquareDrop?: (from: Square4DKey, to: Square4DKey) => void;
}

function PieceSvg4D({
  type,
  color,
  theme,
}: {
  type: PieceSymbol;
  color: Color;
  theme: BoardThemeConfig;
}) {
  const fill = color === 'w' ? theme.whitePieceColor : theme.blackPieceColor;
  const stroke = color === 'w' ? '#1c1c1e' : '#111113';
  const detailStroke = color === 'w' ? '#27272a' : '#d4d4d8';
  const ornamentFill = color === 'w' ? theme.whitePieceColor : theme.blackPieceColor;

  return (
    <svg
      viewBox="0 0 45 45"
      className="w-[84%] h-[84%] drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)] select-none pointer-events-none"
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
      {type === 'k' && (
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

export function ChessBoard4D2D({
  snapshot,
  selectedSquare,
  legalTargets,
  flipped,
  theme,
  vfxStyle,
  pieceAnimStyle = 'classic',
  arenaBgId = 'studio',
  isFullscreen = false,
  animateMove = true,
  draggableColor,
  onSquareClick,
  onSquareDrop,
}: ChessBoard4D2DProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [clusterPx, setClusterPx] = useState<number>(360);
  const [impactBurstKey, setImpactBurstKey] = useState<string | null>(null);
  const prevMoveIdRef = useRef<number>(snapshot.lastMove?.id ?? -1);
  const animateMoveRef = useRef(animateMove);
  animateMoveRef.current = animateMove;
  const floatingDragRef = useRef<HTMLDivElement | null>(null);
  const suppressClickRef = useRef<{ key: Square4DKey; until: number } | null>(null);
  const activeDragCleanupRef = useRef<(() => void) | null>(null);
  const onSquareClickRef = useRef(onSquareClick);
  const onSquareDropRef = useRef(onSquareDrop);
  onSquareClickRef.current = onSquareClick;
  onSquareDropRef.current = onSquareDrop;
  const [dragVisual, setDragVisual] = useState<{
    from: Square4DKey;
    type: PieceSymbol;
    color: Color;
    startX: number;
    startY: number;
    overKey: Square4DKey | null;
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

    const updateSize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w <= 0 || h <= 0) return;
      const pad = isFullscreen ? 24 : 18;
      const next = Math.max(230, Math.floor(Math.min(w, h - 22) - pad));
      setClusterPx((prev) => (prev === next ? prev : next));
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  // Brief impact flash on capture or checkmate
  useEffect(() => {
    const lm = snapshot.lastMove;
    if (!lm) {
      prevMoveIdRef.current = -1;
      return;
    }
    if (lm.id === prevMoveIdRef.current) return;
    prevMoveIdRef.current = lm.id;
    if (!animateMoveRef.current) return;
    if (lm.captured || lm.isCheckmate) {
      setImpactBurstKey(lm.to);
      const timer = window.setTimeout(() => setImpactBurstKey(null), 460);
      return () => window.clearTimeout(timer);
    }
  }, [snapshot.lastMove]);

  // Subtle animated ambient canvas backdrop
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

    const motes = Array.from({ length: 30 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.02,
      vy: -(0.015 + Math.random() * 0.03),
      r: 1 + (i % 3) * 0.65,
      phase: i * 0.9,
    }));

    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now * 0.001;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      for (const m of motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < -0.02) m.y = 1.02;
        if (m.x < -0.02) m.x = 1.02;
        if (m.x > 1.02) m.x = -0.02;
        ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 2 + m.phase));
        ctx.fillStyle = activeArenaBg.accentHex;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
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

  const pieceMap = useMemo(() => {
    const m = new Map<Square4DKey, { type: PieceSymbol; color: Color }>();
    for (const p of snapshot.pieces) {
      m.set(p.key, { type: p.type, color: p.color });
    }
    return m;
  }, [snapshot.pieces]);

  const legalMap = useMemo(() => {
    const m = new Map<Square4DKey, boolean>();
    for (const t of legalTargets) m.set(t.to, t.isCapture);
    return m;
  }, [legalTargets]);

  const effectiveDraggableColor =
    draggableColor === undefined ? snapshot.turn : draggableColor;

  const hitTestSquare4D = (clientX: number, clientY: number): Square4DKey | null => {
    const el = document.elementFromPoint(clientX, clientY);
    const cell = el?.closest('[data-board-sq]') as HTMLElement | null;
    return (cell?.dataset.boardSq as Square4DKey | undefined) ?? null;
  };

  const handleSquarePointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    key: Square4DKey,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const piece = pieceMap.get(key);
    const isLegalTarget = legalMap.has(key);
    if (
      !piece ||
      effectiveDraggableColor === null ||
      piece.color !== effectiveDraggableColor ||
      isLegalTarget
    ) {
      suppressClickRef.current = null;
      return;
    }

    e.preventDefault();
    const wasSelected = selectedSquare === key;
    suppressClickRef.current = { key, until: performance.now() + 800 };
    if (!wasSelected) {
      onSquareClickRef.current(key);
    }

    const startX = e.clientX;
    const startY = e.clientY;
    let dragActivated = false;
    let currentOver: Square4DKey | null = key;

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!dragActivated && dist > 7) {
        dragActivated = true;
        document.body.style.cursor = 'grabbing';
        currentOver = hitTestSquare4D(ev.clientX, ev.clientY);
        setDragVisual({
          from: key,
          type: piece.type,
          color: piece.color,
          startX: ev.clientX,
          startY: ev.clientY,
          overKey: currentOver,
        });
        return;
      }

      if (dragActivated) {
        if (floatingDragRef.current) {
          floatingDragRef.current.style.transform = `translate3d(${ev.clientX}px, ${ev.clientY}px, 0)`;
        }
        const nextOver = hitTestSquare4D(ev.clientX, ev.clientY);
        if (nextOver !== currentOver) {
          currentOver = nextOver;
          setDragVisual((prev) => (prev ? { ...prev, overKey: nextOver } : prev));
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
      const dropKey = hitTestSquare4D(ev.clientX, ev.clientY);
      setDragVisual(null);
      suppressClickRef.current = { key, until: performance.now() + 800 };

      if (!wasDragging) {
        if (wasSelected) onSquareClickRef.current(key);
        return;
      }

      if (dropKey && dropKey !== key) {
        if (onSquareDropRef.current) {
          onSquareDropRef.current(key, dropKey);
        } else {
          onSquareClickRef.current(dropKey);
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

  const rows = flipped ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0];
  const cols = flipped ? [4, 3, 2, 1, 0] : [0, 1, 2, 3, 4];

  // Arrange 4 slices into a 2x2 tesseract map
  const slices: Array<{ z: number; w: number; label: string }> = flipped
    ? [
        { z: 0, w: 1, label: 'W1 · Z0' },
        { z: 0, w: 0, label: 'W0 · Z0' },
        { z: 1, w: 1, label: 'W1 · Z1' },
        { z: 1, w: 0, label: 'W0 · Z1' },
      ]
    : [
        { z: 1, w: 0, label: 'W0 · Z1' },
        { z: 1, w: 1, label: 'W1 · Z1' },
        { z: 0, w: 0, label: 'W0 · Z0' },
        { z: 0, w: 1, label: 'W1 · Z0' },
      ];

  const vfxColor = `#${vfxStyle.primaryColor.toString(16).padStart(6, '0')}`;
  const animDurationClass =
    pieceAnimStyle === 'lightning-dash'
      ? 'duration-150'
      : pieceAnimStyle === 'heroic-leap' || pieceAnimStyle === 'meteor-slam'
        ? 'duration-300'
        : 'duration-200';

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full h-full flex flex-col items-center justify-center select-none overflow-hidden ${
        isFullscreen ? 'p-2 sm:p-4' : 'p-2 sm:p-3 rounded-xl border border-[#3a3733]'
      }`}
      style={{ background: activeArenaBg.cssBackdrop }}
    >
      <canvas ref={bgCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-0" />

      {/* Quiet dimension legend above the 2x2 hyper-grid */}
      <div className="relative z-10 flex items-center justify-center gap-3 text-[11px] font-mono text-[#d6cfc2] mb-1.5 whitespace-nowrap">
        <span>4D Planes (5×5×2×2)</span>
        <span aria-hidden="true">·</span>
        <span>Z — layer height</span>
        <span aria-hidden="true">·</span>
        <span>W — parallel dimension</span>
      </div>

      <div
        className="relative z-10 grid grid-cols-2 grid-rows-2 gap-2.5 sm:gap-3.5 shrink-0"
        style={{ width: `${clusterPx}px`, height: `${clusterPx}px` }}
      >
        {slices.map(({ z, w, label }) => {
          const isLastFromSlice =
            snapshot.lastMove?.fromCoord.z === z && snapshot.lastMove?.fromCoord.w === w;
          const isLastToSlice =
            snapshot.lastMove?.toCoord.z === z && snapshot.lastMove?.toCoord.w === w;

          return (
            <div
              key={`slice-${z}-${w}`}
              className="flex flex-col rounded-lg overflow-hidden shadow-xl border-2 bg-[#1c1b18]"
              style={{
                borderColor:
                  isLastToSlice || isLastFromSlice ? '#81b64c' : theme.frameColor,
              }}
            >
              <div className="flex items-center justify-between px-2 py-0.5 bg-[#191815] border-b border-white/10 text-[10px] font-mono font-bold text-[#d6cfc2]">
                <span>{label}</span>
                <span className="text-[#8c877d]">{z === 1 ? 'Upper' : 'Lower'}</span>
              </div>

              <div className="flex-1 grid grid-cols-5 grid-rows-5 w-full h-full touch-none">
                {rows.map((y, visRow) =>
                  cols.map((x, visCol) => {
                    const key = toSquare4DKey({ x, y, z, w });
                    const isLight = (x + y + z + w) % 2 === 1;
                    const baseBg = isLight ? theme.lightSquare : theme.darkSquare;
                    const coordColor = isLight ? theme.darkSquare : theme.lightSquare;
                    const piece = pieceMap.get(key);
                    const isSelected = selectedSquare === key;
                    const isLastFrom = snapshot.lastMove?.from === key;
                    const isLastTo = snapshot.lastMove?.to === key;
                    const isLegal = legalMap.has(key);
                    const isCapture = legalMap.get(key) === true;
                    const isChecked = snapshot.checkedKingSquare === key;
                    const isDefeated = snapshot.defeatedKingSquare === key;
                    const isBurst = impactBurstKey === key;
                    const isDragSource = dragVisual?.from === key;
                    const isDragOver = dragVisual !== null && dragVisual.overKey === key;
                    const isDraggable =
                      Boolean(piece) &&
                      effectiveDraggableColor !== null &&
                      piece!.color === effectiveDraggableColor &&
                      !isLegal;

                    return (
                      <button
                        key={key}
                        type="button"
                        data-board-sq={key}
                        onPointerDown={(e) => handleSquarePointerDown(e, key)}
                        onKeyDown={() => {
                          suppressClickRef.current = null;
                        }}
                        onClick={() => {
                          if (
                            suppressClickRef.current &&
                            suppressClickRef.current.key === key &&
                            performance.now() <= suppressClickRef.current.until
                          ) {
                            suppressClickRef.current = null;
                            return;
                          }
                          suppressClickRef.current = null;
                          onSquareClick(key);
                        }}
                        className={`relative flex items-center justify-center w-full h-full focus:outline-none ${
                          dragVisual ? 'cursor-grabbing' : isDraggable ? 'cursor-grab' : 'cursor-pointer'
                        }`}
                        style={{ backgroundColor: baseBg }}
                      >
                        {(isSelected || isLastFrom || isLastTo) && (
                          <span
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              backgroundColor: isSelected
                                ? 'rgba(245, 224, 66, 0.56)'
                                : 'rgba(245, 224, 66, 0.34)',
                            }}
                          />
                        )}

                        {isChecked && (
                          <span
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background:
                                'radial-gradient(circle, rgba(239,68,68,0.88) 0%, rgba(239,68,68,0.35) 58%, transparent 80%)',
                            }}
                          />
                        )}

                        {isBurst && (
                          <span
                            className="absolute inset-0 pointer-events-none animate-ping"
                            style={{
                              backgroundColor: vfxColor,
                              opacity: 0.45,
                            }}
                          />
                        )}

                        {visCol === 0 && (
                          <span
                            className="absolute top-0.5 left-0.5 text-[8px] sm:text-[9px] font-mono font-bold leading-none pointer-events-none"
                            style={{ color: coordColor }}
                          >
                            {y + 1}
                          </span>
                        )}

                        {visRow === 4 && (
                          <span
                            className="absolute bottom-0.5 right-0.5 text-[8px] sm:text-[9px] font-mono font-bold leading-none pointer-events-none"
                            style={{ color: coordColor }}
                          >
                            {FILES_4D[x]}
                          </span>
                        )}

                        {piece && (
                          <div
                            className={`relative z-10 w-full h-full flex items-center justify-center transition-transform ${animDurationClass} ${
                              isSelected && !isDragSource ? '-translate-y-0.5 scale-110' : ''
                            } ${isDefeated ? 'rotate-90 opacity-70' : ''} ${
                              isDragSource ? 'opacity-0' : ''
                            }`}
                          >
                            <PieceSvg4D type={piece.type} color={piece.color} theme={theme} />
                          </div>
                        )}

                        {isDragOver && (
                          <span
                            className="absolute inset-0 z-20 pointer-events-none"
                            style={{
                              boxShadow: 'inset 0 0 0 2.5px rgba(255, 255, 255, 0.72)',
                            }}
                          />
                        )}

                        {isLegal && !isCapture && (
                          <span className="relative z-20 w-[28%] h-[28%] rounded-full bg-black/28 pointer-events-none" />
                        )}

                        {isLegal && isCapture && (
                          <span className="absolute inset-[7%] z-20 rounded-full border-[3px] border-black/32 pointer-events-none" />
                        )}
                      </button>
                    );
                  }),
                )}
              </div>
            </div>
          );
        })}
      </div>

      {dragVisual && (
        <div
          ref={floatingDragRef}
          className="fixed top-0 left-0 pointer-events-none z-50"
          style={{
            width: `${(clusterPx / 10.5) * 1.15}px`,
            height: `${(clusterPx / 10.5) * 1.15}px`,
            marginLeft: `${-((clusterPx / 10.5) * 1.15) / 2}px`,
            marginTop: `${-((clusterPx / 10.5) * 1.15) / 2}px`,
            transform: `translate3d(${dragVisual.startX}px, ${dragVisual.startY}px, 0)`,
            filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.55))',
          }}
        >
          <div className="w-full h-full flex items-center justify-center">
            <PieceSvg4D type={dragVisual.type} color={dragVisual.color} theme={theme} />
          </div>
        </div>
      )}
    </div>
  );
}
