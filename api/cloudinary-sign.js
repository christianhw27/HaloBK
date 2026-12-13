import crypto from 'crypto'
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME
const CLOUDINARY_UPLOAD_PRESET = process.env.CLOUDINARY_UPLOAD_PRESET || process.env.VITE_CLOUDINARY_UPLOAD_PRESET
const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET

const STUDENT_DAILY_LIMIT = 5
const STUDENT_COOLDOWN_SECONDS = 20

function signCloudinaryParams(params, apiSecret) {
  const sorted = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')

  return crypto.createHash('sha1').update(`${sorted}${apiSecret}`).digest('hex')
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET || !CLOUDINARY_CLOUD_NAME) {
    return res.status(501).json({
      configured: false,
      error: 'Signed upload belum dikonfigurasi di server Vercel.'
    })
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return res.status(500).json({ error: 'Konfigurasi Supabase server belum lengkap.' })
  }

  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) {
    return res.status(401).json({ error: 'Sesi login diperlukan untuk mengunggah foto.' })
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } }
  })

  const { data: authData, error: authError } = await supabase.auth.getUser(token)
  if (authError || !authData?.user) {
    return res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir.' })
  }

  const user = authData.user

  // Cek peran pengguna
  const { data: profile } = await supabase
    .from('users')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  const role = profile?.role || 'user'
  const isPrivileged = role === 'admin' || role === 'guru' || role === 'guru_bk'

  const rawFolder = typeof req.body?.folder === 'string' ? req.body.folder.trim() : ''
  const folder = /^[a-zA-Z0-9_-]{1,50}$/.test(rawFolder) ? rawFolder : 'halobk_alumni'

  // Terapkan rate limit per siswa untuk mencegah spam upload-hapus-upload
  if (!isPrivileged) {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const { data: logs, error: logErr } = await supabase
      .from('cloudinary_upload_logs')
      .select('created_at')
      .eq('user_id', user.id)
      .gte('created_at', since24h)
      .order('created_at', { ascending: false })

    if (!logErr && Array.isArray(logs)) {
      if (logs.length >= STUDENT_DAILY_LIMIT) {
        return res.status(429).json({
          error: `Batas unggah harian tercapai (maksimal ${STUDENT_DAILY_LIMIT} foto per 24 jam). Silakan coba lagi besok.`
        })
      }

      if (logs.length > 0) {
        const lastMs = new Date(logs[0].created_at).getTime()
        const diffSec = Math.floor((Date.now() - lastMs) / 1000)
        if (diffSec < STUDENT_COOLDOWN_SECONDS) {
          const waitSec = STUDENT_COOLDOWN_SECONDS - diffSec
          return res.status(429).json({
            error: `Tunggu ${waitSec} detik sebelum mengunggah foto berikutnya.`
          })
        }
      }
    }

    // Catat log sebelum memberikan signature (abaikan jika tabel migrasi belum dijalankan)
    await supabase.from('cloudinary_upload_logs').insert({
      user_id: user.id,
      folder
    })
  }

  const timestamp = Math.floor(Date.now() / 1000)
  const paramsToSign = {
    folder,
    timestamp
  }
  if (CLOUDINARY_UPLOAD_PRESET) {
    paramsToSign.upload_preset = CLOUDINARY_UPLOAD_PRESET
  }

  const signature = signCloudinaryParams(paramsToSign, CLOUDINARY_API_SECRET)

  return res.status(200).json({
    configured: true,
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    timestamp,
    signature,
    folder,
    uploadPreset: CLOUDINARY_UPLOAD_PRESET || ''
  })
}
