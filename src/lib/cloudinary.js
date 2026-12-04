// Layanan Unggah & Optimasi Foto Cloudinary
// Menggunakan direct client-side unsigned upload (dengan validasi keamanan ketat)

import { compressImage } from './imageHelper'
import { supabase, isSupabaseConfigured } from './supabase'

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
const MAX_RAW_FILE_SIZE = 5 * 1024 * 1024 // Maksimal 5 MB sebelum kompresi

async function getAccessToken() {
  if (!isSupabaseConfigured || !supabase) return ''
  try {
    const { data } = await supabase.auth.getSession()
    return data?.session?.access_token || ''
  } catch {
    return ''
  }
}

async function requestSignedUploadParams(folder) {
  const token = await getAccessToken()
  if (!token) return null

  try {
    const res = await fetch('/api/cloudinary-sign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ folder })
    })

    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      return null
    }

    const data = await res.json()

    // Jika server belum dikonfigurasi (501), fallback ke mode unsigned
    if (res.status === 501 && data?.configured === false) {
      return null
    }

    if (!res.ok) {
      throw new Error(data?.error || `Gagal mendapatkan izin unggah (HTTP ${res.status})`)
    }

    return data
  } catch (err) {
    // Jika error berasal dari penolakan server (429 rate-limit / 401 / 403), teruskan agar upload diblokir
    if (err instanceof Error && !err.message.includes('Failed to fetch')) {
      throw err
    }
    return null
  }
}

/**
 * Cek apakah kredensial Cloudinary sudah terkonfigurasi di environment
 */
export function isCloudinaryConfigured() {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET

  if (!cloudName || !uploadPreset) return false

  const placeholders = [
    'YOUR_CLOUDINARY_CLOUD_NAME',
    'isi_cloud_name_disini',
    'YOUR_UPLOAD_PRESET',
    'isi_preset_disini'
  ]

  return !placeholders.includes(cloudName) && !placeholders.includes(uploadPreset)
}

/**
 * Unggah berkas gambar langsung ke Cloudinary menggunakan Unsigned Upload Preset
 * Dilengkapi validasi keamanan tipe payload untuk mencegah penyalahgunaan hosting file berbahaya
 * @param {File|Blob|string} fileOrDataUrl - Berkas gambar atau base64 data URI
 * @param {Object} options - Pengaturan tambahan (folder, tags)
 * @returns {Promise<string>} secure_url dari Cloudinary
 */
