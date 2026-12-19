export type UserRole = 'customer' | 'business_admin' | 'provider' | 'platform_admin'

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'checked_in'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'rescheduled'

export interface Profile {
  id: string
  full_name: string
  phone: string | null
  role: UserRole
  avatar_url: string | null
  created_at: string
  updated_at: string
}

export interface Business {
  id: string
  owner_id: string
  name: string
  description: string
  category: string
  phone: string | null
  email: string | null
  website: string | null
  address: string | null
  city: string | null
  country: string | null
  logo_url: string | null
  cover_url: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Service {
  id: string
  business_id: string
  name: string
  description: string
  duration_minutes: number
  price: number
  buffer_minutes: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Provider {
  id: string
  business_id: string
  user_id: string | null
  display_name: string
  title: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ProviderService {
  provider_id: string
  service_id: string
}

export interface Availability {
  id: string
  provider_id: string
  day_of_week: number
  start_time: string
  end_time: string
  created_at: string
}

export interface TimeOff {
  id: string
  provider_id: string
  date: string
  reason: string
  created_at: string
}

export interface Appointment {
  id: string
  business_id: string
  service_id: string
  provider_id: string
  customer_id: string
  reference: string
  status: AppointmentStatus
  starts_at: string
  ends_at: string
  notes: string
  created_at: string
  updated_at: string
  // joined
  business?: Business
  service?: Service
  provider?: Provider
  customer?: Pick<Profile, 'id' | 'full_name' | 'phone'>
}

export const BUSINESS_CATEGORIES = [
  { value: 'healthcare', label: 'Healthcare & Medical' },
  { value: 'beauty', label: 'Beauty Salons & Spas' },
  { value: 'consulting', label: 'Consultants & Professional Services' },
  { value: 'education', label: 'Educational Institutions' },
  { value: 'fitness', label: 'Fitness & Wellness' },
  { value: 'legal', label: 'Legal Services' },
  { value: 'corporate', label: 'Corporate Meetings' },
  { value: 'other', label: 'Other' },
] as const

export const APPOINTMENT_STATUSES: { value: AppointmentStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'checked_in', label: 'Checked In' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'no_show', label: 'No Show' },
  { value: 'rescheduled', label: 'Rescheduled' },
]

export function statusLabel(status: AppointmentStatus): string {
  return APPOINTMENT_STATUSES.find((s) => s.value === status)?.label ?? status
}

export function categoryLabel(category: string): string {
  return BUSINESS_CATEGORIES.find((c) => c.value === category)?.label ?? category
}

export function formatPrice(price: number): string {
  return new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    maximumFractionDigits: 0,
  }).format(price)
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  })
}
