import { describe, expect, it } from 'vitest'
import {
  findDuplicateMosqueAtLocation,
  isDuplicateMosqueAtLocation,
  isSameMapLocation,
  normalizeMosqueName,
} from './mosqueDuplicate'

describe('mosque duplicate location helpers', () => {
  it('normalizes Arabic mosque names', () => {
    expect(normalizeMosqueName('  دار  الأرقم ')).toBe('دار الارقم')
    expect(normalizeMosqueName('دار الارقم')).toBe(
      normalizeMosqueName('دار الأرقم'),
    )
  })

  it('treats nearly identical coordinates as the same map location', () => {
    expect(isSameMapLocation(30.0444, 31.2357, 30.044401, 31.235702)).toBe(true)
    expect(isSameMapLocation(30.0444, 31.2357, 30.0544, 31.2357)).toBe(false)
    expect(isSameMapLocation(30.0444, 31.2357, null, 31.2357)).toBe(false)
  })

  it('detects any mosque at the same map location', () => {
    const candidate = {
      name: 'دار الارقم',
      latitude: 30.0444,
      longitude: 31.2357,
    }
    expect(
      isDuplicateMosqueAtLocation(candidate, {
        name: 'مسجد آخر',
        latitude: 30.0444004,
        longitude: 31.2357002,
      }),
    ).toBe(true)
    expect(
      isDuplicateMosqueAtLocation(candidate, {
        name: 'دار الارقم',
        latitude: 30.1,
        longitude: 31.2357,
      }),
    ).toBe(false)
    expect(
      isDuplicateMosqueAtLocation(
        {
          name: 'الشخ عبد الحميد عوض',
          latitude: 30.05667800028758,
          longitude: 31.346704999578133,
        },
        {
          name: 'الشخ عبد الحميد عوض',
          latitude: 30.056621000341448,
          longitude: 31.34670399975323,
        },
      ),
    ).toBe(true)
    expect(
      isDuplicateMosqueAtLocation(
        {
          name: 'مسجد مختلف',
          latitude: 30.05667800028758,
          longitude: 31.346704999578133,
        },
        {
          name: 'الشخ عبد الحميد عوض',
          latitude: 30.056621000341448,
          longitude: 31.34670399975323,
        },
      ),
    ).toBe(false)
    expect(
      findDuplicateMosqueAtLocation(candidate, [
        {
          name: 'مسجد بعيد',
          latitude: 30.1,
          longitude: 31.2357,
        },
        {
          name: 'مسجد آخر',
          latitude: 30.0444,
          longitude: 31.2357,
        },
      ])?.name,
    ).toBe('مسجد آخر')
  })
})
