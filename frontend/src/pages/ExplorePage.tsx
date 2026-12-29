import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, MapPin, SlidersHorizontal } from 'lucide-react';
import { api } from '@/lib/api';
import type { Category, Paginated, ReportListItem } from '@/types';
import { Button, Card, EmptyState, Input, Select, Spinner, StatusBadge } from '@/components/ui';

const STATUSES = ['', 'submitted', 'under_review', 'verified', 'in_progress', 'resolved', 'rejected'];

export default function ExplorePage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const status = params.get('status') || '';
  const category = params.get('category_id') || '';
  const page = Number(params.get('page') || '1');

  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api.get<Category[]>('/categories') });
  const reports = useQuery({
    queryKey: ['reports', { q: params.get('q') || '', status, category, page }],
    queryFn: () => {
      const sp = new URLSearchParams();
      sp.set('page', String(page));
      sp.set('page_size', '12');
      if (params.get('q')) sp.set('q', params.get('q')!);
      if (status) sp.set('status', status);
      if (category) sp.set('category_id', category);
      return api.get<Paginated<ReportListItem>>(`/reports?${sp.toString()}`);
    },
  });

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    next.set('page', '1');
    setParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-sm font-semibold text-brand-800 mb-2">Community reports</p>
          <h1 className="text-3xl font-bold text-ink-950">Explore issues</h1>
          <p className="mt-2 text-ink-600">Browse documented civic issues and community reports. Filter by status, category, or location keyword.</p>
          <p className="mt-2 text-xs text-ink-500"><span className="font-medium text-brand-800">Currently showing Bangladesh</span> — CivicPulse is designed for communities worldwide; this initial deployment focuses on Bangladesh.</p>
        </div>
        <Link to="/report/new"><Button>Report an Issue</Button></Link>
      </div>

      <Card className="p-4 mb-6">
        <div className="grid md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
              <Input className="pl-9" placeholder="Search by title, description, or location..." value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') update('q', q); }} />
            </div>
          </div>
          <Select value={category} onChange={e => update('category_id', e.target.value)}>
            <option value="">All categories</option>
            {(categories.data || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select value={status} onChange={e => update('status', e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.filter(Boolean).map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </Select>
        </div>
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => update('q', q)}><SlidersHorizontal className="h-4 w-4 mr-1.5" />Apply search</Button>
          {(q || status || category) && <Button size="sm" variant="ghost" onClick={() => { setQ(''); setParams(new URLSearchParams()); }}>Clear</Button>}
        </div>
      </Card>

      {reports.isLoading ? <div className="py-16 flex justify-center"><Spinner /></div> :
       reports.isError ? <EmptyState title="Could not load reports" description={(reports.error as Error).message || 'Check that the backend is running and try again.'} /> :
       !reports.data?.items.length ? <EmptyState title="No reports found" description="Try adjusting filters, or be the first to report an issue in this area." action={<Link to="/report/new"><Button>Report an Issue</Button></Link>} /> : (
        <>
          <p className="text-sm text-ink-500 mb-4">{reports.data.pagination.total} report(s)</p>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {reports.data.items.map(r => (
              <Link key={r.id} to={`/issues/${r.id}`}>
                <Card className="p-5 hover:border-brand-200 transition-colors h-full">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <span className="text-xs font-medium text-brand-800 bg-brand-50 px-2 py-1 rounded">{r.category_name || 'Category'}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <h3 className="font-semibold text-ink-950 line-clamp-2">{r.title}</h3>
                  <p className="mt-2 text-sm text-ink-600 line-clamp-3">{r.description}</p>
                  <div className="mt-4 flex items-center justify-between gap-3 text-xs text-ink-500">
                    <span className="flex items-center gap-1.5 min-w-0"><MapPin className="h-3.5 w-3.5 flex-shrink-0" /><span className="truncate">{r.location_label || 'Mapped location'}</span></span>
                    <span className="flex-shrink-0">{r.support_count} support</span>
                  </div>
                  {r.is_demo && <div className="mt-3"><span className="text-xs text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">Demonstration data</span></div>}
                </Card>
              </Link>
            ))}
          </div>
          <div className="mt-8 flex items-center justify-center gap-3">
            <Button variant="secondary" disabled={page <= 1} onClick={() => update('page', String(page - 1))}>Previous</Button>
            <span className="text-sm text-ink-600">Page {reports.data.pagination.page} of {reports.data.pagination.total_pages}</span>
            <Button variant="secondary" disabled={page >= reports.data.pagination.total_pages} onClick={() => update('page', String(page + 1))}>Next</Button>
          </div>
        </>
      )}
    </div>
  );
}
