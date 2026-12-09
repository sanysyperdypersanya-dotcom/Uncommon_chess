import type { Color, PieceSymbol } from 'chess.js';

interface PromotionModalProps {
  color: Color;
  onSelect: (piece: PieceSymbol) => void;
  onCancel: () => void;
}

const PROMO_OPTIONS: { type: PieceSymbol; label: string; symbolW: string; symbolB: string }[] = [
  { type: 'q', label: 'Queen', symbolW: '♕', symbolB: '♛' },
  { type: 'r', label: 'Rook', symbolW: '♖', symbolB: '♜' },
  { type: 'b', label: 'Bishop', symbolW: '♗', symbolB: '♝' },
  { type: 'n', label: 'Knight', symbolW: '♘', symbolB: '♞' },
];

export function PromotionModal({ color, onSelect, onCancel }: PromotionModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-xl bg-[#262421] border border-[#3d3a35] p-5 shadow-2xl">
        <h3 className="font-display text-lg font-bold text-white mb-1">Pawn Promotion</h3>
        <p className="text-xs text-[#a6a29a] mb-4">Choose a piece to promote to on the back rank</p>

        <div className="grid grid-cols-4 gap-2.5 mb-4">
          {PROMO_OPTIONS.map((opt) => (
            <button
              key={opt.type}
              onClick={() => onSelect(opt.type)}
              className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-lg bg-[#302e2a] border border-[#45413b] hover:border-[#81b64c] hover:bg-[#383530] transition-colors cursor-pointer"
            >
              <span className="text-3xl leading-none text-white">
                {color === 'w' ? opt.symbolW : opt.symbolB}
              </span>
              <span className="text-xs font-medium text-[#d6d2c9] whitespace-nowrap">{opt.label}</span>
            </button>
          ))}
        </div>

        <button
          onClick={onCancel}
          className="w-full py-2 px-4 rounded-lg bg-[#33302b] text-xs font-semibold text-[#b5b0a6] hover:text-white transition-colors cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
