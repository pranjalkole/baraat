import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Calendar, Eye, EyeOff, MapPin, Upload, X } from 'lucide-react'
import {
  BaraatMonogram,
  CountdownClock,
  DressCodeSwatches,
  OrnamentDivider,
  TraditionBlueprintSelector,
} from '../components/editorial'
import { apiFetch } from '../lib/api'
import { setAuth } from '../lib/auth'
import type { AuthResponse } from '../lib/types'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

const SHOWCASE_EVENTS = [
  {
    kicker: 'Day I · Afternoon',
    title: 'Garden Mehendi',
    venue: 'The Courtyard Pavilion · Udaipur',
    timing: '11:30 AM – 3:30 PM',
    dressCode: 'Emerald & Marigold Silk',
    attireNote: 'Lightweight silk kurtas, draped saris, and breathable linen suited for sunlit lawns.',
    attending: 142,
    invited: 168,
  },
  {
    kicker: 'Day II · Evening',
    title: 'Sangeet Gala',
    venue: 'Darbar Hall · City Palace',
    timing: '7:30 PM – Midnight',
    dressCode: 'Midnight, Plum & Antique Gold',
    attireNote: 'Structured bandhgalas, velvet lehengas, and understated heirloom jewellery.',
    attending: 186,
    invited: 210,
  },
  {
    kicker: 'Day III · Morning',
    title: 'Anand Karaj',
    venue: 'Marble Terrace Sanctuary',
    timing: '9:00 AM – 12:00 PM',
    dressCode: 'Crimson, Ivory & Gold',
    attireNote: 'Traditional ceremonial attire with head coverings for the morning vows.',
    attending: 194,
    invited: 210,
  },
]

