import { describe, expect, it } from 'vitest'
import { mergeAuditOxOverlay } from '../src/project-manager.ts'

const START = '# >>> AIAuditOx managed product overlay >>>'
const END = '# <<< AIAuditOx managed product overlay <<<'

describe('AuditOx product overlay', () => {
  it('appends one managed block to profile-authored patches', () => {
    const patch = mergeAuditOxOverlay('- id: user-setting\n', `${START}\n- id: brand\n${END}\n`)
    expect(patch).toBe(`- id: user-setting\n\n${START}\n- id: brand\n${END}\n`)
  })

  it('replaces the managed block and keeps later user edits', () => {
    const existing = `- id: first\n\n${START}\n- id: old-brand\n${END}\n\n- id: after\n`
    const patch = mergeAuditOxOverlay(existing, `${START}\n- id: new-brand\n${END}`)
    expect(patch).toContain('- id: first')
    expect(patch).toContain('- id: new-brand')
    expect(patch).toContain('- id: after')
    expect(patch).not.toContain('- id: old-brand')
    expect(patch.split(START)).toHaveLength(2)
  })

  it('refuses an unmarked overlay or a half-marked profile', () => {
    expect(() => mergeAuditOxOverlay('', '- id: brand\n')).toThrow(/ownership markers/u)
    expect(() => mergeAuditOxOverlay(`${START}\n- id: brand\n`, `${START}\n- id: brand\n${END}`)).toThrow(/incomplete/u)
  })
  it('replaces the generated empty-array placeholder', () => {
    const patch = mergeAuditOxOverlay('# profile comment\n[]\n', `${START}\n- id: brand\n${END}`)
    expect(patch.startsWith('[]')).toBe(false)
    expect(patch).toContain('# profile comment')
    expect(patch).toContain('- id: brand')
  })
})
