import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';
import type { Paginated, Profile, ReportListItem } from '@/types';
import { Button, Card, EmptyState, Input, Select, Spinner, StatusBadge } from '@/components/ui';
import { Link } from 'react-router-dom';

const STATUSES = ['submitted','under_review','verified','in_progress','resolved','rejected'] as const;

export default function AdminPage({ defaultTab = 'queue' }: { defaultTab?: 'queue' | 'relations' | 'users' | 'logs' }) {
  const { profile } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'queue' | 'relations' | 'users' | 'logs'>(defaultTab);
  const [statusFilter, setStatusFilter] = useState('');
  const [q, setQ] = useState('');

  const overview = useQuery({ queryKey: ['admin-overview'], queryFn: () => api.get<any>('/analytics/admin/overview') });
  const queue = useQuery({
    queryKey: ['admin-reports', statusFilter, q],
    queryFn: () => api.get<Paginated<ReportListItem>>(`/admin/reports?page=1&page_size=30${statusFilter ? `&status=${statusFilter}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
    enabled: tab === 'queue',
  });
  const relations = useQuery({ queryKey: ['admin-relations'], queryFn: () => api.get<any[]>('/admin/relations'), enabled: tab === 'relations' });
  const users = useQuery({ queryKey: ['admin-users'], queryFn: () => api.get<Profile[]>('/admin/users'), enabled: tab === 'users' && profile?.role === 'admin' });
  const logs = useQuery({ queryKey: ['admin-logs'], queryFn: () => api.get<any[]>('/admin/moderation-logs'), enabled: tab === 'logs' });

  const updateStatus = useMutation({
    mutationFn: (payload: { id: string; status: string; note_public?: string }) => api.patch(`/admin/reports/${payload.id}/status`, { status: payload.status, note_public: payload.note_public || null }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-reports'] }); qc.invalidateQueries({ queryKey: ['admin-overview'] }); qc.invalidateQueries({ queryKey: ['admin-logs'] }); },
  });
  const reviewRelation = useMutation({
    mutationFn: (payload: { id: string; review_status: string }) => api.post(`/admin/relations/${payload.id}/review`, { review_status: payload.review_status }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-relations'] }); qc.invalidateQueries({ queryKey: ['admin-logs'] }); },
  });
  const updateUser = useMutation({
    mutationFn: (payload: { id: string; role?: string; is_active?: boolean }) => api.patch(`/admin/users/${payload.id}`, payload),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-users'] }); qc.invalidateQueries({ queryKey: ['admin-logs'] }); },
  });

  return (
    <div>
      <div className="mb-8">
        <p className="text-sm font-semibold text-brand-800 mb-2">Administration</p>
        <h1 className="text-3xl font-bold text-ink-950">Moderation & management</h1>
        <p className="mt-2 text-ink-600">Review reports, manage statuses, confirm related-report suggestions, and track moderation actions.</p>
      </div>

      {overview.isLoading ? <Spinner /> : overview.data && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          {[
            ['Total reports', overview.data.total_reports],
            ['Awaiting review', overview.data.awaiting_review],
            ['Verified', overview.data.by_status?.verified ?? 0],
            ['Resolved', overview.data.resolved_reports],
            ['Moderation (7d)', overview.data.moderation_actions_7d],
          ].map(([label, value]) => (
            <Card key={String(label)} className="p-4">
              <p className="text-sm text-ink-500">{label}</p>
              <p className="mt-2 text-2xl font-bold text-ink-950">{value as number}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="flex gap-2 mb-6 flex-wrap">
        {(['queue','relations','users','logs'] as const).map(t => (
          <Button key={t} variant={tab === t ? 'primary' : 'secondary'} size="sm" onClick={() => setTab(t)} disabled={t === 'users' && profile?.role !== 'admin'}>
            {t === 'queue' ? 'Report queue' : t === 'relations' ? 'Related suggestions' : t === 'users' ? 'Users (admin)' : 'Moderation logs'}
          </Button>
        ))}
      </div>

      {tab === 'queue' && (
        <Card className="p-5">
          <div className="flex flex-col md:flex-row gap-3 mb-4">
            <Input placeholder="Search reports..." value={q} onChange={e => setQ(e.target.value)} />
            <Select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="md:w-56">
              <option value="">All statuses</option>
              {STATUSES.map(s => <option key={s} value={s}>{s.replace(/_/g,' ')}</option>)}
            </Select>
          </div>
          {queue.isLoading ? <Spinner /> : queue.data?.items.length ? (
            <div className="space-y-3">
              {queue.data.items.map(r => (
                <div key={r.id} className="border border-ink-100 rounded-lg p-4">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Link to={`/issues/${r.id}`} className="font-medium text-ink-950 hover:text-brand-800">{r.title}</Link>
                        <StatusBadge status={r.status} />
                        {r.is_demo && <span className="text-xs text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">Demo</span>}
                      </div>
                      <p className="text-sm text-ink-600 line-clamp-2">{r.description}</p>
                      <p className="text-xs text-ink-500 mt-2">{r.category_name} • {r.location_label || 'Mapped'} • {new Date(r.created_at).toLocaleString()}</p>
                    </div>
                    <div className="flex gap-2 flex-wrap flex-shrink-0">
                      <Select defaultValue="" onChange={e => { if (e.target.value) updateStatus.mutate({ id: r.id, status: e.target.value }); e.target.value=''; }} className="w-44">
                        <option value="">Update status...</option>
                        {STATUSES.filter(s => s !== r.status).map(s => <option key={s} value={s}>{s.replace(/_/g,' ')}</option>)}
                      </Select>
                    </div>
                  </div>
                  {updateStatus.isError && <p className="mt-2 text-xs text-red-600">{(updateStatus.error as Error).message}</p>}
                </div>
              ))}
            </div>
          ) : <EmptyState title="No reports in queue" description="Reports matching your filters will appear here." />}
        </Card>
      )}

      {tab === 'relations' && (
        <Card className="p-5">
          <h2 className="font-semibold text-ink-950 mb-1">Related report suggestions</h2>
          <p className="text-sm text-ink-600 mb-4">Deterministic suggestions (distance + category + keywords). Confirm or dismiss; reports are never auto-merged.</p>
          {relations.isLoading ? <Spinner /> : relations.data?.length ? (
            <div className="space-y-3">
              {relations.data.map((rel: any) => (
                <div key={rel.id} className="border border-ink-100 rounded-lg p-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-ink-900">Score: {Math.round(rel.similarity_score)}% <span className="text-ink-400 font-normal">• {rel.review_status}</span></p>
                      <p className="text-xs text-ink-600 mt-1">{rel.reason?.reason_text || 'Rule-based match'}</p>
                      <div className="text-xs text-ink-500 mt-2 flex gap-3">
                        <Link to={`/issues/${rel.report_a_id}`} className="text-brand-800 hover:underline">Report A</Link>
                        <Link to={`/issues/${rel.report_b_id}`} className="text-brand-800 hover:underline">Report B</Link>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => reviewRelation.mutate({ id: rel.id, review_status: 'confirmed' })}>Confirm</Button>
                      <Button size="sm" variant="ghost" onClick={() => reviewRelation.mutate({ id: rel.id, review_status: 'dismissed' })}>Dismiss</Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No relation suggestions" description="Suggestions are created when reports are submitted or refreshed." />}
        </Card>
      )}

      {tab === 'users' && (
        <Card className="p-5">
          <h2 className="font-semibold text-ink-950 mb-4">User management</h2>
          {profile?.role !== 'admin' ? <EmptyState title="Admin only" description="Only administrators can manage user roles." /> :
           users.isLoading ? <Spinner /> : users.data?.length ? (
            <div className="space-y-3">
              {users.data.map(u => (
                <div key={u.id} className="border border-ink-100 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink-900">{u.full_name || 'Unnamed user'} <span className="text-xs text-ink-500 font-normal">({u.id.slice(0,8)}…)</span></p>
                    <p className="text-xs text-ink-500 mt-1">Role: {u.role} • {u.is_active ? 'Active' : 'Inactive'}</p>
                  </div>
                  <div className="flex gap-2 items-center">
                    <Select defaultValue={u.role} onChange={e => updateUser.mutate({ id: u.id, role: e.target.value })} className="w-36">
                      {['citizen','moderator','admin'].map(r => <option key={r} value={r}>{r}</option>)}
                    </Select>
                    <Button size="sm" variant="secondary" onClick={() => updateUser.mutate({ id: u.id, is_active: !u.is_active })}>{u.is_active ? 'Deactivate' : 'Activate'}</Button>
                  </div>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No users found" description="Users appear after they sign in." />}
        </Card>
      )}

      {tab === 'logs' && (
        <Card className="p-5">
          <h2 className="font-semibold text-ink-950 mb-4">Moderation log</h2>
          {logs.isLoading ? <Spinner /> : logs.data?.length ? (
            <div className="space-y-3">
              {logs.data.map((l: any) => (
                <div key={l.id} className="border border-ink-100 rounded-lg p-4 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium text-ink-900">{l.action}</p>
                    <span className="text-xs text-ink-500">{new Date(l.created_at).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-ink-600 mt-1">Actor: {l.actor_id?.slice(0,8) || 'system'} {l.report_id ? `• Report: ${l.report_id.slice(0,8)}…` : ''}</p>
                  {l.new_value && <pre className="mt-2 text-xs bg-ink-50 p-2 rounded overflow-auto">{JSON.stringify(l.new_value, null, 2)}</pre>}
                </div>
              ))}
            </div>
          ) : <EmptyState title="No moderation actions yet" description="Status changes and admin actions will appear here." />}
        </Card>
      )}
    </div>
  );
}
