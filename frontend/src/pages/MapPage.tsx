import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Category, ReportListItem } from '@/types';
import { Button, Card, Select, Spinner, StatusBadge } from '@/components/ui';
import FoldingPaperMap from '@/components/ui/folding-paper-map';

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
  submitted: '#64748b', under_review: '#d97706', verified: '#2563eb', in_progress: '#7c3aed', resolved: '#2563a8', rejected: '#dc2626'
};

function CommunityPaperMap() {
  const map = (
    <svg viewBox="0 0 800 400" preserveAspectRatio="none">
      <rect width="800" height="400" fill="var(--land)" />
      <path d="M255 118 402 112 396 196 300 214 262 190Z" fill="var(--park)" />
      <path d="M640 246 748 250 752 312 652 306Z" fill="var(--park)" />
      <path d="M8 268 82 264 80 312 6 314Z" fill="var(--park)" />
      <g fill="none" strokeLinecap="round">
        {["M40 0V400","M160 0 164 400","M285 0 280 120","M500 0 505 120","M630 0V400","M760 0 756 400","M0 45H400","M0 160 205 162","M0 262 228 258","M0 362 235 366","M470 45H800","M560 184H800","M560 284H800","M560 372H800"].map((d) => <path key={d} d={d} stroke="var(--lane)" strokeWidth="5" />)}
        <path d="M470-20C440 60 500 130 440 200S330 300 380 420" stroke="var(--water)" strokeWidth="92" />
        <path d="M380 420C330 380 300 400 260 420" stroke="var(--water)" strokeWidth="70" />
        {["M0 92 210 118 420 96 610 140 800 120","M0 212 180 206 330 224","M452 240 640 226 800 236","M0 318 170 300 300 330","M498 338 660 318 800 338","M96 0 112 200 88 400","M232 0 214 214 236 400","M560 0 566 232 548 400","M700 0 690 230 712 400","M420 0 420 96"].map((d) => <path key={d} d={d} stroke="var(--edge)" strokeWidth="15" />)}
        {["M0 92 210 118 420 96 610 140 800 120","M0 212 180 206 330 224","M452 240 640 226 800 236","M0 318 170 300 300 330","M498 338 660 318 800 338","M96 0 112 200 88 400","M232 0 214 214 236 400","M560 0 566 232 548 400","M700 0 690 230 712 400","M420 0 420 96"].map((d) => <path key={d} d={d} stroke="var(--road)" strokeWidth="11" />)}
        <path d="M330 224 452 240M300 330 498 338M420 96 610 140" stroke="var(--edge)" strokeWidth="17" />
        <path d="M330 224 452 240M300 330 498 338M420 96 610 140" stroke="var(--road)" strokeWidth="12" />
      </g>
      <g fill="var(--tree)">
        {[[290,140],[312,168],[340,134],[366,160],[334,188],[384,136],[674,268],[706,288],[728,264],[30,284],[58,296]].map(([x,y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="8" />)}
      </g>
      <g fontSize="15" fontWeight="600" fill="var(--ink)">
        <text x="280" y="106">Central Ward</text>
        <text x="590" y="216">River District</text>
        <text x="20" y="80">North Hills</text>
        <text x="640" y="110">Market Area</text>
      </g>
      <text fontSize="15" fontStyle="italic" fill="var(--ink)" opacity="0.7" transform="translate(372 300) rotate(-62)">River</text>
    </svg>
  );
  return (
    <FoldingPaperMap
      map={map}
      defaultOpen
      cover={{ title: "Community map", text: "Reports, places, and local issues" }}
      places={[
        { name: "Road damage", note: "Potholes and broken roads reported by citizens.", x: 40, y: 42 },
        { name: "Street light", note: "Outages and dark spots flagged for review.", x: 72, y: 60 },
        { name: "Drainage issue", note: "Waterlogging after rain in low-lying streets.", x: 13, y: 26 },
        { name: "Waste hotspot", note: "Garbage accumulation reported near market lanes.", x: 88, y: 34 },
        { name: "Public facility", note: "Damaged benches, signs, and public fixtures.", x: 57, y: 82 },
        { name: "Safety concern", note: "Community-reported public safety infrastructure issue.", x: 21, y: 72 },
      ]}
      looks={[
        { name: "Day", colors: { "--land": "#eef5fb", "--water": "#b8d8ef", "--park": "#d7e8f4", "--tree": "#9fc2dc", "--road": "#ffffff", "--lane": "#dbe7f1", "--edge": "#c7d8e6", "--rail": "#7f96ab", "--ink": "#1b344a", "--pin": "#2b557a" } },
        { name: "Night", colors: { "--land": "#162235", "--water": "#0d1828", "--park": "#1e3144", "--tree": "#3f6a8f", "--road": "#d8e8f6", "--lane": "#2a3d52", "--edge": "#6f8ea8", "--rail": "#8ea7bf", "--ink": "#e8f1f8", "--pin": "#8fc5ff" } },
        { name: "Ink", colors: { "--land": "#f7fbff", "--water": "#d9e6f2", "--park": "#edf4f9", "--tree": "#bfd3e3", "--road": "#1b344a", "--lane": "#c9d8e6", "--edge": "#1b344a", "--rail": "#1b344a", "--ink": "#101f2e", "--pin": "#2b557a" } },
      ]}
    />
  );
}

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
          <h1 className="text-3xl font-bold text-ink-950">Bangladesh Community Map</h1>
          <p className="mt-2 text-ink-600 max-w-3xl">Explore documented civic issues and community reports across Bangladesh. Discover local infrastructure concerns, view their locations, and follow report updates.</p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-brand-50 text-brand-800 border border-brand-100">Currently showing: Bangladesh</span>
            <span className="px-2.5 py-1 rounded-full bg-ink-50 text-ink-600 border border-ink-100">CivicPulse is designed for communities worldwide. This initial deployment focuses on Bangladesh.</span>
          </div>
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
            <p className="mt-2">Showing the Bangladesh-focused reporting view. Citizen-submitted and source-documented reports are labeled on detail pages.</p>
          </div>
        </Card>

        <Card className="overflow-hidden min-h-[520px]">
          <MapContainer center={[23.6850, 90.3563]} zoom={7} style={{ height: '70vh', minHeight: 520, width: '100%' }}>
            <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <BoundsWatcher onChange={setBounds} />
            {(reports.data || []).map(r => (
              <CircleMarker key={r.id} center={[r.latitude, r.longitude]} radius={9} pathOptions={{ color: STATUS_COLORS[r.status] || '#2b557a', fillColor: STATUS_COLORS[r.status] || '#4a84b3', fillOpacity: 0.75, weight: 2 }}>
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
