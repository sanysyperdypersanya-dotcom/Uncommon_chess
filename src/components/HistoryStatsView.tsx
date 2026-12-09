import { Swords, Trash2, Trophy } from 'lucide-react';
import type { MatchRecord } from '../types/chess';

interface HistoryStatsViewProps {
  records: MatchRecord[];
  onClearHistory: () => void;
  onStartPlay: () => void;
}

export function HistoryStatsView({
  records,
  onClearHistory,
  onStartPlay,
}: HistoryStatsViewProps) {
  const wins = records.filter((r) => r.result === 'win').length;
  const draws = records.filter((r) => r.result === 'draw').length;
  const losses = records.filter((r) => r.result === 'loss').length;
  const totalCaptures = records.reduce((sum, r) => sum + r.capturesCount, 0);

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Match Archive & Stats</h1>
            <p className="text-sm text-[#9c978d] mt-1">
              Saved battle results, variant victories, and capture totals
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {records.length > 0 && (
              <button
                onClick={onClearHistory}
                className="flex items-center gap-1.5 py-2 px-3.5 rounded-lg bg-[#2c2a26] border border-[#3d3a35] text-xs font-semibold text-[#fca5a5] hover:bg-[#382b2b] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Archive</span>
              </button>
            )}
            <button
              onClick={onStartPlay}
              className="flex items-center gap-1.5 py-2 px-4 rounded-lg bg-[#81b64c] hover:bg-[#93c75e] text-[#151910] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Go to Arena</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#262421] border border-[#35322d] p-4">
            <div className="text-xs text-[#9c978d]">Wins</div>
            <div className="font-mono text-2xl font-bold text-[#81b64c] mt-1">{wins}</div>
          </div>
          <div className="rounded-xl bg-[#262421] border border-[#35322d] p-4">
            <div className="text-xs text-[#9c978d]">Losses</div>
            <div className="font-mono text-2xl font-bold text-[#f87171] mt-1">{losses}</div>
          </div>
          <div className="rounded-xl bg-[#262421] border border-[#35322d] p-4">
            <div className="text-xs text-[#9c978d]">Draws</div>
            <div className="font-mono text-2xl font-bold text-[#d6d2c9] mt-1">{draws}</div>
          </div>
          <div className="rounded-xl bg-[#262421] border border-[#35322d] p-4">
            <div className="text-xs text-[#9c978d]">Total Captures</div>
            <div className="font-mono text-2xl font-bold text-[#f59e0b] mt-1">{totalCaptures}</div>
          </div>
        </div>

        {/* History List */}
        {records.length === 0 ? (
          <div className="rounded-xl bg-[#262421] border border-[#35322d] p-10 text-center">
            <Trophy className="w-9 h-9 text-[#5c5850] mx-auto mb-3" />
            <h3 className="font-display text-base font-bold text-white">No matches recorded yet</h3>
            <p className="text-xs text-[#9c978d] mt-1 max-w-sm mx-auto">
              Play your first game against a bot or in battle variants and the result will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-[#262421] border border-[#35322d] overflow-hidden">
            <div className="grid grid-cols-[1.2fr_1fr_100px_90px_110px] gap-3 px-4 py-3 border-b border-[#35322d] text-xs font-semibold text-[#8c877d]">
              <span>Mode & Opponent</span>
              <span>Outcome Reason</span>
              <span>Result</span>
              <span>Moves / Captures</span>
              <span className="text-right">Date</span>
            </div>
            <div className="divide-y divide-[#302d28]">
              {records.map((rec) => (
                <div
                  key={rec.id}
                  className="grid grid-cols-[1.2fr_1fr_100px_90px_110px] gap-3 items-center px-4 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{rec.modeName}</div>
                    <div className="text-[#9c978d] truncate">
                      {rec.opponentName} · {rec.playerColor === 'w' ? 'White' : 'Black'}
                    </div>
                  </div>
                  <div className="text-[#c7c2b8] truncate">{rec.reason}</div>
                  <div
                    className={`font-bold ${
                      rec.result === 'win'
                        ? 'text-[#81b64c]'
                        : rec.result === 'loss'
                          ? 'text-[#f87171]'
                          : 'text-[#d6d2c9]'
                    }`}
                  >
                    {rec.result === 'win' ? 'Win' : rec.result === 'loss' ? 'Loss' : 'Draw'}
                  </div>
                  <div className="font-mono text-[#d6d2c9]">
                    {rec.movesCount} / {rec.capturesCount}
                  </div>
                  <div className="text-right font-mono text-[#8c877d]">
                    {new Date(rec.timestamp).toLocaleDateString('en-US')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
