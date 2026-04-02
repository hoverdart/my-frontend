'use client'

import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'

const SEARCH_ENDPOINT = 'http://localhost:3001/search'

type TimeOfDay = string

interface ParsedQuery {
  budget: number | null
  guestCount: number | null
  location: string | null
  date: string | null
  dayOfWeek: string | null
  time: TimeOfDay | null
  occasion: string | null
  issues: string
  improvedPrompt: string
}

interface ParsedQueryValidation {
  isValid: boolean
  issues: string[]
  suggestedQuery: string | null
}

interface Venue {
  id: number
  name: string
  minBudget: number | null
  maxGuestCount: number | null
  location: string
  availableDays: string[]
  openTimes: string[]
  occasions: string[]
  issues?: string
  improvedPrompt?: string
}

interface SearchVenuesResponse {
  success: boolean
  originalQuery: string
  parsedFilters: ParsedQuery
  validation: ParsedQueryValidation
  issues: string
  improvedPrompt: string
  venues: Venue[]
}

type FilterKey =
  | 'all'
  | 'budget'
  | 'guestCount'
  | 'location'
  | 'date'
  | 'dayOfWeek'
  | 'time'
  | 'occasion'

interface FilterTab {
  key: FilterKey
  label: string
  value: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isNullableNumber(value: unknown): value is number | null {
  return typeof value === 'number' || value === null
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === 'string' || value === null
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isParsedQuery(value: unknown): value is ParsedQuery {
  if (!isRecord(value)) {
    return false
  }

  return (
    isNullableNumber(value.budget) &&
    isNullableNumber(value.guestCount) &&
    isNullableString(value.location) &&
    isNullableString(value.date) &&
    isNullableString(value.dayOfWeek) &&
    isNullableString(value.time) &&
    isNullableString(value.occasion) &&
    typeof value.issues === 'string' &&
    typeof value.improvedPrompt === 'string'
  )
}

function isParsedQueryValidation(value: unknown): value is ParsedQueryValidation {
  if (!isRecord(value)) {
    return false
  }

  return (
    typeof value.isValid === 'boolean' &&
    isStringArray(value.issues) &&
    isNullableString(value.suggestedQuery)
  )
}

function isVenue(value: unknown): value is Venue {
  if (!isRecord(value)) {
    return false
  }

  return (
    typeof value.id === 'number' &&
    typeof value.name === 'string' &&
    isNullableNumber(value.minBudget) &&
    isNullableNumber(value.maxGuestCount) &&
    typeof value.location === 'string' &&
    isStringArray(value.availableDays) &&
    isStringArray(value.openTimes) &&
    isStringArray(value.occasions) &&
    (typeof value.issues === 'string' || typeof value.issues === 'undefined') &&
    (typeof value.improvedPrompt === 'string' || typeof value.improvedPrompt === 'undefined')
  )
}

function isSearchVenuesResponse(value: unknown): value is SearchVenuesResponse {
  if (!isRecord(value)) {
    return false
  }

  const candidateVenues =
    value.venues ?? value.matchedVenues ?? value['Matched Venues']

  return (
    typeof value.success === 'boolean' &&
    typeof value.originalQuery === 'string' &&
    isParsedQuery(value.parsedFilters) &&
    isParsedQueryValidation(value.validation) &&
    typeof value.issues === 'string' &&
    typeof value.improvedPrompt === 'string' &&
    Array.isArray(candidateVenues) &&
    candidateVenues.every(isVenue)
  )
}

function normalizeSearchVenuesResponse(value: unknown): SearchVenuesResponse | null {
  if (!isRecord(value) || !isSearchVenuesResponse(value)) {
    return null
  }

  const candidateVenues =
    value.venues ?? value.matchedVenues ?? value['Matched Venues']

  return {
    success: value.success,
    originalQuery: value.originalQuery,
    parsedFilters: value.parsedFilters,
    validation: value.validation,
    issues: value.issues,
    improvedPrompt: value.improvedPrompt,
    venues: candidateVenues,
  }
}

function normalizeText(value: string) {
  return value.trim().toLowerCase()
}

function matchesToken(options: string[], token: string) {
  const normalizedToken = normalizeText(token)
  if (!normalizedToken) {
    return true
  }

  return options.some((option) => {
    const normalizedOption = normalizeText(option)
    return (
      normalizedOption.includes(normalizedToken) || normalizedToken.includes(normalizedOption)
    )
  })
}

function getDayFromDate(date: string | null) {
  if (!date) {
    return null
  }

  const parsedDate = new Date(date)
  if (Number.isNaN(parsedDate.getTime())) {
    return null
  }

  return parsedDate.toLocaleDateString('en-US', { weekday: 'long' })
}

function formatCurrency(value: number | null) {
  return value === null ? 'N/A' : `$${value.toLocaleString()}`
}

function buildFilterTabs(filters: ParsedQuery): FilterTab[] {
  const tabs: FilterTab[] = [{ key: 'all', label: 'All filters', value: 'Overview' }]

  if (filters.budget !== null) {
    tabs.push({
      key: 'budget',
      label: 'Budget',
      value: `Up to ${formatCurrency(filters.budget)}`,
    })
  }
  if (filters.guestCount !== null) {
    tabs.push({
      key: 'guestCount',
      label: 'Guests',
      value: `${filters.guestCount} people`,
    })
  }
  if (filters.location) {
    tabs.push({
      key: 'location',
      label: 'Location',
      value: filters.location,
    })
  }
  if (filters.date) {
    tabs.push({
      key: 'date',
      label: 'Date',
      value: filters.date,
    })
  }
  if (filters.dayOfWeek) {
    tabs.push({
      key: 'dayOfWeek',
      label: 'Day',
      value: filters.dayOfWeek,
    })
  }
  if (filters.time) {
    tabs.push({
      key: 'time',
      label: 'Time',
      value: filters.time,
    })
  }
  if (filters.occasion) {
    tabs.push({
      key: 'occasion',
      label: 'Occasion',
      value: filters.occasion,
    })
  }

  return tabs
}

function filterVenuesByParsedQuery(venues: Venue[], filters: ParsedQuery) {
  const normalizedLocation = filters.location ? normalizeText(filters.location) : null
  const normalizedOccasion = filters.occasion ? normalizeText(filters.occasion) : null
  const normalizedTime = filters.time ? normalizeText(filters.time) : null
  const dayFromDate = filters.date ? getDayFromDate(filters.date) : null
  const normalizedDay = normalizeText(filters.dayOfWeek ?? dayFromDate ?? '')

  return venues.filter((venue) => {
    if (filters.budget !== null && venue.minBudget !== null && venue.minBudget > filters.budget) {
      return false
    }

    if (
      filters.guestCount !== null &&
      venue.maxGuestCount !== null &&
      venue.maxGuestCount < filters.guestCount
    ) {
      return false
    }

    if (normalizedLocation && !normalizeText(venue.location).includes(normalizedLocation)) {
      return false
    }

    if (normalizedDay && !matchesToken(venue.availableDays, normalizedDay)) {
      return false
    }

    if (normalizedTime && !matchesToken(venue.openTimes, normalizedTime)) {
      return false
    }

    if (normalizedOccasion && !matchesToken(venue.occasions, normalizedOccasion)) {
      return false
    }

    return true
  })
}

export default function Main() {
  const [query, setQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [searchResult, setSearchResult] = useState<SearchVenuesResponse | null>(null)
  const [activeFilterTab, setActiveFilterTab] = useState<FilterKey>('all')

  const filterTabs = useMemo(() => {
    if (!searchResult) {
      return []
    }

    return buildFilterTabs(searchResult.parsedFilters)
  }, [searchResult])

  const filteredVenues = useMemo(() => {
    if (!searchResult) {
      return []
    }

    return filterVenuesByParsedQuery(searchResult.venues, searchResult.parsedFilters)
  }, [searchResult])

  const activeFilter = useMemo(() => {
    return filterTabs.find((tab) => tab.key === activeFilterTab) ?? filterTabs[0] ?? null
  }, [filterTabs, activeFilterTab])

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const searchQuery = query.trim()
    if (!searchQuery) {
      setErrorMessage('Please enter a venue type before searching.')
      return
    }

    setIsLoading(true)
    setErrorMessage('')
    setSearchResult(null)
    setActiveFilterTab('all')

    try {
      const response = await fetch(SEARCH_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: searchQuery }),
      })

      const contentType = response.headers.get('content-type') ?? ''
      const parsedBody = contentType.includes('application/json')
        ? await response.json()
        : await response.text()

      if (!response.ok) {
        const fallbackMessage = `Search request failed with status ${response.status}.`
        const serverMessage =
          typeof parsedBody === 'string'
            ? parsedBody
            : (parsedBody as { message?: string })?.message

        throw new Error(serverMessage || fallbackMessage)
      }

      const normalizedResult = normalizeSearchVenuesResponse(parsedBody)
      if (!normalizedResult) {
        throw new Error('Unexpected response format from /search.')
      }

      setSearchResult(normalizedResult)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Something went wrong while searching.'
      setErrorMessage(message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#e0f2fe_0%,_#f8fafc_40%,_#ffffff_100%)] px-4 py-10 text-slate-900">
      <main className="mx-auto max-w-3xl rounded-3xl border border-slate-200/80 bg-white/85 p-6 shadow-xl backdrop-blur sm:p-10">
        <div className="mb-8 space-y-3">
          <p className="inline-flex rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-cyan-700">
            Venue Portal
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Find venues by type
          </h1>
          <p className="text-sm leading-6 text-slate-600 sm:text-base">
            Enter a venue type like <span className="font-medium">rooftop</span>,{' '}
            <span className="font-medium">banquet hall</span>, or{' '}
            <span className="font-medium">conference room</span>, then search.
          </p>
        </div>

        <form onSubmit={handleSearch} className="space-y-4">
          <label htmlFor="venue-query" className="text-sm font-medium text-slate-700">
            Venue type
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="venue-query"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="e.g. rooftop bar"
              className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="h-12 min-w-36 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:from-cyan-500 hover:to-sky-500 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isLoading ? 'Searching...' : 'Search'}
            </button>
          </div>
        </form>

        {searchResult ? (
          <section className="mt-5 rounded-xl border border-sky-100 bg-sky-50/70 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-sky-800">
              Applied filters
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {filterTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveFilterTab(tab.key)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    activeFilterTab === tab.key
                      ? 'border-cyan-600 bg-cyan-600 text-white'
                      : 'border-cyan-200 bg-white text-cyan-700 hover:border-cyan-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="mt-3 rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm text-slate-700">
              {activeFilter?.key === 'all' ? (
                filterTabs.length > 1 ? (
                  <div className="flex flex-wrap gap-2">
                    {filterTabs
                      .filter((tab) => tab.key !== 'all')
                      .map((tab) => (
                        <span
                          key={tab.key}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
                        >
                          <span className="font-semibold">{tab.label}:</span> {tab.value}
                        </span>
                      ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">
                    No structured filters were extracted from the query.
                  </p>
                )
              ) : (
                <p>
                  <span className="font-semibold">{activeFilter?.label}:</span>{' '}
                  {activeFilter?.value}
                </p>
              )}
            </div>
          </section>
        ) : null}

        {errorMessage ? (
          <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {errorMessage}
          </p>
        ) : null}

        {searchResult ? (
          <section className="mt-6 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <p>
                <span className="font-semibold">Query:</span> {searchResult.originalQuery}
              </p>
              <p className="mt-1">
                <span className="font-semibold">Validation:</span>{' '}
                {searchResult.validation.isValid ? 'Valid query' : 'Needs adjustment'}
              </p>
              <p className="mt-1">
                <span className="font-semibold">Results:</span> {filteredVenues.length} /{' '}
                {searchResult.venues.length} venues match active parsed filters.
              </p>
            </div>

            {!searchResult.validation.isValid ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p className="font-semibold">Validation issues</p>
                {searchResult.validation.issues.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {searchResult.validation.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                ) : null}
                {searchResult.validation.suggestedQuery ? (
                  <p className="mt-2">
                    <span className="font-semibold">Suggested query:</span>{' '}
                    {searchResult.validation.suggestedQuery}
                  </p>
                ) : null}
              </div>
            ) : null}

            {searchResult.issues ? (
              <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-4 text-sm text-amber-900">
                <p>
                  <span className="font-semibold">Search issues:</span> {searchResult.issues}
                </p>
                {searchResult.improvedPrompt ? (
                  <p className="mt-2">
                    <span className="font-semibold">Improved prompt:</span>{' '}
                    {searchResult.improvedPrompt}
                  </p>
                ) : null}
              </div>
            ) : null}

            {filteredVenues.length > 0 ? (
              <div className="grid gap-3">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Matched Venues
                </h3>
                {filteredVenues.map((venue) => (
                  <article
                    key={venue.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <h3 className="text-base font-semibold text-slate-900">{venue.name}</h3>
                    <p className="mt-1 text-sm text-slate-600">{venue.location}</p>

                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-md bg-slate-100 px-2 py-1">
                        Budget: {formatCurrency(venue.minBudget)}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-1">
                        Max guests: {venue.maxGuestCount ?? 'N/A'}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-1">
                        Days: {venue.availableDays.join(', ')}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-1">
                        Times: {venue.openTimes.join(', ')}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-1">
                        Occasions: {venue.occasions.join(', ')}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
                No venues match the parsed filters from your query.
              </div>
            )}
          </section>
        ) : null}
      </main>
    </div>
  )
}
