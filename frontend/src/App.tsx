import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { useAuth } from '@/features/auth/AuthContext';
import HomePage from '@/pages/HomePage';
import ExplorePage from '@/pages/ExplorePage';
import MapPage from '@/pages/MapPage';
import IssueDetailPage from '@/pages/IssueDetailPage';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import ReportIssuePage from '@/pages/ReportIssuePage';
import DashboardPage from '@/pages/DashboardPage';
import NotificationsPage from '@/pages/NotificationsPage';
import AdminPage from '@/pages/AdminPage';
import AdminOverviewPage from '@/pages/AdminOverviewPage';
import AboutPage from '@/pages/AboutPage';
import PrivacyPage from '@/pages/PrivacyPage';
import TermsPage from '@/pages/TermsPage';

function Protected({ children, roles }: { children: JSX.Element; roles?: string[] }) {
  const { profile, loading } = useAuth();
  if (loading) return <div className="min-h-[40vh] flex items-center justify-center text-ink-500">Loading...</div>;
  if (!profile) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(profile.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/issues" element={<ExplorePage />} />
        <Route path="/issues/:id" element={<IssueDetailPage />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/report/new" element={<Protected><ReportIssuePage /></Protected>} />
        <Route path="/dashboard" element={<Protected><DashboardPage /></Protected>} />
        <Route path="/notifications" element={<Protected><NotificationsPage /></Protected>} />
        <Route path="*" element={<div className="max-w-3xl mx-auto px-4 py-20 text-center"><h1 className="text-2xl font-bold text-ink-950">Page not found</h1><p className="mt-2 text-ink-600">The page you requested does not exist.</p></div>} />
      </Route>

      <Route path="/cp-48392017" element={<Protected roles={['admin', 'moderator']}><AdminLayout /></Protected>}>
        <Route index element={<AdminOverviewPage />} />
        <Route path="moderation" element={<AdminPage defaultTab="queue" />} />
        <Route path="users" element={<AdminPage defaultTab="users" />} />
        <Route path="logs" element={<AdminPage defaultTab="logs" />} />
        <Route path="*" element={<Navigate to="/cp-48392017" replace />} />
      </Route>
    </Routes>
  );
}
