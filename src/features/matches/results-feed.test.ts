import { describe, expect, it } from 'vitest'
import { buildResultsFeed, caughtUpIndex } from './results-feed'

const H = 3600_000
const t0 = Date.parse('2026-12-19T18:00:00Z')
const at = (hoursAgo: number) => new Date(t0 - hoursAgo * H).toISOString()
const m = (id: string, edition: string | null, hoursAgo: number, photoCount = 0, mine = false) => ({
  id,
  edition_id: edition,
  finalized_at: at(hoursAgo),
  photoCount,
  mine,
})

describe('buildResultsFeed', () => {
  it('rolls up a tournament session into one post at its newest match', () => {
    const feed = buildResultsFeed([m('a', 'cup', 0), m('b', 'cup', 1), m('c', 'cup', 2)])
    expect(feed).toHaveLength(1)
    expect(feed[0]).toMatchObject({ kind: 'roundup', key: 'a', editionId: 'cup' })
    expect(feed[0]!.kind === 'roundup' && feed[0]!.matches.map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })

  it('groups across other posts in between', () => {
    const feed = buildResultsFeed([m('a', 'cup', 0), m('f', null, 1), m('b', 'cup', 2)])
    expect(feed.map((i) => i.kind)).toEqual(['roundup', 'match'])
  })

  it('rolls up other people’s friendlies together', () => {
    const feed = buildResultsFeed([m('f1', null, 0), m('a', 'cup', 1), m('f2', null, 2)])
    expect(feed.map((i) => [i.kind, i.key])).toEqual([
      ['roundup', 'f1'],
      ['match', 'a'],
    ])
  })

  it('keeps matches with photos and the viewer’s own matches as full posts', () => {
    const feed = buildResultsFeed([m('a', 'cup', 0, 3), m('b', 'cup', 1, 0, true), m('c', 'cup', 1)])
    expect(feed.map((i) => i.key)).toEqual(['a', 'b', 'c'])
    expect(feed.every((i) => i.kind === 'match')).toBe(true)
  })

  it('starts a new round-up outside the window', () => {
    const feed = buildResultsFeed([m('a', 'cup', 0), m('b', 'cup', 5), m('c', 'cup', 20), m('d', 'cup', 24)])
    expect(feed.map((i) => i.key)).toEqual(['a', 'c'])
  })
})

describe('caughtUpIndex', () => {
  it('marks the first item older than a week, never the first item', () => {
    const items = [{ at: at(1) }, { at: at(48) }, { at: at(24 * 9) }]
    expect(caughtUpIndex(items, t0)).toBe(2)
    expect(caughtUpIndex([{ at: at(24 * 9) }], t0)).toBe(-1)
    expect(caughtUpIndex([{ at: at(1) }], t0)).toBe(-1)
  })
})
