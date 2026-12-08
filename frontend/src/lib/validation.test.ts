import { describe, expect, it } from 'vitest'
import { emailSchema, passwordSchema, passwordScore } from './validation'

describe('passwordSchema (mirrors the backend policy)', () => {
  it.each([
    ['short1', false],
    ['onlyletterslong', false],
    ['1234567890', false],
    ['correct-horse-9', true],
    ['a'.repeat(71) + '1', true],
    ['a'.repeat(72) + '1', false],
  ])('%s -> %s', (password, valid) => {
    expect(passwordSchema.safeParse(password).success).toBe(valid)
  })

  it('scores strength monotonically for the meter', () => {
    expect(passwordScore('')).toBe(0)
    expect(passwordScore('abcdefghi1')).toBe(1)
    expect(passwordScore('Abcdefghijklmn1!')).toBe(4)
  })
})

describe('emailSchema', () => {
  it('trims and validates', () => {
    expect(emailSchema.parse('  shopper@example.com ')).toBe('shopper@example.com')
    expect(emailSchema.safeParse('not-an-email').success).toBe(false)
  })
})
