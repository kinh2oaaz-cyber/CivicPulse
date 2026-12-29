import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/lib/api';
import { Card, Input, Label } from '@/components/ui';
import KeycapButton from '@/components/ui/keycap-button';

export default function RegisterPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setLoading(true);
    try {
      await api.post('/auth/register', { email, password, full_name: fullName });
      await signIn(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally { setLoading(false); }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <Card className="p-6">
        <h1 className="text-2xl font-bold text-ink-950">Create account</h1>
        <p className="mt-2 text-sm text-ink-600">Join CivicPulse to report issues, follow updates, and support community reports.</p>

        {error && <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-100 text-sm text-red-700">{error}</div>}

        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <div><Label htmlFor="name">Full name</Label><Input id="name" value={fullName} onChange={e => setFullName(e.target.value)} required /></div>
          <div><Label htmlFor="email">Email</Label><Input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required /></div>
          <div><Label htmlFor="password">Password</Label><Input id="password" type="password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} required /></div>
          <p className="text-xs text-ink-500">Use at least 8 characters. Your email is not shown publicly.</p>
          <KeycapButton type="submit" tone="dark" className="w-full" loading={loading}>Create account</KeycapButton>
        </form>

        <p className="mt-4 text-sm text-ink-600">Already have an account? <Link to="/login" className="text-brand-800 hover:text-brand-950 font-medium">Sign in</Link></p>
      </Card>
    </div>
  );
}
