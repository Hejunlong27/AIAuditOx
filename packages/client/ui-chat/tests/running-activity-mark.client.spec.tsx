// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { RunningActivityMark } from '../src/client/chat/RunningActivityMark.tsx'

afterEach(cleanup)

describe('RunningActivityMark', () => {
  it('renders a decorative AuditOx pulse without inline animation state', () => {
    const view = render(<RunningActivityMark />)
    const icon = view.container.firstElementChild!
    expect(icon.tagName).toBe('SPAN')
    expect(icon.getAttribute('aria-hidden')).toBe('true')
    expect(icon.querySelectorAll('svg')).toHaveLength(2)
    expect(icon.querySelector('circle')).not.toBeNull()
    expect(icon.querySelectorAll('path')).toHaveLength(2)
    expect(view.container.querySelector('animate')).toBeNull()
    expect(view.container.querySelector('img')).toBeNull()
    expect(view.container.querySelector('[style]')).toBeNull()
  })
})
