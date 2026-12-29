import { Link } from 'react-router-dom';
import { ArrowRight, MapPin, Camera, Users, BarChart3, ShieldCheck, Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { PublicAnalytics, Paginated, ReportListItem } from '@/types';
import { Button, Card, StatusBadge, Spinner } from '@/components/ui';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';

export default function HomePage() {
  const stats = useQuery({ queryKey: ['public-analytics'], queryFn: () => api.get<PublicAnalytics>('/analytics/public') });
  const recent = useQuery({ queryKey: ['recent-reports'], queryFn: () => api.get<Paginated<ReportListItem>>('/reports?page=1&page_size=5&sort=newest') });

  const s = stats.data;
  return (
    <div>
      {/* Hero */}
      <section className="bg-gradient-to-b from-brand-50 to-surface border-b border-ink-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <p className="inline-flex items-center gap-2 text-sm font-medium text-brand-800 bg-brand-100 px-3 py-1 rounded-full mb-5">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-600" /> Independent civic community platform
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-ink-950 leading-[1.1]">
              Your Community. <span className="text-brand-800">Your Voice.</span> Your Impact.
            </h1>
            <p className="mt-5 text-lg text-ink-600 max-w-xl">
              Discover local problems, report civic issues, and help build communities where every concern can be seen and tracked.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/report/new"><Button className="gap-2">Report an Issue <ArrowRight className="h-4 w-4" /></Button></Link>
              <Link to="/map"><Button variant="secondary" className="gap-2"><MapPin className="h-4 w-4" /> Explore Community Map</Button></Link>
            </div>
            <p className="mt-5 text-xs text-ink-500">No AI. No fabricated stats. Real reports, transparent tracking.</p>
          </div>

          <div className="relative">
            <div className="rounded-2xl border border-ink-200 bg-white shadow-soft overflow-hidden">
              <div className="px-4 py-3 border-b border-ink-100 flex items-center justify-between bg-ink-50/60">
                <div className="flex items-center gap-2 text-sm font-medium text-ink-800"><MapPin className="h-4 w-4 text-brand-700" /> Community issue map</div>
                <span className="text-xs text-ink-500">Live data</span>
              </div>
              <div className="h-[340px]">
                <MapContainer center={[23.7808, 90.4070]} zoom={11} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
                  <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                  {(recent.data?.items || []).map(r => (
                    <CircleMarker key={r.id} center={[r.latitude, r.longitude]} radius={8} pathOptions={{ color: '#33564c', fillColor: '#4f8473', fillOpacity: 0.8 }}>
                      <Popup>
                        <div className="text-sm">
                          <p className="font-semibold">{r.title}</p>
                          <p className="text-xs text-gray-600">{r.category_name}</p>
                          <Link to={`/issues/${r.id}`} className="text-brand-700 underline text-xs">View report</Link>
                        </div>
                      </Popup>
                    </CircleMarker>
                  ))}
                </MapContainer>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-brand-800 mb-2">How it works</p>
            <h2 className="text-3xl font-bold text-ink-950">A clear path from report to resolution</h2>
            <p className="mt-3 text-ink-600">CivicPulse turns scattered complaints into organized, location-aware community information.</p>
          </div>
          <div className="mt-10 grid md:grid-cols-3 gap-6">
            {[
              { icon: Camera, title: '1. Report a problem', desc: 'Submit an issue with a photo, category, and location. Manual location selection is always available.' },
              { icon: Users, title: '2. Connect with your community', desc: 'See nearby reports, support issues, and understand what others in your area are experiencing.' },
              { icon: CheckCircle2, title: '3. Track meaningful progress', desc: 'Follow status updates from submission to resolution with a transparent public timeline.' },
            ].map((item) => (
              <Card key={item.title} className="p-6">
                <div className="h-10 w-10 rounded-lg bg-brand-50 border border-brand-100 flex items-center justify-center mb-4">
                  <item.icon className="h-5 w-5 text-brand-800" />
                </div>
                <h3 className="font-semibold text-ink-950">{item.title}</h3>
                <p className="mt-2 text-sm text-ink-600 leading-relaxed">{item.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-14 bg-white border-y border-ink-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-sm font-semibold text-brand-800 mb-2">Community overview</p>
              <h2 className="text-2xl font-bold text-ink-950">Public report snapshot</h2>
            </div>
            <Link to="/explore" className="text-sm font-medium text-brand-800 hover:text-brand-950 flex items-center gap-1">View all <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {stats.isLoading ? <div className="py-8 flex justify-center"><Spinner /></div> : stats.isError ? (
            <div className="text-sm text-ink-600 bg-ink-50 border border-ink-200 rounded-lg p-4">Unable to load public statistics right now. The platform still works for reporting and exploration.</div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total reports', value: s?.total_reports ?? 0 },
                  { label: 'Under review', value: s?.by_status?.under_review ?? 0 },
                  { label: 'Verified', value: s?.by_status?.verified ?? 0 },
                  { label: 'Resolved', value: s?.by_status?.resolved ?? 0 },
                ].map(stat => (
                  <Card key={stat.label} className="p-5">
                    <p className="text-sm text-ink-600">{stat.label}</p>
                    <p className="mt-2 text-3xl font-bold text-ink-950">{stat.value}</p>
                  </Card>
                ))}
              </div>
              <p className="mt-4 text-xs text-ink-500">{s?.notes}</p>
            </>
          )}
        </div>
      </section>

      {/* Civic intelligence */}
      <section className="py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-10 items-start">
          <div>
            <p className="text-sm font-semibold text-brand-800 mb-2">Community intelligence</p>
            <h2 className="text-3xl font-bold text-ink-950">See patterns, not just isolated complaints</h2>
            <p className="mt-4 text-ink-600 leading-relaxed">
              CivicPulse uses transparent, rule-based calculations to connect related reports and highlight recurring local issues. No AI, no black boxes.
            </p>
            <div className="mt-6 space-y-4">
              {[
                { title: 'Related report detection', desc: 'Scores potential matches using geographic distance, category match, and keyword overlap — with a visible breakdown.' },
                { title: 'Recurring area insights', desc: 'SQL-based grouping shows where similar issues are reported repeatedly over time.' },
                { title: 'Transparent moderation', desc: 'Every status change is recorded in a public timeline. Moderators can confirm or dismiss suggested relations.' },
              ].map(x => (
                <div key={x.title} className="flex gap-3">
                  <div className="mt-0.5 h-6 w-6 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0"><Search className="h-3.5 w-3.5 text-brand-800" /></div>
                  <div>
                    <p className="font-medium text-ink-900">{x.title}</p>
                    <p className="text-sm text-ink-600 mt-1">{x.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <Card className="p-6 bg-brand-950 text-white border-brand-900">
            <p className="text-sm text-brand-200 font-medium">How a relation score is calculated</p>
            <div className="mt-5 space-y-4">
              {[
                { label: 'Geographic proximity', value: '35%', note: 'Haversine distance' },
                { label: 'Category match', value: '25%', note: 'Same issue type' },
                { label: 'Keyword overlap', value: '40%', note: 'Shared normalized terms' },
              ].map(row => (
                <div key={row.label}>
                  <div className="flex justify-between text-sm mb-1.5"><span>{row.label}</span><span className="text-brand-200">{row.value}</span></div>
                  <div className="h-2 bg-brand-800 rounded-full"><div className="h-2 bg-brand-300 rounded-full" style={{ width: row.value }} /></div>
                  <p className="text-xs text-brand-300 mt-1">{row.note}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 p-3 rounded-lg bg-brand-900/60 border border-brand-800 text-sm text-brand-100">
              <p className="font-medium text-white mb-1">Example</p>
              “Large pothole near school gate” (Dhanmondi) may be related to “Multiple potholes on bus route” when distance, category, and keywords align. A moderator confirms or dismisses the suggestion.
            </div>
          </Card>
        </div>
      </section>

      {/* Trust */}
      <section className="py-14 bg-ink-50 border-y border-ink-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-8">
            <p className="text-sm font-semibold text-brand-800 mb-2">Trust & transparency</p>
            <h2 className="text-2xl font-bold text-ink-950">Built for accountability, not hype</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              { icon: ShieldCheck, title: 'Moderated status changes', desc: 'Only moderators/admins can verify or resolve reports. Every action is logged.' },
              { icon: BarChart3, title: 'Real data only', desc: 'Dashboards and charts are calculated from database records. Empty states are shown when there is no data.' },
              { icon: AlertTriangle, title: 'Honest limitations', desc: 'CivicPulse is independent and not an official government portal. Demo data is clearly labeled.' },
            ].map(item => (
              <div key={item.title} className="flex gap-3">
                <item.icon className="h-5 w-5 text-brand-800 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium text-ink-900">{item.title}</p>
                  <p className="text-sm text-ink-600 mt-1">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recent reports */}
      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-sm font-semibold text-brand-800 mb-2">Recent community reports</p>
              <h2 className="text-2xl font-bold text-ink-950">What people are reporting</h2>
            </div>
            <Link to="/explore" className="text-sm font-medium text-brand-800 hover:text-brand-950 flex items-center gap-1">Explore all <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {recent.isLoading ? <div className="py-8 flex justify-center"><Spinner /></div> : recent.data?.items?.length ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
              {recent.data.items.slice(0, 3).map(r => (
                <Link key={r.id} to={`/issues/${r.id}`}>
                  <Card className="p-5 hover:border-brand-200 transition-colors h-full">
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <span className="text-xs font-medium text-brand-800 bg-brand-50 px-2 py-1 rounded">{r.category_name}</span>
                      <StatusBadge status={r.status} />
                    </div>
                    <h3 className="font-semibold text-ink-950 line-clamp-2">{r.title}</h3>
                    <p className="mt-2 text-sm text-ink-600 line-clamp-2">{r.description}</p>
                    <div className="mt-4 flex items-center gap-2 text-xs text-ink-500">
                      <MapPin className="h-3.5 w-3.5" />
                      <span className="truncate">{r.location_label || 'Location provided'}</span>
                      {r.is_demo && <span className="ml-auto text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">Demo</span>}
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 border border-dashed border-ink-200 rounded-xl bg-ink-50/50">
              <p className="font-medium text-ink-900">No reports yet</p>
              <p className="mt-2 text-sm text-ink-600">Be the first to report a local issue in your community.</p>
              <div className="mt-4"><Link to="/report/new"><Button>Report an Issue</Button></Link></div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
