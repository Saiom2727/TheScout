import { describe, expect, it } from 'vitest'
import { safeNextPath } from './redirect'

describe('safeNextPath', () => {
  it.each([
    ['/account', '/account'],
    ['/teams/riverside?tab=squad#top', '/teams/riverside?tab=squad#top'],
  ])('allows same-site path %s', (input, expected) => {
    expect(safeNextPath(input)).toBe(expected)
  })

  it.each([
    ['https://evil.example', 'absolute URL'],
    ['//evil.example', 'protocol-relative URL'],
    ['/\\evil.example', 'backslash trick'],
    ['javascript:alert(1)', 'javascript: URL'],
    ['account', 'relative path without slash'],
    ['', 'empty string'],
    [undefined, 'undefined'],
    [42, 'non-string'],
    ['/' + 'a'.repeat(600), 'overlong path'],
  ])('rejects %s (%s)', (input, _reason) => {
    expect(safeNextPath(input, '/home')).toBe('/home')
  })
})
