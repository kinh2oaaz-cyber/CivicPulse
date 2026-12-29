import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { MapPin, Upload, X, LocateFixed, AlertCircle } from 'lucide-react';
import { api } from '@/lib/api';
import type { Category, ReportDetail } from '@/types';
import { Button, Card, Input, Label, Select, Textarea, Spinner } from '@/components/ui';

// Fix default marker icon in Vite
// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const schema = z.object({
  title: z.string().min(5, 'Title must be at least 5 characters').max(160),
  description: z.string().min(20, 'Please provide at least 20 characters of detail').max(5000),
  category_id: z.string().min(1, 'Please select a category'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  location_label: z.string().max(200).optional(),
});
type FormValues = z.infer<typeof schema>;

function LocationPicker({ value, onChange }: { value: [number, number] | null; onChange: (lat: number, lng: number) => void }) {
  useMapEvents({ click(e) { onChange(e.latlng.lat, e.latlng.lng); } });
  return value ? <Marker position={value} /> : null;
}

export default function ReportIssuePage() {
  const navigate = useNavigate();
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api.get<Category[]>('/categories') });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'form' | 'review'>('form');
  const [geoMsg, setGeoMsg] = useState<string | null>(null);

  const { register, handleSubmit, setValue, watch, formState: { errors }, trigger } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { latitude: 23.7808, longitude: 90.3790, location_label: '' },
  });
  const lat = watch('latitude');
  const lng = watch('longitude');

  const onFile = (f: File | null) => {
    setFile(f);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(f ? URL.createObjectURL(f) : null);
  };

  const useMyLocation = () => {
    setGeoMsg(null);
    if (!navigator.geolocation) { setGeoMsg('Geolocation is not supported by your browser. Please click on the map.'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => { setValue('latitude', pos.coords.latitude, { shouldValidate: true }); setValue('longitude', pos.coords.longitude, { shouldValidate: true }); setGeoMsg('Location captured. You can still adjust by clicking the map.'); },
      () => { setGeoMsg('Could not access your location. Permission denied or unavailable — please click on the map to set location manually.'); },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const goReview = async () => {
    setError(null);
    const ok = await trigger();
    if (!ok) return;
    if (!file) { setError('Please attach a photo or evidence image.'); return; }
    setStep('review');
  };

  const onSubmit = async (values: FormValues) => {
    setError(null);
    setSubmitting(true);
    try {
      const report = await api.post<ReportDetail>('/reports', values);
      // Upload image
      if (file) {
        const form = new FormData();
        form.append('file', file);
        try {
          await api.post(`/reports/${report.id}/media`, form);
        } catch (uploadErr: any) {
          // Report was created; surface upload issue but still navigate.
          console.error(uploadErr);
          setError(`Report was created, but image upload failed: ${uploadErr.message || 'unknown error'}. You can view the report.`);
          setTimeout(() => navigate(`/issues/${report.id}`), 1500);
          return;
        }
      }
      navigate(`/issues/${report.id}`);
    } catch (e: any) {
      setError(e.message || 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategory = (categories.data || []).find(c => c.id === watch('category_id'));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <p className="text-sm font-semibold text-brand-800 mb-2">Community report</p>
        <h1 className="text-3xl font-bold text-ink-950">Report an issue</h1>
        <p className="mt-2 text-ink-600">Share a local civic problem with clear details, evidence, and a map location. Your report helps the community see patterns.</p>
      </div>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6">
        <Card className="p-6">
          {error && <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex gap-2"><AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />{error}</div>}

          {step === 'form' ? (
            <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); goReview(); }}>
              <div>
                <Label htmlFor="title">Issue title</Label>
                <Input id="title" placeholder="e.g. Large pothole near school entrance" {...register('title')} />
                {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title.message}</p>}
              </div>
              <div>
                <Label htmlFor="category_id">Category</Label>
                <Select id="category_id" {...register('category_id')}>
                  <option value="">Select a category</option>
                  {(categories.data || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
                {errors.category_id && <p className="mt-1 text-xs text-red-600">{errors.category_id.message}</p>}
              </div>
              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" placeholder="Describe what is happening, where exactly it is, and why it matters." {...register('description')} />
                {errors.description && <p className="mt-1 text-xs text-red-600">{errors.description.message}</p>}
                <p className="mt-1 text-xs text-ink-500">Be factual. Do not include personal phone numbers or private addresses.</p>
              </div>

              <div>
                <Label>Photo / evidence</Label>
                {!preview ? (
                  <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-300 bg-ink-50/50 p-8 cursor-pointer hover:bg-ink-50">
                    <Upload className="h-6 w-6 text-ink-400 mb-2" />
                    <span className="text-sm font-medium text-ink-700">Click to upload an image</span>
                    <span className="text-xs text-ink-500 mt-1">JPEG, PNG, or WEBP. Max 5MB.</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => onFile(e.target.files?.[0] || null)} />
                  </label>
                ) : (
                  <div className="relative rounded-xl overflow-hidden border border-ink-200">
                    <img src={preview} alt="Preview" className="w-full max-h-72 object-cover" />
                    <button type="button" onClick={() => onFile(null)} className="absolute top-2 right-2 bg-[#f4f8fb]/90 rounded-full p-1.5 shadow hover:bg-[#eef5fa]"><X className="h-4 w-4" /></button>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-3 mb-2">
                  <Label>Location</Label>
                  <button type="button" onClick={useMyLocation} className="text-xs font-medium text-brand-800 hover:text-brand-950 inline-flex items-center gap-1"><LocateFixed className="h-3.5 w-3.5" /> Use my location</button>
                </div>
                <p className="text-xs text-ink-500 mb-2">Click the map to place the issue location. You can also use browser location (optional).</p>
                {geoMsg && <p className="text-xs text-ink-600 mb-2 bg-ink-50 p-2 rounded">{geoMsg}</p>}
                <div className="rounded-xl overflow-hidden border border-ink-200 h-[320px]">
                  <MapContainer center={[lat, lng]} zoom={13} style={{ height: '100%', width: '100%' }}>
                    <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                    <LocationPicker value={[lat, lng]} onChange={(la, lo) => { setValue('latitude', la, { shouldValidate: true }); setValue('longitude', lo, { shouldValidate: true }); }} />
                  </MapContainer>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-3 text-xs text-ink-600">
                  <div>Lat: {lat.toFixed(6)}</div>
                  <div>Lng: {lng.toFixed(6)}</div>
                </div>
                {(errors.latitude || errors.longitude) && <p className="mt-1 text-xs text-red-600">A valid map location is required.</p>}
              </div>

              <div>
                <Label htmlFor="location_label">Location label (optional)</Label>
                <Input id="location_label" placeholder="e.g. Dhanmondi 27, near school gate" {...register('location_label')} />
              </div>

              <div className="flex gap-3 pt-2">
                <Button type="submit">Review submission</Button>
                <Button type="button" variant="ghost" onClick={() => navigate(-1)}>Cancel</Button>
              </div>
            </form>
          ) : (
            <div>
              <h2 className="text-lg font-semibold text-ink-950 mb-4">Review your report</h2>
              <div className="space-y-4 text-sm">
                <div><p className="text-ink-500">Title</p><p className="font-medium text-ink-900 mt-1">{watch('title')}</p></div>
                <div><p className="text-ink-500">Category</p><p className="font-medium text-ink-900 mt-1">{selectedCategory?.name}</p></div>
                <div><p className="text-ink-500">Description</p><p className="text-ink-900 mt-1 whitespace-pre-wrap">{watch('description')}</p></div>
                <div><p className="text-ink-500">Location</p><p className="text-ink-900 mt-1">{watch('location_label') || 'Mapped location'} ({lat.toFixed(5)}, {lng.toFixed(5)})</p></div>
                {preview && <div><p className="text-ink-500 mb-2">Evidence</p><img src={preview} alt="Preview" className="max-h-56 rounded-lg border border-ink-200" /></div>}
              </div>
              <div className="mt-6 p-3 rounded-lg bg-amber-50 border border-amber-100 text-xs text-amber-800">
                By submitting, you confirm this report is accurate to the best of your knowledge. Do not submit personal/private information. CivicPulse is independent and not an official government portal.
              </div>
              <div className="mt-6 flex gap-3">
                <Button onClick={handleSubmit(onSubmit)} disabled={submitting}>{submitting ? <><Spinner className="mr-2" />Submitting...</> : 'Submit report'}</Button>
                <Button variant="secondary" onClick={() => setStep('form')} disabled={submitting}>Edit</Button>
              </div>
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="font-semibold text-ink-950 mb-3">Reporting tips</h3>
            <ul className="space-y-2 text-sm text-ink-600">
              <li>• Use a clear title (what + where).</li>
              <li>• Add a photo that shows the issue safely.</li>
              <li>• Pick the exact location on the map.</li>
              <li>• Avoid personal data or accusations.</li>
              <li>• One report per issue is best; you can support existing reports.</li>
            </ul>
          </Card>
          <Card className="p-5 bg-brand-50 border-brand-100">
            <h3 className="font-semibold text-ink-950 mb-2">No AI, transparent process</h3>
            <p className="text-sm text-ink-600">Categories are selected by you. Related reports are suggested using deterministic rules (distance, category, keywords) and can be reviewed by moderators.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
