import { useParams, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, ThumbsUp, Bell, BellOff, Clock, ArrowLeft, Info } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';
import type { ReportDetail, RelatedReport } from '@/types';
import { Button, Card, EmptyState, Spinner, StatusBadge } from '@/components/ui';
import { MapContainer, TileLayer, CircleMarker } from 'react-leaflet';

export default function IssueDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const qc = useQueryClient();

  const report = useQuery({ queryKey: ['report', id], queryFn: () => api.get<ReportDetail>(`/reports/${id}`), enabled: !!id });
  const related = useQuery({ queryKey: ['related', id], queryFn: () => api.get<RelatedReport[]>(`/intelligence/reports/${id}/related`), enabled: !!id });
  const supportStatus = useQuery({
    queryKey: ['support', id],
    queryFn: () => api.get<{ supported: boolean; support_count: number }>(`/reports/${id}/support`),
    enabled: !!id && !!profile,
  });

  const toggleSupport = useMutation({
    mutationFn: () => api.post<{ supported: boolean; support_count: number }>(`/reports/${id}/support`, {}),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['report', id] }); qc.invalidateQueries({ queryKey: ['support', id] }); },
  });

  const follow = useMutation({
    mutationFn: () => api.post(`/reports/${id}/follow`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['related', id] }),
  });
  const unfollow = useMutation({
    mutationFn: () => api.del(`/reports/${id}/follow`),
  });

  if (report.isLoading) return <div className="py-20 flex justify-center"><Spinner /></div>;
  if (report.isError || !report.data) return <div className="max-w-4xl mx-auto px-4 py-16"><EmptyState title="Report not found" description="This report may have been removed or the link is incorrect." action={<Link to="/explore"><Button variant="secondary">Back to explore</Button></Link>} /></div>;

  const r = report.data;
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link to="/explore" className="inline-flex items-center gap-2 text-sm text-ink-600 hover:text-ink-950 mb-6"><ArrowLeft className="h-4 w-4" /> Back to explore</Link>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-brand-800 bg-brand-50 px-2 py-1 rounded">{r.category_name}</span>
                <StatusBadge status={r.status} />
                {r.is_demo && <span className="text-xs text-amber-700 bg-amber-50 px-2 py-1 rounded">Demonstration data</span>}
                {r.provenance_type === 'public_documented' && <span className="text-xs text-sky-800 bg-sky-50 px-2 py-1 rounded border border-sky-100">Publicly documented report</span>}
              </div>
              <p className="text-xs text-ink-500">{r.provenance_type === 'public_documented' ? 'Documented' : 'Reported'} {new Date(r.created_at).toLocaleString()}</p>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-ink-950">{r.title}</h1>
            <p className="mt-4 text-ink-700 whitespace-pre-wrap leading-relaxed">{r.description}</p>

            <div className="mt-5 flex items-center gap-2 text-sm text-ink-600">
              <MapPin className="h-4 w-4 text-brand-700" />
              <span>{r.location_label || `${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`}</span>
            </div>

            {r.provenance_type === 'public_documented' && (
              <div className="mt-5 rounded-lg border border-sky-100 bg-sky-50/50 p-4 text-sm">
                <p className="font-medium text-ink-950">Source-documented civic issue</p>
                <p className="mt-1 text-ink-700">This entry is based on publicly available reporting/documentation. It is not a citizen-submitted eyewitness report on CivicPulse, and it is not an official government confirmation.</p>
                <dl className="mt-3 space-y-1 text-ink-700">
                  {r.source_name && <div className="flex gap-2"><dt className="text-ink-500 min-w-24">Source</dt><dd>{r.source_name}</dd></div>}
                  {r.source_published_at && <div className="flex gap-2"><dt className="text-ink-500 min-w-24">Published</dt><dd>{new Date(r.source_published_at).toLocaleDateString()}</dd></div>}
                  {r.source_url && <div className="flex gap-2"><dt className="text-ink-500 min-w-24">Original link</dt><dd><a href={r.source_url} target="_blank" rel="noreferrer noopener" className="text-brand-800 underline underline-offset-2">View source</a></dd></div>}
                </dl>
                <p className="mt-3 text-xs text-ink-500">Current condition may have changed since the source was published.</p>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                variant={supportStatus.data?.supported ? 'primary' : 'secondary'}
                onClick={() => profile ? toggleSupport.mutate() : window.location.assign('/login')}
                disabled={toggleSupport.isPending}
              >
                <ThumbsUp className="h-4 w-4 mr-2" /> {supportStatus.data?.supported ? 'Supported' : 'Support'} ({r.support_count})
              </Button>
              {profile ? (
                <>
                  <Button variant="secondary" onClick={() => follow.mutate()} disabled={follow.isPending}><Bell className="h-4 w-4 mr-2" /> Follow</Button>
                  <Button variant="ghost" onClick={() => unfollow.mutate()} disabled={unfollow.isPending}><BellOff className="h-4 w-4 mr-2" /> Unfollow</Button>
                </>
              ) : (
                <Link to="/login"><Button variant="secondary"><Bell className="h-4 w-4 mr-2" /> Sign in to follow</Button></Link>
              )}
            </div>
            {!profile && <p className="mt-3 text-xs text-ink-500">Sign in to support or follow this report.</p>}
          </Card>

          {r.media?.length > 0 && (
            <Card className="p-6">
              <h2 className="font-semibold text-ink-950 mb-4">Evidence</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                {r.media.map(m => (
                  <div key={m.id} className="rounded-lg overflow-hidden border border-ink-100 bg-ink-50">
                    {m.public_url ? (
                      <img src={m.public_url} alt="Report evidence" className="w-full h-64 object-cover" loading="lazy" />
                    ) : (
                      <div className="h-64 flex items-center justify-center text-sm text-ink-500 p-4 text-center">Image stored at {m.storage_path}. Public URL not available (storage may be private or not configured).</div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-6">
            <h2 className="font-semibold text-ink-950 mb-4">Status timeline</h2>
            {r.updates?.length ? (
              <div className="space-y-4">
                {r.updates.map(u => (
                  <div key={u.id} className="flex gap-3">
                    <div className="mt-1 h-8 w-8 rounded-full bg-brand-50 border border-brand-100 flex items-center justify-center flex-shrink-0">
                      <Clock className="h-4 w-4 text-brand-800" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusBadge status={u.status} />
                        <span className="text-xs text-ink-500">{new Date(u.created_at).toLocaleString()}</span>
                      </div>
                      {u.note_public && <p className="text-sm text-ink-700 mt-1">{u.note_public}</p>}
                    </div>
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-ink-500">No updates yet.</p>}
          </Card>

          <Card className="p-6">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h2 className="font-semibold text-ink-950">Potentially related reports</h2>
                <p className="text-sm text-ink-600 mt-1">Rule-based suggestions using distance, category, and keyword overlap. No AI. Not auto-merged.</p>
              </div>
            </div>
            {related.isLoading ? <Spinner /> : related.data?.length ? (
              <div className="space-y-3">
                {related.data.map(rel => (
                  <Link key={rel.relation_id} to={`/issues/${rel.report.id}`} className="block border border-ink-100 rounded-lg p-4 hover:border-brand-200">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-ink-900">{rel.report.title}</p>
                        <p className="text-xs text-ink-500 mt-1">{rel.report.location_label || 'Mapped location'} • {rel.report.category_name}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-sm font-semibold text-brand-800">{Math.round(rel.similarity_score)}%</div>
                        <div className="text-[11px] text-ink-500">score</div>
                      </div>
                    </div>
                    <p className="text-xs text-ink-600 mt-2">{rel.reason_text}</p>
                    <div className="mt-2 flex gap-2 text-[11px] text-ink-500">
                      <span>Geo: {String(rel.score_breakdown.geo_score ?? '-')}</span>
                      <span>Category: {String(rel.score_breakdown.category_score ?? '-')}</span>
                      <span>Keywords: {String(rel.score_breakdown.text_score ?? '-')}</span>
                      <span className="ml-auto capitalize">{rel.review_status}</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="text-sm text-ink-500 bg-ink-50 border border-ink-100 rounded-lg p-4">No related reports found yet. Suggestions appear when nearby reports share category or keywords.</div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-ink-100">
              <h2 className="font-semibold text-ink-950">Location</h2>
              <p className="text-xs text-ink-500 mt-1">Map shows the reported location (not a personal home address).</p>
            </div>
            <div className="h-[280px]">
              <MapContainer center={[r.latitude, r.longitude]} zoom={15} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
                <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <CircleMarker center={[r.latitude, r.longitude]} radius={12} pathOptions={{ color: '#1b344a', fillColor: '#4a84b3', fillOpacity: 0.9 }} />
              </MapContainer>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold text-ink-950 mb-3">Report details</h2>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-ink-500">Status</dt><dd><StatusBadge status={r.status} /></dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink-500">Category</dt><dd className="text-ink-900 text-right">{r.category_name}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink-500">Supporters</dt><dd className="text-ink-900">{r.support_count}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink-500">{r.provenance_type === 'public_documented' ? 'Record type' : 'Reporter'}</dt><dd className="text-ink-900 text-right">{r.provenance_type === 'public_documented' ? 'Publicly documented' : (r.owner_name || 'Community member')}</dd></div>
              {r.verified_at && <div className="flex justify-between gap-4"><dt className="text-ink-500">Verified</dt><dd className="text-ink-900">{new Date(r.verified_at).toLocaleDateString()}</dd></div>}
              {r.resolved_at && <div className="flex justify-between gap-4"><dt className="text-ink-500">Resolved</dt><dd className="text-ink-900">{new Date(r.resolved_at).toLocaleDateString()}</dd></div>}
            </dl>
            <div className="mt-4 p-3 rounded-lg bg-ink-50 border border-ink-100 text-xs text-ink-600 flex gap-2">
              <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <span>CivicPulse is an independent platform. Status updates reflect moderation actions on this platform, not official government confirmation unless stated.</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
