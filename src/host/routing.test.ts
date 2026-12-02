import { describe, expect, it } from 'vitest'
import { appPath, matchAppPath } from './routing.ts'

describe('host routing', () => {
  it('sends the site root to Linear Analytics and keeps that app on its path', () => {
    expect(matchAppPath('/', '/')).toEqual({ appId: 'linear-analytics', replaceWithDefault: true })
    expect(matchAppPath('/apaleo-analytics/', '/apaleo-analytics/')).toEqual({
      appId: 'linear-analytics',
      replaceWithDefault: true,
    })
    expect(matchAppPath('/linear-analytics', '/')).toEqual({ appId: 'linear-analytics', replaceWithDefault: false })
    expect(matchAppPath('/apaleo-analytics/linear-analytics', '/apaleo-analytics/')).toEqual({
      appId: 'linear-analytics',
      replaceWithDefault: false,
    })
    expect(appPath('linear-analytics', '/apaleo-analytics/')).toBe('/apaleo-analytics/linear-analytics')
  })

  it('resolves Feature Flags and falls back to Linear Analytics for an unknown path', () => {
    expect(matchAppPath('/feature-flags', '/')).toEqual({ appId: 'feature-flags', replaceWithDefault: false })
    expect(matchAppPath('/apaleo-analytics/feature-flags', '/apaleo-analytics/')).toEqual({
      appId: 'feature-flags',
      replaceWithDefault: false,
    })
    expect(appPath('feature-flags', '/')).toBe('/feature-flags')
    expect(matchAppPath('/unknown-app', '/')).toEqual({ appId: 'linear-analytics', replaceWithDefault: false })
  })
})
