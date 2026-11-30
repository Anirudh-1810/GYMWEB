import { Clock, LayoutDashboard, Plus, Users } from 'lucide-react';
import { StatusFilter } from '../utils/memberLogic';

export type AppSection = 'dashboard' | 'members';

interface MobileBottomNavProps {
  activeSection: AppSection;
  activeFilter: StatusFilter;
  totalCount: number;
  expiringCount: number;
  onSelectSection: (section: AppSection) => void;
  onSelectExpiring: () => void;
  onAddMember: () => void;
}

export function MobileBottomNav({
  activeSection,
  activeFilter,
  totalCount,
  expiringCount,
  onSelectSection,
  onSelectExpiring,
  onAddMember,
}: MobileBottomNavProps) {
  const isMembersAll =
    activeSection === 'members' && activeFilter !== 'expiring_soon';
  const isMembersExpiring =
    activeSection === 'members' && activeFilter === 'expiring_soon';

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden border-t border-slate-200 dark:border-white/[0.09] bg-white/95 dark:bg-[#0B0E13]/95 backdrop-blur-md pb-safe"
    >
      <div className="grid grid-cols-4 h-14">
        <button
          type="button"
          onClick={() => onSelectSection('dashboard')}
          aria-current={activeSection === 'dashboard' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeSection === 'dashboard'
              ? 'text-slate-950 font-semibold dark:text-[#C8FF00]'
              : 'text-slate-600 dark:text-[#8A97AB]'
          }`}
        >
          <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
          <span>Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectSection('members')}
          aria-current={isMembersAll ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isMembersAll
              ? 'text-slate-950 font-semibold dark:text-[#C8FF00]'
              : 'text-slate-600 dark:text-[#8A97AB]'
          }`}
        >
          <Users className="h-5 w-5" aria-hidden="true" />
          <span className="tabular-nums">Members ({totalCount})</span>
        </button>

        <button
          type="button"
          onClick={onSelectExpiring}
          aria-current={isMembersExpiring ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isMembersExpiring
              ? 'text-amber-700 font-semibold dark:text-amber-400'
              : 'text-slate-600 dark:text-[#8A97AB]'
          }`}
        >
          <Clock className="h-5 w-5" aria-hidden="true" />
          <span className="tabular-nums">Expiring ({expiringCount})</span>
        </button>

        <button
          type="button"
          onClick={onAddMember}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-lime-800 dark:text-[#C8FF00]"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          <span>Add</span>
        </button>
      </div>
    </nav>
  );
}
