/** Product-owned application identity and isolated local data roots. */
import { join } from 'node:path'

/** Root folder shared by Desktop preferences, logs and Harness data. */
export const AUDITOX_HOME_FOLDER = 'AIAuditOx'
/** Electron application name used for menus, logs and the single-instance identity. */
export const AUDITOX_APPLICATION_NAME = 'AIAuditOx'

/** Minimal Electron path surface needed before app readiness. */
export interface AuditOxApplicationPaths {
  getPath(name: 'appData'): string
  setName?(name: string): void
  setPath?(name: 'userData' | 'logs', path: string): void
}

/** Resolved product paths installed into Electron and the Harness Host. */
export interface AuditOxProductPaths {
  readonly root: string
  readonly userData: string
  readonly dshHome: string
  readonly logs: string
}

/**
 * Isolate AuditOx from any locally installed DeepSeek Harness profile.
 *
 * `AUDITOX_HOME` is the only override. Inherited `DSH_HOME` is intentionally
 * ignored so a globally configured upstream profile cannot capture the product.
 * @param application - Electron application path surface.
 * @param environment - process environment updated for the bundled Host.
 * @returns Product roots used by the Desktop shell.
 */
export function configureAuditOxProductPaths(
  application: AuditOxApplicationPaths,
  environment: NodeJS.ProcessEnv = process.env,
): AuditOxProductPaths {
  const configured = environment.AUDITOX_HOME?.trim()
  const root = configured === undefined || configured === '' ? join(application.getPath('appData'), AUDITOX_HOME_FOLDER) : configured
  const paths = {
    root,
    userData: join(root, 'desktop'),
    dshHome: join(root, 'harness'),
    logs: join(root, 'logs'),
  }
  application.setName?.(AUDITOX_APPLICATION_NAME)
  application.setPath?.('userData', paths.userData)
  application.setPath?.('logs', paths.logs)
  environment.DSH_HOME = paths.dshHome
  return paths
}
