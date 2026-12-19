import { supabase } from './supabase'
import type {
  Appointment,
  Availability,
  Business,
  Provider,
  Service,
} from './types'

export interface SlotParams {
  serviceId: string
  providerId: string
  date: string // YYYY-MM-DD
}

export interface Slot {
  start: string // ISO
  end: string // ISO
}

const SLOT_STEP_MINUTES = 15

/**
 * Computes bookable slots for a provider on a date.
 * Uses the provider's weekly availability, minus time off, minus
 * existing appointments, with the service duration + buffer.
 */
export async function getAvailableSlots({
  serviceId,
  providerId,
  date,
}: SlotParams): Promise<Slot[]> {
  const dayIndex = new Date(`${date}T00:00:00`).getDay()

  const [serviceRes, windowsRes, timeOffRes, appointmentsRes] = await Promise.all([
    supabase
      .from('services')
      .select('duration_minutes, buffer_minutes')
      .eq('id', serviceId)
      .maybeSingle(),
    supabase
      .from('provider_availability')
      .select('start_time, end_time')
      .eq('provider_id', providerId)
      .eq('day_of_week', dayIndex),
    supabase
      .from('provider_time_off')
      .select('id')
      .eq('provider_id', providerId)
      .eq('date', date)
      .maybeSingle(),
    supabase
      .from('appointments')
      .select('starts_at, ends_at, status')
      .eq('provider_id', providerId)
      .gte('starts_at', `${date}T00:00:00`)
      .lt('starts_at', nextDay(date))
      .in('status', ['pending', 'confirmed', 'checked_in', 'in_progress', 'completed']),
  ])

  if (serviceRes.error) throw serviceRes.error
  if (windowsRes.error) throw windowsRes.error
  if (timeOffRes.error) throw timeOffRes.error
  if (appointmentsRes.error) throw appointmentsRes.error

  const service = serviceRes.data
  if (!service) throw new Error('Service not found')
  if (timeOffRes.data) return [] // provider is off this day

  const blockMinutes = service.duration_minutes + service.buffer_minutes
  const busy = (appointmentsRes.data ?? []).map((a) => ({
    start: new Date(a.starts_at).getTime(),
    end: new Date(a.ends_at).getTime(),
  }))

  const now = Date.now()
  const slots: Slot[] = []

  for (const w of windowsRes.data ?? []) {
    const startMinutes = toMinutes(w.start_time)
    const endMinutes = toMinutes(w.end_time)

    for (let m = startMinutes; m + blockMinutes <= endMinutes; m += SLOT_STEP_MINUTES) {
      // Snap to the availability window's start, then step in 15 min increments
      const slotStartLocal = new Date(`${date}T00:00:00`)
      slotStartLocal.setMinutes(m)
      const slotEndLocal = new Date(slotStartLocal.getTime() + blockMinutes * 60_000)

      const slotStart = slotStartLocal.getTime()
      const slotEnd = slotEndLocal.getTime()

      if (slotStart < now) continue
      const overlaps = busy.some((b) => slotStart < b.end && slotEnd > b.start)
      if (overlaps) continue

      slots.push({ start: slotStartLocal.toISOString(), end: slotEndLocal.toISOString() })
    }
  }

  return slots
}

/**
 * Fetches businesses with their services and providers for the public
 * marketplace. Filters server-side by search text, category and city.
 */
export async function searchBusinesses(opts: {
  search?: string
  category?: string
  city?: string
}): Promise<(Business & { services: Service[]; providers: Provider[] })[]> {
  let query = supabase
    .from('businesses')
    .select('id, name, description, category, city, country, address, logo_url, cover_url, is_active')
    .eq('is_active', true)
    .order('name')

  if (opts.category) query = query.eq('category', opts.category)
  if (opts.city) query = query.ilike('city', `%${opts.city}%`)
  if (opts.search) query = query.or(`name.ilike.%${opts.search}%,description.ilike.%${opts.search}%`)

  const { data, error } = await query
  if (error) throw error

  const businesses = (data ?? []) as Business[]
  if (businesses.length === 0) return []

  const ids = businesses.map((b) => b.id)
  const [servicesRes, providersRes] = await Promise.all([
    supabase.from('services').select('*').in('business_id', ids).eq('is_active', true).order('name'),
    supabase.from('providers').select('*').in('business_id', ids).eq('is_active', true).order('display_name'),
  ])
  if (servicesRes.error) throw servicesRes.error
  if (providersRes.error) throw providersRes.error

  return businesses.map((b) => ({
    ...b,
    services: ((servicesRes.data ?? []) as Service[]).filter((s) => s.business_id === b.id),
    providers: ((providersRes.data ?? []) as Provider[]).filter((p) => p.business_id === b.id),
  }))
}

export async function getBusinessDetail(businessId: string): Promise<{
  business: Business
  services: Service[]
  providers: Provider[]
  providerServices: { provider_id: string; service_id: string }[]
} | null> {
  const [businessRes, servicesRes, providersRes, linksRes] = await Promise.all([
    supabase.from('businesses').select('*').eq('id', businessId).maybeSingle(),
    supabase.from('services').select('*').eq('business_id', businessId).eq('is_active', true).order('name'),
    supabase.from('providers').select('*').eq('business_id', businessId).eq('is_active', true).order('display_name'),
    supabase
      .from('provider_services')
      .select('provider_id, service_id')
      .in(
        'service_id',
        (await supabase.from('services').select('id').eq('business_id', businessId)).data?.map((s) => s.id) ?? ['00000000-0000-0000-0000-000000000000'],
      ),
  ])

  if (businessRes.error) throw businessRes.error
  if (servicesRes.error) throw servicesRes.error
  if (providersRes.error) throw providersRes.error
  if (linksRes.error) throw linksRes.error

  const business = businessRes.data as Business | null
  if (!business) return null

  return {
    business,
    services: (servicesRes.data ?? []) as Service[],
    providers: (providersRes.data ?? []) as Provider[],
    providerServices: linksRes.data ?? [],
  }
}

export async function getProvidersForService(
  businessId: string,
  serviceId: string,
): Promise<Provider[]> {
  const { data: links, error: linksError } = await supabase
    .from('provider_services')
    .select('provider_id')
    .eq('service_id', serviceId)
  if (linksError) throw linksError

  const providerIds = (links ?? []).map((l) => l.provider_id)
  if (providerIds.length === 0) return []

  const { data, error } = await supabase
    .from('providers')
    .select('*')
    .eq('business_id', businessId)
    .eq('is_active', true)
    .in('id', providerIds)
    .order('display_name')
  if (error) throw error
  return (data ?? []) as Provider[]
}

export async function getProviderAvailability(
  providerId: string,
): Promise<Availability[]> {
  const { data, error } = await supabase
    .from('provider_availability')
    .select('*')
    .eq('provider_id', providerId)
    .order('day_of_week')
    .order('start_time')
  if (error) throw error
  return (data ?? []) as Availability[]
}

function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00`)
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}
