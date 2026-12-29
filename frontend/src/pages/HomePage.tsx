import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, MapPin, Camera, Users, BarChart3, ShieldCheck, Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { PublicAnalytics, Paginated, ReportListItem } from '@/types';
import { Button, Card, StatusBadge, Spinner } from '@/components/ui';
import SnowfallCabinHero from '@/components/ui/snowfall-cabin-hero';
import LightDarkPhoneMockup from '@/components/ui/light-dark-phone-mockup';

function CivicMiniScreen({ dark = false }: { dark?: boolean }) {
  const bg = dark ? '#0c1422' : '#f4f8fc';
  const card = dark ? '#162235' : '#ffffff';
  const ink = dark ? '#eef5fb' : '#102033';
  const soft = dark ? '#9fb3c8' : '#5d7085';
  const accent = dark ? '#8fc5ff' : '#2b557a';
  return (
    <div className="flex h-full flex-col px-4 pb-5 pt-12" style={{ background: bg, color: ink }}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="/images/civicpulse-logo.png" alt="" className="h-6 w-6 rounded object-contain" />
          <span className="text-[11px] font-bold tracking-tight">CivicPulse</span>
        </div>
        <span className="text-[9px] px-2 py-1 rounded-full" style={{ background: dark ? '#1e3450' : '#e8f1f8', color: accent }}>Live</span>
      </div>
      <p className="mt-5 text-[10px] uppercase tracking-[0.2em]" style={{ color: soft }}>Community map</p>
      <p className="mt-1 text-[20px] font-bold leading-tight tracking-tight">Your community,<br />in your pocket.</p>
      <div className="mt-4 rounded-2xl p-3" style={{ background: card, border: `1px solid ${dark ? '#24344a' : '#dbe7f1'}` }}>
        <div className="flex items-center justify-between text-[10px]">
          <span style={{ color: soft }}>Nearby reports</span>
          <span style={{ color: accent }}>View map</span>
        </div>
        <div className="mt-3 space-y-2">
          {['Road damage', 'Street light', 'Drainage issue'].map((t, i) => (
            <div key={t} className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: ['#4a84b3','#7c9ec0','#1b344a'][i] }} />
              <span className="text-[10px]">{t}</span>
              <span className="ml-auto text-[9px]" style={{ color: soft }}>{['0.4 km','1.1 km','2.0 km'][i]}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl p-3" style={{ background: card, border: `1px solid ${dark ? '#24344a' : '#dbe7f1'}` }}>
          <p className="text-[9px]" style={{ color: soft }}>Reports</p>
          <p className="text-lg font-bold">9</p>
        </div>
        <div className="rounded-xl p-3" style={{ background: card, border: `1px solid ${dark ? '#24344a' : '#dbe7f1'}` }}>
          <p className="text-[9px]" style={{ color: soft }}>Resolved</p>
          <p className="text-lg font-bold" style={{ color: accent }}>Live</p>
        </div>
      </div>
      <div className="mt-auto rounded-2xl p-3 text-center text-[11px] font-semibold" style={{ background: accent, color: dark ? '#08131f' : '#ffffff' }}>
        Report an Issue
      </div>
    </div>
  );
}

export default function HomePage() {
  const stats = useQuery({ queryKey: ['public-analytics'], queryFn: () => api.get<PublicAnalytics>('/analytics/public') });
  const recent = useQuery({ queryKey: ['recent-reports'], queryFn: () => api.get<Paginated<ReportListItem>>('/reports?page=1&page_size=5&sort=newest') });

  const navigate = useNavigate();
  const s = stats.data;
  return (
    <div>
      {/* Hero */}
      <SnowfallCabinHero
        word="Your"
        script="Community"
        tagline="Discover local problems, report civic issues, and track real progress on a transparent public map."
        stats={[
          { label: 'Reports', value: String(s?.total_reports ?? '…') },
          { label: 'Map', value: 'Live' },
          { label: 'Tracked', value: String(s?.by_status?.resolved ?? '…') + ' resolved' },
        ]}
        onPrimary={() => navigate('/report/new')}
        onSecondary={() => navigate('/map')}
        right={<LightDarkPhoneMockup light={<CivicMiniScreen />} />}
      />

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
      <section className="py-14 bg-transparent border-y border-ink-200/40">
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
      <section className="py-16 bg-transparent">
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
