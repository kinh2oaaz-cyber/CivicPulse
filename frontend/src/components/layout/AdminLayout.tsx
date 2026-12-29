import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ListChecks, Users, ScrollText, LogOut, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';

const linkCls = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-brand-900 text-white' : 'text-ink-700 hover:bg-brand-50 hover:text-ink-950'}`;

export function AdminLayout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const handleSignOut = async () => { await signOut(); navigate('/'); };

  return (
    <div className="min-h-screen bg-[#eef4f8] text-ink-900">
      <div className="flex min-h-screen">
        <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-ink-200/70 bg-[#f7fbff]">
          <div className="px-5 py-5 border-b border-ink-200/70">
            <Link to="/cp-48392017" className="flex items-center gap-2.5">
              <img src="/images/civicpulse-logo.png" alt="CivicPulse logo" className="h-10 w-10 rounded-lg object-contain bg-white/70 p-0.5" />
              <div className="leading-none">
                <div className="font-bold text-ink-950 tracking-tight">CivicPulse</div>
                <div className="text-[10px] tracking-[0.18em] text-ink-500 mt-1">ADMIN CONSOLE</div>
              </div>
            </Link>
          </div>
          <nav className="flex-1 p-3 space-y-1">
            <NavLink to="/cp-48392017" end className={linkCls}><LayoutDashboard className="h-4 w-4" />Overview</NavLink>
            <NavLink to="/cp-48392017/moderation" className={linkCls}><ListChecks className="h-4 w-4" />Moderation</NavLink>
            {profile?.role === 'admin' && <NavLink to="/cp-48392017/users" className={linkCls}><Users className="h-4 w-4" />Users</NavLink>}
            <NavLink to="/cp-48392017/logs" className={linkCls}><ScrollText className="h-4 w-4" />Moderation Logs</NavLink>
          </nav>
          <div className="p-3 border-t border-ink-200/70 space-y-1">
            <Link to="/" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-700 hover:bg-brand-50"><ArrowLeft className="h-4 w-4" />Back to site</Link>
            <button onClick={handleSignOut} className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-700 hover:bg-brand-50"><LogOut className="h-4 w-4" />Sign out</button>
            <p className="px-3 pt-2 text-xs text-ink-500 truncate">{profile?.full_name || 'Admin'} · {profile?.role}</p>
          </div>
        </aside>

        <div className="flex-1 min-w-0">
          <div className="md:hidden border-b border-ink-200/70 bg-[#f7fbff] px-4 py-3 flex items-center justify-between gap-3">
            <Link to="/cp-48392017" className="font-bold text-ink-950">CivicPulse Admin</Link>
            <div className="flex items-center gap-3 text-sm">
              <Link to="/cp-48392017" className="text-ink-700">Overview</Link>
              <Link to="/cp-48392017/moderation" className="text-ink-700">Moderation</Link>
              <Link to="/" className="text-brand-800">Site</Link>
            </div>
          </div>
          <main className="p-4 sm:p-6 lg:p-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
