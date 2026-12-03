import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { deleteCloudinaryAsset } from '@/lib/cloudinary'

export const useViolationsStore = defineStore('violations', () => {
  const allViolations = ref([])
  const isLoading = ref(false)
  const loadError = ref('')

  async function fetchAllViolations() {
    if (!isSupabaseConfigured || !supabase) {
      allViolations.value = []
      return []
    }

    isLoading.value = true
    loadError.value = ''
    try {
      const { data, error } = await supabase
        .from('student_violations')
        .select('*')
        .order('violation_date', { ascending: false })
        .order('created_at', { ascending: false })

      if (error) throw error
      allViolations.value = data || []
      return allViolations.value
    } catch (err) {
      loadError.value = err.message || 'Gagal memuat data pelanggaran siswa'
      allViolations.value = []
      return []
    } finally {
      isLoading.value = false
    }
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

      if (existing?.photo_evidence_url && existing.photo_evidence_url !== updates.photo_evidence_url) {
        await deleteCloudinaryAsset({ imageUrl: existing.photo_evidence_url })
      }
      if (existing?.photo_statement_url && existing.photo_statement_url !== updates.photo_statement_url) {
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

      if (existing?.photo_evidence_url) {
        await deleteCloudinaryAsset({ imageUrl: existing.photo_evidence_url })
      }
      if (existing?.photo_statement_url) {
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
