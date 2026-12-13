import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuthStore } from './auth'
import { useSessionsStore } from './sessions'
import { processAndUploadPhoto, isCloudinaryConfigured, deleteCloudinaryAsset } from '@/lib/cloudinary'

export const SNBT_ACADEMIC_YEAR = '2025/2026'

export const SNBT_STATUS_OPTIONS = [
  { value: 'belum_diumumkan', label: 'Belum Diumumkan' },
  { value: 'diterima', label: 'Diterima' },
  { value: 'tidak_diterima', label: 'Tidak Diterima' }
]

export const useSnbtStore = defineStore('snbt', () => {
  const mySubmission = ref(null)
  const allSubmissions = ref([])
  const academicYear = ref(SNBT_ACADEMIC_YEAR)
  const isLoading = ref(false)
  const isSaving = ref(false)
  const SNBT_COLS = 'id, student_id, academic_year, choice_1_campus, choice_1_major, choice_2_campus, choice_2_major, choice_3_campus, choice_3_major, choice_4_campus, choice_4_major, accepted_status, accepted_choice, accepted_campus, accepted_major, proof_url, notes, updated_at'
  const CACHE_TTL_MS = 2 * 60 * 1000
  let lastMyFetchedAt = 0
  let lastMyUserId = null
  let lastAllFetchedAt = 0

  async function fetchMySubmission(options = {}) {
    const force = Boolean(options?.force)
    const authStore = useAuthStore()
    const uid = authStore.currentUser?.id
    if (!isSupabaseConfigured || !supabase || !uid) {
      mySubmission.value = null
      return null
    }

    if (!force && lastMyUserId === uid && Date.now() - lastMyFetchedAt < CACHE_TTL_MS) {
      return mySubmission.value
    }

    isLoading.value = true
    try {
      const { data, error } = await supabase
        .from('snbt_submissions')
        .select(SNBT_COLS)
        .eq('student_id', uid)
        .eq('academic_year', academicYear.value)
        .maybeSingle()

      if (error) throw error
      mySubmission.value = data || null
      lastMyUserId = uid
      lastMyFetchedAt = Date.now()
      return mySubmission.value
    } catch (err) {
      console.warn('Gagal memuat data SNBT saya:', err)
      return null
    } finally {
      isLoading.value = false
    }
  }

  async function fetchAllSubmissions(options = {}) {
    const force = Boolean(options?.force)
    if (!isSupabaseConfigured || !supabase) {
      allSubmissions.value = []
      return []
    }

    if (!force && allSubmissions.value.length > 0 && Date.now() - lastAllFetchedAt < CACHE_TTL_MS) {
      return allSubmissions.value
    }

    isLoading.value = true
    try {
      const rows = []
      let from = 0
      const pageSize = 1000
      while (true) {
        const { data, error } = await supabase
          .from('snbt_submissions')
          .select(`${SNBT_COLS}, users:student_id(id, nama, nisn, kelas)`)
          .eq('academic_year', academicYear.value)
          .order('updated_at', { ascending: false })
          .range(from, from + pageSize - 1)

        if (error) throw error
        if (!data || data.length === 0) break
        rows.push(...data)
        if (data.length < pageSize) break
        from += pageSize
      }

      allSubmissions.value = rows
      lastAllFetchedAt = Date.now()
      return allSubmissions.value
    } catch (err) {
      console.warn('Gagal memuat seluruh data SNBT:', err)
      return []
    } finally {
      isLoading.value = false
    }
  }

  async function saveMySubmission({
    choice_1_campus,
    choice_1_major,
    choice_2_campus,
    choice_2_major,
    choice_3_campus,
    choice_3_major,
    choice_4_campus,
    choice_4_major,
    accepted_status,
    accepted_choice,
    accepted_campus,
    accepted_major,
    notes,
    proofFile,
    removeExistingProof
  }) {
    const authStore = useAuthStore()
    const sessionsStore = useSessionsStore()

    if (!authStore.currentUser?.id || !isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Sesi pengguna tidak valid.' }
    }

    if (authStore.userRole !== 'admin') {
      await sessionsStore.fetchSessions({ force: true })
      if (!sessionsStore.isSessionOpen('snbt')) {
        return {
          success: false,
          message: 'Sesi pengisian SNBT sedang ditutup oleh Guru BK.'
        }
      }
    }

    isSaving.value = true
    try {
      const previousProofUrl = mySubmission.value?.proof_url || null
      let nextProofUrl = removeExistingProof ? null : previousProofUrl

      if (proofFile) {
        if (!isCloudinaryConfigured()) {
          return {
            success: false,
            message: 'Layanan upload foto belum dikonfigurasi.'
          }
        }
        const uploadRes = await processAndUploadPhoto(proofFile, {
          folder: 'halobk_snbt',
          maxWidth: 1280
        })
        nextProofUrl = typeof uploadRes === 'string'
          ? uploadRes
          : (uploadRes?.secure_url || uploadRes?.url || null)
        if (!nextProofUrl) {
          throw new Error('Gagal mendapatkan tautan bukti SNBT dari server media.')
        }
      }

      const cleanStr = (v) => {
        const s = String(v || '').trim()
        return s || null
      }

      const status = ['belum_diumumkan', 'diterima', 'tidak_diterima'].includes(accepted_status)
        ? accepted_status
        : 'belum_diumumkan'

      const choiceNum = status === 'diterima' && [1, 2, 3, 4].includes(Number(accepted_choice))
        ? Number(accepted_choice)
        : null

      const payload = {
        student_id: authStore.currentUser.id,
        academic_year: academicYear.value,
        choice_1_campus: cleanStr(choice_1_campus),
        choice_1_major: cleanStr(choice_1_major),
        choice_2_campus: cleanStr(choice_2_campus),
        choice_2_major: cleanStr(choice_2_major),
        choice_3_campus: cleanStr(choice_3_campus),
        choice_3_major: cleanStr(choice_3_major),
        choice_4_campus: cleanStr(choice_4_campus),
        choice_4_major: cleanStr(choice_4_major),
        accepted_status: status,
        accepted_choice: choiceNum,
        accepted_campus: status === 'diterima' ? cleanStr(accepted_campus) : null,
        accepted_major: status === 'diterima' ? cleanStr(accepted_major) : null,
        proof_url: nextProofUrl,
        notes: cleanStr(notes),
        updated_at: new Date().toISOString()
      }

      // Bersihkan foto lama di Cloudinary SEBELUM proof_url di database ditimpa
      if (mySubmission.value?.id && previousProofUrl && previousProofUrl !== nextProofUrl) {
        try {
          await deleteCloudinaryAsset({ table: 'snbt_submissions', recordId: mySubmission.value.id })
        } catch (cleanupErr) {
          console.warn('Pembersihan foto bukti SNBT lama gagal:', cleanupErr)
        }
      }

      const { data, error } = await supabase
        .from('snbt_submissions')
        .upsert(payload, { onConflict: 'student_id,academic_year' })
        .select('*')
        .single()

      if (error) throw error

      mySubmission.value = data
      lastMyUserId = authStore.currentUser.id
      lastMyFetchedAt = Date.now()
      return { success: true, data, message: 'Data SNBT berhasil disimpan.' }
    } catch (err) {
      console.error('Gagal menyimpan data SNBT:', err)
      return {
        success: false,
        message: err?.message || 'Gagal menyimpan data SNBT.'
      }
    } finally {
      isSaving.value = false
    }
  }

  async function updateSubmissionAdmin(id, updates) {
    if (!isSupabaseConfigured || !supabase || !id) {
      return { success: false, message: 'Data tidak valid.' }
    }

    isSaving.value = true
    try {
      const cleanStr = (v) => {
        const s = String(v || '').trim()
        return s || null
      }

      const status = ['belum_diumumkan', 'diterima', 'tidak_diterima'].includes(updates.accepted_status)
        ? updates.accepted_status
        : 'belum_diumumkan'

      const choiceNum = status === 'diterima' && [1, 2, 3, 4].includes(Number(updates.accepted_choice))
        ? Number(updates.accepted_choice)
        : null

      const payload = {
        accepted_status: status,
        accepted_choice: choiceNum,
        accepted_campus: status === 'diterima' ? cleanStr(updates.accepted_campus) : null,
        accepted_major: status === 'diterima' ? cleanStr(updates.accepted_major) : null,
        notes: cleanStr(updates.notes),
        updated_at: new Date().toISOString()
      }

      const { data, error } = await supabase
        .from('snbt_submissions')
        .update(payload)
        .eq('id', id)
        .select('*, users:student_id(id, nama, nis, nisn, kelas, angkatan)')
        .single()

      if (error) throw error

      const idx = allSubmissions.value.findIndex((r) => r.id === id)
      if (idx !== -1) {
        allSubmissions.value[idx] = data
      }
      return { success: true, data, message: 'Status SNBT siswa berhasil diperbarui.' }
    } catch (err) {
      console.error('Gagal memperbarui data SNBT (Admin):', err)
      return {
        success: false,
        message: err?.message || 'Gagal memperbarui data SNBT siswa.'
      }
    } finally {
      isSaving.value = false
    }
  }

  async function deleteSubmission(id) {
    if (!isSupabaseConfigured || !supabase || !id) {
      return { success: false, message: 'ID data SNBT tidak valid.' }
    }

    try {
      const target = allSubmissions.value.find((r) => r.id === id)
      if (target?.proof_url) {
        try {
          await deleteCloudinaryAsset({ table: 'snbt_submissions', recordId: id })
        } catch (cleanupErr) {
          console.warn('Pembersihan foto bukti SNBT gagal:', cleanupErr)
        }
      }

      const { error } = await supabase
        .from('snbt_submissions')
        .delete()
        .eq('id', id)

      if (error) throw error

      allSubmissions.value = allSubmissions.value.filter((r) => r.id !== id)
      return { success: true, message: 'Data SNBT siswa berhasil dihapus.' }
    } catch (err) {
      console.error('Gagal menghapus data SNBT:', err)
      return {
        success: false,
        message: err?.message || 'Gagal menghapus data SNBT siswa.'
      }
    }
  }

  return {
    mySubmission,
    allSubmissions,
    academicYear,
    isLoading,
    isSaving,
    fetchMySubmission,
    fetchAllSubmissions,
    saveMySubmission,
    updateSubmissionAdmin,
    deleteSubmission
  }
})