function extractRsvpToken(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const match = trimmed.match(/\/rsvp\/([^/?#]+)/)
  if (match?.[1]) return match[1]
  return trimmed
}

function getUpcomingSeasonDate(): string {
  const now = new Date()
  const target = new Date(now.getFullYear(), now.getMonth() + 4, 18, 10, 0, 0)
  return target.toISOString()
}

function LoginPage() {
  const navigate = useNavigate()
  const [authSheetOpen, setAuthSheetOpen] = useState(false)
  const [guestModalOpen, setGuestModalOpen] = useState(false)
  const [rsvpInput, setRsvpInput] = useState('')
  const [rsvpInputError, setRsvpInputError] = useState<string | null>(null)

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const countdownTarget = getUpcomingSeasonDate()

  useEffect(() => {
    if (!authSheetOpen && !guestModalOpen) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setAuthSheetOpen(false)
        setGuestModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [authSheetOpen, guestModalOpen])

  function openAuth(nextMode: 'login' | 'register') {
    setMode(nextMode)
    setError(null)
    setAuthSheetOpen(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const path = mode === 'login' ? '/auth/login' : '/auth/register'
      const body = mode === 'login' ? { email, password } : { name, email, password }
      const res = await apiFetch<AuthResponse>(path, {
        method: 'POST',
        body: JSON.stringify(body),
        skipAuth: true,
      })
      setAuth(res.token, res.user)
      await navigate({ to: '/' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  async function handleGuestLookup(e: FormEvent) {
    e.preventDefault()
    const token = extractRsvpToken(rsvpInput)
    if (!token) {
      setRsvpInputError('Please paste your invitation link or code.')
      return
    }
    setRsvpInputError(null)
    setGuestModalOpen(false)
    await navigate({ to: '/rsvp/$token', params: { token } })
  }

  return (
    <div className="min-h-screen bg-ivory text-ink">
      {/* 1. Above-the-Fold Royal Burgundy Editorial Hero */}
      <section className="bg-royal-gradient relative flex min-h-[100dvh] flex-col text-ivory">
        {/* Top editorial navigation */}
        <header className="relative z-10 border-b border-gold/20">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
            <a
              href="#top"
              className="inline-flex items-center gap-2.5 text-ivory transition hover:text-gold-light"
            >
              <BaraatMonogram size={30} className="text-gold" />
              <span className="font-display text-2xl font-medium tracking-wide">Baraat</span>
            </a>

            <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
              <a
                href="#traditions"
                className="editorial-kicker text-ivory/75 transition hover:text-gold-light"
              >
                Traditions
              </a>
              <a
                href="#itinerary"
                className="editorial-kicker text-ivory/75 transition hover:text-gold-light"
              >
                Attire &amp; Events
              </a>
              <a
                href="#rsvp-preview"
                className="editorial-kicker text-ivory/75 transition hover:text-gold-light"
              >
                Countdown
              </a>
            </nav>

            <button
              type="button"
              onClick={() => openAuth('login')}
              className="min-h-[40px] rounded-[3px] border border-gold/55 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-ivory transition hover:border-gold hover:bg-gold/10"
            >
              Host Sign In
            </button>
          </div>
        </header>

        {/* Centered Editorial Wordmark & CTAs */}
        <div
          id="top"
          className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-16 text-center sm:px-8"
        >
          {/* Subtle corner hairline frame on larger screens */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 inset-y-8 hidden rounded-[2px] border border-gold/20 sm:block"
          />

          <BaraatMonogram size={56} className="text-gold" />
          <p className="editorial-kicker mt-5 text-gold">Royal Wedding Planning Suite</p>

          <h1 className="font-display mt-3 text-6xl font-normal tracking-[0.06em] text-ivory sm:text-7xl md:text-8xl">
            Baraat
          </h1>

          <OrnamentDivider tone="gold" width="w-44" className="my-6" />

          <p className="max-w-lg text-base font-light leading-relaxed text-ivory/85 sm:text-lg">
            Curated planning for every ceremony, family, and guest.
          </p>

          <div className="mt-10 flex w-full flex-col items-center justify-center gap-3.5 sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={() => openAuth('register')}
              className="min-h-[48px] w-full rounded-[3px] border border-gold bg-gold px-8 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-burgundy-950 transition hover:bg-gold-light sm:w-auto"
            >
              Start Planning
            </button>
            <button
              type="button"
              onClick={() => openAuth('login')}
              className="min-h-[48px] w-full rounded-[3px] border border-gold/55 bg-transparent px-8 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition hover:border-gold hover:bg-white/5 sm:w-auto"
            >
              Host Sign In
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setRsvpInputError(null)
              setGuestModalOpen(true)
            }}
            className="mt-8 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-gold/30 bg-burgundy-950/35 px-5 py-2 text-xs tracking-wide text-ivory/85 transition hover:border-gold/65 hover:text-ivory"
          >
            <span>Have an RSVP invite link? Enter here</span>
            <ArrowRight className="h-3.5 w-3.5 text-gold" />
          </button>
        </div>
      </section>

      {/* 2. Tradition Blueprint Selector (Warm Antique Ivory Canvas) */}
      <section id="traditions" className="border-b border-gold/30 bg-ivory py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="mb-12 text-center">
            <p className="editorial-kicker text-gold-dark">Heritage Frameworks</p>
            <h2 className="font-display mt-2 text-4xl font-medium tracking-tight text-ink sm:text-5xl">
              Tradition <span className="italic text-burgundy-800">Blueprints</span>
            </h2>
            <OrnamentDivider tone="dark" width="w-32" className="mx-auto my-5" />
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
              Select a cultural framework to auto-generate ceremonies, timing suggestions, ritual
              checklists, and attire palettes—every detail remains fully customizable.
            </p>
          </div>

          <TraditionBlueprintSelector defaultId="punjabi" tone="light" />
        </div>
      </section>

      {/* 3. Event & Dress Code Panel (Deep Burgundy Showcase) */}
      <section id="itinerary" className="bg-royal-gradient py-20 text-ivory sm:py-28">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="mb-12 flex flex-col justify-between gap-4 border-b border-gold/25 pb-6 md:flex-row md:items-end">
            <div>
              <p className="editorial-kicker text-gold">Ceremony Showcase</p>
              <h2 className="font-display mt-2 text-4xl font-medium tracking-tight sm:text-5xl">
                Event Timeline &amp; <span className="italic text-gold-light">Dress Code</span>
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-ivory/75">
              Give families a refined itinerary with clear attire palettes, venue guidance, and
              real-time household headcounts.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {SHOWCASE_EVENTS.map((ev) => (
              <article
                key={ev.title}
                className="flex flex-col justify-between rounded-[4px] border border-gold/40 bg-burgundy-950/35 p-6 transition duration-200 hover:border-gold/75"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="editorial-kicker text-[10px] text-gold">{ev.kicker}</span>
                    <DressCodeSwatches dressCode={ev.dressCode} tone="dark" />
                  </div>

                  <h3 className="font-display mt-4 text-3xl font-medium tracking-tight text-ivory">
                    {ev.title}
                  </h3>
                  <p className="font-display mt-1 text-base italic text-gold-light">
                    {ev.dressCode}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-ivory/75">{ev.attireNote}</p>

                  <div className="mt-5 space-y-2 border-t border-gold/20 pt-4 text-xs text-ivory/80">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-gold" />
                      <span>{ev.timing}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-gold" />
                      <span>{ev.venue}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 space-y-3 pt-4">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-gold/85">
                    <span>Confirmed</span>
                    <span className="tabular-nums text-ivory">
                      {ev.attending} / {ev.invited}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openAuth('register')}
                      className="min-h-[42px] rounded-[2px] border border-gold/60 px-2 py-2 text-[10px] font-medium uppercase tracking-[0.14em] text-ivory transition hover:border-gold hover:bg-gold/15"
                    >
                      View Itinerary
                    </button>
                    <button
                      type="button"
                      onClick={() => openAuth('login')}
                      className="min-h-[42px] rounded-[2px] border border-gold/30 px-2 py-2 text-[10px] font-medium uppercase tracking-[0.14em] text-ivory/85 transition hover:border-gold/70 hover:text-ivory"
                    >
                      Manage Guests
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Live Countdown & Guest Registry Preview (Ivory Canvas) */}
      <section id="rsvp-preview" className="bg-ivory py-20 sm:py-28">
        <div className="mx-auto max-w-6xl space-y-16 px-5 sm:px-8">
          {/* Dignified Countdown & RSVP summary */}
          <div className="rounded-[4px] border border-gold/50 bg-ivory-light px-6 py-12 sm:px-12">
            <CountdownClock
              targetDate={countdownTarget}
              variant="light"
              label="Counting Down to the Wedding Weekend"
            />
            <OrnamentDivider tone="dark" width="w-40" className="mx-auto my-8" />
            <div className="grid gap-6 text-center sm:grid-cols-3">
              <div className="sm:border-r sm:border-gold/30 sm:pr-6">
                <p className="editorial-kicker text-gold-dark">Households Invited</p>
                <p className="font-display mt-2 text-4xl font-medium tabular-nums text-burgundy-900">
                  84
                </p>
                <p className="mt-1 text-xs text-ink-muted">Grouped by bride, groom &amp; mutual</p>
              </div>
              <div className="sm:border-r sm:border-gold/30 sm:px-6">
                <p className="editorial-kicker text-gold-dark">Confirmed Guests</p>
                <p className="font-display mt-2 text-4xl font-medium tabular-nums text-burgundy-900">
                  194
                </p>
                <p className="mt-1 text-xs text-ink-muted">Jain, vegetarian &amp; allergy tracked</p>
              </div>
              <div className="sm:pl-6">
                <p className="editorial-kicker text-gold-dark">Accommodations</p>
                <p className="font-display mt-2 text-4xl font-medium tabular-nums text-burgundy-900">
                  48
                </p>
                <p className="mt-1 text-xs text-ink-muted">Suites assigned with arrival notes</p>
              </div>
            </div>
          </div>

          {/* Guest List Import Workspace Preview */}
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="editorial-kicker text-gold-dark">Effortless Onboarding</p>
              <h2 className="font-display mt-2 text-4xl font-medium tracking-tight text-ink">
                <span className="italic text-burgundy-800">Guest Registry</span> Import
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-ink-soft sm:text-base">
                Bring your existing Excel or Google Sheets guest list directly into Baraat. Map
                columns automatically, flag missing phone numbers or duplicate entries, and assign
                households to specific ceremonies before sending personal RSVP links.
              </p>
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="mt-7 inline-flex min-h-[46px] items-center gap-2.5 rounded-[3px] border border-burgundy-900 bg-burgundy-900 px-6 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-ivory transition hover:bg-burgundy-800"
              >
                Create Host Workspace
                <ArrowRight className="h-3.5 w-3.5 text-gold" />
              </button>
            </div>

            <div className="rounded-[4px] border border-gold/50 bg-ivory-light p-6 sm:p-8">
              <div className="flex flex-col items-center justify-center rounded-[4px] border border-dashed border-gold-dim/70 bg-ivory px-6 py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-[4px] border border-gold/50 bg-ivory-light text-gold-dark">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="font-display mt-4 text-2xl font-medium text-ink">
                  Drop your .xlsx or .csv guest ledger
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Automatic column detection, side filters &amp; duplicate validation
                </p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] uppercase tracking-[0.12em] text-ink-muted">
                <span>Supports multi-sheet Excel</span>
                <span className="text-gold-dark">Ready for WhatsApp RSVP</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Footer */}
      <footer className="border-t border-gold/30 bg-burgundy-900 px-5 py-10 text-center text-ivory/80">
        <BaraatMonogram size={32} className="mx-auto text-gold" />
        <p className="font-display mt-2 text-2xl tracking-wide text-ivory">Baraat</p>
        <p className="editorial-kicker mt-1 text-[10px] text-gold/80">
          Curated planning for every ceremony, family, and guest
        </p>
      </footer>

      {/* Host Login / Create Account Slide-up Modal / Sheet */}
      {authSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-burgundy-950/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !loading) setAuthSheetOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-dialog-title"
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[6px] border border-gold/70 bg-ivory-light p-6 sm:rounded-[4px] sm:p-8"
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="editorial-kicker text-[10px] text-gold-dark">Host &amp; Planner Access</p>
                <h2
                  id="auth-dialog-title"
                  className="font-display mt-1 text-3xl font-medium text-ink"
                >
                  {mode === 'login' ? 'Welcome Back' : 'Begin Planning'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthSheetOpen(false)}
                aria-label="Close sign in sheet"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[3px] text-ink-muted transition hover:bg-ivory-warm hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Refined hairline mode switcher */}
            <div className="mb-6 grid grid-cols-2 border-b border-gold/35 text-xs font-medium uppercase tracking-[0.14em]">
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setError(null)
                }}
                className={`min-h-[44px] border-b-2 transition ${
                  mode === 'login'
                    ? 'border-burgundy-900 text-burgundy-900'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register')
                  setError(null)
                }}
                className={`min-h-[44px] border-b-2 transition ${
                  mode === 'register'
                    ? 'border-burgundy-900 text-burgundy-900'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Priya Sharma"
                    className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-ink-subtle/70 sm:text-sm"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-ink-subtle/70 sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3.5 py-2.5 pr-12 text-base text-ink placeholder:text-ink-subtle/70 sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center text-ink-muted transition hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-[3px] border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="min-h-[48px] w-full rounded-[3px] bg-burgundy-900 px-4 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition hover:bg-burgundy-800 disabled:opacity-60"
              >
                {loading
                  ? 'Please wait…'
                  : mode === 'login'
                    ? 'Enter Workspace'
                    : 'Create Host Account'}
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-ink-muted">
              Invited guests do not need an account.{' '}
              <button
                type="button"
                onClick={() => {
                  setAuthSheetOpen(false)
                  setGuestModalOpen(true)
                }}
                className="font-medium text-burgundy-800 underline underline-offset-4 hover:text-burgundy-950"
              >
                Open RSVP link
              </button>
            </p>
          </div>
        </div>
      )}

      {/* Guest RSVP Invite Link Dialog */}
      {guestModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-burgundy-950/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGuestModalOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guest-rsvp-title"
            className="w-full max-w-md rounded-t-[6px] border border-gold/70 bg-ivory-light p-6 sm:rounded-[4px] sm:p-8"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="editorial-kicker text-[10px] text-gold-dark">Guest Invitation</p>
                <h2
                  id="guest-rsvp-title"
                  className="font-display mt-1 text-3xl font-medium text-ink"
                >
                  Find Your <span className="italic">RSVP</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setGuestModalOpen(false)}
                aria-label="Close RSVP lookup"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[3px] text-ink-muted hover:bg-ivory-warm hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleGuestLookup} className="space-y-4">
              <div>
                <label
                  htmlFor="guest-rsvp-link"
                  className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                >
                  Personal RSVP Link or Code
                </label>
                <input
                  id="guest-rsvp-link"
                  type="text"
                  autoFocus
                  value={rsvpInput}
                  onChange={(e) => setRsvpInput(e.target.value)}
                  placeholder="Paste your link or invitation code"
                  className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-ink-subtle/70 sm:text-sm"
                />
              </div>
              {rsvpInputError && (
                <p role="alert" className="text-xs text-rose-800">
                  {rsvpInputError}
                </p>
              )}
              <button
                type="submit"
                className="min-h-[48px] w-full rounded-[3px] bg-burgundy-900 px-4 py-3 text-xs font-medium uppercase tracking-[0.18em] text-ivory transition hover:bg-burgundy-800"
              >
                Open Invitation
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
