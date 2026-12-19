import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { searchBusinesses } from '../lib/queries'
import { BUSINESS_CATEGORIES, categoryLabel } from '../lib/types'
import type { Business, Provider, Service } from '../lib/types'
import { Button, Card, EmptyState, Input, Select, Spinner } from '../components/ui'

type BusinessWithDetails = Business & { services: Service[]; providers: Provider[] }

export default function BrowsePage() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [city, setCity] = useState('')
  const [results, setResults] = useState<BusinessWithDetails[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const t = setTimeout(() => {
      searchBusinesses({ search: search || undefined, category: category || undefined, city: city || undefined })
        .then(setResults)
        .catch((e) => setError(e instanceof Error ? e.message : 'Search failed'))
    }, 250)
    return () => clearTimeout(t)
  }, [search, category, city])

  return (
    <div>
      <section className="mb-10 text-center">
        <h1 className="text-4xl font-semibold tracking-tight text-stone-900">
          Book an appointment, anytime
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-lg text-stone-500">
          Find trusted businesses, see real-time availability, and book in minutes.
        </p>
      </section>

      <Card className="mb-8 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            aria-label="Search businesses"
            placeholder="Search by name or service…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {BUSINESS_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Filter by city"
            placeholder="City…"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>
      </Card>

      {error && <ErrorText message={error} />}

      {results === null ? (
        <Spinner label="Searching businesses…" />
      ) : results.length === 0 ? (
        <EmptyState
          title="No businesses found"
          description="Try a different search, or clear the filters."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((b) => (
            <BusinessCard key={b.id} business={b} />
          ))}
        </div>
      )}

      <section className="mt-16 rounded-2xl bg-teal-700 px-6 py-12 text-center text-white">
        <h2 className="text-2xl font-semibold">Own a business?</h2>
        <p className="mx-auto mt-2 max-w-lg text-teal-100">
          Take bookings around the clock. List your services, manage staff schedules, and let
          customers book themselves in.
        </p>
        <Link to="/signup" className="mt-6 inline-block">
          <Button variant="secondary">Register your business</Button>
        </Link>
      </section>
    </div>
  )
}

function BusinessCard({ business }: { business: BusinessWithDetails }) {
  const minPrice = business.services.length
    ? Math.min(...business.services.map((s) => Number(s.price)))
    : null

  return (
    <Link to={`/business/${business.id}`} className="group block">
      <Card className="h-full overflow-hidden transition-shadow group-hover:shadow-md">
        <div className="flex h-32 items-center justify-center bg-gradient-to-br from-teal-700 to-teal-900 text-3xl font-bold text-white">
          {business.name.slice(0, 1)}
        </div>
        <div className="p-5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-stone-900 group-hover:text-teal-800">
              {business.name}
            </h3>
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
              {categoryLabel(business.category)}
            </span>
          </div>
          <p className="mt-2 line-clamp-2 text-sm text-stone-500">
            {business.description || 'No description yet.'}
          </p>
          <div className="mt-4 flex items-center justify-between text-sm text-stone-600">
            <span>{business.city || '—'}</span>
            {minPrice !== null && <span className="font-medium">from {minPrice} PKR</span>}
          </div>
        </div>
      </Card>
    </Link>
  )
}

function ErrorText({ message }: { message: string }) {
  return <p className="py-4 text-center text-sm text-red-600">{message}</p>
}
