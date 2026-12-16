import { describe, expect, it } from 'vitest'
import {
  validateEmail,
  validateOptionalVideoUrl,
  validateUsername,
  validateVideoSource,
} from './validation'

describe('validation', () => {
  it('validates username length and charset', () => {
    expect(validateUsername('')).toMatch(/مطلوب/)
    expect(validateUsername('ab')).toMatch(/٣/)
    expect(validateUsername('good.user_1')).toBeNull()
    expect(validateUsername('bad user')).toMatch(/إنجليزية/)
  })

  it('validates email', () => {
    expect(validateEmail('')).toMatch(/مطلوب/)
    expect(validateEmail('not-an-email')).toMatch(/صالح/)
    expect(validateEmail('u@mosques.local')).toBeNull()
  })

  it('validates video URL and source', () => {
    expect(validateOptionalVideoUrl('')).toBeNull()
    expect(validateOptionalVideoUrl('javascript:alert(1)')).toMatch(/http/)
    expect(validateOptionalVideoUrl('http://localhost/v.mp4')).toBeNull()
    expect(validateVideoSource(null, '')).toMatch(/رابط/)
    expect(validateVideoSource(null, 'https://x.com/a.mp4')).toBeNull()
  })
})