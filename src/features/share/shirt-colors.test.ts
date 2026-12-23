import { describe, expect, it } from 'vitest'
import { awayColor } from './shirt-colors'

describe('awayColor', () => {
  it('keeps the away colour unless the two shirts would look alike', () => {
    expect(awayColor('#c81e3a', '#1d4ed8')).toBe('#1d4ed8')
    expect(awayColor('#0c0d10', '#0c0d10')).toBe('#f1f1ee')
    expect(awayColor('#ffffff', '#f4f4ef')).toBe('#1b1b1e')
  })
})
