import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY

const PAGE_SIZE = 1000
const MAX_PAGES = 20

const PUBLIC_ALUMNI_COLUMNS = 'id, nama_lengkap, nis, kelas_terakhir, tahun_lulus, kategori, jalur_masuk, instansi, jurusan_posisi, pesan, foto_url, created_at, is_verified'
const PUBLIC_STUDENT_COLUMNS = 'id, nama, role, nis, nisn, kelas, angkatan, tahun_lulus, created_at, foto_url'

async function fetchAllPages(buildQuery) {
  const all = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    const { data, error } = await buildQuery().range(from, to)
    if (error) return { data: null, error }
    if (!data || data.length === 0) break
    all.push(...data)
    if (data.length < PAGE_SIZE) break
  }
  return { data: all, error: null }
}

function sanitizeAlumniRow(row) {
  return {
    id: row.id,
    nama_lengkap: row.nama_lengkap || '',
    nis: row.nis || '-',
    nisn: row.nisn || '-',
    kelas_terakhir: row.kelas_terakhir || '-',
    tahun_lulus: row.tahun_lulus || '',
    kategori: row.kategori || 'PTN',
    jalur_masuk: row.jalur_masuk || '-',
    instansi: row.instansi || '',
    jurusan_posisi: row.jurusan_posisi || '-',
    pesan: row.pesan || '',
    foto_url: row.foto_url || null,
    created_at: row.created_at || null,
    is_verified: true
  }
}

function sanitizeStudentRow(row) {
  return {
    id: row.id,
    nama: row.nama || '',
    role: 'siswa',
    nis: row.nis || '-',
    nisn: row.nisn || '-',
    kelas: row.kelas || '-',
    angkatan: row.angkatan || 61,
    tahun_lulus: row.tahun_lulus || 2027,
    created_at: row.created_at || null,
    foto_url: row.foto_url || null
  }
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

    // 1. Alumni terverifikasi (RPC terlebih dahulu, lalu fallback tabel aman)
    let alumniRes = await fetchAllPages(() => supabase.rpc('get_public_alumni_directory'))
    if (alumniRes.error || !alumniRes.data || alumniRes.data.length === 0) {
      alumniRes = await fetchAllPages(() =>
        supabase
          .from('alumni')
          .select(PUBLIC_ALUMNI_COLUMNS)
          .eq('is_verified', true)
          .order('created_at', { ascending: false })
      )
    }

    if (alumniRes.error) {
      throw alumniRes.error
    }

    // 2. Siswa aktif (RPC terlebih dahulu, lalu fallback kolom publik tabel users)
    let studentsRes = await fetchAllPages(() => supabase.rpc('get_public_students_directory'))
    if (studentsRes.error || !studentsRes.data || studentsRes.data.length === 0) {
      studentsRes = await fetchAllPages(() =>
        supabase
          .from('users')
          .select(PUBLIC_STUDENT_COLUMNS)
          .eq('role', 'siswa')
          .order('nama', { ascending: true })
      )
    }

    const alumni = (alumniRes.data || []).map(sanitizeAlumniRow)
    const students = (studentsRes.data || []).map(sanitizeStudentRow)

    // Vercel Edge CDN Cache: 30 menit fresh + 60 menit stale-while-revalidate
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.status(200).json({ alumni, students })
  } catch (err) {
    console.error('[public-alumni API] Error:', err?.message || err)
    return res.status(500).json({ error: 'Failed to load public alumni directory' })
  }
}
