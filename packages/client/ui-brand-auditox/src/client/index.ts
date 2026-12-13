/** AuditOx browser identity: branded slots, paper-ledger tokens and blank-home artwork. */
import { createElement } from 'react'
import globalCss from './AuditOxGlobal.css?inline'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-theme/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { SidebarRightTabDefinition } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { ThemeTokenOverrides } from '@deepseek-ai/dsh-client-ui-theme/client'
import { AuditOxBrandMark, AuditOxBrandName, AuditOxHeroMark } from './brand/Brand.tsx'
import { AuditOxHomeFrame } from './brand/HomeFrame.tsx'
import { AuditDossier, AuditDossierTitle } from './AuditDossier.tsx'
import { AuditDossierButton } from './AuditDossierButton.tsx'
import { AuditOxShellHeader } from './AuditOxShellHeader.tsx'

/** Client services consumed by the brand contribution. */
export const inject = ['slots', 'theme', 'sidebarRight', 'sidebarRightTabs', 'layout']

const DOSSIER_ID = '@deepseek-ai/dsh-client-ui-brand-auditox:dossier'
const DOSSIER_KIND = 'auditox-dossier'
const dossierDefinition: SidebarRightTabDefinition = {
  id: DOSSIER_ID,
  kind: DOSSIER_KIND,
  priority: 'extension',
  title: () => '审计档案',
}

const TOKENS: ThemeTokenOverrides = {
  '--dsw-alias-bg-base': { light: '#F5F8FA', dark: '#07131E' },
  '--dsw-alias-bg-layer-1': { light: '#FFFFFF', dark: '#0D2232' },
  '--dsw-alias-bg-layer-2': { light: '#EFF4F8', dark: '#112A3D' },
  '--dsw-alias-bg-overlay': { light: '#FFFFFF', dark: '#0D2232' },
  '--dsw-alias-border-l1': { light: '#D8E2E9', dark: '#294457' },
  '--dsw-alias-border-l2': { light: '#BCCBD5', dark: '#3A5A6E' },
  '--dsw-alias-brand-primary': { light: '#14547F', dark: '#4C8FB5' },
  '--dsw-alias-label-primary': { light: '#102A3A', dark: '#F5F8FA' },
  '--dsw-alias-label-secondary': { light: '#4C6371', dark: '#B2C4D0' },
  '--dsw-alias-state-error-primary': { light: '#B03A30', dark: '#E58A82' },
  '--dsw-alias-state-idle-primary': { light: '#5E7280', dark: '#92A8B7' },
  '--dsw-alias-state-success-primary': { light: '#2D6A4F', dark: '#65B58E' },
  '--dsw-alias-state-warn-primary': { light: '#8A651F', dark: '#D9B25E' },
  '--dsw-specific-sidebar-fill': { light: '#F8FAFC', dark: '#091823' },
}

/** Register AuditOx theme overrides and the shipped brand slot occupants. */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => {
    const style = document.createElement('style')
    style.dataset.auditoxGlobal = ''
    style.textContent = globalCss
    document.head.append(style)
    return () => { style.remove() }
  }, 'ui-brand-auditox: global workbench surface')
  ctx.effect(
    () => ctx.theme.overrideTokens('@deepseek-ai/dsh-client-ui-brand-auditox', TOKENS),
    'ui-brand-auditox: official deep-blue evidence palette',
  )
  ctx.slots.inject('shell.header', () =>
    ctx.slots.register({ name: 'shell.header', id: 'auditox-global-header', order: 10 }, () => createElement(AuditOxShellHeader, { layout: ctx.layout })),
  )
  ctx.slots.inject('sidebar.brand.mark', () =>
    ctx.slots.register({ name: 'sidebar.brand.mark' }, AuditOxBrandMark),
  )
  ctx.slots.inject('sidebar.brand.name', () =>
    ctx.slots.register({ name: 'sidebar.brand.name' }, AuditOxBrandName),
  )
  ctx.slots.inject('conversation.hero.brand.mark', () =>
    ctx.slots.register({ name: 'conversation.hero.brand.mark' }, AuditOxHeroMark),
  )
  ctx.slots.inject('conversation.hero.frame', () =>
    ctx.slots.register({ name: 'conversation.hero.frame', id: 'auditox-paper-ledger' }, AuditOxHomeFrame),
  )
  ctx.effect(() => ctx.sidebarRightTabs.register(dossierDefinition), 'ui-brand-auditox: dossier tab type')
  ctx.slots.inject('sidebar.right.pane.tab', () =>
    ctx.slots.register({ name: 'sidebar.right.pane.tab', key: DOSSIER_ID }, AuditDossier),
  )
  ctx.slots.inject('sidebar.right.pane.tab.title', () =>
    ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: DOSSIER_ID }, AuditDossierTitle),
  )
  ctx.slots.inject('conversation.session.header.actions', () =>
    ctx.slots.register({
      name: 'conversation.session.header.actions',
      id: 'auditox-dossier',
      order: 10,
      inject: () => ({ openDossier: () => { ctx.sidebarRight.openTab(DOSSIER_KIND) } }),
    }, AuditDossierButton),
  )
}
