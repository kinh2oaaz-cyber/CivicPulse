import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';
import type { Paginated, ReportListItem } from '@/types';
import { Button, Card, EmptyState, Spinner, StatusBadge } from '@/components/ui';
import { MapPin, Plus } from 'lucide-react';

export default function DashboardPage() {
  const { profile } = useAuth();
  const mine = useQuery({ queryKey: ['my-reports'], queryFn: () => api.get<Paginated<ReportListItem>>('/auth/me/reports?page=1&page_size=20') });
  const follows = useQuery({ queryKey: ['my-follows'], queryFn: () => api.get<{ report_ids: string[] }>('/me/follows') });
  const followedReports = useQuery({
    queryKey: ['followed-reports', follows.data?.report_ids],
    enabled: !!follows.data?.report_ids?.length,
    queryFn: async () => {
      const ids = follows.data!.report_ids.slice(0, 10);
      const results = await Promise.all(ids.map(id => api.get<ReportListItem & { id: string }>(`/reports/${id}`).catch(() => null)));
      return results.filter(Boolean) as ReportListItem[];
    }
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-sm font-semibold text-brand-800 mb-2">Citizen dashboard</p>
          <h1 className="text-3xl font-bold text-ink-950">Welcome{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}</h1>
          <p className="mt-2 text-ink-600">Track your reports, followed issues, and community updates.</p>
        </div>
        <Link to="/report/new"><Button><Plus className="h-4 w-4 mr-2" />Report an Issue</Button></Link>
      </div>

      <div className="grid lg:grid-cols-3 gap-5 mb-8">
        <Card className="p-5"><p className="text-sm text-ink-500">My reports</p><p className="mt-2 text-3xl font-bold text-ink-950">{mine.data?.pagination.total ?? '—'}</p></Card>
        <Card className="p-5"><p className="text-sm text-ink-500">Followed issues</p><p className="mt-2 text-3xl font-bold text-ink-950">{follows.data?.report_ids?.length ?? '—'}</p></Card>
        <Card className="p-5"><p className="text-sm text-ink-500">Role</p><p className="mt-2 text-3xl font-bold text-ink-950 capitalize">{profile?.role}</p></Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="font-semibold text-ink-950 mb-4">My reports</h2>
          {mine.isLoading ? <Spinner /> : mine.data?.items.length ? (
            <div className="space-y-3">
              {mine.data.items.map(r => (
                <Link key={r.id} to={`/issues/${r.id}`} className="block border border-ink-100 rounded-lg p-4 hover:border-brand-200">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-ink-900">{r.title}</p>
                      <p className="text-xs text-ink-500 mt-1 flex items-center gap-1"><MapPin className="h-3 w-3" />{r.location_label || 'Mapped location'}</p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                </Link>
              ))}
            </div>
          ) : <EmptyState title="No reports yet" description="When you submit a report, it will appear here with its status." action={<Link to="/report/new"><Button size="sm">Report an Issue</Button></Link>} />}
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold text-ink-950 mb-4">Followed issues</h2>
          {follows.isLoading || followedReports.isLoading ? <Spinner /> : followedReports.data?.length ? (
            <div className="space-y-3">
              {followedReports.data.map(r => (
                <Link key={r.id} to={`/issues/${r.id}`} className="block border border-ink-100 rounded-lg p-4 hover:border-brand-200">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium text-ink-900">{r.title}</p>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="text-xs text-ink-500 mt-1">{r.category_name}</p>
                </Link>
              ))}
            </div>
          ) : <EmptyState title="No followed issues" description="Follow a report to keep track of its progress here." action={<Link to="/explore"><Button size="sm" variant="secondary">Explore issues</Button></Link>} />}
        </Card>
      </div>
    </div>
  );
}
