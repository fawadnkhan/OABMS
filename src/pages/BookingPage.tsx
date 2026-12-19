import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  getAvailableSlots,
  getBusinessDetail,
  getProvidersForService,
} from '../lib/queries'
import { formatDuration, formatPrice, formatTime } from '../lib/types'
import type { Business, Provider, Service } from '../lib/types'
import { Button, Card, EmptyState, ErrorBanner, Field, Label, Spinner, Textarea } from '../components/ui'

interface Slot {
  start: string
  end: string
}

const DATE_KEYS = ['today', 'tomorrow', 'day2', 'day3', 'day4', 'day5', 'day6']

function dateKey(offset: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toISOString().slice(0, 10)
}

function dateLabel(offset: number): { weekday: string; day: string } {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return {
    weekday: d.toLocaleDateString('en-GB', { weekday: 'short' }),
    day: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
  }
}

export default function BookingPage() {
  const { businessId } = useParams<{ businessId: string }>()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { userId, profile } = useAuth()

  const [serviceId, setServiceId] = useState(params.get('service') ?? '')
  const [providerId, setProviderId] = useState('')
  const [dateOffset, setDateOffset] = useState(0)
  const [providers, setProviders] = useState<Provider[]>([])
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [slotError, setSlotError] = useState('')
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null)
  const [notes, setNotes] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [confirmError, setConfirmError] = useState('')
  const [detail, setDetail] = useState<{ business: Business; services: Service[] } | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    if (!businessId) return
    getBusinessDetail(businessId)
      .then((d) => d && setDetail({ business: d.business, services: d.services }))
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not load booking details'))
  }, [businessId])

  const service = detail?.services.find((s) => s.id === serviceId)

  useEffect(() => {
    setProviderId('')
    setSelectedSlot(null)
    if (!businessId || !serviceId) {
      setProviders([])
      return
    }
    getProvidersForService(businessId, serviceId)
      .then(setProviders)
      .catch(() => setProviders([]))
  }, [businessId, serviceId])

  useEffect(() => {
    setSelectedSlot(null)
    if (!serviceId || !providerId || !businessId) {
      setSlots(null)
      return
    }
    setSlots(null)
    setSlotError('')
    getAvailableSlots({ serviceId, providerId, date: dateKey(dateOffset) })
      .then(setSlots)
      .catch((e) => setSlotError(e instanceof Error ? e.message : 'Could not load available times'))
  }, [serviceId, providerId, dateOffset, businessId])

  const groupedSlots = useMemo(() => {
    if (!slots) return null
    const morning = slots.filter((s) => new Date(s.start).getHours() < 12)
    const afternoon = slots.filter((s) => {
      const h = new Date(s.start).getHours()
      return h >= 12 && h < 17
    })
    const evening = slots.filter((s) => new Date(s.start).getHours() >= 17)
    return [
      { label: 'Morning', slots: morning },
      { label: 'Afternoon', slots: afternoon },
      { label: 'Evening', slots: evening },
    ].filter((g) => g.slots.length > 0)
  }, [slots])

  async function handleConfirm() {
    if (!userId) {
      navigate('/login', { state: { from: window.location.pathname + window.location.search } })
      return
    }
    if (!selectedSlot || !businessId || !serviceId || !providerId || !profile) return
    setConfirming(true)
    setConfirmError('')
    try {
      const res = await fetch('/api/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId,
          serviceId,
          providerId,
          startsAt: selectedSlot.start,
          endsAt: selectedSlot.end,
          notes,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(body?.error ?? `Booking failed (${res.status})`)
      }
      navigate('/my-appointments', { state: { booked: true } })
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : 'Booking failed')
      setConfirming(false)
    }
  }

  if (loadError) return <EmptyState title="Something went wrong" description={loadError} />
  if (!detail) return <Spinner label="Preparing booking…" />

  const step = !serviceId ? 1 : !providerId ? 2 : !selectedSlot ? 3 : 4

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-sm text-stone-500">
        <Link to="/" className="hover:underline">Businesses</Link>
        {' / '}
        <Link to={`/business/${detail.business.id}`} className="hover:underline">
          {detail.business.name}
        </Link>
        {' / '}Book
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-stone-900">
        Book at {detail.business.name}
      </h1>

      <ol className="mt-6 flex items-center gap-2 text-xs font-medium">
        {['Service', 'Provider', 'Time', 'Confirm'].map((label, i) => (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                step > i + 1
                  ? 'bg-emerald-600 text-white'
                  : step === i + 1
                    ? 'bg-teal-700 text-white'
                    : 'bg-stone-200 text-stone-500'
              }`}
            >
              {step > i + 1 ? '✓' : i + 1}
            </span>
            <span className={step === i + 1 ? 'text-stone-900' : 'text-stone-500'}>{label}</span>
            {i < 3 && <span className="mx-1 h-px w-6 bg-stone-300" />}
          </li>
        ))}
      </ol>

      {!userId && (
        <div className="mt-6">
          <ErrorBanner message="You need to sign in before confirming your booking. Choose your options below first — they will be kept." />
        </div>
      )}

      <Card className="mt-6 p-6">
        <h2 className="font-medium text-stone-900">1. Choose a service</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {detail.services.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setServiceId(s.id)}
              className={`rounded-lg border px-4 py-3 text-left transition-colors ${
                serviceId === s.id
                  ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-600'
                  : 'border-stone-200 hover:border-stone-300'
              }`}
            >
              <span className="block text-sm font-medium text-stone-900">{s.name}</span>
              <span className="mt-0.5 block text-xs text-stone-500">
                {formatDuration(s.duration_minutes)} · {formatPrice(Number(s.price))}
              </span>
            </button>
          ))}
        </div>

        {serviceId && (
          <>
            <h2 className="mt-8 font-medium text-stone-900">2. Choose a service provider</h2>
            {providers.length === 0 ? (
              <p className="mt-2 text-sm text-stone-500">No providers are assigned to this service yet.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {providers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProviderId(p.id)}
                    className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                      providerId === p.id
                        ? 'border-teal-600 bg-teal-50 font-medium text-teal-800 ring-1 ring-teal-600'
                        : 'border-stone-200 text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    {p.display_name}
                    {p.title && <span className="ml-1 text-xs text-stone-500">· {p.title}</span>}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {serviceId && providerId && (
          <>
            <h2 className="mt-8 font-medium text-stone-900">3. Pick a date and time</h2>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
              {DATE_KEYS.map((_, offset) => {
                const { weekday, day } = dateLabel(offset)
                const selected = dateOffset === offset
                return (
                  <button
                    key={offset}
                    type="button"
                    onClick={() => setDateOffset(offset)}
                    className={`min-w-20 shrink-0 rounded-lg border px-3 py-2 text-center transition-colors ${
                      selected
                        ? 'border-teal-600 bg-teal-700 text-white'
                        : 'border-stone-200 text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    <span className="block text-xs">{weekday}</span>
                    <span className="block text-sm font-medium">{day}</span>
                  </button>
                )
              })}
            </div>

            {slotError && (
              <div className="mt-3">
                <ErrorBanner message={slotError} />
              </div>
            )}

            {slots === null && !slotError && <Spinner label="Checking availability…" />}

            {groupedSlots && groupedSlots.length === 0 && (
              <EmptyState
                title="No times available on this day"
                description="The provider may be off, fully booked, or has no shifts scheduled. Try another day."
              />
            )}

            {groupedSlots?.map((group) => (
              <div key={group.label} className="mt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  {group.label}
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {group.slots.map((slot) => (
                    <button
                      key={slot.start}
                      type="button"
                      onClick={() => setSelectedSlot(slot)}
                      className={`rounded-lg border px-3 py-2 text-sm transition-colors ${
                        selectedSlot?.start === slot.start
                          ? 'border-teal-600 bg-teal-700 text-white'
                          : 'border-stone-200 text-stone-700 hover:border-teal-600 hover:text-teal-800'
                      }`}
                    >
                      {formatTime(slot.start)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}

        {selectedSlot && service && (
          <>
            <h2 className="mt-8 font-medium text-stone-900">4. Review and confirm</h2>
            <dl className="mt-3 divide-y divide-stone-100 rounded-lg border border-stone-200 text-sm">
              <div className="flex justify-between px-4 py-3">
                <dt className="text-stone-500">Service</dt>
                <dd className="font-medium text-stone-900">{service.name}</dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-stone-500">Provider</dt>
                <dd className="font-medium text-stone-900">
                  {providers.find((p) => p.id === providerId)?.display_name}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-stone-500">When</dt>
                <dd className="font-medium text-stone-900">
                  {new Date(selectedSlot.start).toLocaleString('en-GB', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-stone-500">Duration</dt>
                <dd className="font-medium text-stone-900">{formatDuration(service.duration_minutes)}</dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-stone-500">Price</dt>
                <dd className="font-semibold text-stone-900">{formatPrice(Number(service.price))}</dd>
              </div>
            </dl>

            <div className="mt-4">
              <Field label="Notes for the business (optional)">
                <Textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Anything the provider should know…"
                />
              </Field>
            </div>

            {confirmError && (
              <div className="mt-4">
                <ErrorBanner message={confirmError} />
              </div>
            )}

            <div className="mt-6">
              {userId ? (
                <Button className="w-full" onClick={handleConfirm} disabled={confirming}>
                  {confirming ? 'Confirming…' : 'Confirm booking'}
                </Button>
              ) : (
                <Button
                  className="w-full"
                  onClick={() =>
                    navigate('/login', {
                      state: { from: window.location.pathname + window.location.search },
                    })
                  }
                >
                  Sign in to confirm booking
                </Button>
              )}
            </div>
          </>
        )}
      </Card>
    </div>
  )
}
