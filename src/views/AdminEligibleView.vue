<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useEligibleStore } from '@/stores/eligible'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { getInstitutionLogo } from '@/lib/campusList'
import PublicNavbar from '@/components/PublicNavbar.vue'
import EligibleSidebar from '@/components/EligibleSidebar.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import Toast from '@/components/Toast.vue'
import SubjectCombobox from '@/components/SubjectCombobox.vue'
import AppSelect from '@/components/AppSelect.vue'
import EligibleArchivePanel from '@/components/EligibleArchivePanel.vue'

const router = useRouter()
const authStore = useAuthStore()
const eligibleStore = useEligibleStore()

const confirmModal = ref(null)
const toast = ref(null)

const activeTab = ref('siswa') // 'siswa' | 'validasi' | 'ranking' | 'mapel' | 'sync'

// Tab 1: Pencarian Siswa untuk Add Eligible (Live Search)
const studentSearchQuery = ref('')
const studentSearchResults = ref([])
const isSearchingStudents = ref(false)
const hasSearched = ref(false)

// Tab 2: Filter, Pencarian & Mode Tampilan Panel Validasi (default: tabel agar mudah dibaca)
const validasiSearch = ref('')
const validasiFilter = ref('all') // 'all' | 'has_choice' | 'pending' | 'cert_pending' | 'choice_approved' | 'grade_locked'
const validasiViewMode = ref('table') // 'cards' | 'table'
const updatingIds = ref({})

// Tab 3: Filter & Pengurutan Matriks Auto-Ranking
const rankingSearch = ref('')
const rankingClassFilter = ref('ALL')
const rankingCampusFilter = ref('ALL') // 'ALL' | 'NONE' | university_id
const rankingSubjectFilter = ref('ALL') // 'ALL' | subject_id
const rankingStatusFilter = ref('ALL') // 'ALL' | 'active' | 'withdrawn'
const rankingSortBy = ref('score_desc') // 'score_desc' | 'score_asc' | 'class_asc' | 'name_asc' | 'campus_asc'

// Modal Tandai Mengundurkan Diri
const withdrawModalStudent = ref(null)
const withdrawReasonInput = ref('')
const isSubmittingWithdraw = ref(false)

// Modal Tandai Hasil Seleksi SNBP
const snbpModalStudent = ref(null)
const snbpResultInput = ref('pending') // 'pending' | 'passed' | 'failed'
const snbpChoiceInput = ref(1) // 1 | 2
const isSubmittingSnbp = ref(false)

// Tab 4: Form Mapel
const subjectForm = ref({ id: null, name: '', category: 'Wajib' })
const isEditingSubject = ref(false)
const subjectFeedback = ref({ type: '', text: '' })

// Tab 5: Sync SNPMB
const isSyncingSnpmb = ref(false)
const syncProgressText = ref('')
const syncFeedback = ref({ type: '', text: '' })

// Modal Detail Nilai Siswa untuk ACC / Buka Kunci
const selectedEligibleId = ref(null)
const isGradeDetailModalOpen = ref(false)

const selectedEligibleDetail = computed(() => {
  if (!selectedEligibleId.value) return null
  return (
    eligibleStore.allEligibleStudents.find(s => s.id === selectedEligibleId.value) ||
    eligibleStore.archiveStudents.find(s => s.id === selectedEligibleId.value) ||
    null
  )
})

const sortedDetailGrades = computed(() => {
  const grades = selectedEligibleDetail.value?.eligible_grades || []
  return [...grades].sort((a, b) => {
    const avgA = computeSubjectAverage(a)
    const avgB = computeSubjectAverage(b)
    if (avgA === null && avgB === null) {
      return String(a.subjects?.name || '').localeCompare(String(b.subjects?.name || ''), 'id')
    }
    if (avgA === null) return 1
    if (avgB === null) return -1
    if (avgB !== avgA) return avgB - avgA
    return String(a.subjects?.name || '').localeCompare(String(b.subjects?.name || ''), 'id')
  })
})

function getSubjectRankMeta(idx, gradeRow) {
  if (computeSubjectAverage(gradeRow) === null || idx > 4) return null
  const styles = [
    {
      badge: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-700',
      icon: 'fa-solid fa-trophy text-amber-500 dark:text-amber-400',
      title: 'Peringkat 1 (Emas)'
    },
    {
      badge: 'bg-slate-200/90 text-slate-700 border-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:border-slate-600',
      icon: 'fa-solid fa-medal text-slate-500 dark:text-slate-300',
      title: 'Peringkat 2 (Perak)'
    },
    {
      badge: 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/80 dark:text-orange-200 dark:border-orange-700',
      icon: 'fa-solid fa-medal text-orange-600 dark:text-orange-400',
      title: 'Peringkat 3 (Perunggu)'
    },
    {
      badge: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800',
      icon: 'fa-solid fa-award text-sky-600 dark:text-sky-400',
      title: 'Peringkat 4'
    },
    {
      badge: 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800',
      icon: 'fa-solid fa-award text-teal-600 dark:text-teal-400',
      title: 'Peringkat 5'
    }
  ]
  return styles[idx] || null
}

function openWithdrawModal(item) {
  withdrawModalStudent.value = item
  withdrawReasonInput.value = item?.withdrawn_reason || ''
}

async function submitWithdrawal() {
  if (!withdrawModalStudent.value) return
  isSubmittingWithdraw.value = true
  const res = await eligibleStore.toggleStudentWithdrawal(
    withdrawModalStudent.value.id,
    true,
    withdrawReasonInput.value
  )
  isSubmittingWithdraw.value = false
  toast.value?.show(res.message, res.success ? 'success' : 'error')
  if (res.success) {
    withdrawModalStudent.value = null
    withdrawReasonInput.value = ''
  }
}

async function cancelWithdrawal(item) {
  const ok = await confirmModal.value?.open({
    title: 'Batalkan Status Mengundurkan Diri',
    message: `Aktifkan kembali kepesertaan SNBP untuk "${item.users?.nama}"? Pilihan PTN/Prodi siswa akan dibuka kembali.`,
    confirmText: 'Ya, Aktifkan Kembali',
    variant: 'warning'
  })
  if (!ok) return
  const res = await eligibleStore.toggleStudentWithdrawal(item.id, false, '')
  toast.value?.show(res.message, res.success ? 'success' : 'error')
}

function openArchiveDetail(item) {
  selectedEligibleId.value = item.id
  isGradeDetailModalOpen.value = true
}

function showArchiveToast(payload) {
  toast.value?.show(payload.text, payload.type || 'info')
}

function openSnbpModal(item) {
  snbpModalStudent.value = item
  snbpResultInput.value = item?.snbp_result || 'pending'
  snbpChoiceInput.value = item?.snbp_passed_choice || 1
}

function getSnbpChoiceInfo(item, priority) {
  const choices = item?.eligible_choices || []
  const found = choices.find(c => c.priority === priority) || (priority === 1 ? choices[0] : choices[1])
  if (!found) return 'Belum memilih'
  const uni = found.universities?.name || '-'
  const maj = found.majors?.name ? `${found.majors.degree || 'S1'} ${found.majors.name}` : '-'
  return `${uni} — ${maj}`
}

async function submitSnbpResult() {
  if (!snbpModalStudent.value) return
  isSubmittingSnbp.value = true
  const res = await eligibleStore.updateSnbpResult(
    snbpModalStudent.value.id,
    snbpResultInput.value,
    snbpResultInput.value === 'passed' ? snbpChoiceInput.value : null
  )
  isSubmittingSnbp.value = false
  toast.value?.show(res.message, res.success ? 'success' : 'error')
  if (res.success) {
    snbpModalStudent.value = null
  }
}

async function resetSnbpResult() {
  if (!snbpModalStudent.value) return
  isSubmittingSnbp.value = true
  const res = await eligibleStore.updateSnbpResult(snbpModalStudent.value.id, 'pending', null)
  isSubmittingSnbp.value = false
  toast.value?.show(res.message, res.success ? 'success' : 'error')
  if (res.success) {
    snbpModalStudent.value = null
  }
}

const isSnpmbSynced = computed(() => {
  const s = eligibleStore.snpmbDbStats
  return s.universitiesCount >= s.localUniversitiesCount && s.majorsCount >= s.localMajorsCount && s.universitiesCount > 0
})

// Hitungan riil untuk tab filter validasi
const validasiCounts = computed(() => {
  const list = eligibleStore.allEligibleStudents
  return {
    all: list.length,
    has_choice: list.filter(s => (s.eligible_choices || []).length > 0).length,
    pending: list.filter(
      s => ((s.eligible_choices || []).length > 0 && s.choice_status === 'pending') ||
        ((s.eligible_grades || []).length > 0 && s.grade_status === 'pending') ||
        (certificatesByStudent.value[s.student_id] || []).some(c => (c.status || 'pending') === 'pending')
    ).length,
    cert_pending: list.filter(
      s => (certificatesByStudent.value[s.student_id] || []).some(c => (c.status || 'pending') === 'pending')
    ).length,
    choice_approved: list.filter(s => s.choice_status === 'approved').length,
    grade_locked: list.filter(s => s.grade_status === 'approved').length
  }
})

const validasiFilterTabs = computed(() => [
  { key: 'all', label: 'Semua', count: validasiCounts.value.all },
  { key: 'pending', label: 'Perlu Validasi', count: validasiCounts.value.pending },
  { key: 'cert_pending', label: 'Sertifikat Menunggu ACC', count: validasiCounts.value.cert_pending },
  { key: 'has_choice', label: 'Sudah Pilih Prodi', count: validasiCounts.value.has_choice },
  { key: 'choice_approved', label: 'Pilihan ACC', count: validasiCounts.value.choice_approved },
  { key: 'grade_locked', label: 'Nilai Terkunci', count: validasiCounts.value.grade_locked }
])

// Daftar Siswa Tersaring untuk Tab 2 Validasi
const filteredValidasiList = computed(() => {
  let list = [...eligibleStore.allEligibleStudents]

  if (validasiFilter.value === 'has_choice') {
    list = list.filter(s => (s.eligible_choices || []).length > 0)
  } else if (validasiFilter.value === 'pending') {
    list = list.filter(
      s => ((s.eligible_choices || []).length > 0 && s.choice_status === 'pending') ||
        ((s.eligible_grades || []).length > 0 && s.grade_status === 'pending') ||
        (certificatesByStudent.value[s.student_id] || []).some(c => (c.status || 'pending') === 'pending')
    )
  } else if (validasiFilter.value === 'cert_pending') {
    list = list.filter(
      s => (certificatesByStudent.value[s.student_id] || []).some(c => (c.status || 'pending') === 'pending')
    )
  } else if (validasiFilter.value === 'choice_approved') {
    list = list.filter(s => s.choice_status === 'approved')
  } else if (validasiFilter.value === 'grade_locked') {
    list = list.filter(s => s.grade_status === 'approved')
  }

  const q = validasiSearch.value.trim().toLowerCase()
  if (q) {
    list = list.filter(item => {
      const nama = (item.users?.nama || '').toLowerCase()
      const kelas = (item.users?.kelas || '').toLowerCase()
      const nisn = (item.users?.nisn || '').toLowerCase()
      const choicesText = (item.eligible_choices || [])
        .map(c => `${c.universities?.name || ''} ${c.majors?.name || ''} ${c.majors?.degree || ''}`)
        .join(' ')
        .toLowerCase()
      return nama.includes(q) || kelas.includes(q) || nisn.includes(q) || choicesText.includes(q)
    })
  }

  // Prioritaskan siswa yang sudah mengisi pilihan / nilai di bagian atas
  return list.sort((a, b) => {
    const aScore = ((a.eligible_choices || []).length > 0 ? 2 : 0) + ((a.eligible_grades || []).length > 0 ? 1 : 0)
    const bScore = ((b.eligible_choices || []).length > 0 ? 2 : 0) + ((b.eligible_grades || []).length > 0 ? 1 : 0)
    if (bScore !== aScore) return bScore - aScore
    return (a.users?.nama || '').localeCompare(b.users?.nama || '', 'id')
  })
})

function handleGlobalKeydown(e) {
  if (e.key === 'Escape' && isGradeDetailModalOpen.value) {
    isGradeDetailModalOpen.value = false
  }
}

// Map sertifikat prestasi per student_id (gabungan aktif + arsip)
const certificatesByStudent = computed(() => {
  const map = {}
  const seen = new Set()
  const all = [...(eligibleStore.allCertificates || []), ...(eligibleStore.archiveCertificates || [])]
  for (const cert of all) {
    if (!cert.student_id || (cert.id && seen.has(cert.id))) continue
    if (cert.id) seen.add(cert.id)
    if (!map[cert.student_id]) map[cert.student_id] = []
    map[cert.student_id].push(cert)
  }
  return map
})

const certModalStudent = ref(null)
function openCertModal(item) {
  certModalStudent.value = item
}
function closeCertModal() {
  certModalStudent.value = null
}

const kipModalStudent = ref(null)
function openKipModal(item) {
  kipModalStudent.value = item
}
function closeKipModal() {
  kipModalStudent.value = null
}

function getCertSummary(studentId) {
  const certs = certificatesByStudent.value[studentId] || []
  const total = certs.length
  const approved = certs.filter(c => c.status === 'approved').length
  const rejected = certs.filter(c => c.status === 'rejected').length
  const pending = total - approved - rejected
  return { total, approved, rejected, pending }
}

async function handleSetCertStatus(cert, newStatus) {
  if (!cert?.id) return
  updatingIds.value[`cert-${cert.id}`] = true
  const res = await eligibleStore.updateCertificateStatus(cert.id, newStatus)
  updatingIds.value[`cert-${cert.id}`] = false
  toast.value?.show(res.message, res.success ? 'success' : 'error')
}

