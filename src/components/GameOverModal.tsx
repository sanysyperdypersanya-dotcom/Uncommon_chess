import { RotateCcw, Trophy, X } from 'lucide-react';
import type { GameOverInfo } from '../types/chess';

interface GameOverModalProps {
  info: GameOverInfo;
  movesCount: number;
  capturesCount: number;
  onRematch: () => void;
  onClose: () => void;
}

export function GameOverModal({
  info,
  movesCount,
  capturesCount,
  onRematch,
  onClose,
}: GameOverModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="relative w-full max-w-md rounded-xl bg-[#262421] border border-[#44403a] p-6 shadow-2xl">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-1.5 rounded-md text-[#9c978d] hover:text-white hover:bg-[#35322d] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-3">
          <div
            className={`w-11 h-11 rounded-lg flex items-center justify-center border ${
              info.winner === 'draw'
                ? 'bg-[#33302b] border-[#4b4740] text-[#d6d2c9]'
                : 'bg-[#81b64c]/15 border-[#81b64c]/40 text-[#81b64c]'
            }`}
          >
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-white">{info.title}</h2>
            <p className="text-sm text-[#b5b0a6]">{info.reason}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 my-5">
          <div className="rounded-lg bg-[#1e1d1a] border border-[#35322d] p-3.5">
            <div className="text-xs text-[#9c978d]">Total Moves</div>
            <div className="font-mono text-xl font-bold text-white mt-0.5">{movesCount}</div>
          </div>
          <div className="rounded-lg bg-[#1e1d1a] border border-[#35322d] p-3.5">
            <div className="text-xs text-[#9c978d]">Captures</div>
            <div className="font-mono text-xl font-bold text-[#f59e0b] mt-0.5">{capturesCount}</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onRematch}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#81b64c] hover:bg-[#92c75c] text-[#161a11] text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
          <button
            onClick={onClose}
            className="py-2.5 px-4 rounded-lg bg-[#35322d] hover:bg-[#413d37] text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Board
          </button>
        </div>
      </div>
    </div>
  );
}
