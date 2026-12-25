import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_RECORDING_EFFECT_ID,
  getRecordingEffect,
  isRecordingEffectId,
  loadRecordingEffectId,
  RECORDING_EFFECT_STORAGE_KEY,
  RECORDING_EFFECTS,
  saveRecordingEffectId,
} from './recordingEffects'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('recordingEffects', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defines all 7 required recording frame effects with unique ids', () => {
    const ids = RECORDING_EFFECTS.map((effect) => effect.id)
    expect(ids).toEqual([
      'glow',
      'aurora',
      'neon-border',
      'cover-blur',
      'crt',
      'minimal',
      'particles',
    ])
    expect(new Set(ids).size).toBe(7)
  })

  it('validates and falls back to glow for unknown ids', () => {
    expect(isRecordingEffectId('aurora')).toBe(true)
    expect(isRecordingEffectId('crt')).toBe(true)
    expect(isRecordingEffectId('particles')).toBe(true)
    expect(isRecordingEffectId('unknown')).toBe(false)
    expect(getRecordingEffect('unknown').id).toBe(DEFAULT_RECORDING_EFFECT_ID)
    expect(getRecordingEffect(null).id).toBe('glow')
  })

  it('persists and restores the selected recording effect safely', () => {
    expect(loadRecordingEffectId()).toBe('glow')
    saveRecordingEffectId('neon-border')
    expect(window.localStorage.getItem(RECORDING_EFFECT_STORAGE_KEY)).toBe(
      'neon-border',
    )
    expect(loadRecordingEffectId()).toBe('neon-border')

    window.localStorage.setItem(RECORDING_EFFECT_STORAGE_KEY, 'invalid')
    expect(loadRecordingEffectId()).toBe('glow')
  })

  it('handles localStorage errors without throwing', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('denied')
        },
        setItem: () => {
          throw new Error('quota')
        },
      },
    })

    expect(loadRecordingEffectId()).toBe('glow')
    expect(() => saveRecordingEffectId('crt')).not.toThrow()
  })
})
