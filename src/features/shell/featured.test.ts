import { describe, expect, it } from 'vitest'
import { isFrontPageSafe, pickFeatured } from './featured'

const match = (id: string, home_score: number, away_score: number) => ({ id, home_score, away_score })

describe('pickFeatured', () => {
  it('prefers a live match, even at 0-0', () => {
    expect(pickFeatured([match('live', 0, 0)], [match('a', 2, 1)])?.id).toBe('live')
  })
  it('otherwise takes the latest result that had goals', () => {
    expect(pickFeatured([], [match('a', 0, 0), match('b', 2, 1), match('c', 5, 0)])?.id).toBe('b')
  })
  it('falls back to a goalless result, then to nothing', () => {
    expect(pickFeatured([], [match('a', 0, 0)])?.id).toBe('a')
    expect(pickFeatured([], [])).toBeNull()
  })
})

describe('isFrontPageSafe', () => {
  it('blocks a slur however it is spaced, cased or spelled with digits', () => {
    for (const name of ['FaggotFC', 'f a g g o t united', 'F@gg0t'])
      expect(isFrontPageSafe('GOAT FC', name)).toBe(false)
  })
  it('allows ordinary names and missing ones', () => {
    expect(isFrontPageSafe('Scunthorpe', 'Kike', 'Nigar', 'Niger FC', null, undefined)).toBe(true)
  })
})
