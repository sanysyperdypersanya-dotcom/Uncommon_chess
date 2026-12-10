import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  Flag,
  FlipVertical,
  Handshake,
  Landmark,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
  Undo2,
  Zap,
} from 'lucide-react';
import type { Color } from 'chess.js';
import {
  ARENA_BACKGROUNDS,
  BATTLE_VFX_STYLES,
  BOARD_THEMES,
  BOT_PROFILES,
  GAME_MODES,
  PIECE_ANIMATION_STYLES,
  TIME_CONTROLS,
} from '../data/puzzlesAndModes';
import type {
  ArenaBackgroundId,
  BattleVfxStyleId,
  BoardThemeId,
  CameraPresetId,
  GameModeId,
  MoveHistoryEntry,
  PieceAnimationStyleId,
  TimeControlId,
} from '../types/chess';

export type SidebarTab = 'setup' | 'moves' | 'arena';

interface MatchSidebarProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  selectedMode: GameModeId;
  onSelectMode: (mode: GameModeId) => void;
  selectedBotId: string;
  onSelectBot: (botId: string) => void;
  selectedTimeControl: TimeControlId;
  onSelectTimeControl: (tc: TimeControlId) => void;
  playerColorChoice: Color | 'random';
  onSelectColorChoice: (c: Color | 'random') => void;
  onStartNewGame: () => void;
  moves: MoveHistoryEntry[];
  activePly: number;
  totalPlies: number;
  isReviewing: boolean;
  liveTurn: Color;
  onStepToPly: (ply: number | null) => void;
  onReplayLastMove: () => void;
  isGameOver: boolean;
  canUndo: boolean;
  onUndoMove: () => void;
  onResign: () => void;
  onOfferDraw: () => void;
  onFlipBoard: () => void;
  boardViewMode: '2d' | '3d';
  onSelectBoardViewMode: (view: '2d' | '3d') => void;
  boardThemeId: BoardThemeId;
  onSelectBoardTheme: (id: BoardThemeId) => void;
  vfxStyleId: BattleVfxStyleId;
  onSelectVfxStyle: (id: BattleVfxStyleId) => void;
  pieceAnimStyle: PieceAnimationStyleId;
  onSelectPieceAnimStyle: (id: PieceAnimationStyleId) => void;
  arenaBgId: ArenaBackgroundId;
  onSelectArenaBg: (id: ArenaBackgroundId) => void;
  cameraPreset: CameraPresetId;
  onSelectCameraPreset: (id: CameraPresetId) => void;
  battleCamEnabled: boolean;
  onToggleBattleCam: () => void;
  autoFlipPvp: boolean;
  onToggleAutoFlipPvp: () => void;
}

const CAMERA_PRESETS: { id: CameraPresetId; label: string }[] = [
  { id: 'classic-3d', label: 'Classic 3D' },
  { id: 'dynamic-battle', label: 'Dynamic Battle' },
  { id: 'top-down', label: 'Top-Down (2.5D)' },
  { id: 'cinematic-low', label: 'Cinematic Low' },
];

