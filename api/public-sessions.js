import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY

const SESSION_KEYS = {
  prestasi: 'session_prestasi_open',
  snbt: 'session_snbt_open'
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return res.status(500).json({ error: 'Supabase env vars not configured' })
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    const { data, error } = await supabase
      .from('pengaturan')
      .select('key, value, updated_at')
      .in('key', Object.values(SESSION_KEYS))

    if (error) {
      throw error
    }

    const states = { prestasi: true, snbt: true }
    const updatedAt = { prestasi: null, snbt: null }

    for (const row of data || []) {
      const entry = Object.entries(SESSION_KEYS).find(([, dbKey]) => dbKey === row.key)
      if (!entry) continue
      const [featureKey] = entry
      states[featureKey] = String(row.value).toLowerCase() === 'true'
      updatedAt[featureKey] = row.updated_at || null
    }

    // Vercel Edge CDN Cache: 2 menit fresh + 5 menit stale-while-revalidate
    // (RLS di Supabase tetap menjadi penjaga keamanan saat tulis data)
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.status(200).json({ states, updatedAt })
  } catch (err) {
    console.error('[public-sessions API] Error:', err?.message || err)
    return res.status(500).json({ error: 'Failed to load sessions' })
  }
}
