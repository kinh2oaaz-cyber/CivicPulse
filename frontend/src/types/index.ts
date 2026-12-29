export type Role = 'citizen' | 'moderator' | 'admin';
export type ReportStatus = 'submitted' | 'under_review' | 'verified' | 'in_progress' | 'resolved' | 'rejected';

export interface Profile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  role: Role;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  icon_key?: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface ReportMedia {
  id: string;
  storage_path: string;
  public_url: string | null;
  mime_type: string;
  size_bytes: number;
  is_primary: boolean;
  created_at: string;
}

export interface ReportUpdate {
  id: string;
  report_id: string;
  actor_id: string | null;
  status: ReportStatus;
  note_public: string | null;
  created_at: string;
}

export interface ReportListItem {
  id: string;
  title: string;
  description: string;
  category_id: string;
  category_name?: string | null;
  status: ReportStatus;
  latitude: number;
  longitude: number;
  location_label?: string | null;
  is_demo: boolean;
  support_count: number;
  created_at: string;
  updated_at: string;
  primary_image_url?: string | null;
  provenance_type?: 'citizen' | 'public_documented';
  source_name?: string | null;
  source_url?: string | null;
  source_published_at?: string | null;
  source_title?: string | null;
}

export interface ReportDetail extends ReportListItem {
  user_id: string;
  owner_name?: string | null;
  verified_at?: string | null;
  resolved_at?: string | null;
  media: ReportMedia[];
  updates: ReportUpdate[];
}

export interface Paginated<T> {
  items: T[];
  pagination: { page: number; page_size: number; total: number; total_pages: number };
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  report_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface RelatedReport {
  relation_id: string;
  report: ReportListItem;
  similarity_score: number;
  score_breakdown: Record<string, unknown>;
  reason_text: string;
  review_status: 'pending' | 'confirmed' | 'dismissed';
}

export interface PublicAnalytics {
  total_reports: number;
  recent_30d_reports: number;
  by_status: Record<string, number>;
  by_category: { category: string; count: number }[];
  notes: string;
}
