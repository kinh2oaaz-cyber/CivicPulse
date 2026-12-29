import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { Button, Card, Input, Label } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const { signIn, configured, devSignIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setLoading(true);
    try {
      await signIn(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally { setLoading(false); }
  };

  const resetPassword = async () => {
    setError(null); setResetMsg(null);
    if (!supabase) { setError('Password reset requires Supabase to be configured.'); return; }
    if (!email) { setError('Enter your email first.'); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/login' });
    if (error) setError(error.message); else setResetMsg('Password reset email sent (if the account exists).');
  };

  const handleDev = async (role: 'citizen' | 'moderator' | 'admin') => {
    setError(null); setLoading(true);
    try { await devSignIn(role); navigate(role === 'citizen' ? '/dashboard' : '/admin'); }
    catch (e: any) { setError(e.message || 'Dev sign-in failed. Ensure backend AUTH_DEV_BYPASS=true and backend is running.'); }
    finally { setLoading(false); }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <Card className="p-6">
        <h1 className="text-2xl font-bold text-ink-950">Sign in</h1>
        <p className="mt-2 text-sm text-ink-600">Access your reports, notifications, and community dashboard.</p>

        {!configured && (
          <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-100 text-xs text-amber-800">
            Supabase Auth is not configured in the frontend. You can still use local dev sign-in if the backend has <code>AUTH_DEV_BYPASS=true</code>.
          </div>
        )}

        {error && <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-100 text-sm text-red-700">{error}</div>}
        {resetMsg && <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-100 text-sm text-emerald-700">{resetMsg}</div>}

        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <div><Label htmlFor="email">Email</Label><Input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required /></div>
          <div><Label htmlFor="password">Password</Label><Input id="password" type="password" value={password} onChange={e => setPassword(e.target.value)} required /></div>
          <Button type="submit" className="w-full" disabled={loading || !configured}>{loading ? 'Signing in...' : 'Sign in'}</Button>
        </form>

        <div className="mt-4 flex items-center justify-between text-sm">
          <button type="button" onClick={resetPassword} className="text-brand-800 hover:text-brand-950">Forgot password?</button>
          <Link to="/register" className="text-brand-800 hover:text-brand-950">Create account</Link>
        </div>

        <div className="mt-6 pt-5 border-t border-ink-100">
          <p className="text-xs font-medium text-ink-500 mb-3">Local development access (requires backend dev bypass)</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => handleDev('citizen')} disabled={loading}>Dev Citizen</Button>
            <Button variant="secondary" size="sm" onClick={() => handleDev('moderator')} disabled={loading}>Dev Moderator</Button>
            <Button variant="secondary" size="sm" onClick={() => handleDev('admin')} disabled={loading}>Dev Admin</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
