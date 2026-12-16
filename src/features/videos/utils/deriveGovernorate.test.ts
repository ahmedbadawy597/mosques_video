import { describe, expect, it } from 'vitest'
import { deriveGovernorate } from './deriveGovernorate'

describe('deriveGovernorate', () => {
  it('keeps a real governorate field', () => {
    expect(deriveGovernorate('محافظة الغربية', 'حي المشروع')).toBe(
      'محافظة الغربية',
    )
  })

  it('derives from address when field is unspecified', () => {
    expect(
      deriveGovernorate(
        'غير محدد',
        'حي المشروع - محله زياد - مركز سمنود - محافظة الغربية',
      ),
    ).toBe('محافظة الغربية')
  })

  it('returns null when nothing usable', () => {
    expect(deriveGovernorate('غير محدد', 'عنوان بدون محافظة')).toBeNull()
  })
})
