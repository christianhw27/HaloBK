import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuthStore } from './auth'
import { processAndUploadPhoto, isCloudinaryConfigured, deleteCloudinaryAsset } from '@/lib/cloudinary'
import { getAllSnpmbPtn } from '@/lib/snpmbService'
import { exportEligibleToExcel, SMADA_MASTER_SUBJECTS } from '@/lib/eligibleExport'
export { SMADA_MASTER_SUBJECTS }

// Bangun katalog PTN & Prodi yang sama persis dengan Tracer Study (145 PTN, 5.140 Prodi SNPMB)
const LOCAL_SNPMB_PTN = getAllSnpmbPtn()
  .map(p => ({
    id: String(p.id),
    code: String(p.kode || p.id),
    name: p.name,
    rawName: p.rawName || p.name,
    region: 'Nasional',
    category: p.category || 'PTN',
    is_akademik: Boolean(p.isAkademik),
    is_vokasi: Boolean(p.isVokasi),
    is_ptkin: Boolean(p.isPtkin),
    prodiCount: Array.isArray(p.prodi) ? p.prodi.length : 0,
    prodi: (p.prodi || []).map(pr => ({
      id: String(pr.id_prodi),
      university_id: String(p.id),
      code: String(pr.id_prodi),
      name: pr.nama,
      fullName: pr.fullName || `${pr.jenjang || 'S1'} ${pr.nama}`,
      degree: pr.jenjang || 'S1',
      quota: Number(pr.dayaTampung) || 0,
      portofolio: pr.portofolio || null
    }))
  }))
  .sort((a, b) => a.name.localeCompare(b.name, 'id'))

const LOCAL_PTN_BY_ID = new Map(LOCAL_SNPMB_PTN.map(p => [p.id, p]))

// Urutan resmi 23 mata pelajaran standar SMA Negeri 2 Ngawi
const SUBJECT_ORDER_MAP = new Map(SMADA_MASTER_SUBJECTS.map((name, idx) => [name.toLowerCase(), idx]))

const LEGACY_SUBJECT_RENAMES = {
  'Matematika (Umum)': 'Matematika',
  'Pendidikan Agama dan Budi Pekerti': 'PAI (Pendidikan Agama Islam)',
  'Pendidikan Pancasila dan Kewarganegaraan': 'PKn / Pancasila',
  'Seni dan Budaya': 'Seni Budaya',
  'Pendidikan Jasmani, Olahraga, dan Kesehatan': 'Penjasorkes (Pendidikan Jasmani, Olahraga, dan Kesehatan)',
  'Informatika': 'TIK / KKA'
}

const LEGACY_SUBJECTS_TO_REMOVE = [
  'Antropologi',
  'Bahasa Asing Lainnya (Jepang/Mandarin/Jerman)',
  'Bahasa dan Sastra Indonesia',
  'Bahasa dan Sastra Inggris',
  'Matematika Tingkat Lanjut',
  'Matematika (Umum)',
  'Pendidikan Agama dan Budi Pekerti',
  'Pendidikan Pancasila dan Kewarganegaraan',
  'Seni dan Budaya',
  'Pendidikan Jasmani, Olahraga, dan Kesehatan',
  'Informatika'
]

