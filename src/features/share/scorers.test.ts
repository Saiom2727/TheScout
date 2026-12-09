import { describe, expect, it } from 'vitest'
import { groupScorers, scorerLines } from './scorers'

describe('groupScorers', () => {
  it('keeps every goal: seven unknown goals become one line, not six', () => {
    const goals = Array.from({ length: 7 }, () => ({ name: null, tag: '' as const, minute: null }))
    expect(groupScorers(goals)).toEqual(['Unknown scorer ×7'])
  })

  it('groups a scorer’s minutes and marks penalties and own goals', () => {
    expect(
      groupScorers([
        { name: 'Ana', tag: '', minute: 40 },
        { name: 'Bo', tag: ' (P)', minute: 9 },
        { name: 'Ana', tag: '', minute: 12 },
        { name: 'Ana', tag: '', minute: null },
        { name: 'Cy', tag: ' (OG)', minute: null },
      ]),
    ).toEqual(['Ana 12′, 40′ +1', 'Bo (P) 9′', 'Cy (OG)'])
  })
})

describe('scorerLines', () => {
  it('fits, or shows how many are hidden', () => {
    expect(scorerLines(['a', 'b'], 3)).toEqual(['a', 'b'])
    expect(scorerLines(['a', 'b', 'c', 'd', 'e'], 3)).toEqual(['a', 'b', '+3 more'])
  })
})
