import { useEffect, useMemo, useState } from 'react'

export function BaraatMonogram({
  size = 40,
  className = '',
}: {
  size?: number
  className?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M24 3L45 24L24 45L3 24L24 3Z"
        stroke="currentColor"
        strokeWidth="1"
        strokeOpacity="0.85"
      />
      <path
        d="M24 9L39 24L24 39L9 24L24 9Z"
        stroke="currentColor"
        strokeWidth="0.75"
        strokeOpacity="0.45"
      />
      <text
        x="24"
        y="29.5"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="'Cormorant Garamond', Georgia, serif"
        fontSize="18"
        fontWeight="500"
        letterSpacing="0.02em"
      >
        B
      </text>
    </svg>
  )
}

export function OrnamentDivider({
  tone = 'gold',
  className = '',
  width = 'w-40',
}: {
  tone?: 'gold' | 'dark'
  className?: string
  width?: string
}) {
  const lineClass = tone === 'gold' ? 'bg-gold/50' : 'bg-gold-dark/35'
  const diamondClass = tone === 'gold' ? 'border-gold/75' : 'border-gold-dark/60'
  return (
    <div className={`flex items-center justify-center gap-3 ${width} ${className}`} aria-hidden="true">
      <span className={`h-px flex-1 ${lineClass}`} />
      <span className={`h-2 w-2 rotate-45 border ${diamondClass}`} />
      <span className={`h-px flex-1 ${lineClass}`} />
    </div>
  )
}

interface TimeRemaining {
  days: number
  hours: number
  minutes: number
  seconds: number
  isPast: boolean
}