export function MatchSidebar({
  activeTab,
  onTabChange,
  selectedMode,
  onSelectMode,
  selectedBotId,
  onSelectBot,
  selectedTimeControl,
  onSelectTimeControl,
  playerColorChoice,
  onSelectColorChoice,
  onStartNewGame,
  moves,
  activePly,
  totalPlies,
  isReviewing,
  liveTurn,
  onStepToPly,
  onReplayLastMove,
  isGameOver,
  canUndo,
  onUndoMove,
  onResign,
  onOfferDraw,
  onFlipBoard,
  boardViewMode,
  onSelectBoardViewMode,
  boardThemeId,
  onSelectBoardTheme,
  vfxStyleId,
  onSelectVfxStyle,
  pieceAnimStyle,
  onSelectPieceAnimStyle,
  arenaBgId,
  onSelectArenaBg,
  cameraPreset,
  onSelectCameraPreset,
  battleCamEnabled,
  onToggleBattleCam,
  autoFlipPvp,
  onToggleAutoFlipPvp,
}: MatchSidebarProps) {
  const currentModeMeta = GAME_MODES.find((m) => m.id === selectedMode) ?? GAME_MODES[0];
  const needsBot = selectedMode !== 'local-pvp' && selectedMode !== 'puzzles';
  const showSideChoice = needsBot && selectedMode !== 'three-player' && selectedMode !== 'four-player';

  return (
    <aside className="w-full lg:w-[372px] shrink-0 flex flex-col bg-[#262421] rounded-xl border border-[#35322d] overflow-hidden">
      {/* Top 3-tab selector (Chess.com style) */}
      <div className="grid grid-cols-3 border-b border-[#35322d] bg-[#21201d]">
        <button
          onClick={() => onTabChange('setup')}
          className={`py-3 px-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
            activeTab === 'setup'
              ? 'text-white border-[#81b64c] bg-[#262421]'
              : 'text-[#9c978d] border-transparent hover:text-white'
          }`}
        >
          New Game
        </button>
        <button
          onClick={() => onTabChange('moves')}
          className={`py-3 px-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
            activeTab === 'moves'
              ? 'text-white border-[#81b64c] bg-[#262421]'
              : 'text-[#9c978d] border-transparent hover:text-white'
          }`}
        >
          Moves ({moves.length})
        </button>
        <button
          onClick={() => onTabChange('arena')}
          className={`py-3 px-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
            activeTab === 'arena'
              ? 'text-white border-[#81b64c] bg-[#262421]'
              : 'text-[#9c978d] border-transparent hover:text-white'
          }`}
        >
          Appearance
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === 'setup' && (
          <>
            {/* Mode Selector */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#c7c2b8]">Battle Mode</h3>
                <span className="text-xs text-[#8c877d]">
                  {currentModeMeta.rarity} · {currentModeMeta.category}
                </span>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-[#8c877d] mb-1.5">Common</div>
                <div className="grid grid-cols-2 gap-2">
                  {GAME_MODES.filter((m) => m.id !== 'puzzles' && m.rarity === 'Common').map((mode) => {
                    const active = selectedMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        onClick={() => onSelectMode(mode.id)}
                        className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#34312c] border-[#81b64c] text-white'
                            : 'bg-[#1e1d1a] border-[#35322d] text-[#b5b0a6] hover:border-[#4b4740] hover:text-white'
                        }`}
                      >
                        <div className="text-xs font-bold truncate">{mode.name}</div>
                        <div className="text-[11px] text-[#8c877d] mt-0.5 line-clamp-1">
                          {mode.category}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-[#f59e0b] mb-1.5">Uncommon</div>
                <div className="grid grid-cols-2 gap-2">
                  {GAME_MODES.filter((m) => m.id !== 'puzzles' && m.rarity === 'Uncommon').map((mode) => {
                    const active = selectedMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        onClick={() => onSelectMode(mode.id)}
                        className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#34312c] border-[#81b64c] text-white'
                            : 'bg-[#1e1d1a] border-[#35322d] text-[#b5b0a6] hover:border-[#4b4740] hover:text-white'
                        }`}
                      >
                        <div className="text-xs font-bold truncate">{mode.name}</div>
                        <div className="text-[11px] text-[#8c877d] mt-0.5 line-clamp-1">
                          {mode.category}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs text-[#9c978d] leading-relaxed">
                {currentModeMeta.rulesSummary}
              </p>
            </div>

            {/* Bot Selector */}
            {needsBot && (
              <div>
                <h3 className="text-xs font-bold text-[#c7c2b8] mb-2">AI Opponent</h3>
                <div className="space-y-1.5">
                  {BOT_PROFILES.map((bot) => {
                    const active = selectedBotId === bot.id;
                    return (
                      <button
                        key={bot.id}
                        onClick={() => onSelectBot(bot.id)}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg border transition-colors text-left cursor-pointer ${
                          active
                            ? 'bg-[#34312c] border-[#81b64c]'
                            : 'bg-[#1e1d1a] border-[#35322d] hover:border-[#4b4740]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold text-white shrink-0"
                            style={{ backgroundColor: bot.avatarBg }}
                          >
                            {bot.name[0]}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{bot.name}</div>
                            <div className="text-[11px] text-[#8c877d] truncate">{bot.title}</div>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#d6d2c9] shrink-0">
                          {bot.rating}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Time Control */}
            <div>
              <h3 className="text-xs font-bold text-[#c7c2b8] mb-2">Time Control</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {TIME_CONTROLS.map((tc) => {
                  const active = selectedTimeControl === tc.id;
                  return (
                    <button
                      key={tc.id}
                      onClick={() => onSelectTimeControl(tc.id)}
                      className={`py-2 px-2 rounded-lg border text-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#34312c] border-[#81b64c] text-white'
                          : 'bg-[#1e1d1a] border-[#35322d] text-[#b5b0a6] hover:text-white'
                      }`}
                    >
                      <div className="font-mono text-xs font-bold whitespace-nowrap">{tc.label}</div>
                      <div className="text-[10px] text-[#8c877d]">{tc.category}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Side Choice */}
            {showSideChoice && (
              <div>
                <h3 className="text-xs font-bold text-[#c7c2b8] mb-2">Play As</h3>
                <div className="grid grid-cols-3 gap-2 p-1 rounded-lg bg-[#1e1d1a] border border-[#35322d]">
                  {(
                    [
                      { id: 'w', label: '♔ White' },
                      { id: 'random', label: 'Random' },
                      { id: 'b', label: '♚ Black' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onSelectColorChoice(opt.id)}
                      className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        playerColorChoice === opt.id
                          ? 'bg-[#36332e] text-white'
                          : 'text-[#9c978d] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={onStartNewGame}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#81b64c] hover:bg-[#93c75e] text-[#151910] text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Match</span>
            </button>
          </>
        )}

        {activeTab === 'moves' && (
          <div className="flex flex-col h-full">
            {isReviewing && (
              <div className="mb-3 flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#2e2a1f] border border-[#f59e0b]/45 text-xs">
                <div className="flex items-center gap-1.5 min-w-0 text-[#fde68a]">
                  <Eye className="w-3.5 h-3.5 shrink-0 text-[#f59e0b]" />
                  <span className="truncate font-medium">
                    Inspecting {activePly}/{totalPlies} · Turn: {liveTurn === 'w' ? 'White' : 'Black'}
                  </span>
                </div>
                <button
                  onClick={() => onStepToPly(null)}
                  className="px-2 py-0.5 rounded bg-[#81b64c] hover:bg-[#93c75e] text-[#151910] text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Live
                </button>
              </div>
            )}

            {moves.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
                <Swords className="w-8 h-8 text-[#5c5850] mb-2.5" />
                <p className="text-sm font-semibold text-[#d6d2c9]">Game Ready to Start</p>
                <p className="text-xs text-[#8c877d] mt-1 max-w-[230px]">
                  Click any piece on the board to make the first move.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-lg bg-[#1e1d1a] border border-[#35322d] overflow-hidden">
                  <div className="grid grid-cols-[44px_1fr_1fr] text-[11px] font-semibold text-[#8c877d] px-3 py-2 border-b border-[#302d28]">
                    <span>#</span>
                    <span>White</span>
                    <span>Black</span>
                  </div>
                  <div className="max-h-[300px] overflow-y-auto divide-y divide-[#292723]">
                    {moves.map((row, rowIdx) => {
                      const wPly = row.white?.ply ?? rowIdx * 2 + 1;
                      const bPly = row.black?.ply ?? rowIdx * 2 + 2;
                      const wActive = Boolean(row.white) && activePly === wPly;
                      const bActive = Boolean(row.black) && activePly === bPly;

                      return (
                        <div
                          key={row.moveNumber}
                          className="grid grid-cols-[44px_1fr_1fr] items-center px-3 py-1 text-xs font-mono"
                        >
                          <span className="text-[#78746b]">{row.moveNumber}.</span>
                          {row.white ? (
                            <button
                              type="button"
                              onClick={() => onStepToPly(wPly)}
                              className={`text-left px-1.5 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                                wActive
                                  ? 'bg-[#81b64c]/25 text-[#d9f99d] ring-1 ring-[#81b64c]/50'
                                  : row.white.isCapture
                                    ? 'text-[#f59e0b] hover:bg-[#2a2824]'
                                    : 'text-[#f0efe9] hover:bg-[#2a2824]'
                              }`}
                              title="Inspect position after this move (game turn stays)"
                            >
                              {row.white.san}
                            </button>
                          ) : (
                            <span />
                          )}
                          {row.black ? (
                            <button
                              type="button"
                              onClick={() => onStepToPly(bPly)}
                              className={`text-left px-1.5 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                                bActive
                                  ? 'bg-[#81b64c]/25 text-[#d9f99d] ring-1 ring-[#81b64c]/50'
                                  : row.black.isCapture
                                    ? 'text-[#f59e0b] hover:bg-[#2a2824]'
                                    : 'text-[#d6d2c9] hover:bg-[#2a2824]'
                              }`}
                              title="Inspect position after this move (game turn stays)"
                            >
                              {row.black.san}
                            </button>
                          ) : (
                            <span />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Non-destructive Move History Navigation & Replay */}
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#8c877d] px-0.5">
                    <span>Inspect Moves (turn stays)</span>
                    <span className="font-mono">
                      {activePly}/{totalPlies}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onStepToPly(0)}
                      disabled={activePly <= 0}
                      className="flex items-center justify-center py-2 rounded-lg bg-[#1e1d1a] border border-[#35322d] hover:border-[#4e4a42] disabled:opacity-40 disabled:pointer-events-none text-[#e2dfd7] transition-colors cursor-pointer"
                      title="Jump to starting position"
                    >
                      <ChevronsLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStepToPly(Math.max(0, activePly - 1))}
                      disabled={activePly <= 0}
                      className="flex items-center justify-center py-2 rounded-lg bg-[#1e1d1a] border border-[#35322d] hover:border-[#4e4a42] disabled:opacity-40 disabled:pointer-events-none text-[#e2dfd7] transition-colors cursor-pointer"
                      title="Step back one move (view before opponent moved)"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStepToPly(activePly + 1 >= totalPlies ? null : activePly + 1)}
                      disabled={!isReviewing}
                      className="flex items-center justify-center py-2 rounded-lg bg-[#1e1d1a] border border-[#35322d] hover:border-[#4e4a42] disabled:opacity-40 disabled:pointer-events-none text-[#e2dfd7] transition-colors cursor-pointer"
                      title="Step forward one move (watch move animate)"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStepToPly(null)}
                      disabled={!isReviewing}
                      className="flex items-center justify-center py-2 rounded-lg bg-[#1e1d1a] border border-[#35322d] hover:border-[#81b64c] disabled:opacity-40 disabled:pointer-events-none text-[#e2dfd7] transition-colors cursor-pointer"
                      title="Return to live position"
                    >
                      <ChevronsRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onReplayLastMove}
                      disabled={totalPlies <= 0}
                      className="flex items-center justify-center gap-1 py-2 rounded-lg bg-[#2e2c27] border border-[#454139] hover:border-[#81b64c] disabled:opacity-40 disabled:pointer-events-none text-[11px] font-semibold text-[#f59e0b] transition-colors cursor-pointer"
                      title="Replay the move to see how the opponent moved"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Match Controls */}
            <div className="mt-4 pt-4 border-t border-[#35322d] grid grid-cols-2 gap-2">
              <button
                onClick={onUndoMove}
                disabled={!canUndo || isGameOver}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#302e2a] hover:bg-[#3b3833] disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold text-[#e2dfd7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Take back move (rewinds the actual game turn)"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>

              <button
                onClick={onFlipBoard}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#302e2a] hover:bg-[#3b3833] text-xs font-semibold text-[#e2dfd7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FlipVertical className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>

              <button
                onClick={onOfferDraw}
                disabled={isGameOver}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#302e2a] hover:bg-[#3b3833] disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold text-[#e2dfd7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Handshake className="w-3.5 h-3.5" />
                <span>Draw</span>
              </button>

              <button
                onClick={onResign}
                disabled={isGameOver}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#3d2626] hover:bg-[#522e2e] disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold text-[#fca5a5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Resign</span>
              </button>
            </div>

            <button
              onClick={onStartNewGame}
              className="mt-2.5 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#81b64c] hover:bg-[#93c75e] text-[#151910] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart Match</span>
            </button>
          </div>
        )}

        {activeTab === 'arena' && (
          <>
            {/* 2D vs 3D Board View Switcher */}
            <div>
              <h3 className="text-xs font-bold text-[#c7c2b8] mb-2">Board View</h3>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#1e1d1a] border border-[#35322d]">
                <button
                  onClick={() => onSelectBoardViewMode('2d')}
                  className={`py-2 px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    boardViewMode === '2d'
                      ? 'bg-[#36332e] text-white'
                      : 'text-[#9c978d] hover:text-white'
                  }`}
                >
                  2D (Chess.com)
                </button>
                <button
                  onClick={() => onSelectBoardViewMode('3d')}
                  className={`py-2 px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    boardViewMode === '3d'
                      ? 'bg-[#36332e] text-white'
                      : 'text-[#9c978d] hover:text-white'
                  }`}
                >
                  3D (Arena)
                </button>
              </div>
            </div>

            {/* Material Themes */}
            <div>
              <h3 className="text-xs font-bold text-[#c7c2b8] mb-2">Board & Piece Material</h3>
              <div className="grid grid-cols-2 gap-2">
                {BOARD_THEMES.map((t) => {
                  const active = t.id === boardThemeId;
                  return (
                    <button
                      key={t.id}
                      onClick={() => onSelectBoardTheme(t.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#34312c] border-[#81b64c]'
                          : 'bg-[#1e1d1a] border-[#35322d] hover:border-[#4b4740]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1.5">
                        {t.previewSwatches.map((hex, i) => (
                          <span
                            key={`${t.id}-${i}`}
                            className="w-4 h-4 rounded-sm border border-white/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <div className="text-xs font-semibold text-white truncate">{t.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Arena Background Environments */}
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Landmark className="w-3.5 h-3.5 text-[#d6cfc2]" />
                <h3 className="text-xs font-bold text-[#c7c2b8]">Arena Background</h3>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ARENA_BACKGROUNDS.map((bg) => {
                  const active = bg.id === arenaBgId;
                  return (
                    <button
                      key={bg.id}
                      onClick={() => onSelectArenaBg(bg.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#34312c] border-[#81b64c] text-white'
                          : 'bg-[#1e1d1a] border-[#35322d] text-[#b5b0a6] hover:border-[#4b4740] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0 border border-white/15"
                          style={{ backgroundColor: bg.accentHex }}
                        />
                        <span className="text-xs font-semibold truncate">{bg.name}</span>
                      </div>
                      <div className="text-[11px] text-[#8c877d] line-clamp-1">{bg.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Piece Movement Animations */}
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Zap className="w-3.5 h-3.5 text-[#81b64c]" />
                <h3 className="text-xs font-bold text-[#c7c2b8]">Piece Animation</h3>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PIECE_ANIMATION_STYLES.map((anim) => {
                  const active = anim.id === pieceAnimStyle;
                  return (
                    <button
                      key={anim.id}
                      onClick={() => onSelectPieceAnimStyle(anim.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#34312c] border-[#81b64c] text-white'
                          : 'bg-[#1e1d1a] border-[#35322d] text-[#b5b0a6] hover:border-[#4b4740] hover:text-white'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{anim.name}</div>
                      <div className="text-[11px] text-[#8c877d] mt-0.5 line-clamp-2">{anim.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Capture Battle VFX Style */}
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-[#f59e0b]" />
                <h3 className="text-xs font-bold text-[#c7c2b8]">Capture Battle VFX</h3>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {BATTLE_VFX_STYLES.map((style) => {
                  const active = style.id === vfxStyleId;
                  return (
                    <button
                      key={style.id}
                      onClick={() => onSelectVfxStyle(style.id)}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#34312c] border-[#81b64c] text-white'
                          : 'bg-[#1e1d1a] border-[#35322d] text-[#b5b0a6] hover:text-white'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: style.cssAccent }}
                      />
                      <span className="text-xs font-semibold truncate">{style.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3D Camera Angles */}
            {boardViewMode === '3d' && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Camera className="w-3.5 h-3.5 text-[#81b64c]" />
                  <h3 className="text-xs font-bold text-[#c7c2b8]">3D Camera Angle</h3>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {CAMERA_PRESETS.map((cam) => {
                    const active = cam.id === cameraPreset;
                    return (
                      <button
                        key={cam.id}
                        onClick={() => onSelectCameraPreset(cam.id)}
                        className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#34312c] border-[#81b64c] text-white'
                            : 'bg-[#1e1d1a] border-[#35322d] text-[#b5b0a6] hover:text-white'
                        }`}
                      >
                        {cam.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Toggles */}
            <div className="space-y-2 pt-2 border-t border-[#35322d]">
              {boardViewMode === '3d' && (
                <button
                  onClick={onToggleBattleCam}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#1e1d1a] border border-[#35322d] text-xs font-semibold text-[#e2dfd7] cursor-pointer"
                >
                  <span>Battle Camera Zoom on Capture</span>
                  <span className={battleCamEnabled ? 'text-[#81b64c]' : 'text-[#78746b]'}>
                    {battleCamEnabled ? 'On' : 'Off'}
                  </span>
                </button>
              )}

              <button
                onClick={onToggleAutoFlipPvp}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#1e1d1a] border border-[#35322d] text-xs font-semibold text-[#e2dfd7] cursor-pointer"
              >
                <span>Auto-Flip in Pass & Play</span>
                <span className={autoFlipPvp ? 'text-[#81b64c]' : 'text-[#78746b]'}>
                  {autoFlipPvp ? 'On' : 'Off'}
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
