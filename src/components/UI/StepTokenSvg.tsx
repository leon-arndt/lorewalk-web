import { useLocale } from '@/contexts/LocaleContext'
import { TOKEN_ART_MONTHS } from '@/data/stepTokenDesigns'
import { forest, indigo, ink, ochre, paperCard, stamp } from '@/lib/theme'
import { MONO } from '@/lib/paper'

const TONES = [indigo, forest, ochre, stamp]

const C = 50
const BEADS = 24

// The token of one goal month. A month with a final design shows its picture.
// Any other month shows a flat coin with a beaded rim, the month, and the year.
export function StepTokenSvg({ monthKey, size = 72 }: { monthKey: string; size?: number }) {
  const { locale } = useLocale()
  if (TOKEN_ART_MONTHS.includes(monthKey)) {
    return <img src={`/tokens/${monthKey}.png`} alt="" width={size} height={size} style={{ display: 'block', borderRadius: '50%' }} />
  }
  const [y, m] = monthKey.split('-').map(Number)
  const tone = TONES[(m - 1) % TONES.length]
  const label = new Date(y, m - 1, 1).toLocaleDateString(locale, { month: 'short' }).replace(/\.$/, '')
  const beads = Array.from({ length: BEADS }, (_, i) => {
    const a = (i / BEADS) * 2 * Math.PI
    return { x: C + 40.5 * Math.cos(a), y: C + 40.5 * Math.sin(a) }
  })
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <circle cx={C} cy={C} r="47" fill={paperCard} stroke={ink} strokeWidth="2" />
      {beads.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r="1.6" fill={tone} />)}
      <circle cx={C} cy={C} r="34" fill={`${tone}26`} stroke={tone} strokeWidth="1.5" />
      <text x={C} y={C + 3} textAnchor="middle" fontFamily={MONO} fontWeight="500" fontSize={label.length > 4 ? 13 : 20} fill={ink}>
        {label}
      </text>
      <text x={C} y={C + 19} textAnchor="middle" fontFamily={MONO} fontSize="11" fill={ink}>
        {y}
      </text>
    </svg>
  )
}
