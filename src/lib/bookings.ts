import { supabase } from './supabase'
import type { AppointmentStatus } from './types'

export interface BookingInput {
  businessId: string
  serviceId: string
  providerId: string
  startsAt: string
  endsAt: string
  notes: string
}

/**
 * Creates a booking. The database generates the reference and enforces
 * double-booking protection; a conflict surfaces as an error here.
 */
export async function createBooking(input: BookingInput) {
  const { data, error } = await supabase
    .from('appointments')
    .insert({
      business_id: input.businessId,
      service_id: input.serviceId,
      provider_id: input.providerId,
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      notes: input.notes,
    })
    .select('id, reference')
    .maybeSingle()

  if (error) {
    if (error.code === '23P01') {
      throw new Error('Sorry, that time was just taken. Please pick another slot.')
    }
    throw error
  }
  return data
}

export async function cancelAppointment(appointmentId: string) {
  const { error } = await supabase
    .from('appointments')
    .update({ status: 'cancelled' as AppointmentStatus })
    .eq('id', appointmentId)
  if (error) throw error
}

export async function updateAppointmentStatus(
  appointmentId: string,
  status: AppointmentStatus,
) {
  const { error } = await supabase
    .from('appointments')
    .update({ status })
    .eq('id', appointmentId)
  if (error) throw error
}
