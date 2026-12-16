/** Official governorate list from gov_code.xls (ArcGIS `gov_code` / `gov_name_ar`). */
export const GOVERNORATE_ENTRIES = [
  { code: 1, name: 'محافظة القاهرة' },
  { code: 2, name: 'محافظة الاسكندرية' },
  { code: 3, name: 'محافظة بورسعيد' },
  { code: 4, name: 'محافظة السويس' },
  { code: 11, name: 'محافظة دمياط' },
  { code: 12, name: 'محافظة الدقهلية' },
  { code: 13, name: 'محافظة الشرقية' },
  { code: 14, name: 'محافظة القليوبية' },
  { code: 15, name: 'محافظة كفر الشيخ' },
  { code: 16, name: 'محافظة الغربية' },
  { code: 17, name: 'محافظة المنوفية' },
  { code: 18, name: 'محافظة البحيرة' },
  { code: 19, name: 'محافظة الاسماعيلية' },
  { code: 21, name: 'محافظة الجيزة' },
  { code: 22, name: 'محافظة بنى سويف' },
  { code: 23, name: 'محافظة الفيوم' },
  { code: 24, name: 'محافظة المنيا' },
  { code: 25, name: 'محافظة اسيوط' },
  { code: 26, name: 'محافظة سوهاج' },
  { code: 27, name: 'محافظة قنا' },
  { code: 28, name: 'محافظة اسوان' },
  { code: 29, name: 'محافظة الاقصر' },
  { code: 31, name: 'محافظة البحر الاحمر' },
  { code: 32, name: 'محافظة الوادى الجديد' },
  { code: 33, name: 'محافظة مطروح' },
  { code: 34, name: 'محافظة شمال سيناء' },
  { code: 35, name: 'محافظة جنوب سيناء' },
] as const

export type GovernorateEntry = (typeof GOVERNORATE_ENTRIES)[number]
export type Governorate = GovernorateEntry['name']

/** Names only (legacy helpers / tests). Sorted by code. */
export const GOVERNORATES = GOVERNORATE_ENTRIES.map((g) => g.name)

function normalizeArabic(value: string): string {
  return value
    .trim()
    .replace(/\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
}

export function formatGovernorateOption(entry: {
  code: number
  name: string
}): string {
  return `${String(entry.code).padStart(2, '0')} · ${entry.name}`
}

export function findGovernorateByName(
  name: string | null | undefined,
): GovernorateEntry | null {
  const raw = (name || '').trim()
  if (!raw) return null
  const direct = GOVERNORATE_ENTRIES.find((g) => g.name === raw)
  if (direct) return direct

  const normalized = normalizeArabic(raw)
  const withPrefix = normalized.startsWith('محافظه')
    ? normalized
    : `محافظه ${normalized}`

  return (
    GOVERNORATE_ENTRIES.find((g) => {
      const n = normalizeArabic(g.name)
      const short = n.replace(/^محافظه\s+/, '')
      return (
        n === normalized ||
        n === withPrefix ||
        short === normalized ||
        normalized.includes(short)
      )
    }) ?? null
  )
}

export function findGovernorateByCode(
  code: number | string | null | undefined,
): GovernorateEntry | null {
  const n = typeof code === 'string' ? Number(code) : code
  if (n == null || !Number.isFinite(n)) return null
  return GOVERNORATE_ENTRIES.find((g) => g.code === n) ?? null
}

export function getGovernorateCode(
  name: string | null | undefined,
): number | null {
  return findGovernorateByName(name)?.code ?? null
}
