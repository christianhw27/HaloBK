import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { deleteCloudinaryAsset } from '@/lib/cloudinary'

export const useViolationsStore = defineStore('violations', () => {
  const allViolations = ref([])
  const isLoading = ref(false)
  const loadError = ref('')
  const VIOLATION_COLS = 'id, student_id, student_name, student_class, student_nisn, student_nis, counselor_name, category_id, category_name, subcategory_id, subcategory_name, violation_code, violation_label, points, violation_items, violation_date, description, follow_up, photo_evidence_url, photo_statement_url, created_at'
  const CACHE_TTL_MS = 2 * 60 * 1000
  let lastFetchedAt = 0

  async function fetchAllViolations(options = {}) {
    const force = Boolean(options?.force)
    if (!isSupabaseConfigured || !supabase) {
      allViolations.value = []
      return []
    }

    if (!force && allViolations.value.length > 0 && Date.now() - lastFetchedAt < CACHE_TTL_MS) {
      return allViolations.value
    }

    isLoading.value = true
    loadError.value = ''
    try {
      const { data, error } = await supabase
        .from('student_violations')
        .select(VIOLATION_COLS)
        .order('violation_date', { ascending: false })
        .order('created_at', { ascending: false })

      if (error) throw error
      allViolations.value = data || []
      lastFetchedAt = Date.now()
      return allViolations.value
    } catch (err) {
      loadError.value = err.message || 'Gagal memuat data pelanggaran siswa'
      allViolations.value = []
      return []
    } finally {
      isLoading.value = false
    }
  }

  // Satu input bisa menghasilkan beberapa kasus yang berbagi foto lampiran yang sama
  function isPhotoUsedElsewhere(url, excludeId) {
    return allViolations.value.some(
      (v) => v.id !== excludeId && (v.photo_evidence_url === url || v.photo_statement_url === url)
    )
  }

  async function createViolation(payload) {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, error: 'Supabase belum dikonfigurasi' }
    }

    try {
      const row = {
        student_id: payload.student_id,
        student_name: payload.student_name,
        student_class: payload.student_class || null,
        student_nisn: payload.student_nisn || null,
        student_nis: payload.student_nis || null,
        counselor_name: payload.counselor_name || 'Guru BK SMADA',
        category_id: payload.category_id,
        category_name: payload.category_name,
        subcategory_id: payload.subcategory_id,
        subcategory_name: payload.subcategory_name,
        violation_code: payload.violation_code,
        violation_label: payload.violation_label,
        points: Number(payload.points) || 0,
        violation_items: payload.violation_items || null,
        violation_date: payload.violation_date || new Date().toISOString().slice(0, 10),
        description: payload.description || null,
        follow_up: payload.follow_up,
        photo_evidence_url: payload.photo_evidence_url || null,
        photo_statement_url: payload.photo_statement_url || null
      }

      const { data, error } = await supabase
        .from('student_violations')
        .insert([row])
        .select()
        .single()

      if (error) throw error
      allViolations.value = [data, ...allViolations.value]
      return { success: true, data }
    } catch (err) {
      return { success: false, error: err.message || 'Gagal menyimpan pelanggaran' }
    }
  }

  async function updateViolation(id, payload) {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, error: 'Supabase belum dikonfigurasi' }
    }

    try {
      const updates = {
        counselor_name: payload.counselor_name || 'Guru BK SMADA',
        category_id: payload.category_id,
        category_name: payload.category_name,
        subcategory_id: payload.subcategory_id,
        subcategory_name: payload.subcategory_name,
        violation_code: payload.violation_code,
        violation_label: payload.violation_label,
        points: Number(payload.points) || 0,
        violation_items: payload.violation_items || null,
        violation_date: payload.violation_date,
        description: payload.description || null,
        follow_up: payload.follow_up,
        photo_evidence_url: payload.photo_evidence_url || null,
        photo_statement_url: payload.photo_statement_url || null,
        updated_at: new Date().toISOString()
      }

      const existing = allViolations.value.find((v) => v.id === id)

      const { data, error } = await supabase
        .from('student_violations')
        .update(updates)
        .eq('id', id)
        .select()
        .single()

      if (error) throw error

      if (existing?.photo_evidence_url && existing.photo_evidence_url !== updates.photo_evidence_url && !isPhotoUsedElsewhere(existing.photo_evidence_url, id)) {
        await deleteCloudinaryAsset({ imageUrl: existing.photo_evidence_url })
      }
      if (existing?.photo_statement_url && existing.photo_statement_url !== updates.photo_statement_url && !isPhotoUsedElsewhere(existing.photo_statement_url, id)) {
        await deleteCloudinaryAsset({ imageUrl: existing.photo_statement_url })
      }

      const idx = allViolations.value.findIndex((v) => v.id === id)
      if (idx !== -1) allViolations.value[idx] = data
      return { success: true, data }
    } catch (err) {
      return { success: false, error: err.message || 'Gagal memperbarui pelanggaran' }
    }
  }

  async function deleteViolation(id) {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, error: 'Supabase belum dikonfigurasi' }
    }

    try {
      const existing = allViolations.value.find((v) => v.id === id)

      const { error } = await supabase
        .from('student_violations')
        .delete()
        .eq('id', id)

      if (error) throw error

      if (existing?.photo_evidence_url && !isPhotoUsedElsewhere(existing.photo_evidence_url, id)) {
        await deleteCloudinaryAsset({ imageUrl: existing.photo_evidence_url })
      }
      if (existing?.photo_statement_url && !isPhotoUsedElsewhere(existing.photo_statement_url, id)) {
        await deleteCloudinaryAsset({ imageUrl: existing.photo_statement_url })
      }

      allViolations.value = allViolations.value.filter((v) => v.id !== id)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message || 'Gagal menghapus pelanggaran' }
    }
  }

  return {
    allViolations,
    isLoading,
    loadError,
    fetchAllViolations,
    createViolation,
    updateViolation,
    deleteViolation
  }
})
