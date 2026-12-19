import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { updateAppointmentStatus } from '../lib/bookings'
import {
  APPOINTMENT_STATUSES,
  formatDateTime,
  formatPrice,
  statusLabel,
} from '../lib/types'
import type { AppointmentStatus, Business, Profile, Provider, Service } from '../lib/types'
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Select,
  Spinner,
  StatusBadge,
  SuccessBanner,
  Textarea,
} from '../components/ui'

type Tab = 'appointments' | 'services' | 'staff' | 'availability'

type JoinedAppt = {
  id: string
  reference: string
  status: AppointmentStatus
  starts_at: string
  ends_at: string
  notes: string
  service: { id: string; name: string; price: number } | null
  provider: { id: string; display_name: string } | null
  customer: { id: string; full_name: string; phone: string | null } | null
}

export default function BusinessDashboard() {
  const { profile } = useAuth()
  const [business, setBusiness] = useState<Business | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('appointments')

  const loadBusiness = useCallback(async (ownerId: string) => {
    const { data, error: e } = await supabase
      .from('businesses')
      .select('*')
      .eq('owner_id', ownerId)
      .order('created_at')
      .maybeSingle()
    if (e) throw e
    return (data as Business) ?? null
  }, [])

  useEffect(() => {
    if (!profile) return
    setLoading(true)
    loadBusiness(profile.id)
      .then((b) => setBusiness(b))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load your business'))
      .finally(() => setLoading(false))
  }, [profile, loadBusiness])

  async function handleCreated(b: Business) {
    setBusiness(b)
  }

  if (loading) return <Spinner label="Loading your business…" />
  if (error) return <ErrorBanner message={error} />

  if (!business) {
    return <RegisterBusiness profile={profile} onCreated={handleCreated} />
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-stone-900">{business.name}</h1>
          <p className="mt-1 text-sm text-stone-500">Business dashboard</p>
        </div>
        {!business.is_active && (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
            Hidden from customers (inactive)
          </span>
        )}
      </div>

      <nav className="mt-6 flex gap-1 border-b border-stone-200">
        {(
          [
            ['appointments', 'Appointments'],
            ['services', 'Services'],
            ['staff', 'Staff'],
            ['availability', 'Availability & Time Off'],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === key
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-6">
        {tab === 'appointments' && <AppointmentsTab businessId={business.id} />}
        {tab === 'services' && <ServicesTab businessId={business.id} />}
        {tab === 'staff' && <StaffTab businessId={business.id} />}
        {tab === 'availability' && <AvailabilityTab businessId={business.id} />}
      </div>
    </div>
  )
}

function RegisterBusiness({
  profile,
  onCreated,
}: {
  profile: Profile | null
  onCreated: (b: Business) => void
}) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState('beauty')
  const [description, setDescription] = useState('')
  const [city, setCity] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { error: roleError } = await supabase
        .from('profiles')
        .update({ role: 'business_admin' })
        .eq('id', profile!.id)
      if (roleError) throw roleError

      const { data, error: e } = await supabase
        .from('businesses')
        .insert({
          name,
          category,
          description,
          city: city || null,
          phone: phone || null,
          address: address || null,
        })
        .select()
        .maybeSingle()
      if (e) throw e
      if (data) onCreated(data as Business)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register the business')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-semibold tracking-tight text-stone-900">Register your business</h1>
      <p className="mt-1 text-sm text-stone-500">
        Set up your profile to start taking bookings. You can change everything later.
      </p>
      {error && (
        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>
      )}
      <Card className="mt-6 p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Business name">
            <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Glow Salon" />
          </Field>
          <Field label="Category">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="healthcare">Healthcare & Medical</option>
              <option value="beauty">Beauty Salons & Spas</option>
              <option value="consulting">Consultants & Professional Services</option>
              <option value="education">Educational Institutions</option>
              <option value="fitness">Fitness & Wellness</option>
              <option value="legal">Legal Services</option>
              <option value="corporate">Corporate Meetings</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Description">
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What do you offer?"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="City">
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Lahore" />
            </Field>
            <Field label="Phone">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92 300 0000000" />
            </Field>
          </div>
          <Field label="Address">
            <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, area" />
          </Field>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Creating…' : 'Create business profile'}
          </Button>
        </form>
      </Card>
    </div>
  )
}

function AppointmentsTab({ businessId }: { businessId: string }) {
  const [appts, setAppts] = useState<JoinedAppt[] | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    supabase
      .from('appointments')
      .select(
        `id, reference, status, starts_at, ends_at, notes,
         service:service_id (id, name, price),
         provider:provider_id (id, display_name),
         customer:customer_id (id, full_name, phone)`,
      )
      .eq('business_id', businessId)
      .order('starts_at', { ascending: false })
      .then(({ data, error: e }) => {
        if (e) setError(e.message)
        else setAppts((data ?? []) as unknown as JoinedAppt[])
      })
  }, [businessId])

  async function setStatus(id: string, status: AppointmentStatus) {
    setError('')
    setSaved(false)
    try {
      await updateAppointmentStatus(id, status)
      setAppts((prev) => (prev ?? []).map((a) => (a.id === id ? { ...a, status } : a)))
      setSaved(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the appointment')
    }
  }

  if (!appts && !error) return <Spinner label="Loading appointments…" />
  if (error) return <ErrorBanner message={error} />
  if (appts!.length === 0)
    return <EmptyState title="No bookings yet" description="Customer bookings will appear here." />

  return (
    <div className="space-y-3">
      {saved && <SuccessBanner message="Status updated." />}
      {appts!.map((a) => (
        <Card key={a.id} className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <p className="font-medium text-stone-900">
                  {a.service?.name ?? 'Appointment'} · {a.customer?.full_name || 'Customer'}
                </p>
                <StatusBadge status={a.status} label={statusLabel(a.status)} />
              </div>
              <p className="mt-1 text-sm text-stone-600">
                {formatDateTime(a.starts_at)} · {a.provider?.display_name ?? 'Unassigned'} · ref {a.reference}
              </p>
              {a.customer?.phone && <p className="text-sm text-stone-500">Phone: {a.customer.phone}</p>}
              {a.notes && <p className="mt-1 text-sm text-stone-500">Notes: {a.notes}</p>}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-stone-800">
                {a.service ? formatPrice(Number(a.service.price)) : ''}
              </span>
              <Select
                aria-label="Change status"
                value={a.status}
                onChange={(e) => setStatus(a.id, e.target.value as AppointmentStatus)}
                className="w-36"
              >
                {APPOINTMENT_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}

function ServicesTab({ businessId }: { businessId: string }) {
  const [services, setServices] = useState<Service[] | null>(null)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [duration, setDuration] = useState(30)
  const [price, setPrice] = useState(1000)
  const [buffer, setBuffer] = useState(0)
  const [busy, setBusy] = useState(false)

  async function load() {
    const { data, error: e } = await supabase
      .from('services')
      .select('*')
      .eq('business_id', businessId)
      .order('name')
    if (e) setError(e.message)
    else setServices((data ?? []) as Service[])
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId])

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data, error: e } = await supabase
        .from('services')
        .insert({
          business_id: businessId,
          name,
          description,
          duration_minutes: Number(duration),
          price: Number(price),
          buffer_minutes: Number(buffer),
        })
        .select()
        .maybeSingle()
      if (e) throw e
      if (data) setServices((prev) => [...(prev ?? []), data as Service])
      setShowForm(false)
      setName('')
      setDescription('')
      setDuration(30)
      setPrice(1000)
      setBuffer(0)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the service')
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive(s: Service) {
    setError('')
    const { error: e } = await supabase
      .from('services')
      .update({ is_active: !s.is_active })
      .eq('id', s.id)
    if (e) {
      setError(e.message)
      return
    }
    setServices((prev) =>
      (prev ?? []).map((x) => (x.id === s.id ? { ...x, is_active: !s.is_active } : x)),
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="font-medium text-stone-900">Your services</h2>
        <Button size="sm" onClick={() => setShowForm((v) => !v)}>
          {showForm ? 'Close' : 'Add service'}
        </Button>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {showForm && (
        <Card className="mt-4 p-5">
          <form onSubmit={handleAdd} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Service name">
                <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Haircut & styling" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Description">
                <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
              </Field>
            </div>
            <Field label="Duration (minutes)">
              <Input type="number" min={5} step={5} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
            </Field>
            <Field label="Price (PKR)">
              <Input type="number" min={0} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
            </Field>
            <Field label="Buffer time (minutes, optional)">
              <Input type="number" min={0} step={5} value={buffer} onChange={(e) => setBuffer(Number(e.target.value))} />
            </Field>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? 'Adding…' : 'Add service'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {!services ? (
        <Spinner label="Loading services…" />
      ) : services.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No services yet" description="Add your first service so customers can book." />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {services.map((s) => (
            <Card key={s.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-medium text-stone-900">{s.name}</p>
                <p className="text-sm text-stone-500">
                  {s.duration_minutes} min
                  {s.buffer_minutes > 0 ? ` + ${s.buffer_minutes} min buffer` : ''} ·{' '}
                  {formatPrice(Number(s.price))}
                </p>
              </div>
              <Button variant={s.is_active ? 'secondary' : 'primary'} size="sm" onClick={() => toggleActive(s)}>
                {s.is_active ? 'Enabled' : 'Disabled'}
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

function StaffTab({ businessId }: { businessId: string }) {
  const [providers, setProviders] = useState<Provider[] | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [linkServices, setLinkServices] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  async function load() {
    const [providersRes, servicesRes] = await Promise.all([
      supabase.from('providers').select('*').eq('business_id', businessId).order('display_name'),
      supabase.from('services').select('*').eq('business_id', businessId).order('name'),
    ])
    if (providersRes.error) setError(providersRes.error.message)
    else setProviders((providersRes.data ?? []) as Provider[])
    if (servicesRes.error) setError(servicesRes.error.message)
    else setServices((servicesRes.data ?? []) as Service[])
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId])

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data, error: e } = await supabase
        .from('providers')
        .insert({ business_id: businessId, display_name: name, title })
        .select()
        .maybeSingle()
      if (e) throw e
      const provider = data as Provider
      if (linkServices.length > 0) {
        const { error: linkError } = await supabase
          .from('provider_services')
          .insert(linkServices.map((service_id) => ({ provider_id: provider.id, service_id })))
        if (linkError) throw linkError
      }
      setName('')
      setTitle('')
      setLinkServices([])
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the team member')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h2 className="font-medium text-stone-900">Team members</h2>

      {error && (
        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card className="mt-4 p-5">
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name">
              <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Sana Ahmed" />
            </Field>
            <Field label="Job title">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Senior Stylist" />
            </Field>
          </div>
          {services.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-stone-700">Services they provide</p>
              <div className="flex flex-wrap gap-2">
                {services.map((s) => {
                  const checked = linkServices.includes(s.id)
                  return (
                    <label
                      key={s.id}
                      className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm transition-colors ${
                        checked
                          ? 'border-teal-600 bg-teal-50 text-teal-800'
                          : 'border-stone-200 text-stone-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={() =>
                          setLinkServices((prev) =>
                            checked ? prev.filter((x) => x !== s.id) : [...prev, s.id],
                          )
                        }
                      />
                      {s.name}
                    </label>
                  )
                })}
              </div>
            </div>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? 'Adding…' : 'Add team member'}
          </Button>
        </form>
      </Card>

      {!providers ? (
        <Spinner label="Loading team…" />
      ) : providers.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No team members yet" />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {providers.map((p) => (
            <Card key={p.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-medium text-stone-900">{p.display_name}</p>
                {p.title && <p className="text-sm text-stone-500">{p.title}</p>}
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await supabase.from('providers').delete().eq('id', p.id)
                  setProviders((prev) => (prev ?? []).filter((x) => x.id !== p.id))
                }}
              >
                Remove
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function AvailabilityTab({ businessId }: { businessId: string }) {
  const [providers, setProviders] = useState<Provider[]>([])
  const [selectedProvider, setSelectedProvider] = useState<string>('')
  const [availability, setAvailability] = useState<(AvailabilityRow | null)[]>(Array(7).fill(null))
  const [timeOff, setTimeOff] = useState<TimeOffRow[]>([])
  const [offDate, setOffDate] = useState('')
  const [offReason, setOffReason] = useState('')
  const [error, setError] = useState('')
  const [savedMsg, setSavedMsg] = useState('')

  useEffect(() => {
    supabase
      .from('providers')
      .select('*')
      .eq('business_id', businessId)
      .order('display_name')
      .then(({ data, error: e }) => {
        if (e) setError(e.message)
        const list = (data ?? []) as Provider[]
        setProviders(list)
        if (list.length > 0) setSelectedProvider((cur) => cur || list[0].id)
      })
  }, [businessId])

  useEffect(() => {
    if (!selectedProvider) return
    setError('')
    setSavedMsg('')
    Promise.all([
      supabase.from('provider_availability').select('*').eq('provider_id', selectedProvider),
      supabase.from('provider_time_off').select('*').eq('provider_id', selectedProvider).order('date'),
    ]).then(([availRes, offRes]) => {
      if (availRes.error) setError(availRes.error.message)
      const rows = new Map<number, AvailabilityRow>()
      for (const r of (availRes.data ?? []) as AvailabilityRow[]) {
        rows.set(r.day_of_week, r)
      }
      setAvailability(Array.from({ length: 7 }, (_, i) => rows.get(i) ?? null))
      if (offRes.error) setError(offRes.error.message)
      else setTimeOff((offRes.data ?? []) as TimeOffRow[])
    })
  }, [selectedProvider])

  async function saveDay(day: number, enabled: boolean, start: string, end: string) {
    setError('')
    setSavedMsg('')
    try {
      const existing = availability[day]
      if (existing) {
        const { error: e } = await supabase
          .from('provider_availability')
          .delete()
          .eq('id', existing.id)
        if (e) throw e
      }
      if (enabled) {
        const { data, error: e } = await supabase
          .from('provider_availability')
          .insert({ provider_id: selectedProvider, day_of_week: day, start_time: start, end_time: end })
          .select()
          .maybeSingle()
        if (e) throw e
        setAvailability((prev) => {
          const next = [...prev]
          next[day] = data as AvailabilityRow
          return next
        })
      } else {
        setAvailability((prev) => {
          const next = [...prev]
          next[day] = null
          return next
        })
      }
      setSavedMsg('Availability saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save availability')
    }
  }

  async function addTimeOff(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    try {
      const { data, error: e } = await supabase
        .from('provider_time_off')
        .insert({ provider_id: selectedProvider, date: offDate, reason: offReason })
        .select()
        .maybeSingle()
      if (e) throw e
      if (data) setTimeOff((prev) => [...prev, data as TimeOffRow].sort((a, b) => a.date.localeCompare(b.date)))
      setOffDate('')
      setOffReason('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the day off')
    }
  }

  async function removeTimeOff(id: string) {
    setError('')
    const { error: e } = await supabase.from('provider_time_off').delete().eq('id', id)
    if (e) {
      setError(e.message)
      return
    }
    setTimeOff((prev) => prev.filter((t) => t.id !== id))
  }

  if (providers.length === 0)
    return <EmptyState title="Add team members first" description="Availability is managed per team member." />

  return (
    <div>
      <div className="max-w-xs">
        <Field label="Team member">
          <Select value={selectedProvider} onChange={(e) => setSelectedProvider(e.target.value)}>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>
      )}
      {savedMsg && (
        <div className="mt-4">
          <SuccessBanner message={savedMsg} />
        </div>
      )}

      <div className="mt-6 space-y-3">
        {DAYS.map((day, i) => (
          <DayRow
            key={day}
            day={i}
            dayName={day}
            row={availability[i]}
            onSave={saveDay}
          />
        ))}
      </div>

      <h3 className="mt-10 font-medium text-stone-900">Days off</h3>
      <Card className="mt-3 p-5">
        <form onSubmit={addTimeOff} className="flex flex-wrap items-end gap-3">
          <Field label="Date">
            <Input type="date" required value={offDate} onChange={(e) => setOffDate(e.target.value)} />
          </Field>
          <Field label="Reason (optional)">
            <Input value={offReason} onChange={(e) => setOffReason(e.target.value)} placeholder="Public holiday" />
          </Field>
          <Button type="submit">Add day off</Button>
        </form>

        {timeOff.length > 0 && (
          <ul className="mt-4 divide-y divide-stone-100">
            {timeOff.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2 text-sm">
                <span className="text-stone-800">
                  {t.date}
                  {t.reason ? ` — ${t.reason}` : ''}
                </span>
                <Button variant="ghost" size="sm" onClick={() => removeTimeOff(t.id)}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

interface AvailabilityRow {
  id: string
  provider_id: string
  day_of_week: number
  start_time: string
  end_time: string
}

interface TimeOffRow {
  id: string
  provider_id: string
  date: string
  reason: string
}

function DayRow({
  day,
  dayName,
  row,
  onSave,
}: {
  day: number
  dayName: string
  row: AvailabilityRow | null
  onSave: (day: number, enabled: boolean, start: string, end: string) => void
}) {
  const [enabled, setEnabled] = useState(row !== null)
  const [start, setStart] = useState(row?.start_time?.slice(0, 5) ?? '09:00')
  const [end, setEnd] = useState(row?.end_time?.slice(0, 5) ?? '17:00')
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    setEnabled(row !== null)
    setStart(row?.start_time?.slice(0, 5) ?? '09:00')
    setEnd(row?.end_time?.slice(0, 5) ?? '17:00')
    setDirty(false)
  }, [row])

  return (
    <Card className="flex flex-wrap items-center gap-3 p-4">
      <label className="flex w-36 items-center gap-2 text-sm font-medium text-stone-800">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            setEnabled(e.target.checked)
            setDirty(true)
          }}
          className="h-4 w-4 rounded border-stone-300 text-teal-700 focus:ring-teal-600"
        />
        {dayName}
      </label>
      {enabled && (
        <>
          <Input
            type="time"
            value={start}
            onChange={(e) => {
              setStart(e.target.value)
              setDirty(true)
            }}
            className="w-32"
          />
          <span className="text-stone-400">–</span>
          <Input
            type="time"
            value={end}
            onChange={(e) => {
              setEnd(e.target.value)
              setDirty(true)
            }}
            className="w-32"
          />
        </>
      )}
      <div className="flex-1" />
      <Button
        size="sm"
        variant={dirty ? 'primary' : 'secondary'}
        disabled={!dirty}
        onClick={() => onSave(day, enabled, `${start}:00`, `${end}:00`)}
      >
        Save
      </Button>
    </Card>
  )
}
