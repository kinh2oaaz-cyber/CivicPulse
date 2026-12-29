import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { NotificationItem } from '@/types';
import { Button, Card, EmptyState, Spinner } from '@/components/ui';
import { Bell, Check } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function NotificationsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api.get<NotificationItem[]>('/notifications') });
  const markRead = useMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`, {}), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const markAll = useMutation({ mutationFn: () => api.post('/notifications/read-all', {}), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-sm font-semibold text-brand-800 mb-2">Updates</p>
          <h1 className="text-3xl font-bold text-ink-950">Notifications</h1>
          <p className="mt-2 text-ink-600">Status changes and updates for reports you own or follow.</p>
        </div>
        <Button variant="secondary" onClick={() => markAll.mutate()} disabled={markAll.isPending || !q.data?.some(n => !n.is_read)}>
          <Check className="h-4 w-4 mr-2" /> Mark all read
        </Button>
      </div>

      {q.isLoading ? <div className="py-12 flex justify-center"><Spinner /></div> :
       q.isError ? <EmptyState title="Could not load notifications" description={(q.error as Error).message} /> :
       !q.data?.length ? <EmptyState title="No notifications" description="When a report you follow or own is updated, you'll see it here." /> : (
        <div className="space-y-3">
          {q.data.map(n => (
            <Card key={n.id} className={`p-4 ${n.is_read ? 'bg-[#f4f8fb]/80' : 'bg-brand-50/40 border-brand-100'}`}>
              <div className="flex items-start gap-3">
                <div className={`mt-0.5 h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0 ${n.is_read ? 'bg-ink-100' : 'bg-brand-100'}`}>
                  <Bell className={`h-4 w-4 ${n.is_read ? 'text-ink-500' : 'text-brand-800'}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <p className={`text-sm ${n.is_read ? 'text-ink-800' : 'text-ink-950 font-medium'}`}>{n.title}</p>
                    <span className="text-xs text-ink-500 flex-shrink-0">{new Date(n.created_at).toLocaleString()}</span>
                  </div>
                  <p className="text-sm text-ink-600 mt-1">{n.body}</p>
                  <div className="mt-2 flex items-center gap-3">
                    {n.report_id && <Link to={`/issues/${n.report_id}`} className="text-xs font-medium text-brand-800 hover:text-brand-950">View report</Link>}
                    {!n.is_read && <button onClick={() => markRead.mutate(n.id)} className="text-xs text-ink-500 hover:text-ink-800">Mark read</button>}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
