import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { cancelAppointment } from '../lib/bookings'
import {
  formatDateTime,
  formatPrice,
  statusLabel,
} from '../lib/types'
import type { Appointment } from '../lib/types'
import { Button, Card, EmptyState, ErrorBanner, Spinner, StatusBadge, SuccessBanner } from '../components/ui'

type Joined = Appointment & {
  business: { id: string; name: string; city: string | null } | null
  service: { id: string; name: string; price: number; duration_minutes: number } | null
  provider: { id: string; display_name: string } | null
}

export default function MyAppointmentsPage() {
  const { userId } = useAuth()
  const location = useLocation() as { state?: { booked?: boolean } }
  const [appointments, setAppointments] = useState<Joined[] | null>(null)
  const [error, setError] = useState('')
  const [cancelling, setCancelling] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    supabase
      .from('appointments')
      .select(
        `id, reference, status, starts_at, ends_at, notes, created_at,
         business:business_id (id, name, city),
         service:service_id (id, name, price, duration_minutes),
         provider:provider_id (id, display_name)`,
      )
      .eq('customer_id', userId)
      .order('starts_at', { ascending: false })
      .then(({ data, error: e }) => {
        if (e) setError(e.message)
        else setAppointments((data ?? []) as unknown as Joined[])
      })
  }, [userId])

  async function handleCancel(id: string) {
    setCancelling(id)
    setError('')
    try {
      await cancelAppointment(id)
      setAppointments((prev) =>
        (prev ?? []).map((a) => (a.id === id ? { ...a, status: 'cancelled' as const } : a)),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel this appointment')
    } finally {
      setCancelling(null)
    }
  }

  if (!appointments && !error) return <Spinner label="Loading your appointments…" />

  const now = Date.now()
  const upcoming = (appointments ?? []).filter(
    (a) => new Date(a.starts_at).getTime() >= now && !['cancelled', 'no_show', 'completed'].includes(a.status),
  )
  const past = (appointments ?? []).filter((a) => !upcoming.includes(a))

  return (
    <div className="mx-auto max-w-3xl">
      {location.state?.booked && (
        <div className="mb-6">
          <SuccessBanner message="Your booking is confirmed. You'll find the details below." />
        </div>
      )}

      <h1 className="text-3xl font-semibold tracking-tight text-stone-900">My appointments</h1>

      {error && (
        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {appointments !== null && appointments.length === 0 && (
        <div className="mt-6">
          <EmptyState
            title="No appointments yet"
            description="Browse businesses and book your first appointment."
          />
        </div>
      )}

      {upcoming.length > 0 && (
        <>
          <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-stone-500">Upcoming</h2>
          <div className="mt-3 space-y-3">
            {upcoming.map((a) => (
              <AppointmentRow key={a.id} appt={a}>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={cancelling === a.id}
                  onClick={() => handleCancel(a.id)}
                >
                  {cancelling === a.id ? 'Cancelling…' : 'Cancel'}
                </Button>
              </AppointmentRow>
            ))}
          </div>
        </>
      )}

      {past.length > 0 && (
        <>
          <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-stone-500">History</h2>
          <div className="mt-3 space-y-3">
            {past.map((a) => (
              <AppointmentRow key={a.id} appt={a} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function AppointmentRow({ appt, children }: { appt: Joined; children?: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="flex items-center gap-2">
          <p className="font-medium text-stone-900">{appt.service?.name ?? 'Appointment'}</p>
          <StatusBadge status={appt.status} label={statusLabel(appt.status)} />
        </div>
        <p className="mt-1 text-sm text-stone-600">
          {appt.business?.name ?? '—'}
          {appt.provider ? ` · with ${appt.provider.display_name}` : ''}
        </p>
        <p className="text-sm text-stone-500">
          {formatDateTime(appt.starts_at)} · ref {appt.reference}
        </p>
      </div>
      <div className="flex items-center gap-3">
        {appt.service && (
          <span className="text-sm font-semibold text-stone-800">
            {formatPrice(Number(appt.service.price))}
          </span>
        )}
        {children}
      </div>
    </Card>
  )
}
