import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'

const SESSION_KEYS = {
  prestasi: 'session_prestasi_open',
  snbt: 'session_snbt_open'
}
const SESSION_CACHE_KEY = 'halobk_sessions_cache_v1'
const SESSION_CACHE_TTL_MS = 3 * 60 * 1000 // 3 menit (RLS tetap menjaga keamanan di server)

export const useSessionsStore = defineStore('sessions', () => {
  const states = ref({
    prestasi: true,
    snbt: true
  })
  const updatedAt = ref({
    prestasi: null,
    snbt: null
  })
  const isLoaded = ref(false)
  const isLoading = ref(false)
  const isUpdating = ref({
    prestasi: false,
    snbt: false
  })
  let lastFetchedAt = 0
  let inFlightFetch = null

  function hydrateCache() {
    if (isLoaded.value && Date.now() - lastFetchedAt < SESSION_CACHE_TTL_MS) {
      return true
    }
    try {
      const raw = localStorage.getItem(SESSION_CACHE_KEY)
      if (!raw) return false
      const parsed = JSON.parse(raw)
      if (!parsed?.ts || Date.now() - parsed.ts >= SESSION_CACHE_TTL_MS) return false
      if (parsed.states) states.value = { ...states.value, ...parsed.states }
      if (parsed.updatedAt) updatedAt.value = { ...updatedAt.value, ...parsed.updatedAt }
      lastFetchedAt = parsed.ts
      isLoaded.value = true
      return true
    } catch {
      return false
    }
  }

  function persistCache() {
    lastFetchedAt = Date.now()
    try {
      localStorage.setItem(
        SESSION_CACHE_KEY,
        JSON.stringify({
          ts: lastFetchedAt,
          states: states.value,
          updatedAt: updatedAt.value
        })
      )
    } catch {
      // Abaikan jika storage penuh
    }
  }

  function getSettingKey(featureKey) {
    return SESSION_KEYS[featureKey] || `session_${featureKey}_open`
  }

  function isSessionOpen(featureKey) {
    return states.value[featureKey] !== false
  }

  async function fetchSessions(options = {}) {
    const force = Boolean(options?.force)

    if (!isSupabaseConfigured || !supabase) {
      isLoaded.value = true
      return states.value
    }

    if (!force && hydrateCache()) {
      return states.value
    }

    if (inFlightFetch && !force) {
      return inFlightFetch
    }

    isLoading.value = true
    inFlightFetch = (async () => {
      const isLocalDev = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)

      // 1. Di produksi, baca lewat Vercel CDN Edge Cache (/api/public-sessions) kecuali force refresh
      if (!force && !isLocalDev) {
        try {
          const resp = await fetch('/api/public-sessions')
          if (resp.ok) {
            const payload = await resp.json()
            if (payload?.states) {
              states.value = { ...states.value, ...payload.states }
              if (payload.updatedAt) {
                updatedAt.value = { ...updatedAt.value, ...payload.updatedAt }
              }
              isLoaded.value = true
              persistCache()
              isLoading.value = false
              inFlightFetch = null
              return states.value
            }
          }
        } catch {
          // Fallback ke Supabase langsung
        }
      }

      // 2. Jalur langsung Supabase (force refresh, localhost, atau fallback)
      try {
        const keys = Object.values(SESSION_KEYS)
        const { data, error } = await supabase
          .from('pengaturan')
          .select('key, value, updated_at')
          .in('key', keys)

        if (error) throw error

        const nextStates = { ...states.value }
        const nextUpdated = { ...updatedAt.value }

        for (const row of data || []) {
          const entry = Object.entries(SESSION_KEYS).find(([, dbKey]) => dbKey === row.key)
          if (!entry) continue
          const [featureKey] = entry
          nextStates[featureKey] = String(row.value).toLowerCase() === 'true'
          nextUpdated[featureKey] = row.updated_at || null
        }

        states.value = nextStates
        updatedAt.value = nextUpdated
        isLoaded.value = true
        persistCache()
        return states.value
      } catch (err) {
        console.warn('Gagal memuat status sesi pengisian:', err)
        isLoaded.value = true
        return states.value
      } finally {
        isLoading.value = false
        inFlightFetch = null
      }
    })()

    return inFlightFetch
  }

  async function setSessionOpen(featureKey, open) {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Koneksi Supabase belum terkonfigurasi.' }
    }

    const dbKey = getSettingKey(featureKey)
    const nextVal = open ? 'true' : 'false'
    const nowIso = new Date().toISOString()

    isUpdating.value = { ...isUpdating.value, [featureKey]: true }
    try {
      const { error } = await supabase
        .from('pengaturan')
        .upsert(
          {
            key: dbKey,
            value: nextVal,
            updated_at: nowIso
          },
          { onConflict: 'key' }
        )

      if (error) throw error

      states.value = { ...states.value, [featureKey]: Boolean(open) }
      updatedAt.value = { ...updatedAt.value, [featureKey]: nowIso }
      persistCache()
      return {
        success: true,
        open: Boolean(open),
        message: open
          ? 'Sesi pengisian berhasil dibuka.'
          : 'Sesi pengisian berhasil ditutup.'
      }
    } catch (err) {
      console.error('Gagal memperbarui status sesi pengisian:', err)
      return {
        success: false,
        message: err?.message || 'Gagal memperbarui status sesi pengisian.'
      }
    } finally {
      isUpdating.value = { ...isUpdating.value, [featureKey]: false }
    }
  }

  return {
    states,
    updatedAt,
    isLoaded,
    isLoading,
    isUpdating,
    isSessionOpen,
    fetchSessions,
    setSessionOpen
  }
})
