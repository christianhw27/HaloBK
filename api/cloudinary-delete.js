import crypto from 'crypto'
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME
const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET

const ALLOWED_TABLES = {
  student_certificates: { ownerCol: 'student_id', urlCol: 'image_url' },
  eligible_students: { ownerCol: 'student_id', urlCol: 'kip_photo_url' },
  snbt_submissions: { ownerCol: 'student_id', urlCol: 'proof_url' }
}

function extractCloudinaryPublicId(url, expectedCloudName) {
  if (!url || typeof url !== 'string') return null
  try {
    const parsed = new URL(url)
    if (parsed.hostname !== 'res.cloudinary.com') return null
    const parts = parsed.pathname.split('/').filter(Boolean)
    // Format: /<cloud_name>/image/upload/[transformations/][v123456/]<folder>/<public_id>.<ext>
    if (parts[0] !== expectedCloudName) return null
    const uploadIdx = parts.indexOf('upload')
    if (uploadIdx === -1 || uploadIdx + 1 >= parts.length) return null

    const afterUpload = parts.slice(uploadIdx + 1)
    // Lewati segmen versi (v123456789) dan segmen transformasi (mengandung koma atau awalan umum)
    let startIdx = 0
    for (let i = 0; i < afterUpload.length - 1; i++) {
      const seg = afterUpload[i]
      if (/^v\d+$/.test(seg)) {
        startIdx = i + 1
        break
      }
      if (seg.includes(',') || /^(c_|w_|h_|q_|f_|g_)/.test(seg)) {
        startIdx = i + 1
      } else {
        break
      }
    }

    const publicIdWithExt = afterUpload.slice(startIdx).join('/')
    if (!publicIdWithExt) return null
    return publicIdWithExt.replace(/\.[^/.]+$/, '')
  } catch {
    return null
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET || !CLOUDINARY_CLOUD_NAME) {
    return res.status(501).json({
      configured: false,
      error: 'Penghapusan Cloudinary belum dikonfigurasi di server Vercel.'
    })
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return res.status(500).json({ error: 'Konfigurasi Supabase server belum lengkap.' })
  }

  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) {
    return res.status(401).json({ error: 'Sesi login diperlukan.' })
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } }
  })

  const { data: authData, error: authError } = await supabase.auth.getUser(token)
  if (authError || !authData?.user) {
    return res.status(401).json({ error: 'Sesi login tidak valid.' })
  }

  const user = authData.user
  const { data: profile } = await supabase
    .from('users')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  const role = profile?.role || 'user'
  const isPrivileged = role === 'admin' || role === 'guru' || role === 'guru_bk'

  const { table, recordId, imageUrl } = req.body || {}
  let targetUrl = ''

  if (table && recordId) {
    const config = ALLOWED_TABLES[table]
    if (!config) {
      return res.status(400).json({ error: 'Tabel referensi tidak didukung.' })
    }

    const { data: row, error: rowErr } = await supabase
      .from(table)
      .select(`${config.ownerCol}, ${config.urlCol}`)
      .eq('id', recordId)
      .maybeSingle()

    if (rowErr || !row) {
      return res.status(404).json({ error: 'Data tidak ditemukan.' })
    }

    if (!isPrivileged && row[config.ownerCol] !== user.id) {
      return res.status(403).json({ error: 'Anda tidak memiliki izin menghapus berkas ini.' })
    }

    targetUrl = row[config.urlCol] || ''
  } else if (imageUrl && isPrivileged) {
    targetUrl = imageUrl
  } else {
    return res.status(403).json({ error: 'Akses ditolak: parameter hapus tidak valid.' })
  }

  const publicId = extractCloudinaryPublicId(targetUrl, CLOUDINARY_CLOUD_NAME)
  if (!publicId) {
    return res.status(200).json({ skipped: true, reason: 'Bukan URL Cloudinary valid.' })
  }

  const timestamp = Math.floor(Date.now() / 1000)
  const signaturePayload = `public_id=${publicId}&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`
  const signature = crypto.createHash('sha1').update(signaturePayload).digest('hex')

  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: CLOUDINARY_API_KEY,
    signature
  })

  try {
    const destroyRes = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/destroy`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString()
      }
    )
    const destroyData = await destroyRes.json()
    return res.status(destroyRes.ok ? 200 : 502).json({
      success: destroyRes.ok,
      result: destroyData?.result || null
    })
  } catch (err) {
    console.error('[Cloudinary Destroy Error]', err)
    return res.status(502).json({ error: 'Gagal menghubungi server Cloudinary.' })
  }
}