export async function uploadToCloudinary(fileOrDataUrl, options = {}) {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET
  const folder = options.folder || import.meta.env.VITE_CLOUDINARY_FOLDER || 'halobk_alumni'

  if (!isCloudinaryConfigured()) {
    throw new Error(
      'Kredensial Cloudinary belum diatur. Harap masukkan VITE_CLOUDINARY_CLOUD_NAME dan VITE_CLOUDINARY_UPLOAD_PRESET pada berkas .env'
    )
  }

  // Validasi tipe payload sebelum dikirim
  if (typeof fileOrDataUrl === 'string') {
    if (!fileOrDataUrl.startsWith('data:image/')) {
      throw new Error('Payload yang diunggah harus berupa berkas gambar yang valid.')
    }
  } else if (fileOrDataUrl instanceof Blob || fileOrDataUrl instanceof File) {
    if (!ALLOWED_MIME_TYPES.includes(fileOrDataUrl.type)) {
      throw new Error('Format berkas tidak diizinkan. Hanya menerima berkas JPG, PNG, atau WEBP.')
    }
  } else {
    throw new Error('Tipe berkas tidak didukung untuk unggahan.')
  }

  const formData = new FormData()
  formData.append('file', fileOrDataUrl)

  const signedParams = await requestSignedUploadParams(folder)
  const activeCloudName = signedParams?.cloudName || cloudName

  if (signedParams?.signature) {
    formData.append('api_key', signedParams.apiKey)
    formData.append('timestamp', String(signedParams.timestamp))
    formData.append('signature', signedParams.signature)
    formData.append('folder', signedParams.folder || folder)
    if (signedParams.uploadPreset) {
      formData.append('upload_preset', signedParams.uploadPreset)
    }
  } else {
    formData.append('upload_preset', uploadPreset)
    if (folder) {
      formData.append('folder', folder)
    }
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${activeCloudName}/image/upload`

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      body: formData
    })

    const data = await response.json()

    if (!response.ok) {
      const msg = data?.error?.message || `Gagal unggah foto (HTTP ${response.status})`
      
      // Terjemahan pesan error umum Cloudinary agar mudah dipahami
      if (msg.toLowerCase().includes('preset not found')) {
        throw new Error(`Upload Preset "${uploadPreset}" tidak ditemukan di akun Cloudinary "${cloudName}".`)
      }
      if (msg.toLowerCase().includes('unsigned')) {
        throw new Error(`Upload Preset "${uploadPreset}" berstatus Signed. Pastikan mengunggah melalui domain produksi dengan sesi login aktif (bukan localhost tanpa API).`)
      }
      if (msg.toLowerCase().includes('cloud_name')) {
        throw new Error(`Cloud Name "${cloudName}" tidak valid atau salah ketik.`)
      }

      throw new Error(`Cloudinary Error: ${msg}`)
    }

    return data.secure_url
  } catch (err) {
    console.error('[Cloudinary Upload Error]', err)
    throw err
  }
}

/**
 * Alur lengkap upload foto alumni:
 * 1. Validasi tipe dan batas ukuran berkas mentah
 * 2. Kompresi lokal cepat di peramban (agar upload ke Cloudinary secepat kilat, <100KB)
 * 3. Unggah ke Cloudinary via direct unsigned upload
 * 4. Mengembalikan URL HTTPS publik CDN Cloudinary
 * 
 * @param {File} file - Berkas file foto mentah dari input file
 * @returns {Promise<string>} URL gambar Cloudinary (HTTPS)
 */
export async function processAndUploadPhoto(file, options = {}) {
  if (!file) {
    throw new Error('Pilih berkas foto terlebih dahulu.')
  }

  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    throw new Error('Format berkas tidak valid. Harap pilih berkas gambar .jpg, .png, atau .webp.')
  }

  if (file.size > MAX_RAW_FILE_SIZE) {
    throw new Error('Ukuran berkas terlalu besar. Maksimal 5 MB.')
  }

  // 1. Kompresi gambar terlebih dahulu (default max 600px, bisa diperbesar untuk sertifikat agar teks tetap jelas)
  const maxWidth = options.maxWidth || 600
  const quality = options.quality || 0.82
  const compressedDataUrl = await compressImage(file, maxWidth, quality)

  // 2. Unggah ke Cloudinary
  const secureUrl = await uploadToCloudinary(compressedDataUrl, options)

  return secureUrl
}

/**
 * Optimasi URL Cloudinary dengan auto-format (WebP/AVIF) dan smart-crop
 * @param {string} url - URL foto
 * @param {Object} opts - Dimensi w, h, crop
 */
export function getOptimizedImageUrl(url, { width = 300, height = 300, crop = 'fill' } = {}) {
  if (!url || typeof url !== 'string') return url
  if (!url.includes('res.cloudinary.com')) return url

  // Sisipkan transformasi /f_auto,q_auto,c_fill,g_face,w_...,h_... setelah /upload/
  const transform = `f_auto,q_auto,c_${crop},g_face,w_${width},h_${height}`
  return url.replace('/upload/', `/upload/${transform}/`)
}

/**
 * Hapus berkas gambar secara permanen di Cloudinary melalui server Vercel (/api/cloudinary-delete).
 * Memverifikasi kepemilikan data di Supabase sebelum menghapus di Cloudinary.
 */
export async function deleteCloudinaryAsset({ table, recordId, imageUrl } = {}) {
  const token = await getAccessToken()
  if (!token) return { skipped: true }

  try {
    const res = await fetch('/api/cloudinary-delete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ table, recordId, imageUrl })
    })
    if (!res.ok) return { success: false }
    return await res.json()
  } catch {
    return { success: false }
  }
}