function getTimeRemaining(targetDateIso: string): TimeRemaining {
  const normalized = targetDateIso.includes('T') ? targetDateIso : `${targetDateIso}T09:00:00`
  const diff = new Date(normalized).getTime() - Date.now()
  if (Number.isNaN(diff) || diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true }
  }
  const totalSeconds = Math.floor(diff / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return { days, hours, minutes, seconds, isPast: false }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function CountdownClock({
  targetDate,
  variant = 'dark',
  label,
  className = '',
}: {
  targetDate: string
  variant?: 'dark' | 'light'
  label?: string
  className?: string
}) {
  const [remaining, setRemaining] = useState<TimeRemaining>(() => getTimeRemaining(targetDate))

  useEffect(() => {
    setRemaining(getTimeRemaining(targetDate))
    const timer = window.setInterval(() => {
      setRemaining(getTimeRemaining(targetDate))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [targetDate])

  const segments = [
    { label: 'Days', value: String(remaining.days).padStart(remaining.days >= 100 ? 3 : 2, '0') },
    { label: 'Hours', value: pad2(remaining.hours) },
    { label: 'Min', value: pad2(remaining.minutes) },
    { label: 'Sec', value: pad2(remaining.seconds) },
  ]

  const isDark = variant === 'dark'
  const numClass = isDark ? 'text-ivory' : 'text-burgundy-900'
  const subClass = isDark ? 'text-gold/85' : 'text-gold-dark'
  const dividerClass = isDark ? 'bg-gold/35' : 'bg-gold-dark/25'
  const kickerClass = isDark ? 'text-gold' : 'text-gold-dark'

  return (
    <div className={className}>
      {label && (
        <p className={`editorial-kicker mb-4 text-center ${kickerClass}`}>{label}</p>
      )}
      {remaining.isPast ? (
        <p
          className={`font-display text-center text-2xl italic ${isDark ? 'text-ivory' : 'text-burgundy-900'}`}
        >
          The celebrations have begun
        </p>
      ) : (
        <div
          className="mx-auto flex max-w-xl items-center justify-center"
          role="timer"
          aria-live="off"
          aria-label="Countdown to wedding"
        >
          {segments.map((seg, i) => (
            <div key={seg.label} className="flex flex-1 items-center">
              <div className="flex flex-1 flex-col items-center px-2 py-1 sm:px-4">
                <span
                  className={`font-display text-3xl font-medium leading-none tracking-tight tabular-nums sm:text-5xl ${numClass}`}
                >
                  {seg.value}
                </span>
                <span className={`editorial-kicker mt-2 text-[10px] sm:text-[11px] ${subClass}`}>
                  {seg.label}
                </span>
              </div>
              {i < segments.length - 1 && (
                <span aria-hidden="true" className={`h-10 w-px shrink-0 sm:h-12 ${dividerClass}`} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const SWATCH_KEYWORDS: { test: RegExp; color: string; name: string }[] = [
  { test: /yellow|marigold|haldi|mustard|turmeric/i, color: '#D4A138', name: 'Marigold' },
  { test: /gold|champagne|brass|shimmer|zari/i, color: '#C6A769', name: 'Antique Gold' },
  { test: /ivory|white|cream|pearl|off-white|kasavu/i, color: '#F2EBE0', name: 'Ivory' },
  { test: /red|crimson|sindoor|bridal|maroon|burgundy|oxblood|wine/i, color: '#6A1621', name: 'Crimson' },
  { test: /emerald|green|mehendi|forest|sage|mint|pista/i, color: '#2F5241', name: 'Emerald' },
  { test: /pink|rose|blush|rani|fuchsia|magenta/i, color: '#B46B7A', name: 'Rose' },
  { test: /blue|navy|royal blue|indigo|cobalt/i, color: '#1F314D', name: 'Midnight' },
  { test: /teal|peacock|turquoise/i, color: '#245862', name: 'Peacock' },
  { test: /black|tux|cocktail|formal|bandhgala/i, color: '#1C191A', name: 'Noir' },
  { test: /orange|saffron|peach|coral|terracotta/i, color: '#BE6B44', name: 'Terracotta' },
  { test: /purple|plum|lavender|mauve|violet/i, color: '#4E2A4F', name: 'Plum' },
  { test: /pastel|floral|lilac/i, color: '#D9B8B4', name: 'Blush Pastel' },
  { test: /silk|kanjeevaram|banarasi|heritage/i, color: '#8C3B32', name: 'Heritage Silk' },
  { test: /silver|grey|gray|slate|metallic/i, color: '#9B9DA3', name: 'Sterling' },
]

export function getDressCodeSwatches(
  dressCode: string | null | undefined,
  category?: string,
): { color: string; name: string }[] {
  const matched: { color: string; name: string }[] = []
  if (dressCode) {
    for (const item of SWATCH_KEYWORDS) {
      if (item.test.test(dressCode) && matched.length < 4) {
        matched.push({ color: item.color, name: item.name })
      }
    }
  }
  if (matched.length > 0) return matched
  if (category === 'pre_wedding') {
    return [
      { color: '#D4A138', name: 'Marigold' },
      { color: '#2F5241', name: 'Emerald' },
      { color: '#F2EBE0', name: 'Ivory' },
    ]
  }
  if (category === 'ceremony') {
    return [
      { color: '#6A1621', name: 'Crimson' },
      { color: '#C6A769', name: 'Antique Gold' },
      { color: '#F2EBE0', name: 'Ivory' },
    ]
  }
  return [
    { color: '#1C191A', name: 'Noir' },
    { color: '#C6A769', name: 'Antique Gold' },
    { color: '#4A1219', name: 'Oxblood' },
  ]
}

export function DressCodeSwatches({
  dressCode,
  category,
  tone = 'dark',
}: {
  dressCode: string | null | undefined
  category?: string
  tone?: 'dark' | 'light'
}) {
  const swatches = useMemo(
    () => getDressCodeSwatches(dressCode, category),
    [dressCode, category],
  )
  const ringClass = tone === 'dark' ? 'ring-gold/50' : 'ring-gold-dark/35'

  return (
    <div className="flex items-center gap-1.5" aria-label={`Color palette: ${swatches.map((s) => s.name).join(', ')}`}>
      {swatches.map((s) => (
        <span
          key={s.name}
          title={s.name}
          className={`h-4 w-4 rounded-full ring-1 ring-offset-1 ${ringClass} ${
            tone === 'dark' ? 'ring-offset-burgundy-900' : 'ring-offset-ivory-light'
          }`}
          style={{ backgroundColor: s.color }}
        />
      ))}
    </div>
  )
}

export interface TraditionBlueprint {
  id: string
  name: string
  region: string
  note: string
  rituals: {
    name: string
    day: string
    attire: string
    desc: string
  }[]
}

export const TRADITION_BLUEPRINTS: TraditionBlueprint[] = [
  {
    id: 'punjabi',
    name: 'Punjabi',
    region: 'North India · Sikh & Hindu',
    note: 'A joyous multi-day progression from intimate family blessings to vibrant music and solemn morning vows.',
    rituals: [
      { name: 'Roka & Kurmai', day: 'Day I · Afternoon', attire: 'Ivory & Antique Gold', desc: 'Formal union blessing and exchange of rings between both households.' },
      { name: 'Mehendi', day: 'Day II · Morning', attire: 'Emerald & Marigold', desc: 'Garden henna gathering with light acoustic melodies and afternoon chai.' },
      { name: 'Haldi', day: 'Day II · Late Afternoon', attire: 'Marigold Yellow & Ivory', desc: 'Sacred turmeric blessing before the evening revelry.' },
      { name: 'Sangeet & Jaggo', day: 'Day II · Evening', attire: 'Midnight, Plum & Gold', desc: 'Choreographed performances, candlelight dining, and late-night music.' },
      { name: 'Anand Karaj', day: 'Day III · Morning', attire: 'Crimson, Blush & Ivory', desc: 'Sacred morning ceremony around the Guru Granth Sahib.' },
      { name: 'Reception', day: 'Day III · Evening', attire: 'Noir & Antique Gold', desc: 'Formal black-tie banquet celebrating the newlyweds.' },
    ],
  },
  {
    id: 'south_indian',
    name: 'South Indian',
    region: 'Tamil, Telugu & Malayalam',
    note: 'Steeped in dawn temple rituals, fragrant jasmine, heirloom Kanjeevaram silks, and serene precision.',
    rituals: [
      { name: 'Vratham & Haldi', day: 'Day I · Morning', attire: 'Ivory & Turmeric Gold', desc: 'Auspicious blessings preparing the couple with family elders.' },
      { name: 'Sangeet Evening', day: 'Day I · Dusk', attire: 'Peacock & Antique Gold', desc: 'Classical recitals followed by family dinner and celebrations.' },
      { name: 'Kashi Yatra & Oonjal', day: 'Day II · Dawn', attire: 'Kasavu Ivory & Gold', desc: 'Traditional courtyard procession and swing ceremony with floral garlands.' },
      { name: 'Muhurtham', day: 'Day II · Morning', attire: 'Heritage Silk & Crimson', desc: 'Sacred tying of the thali amid nadaswaram melodies.' },
      { name: 'Sadya Feast', day: 'Day II · Midday', attire: 'Pastel Silk & Ivory', desc: 'Ceremonial banana-leaf banquet for extended family and guests.' },
      { name: 'Reception', day: 'Day II · Evening', attire: 'Midnight & Sterling', desc: 'Formal candlelit reception and dinner.' },
    ],
  },
  {
    id: 'bengali',
    name: 'Bengali',
    region: 'Eastern India · Classic Heritage',
    note: 'Poetic rituals rich with conch shells, alpana art, red-and-white silk borders, and timeless hospitality.',
    rituals: [
      { name: 'Ashirbaad', day: 'Day I · Evening', attire: 'Ivory & Crimson Border', desc: 'Elders bless the couple with paddy, trefoil leaves, and heirloom gifts.' },
      { name: 'Gaye Holud', day: 'Day II · Morning', attire: 'Marigold & Terracotta', desc: 'Turmeric ceremony accompanied by traditional sweets and family gifts.' },
      { name: 'Subho Drishti', day: 'Day II · Evening', attire: 'Heritage Crimson & Gold', desc: 'Sacred first gaze and garland exchange beneath betel leaves.' },
      { name: 'Biye & Sindoor Daan', day: 'Day II · Night', attire: 'Banarasi Red & Ivory', desc: 'Evening vows by the sacred fire.' },
      { name: 'Bashi Biye', day: 'Day III · Morning', attire: 'Blush Pastel & Silk', desc: 'Quiet morning blessing as the bride departs with her new family.' },
      { name: 'Bou Bhaat', day: 'Day III · Evening', attire: 'Antique Gold & Wine', desc: 'Grand formal reception hosted by the groom’s household.' },
    ],
  },
  {
    id: 'gujarati',
    name: 'Gujarati',
    region: 'Western India · Vibrant Classic',
    note: 'Warm family hospitality uniting lively Garba evenings with graceful morning ceremonies and sweet banquets.',
    rituals: [
      { name: 'Chandlo Matli', day: 'Day I · Afternoon', attire: 'Ivory & Rose', desc: 'Formal engagement blessing marking the union of both families.' },
      { name: 'Pithi', day: 'Day II · Morning', attire: 'Marigold & White', desc: 'Fragrant turmeric and sandalwood ceremony with close relatives.' },
      { name: 'Garba & Raas', day: 'Day II · Evening', attire: 'Peacock, Emerald & Gold', desc: 'Traditional circle dances beneath warm courtyard lanterns.' },
      { name: 'Jaan & Ponkvu', day: 'Day III · Morning', attire: 'Crimson & Antique Gold', desc: 'Ceremonial welcome of the groom’s procession.' },
      { name: 'Hast Melap & Mangal Pheras', day: 'Day III · Midday', attire: 'Ivory, Red & Gold', desc: 'Joining of hands and four sacred rounds.' },
      { name: 'Reception', day: 'Day III · Evening', attire: 'Noir & Champagne', desc: 'Formal evening dinner and toasts.' },
    ],
  },
  {
    id: 'royal_heritage',
    name: 'Royal Heritage',
    region: 'Udaipur · Jaipur · Jodhpur',
    note: 'Palace courtyard grandeur designed for multi-day destination gatherings and candlelit winter evenings.',
    rituals: [
      { name: 'Welcome High Tea', day: 'Day I · Afternoon', attire: 'Ivory Linen & Pastels', desc: 'Courtyard welcome with regional refreshments and live sitar.' },
      { name: 'Royal Mehendi', day: 'Day II · Morning', attire: 'Emerald & Terracotta', desc: 'Poolside garden gathering with artisan henna and sunlit florals.' },
      { name: 'Sangeet Gala', day: 'Day II · Night', attire: 'Oxblood, Noir & Brass', desc: 'Formal black-tie gala dinner and musical performances.' },
      { name: 'Haldi Courtyard', day: 'Day III · Morning', attire: 'Marigold & Cream', desc: 'Intimate morning blessing with flower petals and dhol.' },
      { name: 'Baraat & Pheras', day: 'Day III · Sunset', attire: 'Royal Crimson & Gold', desc: 'Procession across the palace gates followed by dusk vows.' },
      { name: 'Grand Banquet', day: 'Day III · Night', attire: 'Black Tie & Antique Gold', desc: 'Seated formal dinner beneath heritage arches.' },
    ],
  },
  {
    id: 'intimate_civil',
    name: 'Intimate Civil',
    region: 'Contemporary · Minimal',
    note: 'An understated gathering focused on heartfelt vows, thoughtful dining, and effortless guest comfort.',
    rituals: [
      { name: 'Welcome Aperitif', day: 'Day I · Evening', attire: 'Champagne & Ivory', desc: 'Intimate cocktail hour for close family and out-of-town guests.' },
      { name: 'Civil Ceremony', day: 'Day II · Morning', attire: 'Ivory, Blush & Slate', desc: 'Personal vows and official signing in a quiet sunlit hall.' },
      { name: 'Seated Luncheon', day: 'Day II · Midday', attire: 'Sage & Warm Neutral', desc: 'Curated seasonal tasting menu with handwritten place cards.' },
      { name: 'Evening Soirée', day: 'Day II · Night', attire: 'Noir & Antique Gold', desc: 'Candlelit dinner, toasts, and chamber music.' },
    ],
  },
]

export function TraditionBlueprintSelector({
  defaultId = 'punjabi',
  tone = 'light',
}: {
  defaultId?: string
  tone?: 'light' | 'dark'
}) {
  const [selectedId, setSelectedId] = useState(defaultId)
  const active = TRADITION_BLUEPRINTS.find((b) => b.id === selectedId) ?? TRADITION_BLUEPRINTS[0]
  const isDark = tone === 'dark'

  return (
    <div className="space-y-8">
      {/* Horizontal/grid selector */}
      <div
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6"
        role="tablist"
        aria-label="Wedding tradition blueprints"
      >
        {TRADITION_BLUEPRINTS.map((bp) => {
          const isSelected = bp.id === active.id
          return (
            <button
              key={bp.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedId(bp.id)}
              className={`min-h-[52px] rounded-[4px] border px-3 py-3 text-left transition duration-200 ${
                isSelected
                  ? isDark
                    ? 'border-gold bg-burgundy-800 text-ivory'
                    : 'border-burgundy-900 bg-burgundy-900 text-ivory'
                  : isDark
                    ? 'border-gold/25 bg-burgundy-950/30 text-ivory/80 hover:border-gold/60 hover:text-ivory'
                    : 'border-gold/40 bg-ivory-light text-ink hover:border-gold-dark hover:bg-white'
              }`}
            >
              <div className="font-display text-lg font-medium leading-tight">{bp.name}</div>
              <div
                className={`mt-1 text-[10px] uppercase tracking-[0.12em] ${
                  isSelected
                    ? 'text-gold-light'
                    : isDark
                      ? 'text-gold/70'
                      : 'text-ink-muted'
                }`}
              >
                {bp.rituals.length} rituals
              </div>
            </button>
          )
        })}
      </div>

      {/* Auto-generated vertical timeline with thin gold connectors */}
      <div
        className={`rounded-[4px] border p-6 sm:p-8 ${
          isDark
            ? 'border-gold/35 bg-burgundy-950/35 text-ivory'
            : 'border-gold/45 bg-ivory-light text-ink'
        }`}
      >
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-gold/25 pb-5 sm:flex-row sm:items-end">
          <div>
            <p className={`editorial-kicker ${isDark ? 'text-gold' : 'text-gold-dark'}`}>
              {active.region}
            </p>
            <h3 className="font-display mt-1 text-3xl font-medium tracking-tight">
              {active.name} <span className="italic">Ritual Sequence</span>
            </h3>
          </div>
          <p
            className={`max-w-md text-sm leading-relaxed ${
              isDark ? 'text-ivory/80' : 'text-ink-soft'
            }`}
          >
            {active.note}
          </p>
        </div>

        <ol className="relative space-y-6 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-gold/45">
          {active.rituals.map((ritual, idx) => (
            <li key={ritual.name} className="relative flex flex-col gap-1.5 pl-8 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
              {/* Gold diamond node */}
              <span
                aria-hidden="true"
                className={`absolute left-[3px] top-[7px] h-[9px] w-[9px] rotate-45 border border-gold ${
                  idx === 0 || idx === active.rituals.length - 1 ? 'bg-gold' : isDark ? 'bg-burgundy-900' : 'bg-ivory-light'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h4 className="font-display text-2xl font-medium leading-tight">
                    {ritual.name}
                  </h4>
                  <span
                    className={`editorial-kicker text-[10px] ${
                      isDark ? 'text-gold/85' : 'text-gold-dark'
                    }`}
                  >
                    {ritual.day}
                  </span>
                </div>
                <p
                  className={`mt-1 max-w-xl text-sm leading-relaxed ${
                    isDark ? 'text-ivory/75' : 'text-ink-muted'
                  }`}
                >
                  {ritual.desc}
                </p>
              </div>
              <div className="mt-1 flex shrink-0 items-center gap-2.5 sm:mt-0">
                <DressCodeSwatches dressCode={ritual.attire} tone={isDark ? 'dark' : 'light'} />
                <span
                  className={`font-display text-sm italic ${
                    isDark ? 'text-ivory/80' : 'text-ink-soft'
                  }`}
                >
                  {ritual.attire}
                </span>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
