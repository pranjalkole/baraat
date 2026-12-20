import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Calendar, Eye, EyeOff, Link2, Sparkles, Users } from 'lucide-react'
import { apiFetch } from '../lib/api'
import { setAuth } from '../lib/auth'
import type { AuthResponse } from '../lib/types'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

const STEPS = [
  {
    icon: Calendar,
    title: 'Pick a wedding template',
    desc: 'Start with Punjabi, Gujarati, South Indian, Nikah, or a custom schedule.',
  },
  {
    icon: Users,
    title: 'Invite families by event',
    desc: 'Group guests into households and choose which events each family is invited to.',
  },
  {
    icon: Link2,
    title: 'Share personal RSVP links',
    desc: 'Guests reply, add dietary notes, and share travel details — no account needed.',
  },
]

function LoginPage() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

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

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-saffron-50 via-stone-50 to-amber-50 px-4 py-10">
      <div className="grid w-full max-w-4xl items-center gap-8 md:grid-cols-2 md:gap-12">
        <div className="order-2 md:order-1">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-saffron-100 bg-white px-3 py-1 text-xs font-medium text-maroon-800 shadow-xs">
            <Sparkles className="h-3.5 w-3.5 text-saffron-500" />
            Winter Shaadi Planning Hub
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-maroon-900 sm:text-4xl">
            Organize every event, family, and room in one place.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-stone-600">
            Built for peak winter South Asian weddings (Nov–Feb). Coordinate multi-day events,
            household RSVPs, winter travel arrivals, and hotel stays without messy spreadsheets.
          </p>

          <div className="mt-6 space-y-4">
            {STEPS.map((step, i) => {
              const Icon = step.icon
              return (
                <div key={step.title} className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-maroon-800 ring-1 ring-stone-200">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-stone-900">
                      {i + 1}. {step.title}
                    </div>
                    <p className="text-xs leading-relaxed text-stone-600">{step.desc}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="order-1 w-full rounded-2xl border border-stone-200/80 bg-white p-5 shadow-md sm:p-8 md:order-2">
          <div className="mb-5 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-maroon-800 text-amber-200">
              <Sparkles className="h-5 w-5" />
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-maroon-900">
              Baraat
            </h2>
            <p className="mt-1 text-xs text-stone-600">
              For wedding hosts &amp; planners. Invited guests use their personal RSVP link — no
              login required.
            </p>
          </div>

          <div className="mb-5 grid grid-cols-2 rounded-lg bg-stone-100 p-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError(null)
              }}
              className={`rounded-md py-1.5 transition ${
                mode === 'login' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError(null)
              }}
              className={`rounded-md py-1.5 transition ${
                mode === 'register' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="mb-1 block text-sm font-medium text-stone-700">
                  Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Sharma"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base focus:border-saffron-600 focus:outline-none focus:ring-2 focus:ring-saffron-100 sm:text-sm"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1 block text-sm font-medium text-stone-700">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base focus:border-saffron-600 focus:outline-none focus:ring-2 focus:ring-saffron-100 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1 block text-sm font-medium text-stone-700">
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
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 pr-11 text-base focus:border-saffron-600 focus:outline-none focus:ring-2 focus:ring-saffron-100 sm:pr-10 sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex items-center px-3.5 text-stone-400 hover:text-stone-700 sm:px-3"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-maroon-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-maroon-900 disabled:opacity-60"
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create organizer account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
