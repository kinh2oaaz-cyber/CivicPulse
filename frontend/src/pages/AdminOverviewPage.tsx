import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Spinner, Card } from '@/components/ui';
import RoadmapGanttTimeline from '@/components/ui/roadmap-gantt-timeline';
import { ListChecks, CheckCircle2, CircleDot, Flag } from 'lucide-react';

export default function AdminOverviewPage() {
  const overview = useQuery({ queryKey: ['admin-overview'], queryFn: () => api.get<any>('/analytics/admin/overview') });
  const stats = overview.data;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-semibold text-brand-800 mb-2">Administration</p>
        <h1 className="text-3xl font-bold text-ink-950">Admin overview</h1>
        <p className="mt-2 text-ink-600">Operational snapshot and delivery roadmap. Report metrics below are live from the database.</p>
      </div>

      {overview.isLoading ? <Spinner /> : stats && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            ['Total reports', stats.total_reports],
            ['Awaiting review', stats.awaiting_review],
            ['Verified', stats.by_status?.verified ?? 0],
            ['Resolved', stats.resolved_reports],
            ['Moderation (7d)', stats.moderation_actions_7d],
          ].map(([label, value]) => (
            <Card key={String(label)} className="p-4">
              <p className="text-sm text-ink-500">{label}</p>
              <p className="mt-2 text-2xl font-bold text-ink-950">{value as number}</p>
            </Card>
          ))}
        </div>
      )}

      <RoadmapGanttTimeline
        title="CivicPulse Admin Roadmap"
        subtitle="Planning view for operations and platform rollout"
        today="2026-12-29"
        stats={[
          { label: 'Reports', value: String(stats?.total_reports ?? '—'), hint: 'total in system (live)', icon: ListChecks },
          { label: 'Resolved', value: String(stats?.resolved_reports ?? '—'), hint: 'resolved reports (live)', icon: CheckCircle2 },
          { label: 'Awaiting review', value: String(stats?.awaiting_review ?? '—'), hint: 'needs moderator action (live)', icon: CircleDot },
          { label: 'Rollout', value: 'Feb 1', hint: 'planned next milestone', icon: Flag },
        ]}
      />
    </div>
  );
}
