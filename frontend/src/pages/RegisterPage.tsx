import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { Button, Card, Input, Label } from '@/components/ui';

export default function RegisterPage() {
  const { signUp, configured } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setSuccess(null); setLoading(true);
    try {
      await signUp(email, password, fullName);
      setSuccess('Account created. Check your email for confirmation if required by your Supabase settings, then sign in.');
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally { setLoading(false); }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <Card className="p-6">
        <h1 className="text-2xl font-bold text-ink-950">Create account</h1>
        <p className="mt-2 text-sm text-ink-600">Join CivicPulse to report issues, follow updates, and support community reports.</p>

        {!configured && <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-100 text-xs text-amber-800">Supabase Auth is not configured. Set frontend env vars to enable registration.</div>}
        {error && <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-100 text-sm text-red-700">{error}</div>}
        {success && <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-100 text-sm text-emerald-700">{success}</div>}

        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <div><Label htmlFor="name">Full name</Label><Input id="name" value={fullName} onChange={e => setFullName(e.target.value)} required /></div>
          <div><Label htmlFor="email">Email</Label><Input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required /></div>
          <div><Label htmlFor="password">Password</Label><Input id="password" type="password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} required /></div>
          <p className="text-xs text-ink-500">Use at least 8 characters. Your email is not shown publicly.</p>
          <Button type="submit" className="w-full" disabled={loading || !configured}>{loading ? 'Creating account...' : 'Create account'}</Button>
        </form>

        <p className="mt-4 text-sm text-ink-600">Already have an account? <Link to="/login" className="text-brand-800 hover:text-brand-950 font-medium">Sign in</Link></p>
      </Card>
    </div>
  );
}
