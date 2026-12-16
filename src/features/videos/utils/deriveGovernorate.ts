import { APP_CONFIG } from '@/config/app'
import {
  GOVERNORATE_ENTRIES,
  findGovernorateByName,
} from '@/constants/governorates'
import { isSpecified } from '@/utils/isSpecified'

/** Pull governorate from layer field or from address text (e.g. محافظة الغربية). */
export function deriveGovernorate(
  governorate: string | null | undefined,
  address: string | null | undefined,
): string | null {
  const direct = (governorate || '').trim()
  if (isSpecified(direct) && direct !== APP_CONFIG.unspecified) {
    return findGovernorateByName(direct)?.name ?? direct
  }

  const text = (address || '').trim()
  if (!text) return null

  const fromPrefix = text.match(/محافظة\s+([^\-–|,،]+)/)
  if (fromPrefix?.[1]) {
    const hit = findGovernorateByName(`محافظة ${fromPrefix[1].trim()}`)
    if (hit) return hit.name
  }

  for (const gov of GOVERNORATE_ENTRIES) {
    const short = gov.name.replace(/^محافظة\s+/, '')
    if (text.includes(gov.name) || text.includes(short)) {
      return gov.name
    }
  }

  return null
}
