import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

const THEME_KEY = 'theme'
const FONT_SCALE_KEY = 'ruangbk_font_scale'
const DYSLEXIA_KEY = 'ruangbk_dyslexia_mode'

const VALID_SCALES = ['sm', 'md', 'lg']

export const usePreferencesStore = defineStore('preferences', () => {
  const isDark = ref(false)
  const fontScale = ref('md') // 'sm' | 'md' | 'lg'
  const dyslexiaMode = ref(false)
  const isInitialized = ref(false)

  const hasCustomAccessibility = computed(() => {
    return fontScale.value !== 'md' || dyslexiaMode.value
  })

  const fontScaleLabel = computed(() => {
    if (fontScale.value === 'sm') return 'Kecil'
    if (fontScale.value === 'lg') return 'Besar'
    return 'Normal'
  })

  function applyTheme() {
    if (typeof document === 'undefined') return
    document.documentElement.classList.toggle('dark', isDark.value)
  }

  function applyFontScale() {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    root.classList.remove('font-scale-sm', 'font-scale-md', 'font-scale-lg')
    root.classList.add(`font-scale-${fontScale.value}`)
  }

  function applyDyslexiaMode() {
    if (typeof document === 'undefined') return
    document.documentElement.classList.toggle('dyslexia-mode', dyslexiaMode.value)
  }

  function initPreferences() {
    if (isInitialized.value || typeof window === 'undefined') return

    const savedTheme = localStorage.getItem(THEME_KEY)
    isDark.value = savedTheme === 'dark'

    const savedScale = localStorage.getItem(FONT_SCALE_KEY)
    fontScale.value = VALID_SCALES.includes(savedScale) ? savedScale : 'md'

    dyslexiaMode.value = localStorage.getItem(DYSLEXIA_KEY) === 'true'

    applyTheme()
    applyFontScale()
    applyDyslexiaMode()
    isInitialized.value = true
  }

  function setTheme(mode) {
    isDark.value = mode === 'dark'
    if (typeof window !== 'undefined') {
      localStorage.setItem(THEME_KEY, isDark.value ? 'dark' : 'light')
    }
    applyTheme()
  }

  function toggleTheme() {
    setTheme(isDark.value ? 'light' : 'dark')
  }

  function setFontScale(scale) {
    if (!VALID_SCALES.includes(scale)) return
    fontScale.value = scale
    if (typeof window !== 'undefined') {
      localStorage.setItem(FONT_SCALE_KEY, scale)
    }
    applyFontScale()
  }

  function setDyslexiaMode(enabled) {
    dyslexiaMode.value = Boolean(enabled)
    if (typeof window !== 'undefined') {
      localStorage.setItem(DYSLEXIA_KEY, dyslexiaMode.value ? 'true' : 'false')
    }
    applyDyslexiaMode()
  }

  function toggleDyslexiaMode() {
    setDyslexiaMode(!dyslexiaMode.value)
  }

  function resetAccessibility() {
    setFontScale('md')
    setDyslexiaMode(false)
  }

  return {
    isDark,
    fontScale,
    dyslexiaMode,
    hasCustomAccessibility,
    fontScaleLabel,
    initPreferences,
    setTheme,
    toggleTheme,
    setFontScale,
    setDyslexiaMode,
    toggleDyslexiaMode,
    resetAccessibility
  }
})