export const useEligibleStore = defineStore('eligible', () => {
  const currentAcademicYear = ref('2025/2026')
  const isLoading = ref(false)

  // State Siswa
  const myEligibleData = ref(null)
  const myChoices = ref([])
  const myGrades = ref([])
  const myCertificates = ref([])
  const allCertificates = ref([])
  const isCheckingEligible = ref(true)

  // Master Data (langsung terisi dari katalog resmi SNPMB yang sama dengan Tracer Study)
  const masterSubjects = ref([])
  const universitiesList = ref([...LOCAL_SNPMB_PTN])
  const snpmbDbStats = ref({ universitiesCount: 0, majorsCount: 0, localUniversitiesCount: LOCAL_SNPMB_PTN.length, localMajorsCount: LOCAL_SNPMB_PTN.reduce((s, u) => s + u.prodiCount, 0) })

  // State Guru BK (Admin)
  const allEligibleStudents = ref([])
  const adminMatrixData = ref([])

  // State Arsip Eligible Tahunan
  const archiveYears = ref([])
  const archiveStudents = ref([])
  const archiveCertificates = ref([])
  const isArchiveLoading = ref(false)
  const archiveError = ref('')

  // Computed
  const isEligible = computed(() => Boolean(myEligibleData.value))
  const canEditGrades = computed(() => {
    return myEligibleData.value && myEligibleData.value.grade_status !== 'approved'
  })
  const canEditChoices = computed(() => {
    return (
      myEligibleData.value &&
      !myEligibleData.value.is_withdrawn &&
      myEligibleData.value.choice_status !== 'approved'
    )
  })

  // ----------------------------------------------------
  // SISWA ACTIONS
  // ----------------------------------------------------

  /**
   * Reset state eligible siswa saat logout atau ganti akun
   */
  let lastCheckedUserId = null
  let lastCheckedAt = 0
  let inFlightStatusCheck = null
  const ELIGIBLE_CACHE_TTL_MS = 2 * 60 * 1000

  function resetMyEligibleState() {
    myEligibleData.value = null
    myChoices.value = []
    myGrades.value = []
    myCertificates.value = []
    isCheckingEligible.value = false
    lastCheckedUserId = null
    lastCheckedAt = 0
  }

  /**
   * Cek status eligible siswa yang sedang login (dengan cache 60 detik & deduplikasi agar pindah ke /eligible instan)
   */
  async function checkMyEligibleStatus(options = {}) {
    const force = Boolean(options?.force)
    const authStore = useAuthStore()
    const uid = authStore.currentUser?.id || null

    if (!authStore.isLoggedIn || !uid || !isSupabaseConfigured || !supabase) {
      resetMyEligibleState()
      return null
    }

    if (
      !force &&
      lastCheckedUserId === uid &&
      Date.now() - lastCheckedAt < ELIGIBLE_CACHE_TTL_MS
    ) {
      return myEligibleData.value
    }

    if (inFlightStatusCheck && !force) {
      return inFlightStatusCheck
    }

    const hasCached = Boolean(lastCheckedUserId === uid && lastCheckedAt > 0)
    if (!hasCached) {
      isCheckingEligible.value = true
    }

    inFlightStatusCheck = (async () => {
    try {
      let eligibleRecord = null

      // 1. Query langsung berdasarkan currentUser.id
      const { data, error } = await supabase
        .from('eligible_students')
        .select(`
          id,
          student_id,
          academic_year,
          has_seen_popup,
          choice_status,
          grade_status,
          overall_average,
          is_withdrawn,
          withdrawn_reason,
          withdrawn_at,
          kip_photo_url,
          kip_uploaded_at,
          created_at
        `)
        .eq('student_id', authStore.currentUser.id)
        .eq('academic_year', currentAcademicYear.value)
        .maybeSingle()

      if (!error && data) {
        eligibleRecord = data
      } else {
        // 2. Fallback via RPC secure server-side (mencocokkan auth.uid() ATAU email JWT ke public.users)
        try {
          const { data: rpcData, error: rpcErr } = await supabase.rpc('get_my_eligible_status', {
            p_academic_year: currentAcademicYear.value
          })
          if (!rpcErr && Array.isArray(rpcData) && rpcData.length > 0) {
            eligibleRecord = rpcData[0]
          } else if (!rpcErr && rpcData && !Array.isArray(rpcData) && rpcData.id) {
            eligibleRecord = rpcData
          }
        } catch (rpcCatch) {
          console.warn('RPC get_my_eligible_status fallback:', rpcCatch)
        }
      }

      myEligibleData.value = eligibleRecord
      lastCheckedUserId = uid
      lastCheckedAt = Date.now()
      if (eligibleRecord) {
        await Promise.all([
          fetchMyChoices(eligibleRecord.id),
          fetchMyGrades(eligibleRecord.id),
          fetchMyCertificates(eligibleRecord.student_id || authStore.currentUser.id)
        ])
      } else {
        myChoices.value = []
        myGrades.value = []
        myCertificates.value = []
      }
    } catch (e) {
      console.warn('Fail check eligible:', e)
      myEligibleData.value = null
    } finally {
      isCheckingEligible.value = false
    }

    return myEligibleData.value
    })()

    try {
      return await inFlightStatusCheck
    } finally {
      inFlightStatusCheck = null
    }
  }

  /**
   * Tandai bahwa siswa sudah melihat pop-up ucapan selamat
   */
  async function markPopupSeen() {
    if (!myEligibleData.value?.id || !isSupabaseConfigured || !supabase) return
    try {
      await supabase
        .from('eligible_students')
        .update({ has_seen_popup: true, updated_at: new Date().toISOString() })
        .eq('id', myEligibleData.value.id)

      myEligibleData.value.has_seen_popup = true
    } catch (e) {
      console.warn('Gagal update popup seen:', e)
    }
  }

  /**
   * Ambil data pilihan 1 & 2 siswa
   */
  async function fetchMyChoices(eligibleStudentId) {
    if (!isSupabaseConfigured || !supabase) return []
    try {
      const { data } = await supabase
        .from('eligible_choices')
        .select(`
          id,
          priority,
          university_id,
          major_id,
          universities:university_id (id, name, code, region),
          majors:major_id (id, name, degree, quota, portofolio)
        `)
        .eq('eligible_student_id', eligibleStudentId)
        .order('priority', { ascending: true })

      myChoices.value = data || []
      return myChoices.value
    } catch (e) {
      console.warn('Error fetching choices:', e)
      return []
    }
  }

  /**
   * Ambil data nilai semester 1-5 siswa
   */
  async function fetchMyGrades(eligibleStudentId) {
    if (!isSupabaseConfigured || !supabase) return []
    try {
      const { data } = await supabase
        .from('eligible_grades')
        .select(`
          id,
          subject_id,
          sem_1,
          sem_2,
          sem_3,
          sem_4,
          sem_5,
          subject_average,
          subjects:subject_id (id, name, category)
        `)
        .eq('eligible_student_id', eligibleStudentId)

      myGrades.value = (data || []).map(g => {
        const filled = [g.sem_1, g.sem_2, g.sem_3, g.sem_4, g.sem_5]
          .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
          .map(Number)
        const calcAvg = filled.length > 0 ? Number((filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(2)) : 0
        return {
          ...g,
          subject_average: calcAvg
        }
      })
      return myGrades.value
    } catch (e) {
      console.warn('Error fetching grades:', e)
      return []
    }
  }

  /**
   * Ambil sertifikat prestasi siswa
   */
  async function fetchMyCertificates(studentId) {
    if (!isSupabaseConfigured || !supabase) return []
    try {
      const { data } = await supabase
        .from('student_certificates')
        .select('id, student_id, title, image_url, status, created_at')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false })

      myCertificates.value = data || []
      return myCertificates.value
    } catch (e) {
      console.warn('Error fetching certificates:', e)
      return []
    }
  }

  /**
   * Ambil seluruh sertifikat prestasi siswa (khusus Admin Guru BK)
   */
  async function fetchAllCertificates() {
    if (!isSupabaseConfigured || !supabase) return []
    try {
      const { data, error } = await supabase
        .from('student_certificates')
        .select('id, student_id, title, image_url, status, created_at')
        .order('created_at', { ascending: false })
      if (error) throw error
      allCertificates.value = data || []
      return allCertificates.value
    } catch (e) {
      console.warn('Error fetching all certificates:', e)
      return []
    }
  }

  /**
   * Deteksi bentrok lintas pilihan real-time
   */
  async function checkChoiceClash(uniId, majorId, currentEligibleId) {
    if (!isSupabaseConfigured || !supabase || !uniId || !majorId) {
      return { total: 0, names: [] }
    }
    try {
      const { data, error } = await supabase.rpc('check_choice_clash', {
        p_academic_year: currentAcademicYear.value,
        p_university_id: uniId,
        p_major_id: majorId,
        p_current_eligible_id: currentEligibleId || null
      })

      if (error || !data || data.length === 0) {
        return { total: 0, names: [] }
      }

      return {
        total: Number(data[0].total_clashes || 0),
        names: data[0].student_names || []
      }
    } catch (e) {
      console.warn('Error checking clash:', e)
      return { total: 0, names: [] }
    }
  }

  /**
   * Simpan atau update pilihan 1 & 2
   */
  async function saveChoices(p1, p2) {
    if (!myEligibleData.value?.id || !isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Data eligible tidak ditemukan.' }
    }

    if (myEligibleData.value.is_withdrawn) {
      return { success: false, message: 'Pilihan PTN/Prodi dikunci karena Anda tercatat Mengundurkan Diri dari SNBP. Anda tetap wajib mengisi nilai rapor.' }
    }

    if (myEligibleData.value.choice_status === 'approved') {
      return { success: false, message: 'Pilihan sudah disetujui (ACC) oleh Guru BK dan terkunci.' }
    }

    try {
      isLoading.value = true
      const eligibleId = myEligibleData.value.id

      // 1. Simpan Pilihan 1 jika diisi
      if (p1?.university_id && p1?.major_id) {
        const { error: err1 } = await supabase
          .from('eligible_choices')
          .upsert(
            {
              eligible_student_id: eligibleId,
              priority: 1,
              university_id: String(p1.university_id),
              major_id: String(p1.major_id),
              updated_at: new Date().toISOString()
            },
            { onConflict: 'eligible_student_id,priority' }
          )
        if (err1) throw err1
      }

      // 2. Simpan Pilihan 2 jika diisi
      if (p2?.university_id && p2?.major_id) {
        const { error: err2 } = await supabase
          .from('eligible_choices')
          .upsert(
            {
              eligible_student_id: eligibleId,
              priority: 2,
              university_id: String(p2.university_id),
              major_id: String(p2.major_id),
              updated_at: new Date().toISOString()
            },
            { onConflict: 'eligible_student_id,priority' }
          )
        if (err2) throw err2
      } else if (p2?.remove) {
        // Hapus pilihan 2 jika dikosongkan
        const { error: errDel } = await supabase
          .from('eligible_choices')
          .delete()
          .eq('eligible_student_id', eligibleId)
          .eq('priority', 2)
        if (errDel) throw errDel
      }

      // Jika sebelumnya berstatus 'rejected' (diminta revisi), kembalikan ke 'pending' via RPC aman server-side
      if (myEligibleData.value.choice_status === 'rejected') {
        const { data: rpcRes, error: rpcErr } = await supabase.rpc('resubmit_my_eligible_choices', {
          p_eligible_id: eligibleId
        })
        if (!rpcErr && rpcRes?.success) {
          myEligibleData.value.choice_status = rpcRes.choice_status || 'pending'
        } else if (rpcErr && (rpcErr.code === '42883' || rpcErr.code === 'PGRST202')) {
          const { error: statusErr } = await supabase
            .from('eligible_students')
            .update({
              choice_status: 'pending',
              updated_at: new Date().toISOString()
            })
            .eq('id', eligibleId)
          if (statusErr) throw statusErr
          myEligibleData.value.choice_status = 'pending'
        } else if (rpcErr) {
          throw rpcErr
        }
      }

      await fetchMyChoices(eligibleId)
      return { success: true, message: 'Pilihan jurusan berhasil disimpan!' }
    } catch (e) {
      if (e?.code === '23503' || String(e?.message || '').includes('foreign key')) {
        return {
          success: false,
          message: 'Katalog PTN & Prodi SNPMB belum disinkronkan ke database. Mohon hubungi Guru BK untuk menekan tombol "Sinkronisasi Data SNPMB" terlebih dahulu.'
        }
      }
      return { success: false, message: 'Gagal menyimpan pilihan: ' + e.message }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Simpan tabel nilai rapor semester 1-5
   */
  async function saveGrades(gradesPayload) {
    if (!myEligibleData.value?.id || !isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Data eligible tidak ditemukan.' }
    }

    if (myEligibleData.value.grade_status === 'approved') {
      return { success: false, message: 'Nilai sudah disetujui (ACC) oleh Guru BK dan terkunci.' }
    }

    try {
      isLoading.value = true
      const eligibleId = myEligibleData.value.id

      const toSafeNullableInt = (v) => {
        if (v === '' || v === null || v === undefined) return null
        const num = Number(v)
        if (isNaN(num)) return null
        const n = Math.trunc(num)
        return Math.min(100, Math.max(0, n))
      }

      // Deduplikasi baris berdasarkan subject_id agar upsert batch tidak konflik
      const uniqueRowsMap = new Map()
      for (const row of gradesPayload) {
        if (!row.subject_id) continue
        uniqueRowsMap.set(row.subject_id, {
          eligible_student_id: eligibleId,
          subject_id: row.subject_id,
          sem_1: toSafeNullableInt(row.sem_1),
          sem_2: toSafeNullableInt(row.sem_2),
          sem_3: toSafeNullableInt(row.sem_3),
          sem_4: toSafeNullableInt(row.sem_4),
          sem_5: toSafeNullableInt(row.sem_5)
        })
      }

      const rowsToUpsert = Array.from(uniqueRowsMap.values())
      const activeSubjectIds = new Set(uniqueRowsMap.keys())

      // 1. Hapus baris nilai di database yang sudah dihapus/diganti siswa dari formulir
      const { data: existingGradeRows, error: existingErr } = await supabase
        .from('eligible_grades')
        .select('id, subject_id')
        .eq('eligible_student_id', eligibleId)

      if (existingErr) throw existingErr

      const idsToDelete = (existingGradeRows || [])
        .filter(r => !activeSubjectIds.has(r.subject_id))
        .map(r => r.id)

      if (idsToDelete.length > 0) {
        const { error: deleteErr } = await supabase
          .from('eligible_grades')
          .delete()
          .in('id', idsToDelete)

        if (deleteErr) throw deleteErr
      }

      // 2. Upsert seluruh baris nilai aktif secara batch (bilangan bulat 0-100 atau null)
      if (rowsToUpsert.length > 0) {
        const { error: upsertErr } = await supabase
          .from('eligible_grades')
          .upsert(rowsToUpsert, { onConflict: 'eligible_student_id,subject_id' })

        if (upsertErr) throw upsertErr
      }

      // 3. Hitung ulang rata-rata keseluruhan di server via RPC aman (anti-tampering)
      await fetchMyGrades(eligibleId)
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('sync_my_eligible_grades_summary', {
        p_eligible_id: eligibleId
      })

      if (!rpcErr && rpcRes?.success) {
        myEligibleData.value.overall_average = Number(rpcRes.overall_average ?? 0)
        if (rpcRes.grade_status) {
          myEligibleData.value.grade_status = rpcRes.grade_status
        }
      } else if (rpcErr && (rpcErr.code === '42883' || rpcErr.code === 'PGRST202')) {
        // Fallback jika migrasi RPC belum dijalankan
        const validSubjectAverages = myGrades.value.map(g => {
          const filled = [g.sem_1, g.sem_2, g.sem_3, g.sem_4, g.sem_5]
            .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
            .map(Number)
          if (filled.length === 0) return null
          return Number((filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(2))
        }).filter(avg => avg !== null)

        const overallAvg = validSubjectAverages.length > 0
          ? Number((validSubjectAverages.reduce((sum, avg) => sum + avg, 0) / validSubjectAverages.length).toFixed(2))
          : 0

        const updatePayload = {
          overall_average: overallAvg,
          updated_at: new Date().toISOString()
        }
        if (myEligibleData.value.grade_status === 'rejected') {
          updatePayload.grade_status = 'pending'
        }

        const { error: updateErr } = await supabase
          .from('eligible_students')
          .update(updatePayload)
          .eq('id', eligibleId)

        if (updateErr) throw updateErr

        myEligibleData.value.overall_average = overallAvg
        if (updatePayload.grade_status) {
          myEligibleData.value.grade_status = 'pending'
        }
      } else if (rpcErr) {
        throw rpcErr
      } else if (rpcRes && !rpcRes.success) {
        throw new Error(rpcRes.message || 'Gagal menyinkronkan ringkasan nilai.')
      }

      return { success: true, message: 'Nilai rapor berhasil disimpan!' }
    } catch (e) {
      return { success: false, message: 'Gagal menyimpan nilai: ' + e.message }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Upload sertifikat prestasi (maksimal 3 untuk siswa, admin/Guru BK dapat menambahkan lebih)
   */
  async function uploadCertificate(file, titleOrPayload) {
    const authStore = useAuthStore()
    if (!authStore.currentUser?.id || !isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Sesi pengguna tidak valid.' }
    }

    if (authStore.userRole !== 'admin' && (myCertificates.value || []).length >= 3) {
      return { success: false, message: 'Maksimal 3 sertifikat prestasi yang dapat diunggah sendiri oleh siswa. Hubungi Guru BK / Admin jika perlu menambahkan lebih dari 3.' }
    }

    const payload = typeof titleOrPayload === 'string'
      ? { title: titleOrPayload }
      : (titleOrPayload || {})

    try {
      isLoading.value = true
      let imageUrl = ''

      if (isCloudinaryConfigured()) {
        imageUrl = await processAndUploadPhoto(file, { folder: 'halobk_prestasi', maxWidth: 1080 })
      } else {
        return { success: false, message: 'Penyimpanan cloud Cloudinary belum dikonfigurasi.' }
      }

      const { data, error } = await supabase
        .from('student_certificates')
        .insert({
          student_id: myEligibleData.value?.student_id || authStore.currentUser.id,
          title: String(payload.title || '').trim(),
          organizer: String(payload.organizer || '-').trim() || '-',
          level: String(payload.level || 'Kabupaten/Kota').trim() || 'Kabupaten/Kota',
          rank: String(payload.rank || 'Juara 1').trim() || 'Juara 1',
          certificate_type: String(payload.certificateType || 'Lomba / Kejuaraan').trim() || 'Lomba / Kejuaraan',
          competition_category: String(payload.competitionCategory || 'Individu').trim() || 'Individu',
          image_url: imageUrl,
          status: 'pending'
        })
        .select()
        .single()

      if (error) throw error

      myCertificates.value.unshift(data)
      return { success: true, message: 'Sertifikat prestasi berhasil diunggah!' }
    } catch (e) {
      return { success: false, message: 'Gagal mengunggah sertifikat: ' + e.message }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Hapus sertifikat prestasi
   */
  async function deleteCertificate(certId) {
    if (!isSupabaseConfigured || !supabase) return { success: false }
    try {
      // Hapus berkas gambar dari Cloudinary terlebih dahulu selagi record masih ada untuk verifikasi kepemilikan
      await deleteCloudinaryAsset({ table: 'student_certificates', recordId: certId })

      const { error } = await supabase
        .from('student_certificates')
        .delete()
        .eq('id', certId)

      if (error) throw error
      myCertificates.value = myCertificates.value.filter(c => c.id !== certId)
      return { success: true, message: 'Sertifikat berhasil dihapus.' }
    } catch (e) {
      return { success: false, message: 'Gagal menghapus sertifikat: ' + e.message }
    }
  }

  /**
   * Unggah / Ganti 1 Foto Kartu KIP (Opsional untuk siswa eligible)
   */
  async function uploadKipPhoto(file) {
    const authStore = useAuthStore()
    if (!authStore.currentUser?.id || !myEligibleData.value?.id || !isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Data siswa eligible tidak ditemukan.' }
    }
    if (!isCloudinaryConfigured()) {
      return { success: false, message: 'Penyimpanan cloud Cloudinary belum dikonfigurasi.' }
    }

    try {
      isLoading.value = true
      const imageUrl = await processAndUploadPhoto(file, { folder: 'halobk_kip', maxWidth: 1080 })
      const nowIso = new Date().toISOString()

      if (myEligibleData.value?.kip_photo_url) {
        await deleteCloudinaryAsset({ table: 'eligible_students', recordId: myEligibleData.value.id })
      }

      const { data, error } = await supabase
        .from('eligible_students')
        .update({
          kip_photo_url: imageUrl,
          kip_uploaded_at: nowIso,
          updated_at: nowIso
        })
        .eq('id', myEligibleData.value.id)
        .select('id, kip_photo_url, kip_uploaded_at')
        .single()

      if (error) throw error

      myEligibleData.value = {
        ...myEligibleData.value,
        kip_photo_url: data?.kip_photo_url || imageUrl,
        kip_uploaded_at: data?.kip_uploaded_at || nowIso
      }

      return { success: true, message: 'Foto KIP berhasil diunggah!' }
    } catch (e) {
      return { success: false, message: 'Gagal mengunggah foto KIP: ' + e.message }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Hapus Foto Kartu KIP milik siswa eligible
   */
  async function deleteKipPhoto() {
    if (!myEligibleData.value?.id || !isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Data siswa eligible tidak ditemukan.' }
    }
    try {
      isLoading.value = true
      await deleteCloudinaryAsset({ table: 'eligible_students', recordId: myEligibleData.value.id })

      const { error } = await supabase
        .from('eligible_students')
        .update({
          kip_photo_url: null,
          kip_uploaded_at: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', myEligibleData.value.id)

      if (error) throw error

      myEligibleData.value = {
        ...myEligibleData.value,
        kip_photo_url: null,
        kip_uploaded_at: null
      }

      return { success: true, message: 'Foto KIP berhasil dihapus.' }
    } catch (e) {
      return { success: false, message: 'Gagal menghapus foto KIP: ' + e.message }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Validasi / ACC Sertifikat Prestasi oleh Guru BK (Admin Only)
   */
  async function updateCertificateStatus(certId, newStatus) {
    if (!isSupabaseConfigured || !supabase) return { success: false, message: 'Koneksi Supabase belum terkonfigurasi.' }
    try {
      const normalized = ['approved', 'rejected', 'pending'].includes(newStatus) ? newStatus : 'pending'
      const { error } = await supabase
        .from('student_certificates')
        .update({ status: normalized })
        .eq('id', certId)

      if (error) throw error

      const applyLocal = (list) => {
        const item = list.find(c => c.id === certId)
        if (item) item.status = normalized
      }
      applyLocal(allCertificates.value)
      applyLocal(archiveCertificates.value)
      applyLocal(myCertificates.value)

      const messages = {
        approved: 'Sertifikat prestasi berhasil di-ACC.',
        rejected: 'Sertifikat ditolak untuk diperbaiki siswa.',
        pending: 'Status ACC sertifikat dikembalikan ke Menunggu.'
      }
      return { success: true, message: messages[normalized] }
    } catch (e) {
      return { success: false, message: 'Gagal memperbarui status sertifikat: ' + e.message }
    }
  }

  // ----------------------------------------------------
  // MASTER DATA ACTIONS (SUBJECTS & UNIVERSITIES)
  // ----------------------------------------------------

  async function fetchMasterSubjects() {
    if (masterSubjects.value.length > 0) return masterSubjects.value
    if (!isSupabaseConfigured || !supabase) return []
    try {
      const { data } = await supabase
        .from('subjects')
        .select('*')

      const sorted = (data || []).sort((a, b) => {
        const idxA = SUBJECT_ORDER_MAP.has((a.name || '').toLowerCase()) ? SUBJECT_ORDER_MAP.get(a.name.toLowerCase()) : 999
        const idxB = SUBJECT_ORDER_MAP.has((b.name || '').toLowerCase()) ? SUBJECT_ORDER_MAP.get(b.name.toLowerCase()) : 999
        if (idxA !== idxB) return idxA - idxB
        return (a.name || '').localeCompare(b.name || '', 'id')
      })

      masterSubjects.value = sorted
      return masterSubjects.value
    } catch (e) {
      console.warn('Error fetching subjects:', e)
      return []
    }
  }

  /**
   * Sinkronisasi / rombak master mata pelajaran ke 23 mapel standar SMADA (Admin Only).
   * Mempertahankan UUID mapel yang hanya berganti nama agar nilai siswa yang sudah ada tetap aman.
   */
  async function syncDefaultSubjects() {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Koneksi Supabase belum terkonfigurasi.' }
    }
    try {
      const { data: existing, error: fetchErr } = await supabase
        .from('subjects')
        .select('id, name, category')
      if (fetchErr) throw fetchErr

      const byName = new Map((existing || []).map(s => [s.name, s]))

      // 1. Rename mapel lama yang berpadanan agar relasi eligible_grades tetap utuh
      for (const [oldName, newName] of Object.entries(LEGACY_SUBJECT_RENAMES)) {
        const oldRow = byName.get(oldName)
        if (oldRow && !byName.has(newName)) {
          const { error: updErr } = await supabase
            .from('subjects')
            .update({ name: newName, category: 'Wajib' })
            .eq('id', oldRow.id)
          if (!updErr) {
            byName.delete(oldName)
            byName.set(newName, { ...oldRow, name: newName })
          }
        }
      }

      // 2. Hapus mapel bawaan lama yang tidak ada di daftar 23 mapel baru
      for (const oldName of LEGACY_SUBJECTS_TO_REMOVE) {
        const oldRow = byName.get(oldName)
        if (oldRow) {
          const { error: delErr } = await supabase
            .from('subjects')
            .delete()
            .eq('id', oldRow.id)
          if (!delErr) {
            byName.delete(oldName)
          }
        }
      }

      // 3. Tambahkan mapel baru dari daftar 23 mapel standar SMADA yang belum ada
      const toInsert = SMADA_MASTER_SUBJECTS
        .filter(name => !byName.has(name))
        .map(name => ({ name, category: 'Wajib' }))

      if (toInsert.length > 0) {
        const { error: insErr } = await supabase
          .from('subjects')
          .upsert(toInsert, { onConflict: 'name' })
        if (insErr) throw insErr
      }

      await fetchMasterSubjects()
      return { success: true, message: `Daftar mata pelajaran berhasil diperbarui (${masterSubjects.value.length} mapel standar SMADA)!` }
    } catch (e) {
      return { success: false, message: 'Gagal memperbarui daftar mapel: ' + (e?.message || 'Error tidak diketahui') }
    }
  }

  async function fetchSnpmbDbStats() {
    if (!isSupabaseConfigured || !supabase) return snpmbDbStats.value
    try {
      const [uRes, mRes] = await Promise.all([
        supabase.from('universities').select('id', { count: 'exact', head: true }),
        supabase.from('majors').select('id', { count: 'exact', head: true })
      ])
      if (uRes.error) console.warn('Error count universities:', uRes.error)
      if (mRes.error) console.warn('Error count majors:', mRes.error)

      snpmbDbStats.value = {
        ...snpmbDbStats.value,
        universitiesCount: typeof uRes.count === 'number' ? uRes.count : 0,
        majorsCount: typeof mRes.count === 'number' ? mRes.count : 0
      }
    } catch (e) {
      console.warn('Error fetching SNPMB DB stats:', e)
    }
    return snpmbDbStats.value
  }

  async function fetchUniversities() {
    // Selalu gunakan katalog lengkap 145 PTN resmi SNPMB yang sama persis dengan Tracer Study
    universitiesList.value = [...LOCAL_SNPMB_PTN]
    if (isSupabaseConfigured && supabase) {
      await fetchSnpmbDbStats()
    }
    return universitiesList.value
  }

  async function fetchMajorsByUniversity(uniId) {
    if (!uniId) return []
    const localUni = LOCAL_PTN_BY_ID.get(String(uniId))
    if (localUni && Array.isArray(localUni.prodi) && localUni.prodi.length > 0) {
      return [...localUni.prodi].sort((a, b) => a.name.localeCompare(b.name, 'id'))
    }
    if (!isSupabaseConfigured || !supabase) return []
    try {
      const { data } = await supabase
        .from('majors')
        .select('id, university_id, code, name, degree, quota, portofolio')
        .eq('university_id', String(uniId))
        .order('name', { ascending: true })

      return data || []
    } catch (e) {
      console.warn('Error fetching majors:', e)
      return []
    }
  }

  /**
   * Sinkronisasi seluruh 145 PTN & 5.140 Program Studi resmi SNPMB (sumber yang sama dengan Tracer Study)
   * ke tabel public.universities dan public.majors di Supabase (Khusus Guru BK / Admin).
   */
  async function syncSnpmbToDatabase(onProgress = null) {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, message: 'Koneksi Supabase belum terkonfigurasi.' }
    }

    try {
      if (onProgress) onProgress('Memverifikasi hak akses Admin Guru BK...')
      const { data: isServerAdmin, error: adminErr } = await supabase.rpc('is_admin')
      if (adminErr || !isServerAdmin) {
        return {
          success: false,
          message: 'Sesi Anda belum terverifikasi sebagai Admin Guru BK. Silakan login ulang sebagai Admin.'
        }
      }

      if (onProgress) onProgress(`Menyinkronkan ${LOCAL_SNPMB_PTN.length} PTN resmi SNPMB ke Supabase...`)

      // 1. Upsert seluruh 145 PTN ke public.universities
      const uniRows = LOCAL_SNPMB_PTN.map(u => ({
        id: u.id,
        code: u.code,
        name: u.name,
        region: u.region,
        category: u.category,
        is_akademik: u.is_akademik,
        is_vokasi: u.is_vokasi,
        is_ptkin: u.is_ptkin
      }))

      const { error: uniErr } = await supabase
        .from('universities')
        .upsert(uniRows, { onConflict: 'id' })

      if (uniErr) throw uniErr

      // 2. Kumpulkan seluruh Program Studi (~5.140 prodi) lalu upsert dalam batch 400 baris
      const allMajorRows = []
      for (const u of LOCAL_SNPMB_PTN) {
        for (const m of u.prodi) {
          allMajorRows.push({
            id: m.id,
            university_id: u.id,
            code: m.code,
            name: m.name,
            degree: m.degree,
            quota: m.quota,
            portofolio: m.portofolio
          })
        }
      }

      const BATCH_SIZE = 400
      for (let i = 0; i < allMajorRows.length; i += BATCH_SIZE) {
        const chunk = allMajorRows.slice(i, i + BATCH_SIZE)
        const done = Math.min(i + chunk.length, allMajorRows.length)
        if (onProgress) {
          onProgress(`Menyinkronkan Program Studi (${done} / ${allMajorRows.length})...`)
        }
        const { error: majErr } = await supabase
          .from('majors')
          .upsert(chunk, { onConflict: 'id' })
        if (majErr) throw majErr
      }

      const stats = await fetchSnpmbDbStats()
      if (stats.universitiesCount === 0 || stats.majorsCount === 0) {
        return {
          success: false,
          message: 'Sinkronisasi selesai namun database masih menunjukkan 0 data. Pastikan kebijakan RLS Admin pada tabel universities & majors aktif.'
        }
      }

      return {
        success: true,
        message: `Berhasil menyinkronkan ${stats.universitiesCount} PTN dan ${stats.majorsCount} Program Studi resmi SNPMB ke database!`
      }
    } catch (e) {
      return {
        success: false,
        message: 'Gagal sinkronisasi SNPMB: ' + (e?.message || 'Error tidak diketahui')
      }
    }
  }

  // ----------------------------------------------------
  // GURU BK (ADMIN) ACTIONS
  // ----------------------------------------------------

  /**
   * Ambil daftar seluruh siswa eligible beserta pilihan & statusnya untuk Guru BK
   */
  async function fetchAdminEligibleList(academicYear = currentAcademicYear.value) {
    if (!isSupabaseConfigured || !supabase) return []
    try {
      isLoading.value = true
      const { data, error } = await supabase
        .from('eligible_students')
        .select(`
          id,
          student_id,
          academic_year,
          has_seen_popup,
          choice_status,
          grade_status,
          overall_average,
          is_withdrawn,
          withdrawn_reason,
          withdrawn_at,
          snbp_result,
          snbp_passed_choice,
          kip_photo_url,
          kip_uploaded_at,
          created_at,
          users:student_id (id, nama, nis, nisn, kelas, angkatan, foto_url),
          eligible_choices (
            id,
            priority,
            university_id,
            major_id,
            universities:university_id (id, name),
            majors:major_id (id, name, degree, quota)
          ),
          eligible_grades (
            id,
            subject_id,
            sem_1,
            sem_2,
            sem_3,
            sem_4,
            sem_5,
            subject_average,
            subjects:subject_id (id, name, category)
          )
        `)
        .eq('academic_year', academicYear)
        .order('overall_average', { ascending: false })

      if (error) throw error
      allEligibleStudents.value = (data || []).map(item => ({
        ...item,
        eligible_choices: [...(item.eligible_choices || [])]
          .sort((a, b) => (a.priority || 0) - (b.priority || 0))
          .map(c => {
            const localUni = LOCAL_PTN_BY_ID.get(String(c.university_id))
            const localMaj = localUni?.prodi?.find(m => String(m.id) === String(c.major_id))
            return {
              ...c,
              universities: c.universities || (localUni ? { id: localUni.id, name: localUni.name } : null),
              majors: c.majors || (localMaj ? { id: localMaj.id, name: localMaj.name, degree: localMaj.degree, quota: localMaj.quota } : null)
            }
          }),
        eligible_grades: (item.eligible_grades || []).map(g => {
          const filled = [g.sem_1, g.sem_2, g.sem_3, g.sem_4, g.sem_5]
            .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
            .map(Number)
          const calcAvg = filled.length > 0 ? Number((filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(2)) : 0
          return {
            ...g,
            subject_average: calcAvg
          }
        })
      }))
      return allEligibleStudents.value
    } catch (e) {
      console.warn('Error fetching admin eligible list:', e)
      return []
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Tambahkan siswa ke daftar eligible
   */
  async function addEligibleStudent(studentId, academicYear = currentAcademicYear.value) {
    if (!isSupabaseConfigured || !supabase) return { success: false }
    try {
      const { data, error } = await supabase
        .from('eligible_students')
        .insert({
          student_id: studentId,
          academic_year: academicYear,
          has_seen_popup: false,
          choice_status: 'pending',
          grade_status: 'pending',
          overall_average: 0.00
        })
        .select()
        .single()

      if (error) throw error
      await fetchAdminEligibleList(academicYear)
      return { success: true, message: 'Siswa berhasil ditambahkan ke daftar Eligible!' }
    } catch (e) {
      return { success: false, message: 'Gagal menambahkan siswa: ' + e.message }
    }
  }

  /**
   * Hapus siswa dari daftar eligible
   */
  async function removeEligibleStudent(eligibleId) {
    if (!isSupabaseConfigured || !supabase) return { success: false }
    try {
      const { error } = await supabase
        .from('eligible_students')
        .delete()
        .eq('id', eligibleId)

      if (error) throw error
      allEligibleStudents.value = allEligibleStudents.value.filter(s => s.id !== eligibleId)
      return { success: true, message: 'Siswa berhasil dihapus dari daftar Eligible.' }
    } catch (e) {
      return { success: false, message: 'Gagal menghapus siswa: ' + e.message }
    }
  }

  /**
   * Validasi / ACC Pilihan Kampus & Jurusan oleh Guru BK
   */
  async function updateChoiceStatus(eligibleId, newStatus) {
    if (!isSupabaseConfigured || !supabase) return { success: false }
    try {
      const { error } = await supabase
        .from('eligible_students')
        .update({ choice_status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', eligibleId)

      if (error) throw error

      const item = allEligibleStudents.value.find(s => s.id === eligibleId)
      if (item) item.choice_status = newStatus

      const messages = {
        approved: 'Pilihan jurusan siswa berhasil di-ACC.',
        rejected: 'Pilihan jurusan siswa ditolak untuk diperbaiki.',
        pending: 'Status ACC pilihan jurusan dibatalkan. Siswa dapat mengubah pilihan kembali.'
      }

      return { success: true, message: messages[newStatus] || 'Status pilihan berhasil diperbarui.' }
    } catch (e) {
      return { success: false, message: 'Gagal memperbarui status pilihan: ' + e.message }
    }
  }

  /**
   * Validasi / ACC Nilai Rapor oleh Guru BK (Kunci atau Buka Kunci Nilai)
   */
  async function updateGradeStatus(eligibleId, newStatus) {
    if (!isSupabaseConfigured || !supabase) return { success: false }
    try {
      const { error } = await supabase
        .from('eligible_students')
        .update({ grade_status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', eligibleId)

      if (error) throw error

      const item = allEligibleStudents.value.find(s => s.id === eligibleId)
      if (item) item.grade_status = newStatus

      const messages = {
        approved: 'Nilai rapor siswa berhasil di-ACC dan dikunci.',
        rejected: 'Nilai rapor siswa ditolak untuk diperbaiki.',
        pending: 'Kunci nilai rapor berhasil dibatalkan. Siswa kini dapat mengedit nilai kembali.'
      }

      return { success: true, message: messages[newStatus] || 'Status nilai berhasil diperbarui.' }
    } catch (e) {
      return { success: false, message: 'Gagal memperbarui status nilai: ' + e.message }
    }
  }

  /**
   * Tandai atau batalkan status Mengundurkan Diri siswa eligible (Admin Only)
   */
  async function toggleStudentWithdrawal(eligibleId, isWithdrawn, reason = '') {
    if (!isSupabaseConfigured || !supabase) return { success: false, message: 'Koneksi Supabase belum terkonfigurasi.' }
    try {
      const payload = {
        is_withdrawn: Boolean(isWithdrawn),
        withdrawn_reason: isWithdrawn ? (reason || '').trim() || null : null,
        withdrawn_at: isWithdrawn ? new Date().toISOString() : null,
        updated_at: new Date().toISOString()
      }

      const { error } = await supabase
        .from('eligible_students')
        .update(payload)
        .eq('id', eligibleId)

      if (error) throw error

      const applyLocal = (list) => {
        const item = list.find(s => s.id === eligibleId)
        if (item) {
          item.is_withdrawn = payload.is_withdrawn
          item.withdrawn_reason = payload.withdrawn_reason
          item.withdrawn_at = payload.withdrawn_at
        }
      }
      applyLocal(allEligibleStudents.value)
      applyLocal(archiveStudents.value)

      return {
        success: true,
        message: isWithdrawn
          ? 'Siswa ditandai Mengundurkan Diri dari SNBP (Pilihan PTN dikunci, nilai tetap wajib diisi).'
          : 'Status Mengundurkan Diri siswa berhasil dibatalkan.'
      }
    } catch (e) {
      return { success: false, message: 'Gagal memperbarui status pengunduran diri: ' + e.message }
    }
  }

  /**
   * Tandai hasil seleksi SNBP siswa (Lolos Pilihan 1 / Lolos Pilihan 2 / Tidak Lolos / Belum Diumumkan) - Admin Only
   */
  async function updateSnbpResult(eligibleId, snbpResult, passedChoice = null) {
    if (!isSupabaseConfigured || !supabase) return { success: false, message: 'Koneksi Supabase belum terkonfigurasi.' }
    try {
      const normalizedResult = ['passed', 'failed', 'pending'].includes(snbpResult) ? snbpResult : 'pending'
      const normalizedChoice = normalizedResult === 'passed' && [1, 2].includes(Number(passedChoice))
        ? Number(passedChoice)
        : null

      const payload = {
        snbp_result: normalizedResult,
        snbp_passed_choice: normalizedChoice,
        updated_at: new Date().toISOString()
      }

      const { error } = await supabase
        .from('eligible_students')
        .update(payload)
        .eq('id', eligibleId)

      if (error) throw error

      const applyLocal = (list) => {
        const item = list.find(s => s.id === eligibleId)
        if (item) {
          item.snbp_result = payload.snbp_result
          item.snbp_passed_choice = payload.snbp_passed_choice
        }
      }
      applyLocal(allEligibleStudents.value)
      applyLocal(archiveStudents.value)

      const labelMap = {
        passed: `Lolos SNBP (Pilihan ${normalizedChoice || 1})`,
        failed: 'Tidak Lolos SNBP',
        pending: 'Belum Diumumkan'
      }

      return {
        success: true,
        message: `Hasil SNBP siswa diperbarui: ${labelMap[normalizedResult]}.`
      }
    } catch (e) {
      return { success: false, message: 'Gagal memperbarui hasil SNBP: ' + e.message }
    }
  }

  /**
   * Ubah tahun ajaran aktif yang dikelola Admin
   */
  function setCurrentAcademicYear(year) {
    if (year) currentAcademicYear.value = String(year)
  }

  /**
   * Ambil daftar folder tahun ajaran Arsip Eligible
   */
  async function fetchArchiveYears() {
    if (!isSupabaseConfigured || !supabase) return []
    isArchiveLoading.value = true
    archiveError.value = ''
    try {
      const { data, error } = await supabase.rpc('get_eligible_archive_years')
      if (!error && Array.isArray(data)) {
        archiveYears.value = data.map(row => ({
          academic_year: row.academic_year,
          total_count: Number(row.total_count) || 0,
          active_count: Number(row.active_count) || 0,
          withdrawn_count: Number(row.withdrawn_count) || 0
        }))
        return archiveYears.value
      }

      if (error) {
        console.warn('RPC get_eligible_archive_years error:', error)
      }

      // Fallback untuk admin jika RPC belum dijalankan di Supabase
      const authStore = useAuthStore()
      if (authStore.userRole === 'admin') {
        const { data: rows, error: qErr } = await supabase
          .from('eligible_students')
          .select('academic_year, is_withdrawn')
        if (!qErr && Array.isArray(rows)) {
          const map = new Map()
          for (const r of rows) {
            const yr = r.academic_year || '2025/2026'
            if (!map.has(yr)) map.set(yr, { academic_year: yr, total_count: 0, active_count: 0, withdrawn_count: 0 })
            const entry = map.get(yr)
            entry.total_count++
            if (r.is_withdrawn) entry.withdrawn_count++
            else entry.active_count++
          }
          archiveYears.value = Array.from(map.values()).sort((a, b) => b.academic_year.localeCompare(a.academic_year))
          return archiveYears.value
        }
      }

      if (error) {
        archiveError.value = error.message || 'Gagal memuat folder arsip.'
      }
      archiveYears.value = []
      return []
    } catch (e) {
      console.warn('Error fetching archive years:', e)
      archiveError.value = e?.message || 'Gagal memuat folder arsip.'
      archiveYears.value = []
      return []
    } finally {
      isArchiveLoading.value = false
    }
  }

  /**
   * Ambil isi arsip eligible untuk satu tahun ajaran tertentu.
   * - Admin: lengkap seperti matriks (nilai, sertifikat, pilihan, status mengundurkan diri)
   * - Siswa: hanya daftar siswa, kelas, status, dan pilihan PTN/Prodi (tanpa nilai & sertifikat)
   */
  async function fetchArchiveByYear(academicYear, isAdminView = false) {
    if (!isSupabaseConfigured || !supabase || !academicYear) return []
    isArchiveLoading.value = true
    archiveError.value = ''
    archiveStudents.value = []
    archiveCertificates.value = []
    try {
      if (isAdminView) {
        const { data, error } = await supabase
          .from('eligible_students')
          .select(`
            id,
            student_id,
            academic_year,
            has_seen_popup,
            choice_status,
            grade_status,
            overall_average,
            is_withdrawn,
            withdrawn_reason,
            withdrawn_at,
            snbp_result,
            snbp_passed_choice,
            kip_photo_url,
            kip_uploaded_at,
            created_at,
            users:student_id (id, nama, nis, nisn, kelas, angkatan, foto_url),
            eligible_choices (
              id,
              priority,
              university_id,
              major_id,
              universities:university_id (id, name),
              majors:major_id (id, name, degree, quota)
            ),
            eligible_grades (
              id,
              subject_id,
              sem_1,
              sem_2,
              sem_3,
              sem_4,
              sem_5,
              subject_average,
              subjects:subject_id (id, name, category)
            )
          `)
          .eq('academic_year', academicYear)
          .order('overall_average', { ascending: false })

        if (error) throw error

        const mapped = (data || []).map(item => ({
          ...item,
          eligible_choices: [...(item.eligible_choices || [])]
            .sort((a, b) => (a.priority || 0) - (b.priority || 0))
            .map(c => {
              const localUni = LOCAL_PTN_BY_ID.get(String(c.university_id))
              const localMaj = localUni?.prodi?.find(m => String(m.id) === String(c.major_id))
              return {
                ...c,
                universities: c.universities || (localUni ? { id: localUni.id, name: localUni.name } : null),
                majors: c.majors || (localMaj ? { id: localMaj.id, name: localMaj.name, degree: localMaj.degree, quota: localMaj.quota } : null)
              }
            }),
          eligible_grades: (item.eligible_grades || []).map(g => {
            const filled = [g.sem_1, g.sem_2, g.sem_3, g.sem_4, g.sem_5]
              .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
              .map(Number)
            const calcAvg = filled.length > 0 ? Number((filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(2)) : 0
            return { ...g, subject_average: calcAvg }
          })
        }))

        archiveStudents.value = mapped

        const studentIds = mapped.map(s => s.student_id).filter(Boolean)
        if (studentIds.length > 0) {
          const { data: certData } = await supabase
            .from('student_certificates')
            .select('id, student_id, title, image_url, status, created_at')
            .in('student_id', studentIds)
            .order('created_at', { ascending: false })
          archiveCertificates.value = certData || []
        }

        return archiveStudents.value
      }

      // Mode Siswa: panggil RPC aman tanpa nilai & sertifikat
      const { data, error } = await supabase.rpc('get_eligible_archive_students', {
        p_academic_year: academicYear
      })
      if (error) throw error
      archiveStudents.value = (data || []).map(row => {
        const u1 = row.choice_1_uni_id ? LOCAL_PTN_BY_ID.get(String(row.choice_1_uni_id)) : null
        const m1 = u1?.prodi?.find(m => String(m.id) === String(row.choice_1_major_id))
        const u2 = row.choice_2_uni_id ? LOCAL_PTN_BY_ID.get(String(row.choice_2_uni_id)) : null
        const m2 = u2?.prodi?.find(m => String(m.id) === String(row.choice_2_major_id))
        return {
          ...row,
          choice_1_uni: row.choice_1_uni || u1?.name || null,
          choice_1_major: row.choice_1_major || m1?.fullName || m1?.name || null,
          choice_2_uni: row.choice_2_uni || u2?.name || null,
          choice_2_major: row.choice_2_major || m2?.fullName || m2?.name || null
        }
      })
      return archiveStudents.value
    } catch (e) {
      console.warn('Error fetching archive by year:', e)
      archiveError.value = e?.message || 'Gagal memuat daftar siswa arsip.'
      archiveStudents.value = []
      return []
    } finally {
      isArchiveLoading.value = false
    }
  }

  /**
   * Ekspor Arsip Eligible per tahun ke Excel (Admin Only)
   */
  function exportArchiveExcel(academicYear) {
    const authStore = useAuthStore()
    if (authStore.userRole !== 'admin') {
      return { success: false, message: 'Akses Ditolak: Fitur Ekspor Data hanya untuk Guru BK.' }
    }
    if (!archiveStudents.value || archiveStudents.value.length === 0) {
      return { success: false, message: `Tidak ada data arsip pada tahun ${academicYear}.` }
    }
    try {
      const fileName = exportEligibleToExcel({
        students: archiveStudents.value,
        certificates: archiveCertificates.value,
        masterSubjects: masterSubjects.value,
        academicYear
      })
      return {
        success: true,
        fileName,
        message: `Berhasil mengekspor arsip ${academicYear} (${archiveStudents.value.length} siswa) ke ${fileName}!`
      }
    } catch (e) {
      return { success: false, message: 'Gagal mengekspor arsip: ' + (e?.message || 'Error') }
    }
  }

  /**
   * Tambah / Edit Master Mata Pelajaran (Admin Only)
   */
  async function saveSubject(subject) {
    if (!isSupabaseConfigured || !supabase) return { success: false }
    try {
      if (subject.id) {
        await supabase
          .from('subjects')
          .update({ name: subject.name, category: subject.category })
          .eq('id', subject.id)
      } else {
        await supabase
          .from('subjects')
          .insert({ name: subject.name, category: subject.category })
      }
      await fetchMasterSubjects()
      return { success: true, message: 'Mata pelajaran berhasil disimpan!' }
    } catch (e) {
      return { success: false, message: 'Gagal menyimpan mapel: ' + e.message }
    }
  }

  /**
   * Hapus Master Mata Pelajaran
   */
  async function deleteSubject(subjectId) {
    if (!isSupabaseConfigured || !supabase) return { success: false }
    try {
      const { error } = await supabase
        .from('subjects')
        .delete()
        .eq('id', subjectId)

      if (error) throw error
      masterSubjects.value = masterSubjects.value.filter(s => s.id !== subjectId)
      return { success: true, message: 'Mata pelajaran berhasil dihapus.' }
    } catch (e) {
      return { success: false, message: 'Gagal menghapus mapel: ' + e.message }
    }
  }

  /**
   * Ekspor seluruh data Siswa Eligible SNBP ke format Excel (.xlsx) untuk Guru BK / Admin.
   * Mencakup 4 Sheet lengkap: Rekap Siswa & Pilihan PTN, Matriks 23 Mapel, Transkrip Sem 1-5, dan Sertifikat Prestasi.
   */
  async function exportEligibleExcel() {
    const authStore = useAuthStore()
    if (authStore.userRole !== 'admin') {
      return { success: false, message: 'Akses Ditolak: Fitur Ekspor Data hanya dapat diakses oleh Admin Guru BK.' }
    }

    if (!allEligibleStudents.value || allEligibleStudents.value.length === 0) {
      await fetchAdminEligibleList()
    }

    if (allEligibleStudents.value.length === 0) {
      return { success: false, message: 'Belum ada data siswa eligible pada tahun ajaran ini untuk diekspor.' }
    }

    try {
      isLoading.value = true

      // Ambil seluruh sertifikat prestasi milik seluruh siswa eligible yang terdaftar
      const studentIds = allEligibleStudents.value.map(s => s.student_id).filter(Boolean)
      let certificates = []

      if (studentIds.length > 0 && isSupabaseConfigured && supabase) {
        const { data, error } = await supabase
          .from('student_certificates')
          .select('id, student_id, title, image_url, status, created_at')
          .in('student_id', studentIds)
          .order('created_at', { ascending: false })

        if (!error && Array.isArray(data)) {
          certificates = data
        }
      }

      const fileName = exportEligibleToExcel({
        students: allEligibleStudents.value,
        certificates,
        masterSubjects: masterSubjects.value,
        academicYear: currentAcademicYear.value
      })

      return {
        success: true,
        fileName,
        count: allEligibleStudents.value.length,
        message: `Berhasil mengekspor data ${allEligibleStudents.value.length} siswa eligible ke berkas ${fileName}!`
      }
    } catch (e) {
      console.error('Error export eligible to excel:', e)
      return { success: false, message: 'Gagal mengekspor data ke Excel: ' + (e?.message || 'Error tidak diketahui') }
    } finally {
      isLoading.value = false
    }
  }

  return {
    currentAcademicYear,
    isLoading,
    isCheckingEligible,
    myEligibleData,
    myChoices,
    myGrades,
    myCertificates,
    allCertificates,
    masterSubjects,
    universitiesList,
    snpmbDbStats,
    allEligibleStudents,
    archiveYears,
    archiveStudents,
    archiveCertificates,
    isArchiveLoading,
    archiveError,
    isEligible,
    canEditGrades,
    canEditChoices,
    resetMyEligibleState,
    checkMyEligibleStatus,
    markPopupSeen,
    fetchMyChoices,
    fetchMyGrades,
    fetchMyCertificates,
    fetchAllCertificates,
    checkChoiceClash,
    saveChoices,
    saveGrades,
    uploadCertificate,
    deleteCertificate,
    updateCertificateStatus,
    uploadKipPhoto,
    deleteKipPhoto,
    fetchMasterSubjects,
    syncDefaultSubjects,
    fetchSnpmbDbStats,
    fetchUniversities,
    fetchMajorsByUniversity,
    syncSnpmbToDatabase,
    fetchAdminEligibleList,
    addEligibleStudent,
    removeEligibleStudent,
    updateChoiceStatus,
    updateGradeStatus,
    toggleStudentWithdrawal,
    updateSnbpResult,
    setCurrentAcademicYear,
    fetchArchiveYears,
    fetchArchiveByYear,
    exportArchiveExcel,
    saveSubject,
    deleteSubject,
    exportEligibleExcel
  }
})
