import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getBusinessDetail } from '../lib/queries'
import {
  categoryLabel,
  formatDuration,
  formatPrice,
} from '../lib/types'
import type { Business, Provider, Service } from '../lib/types'
import { Card, EmptyState, Spinner } from '../components/ui'

type Detail = {
  business: Business
  services: Service[]
  providers: Provider[]
  providerServices: { provider_id: string; service_id: string }[]
}

export default function BusinessDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [detail, setDetail] = useState<Detail | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    getBusinessDetail(id)
      .then((d) => setDetail(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load this business'))
  }, [id])

  if (error) return <EmptyState title="Something went wrong" description={error} />
  if (!detail) return <Spinner label="Loading business…" />

  const { business, services, providers, providerServices } = detail

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="flex h-40 items-center justify-center bg-gradient-to-br from-teal-700 to-teal-900 text-5xl font-bold text-white sm:h-52">
          {business.name.slice(0, 1)}
        </div>
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-stone-900">{business.name}</h1>
              <p className="mt-1 text-sm text-stone-500">
                {categoryLabel(business.category)}
                {business.city ? ` · ${business.city}` : ''}
                {business.country ? `, ${business.country}` : ''}
              </p>
            </div>
            <div className="text-right text-sm text-stone-600">
              {business.phone && <p>{business.phone}</p>}
              {business.email && <p>{business.email}</p>}
              {business.address && <p className="text-stone-500">{business.address}</p>}
            </div>
          </div>
          {business.description && (
            <p className="mt-4 max-w-3xl leading-relaxed text-stone-600">{business.description}</p>
          )}
        </div>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-stone-900">Services</h2>
        {services.length === 0 ? (
          <div className="mt-4">
            <EmptyState title="No services listed yet" />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {services.map((s) => {
              const providerIds = providerServices
                .filter((ps) => ps.service_id === s.id)
                .map((ps) => ps.provider_id)
              const serviceProviders = providers.filter((p) => providerIds.includes(p.id))
              return (
                <Card key={s.id} className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-medium text-stone-900">{s.name}</h3>
                      <p className="mt-1 text-sm text-stone-500">{formatDuration(s.duration_minutes)}</p>
                    </div>
                    <span className="rounded-lg bg-stone-100 px-3 py-1 text-sm font-semibold text-stone-800">
                      {formatPrice(Number(s.price))}
                    </span>
                  </div>
                  {s.description && <p className="mt-2 text-sm text-stone-500">{s.description}</p>}
                  {serviceProviders.length > 0 && (
                    <p className="mt-3 text-xs text-stone-500">
                      With {serviceProviders.map((p) => p.display_name).join(', ')}
                    </p>
                  )}
                  <div className="mt-4 flex-1" />
                  <Link
                    to={`/book/${business.id}?service=${s.id}`}
                    className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800"
                  >
                    Book this service
                  </Link>
                </Card>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
