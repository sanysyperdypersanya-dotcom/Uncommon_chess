import type { Color, PieceSymbol } from 'chess.js';
import { Clock, Flame, ShieldAlert } from 'lucide-react';

interface PlayerBarProps {
  name: string;
  subtitle: string;
  color: Color;
  isActiveTurn: boolean;
  isThinking?: boolean;
  capturedPieces: PieceSymbol[];
  materialAdvantage: number;
  timeRemainingSeconds: number | null;
  checksDelivered?: number;
  showChecksCounter?: boolean;
  absorbedAbilities?: PieceSymbol[];
  showAbsorbedAbilities?: boolean;
  avatarBg?: string;
}

const PIECE_UNICODE: Record<PieceSymbol, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  k: '♚',
};

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function PlayerBar({
  name,
  subtitle,
  color,
  isActiveTurn,
  isThinking = false,
  capturedPieces,
  materialAdvantage,
  timeRemainingSeconds,
  checksDelivered = 0,
  showChecksCounter = false,
  absorbedAbilities = [],
  showAbsorbedAbilities = false,
  avatarBg = '#3b3833',
}: PlayerBarProps) {
  const isLowTime = timeRemainingSeconds !== null && timeRemainingSeconds <= 20 && timeRemainingSeconds > 0;

  return (
    <div
      className={`flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-lg border transition-colors ${
        isActiveTurn
          ? 'bg-[#2b2925] border-[#4e4a42]'
          : 'bg-[#23211e] border-[#322f2a]'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-9 h-9 rounded-md flex items-center justify-center text-base font-bold shrink-0 border border-white/10"
          style={{ backgroundColor: avatarBg }}
        >
          <span className={color === 'w' ? 'text-[#f5f1e6]' : 'text-[#18181b] drop-shadow-[0_1px_1px_rgba(255,255,255,0.45)]'}>
            {color === 'w' ? '♔' : '♚'}
          </span>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white truncate">{name}</span>
            <span className="text-xs text-[#9c978d] whitespace-nowrap shrink-0">· {subtitle}</span>
            {isThinking && (
              <span className="text-xs text-[#81b64c] font-medium whitespace-nowrap shrink-0">
                thinking…
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 mt-0.5 min-h-[18px]">
            {capturedPieces.length > 0 && (
              <span className="text-sm leading-none tracking-tight text-[#c7c2b8]">
                {capturedPieces.map((p, idx) => (
                  <span key={`${p}-${idx}`}>{PIECE_UNICODE[p]}</span>
                ))}
              </span>
            )}
            {materialAdvantage > 0 && (
              <span className="text-xs font-mono font-semibold text-[#81b64c]">
                +{materialAdvantage}
              </span>
            )}
            {showChecksCounter && (
              <span className="inline-flex items-center gap-1 text-xs font-mono text-[#f59e0b]">
                <ShieldAlert className="w-3 h-3" />
                Checks: {checksDelivered}/3
              </span>
            )}
            {showAbsorbedAbilities && (
              <span className="inline-flex items-center gap-1 text-xs font-mono text-[#f87171]">
                <Flame className="w-3 h-3" />
                {absorbedAbilities.length > 0
                  ? `Absorbed: ${absorbedAbilities.map((p) => PIECE_UNICODE[p]).join(' ')}`
                  : 'Absorbed: Base King'}
              </span>
            )}
          </div>
        </div>
      </div>

      {timeRemainingSeconds !== null && (
        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded-md font-mono text-base font-bold shrink-0 border ${
            isLowTime
              ? 'bg-[#4a1d1d] border-[#991b1b] text-[#fca5a5]'
              : isActiveTurn
                ? 'bg-[#f0efe9] border-[#f0efe9] text-[#1c1b18]'
                : 'bg-[#1c1b18] border-[#383530] text-[#9c978d]'
          }`}
        >
          <Clock className="w-3.5 h-3.5 opacity-75" />
          <span>{formatClock(timeRemainingSeconds)}</span>
        </div>
      )}
    </div>
  );
}
