import {
  Crown,
  Flame,
  History,
  Maximize2,
  Puzzle,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';

export type NavSection = 'play' | 'variants' | 'puzzles' | 'history';

interface LeftSidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  zenMode: boolean;
  onToggleZen: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Crown }[] = [
  { id: 'play', label: 'Play', icon: Swords },
  { id: 'variants', label: 'Variants', icon: Flame },
  { id: 'puzzles', label: 'Puzzles', icon: Puzzle },
  { id: 'history', label: 'Archive', icon: History },
];

export function LeftSidebar({
  activeSection,
  onSelectSection,
  soundEnabled,
  onToggleSound,
  zenMode: _zenMode,
  onToggleZen,
}: LeftSidebarProps) {
  return (
    <>
      {/* Desktop Left Navigation Rail (Chess.com style) */}
      <aside className="hidden lg:flex flex-col w-52 shrink-0 bg-[#262421] border-r border-[#35322d] select-none">
        <div className="px-5 py-5 border-b border-[#35322d]">
          <button
            onClick={() => onSelectSection('play')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <Crown className="w-6 h-6 text-[#81b64c] shrink-0 transition-transform group-hover:scale-105" />
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              ChessArena 3D
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#36332e] text-white'
                    : 'text-[#b5b0a6] hover:bg-[#2f2d28] hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#81b64c]' : 'text-[#8c877d]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#35322d] space-y-1.5">
          <button
            onClick={onToggleSound}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-medium text-[#b5b0a6] hover:bg-[#2f2d28] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#81b64c] shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#8c877d] shrink-0" />
            )}
            <span>{soundEnabled ? 'Sound On' : 'Sound Off'}</span>
          </button>

          <button
            onClick={onToggleZen}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-medium text-[#b5b0a6] hover:bg-[#2f2d28] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-4 h-4 text-[#8c877d] shrink-0" />
            <span>Fullscreen</span>
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Compact Top Bar */}
      <header className="lg:hidden flex items-center justify-between gap-3 px-4 py-2.5 bg-[#262421] border-b border-[#35322d] shrink-0">
        <button
          onClick={() => onSelectSection('play')}
          className="flex items-center gap-2 cursor-pointer"
        >
          <Crown className="w-5 h-5 text-[#81b64c] shrink-0" />
          <span className="font-display text-base font-bold text-white whitespace-nowrap shrink-0">
            ChessArena 3D
          </span>
        </button>

        <nav className="flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectSection(item.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#36332e] text-white'
                    : 'text-[#b5b0a6] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <button
          onClick={onToggleSound}
          aria-label="Toggle sound"
          className="p-2 rounded-md text-[#b5b0a6] hover:bg-[#32302c] hover:text-white shrink-0 cursor-pointer"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4 text-[#81b64c]" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </header>
    </>
  );
}
