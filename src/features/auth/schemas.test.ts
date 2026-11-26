import { describe, expect, it } from 'vitest'
import { formFields, logInSchema, resetPasswordSchema, signUpSchema } from './schemas'

describe('signUpSchema', () => {
  it('normalises email case and whitespace', () => {
    const r = signUpSchema.parse({ email: '  Player@Example.COM ', password: 'goalgoal' })
    expect(r.email).toBe('player@example.com')
  })

  it.each([
    [{ email: 'nope', password: 'goalgoal' }, 'email'],
    [{ email: 'a@b.co', password: 'short' }, 'password'],
    [{ email: 'a@b.co', password: 'x'.repeat(73) }, 'password'],
    [{ password: 'goalgoal' }, 'email'],
  ])('rejects %j on %s', (input, field) => {
    const r = signUpSchema.safeParse(input)
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.path[0]).toBe(field)
  })
})

describe('logInSchema', () => {
  it('requires a password', () => {
    expect(logInSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false)
  })
})

describe('resetPasswordSchema', () => {
  it('requires matching passwords', () => {
    const r = resetPasswordSchema.safeParse({ password: 'goalgoal', confirm: 'goalgoa1' })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.path).toEqual(['confirm'])
  })
})

describe('formFields', () => {
  it('keeps the first string value of each key and ignores files', () => {
    const fd = new FormData()
    fd.append('email', 'first@example.com')
    fd.append('email', 'second@example.com')
    fd.append('avatar', new Blob(['x']), 'a.png')
    expect(formFields(fd)).toEqual({ email: 'first@example.com' })
  })
})
