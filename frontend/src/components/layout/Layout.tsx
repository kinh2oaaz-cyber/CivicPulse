import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MapPin, Bell, LogOut, User, Shield } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import GridDistortion from '@/components/ui/GridDistortion';
import GlowPillNavbar from '@/components/ui/glow-pill-navbar';

function Brand() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/images/civicpulse-logo.png" alt="CivicPulse logo" className="h-10 w-10 rounded-lg object-contain bg-white/70 p-0.5" />
      <div className="leading-none">
        <div className="font-bold text-ink-950 tracking-tight">CivicPulse</div>
        <div className="text-[10px] tracking-[0.18em] text-ink-500 mt-1">COMMUNITY INTELLIGENCE</div>
      </div>
    </span>
  );
}

export function Layout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const reduce = useReducedMotion() ?? false;

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const links = [
    { label: 'Home', href: '/' },
    { label: 'Explore Issues', href: '/explore' },
    { label: 'Community Map', href: '/map' },
    { label: 'About', href: '/about' },
  ];

  return (
    <div className="min-h-screen text-ink-900 flex flex-col relative bg-[#eef4f8]">
      {/* Animated background */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <GridDistortion
          imageSrc="https://images.unsplash.com/photo-1524661135-423995f22d0b?auto=format&fit=crop&w=1800&q=80"
          grid={24}
          radius={0.18}
          strength={0.18}
          relaxation={0.95}
          mode="drag"
          softness={0.6}
          chroma={0.08}
          idle={0.25}
          clickRipple={true}
          intro={true}
        />
        <div className="absolute inset-0 bg-[#f4f8fb]/72" />
      </div>

      <GlowPillNavbar
        logo={<Brand />}
        links={links}
        cta={{ label: 'Report an Issue', href: '/report/new' }}
        rightSlot={profile ? (
          <div className="flex items-center gap-2">
            <Link to="/notifications" className="p-2 text-ink-600 hover:text-ink-950 rounded-lg hover:bg-brand-50" aria-label="Notifications"><Bell className="h-4 w-4" /></Link>
            <Link to="/dashboard" className="text-sm font-medium text-ink-700 hover:text-ink-950 flex items-center gap-1.5 px-2"><User className="h-4 w-4" />{profile.full_name || 'Account'}</Link>
            {(profile.role === 'admin' || profile.role === 'moderator') && <Link to="/cp-48392017" className="text-sm font-medium text-brand-800 hover:text-brand-950 flex items-center gap-1 px-2"><Shield className="h-4 w-4" />Admin</Link>}
            <button onClick={handleSignOut} className="p-2 text-ink-500 hover:text-ink-900 rounded-lg hover:bg-brand-50" aria-label="Sign out"><LogOut className="h-4 w-4" /></button>
          </div>
        ) : (
          <Link to="/login" className="text-sm font-medium text-ink-700 hover:text-ink-950 px-2 py-2">Sign in</Link>
        )}
      />

      <main className="flex-1 relative z-10 overflow-x-clip">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={reduce ? { opacity: 1 } : { opacity: 0, scale: 0.985, y: 18, filter: 'saturate(0.9)' }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0, filter: 'saturate(1)' }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.01, y: -10, filter: 'saturate(0.95)' }}
            transition={{ duration: reduce ? 0.01 : 0.32, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: '50% 8%' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="relative z-10 border-t border-ink-200/50 bg-[#f4f8fb]/70">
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
