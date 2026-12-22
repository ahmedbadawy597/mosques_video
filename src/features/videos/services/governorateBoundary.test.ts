import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  governorateLayerCode,
  isPointInsideGovernorate,
  loadGovernorateBoundary,
  outsideGovernorateMessage,
} from './governorateBoundary'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('governorate boundary', () => {
  it('matches dropdown governorates to the padded layer code', () => {
    expect(governorateLayerCode('محافظة القاهرة')).toBe('01')
    expect(governorateLayerCode('محافظة بورسعيد')).toBe('03')
    expect(governorateLayerCode('محافظة المنيا')).toBe('24')
    expect(governorateLayerCode('')).toBeNull()
  })

  it('loads the selected governorate outline', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { gov_code: '01', gov_a_name: 'القاهره' },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [31, 30],
                  [32, 30],
                  [32, 31],
                  [31, 30],
                ],
              ],
            },
          },
        ],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const feature = await loadGovernorateBoundary('محافظة القاهرة')
    expect(feature.geometry.type).toBe('Polygon')
    const url = String(fetchMock.mock.calls[0]?.[0])
    expect(url).toContain('/Transfers/FeatureServer/0/query')
    expect(decodeURIComponent(url)).toContain("gov_code='01'")
    expect(url).toContain('f=geojson')
  })

  it('uses the boundary layer to decide whether a point is inside', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ count: 1 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ count: 0 }),
      })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      isPointInsideGovernorate('محافظة القاهرة', 30.0444, 31.2357),
    ).resolves.toBe(true)
    await expect(
      isPointInsideGovernorate('محافظة القاهرة', 31.2001, 29.9187),
    ).resolves.toBe(false)

    const url = decodeURIComponent(String(fetchMock.mock.calls[0]?.[0]))
    expect(url).toContain('spatialRel=esriSpatialRelIntersects')
    expect(url).toContain('returnCountOnly=true')
  })

  it('names the selected governorate in the outside-boundary message', () => {
    expect(outsideGovernorateMessage('محافظة بورسعيد')).toBe(
      'الموقع المحدد خارج حدود محافظة بورسعيد. اختر نقطة داخل حدود المحافظة.',
    )
  })
})