onMounted(async () => {
  if (authStore.userRole !== 'admin') {
    router.replace('/')
    return
  }

  window.addEventListener('keydown', handleGlobalKeydown)

  await Promise.all([
    eligibleStore.fetchAdminEligibleList(),
    eligibleStore.fetchMasterSubjects(),
    eligibleStore.fetchUniversities(),
    eligibleStore.fetchAllCertificates()
  ])

  // Auto-sinkronisasi 23 mata pelajaran standar SMADA bila database masih memuat daftar mapel lama
  const hasLegacySubjects = eligibleStore.masterSubjects.some(s =>
    ['Pendidikan Agama dan Budi Pekerti', 'Matematika (Umum)', 'Antropologi', 'Bahasa Asing Lainnya (Jepang/Mandarin/Jerman)'].includes(s.name)
  ) || eligibleStore.masterSubjects.length === 0
  if (hasLegacySubjects) {
    eligibleStore.syncDefaultSubjects()
  }

  // Auto-sinkronisasi katalog PTN & Prodi Tracer Study (SNPMB) bila database Supabase masih kosong / belum lengkap
  if (!isSnpmbSynced.value && !isSyncingSnpmb.value) {
    runSyncSnpmb({ silent: true })
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
})

watch(activeTab, (tab) => {
  if (tab === 'sync') {
    eligibleStore.fetchSnpmbDbStats()
  }
})

// Helper tampilan inisial (bersihkan tanda baca seperti apostrof agar 'AZIZAH -> A, bukan ')
function getInitials(name) {
  const parts = String(name || 'S')
    .replace(/[^a-zA-Z\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'S'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function hasChoices(item) {
  return Array.isArray(item?.eligible_choices) && item.eligible_choices.length > 0
}

function hasGrades(item) {
  return Array.isArray(item?.eligible_grades) && item.eligible_grades.length > 0
}

function getChoiceStatusMeta(status) {
  if (status === 'approved') {
    return {
      label: 'Disetujui (ACC)',
      dot: 'bg-emerald-500',
      text: 'text-emerald-700 dark:text-emerald-400',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
    }
  }
  if (status === 'rejected') {
    return {
      label: 'Ditolak',
      dot: 'bg-rose-500',
      text: 'text-rose-700 dark:text-rose-400',
      badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
    }
  }
  return {
    label: 'Menunggu ACC',
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
    badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
  }
}

function getGradeStatusMeta(status) {
  if (status === 'approved') {
    return {
      label: 'Terkunci',
      fullLabel: 'Terkunci (ACC)',
      dot: 'bg-emerald-500',
      text: 'text-emerald-700 dark:text-emerald-400',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
    }
  }
  if (status === 'rejected') {
    return {
      label: 'Perlu Revisi',
      fullLabel: 'Perlu Revisi',
      dot: 'bg-rose-500',
      text: 'text-rose-700 dark:text-rose-400',
      badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
    }
  }
  return {
    label: 'Belum ACC',
    fullLabel: 'Terbuka (Belum ACC)',
    dot: 'bg-slate-400',
    text: 'text-slate-600 dark:text-slate-400',
    badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
  }
}

function formatAverage(val) {
  const num = Number(val)
  return isNaN(num) ? '0.00' : num.toFixed(2)
}

function computeSubjectAverage(g) {
  if (!g) return null
  const filled = [g.sem_1, g.sem_2, g.sem_3, g.sem_4, g.sem_5]
    .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
    .map(Number)
  if (filled.length === 0) return null
  return Number((filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(2))
}

function formatSemScore(val) {
  if (val === null || val === undefined || val === '' || isNaN(Number(val))) return '-'
  return String(Math.trunc(Number(val)))
}

function getModalSemesterAverage(grades, sNum) {
  if (!Array.isArray(grades) || grades.length === 0) return '-'
  const filled = grades
    .map(g => g[`sem_${sNum}`])
    .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
    .map(Number)
  if (filled.length === 0) return '-'
  return (filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(2)
}

function getStudentAverage(item) {
  const grades = item?.eligible_grades || []
  if (grades.length > 0) {
    const subjectAverages = grades
      .map(computeSubjectAverage)
      .filter(avg => avg !== null)
    if (subjectAverages.length > 0) {
      const sum = subjectAverages.reduce((acc, avg) => acc + avg, 0)
      return Number((sum / subjectAverages.length).toFixed(2))
    }
  }
  return Number(item?.overall_average) || 0
}

// Pencarian siswa aktif untuk di-add ke eligible (Live Search)
let searchDebounceTimer = null

watch(studentSearchQuery, (newVal) => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  const q = (newVal || '').trim()
  if (!q) {
    studentSearchResults.value = []
    hasSearched.value = false
    isSearchingStudents.value = false
    return
  }

  isSearchingStudents.value = true
  searchDebounceTimer = setTimeout(() => {
    handleSearchStudents()
  }, 220)
})

async function handleSearchStudents() {
  const q = studentSearchQuery.value.trim()
  if (!q || !isSupabaseConfigured || !supabase) {
    studentSearchResults.value = []
    hasSearched.value = false
    isSearchingStudents.value = false
    return
  }

  isSearchingStudents.value = true
  try {
    const { data } = await supabase
      .from('users')
      .select('id, nama, nis, nisn, kelas, angkatan')
      .eq('role', 'siswa')
      .or(`nama.ilike.%${q}%,nisn.ilike.%${q}%,nis.ilike.%${q}%`)
      .limit(10)

    const eligibleStudentIds = new Set(eligibleStore.allEligibleStudents.map(e => e.student_id))
    studentSearchResults.value = (data || []).map(s => ({
      ...s,
      isAlreadyEligible: eligibleStudentIds.has(s.id)
    }))
    hasSearched.value = true
  } catch (e) {
    console.warn('Error search students:', e)
  } finally {
    isSearchingStudents.value = false
  }
}

function clearStudentSearch() {
  studentSearchQuery.value = ''
  studentSearchResults.value = []
  hasSearched.value = false
}

async function handleAddEligible(student) {
  const confirmed = await confirmModal.value.open({
    title: 'Tambahkan Siswa Eligible',
    message: `Tambahkan "${student.nama}" ke daftar kuota Siswa Eligible SNBP?`,
    confirmText: 'Tambahkan Siswa',
    cancelText: 'Batal',
    type: 'primary'
  })
  if (!confirmed) return

  const res = await eligibleStore.addEligibleStudent(student.id)
  if (res.success) {
    toast.value.show(res.message, 'success')
    student.isAlreadyEligible = true
  } else {
    toast.value.show(res.message, 'error')
  }
}

async function handleRemoveEligible(item) {
  const name = item.users?.nama || 'Siswa'
  const confirmed = await confirmModal.value.open({
    title: 'Hapus Siswa Eligible',
    message: `Hapus "${name}" dari daftar Siswa Eligible? Seluruh data pilihan jurusan dan nilai rapor siswa ini akan ikut terhapus.`,
    confirmText: 'Ya, Hapus Siswa',
    cancelText: 'Batalkan',
    type: 'danger'
  })
  if (!confirmed) return

  const res = await eligibleStore.removeEligibleStudent(item.id)
  if (res.success) {
    toast.value.show(res.message, 'success')
  } else {
    toast.value.show(res.message, 'error')
  }
}

// ACC / Tolak / Batalkan ACC Pilihan Jurusan
async function handleSetChoiceStatus(item, status) {
  const name = item.users?.nama || 'Siswa'
  if (status === 'pending') {
    const confirmed = await confirmModal.value.open({
      title: 'Batalkan Status Pilihan',
      message: `Kembalikan status pilihan jurusan "${name}" ke Menunggu ACC? Siswa dapat mengubah kembali pilihan PTN dan prodi-nya.`,
      confirmText: 'Ya, Batalkan',
      cancelText: 'Batal',
      type: 'warning'
    })
    if (!confirmed) return
  } else if (status === 'rejected') {
    const confirmed = await confirmModal.value.open({
      title: 'Tolak Pilihan Jurusan',
      message: `Tandai pilihan jurusan "${name}" sebagai ditolak agar siswa memperbaiki pilihannya?`,
      confirmText: 'Ya, Tolak',
      cancelText: 'Batal',
      type: 'danger'
    })
    if (!confirmed) return
  }

  updatingIds.value[`choice-${item.id}`] = true
  const res = await eligibleStore.updateChoiceStatus(item.id, status)
  updatingIds.value[`choice-${item.id}`] = false
  toast.value.show(res.message, res.success ? 'success' : 'error')
}

// ACC & Kunci / Buka Kunci / Minta Revisi Nilai Rapor
async function handleSetGradeStatus(item, status) {
  const name = item.users?.nama || 'Siswa'

  if (status === 'pending') {
    const confirmed = await confirmModal.value.open({
      title: 'Batalkan Kunci Nilai Rapor',
      message: `Buka kunci nilai rapor milik "${name}"? Setelah kunci dibatalkan, siswa dapat mengedit dan menyimpan ulang nilai rapornya.`,
      confirmText: 'Ya, Buka Kunci',
      cancelText: 'Batal',
      type: 'warning'
    })
    if (!confirmed) return
  } else if (status === 'approved') {
    const confirmed = await confirmModal.value.open({
      title: 'ACC & Kunci Nilai Rapor',
      message: `Setujui dan kunci nilai rapor milik "${name}"? Siswa tidak akan dapat mengubah nilai selama status terkunci.`,
      confirmText: 'Ya, Kunci Nilai',
      cancelText: 'Batal',
      type: 'success'
    })
    if (!confirmed) return
  } else if (status === 'rejected') {
    const confirmed = await confirmModal.value.open({
      title: 'Minta Perbaikan Nilai',
      message: `Tandai nilai rapor "${name}" perlu diperbaiki? Tabel nilai tetap terbuka agar siswa dapat merevisinya.`,
      confirmText: 'Minta Perbaikan',
      cancelText: 'Batal',
      type: 'danger'
    })
    if (!confirmed) return
  }

  updatingIds.value[`grade-${item.id}`] = true
  const res = await eligibleStore.updateGradeStatus(item.id, status)
  updatingIds.value[`grade-${item.id}`] = false
  toast.value.show(res.message, res.success ? 'success' : 'error')
}

function openGradeDetail(item) {
  selectedEligibleId.value = item.id
  isGradeDetailModalOpen.value = true
}

// CRUD Master Mata Pelajaran
function startEditSubject(s) {
  subjectForm.value = { id: s.id, name: s.name, category: s.category }
  isEditingSubject.value = true
}

function resetSubjectForm() {
  subjectForm.value = { id: null, name: '', category: 'Wajib' }
  isEditingSubject.value = false
  subjectFeedback.value = { type: '', text: '' }
}

async function handleSaveSubject() {
  subjectFeedback.value = { type: '', text: '' }
  if (!subjectForm.value.name.trim()) {
    subjectFeedback.value = { type: 'error', text: 'Nama mata pelajaran wajib diisi!' }
    return
  }

  const res = await eligibleStore.saveSubject(subjectForm.value)
  if (res.success) {
    toast.value.show(res.message, 'success')
    subjectFeedback.value = { type: 'success', text: res.message }
    resetSubjectForm()
  } else {
    toast.value.show(res.message, 'error')
    subjectFeedback.value = { type: 'error', text: res.message }
  }
}

async function handleDeleteSubject(s) {
  const confirmed = await confirmModal.value.open({
    title: 'Hapus Mata Pelajaran',
    message: `Hapus mata pelajaran "${s.name}" dari kurikulum rapor? Tindakan ini tidak dapat dibatalkan.`,
    confirmText: 'Ya, Hapus Mapel',
    cancelText: 'Batal',
    type: 'danger'
  })
  if (!confirmed) return

  const res = await eligibleStore.deleteSubject(s.id)
  toast.value.show(res.message, res.success ? 'success' : 'error')
}

async function handleResetDefaultSubjects() {
  const confirmed = await confirmModal.value.open({
    title: 'Sinkronkan 23 Mapel Standar SMADA',
    message: 'Perbarui daftar master mata pelajaran ke 23 mata pelajaran resmi SMA Negeri 2 Ngawi? Nilai rapor siswa pada mapel yang sama akan tetap aman.',
    confirmText: 'Ya, Perbarui Mapel',
    cancelText: 'Batal',
    type: 'info'
  })
  if (!confirmed) return

  const res = await eligibleStore.syncDefaultSubjects()
  toast.value.show(res.message, res.success ? 'success' : 'error')
}

// Sync SNPMB (katalog resmi SNPMB yang sama persis dengan Tracer Study)
async function runSyncSnpmb({ silent = false } = {}) {
  if (isSyncingSnpmb.value) return
  isSyncingSnpmb.value = true
  if (!silent) syncFeedback.value = { type: '', text: '' }
  syncProgressText.value = 'Mempersiapkan data PTN & Program Studi SNPMB...'

  try {
    const res = await eligibleStore.syncSnpmbToDatabase((progressMsg) => {
      syncProgressText.value = progressMsg
    })
    if (res.success) {
      syncFeedback.value = { type: 'success', text: res.message }
      if (toast.value) toast.value.show(res.message, 'success')
    } else {
      syncFeedback.value = { type: 'error', text: res.message }
      if (!silent && toast.value) toast.value.show(res.message, 'error')
    }
  } catch (err) {
    syncFeedback.value = { type: 'error', text: 'Gagal sinkronisasi data: ' + err.message }
    if (!silent && toast.value) toast.value.show('Gagal sinkronisasi data SNPMB', 'error')
  } finally {
    isSyncingSnpmb.value = false
    syncProgressText.value = ''
  }
}

async function handleSyncSnpmb() {
  const confirmed = await confirmModal.value.open({
    title: 'Sinkronisasi Data PTN & Prodi SNPMB',
    message: `Sinkronkan seluruh ${eligibleStore.snpmbDbStats.localUniversitiesCount} Perguruan Tinggi Negeri dan ${eligibleStore.snpmbDbStats.localMajorsCount} Program Studi (data yang sama dengan Tracer Study) ke database Supabase?`,
    confirmText: 'Mulai Sinkronisasi',
    cancelText: 'Batal',
    type: 'info'
  })
  if (!confirmed) return

  await runSyncSnpmb({ silent: false })
}

// Ekspor seluruh data Siswa Eligible ke format Excel (.xlsx)
const isExportingExcel = ref(false)

async function handleExportExcel() {
  if (isExportingExcel.value) return
  if (eligibleStore.allEligibleStudents.length === 0) {
    toast.value?.show('Belum ada data siswa eligible untuk diekspor.', 'warning')
    return
  }

  isExportingExcel.value = true
  try {
    const res = await eligibleStore.exportEligibleExcel()
    if (res.success) {
      toast.value?.show(res.message, 'success')
    } else {
      toast.value?.show(res.message, 'error')
    }
  } catch (err) {
    toast.value?.show('Gagal mengekspor data: ' + (err?.message || 'Error tidak diketahui'), 'error')
  } finally {
    isExportingExcel.value = false
  }
}

// Daftar kelas unik yang memiliki anggota sesuai status kepesertaan (diurutkan natural)
const rankingAvailableClasses = computed(() => {
  const set = new Set()
  eligibleStore.allEligibleStudents.forEach(s => {
    if (rankingStatusFilter.value === 'active' && s.is_withdrawn) return
    if (rankingStatusFilter.value === 'withdrawn' && !s.is_withdrawn) return
    const k = String(s.users?.kelas || '').trim()
    if (k && k !== '-') set.add(k)
  })
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }))
})

watch(rankingAvailableClasses, (classes) => {
  if (rankingClassFilter.value !== 'ALL' && !classes.includes(rankingClassFilter.value)) {
    rankingClassFilter.value = 'ALL'
  }
})

// Daftar PTN unik yang dipilih siswa eligible beserta jumlah peminatnya
const rankingAvailableCampuses = computed(() => {
  const map = new Map()
  eligibleStore.allEligibleStudents.forEach(s => {
    const seenForStudent = new Set()
    ;(s.eligible_choices || []).forEach(c => {
      const id = String(c.university_id || '')
      const name = c.universities?.name
      if (!id || !name || seenForStudent.has(id)) return
      seenForStudent.add(id)
      const prev = map.get(id)
      map.set(id, { id, name, count: (prev?.count || 0) + 1 })
    })
  })
  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id'))
})

// Peta deteksi bentrok lintas pilihan (PTN + Prodi yang dipilih oleh >= 2 siswa eligible)
const choiceClashMap = computed(() => {
  const counts = new Map()
  eligibleStore.allEligibleStudents.forEach(s => {
    const seen = new Set()
    ;(s.eligible_choices || []).forEach(c => {
      const key = `${c.university_id}::${c.major_id}`
      if (!seen.has(key)) {
        seen.add(key)
        counts.set(key, (counts.get(key) || 0) + 1)
      }
    })
  })
  return counts
})

function getChoiceClashCount(choice) {
  return choiceClashMap.value.get(`${choice.university_id}::${choice.major_id}`) || 0
}

const selectedRankingSubjectObj = computed(() => {
  if (rankingSubjectFilter.value === 'ALL') return null
  return eligibleStore.masterSubjects.find(s => String(s.id) === String(rankingSubjectFilter.value)) || null
})

const hasActiveRankingFilters = computed(() => {
  return (
    rankingSearch.value.trim() !== '' ||
    rankingClassFilter.value !== 'ALL' ||
    rankingCampusFilter.value !== 'ALL' ||
    rankingSubjectFilter.value !== 'ALL' ||
    rankingStatusFilter.value !== 'ALL' ||
    rankingSortBy.value !== 'score_desc'
  )
})

function resetRankingFilters() {
  rankingSearch.value = ''
  rankingClassFilter.value = 'ALL'
  rankingCampusFilter.value = 'ALL'
  rankingSubjectFilter.value = 'ALL'
  rankingStatusFilter.value = 'ALL'
  rankingSortBy.value = 'score_desc'
}

// Kalkulasi Auto-Ranking dinamis berdasarkan filter kelas, PTN, mata pelajaran, dan kriteria urut
const filteredRankingList = computed(() => {
  const subjectId = rankingSubjectFilter.value
  const isSubjectMode = subjectId !== 'ALL'

  let list = eligibleStore.allEligibleStudents.map(item => {
    const grades = item.eligible_grades || []
    const overallAvg = getStudentAverage(item)
    const subjectGrade = isSubjectMode
      ? grades.find(g => String(g.subject_id) === String(subjectId)) || null
      : null

    const hasActiveScore = isSubjectMode
      ? Boolean(subjectGrade)
      : (grades.length > 0 || overallAvg > 0)

    const activeScore = isSubjectMode
      ? (subjectGrade ? (computeSubjectAverage(subjectGrade) ?? 0) : 0)
      : overallAvg

    const p1 = (item.eligible_choices || []).find(c => c.priority === 1) || (item.eligible_choices || [])[0] || null

    return {
      ...item,
      overallAverageCalc: overallAvg,
      subjectGrade,
      activeScore,
      hasActiveScore,
      filteredGradesCount: grades.length,
      primaryCampusName: p1?.universities?.name || ''
    }
  })

  // Filter Status Kepesertaan (Aktif / Mengundurkan Diri)
  if (rankingStatusFilter.value === 'active') {
    list = list.filter(item => !item.is_withdrawn)
  } else if (rankingStatusFilter.value === 'withdrawn') {
    list = list.filter(item => Boolean(item.is_withdrawn))
  }

  // Filter Kelas
  if (rankingClassFilter.value !== 'ALL') {
    list = list.filter(item => String(item.users?.kelas || '').trim() === rankingClassFilter.value)
  }

  // Filter Kampus / PTN
  if (rankingCampusFilter.value === 'NONE') {
    list = list.filter(item => !hasChoices(item))
  } else if (rankingCampusFilter.value !== 'ALL') {
    list = list.filter(item =>
      (item.eligible_choices || []).some(c => String(c.university_id) === String(rankingCampusFilter.value))
    )
  }

  // Filter Pencarian Cepat
  const q = rankingSearch.value.trim().toLowerCase()
  if (q) {
    list = list.filter(item => {
      const nama = (item.users?.nama || '').toLowerCase()
      const kelas = (item.users?.kelas || '').toLowerCase()
      const nisn = (item.users?.nisn || '').toLowerCase()
      const choicesText = (item.eligible_choices || [])
        .map(c => `${c.universities?.name || ''} ${c.majors?.name || ''} ${c.majors?.degree || ''}`)
        .join(' ')
        .toLowerCase()
      return nama.includes(q) || kelas.includes(q) || nisn.includes(q) || choicesText.includes(q)
    })
  }

  // Pengurutan
  const sortMode = rankingSortBy.value
  return list.sort((a, b) => {
    if (sortMode === 'score_desc') {
      if (a.hasActiveScore !== b.hasActiveScore) return a.hasActiveScore ? -1 : 1
      if (b.activeScore !== a.activeScore) return b.activeScore - a.activeScore
      return b.overallAverageCalc - a.overallAverageCalc || (a.users?.nama || '').localeCompare(b.users?.nama || '', 'id')
    }
    if (sortMode === 'score_asc') {
      if (a.hasActiveScore !== b.hasActiveScore) return a.hasActiveScore ? -1 : 1
      if (a.activeScore !== b.activeScore) return a.activeScore - b.activeScore
      return (a.users?.nama || '').localeCompare(b.users?.nama || '', 'id')
    }
    if (sortMode === 'class_asc') {
      const clsCmp = String(a.users?.kelas || 'ZZZ').localeCompare(String(b.users?.kelas || 'ZZZ'), 'id', { numeric: true })
      if (clsCmp !== 0) return clsCmp
      return b.activeScore - a.activeScore || (a.users?.nama || '').localeCompare(b.users?.nama || '', 'id')
    }
    if (sortMode === 'campus_asc') {
      const hasA = Boolean(a.primaryCampusName)
      const hasB = Boolean(b.primaryCampusName)
      if (hasA !== hasB) return hasA ? -1 : 1
      const cCmp = a.primaryCampusName.localeCompare(b.primaryCampusName, 'id')
      if (cCmp !== 0) return cCmp
      return b.activeScore - a.activeScore
    }
    if (sortMode === 'name_asc') {
      return (a.users?.nama || '').localeCompare(b.users?.nama || '', 'id')
    }
    return 0
  })
})
</script>

<template>
  <div class="min-h-screen w-full max-w-full overflow-x-clip bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans flex flex-col">
    <!-- Navbar Global di Paling Atas Modul Eligible -->
    <PublicNavbar />

    <!-- SIDEBAR KHUSUS MODUL ELIGIBLE -->
    <EligibleSidebar v-model:activeTab="activeTab" />

    <!-- KONTEN UTAMA DENGAN OFFSET SIDEBAR -->
    <div class="flex-1 flex flex-col min-w-0 w-full max-w-full overflow-x-clip lg:pl-64 xl:pl-72 pb-16">
      
      <!-- TOP BAR RINGKAS MODUL -->
      <div class="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 w-full max-w-full">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-purple-700 dark:text-purple-400">
              Modul SNBP &bull; TA {{ eligibleStore.currentAcademicYear }}
            </span>
          </div>
          <h1 class="font-display font-extrabold text-xl sm:text-2xl text-slate-900 dark:text-white tracking-tight mt-0.5">
            Kelola Siswa Eligible SNBP
          </h1>
        </div>

        <div class="flex items-center gap-2 sm:gap-2.5">
          <span
            v-if="isSyncingSnpmb"
            class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-50 text-[#0369A1] dark:bg-sky-950 dark:text-sky-300 border border-sky-200 dark:border-sky-800 inline-flex items-center gap-2"
          >
            <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
            <span class="hidden sm:inline">Sinkronisasi SNPMB...</span>
          </span>
          <span class="px-3.5 py-1.5 rounded-xl font-mono text-xs font-semibold bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800 tabular-nums">
            {{ eligibleStore.allEligibleStudents.length }} Siswa Eligible
          </span>

          <!-- Tombol Export Data Lengkap ke Excel (.xlsx) -->
          <button
            type="button"
            @click="handleExportExcel"
            :disabled="isExportingExcel || eligibleStore.allEligibleStudents.length === 0"
            class="px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white transition-all shadow-sm hover:shadow flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title="Ekspor seluruh data siswa eligible (pilihan jurusan, tabel nilai, dan prestasi) ke file Excel (.xlsx)"
          >
            <i v-if="isExportingExcel" class="fa-solid fa-spinner fa-spin text-xs sm:text-sm" aria-hidden="true"></i>
            <i v-else class="fa-solid fa-file-excel text-emerald-100 text-xs sm:text-sm" aria-hidden="true"></i>
            <span class="hidden sm:inline">Export Excel</span>
            <span class="sm:hidden">Excel</span>
          </button>
        </div>
      </div>

      <main class="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 space-y-6">
      
      <!-- TAB 1: DAFTAR SISWA & PENCARIAN ADD -->
      <section v-if="activeTab === 'siswa'" class="space-y-6">
        
        <!-- PENCARIAN SISWA UNTUK ADD ELIGIBLE -->
        <div class="p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div class="border-b border-slate-100 dark:border-slate-800 pb-3.5">
            <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Tambahkan Siswa ke Kuota Eligible
            </h2>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Cari nama siswa aktif, NISN, atau NIS dari database sekolah, lalu klik tombol "Add Eligible".
            </p>
          </div>

          <div class="flex items-center gap-2.5">
            <div class="relative flex-1">
              <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm" aria-hidden="true"></i>
              <input
                type="text"
                v-model="studentSearchQuery"
                @keyup.enter="handleSearchStudents"
                placeholder="Ketik nama siswa, NISN, atau NIS untuk mencari otomatis..."
                class="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-sm sm:text-base text-slate-900 dark:text-white focus:outline-none focus:border-[#0284C7] focus:ring-4 focus:ring-sky-600/15"
              />

              <div class="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
                <i v-if="isSearchingStudents" class="fa-solid fa-spinner fa-spin text-[#0284C7] text-sm" aria-hidden="true"></i>
                <button
                  v-else-if="studentSearchQuery"
                  type="button"
                  @click="clearStudentSearch"
                  class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-md cursor-pointer"
                  aria-label="Hapus kata pencarian"
                >
                  <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
                </button>
              </div>
            </div>
            <button
              type="button"
              @click="handleSearchStudents"
              :disabled="isSearchingStudents || !studentSearchQuery.trim()"
              class="px-5 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <i v-if="isSearchingStudents" class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
              <span v-else>Cari</span>
            </button>
          </div>

          <!-- HASIL PENCARIAN OTOMATIS -->
          <div v-if="studentSearchResults.length > 0" class="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
            <div
              v-for="s in studentSearchResults"
              :key="s.id"
              class="px-4 py-3.5 flex items-center justify-between gap-3 bg-white dark:bg-slate-900 hover:bg-sky-50/40 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div class="flex items-center gap-3.5 min-w-0">
                <div class="w-10 h-10 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 font-bold text-sm flex items-center justify-center shrink-0 border border-sky-200/80 dark:border-slate-700">
                  {{ getInitials(s.nama) }}
                </div>
                <div class="min-w-0">
                  <span class="font-semibold text-sm sm:text-base text-slate-900 dark:text-white block truncate">{{ s.nama }}</span>
                  <div class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                    <span>Kelas {{ s.kelas || '-' }}</span>
                    <span>&bull;</span>
                    <span class="font-mono">NISN: {{ s.nisn || '-' }}</span>
                    <span>&bull;</span>
                    <span class="font-mono">NIS: {{ s.nis || '-' }}</span>
                  </div>
                </div>
              </div>

              <div class="shrink-0">
                <button
                  v-if="!s.isAlreadyEligible"
                  type="button"
                  @click="handleAddEligible(s)"
                  class="px-4 py-2 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-sm font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <i class="fa-solid fa-plus" aria-hidden="true"></i>
                  <span>Add Eligible</span>
                </button>
                <span v-else class="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Sudah terdaftar
                </span>
              </div>
            </div>
          </div>

          <div
            v-else-if="hasSearched && !isSearchingStudents && studentSearchQuery.trim()"
            class="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-300 text-sm flex items-center gap-2"
          >
            <i class="fa-solid fa-circle-info text-amber-600" aria-hidden="true"></i>
            <span>Tidak ditemukan siswa aktif dengan nama atau NISN "<strong>{{ studentSearchQuery }}</strong>".</span>
          </div>
        </div>

        <!-- TABEL SELURUH SISWA ELIGIBLE SAAT INI -->
        <div class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div class="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Daftar Siswa Eligible Aktif
              </h2>
              <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Siswa dalam daftar ini memiliki akses ke menu pemilihan PTN dan pengisian nilai rapor SNBP.
              </p>
            </div>
            <span class="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums self-start sm:self-center">
              {{ eligibleStore.allEligibleStudents.length }} terdaftar
            </span>
          </div>

          <div v-if="eligibleStore.isLoading && eligibleStore.allEligibleStudents.length === 0" class="p-10 text-center text-sm text-slate-500">
            <i class="fa-solid fa-spinner fa-spin mr-2 text-[#0284C7]" aria-hidden="true"></i>
            Memuat daftar siswa eligible...
          </div>

          <div v-else-if="eligibleStore.allEligibleStudents.length === 0" class="p-10 text-center space-y-1.5">
            <p class="text-base font-semibold text-slate-700 dark:text-slate-300">Belum ada siswa eligible terdaftar</p>
            <p class="text-sm text-slate-500 dark:text-slate-400">Gunakan kolom pencarian di atas untuk menambahkan siswa ke kuota SNBP.</p>
          </div>

          <template v-else>
            <!-- Mobile & Tablet Bento Cards -->
            <div class="md:hidden p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <article
                v-for="item in eligibleStore.allEligibleStudents"
                :key="'m-elg-' + item.id"
                class="p-4 rounded-2xl border flex flex-col justify-between gap-3"
                :class="item.is_withdrawn
                  ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900'
                  : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'"
              >
                <div class="space-y-2.5">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <img
                        v-if="item.users?.foto_url"
                        :src="item.users.foto_url"
                        :alt="item.users?.nama"
                        width="36"
                        height="36"
                        class="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        onerror="this.style.display='none'"
                      />
                      <div
                        v-else
                        class="w-9 h-9 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 border border-sky-200/80 dark:border-slate-700 font-bold text-xs flex items-center justify-center shrink-0"
                      >
                        {{ getInitials(item.users?.nama) }}
                      </div>
                      <div class="min-w-0">
                        <h3 class="font-display font-bold text-sm text-slate-900 dark:text-white truncate">{{ item.users?.nama }}</h3>
                        <p class="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {{ item.users?.kelas || '-' }} · {{ item.users?.nisn || '-' }}
                        </p>
                      </div>
                    </div>
                    <span class="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 tabular-nums shrink-0 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      {{ hasGrades(item) || Number(item.overall_average) > 0 ? formatAverage(getStudentAverage(item)) : '-' }}
                    </span>
                  </div>

                  <div class="flex flex-wrap gap-1.5 text-[11px]">
                    <span
                      v-if="item.is_withdrawn"
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300"
                    >
                      Mundur SNBP
                    </span>
                    <span
                      v-else-if="item.snbp_result === 'passed'"
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300"
                    >
                      Lolos Pil {{ item.snbp_passed_choice || 1 }}
                    </span>
                    <span class="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-medium" :class="hasChoices(item) ? getChoiceStatusMeta(item.choice_status).text : 'text-slate-400'">
                      Pilihan: {{ hasChoices(item) ? getChoiceStatusMeta(item.choice_status).label : 'Belum' }}
                    </span>
                    <span class="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-medium" :class="hasGrades(item) || item.grade_status === 'approved' ? getGradeStatusMeta(item.grade_status).text : 'text-slate-400'">
                      Nilai: {{ hasGrades(item) || item.grade_status === 'approved' ? getGradeStatusMeta(item.grade_status).label : 'Belum' }}
                    </span>
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                  <button
                    v-if="!item.is_withdrawn"
                    type="button"
                    @click="openSnbpModal(item)"
                    class="flex-1 px-2.5 py-1.5 rounded-lg text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold cursor-pointer"
                  >
                    Hasil SNBP
                  </button>
                  <button
                    v-if="!item.is_withdrawn"
                    type="button"
                    @click="openWithdrawModal(item)"
                    class="px-2.5 py-1.5 rounded-lg text-rose-700 dark:text-rose-300 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold cursor-pointer"
                  >
                    Mundur
                  </button>
                  <button
                    v-else
                    type="button"
                    @click="cancelWithdrawal(item)"
                    class="flex-1 px-2.5 py-1.5 rounded-lg text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold cursor-pointer"
                  >
                    Aktifkan
                  </button>
                  <button
                    type="button"
                    @click="handleRemoveEligible(item)"
                    class="px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-semibold cursor-pointer"
                    aria-label="Hapus siswa eligible"
                  >
                    <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                  </button>
                </div>
              </article>
            </div>

            <!-- Desktop Table -->
            <div class="hidden md:block overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="bg-slate-50/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-mono font-semibold text-[11px] uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th class="px-6 py-4">Nama Siswa</th>
                  <th class="px-4 py-4">Kelas / NISN</th>
                  <th class="px-4 py-4">Status Pilihan</th>
                  <th class="px-4 py-4">Status Nilai</th>
                  <th class="px-4 py-4 text-right">Rata-Rata</th>
                  <th class="px-6 py-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                <tr
                  v-for="item in eligibleStore.allEligibleStudents"
                  :key="item.id"
                  :class="item.is_withdrawn
                    ? 'bg-rose-50/80 dark:bg-rose-950/25 hover:bg-rose-100/75 dark:hover:bg-rose-950/40 transition-colors'
                    : 'hover:bg-sky-50/35 dark:hover:bg-slate-800/40 transition-colors'"
                >
                  <td class="px-6 py-4">
                    <div class="flex items-center gap-3.5">
                      <img
                        v-if="item.users?.foto_url"
                        :src="item.users.foto_url"
                        :alt="item.users?.nama"
                        width="40"
                        height="40"
                        class="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        onerror="this.style.display='none'"
                      />
                      <div
                        v-else
                        class="w-10 h-10 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 border border-sky-200/80 dark:border-slate-700 font-bold text-sm flex items-center justify-center shrink-0"
                      >
                        {{ getInitials(item.users?.nama) }}
                      </div>
                      <div class="min-w-0">
                        <span class="font-semibold text-base text-slate-900 dark:text-white block">{{ item.users?.nama }}</span>
                        <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span
                            v-if="item.is_withdrawn"
                            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                          >
                            <i class="fa-solid fa-user-xmark text-[10px]" aria-hidden="true"></i>
                            Mengundurkan Diri
                          </span>
                          <span
                            v-else-if="item.snbp_result === 'passed'"
                            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                          >
                            <i class="fa-solid fa-trophy text-[10px]" aria-hidden="true"></i>
                            Lolos Pilihan {{ item.snbp_passed_choice || 1 }}
                          </span>
                          <span
                            v-else-if="item.snbp_result === 'failed'"
                            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
                          >
                            Tidak Lolos SNBP
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td class="px-4 py-4 text-sm text-slate-600 dark:text-slate-300">
                    <div>Kelas {{ item.users?.kelas || '-' }}</div>
                    <div class="font-mono text-xs text-slate-400">NISN: {{ item.users?.nisn || '-' }}</div>
                  </td>
                  <td class="px-4 py-4 text-sm">
                    <span class="inline-flex items-center gap-2 font-medium" :class="hasChoices(item) ? getChoiceStatusMeta(item.choice_status).text : 'text-slate-400'">
                      <span class="w-2 h-2 rounded-full" :class="hasChoices(item) ? getChoiceStatusMeta(item.choice_status).dot : 'bg-slate-300 dark:bg-slate-600'" aria-hidden="true"></span>
                      <span>{{ hasChoices(item) ? getChoiceStatusMeta(item.choice_status).label : 'Belum memilih' }}</span>
                    </span>
                  </td>
                  <td class="px-4 py-4 text-sm">
                    <span class="inline-flex items-center gap-2 font-medium" :class="hasGrades(item) || item.grade_status === 'approved' ? getGradeStatusMeta(item.grade_status).text : 'text-slate-400'">
                      <span class="w-2 h-2 rounded-full" :class="hasGrades(item) || item.grade_status === 'approved' ? getGradeStatusMeta(item.grade_status).dot : 'bg-slate-300 dark:bg-slate-600'" aria-hidden="true"></span>
                      <span>{{ hasGrades(item) || item.grade_status === 'approved' ? getGradeStatusMeta(item.grade_status).label : 'Belum diisi' }}</span>
                    </span>
                  </td>
                  <td class="px-4 py-4 text-right font-mono font-bold text-base text-slate-800 dark:text-slate-200 tabular-nums">
                    {{ hasGrades(item) || Number(item.overall_average) > 0 ? formatAverage(getStudentAverage(item)) : '-' }}
                  </td>
                  <td class="px-6 py-4 text-right">
                    <div class="inline-flex items-center justify-end gap-1.5 flex-wrap">
                      <button
                        v-if="!item.is_withdrawn"
                        type="button"
                        @click="openSnbpModal(item)"
                        class="px-3 py-2 rounded-xl text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 border border-emerald-200/80 dark:border-emerald-800 text-xs font-semibold transition-colors cursor-pointer"
                        title="Tandai hasil seleksi SNBP (Lolos / Tidak Lolos)"
                      >
                        <i class="fa-solid fa-trophy mr-1" aria-hidden="true"></i>
                        <span>Hasil SNBP</span>
                      </button>
                      <button
                        v-if="!item.is_withdrawn"
                        type="button"
                        @click="openWithdrawModal(item)"
                        class="px-3 py-2 rounded-xl text-rose-700 dark:text-rose-300 bg-rose-50/80 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 border border-rose-200/80 dark:border-rose-800 text-xs font-semibold transition-colors cursor-pointer"
                        title="Tandai siswa mengundurkan diri dari SNBP"
                      >
                        <i class="fa-solid fa-user-xmark mr-1" aria-hidden="true"></i>
                        <span>Mundur</span>
                      </button>
                      <button
                        v-else
                        type="button"
                        @click="cancelWithdrawal(item)"
                        class="px-3 py-2 rounded-xl text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 border border-emerald-200/80 dark:border-emerald-800 text-xs font-semibold transition-colors cursor-pointer"
                        title="Batalkan status mengundurkan diri"
                      >
                        <i class="fa-solid fa-rotate-left mr-1" aria-hidden="true"></i>
                        <span>Aktifkan</span>
                      </button>
                      <button
                        type="button"
                        @click="handleRemoveEligible(item)"
                        class="px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                        title="Keluarkan dari daftar eligible"
                      >
                        <i class="fa-solid fa-trash-can mr-1" aria-hidden="true"></i>
                        <span>Hapus</span>
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          </template>
        </div>

      </section>

      <!-- TAB 2: VALIDASI / ACC GANDA (PILIHAN & NILAI) -->
      <section v-if="activeTab === 'validasi'" class="space-y-5">

        <!-- TOOLBAR PENCARIAN, FILTER & PILIHAN TAMPILAN (KARTU / TABEL) -->
        <div class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div class="px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 class="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Verifikasi Pilihan Jurusan &amp; Kunci Nilai Rapor
              </h2>
              <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Periksa pilihan PTN, prodi, dan nilai rapor siswa. Guru BK dapat mengunci atau membuka kunci nilai kapan saja.
              </p>
            </div>

            <div class="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
              <button
                type="button"
                @click="handleExportExcel"
                :disabled="isExportingExcel || eligibleStore.allEligibleStudents.length === 0"
                class="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                title="Ekspor seluruh data siswa eligible (pilihan jurusan, tabel nilai, dan prestasi) ke file Excel (.xlsx)"
              >
                <i v-if="isExportingExcel" class="fa-solid fa-spinner fa-spin text-xs" aria-hidden="true"></i>
                <i v-else class="fa-solid fa-file-excel text-xs text-emerald-600 dark:text-emerald-400" aria-hidden="true"></i>
                <span>Export Excel</span>
              </button>

              <!-- Switch Tampilan Kartu / Tabel (seperti DataAlumniView) -->
              <div class="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                type="button"
                @click="validasiViewMode = 'cards'"
                class="px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                :class="validasiViewMode === 'cards'
                  ? 'bg-white dark:bg-slate-900 text-[#0369A1] dark:text-sky-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
              >
                <i class="fa-solid fa-table-cells-large text-xs" aria-hidden="true"></i>
                <span>Kartu</span>
              </button>
              <button
                type="button"
                @click="validasiViewMode = 'table'"
                class="px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                :class="validasiViewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-[#0369A1] dark:text-sky-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
              >
                <i class="fa-solid fa-list text-xs" aria-hidden="true"></i>
                <span>Tabel</span>
              </button>
            </div>
          </div>
        </div>

          <!-- Baris Pencarian -->
          <div class="px-5 sm:px-6 py-3.5 bg-sky-50/35 dark:bg-slate-900/60 border-b border-sky-100/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="relative w-full sm:max-w-lg">
              <label for="validasi-search" class="sr-only">Cari siswa eligible</label>
              <i class="fa-solid fa-magnifying-glass text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 text-sm" aria-hidden="true"></i>
              <input
                id="validasi-search"
                type="text"
                v-model="validasiSearch"
                placeholder="Cari nama siswa, kelas, PTN, atau program studi..."
                class="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7] focus:ring-4 focus:ring-sky-600/15"
              />
              <button
                v-if="validasiSearch"
                type="button"
                @click="validasiSearch = ''"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                aria-label="Bersihkan pencarian"
              >
                <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
              </button>
            </div>

            <div class="text-sm text-slate-500 dark:text-slate-400 shrink-0">
              Menampilkan <strong class="text-slate-900 dark:text-white font-semibold">{{ filteredValidasiList.length }}</strong> dari {{ eligibleStore.allEligibleStudents.length }} siswa
            </div>
          </div>

          <!-- Baris Filter Tabs dengan Angka Riil -->
          <div class="px-5 sm:px-6 py-3.5 overflow-x-auto flex items-center gap-2 scrollbar-none">
            <button
              v-for="tab in validasiFilterTabs"
              :key="tab.key"
              type="button"
              @click="validasiFilter = tab.key"
              class="px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-2 shrink-0 border cursor-pointer"
              :class="validasiFilter === tab.key
                ? 'bg-[#0369A1] text-white border-[#0369A1] font-semibold'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-sky-50/70 dark:hover:bg-slate-800'"
            >
              <span>{{ tab.label }}</span>
              <span
                class="px-2 py-0.5 rounded-md text-xs font-bold tabular-nums"
                :class="validasiFilter === tab.key
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'"
              >
                {{ tab.count }}
              </span>
            </button>
          </div>
        </div>

        <!-- STATE LOADING -->
        <div
          v-if="eligibleStore.isLoading && eligibleStore.allEligibleStudents.length === 0"
          class="p-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-base text-slate-500"
        >
          <i class="fa-solid fa-spinner fa-spin mr-2 text-[#0284C7]" aria-hidden="true"></i>
          Memuat data validasi siswa eligible...
        </div>

        <!-- STATE KOSONG / FILTER NIHIL -->
        <div
          v-else-if="filteredValidasiList.length === 0"
          class="p-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3"
        >
          <p class="text-base font-semibold text-slate-700 dark:text-slate-300">
            {{ eligibleStore.allEligibleStudents.length === 0 ? 'Belum ada siswa eligible terdaftar.' : 'Tidak ada siswa pada kategori filter ini.' }}
          </p>
          <button
            v-if="validasiSearch || validasiFilter !== 'all'"
            type="button"
            @click="validasiSearch = ''; validasiFilter = 'all'"
            class="px-4 py-2 rounded-xl bg-sky-50 hover:bg-[#0369A1] text-[#0369A1] hover:text-white border border-sky-200 text-sm font-semibold transition-colors cursor-pointer"
          >
            Reset Filter
          </button>
        </div>

        <!-- MODE 1 (DEFAULT): GRID KARTU VERIFIKASI YANG LEGA & MUDAH DIBACA -->
        <div
          v-else-if="validasiViewMode === 'cards'"
          class="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5"
        >
          <article
            v-for="item in filteredValidasiList"
            :key="item.id"
            class="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border shadow-[var(--shadow-sm)] flex flex-col justify-between gap-4 transition-colors"
            :class="hasChoices(item) || hasGrades(item)
              ? 'border-sky-200/90 dark:border-sky-900/70'
              : 'border-slate-200 dark:border-slate-800'"
          >
            <!-- HEADER KARTU: IDENTITAS SISWA -->
            <div class="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <div class="flex items-center gap-3.5 min-w-0">
                <img
                  v-if="item.users?.foto_url"
                  :src="item.users.foto_url"
                  :alt="item.users?.nama"
                  width="48"
                  height="48"
                  class="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  onerror="this.style.display='none'"
                />
                <div
                  v-else
                  class="w-12 h-12 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 border border-sky-200/80 dark:border-slate-700 font-bold text-base flex items-center justify-center shrink-0"
                >
                  {{ getInitials(item.users?.nama) }}
                </div>

                <div class="min-w-0">
                  <h3 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug truncate">
                    {{ item.users?.nama }}
                  </h3>
                  <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Kelas <strong class="font-semibold text-slate-700 dark:text-slate-300">{{ item.users?.kelas || '-' }}</strong>
                    <template v-if="item.users?.nisn"> &bull; NISN <span class="font-mono">{{ item.users.nisn }}</span></template>
                  </p>
                </div>
              </div>
            </div>

            <!-- ISI KARTU: 2 PANEL SEJAJAR (PILIHAN PTN & NILAI RAPOR) -->
            <div class="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1">
              
              <!-- PANEL KIRI (7 KOLOM): PILIHAN PTN & PRODI -->
              <div class="md:col-span-7 p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex flex-col justify-between gap-4">
                <div class="space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Pilihan PTN &amp; Prodi
                    </span>
                    <span
                      v-if="hasChoices(item)"
                      class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold border"
                      :class="getChoiceStatusMeta(item.choice_status).badge"
                    >
                      <span class="w-1.5 h-1.5 rounded-full" :class="getChoiceStatusMeta(item.choice_status).dot" aria-hidden="true"></span>
                      <span>{{ getChoiceStatusMeta(item.choice_status).label }}</span>
                    </span>
                  </div>

                  <div v-if="hasChoices(item)" class="space-y-3">
                    <div
                      v-for="c in item.eligible_choices"
                      :key="c.id"
                      class="flex items-start gap-3"
                    >
                      <span
                        class="text-xs font-bold px-2 py-0.5 rounded-md shrink-0 mt-0.5"
                        :class="c.priority === 1
                          ? 'bg-[#0369A1] text-white'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'"
                      >
                        P{{ c.priority }}
                      </span>
                      <img
                        v-if="getInstitutionLogo(c.universities?.name)"
                        :src="getInstitutionLogo(c.universities?.name)"
                        :alt="c.universities?.name || 'Logo PTN'"
                        width="28"
                        height="28"
                        class="w-7 h-7 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0 mt-0.5"
                        onerror="this.style.display='none'"
                      />
                      <div class="min-w-0 leading-snug">
                        <div class="text-sm font-bold text-slate-900 dark:text-white">
                          {{ c.majors?.degree ? `${c.majors.degree} ` : '' }}{{ c.majors?.name || '-' }}
                        </div>
                        <div class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                          {{ c.universities?.name || '-' }}
                        </div>
                      </div>
                    </div>
                  </div>

                  <p v-else class="text-sm text-slate-400 dark:text-slate-500 py-3">
                    Siswa belum memilih PTN dan program studi.
                  </p>
                </div>

                <!-- Tombol Aksi Pilihan -->
                <div v-if="hasChoices(item)" class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                  <button
                    v-if="item.choice_status === 'approved'"
                    type="button"
                    @click="handleSetChoiceStatus(item, 'pending')"
                    :disabled="updatingIds[`choice-${item.id}`]"
                    class="flex-1 py-2 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-600 dark:hover:text-white border border-amber-200 dark:border-amber-800 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <i class="fa-solid fa-rotate-left text-xs" aria-hidden="true"></i>
                    <span>Batalkan ACC</span>
                  </button>

                  <template v-else>
                    <button
                      type="button"
                      @click="handleSetChoiceStatus(item, 'approved')"
                      :disabled="updatingIds[`choice-${item.id}`]"
                      class="flex-1 py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <i class="fa-solid fa-check text-xs" aria-hidden="true"></i>
                      <span>ACC Pilihan</span>
                    </button>

                    <button
                      v-if="item.choice_status !== 'rejected'"
                      type="button"
                      @click="handleSetChoiceStatus(item, 'rejected')"
                      :disabled="updatingIds[`choice-${item.id}`]"
                      class="py-2 px-3.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Tolak
                    </button>

                    <button
                      v-else
                      type="button"
                      @click="handleSetChoiceStatus(item, 'pending')"
                      :disabled="updatingIds[`choice-${item.id}`]"
                      class="py-2 px-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Reset
                    </button>
                  </template>
                </div>
              </div>

              <!-- PANEL KANAN (5 KOLOM): NILAI RAPOR & KUNCI -->
              <div class="md:col-span-5 p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex flex-col justify-between gap-4">
                <div class="space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Nilai Rapor
                    </span>
                    <span
                      class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold border"
                      :class="getGradeStatusMeta(item.grade_status).badge"
                    >
                      <span class="w-1.5 h-1.5 rounded-full" :class="getGradeStatusMeta(item.grade_status).dot" aria-hidden="true"></span>
                      <span>{{ getGradeStatusMeta(item.grade_status).label }}</span>
                    </span>
                  </div>

                  <div v-if="hasGrades(item) || Number(item.overall_average) > 0">
                    <div class="text-xs text-slate-500 dark:text-slate-400">Rata-rata kumulatif</div>
                    <div class="text-2xl sm:text-3xl font-display font-bold font-mono text-[#0369A1] dark:text-sky-300 tabular-nums mt-0.5">
                      {{ formatAverage(getStudentAverage(item)) }}
                    </div>
                    <div class="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {{ item.eligible_grades?.length || 0 }} mata pelajaran terisi
                    </div>
                  </div>
                  <p v-else class="text-sm text-slate-400 dark:text-slate-500 py-3">
                    Siswa belum menginput nilai rapor.
                  </p>
                </div>

                <!-- Tombol Aksi Nilai (Cek + Kunci / Buka Kunci) -->
                <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                  <button
                    type="button"
                    @click="openGradeDetail(item)"
                    class="py-2 px-3.5 rounded-xl bg-white hover:bg-sky-50 text-[#0369A1] dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    :class="!hasGrades(item) && item.grade_status !== 'approved' ? 'w-full' : ''"
                  >
                    <i class="fa-solid fa-eye text-xs" aria-hidden="true"></i>
                    <span>Cek Nilai</span>
                  </button>

                  <!-- BUKA KUNCI BILA SUDAH TERKUNCI -->
                  <button
                    v-if="item.grade_status === 'approved'"
                    type="button"
                    @click="handleSetGradeStatus(item, 'pending')"
                    :disabled="updatingIds[`grade-${item.id}`]"
                    class="flex-1 py-2 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    title="Batalkan kunci nilai agar siswa dapat mengedit ulang"
                  >
                    <i class="fa-solid fa-lock-open text-xs" aria-hidden="true"></i>
                    <span>Buka Kunci</span>
                  </button>

                  <!-- KUNCI NILAI BILA SUDAH ADA NILAI -->
                  <button
                    v-else-if="hasGrades(item)"
                    type="button"
                    @click="handleSetGradeStatus(item, 'approved')"
                    :disabled="updatingIds[`grade-${item.id}`]"
                    class="flex-1 py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <i class="fa-solid fa-lock text-xs" aria-hidden="true"></i>
                    <span>Kunci Nilai</span>
                  </button>
                </div>
              </div>

            </div>
          </article>
        </div>

        <!-- MODE 2 (DEFAULT): TAMPILAN TABEL RAMAH BACA (PEMBATAS KOLOM & BARIS JELAS) -->
        <div
          v-else
          class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[var(--shadow-sm)] overflow-hidden"
        >
          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm border-collapse">
              <thead class="bg-sky-50/90 dark:bg-slate-800/95 text-[#0369A1] dark:text-sky-200 font-bold text-xs sm:text-sm border-b-2 border-sky-200/80 dark:border-slate-700">
                <tr class="divide-x divide-sky-200/70 dark:divide-slate-700">
                  <th class="px-5 py-4 min-w-[210px]">1. Nama &amp; Kelas Siswa</th>
                  <th class="px-5 py-4 min-w-[240px]">2. Pilihan PTN &amp; Prodi</th>
                  <th class="px-5 py-4 min-w-[195px]">3. Validasi Pilihan</th>
                  <th class="px-5 py-4 min-w-[220px]">4. Validasi Nilai Rapor</th>
                  <th class="px-5 py-4 min-w-[210px]">5. Validasi Sertifikat (Maks. 3)</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
                <tr
                  v-for="item in filteredValidasiList"
                  :key="item.id"
                  class="align-top divide-x divide-slate-200/80 dark:divide-slate-800 transition-colors"
                  :class="item.is_withdrawn
                    ? 'bg-rose-50/80 dark:bg-rose-950/25 hover:bg-rose-100/70 dark:hover:bg-rose-950/40'
                    : 'odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-900 dark:even:bg-slate-800/25 hover:bg-sky-50/45 dark:hover:bg-slate-800/50'"
                >
                  <!-- 1. SISWA -->
                  <td class="px-5 py-5">
                    <div class="flex items-start gap-3">
                      <div class="w-11 h-11 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 border border-sky-200/80 dark:border-slate-700 font-bold text-sm flex items-center justify-center shrink-0">
                        {{ getInitials(item.users?.nama) }}
                      </div>
                      <div class="min-w-0">
                        <div class="font-bold text-base text-slate-900 dark:text-white leading-snug">{{ item.users?.nama }}</div>
                        <div class="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                          Kelas <strong>{{ item.users?.kelas || '-' }}</strong>
                        </div>
                        <div class="text-xs font-mono text-slate-400 mt-0.5">
                          NISN: {{ item.users?.nisn || '-' }}
                        </div>
                        <span
                          v-if="item.is_withdrawn"
                          class="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                        >
                          <i class="fa-solid fa-user-xmark text-[10px]"></i>
                          Mengundurkan Diri
                        </span>
                      </div>
                    </div>
                  </td>

                  <!-- 2. PILIHAN PTN & PRODI -->
                  <td class="px-5 py-5">
                    <div v-if="item.is_withdrawn" class="text-xs italic text-rose-700 dark:text-rose-300 bg-rose-100/60 dark:bg-rose-950/40 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800">
                      Pilihan PTN dikunci karena siswa mengundurkan diri.
                    </div>
                    <div v-else-if="hasChoices(item)" class="space-y-2.5">
                      <div v-for="c in item.eligible_choices" :key="c.id" class="flex items-start gap-2.5">
                        <span
                          class="text-xs font-extrabold px-2 py-0.5 rounded-md shrink-0 mt-0.5"
                          :class="c.priority === 1 ? 'bg-[#0369A1] text-white' : 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200'"
                        >
                          P{{ c.priority }}
                        </span>
                        <div class="leading-snug">
                          <div class="text-sm font-bold text-slate-900 dark:text-white">
                            {{ c.majors?.degree ? `${c.majors.degree} ` : '' }}{{ c.majors?.name || '-' }}
                          </div>
                          <div class="text-xs font-medium text-slate-600 dark:text-slate-400">{{ c.universities?.name || '-' }}</div>
                        </div>
                      </div>
                    </div>
                    <span v-else class="text-sm text-slate-400 italic">Belum memilih PTN</span>
                  </td>

                  <!-- 3. VALIDASI PILIHAN -->
                  <td class="px-5 py-5">
                    <div v-if="item.is_withdrawn" class="text-xs text-slate-400 italic">-</div>
                    <div v-else-if="hasChoices(item)" class="space-y-2.5">
                      <span
                        class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border"
                        :class="item.choice_status === 'approved'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                          : item.choice_status === 'rejected'
                            ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                            : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'"
                      >
                        <span class="w-2 h-2 rounded-full" :class="getChoiceStatusMeta(item.choice_status).dot" aria-hidden="true"></span>
                        <span>{{ getChoiceStatusMeta(item.choice_status).label }}</span>
                      </span>
                      <div class="flex flex-wrap items-center gap-2">
                        <button
                          v-if="item.choice_status === 'approved'"
                          type="button"
                          @click="handleSetChoiceStatus(item, 'pending')"
                          class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                        >
                          Batalkan ACC
                        </button>
                        <template v-else>
                          <button
                            type="button"
                            @click="handleSetChoiceStatus(item, 'approved')"
                            class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <i class="fa-solid fa-check text-xs"></i>
                            <span>ACC Pilihan</span>
                          </button>
                          <button
                            v-if="item.choice_status !== 'rejected'"
                            type="button"
                            @click="handleSetChoiceStatus(item, 'rejected')"
                            class="px-3.5 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                          >
                            Tolak
                          </button>
                        </template>
                      </div>
                    </div>
                    <span v-else class="text-sm text-slate-400 italic">Menunggu siswa</span>
                  </td>

                  <!-- 4. VALIDASI NILAI RAPOR -->
                  <td class="px-5 py-5">
                    <div class="space-y-2.5">
                      <div class="flex items-center gap-2 flex-wrap">
                        <span class="font-mono font-extrabold text-base text-slate-900 dark:text-white tabular-nums">
                          {{ hasGrades(item) || Number(item.overall_average) > 0 ? formatAverage(getStudentAverage(item)) : 'Belum diisi' }}
                        </span>
                        <span
                          class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border"
                          :class="item.grade_status === 'approved'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            : item.grade_status === 'rejected'
                              ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'"
                        >
                          <span class="w-2 h-2 rounded-full" :class="getGradeStatusMeta(item.grade_status).dot" aria-hidden="true"></span>
                          <span>{{ getGradeStatusMeta(item.grade_status).label }}</span>
                        </span>
                      </div>
                      <div class="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          @click="openGradeDetail(item)"
                          class="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-[#0369A1] text-[#0369A1] hover:text-white border border-sky-300 text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <i class="fa-solid fa-eye text-xs"></i>
                          <span>Cek Nilai</span>
                        </button>
                        <button
                          v-if="item.grade_status === 'approved'"
                          type="button"
                          @click="handleSetGradeStatus(item, 'pending')"
                          class="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <i class="fa-solid fa-lock-open text-xs" aria-hidden="true"></i>
                          <span>Buka Kunci</span>
                        </button>
                        <button
                          v-else-if="hasGrades(item)"
                          type="button"
                          @click="handleSetGradeStatus(item, 'approved')"
                          class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <i class="fa-solid fa-lock text-xs" aria-hidden="true"></i>
                          <span>Kunci Nilai</span>
                        </button>
                      </div>
                    </div>
                  </td>

                  <!-- 5. VALIDASI SERTIFIKAT PRESTASI (MAKS 3) -->
                  <td class="px-5 py-5">
                    <div v-if="getCertSummary(item.student_id).total > 0" class="space-y-2.5">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-sm font-bold text-slate-900 dark:text-white">
                          {{ getCertSummary(item.student_id).total }} / 3 Sertifikat
                        </span>
                        <span
                          v-if="getCertSummary(item.student_id).pending > 0"
                          class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                        >
                          {{ getCertSummary(item.student_id).pending }} Menunggu ACC
                        </span>
                        <span
                          v-else-if="getCertSummary(item.student_id).rejected > 0"
                          class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                        >
                          {{ getCertSummary(item.student_id).rejected }} Ditolak
                        </span>
                        <span
                          v-else
                          class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                        >
                          Semua ACC
                        </span>
                      </div>
                      <button
                        type="button"
                        @click="openCertModal(item)"
                        class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <i class="fa-solid fa-award text-xs"></i>
                        <span>Cek &amp; ACC Sertifikat</span>
                      </button>
                    </div>
                    <span v-else class="text-sm text-slate-400 italic">Belum ada sertifikat</span>

                    <div v-if="item.kip_photo_url" class="mt-2.5">
                      <button
                        type="button"
                        @click="openKipModal(item)"
                        class="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-700 text-teal-800 hover:text-white border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800 text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <i class="fa-solid fa-id-card text-xs"></i>
                        <span>Lihat Foto KIP</span>
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- TAB 3: MATRIKS NILAI & AUTO-RANKING -->
      <section v-if="activeTab === 'ranking'" class="space-y-5">
        <div class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[var(--shadow-sm)] overflow-hidden">
          <!-- Header Matriks -->
          <div class="px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 class="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Matriks Nilai &amp; Auto-Ranking Siswa Eligible
              </h2>
              <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
                <template v-if="selectedRankingSubjectObj">
                  Menampilkan peringkat &amp; rincian Semester 1–5 khusus mata pelajaran
                  <strong class="text-[#0369A1] dark:text-sky-300">{{ selectedRankingSubjectObj.name }}</strong>.
                </template>
                <template v-else>
                  Peringkat otomatis berdasarkan rata-rata nilai rapor seluruh mata pelajaran. Saring per kelas, PTN, atau mata pelajaran pendukung SNBP.
                </template>
              </p>
            </div>

            <div class="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
              <button
                type="button"
                @click="handleExportExcel"
                :disabled="isExportingExcel || eligibleStore.allEligibleStudents.length === 0"
                class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                title="Ekspor seluruh data matriks nilai, ranking, dan pilihan jurusan ke Excel (.xlsx)"
              >
                <i v-if="isExportingExcel" class="fa-solid fa-spinner fa-spin text-xs" aria-hidden="true"></i>
                <i v-else class="fa-solid fa-file-excel text-xs text-emerald-100" aria-hidden="true"></i>
                <span>Export Excel</span>
              </button>

              <button
                v-if="hasActiveRankingFilters"
                type="button"
                @click="resetRankingFilters"
                class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                <i class="fa-solid fa-rotate-left text-xs" aria-hidden="true"></i>
                <span>Reset Filter</span>
              </button>
            </div>
          </div>

          <!-- Toolbar Filter & Pengurutan -->
          <div class="px-5 sm:px-6 py-4 bg-sky-50/35 dark:bg-slate-900/60 border-b border-sky-100/70 dark:border-slate-800 space-y-3.5">
            <!-- Baris 1: Pencarian + Info Jumlah -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="relative w-full sm:max-w-md">
                <label for="ranking-search" class="sr-only">Cari siswa, PTN, atau prodi</label>
                <i class="fa-solid fa-magnifying-glass text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 text-sm" aria-hidden="true"></i>
                <input
                  id="ranking-search"
                  type="text"
                  v-model="rankingSearch"
                  placeholder="Cari nama siswa, kelas, PTN, atau prodi..."
                  class="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7] focus:ring-4 focus:ring-sky-600/15"
                />
                <button
                  v-if="rankingSearch"
                  type="button"
                  @click="rankingSearch = ''"
                  class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  aria-label="Bersihkan pencarian"
                >
                  <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
                </button>
              </div>

              <div class="text-sm text-slate-500 dark:text-slate-400 shrink-0">
                Menampilkan <strong class="text-slate-900 dark:text-white font-semibold">{{ filteredRankingList.length }}</strong> dari {{ eligibleStore.allEligibleStudents.length }} siswa
              </div>
            </div>

            <!-- Baris 2: 5 Kontrol Filter & Urutkan -->
            <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
              <!-- Filter Status Kepesertaan -->
              <div>
                <label for="ranking-filter-status" class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Status Kepesertaan
                </label>
                <AppSelect
                  id="ranking-filter-status"
                  v-model="rankingStatusFilter"
                  :options="[
                    { value: 'ALL', label: 'Semua Status' },
                    { value: 'active', label: 'Aktif SNBP' },
                    { value: 'withdrawn', label: 'Mengundurkan Diri' }
                  ]"
                  :active-highlight="rankingStatusFilter !== 'ALL'"
                />
              </div>
              <!-- Filter Kelas -->
              <div>
                <label for="ranking-filter-class" class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Filter Kelas
                </label>
                <AppSelect
                  id="ranking-filter-class"
                  v-model="rankingClassFilter"
                  :options="[
                    { value: 'ALL', label: 'Semua Kelas' },
                    ...rankingAvailableClasses.map(cls => ({ value: cls, label: `Kelas ${cls}` }))
                  ]"
                  :active-highlight="rankingClassFilter !== 'ALL'"
                />
              </div>

              <!-- Filter Pilihan Kampus / PTN -->
              <div>
                <label for="ranking-filter-campus" class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Pilihan Kampus (PTN)
                </label>
                <AppSelect
                  id="ranking-filter-campus"
                  v-model="rankingCampusFilter"
                  :options="[
                    { value: 'ALL', label: 'Semua Kampus' },
                    ...rankingAvailableCampuses.map(u => ({ value: u.id, label: `${u.name} (${u.count})` })),
                    { value: 'NONE', label: 'Belum Memilih PTN' }
                  ]"
                  :active-highlight="rankingCampusFilter !== 'ALL'"
                />
              </div>

              <!-- Filter / Fokus Mata Pelajaran -->
              <div>
                <label for="ranking-filter-subject" class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Fokus Nilai Mata Pelajaran
                </label>
                <SubjectCombobox
                  id="ranking-filter-subject"
                  v-model="rankingSubjectFilter"
                  :subjects="eligibleStore.masterSubjects"
                  :allow-all="true"
                  all-label="Semua Mapel (Rata-Rata Total)"
                  :active-highlight="rankingSubjectFilter !== 'ALL'"
                  size="md"
                />
              </div>

              <!-- Urutkan Berdasarkan -->
              <div>
                <label for="ranking-sort-by" class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Urutkan Berdasarkan
                </label>
                <AppSelect
                  id="ranking-sort-by"
                  v-model="rankingSortBy"
                  :options="[
                    { value: 'score_desc', label: selectedRankingSubjectObj ? `Nilai ${selectedRankingSubjectObj.name} Tertinggi` : 'Nilai Rapor Tertinggi' },
                    { value: 'score_asc', label: selectedRankingSubjectObj ? `Nilai ${selectedRankingSubjectObj.name} Terendah` : 'Nilai Rapor Terendah' },
                    {
                      value: 'class_asc',
                      label: rankingAvailableClasses.length >= 2
                        ? `Kelas (${rankingAvailableClasses[0]} → ${rankingAvailableClasses[rankingAvailableClasses.length - 1]})`
                        : 'Kelas (Terurut)'
                    },
                    { value: 'campus_asc', label: 'Kampus Pilihan 1 (A–Z)' },
                    { value: 'name_asc', label: 'Nama Siswa (A–Z)' }
                  ]"
                />
              </div>
            </div>
          </div>

          <!-- STATE KOSONG -->
          <div v-if="filteredRankingList.length === 0" class="p-12 text-center space-y-3">
            <p class="text-base font-semibold text-slate-700 dark:text-slate-300">
              {{ eligibleStore.allEligibleStudents.length === 0 ? 'Belum ada data siswa eligible untuk diperingkatkan.' : 'Tidak ada siswa yang sesuai dengan filter saat ini.' }}
            </p>
            <button
              v-if="hasActiveRankingFilters"
              type="button"
              @click="resetRankingFilters"
              class="px-4 py-2 rounded-xl bg-sky-50 hover:bg-[#0369A1] text-[#0369A1] hover:text-white border border-sky-200 text-sm font-semibold transition-colors cursor-pointer"
            >
              Reset Semua Filter
            </button>
          </div>

          <!-- TAMPILAN DESKTOP: TABEL MATRIKS LEGA -->
          <div v-else>
            <div class="hidden lg:block overflow-x-auto">
              <table class="w-full text-left text-sm border-collapse">
                <thead class="bg-sky-50/90 dark:bg-slate-800/95 text-[#0369A1] dark:text-sky-200 font-bold text-xs sm:text-sm border-b-2 border-sky-200/80 dark:border-slate-700">
                  <tr class="divide-x divide-sky-200/70 dark:divide-slate-700">
                    <th class="px-4 py-4 text-center w-20">Rank</th>
                    <th class="px-5 py-4">Siswa</th>
                    <th class="px-5 py-4">Pilihan PTN &amp; Prodi (SNBP)</th>
                    <th class="px-4 py-4">Status Nilai</th>
                    <th class="px-4 py-4 text-center">Sertifikat</th>
                    <th class="px-4 py-4 text-right">
                      {{ selectedRankingSubjectObj ? `Nilai ${selectedRankingSubjectObj.name}` : 'Rata-Rata Rapor' }}
                    </th>
                    <th class="px-5 py-4 text-right">Rincian</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
                  <tr
                    v-for="(item, idx) in filteredRankingList"
                    :key="item.id"
                    class="align-middle divide-x divide-slate-200/80 dark:divide-slate-800 transition-colors"
                    :class="item.is_withdrawn
                      ? 'bg-rose-50/80 dark:bg-rose-950/25 hover:bg-rose-100/75 dark:hover:bg-rose-950/40'
                      : 'odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-900 dark:even:bg-slate-800/25 hover:bg-sky-50/45 dark:hover:bg-slate-800/50'"
                  >
                    <!-- RANK (MEDALI HANYA UNTUK SISWA YANG SUDAH PUNYA NILAI > 0) -->
                    <td class="px-5 py-4 text-center font-mono font-bold text-sm">
                      <span
                        v-if="item.hasActiveScore && rankingSortBy === 'score_desc' && idx < 3"
                        class="w-9 h-9 rounded-xl inline-flex items-center justify-center text-sm font-extrabold border"
                        :class="idx === 0
                          ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-700'
                          : (idx === 1
                            ? 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:border-slate-600'
                            : 'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-950/80 dark:text-orange-200 dark:border-orange-700')"
                      >
                        #{{ idx + 1 }}
                      </span>
                      <span v-else class="text-slate-400 dark:text-slate-500 font-semibold">
                        #{{ idx + 1 }}
                      </span>
                    </td>

                    <!-- SISWA -->
                    <td class="px-4 py-4">
                      <div class="flex items-center gap-3.5">
                        <img
                          v-if="item.users?.foto_url"
                          :src="item.users.foto_url"
                          :alt="item.users?.nama"
                          width="40"
                          height="40"
                          class="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          onerror="this.style.display='none'"
                        />
                        <div
                          v-else
                          class="w-10 h-10 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 border border-sky-200/80 dark:border-slate-700 font-bold text-sm flex items-center justify-center shrink-0"
                        >
                          {{ getInitials(item.users?.nama) }}
                        </div>
                        <div>
                          <div class="font-bold text-base text-slate-900 dark:text-white leading-snug flex items-center gap-2 flex-wrap">
                            <span>{{ item.users?.nama }}</span>
                            <span
                              v-if="item.is_withdrawn"
                              class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                            >
                              Mengundurkan Diri
                            </span>
                            <button
                              v-else
                              type="button"
                              @click="openSnbpModal(item)"
                              class="px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer"
                              :class="item.snbp_result === 'passed'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
                                : item.snbp_result === 'failed'
                                  ? 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                                  : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'"
                              title="Klik untuk tandai hasil seleksi SNBP"
                            >
                              {{
                                item.snbp_result === 'passed'
                                  ? `Lolos P${item.snbp_passed_choice || 1}`
                                  : item.snbp_result === 'failed'
                                    ? 'Tidak Lolos'
                                    : 'Set Hasil SNBP'
                              }}
                            </button>
                          </div>
                          <div class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                            Kelas {{ item.users?.kelas || '-' }}
                          </div>
                        </div>
                      </div>
                    </td>

                    <!-- PILIHAN PTN & PRODI + DETEKSI BENTROK -->
                    <td class="px-4 py-4">
                      <div v-if="hasChoices(item)" class="space-y-2">
                        <div
                          v-for="c in item.eligible_choices"
                          :key="c.id"
                          class="flex items-start gap-2.5"
                        >
                          <span
                            class="text-xs font-bold px-2 py-0.5 rounded-md shrink-0 mt-0.5"
                            :class="c.priority === 1
                              ? 'bg-[#0369A1] text-white'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'"
                          >
                            P{{ c.priority }}
                          </span>
                          <img
                            v-if="getInstitutionLogo(c.universities?.name)"
                            :src="getInstitutionLogo(c.universities?.name)"
                            :alt="c.universities?.name || 'Logo PTN'"
                            width="24"
                            height="24"
                            class="w-6 h-6 rounded-md object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0 mt-0.5"
                            onerror="this.style.display='none'"
                          />
                          <div class="min-w-0 leading-snug">
                            <div class="flex items-center gap-2 flex-wrap">
                              <span class="text-sm font-semibold text-slate-900 dark:text-white">
                                {{ c.majors?.degree ? `${c.majors.degree} ` : '' }}{{ c.majors?.name || '-' }}
                              </span>
                              <span
                                v-if="getChoiceClashCount(c) > 1"
                                class="px-1.5 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800"
                                :title="`Pilihan kembar oleh ${getChoiceClashCount(c)} siswa eligible`"
                              >
                                Kembar ({{ getChoiceClashCount(c) }})
                              </span>
                            </div>
                            <div class="text-xs text-slate-500 dark:text-slate-400">
                              {{ c.universities?.name || '-' }}
                            </div>
                          </div>
                        </div>
                      </div>
                      <span v-else class="text-sm text-slate-400 dark:text-slate-500">Belum memilih</span>
                    </td>

                    <!-- STATUS NILAI -->
                    <td class="px-4 py-4">
                      <span
                        class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border"
                        :class="getGradeStatusMeta(item.grade_status).badge"
                      >
                        <span class="w-1.5 h-1.5 rounded-full" :class="getGradeStatusMeta(item.grade_status).dot" aria-hidden="true"></span>
                        <span>{{ getGradeStatusMeta(item.grade_status).label }}</span>
                      </span>
                    </td>

                    <!-- SERTIFIKAT PRESTASI & KIP -->
                    <td class="px-4 py-4 text-center">
                      <div class="flex flex-col items-center gap-1.5">
                        <button
                          v-if="(certificatesByStudent[item.student_id] || []).length > 0"
                          type="button"
                          @click="openCertModal(item)"
                          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 cursor-pointer transition-colors"
                          title="Lihat daftar sertifikat prestasi siswa"
                        >
                          <i class="fa-solid fa-award text-[11px]"></i>
                          <span>{{ certificatesByStudent[item.student_id].length }} Sertifikat</span>
                        </button>
                        <button
                          v-if="item.kip_photo_url"
                          type="button"
                          @click="openKipModal(item)"
                          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800 cursor-pointer transition-colors"
                          title="Lihat foto Kartu KIP siswa"
                        >
                          <i class="fa-solid fa-id-card text-[11px]"></i>
                          <span>KIP</span>
                        </button>
                        <span
                          v-if="(certificatesByStudent[item.student_id] || []).length === 0 && !item.kip_photo_url"
                          class="text-xs text-slate-400 dark:text-slate-600"
                        >
                          -
                        </span>
                      </div>
                    </td>

                    <!-- NILAI RATA-RATA (TOTAL ATAU PER MAPEL + S1-S5) -->
                    <td class="px-4 py-4 text-right">
                      <template v-if="selectedRankingSubjectObj">
                        <div v-if="item.subjectGrade" class="space-y-1">
                          <div class="font-mono font-extrabold text-xl text-[#0369A1] dark:text-sky-300 tabular-nums">
                            {{ formatAverage(item.activeScore) }}
                          </div>
                          <div class="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            S1:{{ formatSemScore(item.subjectGrade.sem_1) }} &middot;
                            S2:{{ formatSemScore(item.subjectGrade.sem_2) }} &middot;
                            S3:{{ formatSemScore(item.subjectGrade.sem_3) }} &middot;
                            S4:{{ formatSemScore(item.subjectGrade.sem_4) }} &middot;
                            S5:{{ formatSemScore(item.subjectGrade.sem_5) }}
                          </div>
                          <div class="text-[11px] text-slate-400">
                            Rata-rata total: <span class="font-mono font-semibold">{{ formatAverage(item.overallAverageCalc) }}</span>
                          </div>
                        </div>
                        <span v-else class="text-sm text-slate-400 dark:text-slate-500">
                          Belum diisi
                        </span>
                      </template>

                      <template v-else>
                        <div v-if="item.hasActiveScore">
                          <div class="font-mono font-extrabold text-xl text-[#0369A1] dark:text-sky-300 tabular-nums">
                            {{ formatAverage(item.activeScore) }}
                          </div>
                          <div class="text-xs text-slate-400 mt-0.5">
                            {{ item.filteredGradesCount }} mapel
                          </div>
                        </div>
                        <span v-else class="text-sm text-slate-400 dark:text-slate-500">
                          Belum diisi
                        </span>
                      </template>
                    </td>

                    <!-- AKSI RINCIAN -->
                    <td class="px-6 py-4 text-right">
                      <button
                        type="button"
                        @click="openGradeDetail(item)"
                        class="px-4 py-2 rounded-xl bg-sky-50 hover:bg-[#0369A1] text-[#0369A1] hover:text-white dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-[#0369A1] dark:hover:text-white border border-sky-200 dark:border-sky-800 text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Lihat Nilai
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- TAMPILAN MOBILE & TABLET (< lg): KARTU RANKING RAPI -->
            <div class="lg:hidden divide-y divide-slate-200 dark:divide-slate-800">
              <div
                v-for="(item, idx) in filteredRankingList"
                :key="item.id"
                class="p-4 sm:p-5 space-y-3"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0">
                    <span
                      class="w-9 h-9 rounded-xl inline-flex items-center justify-center font-mono text-sm font-extrabold shrink-0 border"
                      :class="item.hasActiveScore && rankingSortBy === 'score_desc' && idx === 0
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : (item.hasActiveScore && rankingSortBy === 'score_desc' && idx === 1
                          ? 'bg-slate-200 text-slate-800 border-slate-300'
                          : (item.hasActiveScore && rankingSortBy === 'score_desc' && idx === 2
                            ? 'bg-orange-100 text-orange-900 border-orange-300'
                            : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:border-slate-700'))"
                    >
                      #{{ idx + 1 }}
                    </span>
                    <div class="min-w-0">
                      <div class="font-bold text-base text-slate-900 dark:text-white truncate">{{ item.users?.nama }}</div>
                      <div class="text-xs sm:text-sm text-slate-500">Kelas {{ item.users?.kelas || '-' }}</div>
                    </div>
                  </div>

                  <div class="text-right shrink-0">
                    <div class="text-[11px] text-slate-400">
                      {{ selectedRankingSubjectObj ? selectedRankingSubjectObj.name : 'Rata-Rata' }}
                    </div>
                    <div class="font-mono font-extrabold text-xl text-[#0369A1] dark:text-sky-300 tabular-nums">
                      {{ item.hasActiveScore ? formatAverage(item.activeScore) : '-' }}
                    </div>
                  </div>
                </div>

                <!-- Rincian S1-S5 bila filter mapel aktif -->
                <div
                  v-if="selectedRankingSubjectObj && item.subjectGrade"
                  class="px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50 text-xs font-mono text-slate-700 dark:text-slate-300 flex items-center justify-between flex-wrap gap-2"
                >
                  <span>
                    S1:{{ formatSemScore(item.subjectGrade.sem_1) }} &middot;
                    S2:{{ formatSemScore(item.subjectGrade.sem_2) }} &middot;
                    S3:{{ formatSemScore(item.subjectGrade.sem_3) }} &middot;
                    S4:{{ formatSemScore(item.subjectGrade.sem_4) }} &middot;
                    S5:{{ formatSemScore(item.subjectGrade.sem_5) }}
                  </span>
                  <span class="text-slate-500">Total: {{ formatAverage(item.overallAverageCalc) }}</span>
                </div>

                <!-- Pilihan Prodi -->
                <div v-if="hasChoices(item)" class="space-y-1.5">
                  <div v-for="c in item.eligible_choices" :key="c.id" class="flex items-start gap-2 text-xs sm:text-sm">
                    <span
                      class="text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5"
                      :class="c.priority === 1 ? 'bg-[#0369A1] text-white' : 'bg-slate-200 text-slate-700'"
                    >
                      P{{ c.priority }}
                    </span>
                    <div class="min-w-0 leading-snug">
                      <span class="font-semibold text-slate-900 dark:text-white">
                        {{ c.majors?.degree ? `${c.majors.degree} ` : '' }}{{ c.majors?.name }}
                      </span>
                      <span class="text-slate-500"> &bull; {{ c.universities?.name }}</span>
                      <span
                        v-if="getChoiceClashCount(c) > 1"
                        class="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900"
                      >
                        Kembar ({{ getChoiceClashCount(c) }})
                      </span>
                    </div>
                  </div>
                </div>
                <p v-else class="text-xs text-slate-400">Belum memilih PTN &amp; prodi</p>

                <div class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border"
                    :class="getGradeStatusMeta(item.grade_status).badge"
                  >
                    <span class="w-1.5 h-1.5 rounded-full" :class="getGradeStatusMeta(item.grade_status).dot" aria-hidden="true"></span>
                    <span>{{ getGradeStatusMeta(item.grade_status).label }}</span>
                  </span>

                  <div class="flex items-center gap-2">
                    <button
                      v-if="item.kip_photo_url"
                      type="button"
                      @click="openKipModal(item)"
                      class="px-2.5 py-1.5 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                    >
                      <i class="fa-solid fa-id-card text-[11px]"></i>
                      <span>KIP</span>
                    </button>
                    <button
                      type="button"
                      @click="openGradeDetail(item)"
                      class="px-3.5 py-1.5 rounded-xl bg-sky-50 text-[#0369A1] border border-sky-200 text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      Lihat Nilai
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- TAB 4: MASTER MATA PELAJARAN -->
      <section v-if="activeTab === 'mapel'" class="space-y-6">
        <div class="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[var(--shadow-sm)] space-y-5">
          <div class="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 class="text-lg font-bold text-slate-900 dark:text-white">
                Kelola Master Mata Pelajaran ({{ eligibleStore.masterSubjects.length }})
              </h2>
              <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Daftar mata pelajaran yang muncul pada dropdown pengisian nilai rapor siswa eligible.
              </p>
            </div>
            <button
              type="button"
              @click="handleResetDefaultSubjects"
              class="px-4 py-2 rounded-xl bg-sky-50 hover:bg-[#0369A1] text-[#0369A1] hover:text-white dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-sm font-semibold transition-colors inline-flex items-center gap-2 self-start sm:self-auto cursor-pointer"
            >
              <i class="fa-solid fa-rotate" aria-hidden="true"></i>
              <span>Sinkronkan 23 Mapel SMADA</span>
            </button>
          </div>

          <div v-if="subjectFeedback.text" class="p-4 rounded-xl text-sm font-semibold" :class="subjectFeedback.type === 'success' ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'bg-rose-50 text-rose-900 border border-rose-200'">
            {{ subjectFeedback.text }}
          </div>

          <div class="flex flex-col sm:flex-row items-end gap-3 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
            <div class="flex-1 w-full">
              <label for="subject-name-input" class="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Mata Pelajaran
              </label>
              <input
                id="subject-name-input"
                type="text"
                v-model="subjectForm.name"
                @keyup.enter="handleSaveSubject"
                placeholder="Contoh: Bahasa Jerman"
                class="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 text-sm sm:text-base focus:outline-none focus:border-[#0284C7] focus:ring-4 focus:ring-sky-600/15"
              />
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                @click="handleSaveSubject"
                class="px-5 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {{ isEditingSubject ? 'Simpan Perubahan' : 'Tambah Mapel' }}
              </button>
              <button
                v-if="isEditingSubject"
                type="button"
                @click="resetSubjectForm"
                class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>

          <div class="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table class="w-full text-left text-sm">
              <thead class="bg-sky-50/70 dark:bg-slate-800/80 text-[#0369A1] dark:text-sky-200 text-sm font-semibold border-b border-sky-100 dark:border-slate-700">
                <tr>
                  <th class="px-4 py-3.5 w-14 text-center">No</th>
                  <th class="px-4 py-3.5">Nama Mata Pelajaran</th>
                  <th class="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                <tr v-for="(s, idx) in eligibleStore.masterSubjects" :key="s.id" class="hover:bg-sky-50/35 dark:hover:bg-slate-800/40">
                  <td class="px-4 py-3.5 text-center text-sm font-mono text-slate-400">
                    {{ idx + 1 }}
                  </td>
                  <td class="px-4 py-3.5 font-medium text-base text-slate-900 dark:text-white">
                    {{ s.name }}
                  </td>
                  <td class="px-5 py-3.5 text-right space-x-4">
                    <button
                      type="button"
                      @click="startEditSubject(s)"
                      class="text-sm text-[#0369A1] dark:text-sky-400 hover:underline font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      @click="handleDeleteSubject(s)"
                      class="text-sm text-rose-600 dark:text-rose-400 hover:underline font-semibold cursor-pointer"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- TAB 5: SYNC DATA SNPMB -->
      <section v-if="activeTab === 'sync'" class="space-y-6">
        <div class="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[var(--shadow-sm)] space-y-5">
          <div class="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 class="text-lg font-bold text-slate-900 dark:text-white">
              Sinkronisasi Data Perguruan Tinggi &amp; Program Studi (SNPMB)
            </h2>
            <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Perbarui daftar Perguruan Tinggi Negeri dan program studi resmi SNBP/SNBT yang sama dengan Tracer Study.
            </p>
          </div>

          <div v-if="syncFeedback.text" class="p-4 rounded-xl text-sm font-semibold flex items-center gap-2.5" :class="syncFeedback.type === 'success' ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'bg-rose-50 text-rose-900 border border-rose-200'">
            <i :class="syncFeedback.type === 'success' ? 'fa-solid fa-circle-check text-emerald-600' : 'fa-solid fa-triangle-exclamation text-rose-600'" aria-hidden="true"></i>
            <span>{{ syncFeedback.text }}</span>
          </div>

          <div class="p-5 sm:p-6 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div class="space-y-1.5 text-center sm:text-left">
              <div class="font-bold text-base text-slate-900 dark:text-white flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <i class="fa-solid fa-database text-[#0369A1]" aria-hidden="true"></i>
                <span>
                  Tersimpan di Database: {{ eligibleStore.snpmbDbStats.universitiesCount }} PTN &amp; {{ eligibleStore.snpmbDbStats.majorsCount }} Prodi
                </span>
                <span
                  class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold border"
                  :class="isSnpmbSynced
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'"
                >
                  <span class="w-1.5 h-1.5 rounded-full" :class="isSnpmbSynced ? 'bg-emerald-500' : 'bg-amber-500'" aria-hidden="true"></span>
                  <span>{{ isSnpmbSynced ? 'Tersinkron' : 'Belum Lengkap' }}</span>
                </span>
              </div>
              <p class="text-sm text-slate-500 dark:text-slate-400">
                Katalog Tracer Study siap sinkron: <strong>{{ eligibleStore.snpmbDbStats.localUniversitiesCount }} PTN</strong> &amp; <strong>{{ eligibleStore.snpmbDbStats.localMajorsCount }} Program Studi</strong> resmi SNPMB.
              </p>
              <p v-if="syncProgressText" class="text-sm font-semibold text-[#0369A1] dark:text-sky-300 pt-1">
                <i class="fa-solid fa-spinner fa-spin mr-1.5" aria-hidden="true"></i>
                {{ syncProgressText }}
              </p>
            </div>

            <button
              type="button"
              @click="handleSyncSnpmb"
              :disabled="isSyncingSnpmb"
              class="px-5 py-3 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white font-semibold text-sm transition-colors flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <i v-if="isSyncingSnpmb" class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
              <i v-else class="fa-solid fa-rotate" aria-hidden="true"></i>
              <span>{{ isSyncingSnpmb ? 'Sedang Sinkronisasi...' : 'Sync Data SNPMB Sekarang' }}</span>
            </button>
          </div>
        </div>
      </section>

      <!-- TAB 6: ARSIP ELIGIBLE TAHUNAN -->
      <EligibleArchivePanel
        v-if="activeTab === 'arsip'"
        :is-admin="true"
        @open-detail="openArchiveDetail"
        @open-certs="openCertModal"
        @open-snbp="openSnbpModal"
        @toast="showArchiveToast"
      />

    </main>

    <!-- MODAL RINCIAN NILAI SISWA (DENGAN FITUR KUNCI & BATALKAN KUNCI NILAI) -->
    <div
      v-if="isGradeDetailModalOpen && selectedEligibleDetail"
      role="dialog"
      aria-modal="true"
      aria-labelledby="grade-modal-title"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]"
      @click.self="isGradeDetailModalOpen = false"
    >
      <div class="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <!-- Header Modal -->
        <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3.5 min-w-0">
            <div class="w-11 h-11 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 border border-sky-200/80 dark:border-slate-700 font-bold text-sm flex items-center justify-center shrink-0">
              {{ getInitials(selectedEligibleDetail.users?.nama) }}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2.5 flex-wrap">
                <h3 id="grade-modal-title" class="font-display font-bold text-lg text-slate-900 dark:text-white truncate">
                  {{ selectedEligibleDetail.users?.nama }}
                </h3>
                <span
                  class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold border"
                  :class="getGradeStatusMeta(selectedEligibleDetail.grade_status).badge"
                >
                  <span class="w-1.5 h-1.5 rounded-full" :class="getGradeStatusMeta(selectedEligibleDetail.grade_status).dot" aria-hidden="true"></span>
                  <span>{{ getGradeStatusMeta(selectedEligibleDetail.grade_status).fullLabel }}</span>
                </span>
              </div>
              <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Kelas {{ selectedEligibleDetail.users?.kelas || '-' }} &bull; NISN: {{ selectedEligibleDetail.users?.nisn || '-' }}
              </p>
            </div>
          </div>

          <button
            type="button"
            @click="isGradeDetailModalOpen = false"
            class="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Tutup modal rincian nilai"
          >
            <i class="fa-solid fa-xmark text-base" aria-hidden="true"></i>
          </button>
        </div>

        <!-- Isi Modal -->
        <div class="p-6 overflow-y-auto flex-1">
          <div
            v-if="!hasGrades(selectedEligibleDetail)"
            class="p-10 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center space-y-1.5"
          >
            <p class="text-base font-semibold text-slate-700 dark:text-slate-300">Belum ada data nilai rapor</p>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Siswa ini belum menginput dan menyimpan nilai rapor semester 1 s.d. 5.
            </p>
          </div>

          <div v-else class="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table class="w-full text-left text-sm">
              <thead class="bg-sky-50/70 dark:bg-slate-800 font-semibold text-[#0369A1] dark:text-sky-200 border-b border-sky-100 dark:border-slate-700">
                <tr>
                  <th class="px-4 py-3.5">Mata Pelajaran</th>
                  <th class="px-3 py-3.5 text-center">S1</th>
                  <th class="px-3 py-3.5 text-center">S2</th>
                  <th class="px-3 py-3.5 text-center">S3</th>
                  <th class="px-3 py-3.5 text-center">S4</th>
                  <th class="px-3 py-3.5 text-center">S5</th>
                  <th class="px-4 py-3.5 text-right">Rata-Rata</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                <tr v-for="(g, idx) in sortedDetailGrades" :key="g.id" class="hover:bg-sky-50/35 dark:hover:bg-slate-800/40">
                  <td class="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                    <div class="flex items-center gap-2.5">
                      <span
                        v-if="getSubjectRankMeta(idx, g)"
                        class="w-10 h-6 rounded-md border inline-flex items-center justify-center gap-1 font-mono text-[11px] font-bold tabular-nums shrink-0"
                        :class="getSubjectRankMeta(idx, g).badge"
                        :title="getSubjectRankMeta(idx, g).title"
                      >
                        <i :class="getSubjectRankMeta(idx, g).icon" class="text-[10px]" aria-hidden="true"></i>
                        <span>{{ idx + 1 }}</span>
                      </span>
                      <span v-else class="w-10 text-center font-mono text-[11px] font-medium text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                        {{ idx + 1 }}
                      </span>
                      <span>{{ g.subjects?.name }}</span>
                    </div>
                  </td>
                  <td class="px-3 py-3 text-center font-mono tabular-nums">{{ formatSemScore(g.sem_1) }}</td>
                  <td class="px-3 py-3 text-center font-mono tabular-nums">{{ formatSemScore(g.sem_2) }}</td>
                  <td class="px-3 py-3 text-center font-mono tabular-nums">{{ formatSemScore(g.sem_3) }}</td>
                  <td class="px-3 py-3 text-center font-mono tabular-nums">{{ formatSemScore(g.sem_4) }}</td>
                  <td class="px-3 py-3 text-center font-mono tabular-nums">{{ formatSemScore(g.sem_5) }}</td>
                  <td class="px-4 py-3 text-right font-mono font-bold text-[#0369A1] dark:text-sky-300 tabular-nums">
                    {{ computeSubjectAverage(g) !== null ? computeSubjectAverage(g).toFixed(2) : '-' }}
                  </td>
                </tr>
              </tbody>
              <tfoot class="bg-amber-50/70 dark:bg-amber-950/40 font-bold text-xs border-t-2 border-amber-200 dark:border-amber-900/60">
                <tr>
                  <td class="px-4 py-3 text-amber-900 dark:text-amber-200 uppercase tracking-wide">
                    Rata-Rata per Semester:
                  </td>
                  <td class="px-3 py-3 text-center font-mono text-amber-950 dark:text-amber-200" v-for="sNum in [1, 2, 3, 4, 5]" :key="sNum">
                    {{ getModalSemesterAverage(selectedEligibleDetail.eligible_grades, sNum) }}
                  </td>
                  <td class="px-4 py-3 text-right font-mono font-extrabold text-sm text-[#0369A1] dark:text-sky-300 bg-sky-100/70 dark:bg-sky-950/80">
                    {{ formatAverage(getStudentAverage(selectedEligibleDetail)) }}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <!-- Footer Modal: Aksi Kunci / Batalkan Kunci -->
        <div class="px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="text-sm font-medium text-slate-600 dark:text-slate-300">
            Rata-Rata Kumulatif:
            <strong class="text-lg font-mono font-bold text-[#0369A1] dark:text-sky-300 ml-1.5 tabular-nums">
              {{ hasGrades(selectedEligibleDetail) || Number(selectedEligibleDetail.overall_average) > 0 ? formatAverage(getStudentAverage(selectedEligibleDetail)) : '-' }}
            </strong>
          </div>

          <div class="flex flex-wrap items-center justify-end gap-2.5">
            <!-- Jika sudah terkunci -> tombol Batalkan Kunci Nilai -->
            <button
              v-if="selectedEligibleDetail.grade_status === 'approved'"
              type="button"
              @click="handleSetGradeStatus(selectedEligibleDetail, 'pending')"
              :disabled="updatingIds[`grade-${selectedEligibleDetail.id}`]"
              class="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <i class="fa-solid fa-lock-open" aria-hidden="true"></i>
              <span>Batalkan Kunci Nilai</span>
            </button>

            <!-- Jika belum terkunci -> tombol Minta Revisi & ACC & Kunci Nilai -->
            <template v-else-if="hasGrades(selectedEligibleDetail)">
              <button
                v-if="selectedEligibleDetail.grade_status !== 'rejected'"
                type="button"
                @click="handleSetGradeStatus(selectedEligibleDetail, 'rejected')"
                :disabled="updatingIds[`grade-${selectedEligibleDetail.id}`]"
                class="px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Minta Revisi
              </button>
              <button
                type="button"
                @click="handleSetGradeStatus(selectedEligibleDetail, 'approved')"
                :disabled="updatingIds[`grade-${selectedEligibleDetail.id}`]"
                class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <i class="fa-solid fa-lock" aria-hidden="true"></i>
                <span>ACC &amp; Kunci Nilai</span>
              </button>
            </template>

            <button
              type="button"
              @click="isGradeDetailModalOpen = false"
              class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>

    </div>

    <!-- Modal Preview Sertifikat Prestasi Siswa -->
    <div
      v-if="certModalStudent"
      @click.self="closeCertModal"
      class="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div class="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h3 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate">
              Sertifikat Prestasi &bull; {{ certModalStudent.users?.nama }}
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Kelas {{ certModalStudent.users?.kelas || '-' }} &bull; {{ (certificatesByStudent[certModalStudent.student_id] || []).length }} Sertifikat diunggah
            </p>
          </div>
          <button
            type="button"
            @click="closeCertModal"
            class="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-4">
          <div
            v-for="cert in (certificatesByStudent[certModalStudent.student_id] || [])"
            :key="cert.id"
            class="p-4 rounded-2xl border space-y-3"
            :class="cert.status === 'approved'
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20'
              : cert.status === 'rejected'
                ? 'border-rose-200 dark:border-rose-800/70 bg-rose-50/40 dark:bg-rose-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'"
          >
            <div class="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <p class="font-bold text-sm sm:text-base text-slate-900 dark:text-white">{{ cert.title || 'Sertifikat Prestasi' }}</p>
                  <span
                    class="px-2.5 py-0.5 rounded-full text-xs font-bold border"
                    :class="cert.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
                      : cert.status === 'rejected'
                        ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800'
                        : 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800'"
                  >
                    {{
                      cert.status === 'approved'
                        ? 'Sudah ACC'
                        : cert.status === 'rejected'
                          ? 'Ditolak / Revisi'
                          : 'Menunggu ACC'
                    }}
                  </span>
                </div>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {{ cert.organizer || '-' }} &bull; Diunggah: {{ new Date(cert.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) }}
                </p>
                <div class="flex flex-wrap gap-1.5 mt-1.5">
                  <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                    {{ cert.certificate_type || 'Lomba / Kejuaraan' }}
                  </span>
                  <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                    {{ cert.competition_category || 'Individu' }}
                  </span>
                  <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                    {{ cert.level || '-' }}
                  </span>
                  <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    {{ cert.rank || '-' }}
                  </span>
                </div>
              </div>
              <a
                v-if="cert.image_url"
                :href="cert.image_url"
                target="_blank"
                rel="noopener noreferrer"
                class="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <i class="fa-solid fa-up-right-from-square text-[10px]"></i>
                <span>Buka Penuh</span>
              </a>
            </div>
            <img
              v-if="cert.image_url"
              :src="cert.image_url"
              :alt="cert.title || 'Sertifikat'"
              class="w-full max-h-72 object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <!-- Tombol ACC / Tolak Sertifikat (jelas & mudah dibaca) -->
            <div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
              <button
                v-if="cert.status === 'approved'"
                type="button"
                @click="handleSetCertStatus(cert, 'pending')"
                :disabled="updatingIds[`cert-${cert.id}`]"
                class="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <i class="fa-solid fa-rotate-left text-xs"></i>
                <span>Batalkan ACC</span>
              </button>
              <template v-else>
                <button
                  v-if="cert.status !== 'rejected'"
                  type="button"
                  @click="handleSetCertStatus(cert, 'rejected')"
                  :disabled="updatingIds[`cert-${cert.id}`]"
                  class="px-3.5 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <i class="fa-solid fa-xmark text-xs"></i>
                  <span>Tolak / Minta Revisi</span>
                </button>
                <button
                  type="button"
                  @click="handleSetCertStatus(cert, 'approved')"
                  :disabled="updatingIds[`cert-${cert.id}`]"
                  class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <i class="fa-solid fa-check text-xs"></i>
                  <span>ACC Sertifikat</span>
                </button>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Tandai Hasil Seleksi SNBP -->
    <div
      v-if="snbpModalStudent"
      @click.self="snbpModalStudent = null"
      class="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/60 dark:bg-emerald-950/30 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <span class="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <i class="fa-solid fa-trophy text-sm"></i>
            </span>
            <div>
              <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">
                Hasil Seleksi SNBP
              </h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                {{ snbpModalStudent.users?.nama }} ({{ snbpModalStudent.users?.kelas || '-' }})
              </p>
            </div>
          </div>
          <button
            type="button"
            @click="snbpModalStudent = null"
            class="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="p-5 space-y-3">
          <label
            class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors"
            :class="snbpResultInput === 'passed' && snbpChoiceInput === 1
              ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'"
            @click="snbpResultInput = 'passed'; snbpChoiceInput = 1"
          >
            <input type="radio" :checked="snbpResultInput === 'passed' && snbpChoiceInput === 1" class="mt-1 accent-emerald-600" />
            <div class="min-w-0">
              <p class="text-sm font-bold text-emerald-800 dark:text-emerald-300">Lolos Pilihan 1</p>
              <p class="text-xs text-slate-500 dark:text-slate-400 truncate">{{ getSnbpChoiceInfo(snbpModalStudent, 1) }}</p>
            </div>
          </label>

          <label
            class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors"
            :class="snbpResultInput === 'passed' && snbpChoiceInput === 2
              ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'"
            @click="snbpResultInput = 'passed'; snbpChoiceInput = 2"
          >
            <input type="radio" :checked="snbpResultInput === 'passed' && snbpChoiceInput === 2" class="mt-1 accent-emerald-600" />
            <div class="min-w-0">
              <p class="text-sm font-bold text-emerald-800 dark:text-emerald-300">Lolos Pilihan 2</p>
              <p class="text-xs text-slate-500 dark:text-slate-400 truncate">{{ getSnbpChoiceInfo(snbpModalStudent, 2) }}</p>
            </div>
          </label>

          <label
            class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors"
            :class="snbpResultInput === 'failed'
              ? 'border-slate-500 bg-slate-100 dark:bg-slate-800'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'"
            @click="snbpResultInput = 'failed'"
          >
            <input type="radio" :checked="snbpResultInput === 'failed'" class="mt-1 accent-slate-600" />
            <div>
              <p class="text-sm font-bold text-slate-800 dark:text-slate-200">Tidak Lolos SNBP</p>
              <p class="text-xs text-slate-500 dark:text-slate-400">Siswa belum berhasil lolos pada seleksi SNBP</p>
            </div>
          </label>

          <label
            class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors"
            :class="snbpResultInput === 'pending'
              ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/30'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'"
            @click="snbpResultInput = 'pending'"
          >
            <input type="radio" :checked="snbpResultInput === 'pending'" class="mt-1 accent-amber-600" />
            <div>
              <p class="text-sm font-bold text-amber-800 dark:text-amber-300">Belum Diumumkan</p>
              <p class="text-xs text-slate-500 dark:text-slate-400">Reset status hasil seleksi SNBP</p>
            </div>
          </label>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-3">
            <button
              v-if="snbpModalStudent.snbp_result && snbpModalStudent.snbp_result !== 'pending'"
              type="button"
              @click="resetSnbpResult"
              :disabled="isSubmittingSnbp"
              class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              title="Batalkan status lolos/tidak lolos bila salah pencet"
            >
              <i class="fa-solid fa-rotate-left text-xs"></i>
              <span>Batalkan Status</span>
            </button>
            <div v-else></div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                @click="snbpModalStudent = null"
                class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                @click="submitSnbpResult"
                :disabled="isSubmittingSnbp"
                class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <i v-if="isSubmittingSnbp" class="fa-solid fa-spinner fa-spin"></i>
                <span>Simpan Hasil SNBP</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Tandai Mengundurkan Diri -->
    <div
      v-if="withdrawModalStudent"
      @click.self="withdrawModalStudent = null"
      class="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/70 shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-rose-100 dark:border-slate-800 bg-rose-50/70 dark:bg-rose-950/30 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <span class="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <i class="fa-solid fa-user-xmark text-sm"></i>
            </span>
            <div>
              <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">
                Tandai Mengundurkan Diri
              </h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                {{ withdrawModalStudent.users?.nama }} ({{ withdrawModalStudent.users?.kelas || '-' }})
              </p>
            </div>
          </div>
          <button
            type="button"
            @click="withdrawModalStudent = null"
            class="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 text-slate-500 flex items-center justify-center"
          >
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="p-5 space-y-4">
          <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Siswa yang ditandai <strong>Mengundurkan Diri</strong> akan dikunci pilihan PTN/Prodinya, namun <strong>tetap wajib mengisi nilai rapor</strong> untuk keperluan arsip BK.
          </p>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Alasan Mengundurkan Diri (Opsional)
            </label>
            <input
              v-model="withdrawReasonInput"
              type="text"
              placeholder="Contoh: Memilih Sekolah Kedinasan / PTS / Gap Year"
              class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              @click="withdrawModalStudent = null"
              class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="button"
              @click="submitWithdrawal"
              :disabled="isSubmittingWithdraw"
              class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
            >
              <i v-if="isSubmittingWithdraw" class="fa-solid fa-spinner fa-spin"></i>
              <span>Simpan Status Mundur</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Preview Foto Kartu KIP Siswa -->
    <div
      v-if="kipModalStudent"
      @click.self="closeKipModal"
      class="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div class="w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h3 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate">
              Foto Kartu KIP &bull; {{ kipModalStudent.users?.nama }}
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Kelas {{ kipModalStudent.users?.kelas || '-' }}
              <template v-if="kipModalStudent.kip_uploaded_at">
                &bull; Diunggah {{ new Date(kipModalStudent.kip_uploaded_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) }}
              </template>
            </p>
          </div>
          <button
            type="button"
            @click="closeKipModal"
            class="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-4">
          <img
            v-if="kipModalStudent.kip_photo_url"
            :src="kipModalStudent.kip_photo_url"
            :alt="'Foto KIP ' + (kipModalStudent.users?.nama || '')"
            class="w-full max-h-[60vh] object-contain rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-900"
          />
          <div class="flex justify-end gap-2">
            <a
              v-if="kipModalStudent.kip_photo_url"
              :href="kipModalStudent.kip_photo_url"
              target="_blank"
              rel="noopener noreferrer"
              class="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <i class="fa-solid fa-up-right-from-square text-xs"></i>
              <span>Buka Penuh</span>
            </a>
            <button
              type="button"
              @click="closeKipModal"
              class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Custom UI Confirm Modal & Toast -->
    <ConfirmModal ref="confirmModal" />
    <Toast ref="toast" />
  </div>
</template>
