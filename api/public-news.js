import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY

const NEWS_LIST_COLUMNS = 'id, judul, kategori, ringkasan, gambar_url, penulis, is_featured, is_published, views, created_at, updated_at'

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

    const [newsRes, tickerRes] = await Promise.all([
      supabase
        .from('berita')
        .select(NEWS_LIST_COLUMNS)
        .eq('is_published', true)
        .neq('kategori', 'SYSTEM_SETTINGS')
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('berita')
        .select('isi')
        .eq('kategori', 'SYSTEM_SETTINGS')
        .eq('judul', '__TICKER_TEXT__')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle()
    ])

    if (newsRes.error) {
      throw newsRes.error
    }

    const news = (newsRes.data || []).filter(
      (item) => item.kategori !== 'SYSTEM_SETTINGS' && item.judul !== '__TICKER_TEXT__'
    )
    const tickerText = tickerRes?.data?.isi || null

    // Vercel Edge CDN Cache: 5 menit fresh + 10 menit stale-while-revalidate
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.status(200).json({ news, tickerText })
  } catch (err) {
    console.error('[public-news API] Error:', err?.message || err)
    return res.status(500).json({ error: 'Failed to load public news' })
  }
}
