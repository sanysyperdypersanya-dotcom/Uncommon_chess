import { useState } from 'react';
import { ArrowRight, CheckCircle2, HelpCircle, RotateCcw, Sparkles } from 'lucide-react';
import { PUZZLES } from '../data/puzzlesAndModes';
import type { PuzzleItem } from '../types/chess';

interface PuzzlesPanelProps {
  currentPuzzle: PuzzleItem;
  puzzleStatus: 'solving' | 'wrong' | 'solved';
  solvedIds: string[];
  streak: number;
  onSelectPuzzle: (puzzle: PuzzleItem) => void;
  onRetryPuzzle: () => void;
  onNextPuzzle: () => void;
}

export function PuzzlesPanel({
  currentPuzzle,
  puzzleStatus,
  solvedIds,
  streak,
  onSelectPuzzle,
  onRetryPuzzle,
  onNextPuzzle,
}: PuzzlesPanelProps) {
  const [showHint, setShowHint] = useState(false);
  const [filter, setFilter] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');

  const filtered = filter === 'All' ? PUZZLES : PUZZLES.filter((p) => p.difficulty === filter);

  return (
    <aside className="w-full lg:w-[372px] shrink-0 flex flex-col bg-[#262421] rounded-xl border border-[#35322d] overflow-hidden">
      <div className="px-4 py-3.5 border-b border-[#35322d] bg-[#21201d] flex items-center justify-between">
        <div>
          <h2 className="font-display text-base font-bold text-white">Tactical Puzzles</h2>
          <p className="text-xs text-[#9c978d] mt-0.5">
            Solved: {solvedIds.length}/{PUZZLES.length} · Streak: {streak}
          </p>
        </div>
        <Sparkles className="w-5 h-5 text-[#f59e0b]" />
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Active Puzzle Card */}
        <div className="rounded-lg bg-[#1e1d1a] border border-[#383530] p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#9c978d] mb-1">
            <span>{currentPuzzle.theme}</span>
            <span>{currentPuzzle.difficulty}</span>
          </div>
          <h3 className="font-display text-base font-bold text-white mb-2">
            {currentPuzzle.title}
          </h3>

          {puzzleStatus === 'solving' && (
            <p className="text-xs text-[#d6d2c9]">
              White to move. Find the best tactical continuation on the board.
            </p>
          )}
          {puzzleStatus === 'wrong' && (
            <p className="text-xs font-semibold text-[#fca5a5]">
              Incorrect move! Try another attacking line.
            </p>
          )}
          {puzzleStatus === 'solved' && (
            <div className="flex items-center gap-2 text-xs font-bold text-[#81b64c]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Great job! Combination solved cleanly.</span>
            </div>
          )}

          {showHint && (
            <div className="mt-3 p-2.5 rounded-md bg-[#2b2924] border border-[#454036] text-xs text-[#e5e1d8]">
              {currentPuzzle.hint}
            </div>
          )}

          <div className="flex items-center gap-2 mt-4">
            {puzzleStatus === 'solved' ? (
              <button
                onClick={() => {
                  setShowHint(false);
                  onNextPuzzle();
                }}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-[#81b64c] hover:bg-[#93c75e] text-[#151910] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Next Puzzle</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <>
                <button
                  onClick={() => setShowHint((v) => !v)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#302e2a] hover:bg-[#3a3732] text-xs font-semibold text-[#e2dfd7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[#f59e0b]" />
                  <span>{showHint ? 'Hide Hint' : 'Hint'}</span>
                </button>
                <button
                  onClick={() => {
                    setShowHint(false);
                    onRetryPuzzle();
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#302e2a] hover:bg-[#3a3732] text-xs font-semibold text-[#e2dfd7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Difficulty Filter Tabs */}
        <div>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#1e1d1a] border border-[#35322d] mb-2.5">
            {(['All', 'Easy', 'Medium', 'Hard'] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setFilter(lvl)}
                className={`py-1.5 px-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === lvl ? 'bg-[#36332e] text-white' : 'text-[#9c978d] hover:text-white'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            {filtered.map((p) => {
              const active = p.id === currentPuzzle.id;
              const isDone = solvedIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => {
                    setShowHint(false);
                    onSelectPuzzle(p);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#34312c] border-[#81b64c]'
                      : 'bg-[#1e1d1a] border-[#35322d] hover:border-[#4b4740]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{p.title}</div>
                    <div className="text-[11px] text-[#8c877d] truncate">
                      {p.theme} · {p.difficulty}
                    </div>
                  </div>
                  {isDone && <CheckCircle2 className="w-4 h-4 text-[#81b64c] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
