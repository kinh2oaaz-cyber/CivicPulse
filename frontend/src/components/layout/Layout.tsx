import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { MapPin, Menu, X, Bell, LogOut, User, Shield } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/ui';

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <div className="h-9 w-9 rounded-lg bg-brand-900 flex items-center justify-center">
        <MapPin className="h-5 w-5 text-brand-200" />
      </div>
      <div className="leading-none">
        <div className="font-bold text-ink-950 tracking-tight">CivicPulse</div>
        <div className="text-[10px] tracking-[0.18em] text-ink-500 mt-1">COMMUNITY INTELLIGENCE</div>
      </div>
    </Link>
  );
}

const navLink = ({ isActive }: { isActive: boolean }) =>
  `text-sm font-medium transition-colors ${isActive ? 'text-brand-900' : 'text-ink-600 hover:text-ink-950'}`;

export function Layout() {
  const { profile, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-surface text-ink-900 flex flex-col">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-ink-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Brand />
          <nav className="hidden md:flex items-center gap-6">
            <NavLink to="/" className={navLink} end>Home</NavLink>
            <NavLink to="/explore" className={navLink}>Explore Issues</NavLink>
            <NavLink to="/map" className={navLink}>Community Map</NavLink>
            <NavLink to="/about" className={navLink}>About</NavLink>
          </nav>
          <div className="hidden md:flex items-center gap-3">
            {profile ? (
              <>
                <NavLink to="/notifications" className="p-2 text-ink-600 hover:text-ink-950 rounded-lg hover:bg-ink-50" aria-label="Notifications"><Bell className="h-5 w-5" /></NavLink>
                <NavLink to="/dashboard" className="text-sm font-medium text-ink-700 hover:text-ink-950 flex items-center gap-2">
                  <User className="h-4 w-4" /> {profile.full_name || 'My Account'}
                </NavLink>
                {(profile.role === 'admin' || profile.role === 'moderator') && (
                  <NavLink to="/admin" className="text-sm font-medium text-brand-800 hover:text-brand-950 flex items-center gap-1"><Shield className="h-4 w-4" />Admin</NavLink>
                )}
                <button onClick={handleSignOut} className="p-2 text-ink-500 hover:text-ink-900 rounded-lg hover:bg-ink-50" aria-label="Sign out"><LogOut className="h-4 w-4" /></button>
                <Link to="/report/new"><Button size="sm">Report an Issue</Button></Link>
              </>
            ) : (
              <>
                <Link to="/login" className="text-sm font-medium text-ink-700 hover:text-ink-950">Sign in</Link>
                <Link to="/report/new"><Button size="sm">Report an Issue</Button></Link>
              </>
            )}
          </div>
          <button className="md:hidden p-2 rounded-lg hover:bg-ink-50" onClick={() => setOpen(!open)} aria-label="Toggle menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <div className="md:hidden border-t border-ink-100 bg-white px-4 py-4 space-y-3">
            <NavLink to="/" className="block text-sm font-medium text-ink-700" onClick={() => setOpen(false)}>Home</NavLink>
            <NavLink to="/explore" className="block text-sm font-medium text-ink-700" onClick={() => setOpen(false)}>Explore Issues</NavLink>
            <NavLink to="/map" className="block text-sm font-medium text-ink-700" onClick={() => setOpen(false)}>Community Map</NavLink>
            <NavLink to="/about" className="block text-sm font-medium text-ink-700" onClick={() => setOpen(false)}>About</NavLink>
            {profile ? (
              <>
                <NavLink to="/dashboard" className="block text-sm font-medium text-ink-700" onClick={() => setOpen(false)}>My Dashboard</NavLink>
                <NavLink to="/notifications" className="block text-sm font-medium text-ink-700" onClick={() => setOpen(false)}>Notifications</NavLink>
                {(profile.role === 'admin' || profile.role === 'moderator') && <NavLink to="/admin" className="block text-sm font-medium text-ink-700" onClick={() => setOpen(false)}>Admin</NavLink>}
                <button onClick={() => { handleSignOut(); setOpen(false); }} className="block text-sm font-medium text-ink-700">Sign out</button>
              </>
            ) : (
              <NavLink to="/login" className="block text-sm font-medium text-ink-700" onClick={() => setOpen(false)}>Sign in</NavLink>
            )}
            <Link to="/report/new" onClick={() => setOpen(false)} className="block"><Button className="w-full">Report an Issue</Button></Link>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-ink-100 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-8 w-8 rounded-lg bg-brand-900 flex items-center justify-center"><MapPin className="h-4 w-4 text-brand-200" /></div>
              <span className="font-bold text-ink-950">CivicPulse</span>
            </div>
            <p className="text-sm text-ink-600 max-w-sm">An independent civic reporting and community intelligence platform. Smarter communities. Better cities.</p>
            <p className="text-xs text-ink-500 mt-4">Not an official government complaint portal.</p>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-ink-900 mb-3">Platform</h4>
            <div className="space-y-2 text-sm text-ink-600">
              <Link to="/explore" className="block hover:text-ink-900">Explore Issues</Link>
              <Link to="/map" className="block hover:text-ink-900">Community Map</Link>
              <Link to="/about" className="block hover:text-ink-900">About</Link>
              <Link to="/report/new" className="block hover:text-ink-900">Report an Issue</Link>
            </div>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-ink-900 mb-3">Trust &amp; Legal</h4>
            <div className="space-y-2 text-sm text-ink-600">
              <Link to="/privacy" className="block hover:text-ink-900">Privacy</Link>
              <Link to="/terms" className="block hover:text-ink-900">Terms</Link>
              <a href="https://github.com" className="block hover:text-ink-900" target="_blank" rel="noreferrer">GitHub (placeholder)</a>
            </div>
          </div>
        </div>
        <div className="border-t border-ink-100 py-4 text-center text-xs text-ink-500 px-4">
          © {new Date().getFullYear()} CivicPulse. Built for communities. Demonstration data is labeled where shown.
        </div>
      </footer>
    </div>
  );
}
