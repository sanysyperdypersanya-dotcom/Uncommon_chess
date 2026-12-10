import { Atom, Box, Crown, Dices, EyeOff, Flame, Play, Shield, ShieldAlert, Sparkles, Swords, Timer, TrendingUp, Users, Wind, Zap } from 'lucide-react';
import { GAME_MODES } from '../data/puzzlesAndModes';
import type { GameModeId, GameModeMeta } from '../types/chess';

interface VariantsCatalogViewProps {
  activeMode: GameModeId;
  onLaunchMode: (modeId: GameModeId) => void;
}

const MODE_ICONS: Record<GameModeId, typeof Swords> = {
  'classic-ai': Swords,
  blitz: Timer,
  'local-pvp': Flame,
  'king-of-the-hill': Crown,
  atomic: Atom,
  'three-check': ShieldAlert,
  chess960: Dices,
  puzzles: Crown,
  'bishop-checkers': Sparkles,
  'chess-4d': Box,
  proletariat: Users,
  mongolian: Wind,
  'hungry-kings': Zap,
  'iron-fist': Shield,
  'masked-setup': EyeOff,
  reformer: TrendingUp,
  'three-player': Users,
  'four-player': Crown,
};

function formatGamesCount(count: number): string {
  return count === 1 ? '1 game' : `${count} games`;
}

export function VariantsCatalogView({ activeMode, onLaunchMode }: VariantsCatalogViewProps) {
  const commonModes = GAME_MODES.filter((m) => m.rarity === 'Common');
  const uncommonModes = GAME_MODES.filter((m) => m.rarity === 'Uncommon');

  const renderModeCard = (mode: GameModeMeta) => {
    const Icon = MODE_ICONS[mode.id];
    const isCurrent = activeMode === mode.id;

    return (
      <div
        key={mode.id}
        className={`flex flex-col justify-between rounded-xl p-5 border transition-colors ${
          isCurrent
            ? 'bg-[#2c2a26] border-[#81b64c]'
            : 'bg-[#262421] border-[#35322d] hover:border-[#4b4740]'
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#1e1d1a] border border-[#383530] flex items-center justify-center shrink-0">
                <Icon
                  className={`w-5 h-5 ${
                    mode.rarity === 'Uncommon' ? 'text-[#f59e0b]' : 'text-[#81b64c]'
                  }`}
                />
              </div>
              <div>
                <div className="text-xs text-[#9c978d]">
                  {mode.rarity} · {mode.category}
                </div>
                <h3 className="font-display text-lg font-bold text-white">{mode.name}</h3>
              </div>
            </div>
          </div>

          <p className="text-sm font-medium text-[#e2dfd7] mb-1.5">{mode.shortDesc}</p>
          <p className="text-xs text-[#9c978d] leading-relaxed">{mode.rulesSummary}</p>
        </div>

        <div className="mt-5 pt-4 border-t border-[#322f2a] flex items-center justify-between gap-3">
          <span className="text-xs font-mono text-[#9c978d]">
            Clock: {mode.defaultTimeControl === 'unlimited' ? 'Unlimited' : mode.defaultTimeControl}
          </span>

          <button
            onClick={() => onLaunchMode(mode.id)}
            className="flex items-center gap-1.5 py-2 px-4 rounded-lg bg-[#81b64c] hover:bg-[#93c75e] text-[#151910] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play Now</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Game Modes & 3D Battle Variants</h1>
          <p className="text-sm text-[#9c978d] mt-1">
            Choose arena rules: standard tournament modes in Common or experimental hybrid variants in Uncommon.
          </p>
        </div>

        {/* Uncommon Section */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[#35322d]">
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-display text-xl font-bold text-[#f59e0b]">Uncommon</h2>
              <span className="text-xs text-[#9c978d]">
                Special hybrid & non-standard rules · {formatGamesCount(uncommonModes.length)}
              </span>
            </div>
            <span className="text-xs text-[#8c877d]">
              Experimental arena modes
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {uncommonModes.map(renderModeCard)}
          </div>
        </section>

        {/* Common Section */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[#35322d]">
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-display text-xl font-bold text-white">Common</h2>
              <span className="text-xs text-[#9c978d]">
                Core tournament & popular chess modes · {formatGamesCount(commonModes.length)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {commonModes.map(renderModeCard)}
          </div>
        </section>
      </div>
    </div>
  );
}
