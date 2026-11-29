import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { configureAuditOxProductPaths } from '../src/product-environment.ts'

function application() {
  const paths = new Map<string, string>([['appData', 'C:\\Users\\auditor\\AppData\\Roaming']])
  return {
    paths,
    setName: vi.fn(),
    getPath: vi.fn((name: 'appData') => paths.get(name)!),
    setPath: vi.fn((name: 'userData' | 'logs', value: string) => { paths.set(name, value) }),
  }
}

describe('AuditOx product isolation', () => {
  it('ignores inherited DSH_HOME and installs product-owned roots', () => {
    const app = application()
    const env = { DSH_HOME: 'C:\\Users\\auditor\\.dsh' }
    expect(configureAuditOxProductPaths(app, env)).toEqual({
      root: join('C:\\Users\\auditor\\AppData\\Roaming', 'AIAuditOx'),
      userData: join('C:\\Users\\auditor\\AppData\\Roaming', 'AIAuditOx', 'desktop'),
      dshHome: join('C:\\Users\\auditor\\AppData\\Roaming', 'AIAuditOx', 'harness'),
      logs: join('C:\\Users\\auditor\\AppData\\Roaming', 'AIAuditOx', 'logs'),
    })
    expect(app.setName).toHaveBeenCalledWith('AIAuditOx')
    expect(app.setPath).toHaveBeenCalledWith('userData', join('C:\\Users\\auditor\\AppData\\Roaming', 'AIAuditOx', 'desktop'))
    expect(env.DSH_HOME).toBe(join('C:\\Users\\auditor\\AppData\\Roaming', 'AIAuditOx', 'harness'))
  })

  it('accepts only the AuditOx home override', () => {
    const app = application()
    const env = { AUDITOX_HOME: 'D:\\AuditOxData', DSH_HOME: 'C:\\Users\\auditor\\.dsh' }
    expect(configureAuditOxProductPaths(app, env).dshHome).toBe(join('D:\\AuditOxData', 'harness'))
    expect(env.DSH_HOME).toBe(join('D:\\AuditOxData', 'harness'))
  })
})
