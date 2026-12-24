import { describe, expect, it } from 'vitest'
import { dbErrorMessage } from './forms'

describe('dbErrorMessage', () => {
  it('hides raw Postgres check-constraint errors', () => {
    const message = dbErrorMessage({
      code: '23514',
      message: 'new row for relation "teams" violates check constraint "teams_name_check"',
    })
    expect(message).toBe('Some of those details aren’t valid. Check them and try again.')
  })

  it('keeps messages our own functions raise with the same code', () => {
    const message = 'Pick a group for this team'
    expect(dbErrorMessage({ code: '23514', message })).toBe(message)
  })
})
