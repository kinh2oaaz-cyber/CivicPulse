import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Category, ReportListItem } from '@/types';
import { Button, Card, Select, Spinner, StatusBadge } from '@/components/ui';

function BoundsWatcher({ onChange }: { onChange: (b: { min_lat: number; max_lat: number; min_lng: number; max_lng: number }) => void }) {
  const map = useMapEvents({
    moveend() {
      const b = map.getBounds();
      onChange({ min_lat: b.getSouth(), max_lat: b.getNorth(), min_lng: b.getWest(), max_lng: b.getEast() });
    },
  });
  useEffect(() => {
    const b = map.getBounds();
    onChange({ min_lat: b.getSouth(), max_lat: b.getNorth(), min_lng: b.getWest(), max_lng: b.getEast() });
  }, []);
  return null;
}

const STATUS_COLORS: Record<string, string> = {
  submitted: '#64748b', under_review: '#d97706', verified: '#2563eb', in_progress: '#7c3aed', resolved: '#059669', rejected: '#dc2626'
};

export default function MapPage() {
  const [bounds, setBounds] = useState<{ min_lat: number; max_lat: number; min_lng: number; max_lng: number } | null>(null);
  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');

  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api.get<Category[]>('/categories') });
  const reports = useQuery({
    queryKey: ['map-reports', bounds, status, categoryId],
    enabled: !!bounds,
    queryFn: () => {
      const sp = new URLSearchParams();
      if (bounds) {
        sp.set('min_lat', String(bounds.min_lat));
        sp.set('max_lat', String(bounds.max_lat));
        sp.set('min_lng', String(bounds.min_lng));
        sp.set('max_lng', String(bounds.max_lng));
      }
      if (status) sp.set('status', status);
      if (categoryId) sp.set('category_id', categoryId);
      return api.get<ReportListItem[]>(`/reports/map?${sp.toString()}`);
    },
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-sm font-semibold text-brand-800 mb-2">Geographic view</p>
          <h1 className="text-3xl font-bold text-ink-950">Community map</h1>
          <p className="mt-2 text-ink-600">Explore reported issues by location. Move the map to load reports in the visible area.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/explore"><Button variant="secondary">List view</Button></Link>
          <Link to="/report/new"><Button>Report an Issue</Button></Link>
        </div>
      </div>

      <div className="grid lg:grid-cols-[320px_1fr] gap-5">
        <Card className="p-4 h-fit">
          <h2 className="font-semibold text-ink-950 mb-4">Filters</h2>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">Category</label>
              <Select value={categoryId} onChange={e => setCategoryId(e.target.value)}>
                <option value="">All categories</option>
                {(categories.data || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">Status</label>
              <Select value={status} onChange={e => setStatus(e.target.value)}>
                <option value="">All statuses</option>
                {['submitted','under_review','verified','in_progress','resolved','rejected'].map(s => <option key={s} value={s}>{s.replace(/_/g,' ')}</option>)}
              </Select>
            </div>
          </div>
          <div className="mt-5 pt-4 border-t border-ink-100">
            <p className="text-sm font-medium text-ink-900 mb-2">Map legend</p>
            <div className="space-y-1.5">
              {Object.entries(STATUS_COLORS).map(([k,v]) => (
                <div key={k} className="flex items-center gap-2 text-xs text-ink-600"><span className="h-2.5 w-2.5 rounded-full" style={{ background: v }} />{k.replace(/_/g,' ')}</div>
              ))}
            </div>
          </div>
          <div className="mt-4 text-xs text-ink-500">
            {reports.isLoading ? 'Loading reports...' : `${reports.data?.length || 0} report(s) in current view.`}
            <p className="mt-2">Demonstration records may appear and are labeled on detail pages.</p>
          </div>
        </Card>

        <Card className="overflow-hidden min-h-[520px]">
          <MapContainer center={[23.7808, 90.3790]} zoom={12} style={{ height: '70vh', minHeight: 520, width: '100%' }}>
            <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <BoundsWatcher onChange={setBounds} />
            {(reports.data || []).map(r => (
              <CircleMarker key={r.id} center={[r.latitude, r.longitude]} radius={9} pathOptions={{ color: STATUS_COLORS[r.status] || '#33564c', fillColor: STATUS_COLORS[r.status] || '#4f8473', fillOpacity: 0.75, weight: 2 }}>
                <Popup>
                  <div className="text-sm min-w-[180px]">
                    <p className="font-semibold text-ink-900 mb-1">{r.title}</p>
                    <p className="text-xs text-gray-600 mb-2">{r.category_name} • {r.status.replace(/_/g,' ')}</p>
                    {r.location_label && <p className="text-xs text-gray-600 mb-2">{r.location_label}</p>}
                    <Link to={`/issues/${r.id}`} className="text-brand-700 underline text-xs font-medium">View details</Link>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </Card>
      </div>
    </div>
  );
}
