import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuthStore } from './auth'
import { useEligibleStore } from './eligible'
import { useSessionsStore } from './sessions'
import { processAndUploadPhoto, isCloudinaryConfigured, deleteCloudinaryAsset } from '@/lib/cloudinary'

export const STUDENT_CERT_LIMIT = 3

export const CERTIFICATE_TYPES = [
  'Lomba / Kejuaraan',
  'Organisasi',
  'Seminar',
  'Kursus',
  'Khusus'
]

export const COMPETITION_CATEGORIES = [
  'Individu',
  'Kelompok'
]

export const ACHIEVEMENT_LEVELS = [
  'Sekolah',
  'Kecamatan',
  'Kabupaten/Kota',
  'Provinsi',
  'Nasional',
  'Internasional'
]

export const ACHIEVEMENT_RANKS = [
  'Juara 1',
  'Juara 2',
  'Juara 3',
  'Harapan 1',
  'Harapan 2',
  'Harapan 3',
  'Medali Emas',
  'Medali Perak',
  'Medali Perunggu',
  'Finalis',
  'Peserta Terbaik',
  'Peserta',
  'Panitia',
  'Pengurus / Anggota',
  'Lulusan / Tersertifikasi',
  'Narasumber / Pemateri',
  'Penghargaan Khusus'
]

export const useAchievementsStore = defineStore('achievements', () => {
  const myCertificates = ref([])
  const allCertificates = ref([])
  const isLoading = ref(false)
  const CERT_COLS = 'id, student_id, title, organizer, level, rank, certificate_type, competition_category, image_url, status, rejection_reason, created_at, updated_at'
  const CACHE_TTL_MS = 2 * 60 * 1000
  let lastMyFetchedAt = 0
  let lastMyUserId = null
  let lastAllFetchedAt = 0

  async function fetchMyCertificates(options = {}) {
    const force = Boolean(options?.force)
    const authStore = useAuthStore()
    const uid = authStore.currentUser?.id
    if (!isSupabaseConfigured || !supabase || !uid) {
      myCertificates.value = []
      return []
    }

    if (!force && lastMyUserId === uid && Date.now() - lastMyFetchedAt < CACHE_TTL_MS) {
      return myCertificates.value
    }

    isLoading.value = true
    try {
      const { data, error } = await supabase
        .from('student_certificates')
        .select(CERT_COLS)
        .eq('student_id', uid)
        .order('created_at', { ascending: false })

      if (error) throw error
      myCertificates.value = data || []
      lastMyUserId = uid
      lastMyFetchedAt = Date.now()
      return myCertificates.value
    } catch (err) {
      console.warn('Gagal memuat sertifikat prestasi saya:', err)
      return []
    } finally {
      isLoading.value = false
    }
  }

  async function fetchAllCertificates(options = {}) {
    const force = Boolean(options?.force)
    if (!isSupabaseConfigured || !supabase) {
      allCertificates.value = []
      return []
    }

    if (!force && allCertificates.value.length > 0 && Date.now() - lastAllFetchedAt < CACHE_TTL_MS) {
      return allCertificates.value
    }

    isLoading.value = true
    try {
      const rows = []
      let from = 0
      const pageSize = 1000
      while (true) {
        const { data, error } = await supabase
          .from('student_certificates')
          .select(`${CERT_COLS}, users:student_id(id, nama, nis, nisn, kelas, angkatan)`)
          .order('created_at', { ascending: false })
          .range(from, from + pageSize - 1)

        if (error) throw error
        if (!data || data.length === 0) break
        rows.push(...data)
        if (data.length < pageSize) break
        from += pageSize
      }

      allCertificates.value = rows
      lastAllFetchedAt = Date.now()
      return allCertificates.value
    } catch (err) {
      console.warn('Gagal memuat seluruh data prestasi siswa:', err)
      return []
    } finally {
      isLoading.value = false
    }
  }

  async function addMyCertificate({ title, organizer, level, rank, certificateType, competitionCategory, file }) {
    const authStore = useAuthStore()
    const sessionsStore = useSessionsStore()
    if (!authStore.currentUser?.id || !isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Sesi pengguna tidak valid.' }
    }

    if (authStore.userRole !== 'admin') {
      await sessionsStore.fetchSessions({ force: true })
      if (!sessionsStore.isSessionOpen('prestasi')) {
        return {
          success: false,
          message: 'Sesi pengisian prestasi sedang ditutup oleh Guru BK.'
        }
      }
    }

    if (authStore.userRole !== 'admin' && (myCertificates.value || []).length >= STUDENT_CERT_LIMIT) {
      return {
        success: false,
        message: 'Batas maksimal 3 sertifikat prestasi sudah tercapai. Hubungi Guru BK / Admin jika perlu menambahkan lebih dari 3.'
      }
    }

    if (!isCloudinaryConfigured()) {
      return { success: false, message: 'Penyimpanan cloud Cloudinary belum dikonfigurasi.' }
    }

    try {
      isLoading.value = true
      const imageUrl = await processAndUploadPhoto(file, {
        folder: 'halobk_prestasi',
        maxWidth: 1080
      })

      const { data, error } = await supabase
        .from('student_certificates')
        .insert({
          student_id: authStore.currentUser.id,
          title: String(title || '').trim(),
          organizer: String(organizer || '-').trim() || '-',
          level: String(level || 'Kabupaten/Kota').trim() || 'Kabupaten/Kota',
          rank: String(rank || 'Juara 1').trim() || 'Juara 1',
          certificate_type: String(certificateType || 'Lomba / Kejuaraan').trim() || 'Lomba / Kejuaraan',
          competition_category: String(competitionCategory || 'Individu').trim() || 'Individu',
          image_url: imageUrl,
          status: 'pending'
        })
        .select()
        .single()

      if (error) throw error
      myCertificates.value.unshift(data)
      const eligibleStore = useEligibleStore()
      if (eligibleStore.myEligibleData) {
        eligibleStore.myCertificates = [data, ...(eligibleStore.myCertificates || []).filter((c) => c.id !== data.id)]
      }
      return { success: true, message: 'Prestasi & sertifikat berhasil diunggah! Menunggu ACC Guru BK.', data }
    } catch (err) {
      return { success: false, message: err.message || 'Gagal mengunggah prestasi.' }
    } finally {
      isLoading.value = false
    }
  }

  async function adminAddCertificate({ studentId, title, organizer, level, rank, certificateType, competitionCategory, file, status = 'approved' }) {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Koneksi Supabase belum terkonfigurasi.' }
    }
    if (!studentId) {
      return { success: false, message: 'Pilih siswa terlebih dahulu.' }
    }
    if (!isCloudinaryConfigured()) {
      return { success: false, message: 'Penyimpanan cloud Cloudinary belum dikonfigurasi.' }
    }

    try {
      isLoading.value = true
      const imageUrl = await processAndUploadPhoto(file, {
        folder: 'halobk_prestasi',
        maxWidth: 1080
      })

      const { data, error } = await supabase
        .from('student_certificates')
        .insert({
          student_id: studentId,
          title: String(title || '').trim(),
          organizer: String(organizer || '-').trim() || '-',
          level: String(level || 'Kabupaten/Kota').trim() || 'Kabupaten/Kota',
          rank: String(rank || 'Juara 1').trim() || 'Juara 1',
          certificate_type: String(certificateType || 'Lomba / Kejuaraan').trim() || 'Lomba / Kejuaraan',
          competition_category: String(competitionCategory || 'Individu').trim() || 'Individu',
          image_url: imageUrl,
          status
        })
        .select('*, users:student_id(id, nama, nis, nisn, kelas, angkatan)')
        .single()

      if (error) throw error
      allCertificates.value.unshift(data)
      return { success: true, message: 'Prestasi siswa berhasil ditambahkan.', data }
    } catch (err) {
      return { success: false, message: err.message || 'Gagal menambahkan prestasi siswa.' }
    } finally {
      isLoading.value = false
    }
  }

  async function updateCertificateStatus(certId, newStatus, rejectionReason = null) {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Koneksi Supabase belum terkonfigurasi.' }
    }

    try {
      const normalized = ['approved', 'rejected', 'pending'].includes(newStatus) ? newStatus : 'pending'
      const updates = {
        status: normalized,
        rejection_reason: normalized === 'rejected' ? (String(rejectionReason || '').trim() || null) : null,
        updated_at: new Date().toISOString()
      }

      const { error } = await supabase
        .from('student_certificates')
        .update(updates)
        .eq('id', certId)

      if (error) throw error

      const idx = allCertificates.value.findIndex((c) => c.id === certId)
      if (idx !== -1) {
        allCertificates.value[idx] = { ...allCertificates.value[idx], ...updates }
      }
      const myIdx = myCertificates.value.findIndex((c) => c.id === certId)
      if (myIdx !== -1) {
        myCertificates.value[myIdx] = { ...myCertificates.value[myIdx], ...updates }
      }
      const eligibleStore = useEligibleStore()
      const elIdx = (eligibleStore.myCertificates || []).findIndex((c) => c.id === certId)
      if (elIdx !== -1) {
        eligibleStore.myCertificates[elIdx] = { ...eligibleStore.myCertificates[elIdx], ...updates }
      }

      return {
        success: true,
        message: normalized === 'approved'
          ? 'Sertifikat berhasil di-ACC (otomatis terverifikasi juga di Portal Eligible).'
          : normalized === 'rejected'
            ? 'Sertifikat ditandai Ditolak.'
            : 'Status sertifikat dikembalikan ke Menunggu ACC.'
      }
    } catch (err) {
      return { success: false, message: err.message || 'Gagal memperbarui status sertifikat.' }
    }
  }

  async function deleteCertificate(certId) {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Koneksi Supabase belum terkonfigurasi.' }
    }

    const authStore = useAuthStore()
    const sessionsStore = useSessionsStore()
    if (authStore.userRole !== 'admin') {
      await sessionsStore.fetchSessions({ force: true })
      if (!sessionsStore.isSessionOpen('prestasi')) {
        return {
          success: false,
          message: 'Sesi pengisian prestasi sedang ditutup oleh Guru BK.'
        }
      }
    }

    try {
      await deleteCloudinaryAsset({ table: 'student_certificates', recordId: certId })

      const { error } = await supabase
        .from('student_certificates')
        .delete()
        .eq('id', certId)

      if (error) throw error
      myCertificates.value = myCertificates.value.filter((c) => c.id !== certId)
      allCertificates.value = allCertificates.value.filter((c) => c.id !== certId)
      const eligibleStore = useEligibleStore()
      if (Array.isArray(eligibleStore.myCertificates)) {
        eligibleStore.myCertificates = eligibleStore.myCertificates.filter((c) => c.id !== certId)
      }
      return { success: true, message: 'Sertifikat berhasil dihapus permanen.' }
    } catch (err) {
      return { success: false, message: err.message || 'Gagal menghapus sertifikat.' }
    }
  }

  return {
    myCertificates,
    allCertificates,
    isLoading,
    fetchMyCertificates,
    fetchAllCertificates,
    addMyCertificate,
    adminAddCertificate,
    updateCertificateStatus,
    deleteCertificate
  }
})
