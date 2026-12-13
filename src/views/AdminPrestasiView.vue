<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import PublicNavbar from '@/components/PublicNavbar.vue'
import AdminOnlyGuard from '@/components/AdminOnlyGuard.vue'
import Toast from '@/components/Toast.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import { useAuthStore } from '@/stores/auth'
import { useSessionsStore } from '@/stores/sessions'
import {
  useAchievementsStore,
  CERTIFICATE_TYPES,
  COMPETITION_CATEGORIES,
  ACHIEVEMENT_LEVELS,
  ACHIEVEMENT_RANKS
} from '@/stores/achievements'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { getOptimizedImageUrl } from '@/lib/imageOptimizer'

const authStore = useAuthStore()
const sessionsStore = useSessionsStore()
const achievementsStore = useAchievementsStore()
const toast = ref(null)
const confirmModal = ref(null)

const isPrestasiSessionOpen = computed(() => sessionsStore.isSessionOpen('prestasi'))
const isTogglingPrestasiSession = computed(() => Boolean(sessionsStore.isUpdating.prestasi))

// Filter
const searchQuery = ref('')
const filterType = ref('ALL')
const filterCategory = ref('ALL')
const filterLevel = ref('ALL')
const filterRank = ref('ALL')
const filterStatus = ref('ALL')
const filterClass = ref('ALL')
const lightboxUrl = ref('')

// Modal Tambah Prestasi oleh Guru BK (bebas > 3 sertifikat per siswa)
const isAddModalOpen = ref(false)
const allStudents = ref([])
const studentSearch = ref('')
const selectedStudentId = ref('')
const formCertificateType = ref('Lomba / Kejuaraan')
const formCompetitionCategory = ref('Individu')
const formTitle = ref('')
const formOrganizer = ref('')
const formLevel = ref('Kabupaten/Kota')
const formRank = ref('Juara 1')
const formFile = ref(null)
const formPreviewUrl = ref('')
const isSavingAdmin = ref(false)

const DEFAULT_RANK_BY_TYPE = {
  'Lomba / Kejuaraan': 'Juara 1',
  Organisasi: 'Pengurus / Anggota',
  Seminar: 'Peserta',
  Kursus: 'Lulusan / Tersertifikasi',
  Khusus: 'Penghargaan Khusus'
}

watch(formCertificateType, (newType, oldType) => {
  const prevDefault = DEFAULT_RANK_BY_TYPE[oldType]
  if (!formRank.value || formRank.value === prevDefault) {
    formRank.value = DEFAULT_RANK_BY_TYPE[newType] || 'Peserta'
  }
})

// Modal Tolak Sertifikat (opsional catatan alasan)
const rejectTarget = ref(null)
const rejectReason = ref('')

const stats = computed(() => {
  const list = achievementsStore.allCertificates || []
  return {
    total: list.length,
    pending: list.filter((c) => (c.status || 'pending') === 'pending').length,
    approved: list.filter((c) => c.status === 'approved').length,
    rejected: list.filter((c) => c.status === 'rejected').length
  }
})

const availableClasses = computed(() => {
  const set = new Set()
  for (const c of achievementsStore.allCertificates || []) {
    const certType = c.certificate_type || 'Lomba / Kejuaraan'
    const certCategory = c.competition_category || 'Individu'
    if (filterType.value !== 'ALL' && certType !== filterType.value) continue
    if (filterCategory.value !== 'ALL' && certCategory !== filterCategory.value) continue
    if (filterLevel.value !== 'ALL' && (c.level || '') !== filterLevel.value) continue
    if (filterRank.value !== 'ALL' && (c.rank || '') !== filterRank.value) continue
    if (filterStatus.value !== 'ALL' && (c.status || 'pending') !== filterStatus.value) continue
    const cls = String(c.users?.kelas || '').trim()
    if (cls && cls !== '-') set.add(cls)
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }))
})

watch(availableClasses, (classes) => {
  if (filterClass.value !== 'ALL' && !classes.includes(filterClass.value)) {
    filterClass.value = 'ALL'
  }
})

const filteredCertificates = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (achievementsStore.allCertificates || []).filter((c) => {
    const certType = c.certificate_type || 'Lomba / Kejuaraan'
    const certCategory = c.competition_category || 'Individu'
    if (filterType.value !== 'ALL' && certType !== filterType.value) return false
    if (filterCategory.value !== 'ALL' && certCategory !== filterCategory.value) return false
    if (filterLevel.value !== 'ALL' && (c.level || '') !== filterLevel.value) return false
    if (filterRank.value !== 'ALL' && (c.rank || '') !== filterRank.value) return false
    if (filterStatus.value !== 'ALL' && (c.status || 'pending') !== filterStatus.value) return false
    if (filterClass.value !== 'ALL' && String(c.users?.kelas || '').trim() !== filterClass.value) return false
    if (q) {
      const hay = `${c.title || ''} ${c.organizer || ''} ${certType} ${certCategory} ${c.level || ''} ${c.rank || ''} ${c.users?.nama || ''} ${c.users?.nis || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

const filteredStudentOptions = computed(() => {
  const q = studentSearch.value.trim().toLowerCase()
  const list = allStudents.value || []
  if (!q) return list.slice(0, 40)
  return list.filter((s) =>
    `${s.nama || ''} ${s.nis || ''} ${s.kelas || ''}`.toLowerCase().includes(q)
  ).slice(0, 40)
})

async function loadStudents() {
  if (!isSupabaseConfigured || !supabase) return
  try {
    const rows = []
    let from = 0
    while (true) {
      const { data, error } = await supabase
        .from('users')
        .select('id, nama, nis, kelas')
        .eq('role', 'siswa')
        .order('nama', { ascending: true })
        .range(from, from + 999)
      if (error || !data || data.length === 0) break
      rows.push(...data)
      if (data.length < 1000) break
      from += 1000
    }
    allStudents.value = rows
  } catch {
    allStudents.value = []
  }
}

onMounted(async () => {
  if (authStore.userRole === 'admin') {
    await Promise.all([
      sessionsStore.fetchSessions(),
      achievementsStore.fetchAllCertificates(),
      loadStudents()
    ])
  }
})

async function handleTogglePrestasiSession() {
  const nextOpen = !isPrestasiSessionOpen.value
  const ok = await confirmModal.value?.open({
    title: nextOpen ? 'Buka Sesi Pengisian Prestasi?' : 'Tutup Sesi Pengisian Prestasi?',
    message: nextOpen
      ? 'Setelah dibuka, siswa dapat mengisi dan mengunggah sertifikat prestasi (maks. 3 sertifikat).'
      : 'Setelah ditutup, halaman Prestasi tetap dapat dibuka siswa untuk melihat data mereka, tetapi mereka tidak bisa mengisi atau mengunggah sertifikat baru.',
    confirmText: nextOpen ? 'Buka Sesi' : 'Tutup Sesi',
    cancelText: 'Batal',
    type: nextOpen ? 'info' : 'warning'
  })
  if (!ok) return

  const res = await sessionsStore.setSessionOpen('prestasi', nextOpen)
  if (res.success) {
    toast.value?.show(
      nextOpen ? 'Sesi pengisian prestasi berhasil dibuka.' : 'Sesi pengisian prestasi berhasil ditutup.',
      'success'
    )
  } else {
    toast.value?.show(res.message || 'Gagal mengubah status sesi.', 'error')
  }
}

function openAddModal() {
  studentSearch.value = ''
  selectedStudentId.value = ''
  formCertificateType.value = 'Lomba / Kejuaraan'
  formCompetitionCategory.value = 'Individu'
  formTitle.value = ''
  formOrganizer.value = ''
  formLevel.value = 'Kabupaten/Kota'
  formRank.value = 'Juara 1'
  clearFormFile()
  isAddModalOpen.value = true
}

function onAdminFileChange(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (file.size > 5 * 1024 * 1024) {
    toast.value?.show('Ukuran berkas maksimal 5 MB!', 'error')
    return
  }
  formFile.value = file
  if (formPreviewUrl.value) URL.revokeObjectURL(formPreviewUrl.value)
  formPreviewUrl.value = URL.createObjectURL(file)
}

function clearFormFile() {
  formFile.value = null
  if (formPreviewUrl.value) {
    URL.revokeObjectURL(formPreviewUrl.value)
    formPreviewUrl.value = ''
  }
}

async function handleAdminAddSubmit() {
  if (!selectedStudentId.value || !formTitle.value.trim() || !formOrganizer.value.trim() || !formFile.value) {
    toast.value?.show('Siswa, nama kejuaraan / kegiatan, penyelenggara, dan foto sertifikat wajib diisi!', 'error')
    return
  }

  isSavingAdmin.value = true
  const res = await achievementsStore.adminAddCertificate({
    studentId: selectedStudentId.value,
    title: formTitle.value,
    organizer: formOrganizer.value,
    level: formLevel.value,
    rank: formRank.value,
    certificateType: formCertificateType.value,
    competitionCategory: formCompetitionCategory.value,
    file: formFile.value,
    status: 'approved'
  })
  isSavingAdmin.value = false

  if (res.success) {
    toast.value?.show(res.message, 'success')
    isAddModalOpen.value = false
    clearFormFile()
  } else {
    toast.value?.show(res.message || 'Gagal menambahkan prestasi.', 'error')
  }
}

async function handleApprove(cert) {
  const res = await achievementsStore.updateCertificateStatus(cert.id, 'approved')
  if (res.success) toast.value?.show(res.message, 'success')
  else toast.value?.show(res.message || 'Gagal memvalidasi sertifikat.', 'error')
}

function openRejectModal(cert) {
  rejectTarget.value = cert
  rejectReason.value = cert.rejection_reason || ''
}

async function confirmReject() {
  if (!rejectTarget.value) return
  const res = await achievementsStore.updateCertificateStatus(
    rejectTarget.value.id,
    'rejected',
    rejectReason.value
  )
  rejectTarget.value = null
  rejectReason.value = ''
  if (res.success) toast.value?.show(res.message, 'success')
  else toast.value?.show(res.message || 'Gagal menolak sertifikat.', 'error')
}

async function handleDelete(cert) {
  const ok = await confirmModal.value?.open({
    title: 'Hapus Permanen Sertifikat?',
    message: `Sertifikat "${cert.title}" milik ${cert.users?.nama || 'siswa'} beserta foto di Cloudinary akan dihapus permanen.`,
    confirmText: 'Ya, Hapus Permanen',
    cancelText: 'Batal',
    type: 'danger'
  })
  if (!ok) return

  const res = await achievementsStore.deleteCertificate(cert.id)
  if (res.success) toast.value?.show(res.message, 'success')
  else toast.value?.show(res.message || 'Gagal menghapus sertifikat.', 'error')
}
</script>

<template>
  <div class="min-h-screen w-full max-w-full overflow-x-clip bg-[#F8FAFC] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans flex flex-col">
    <PublicNavbar />
    <Toast ref="toast" />
    <ConfirmModal ref="confirmModal" />

    <AdminOnlyGuard v-if="authStore.userRole !== 'admin'" />

    <main v-else class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <!-- Bento Top Row: Header (6 cols) + 4 KPI Tiles (6 cols) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <section class="lg:col-span-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <p class="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-400">
              Validasi Prestasi &bull; Guru BK &amp; Admin
            </p>
            <h1 class="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white tracking-tight mt-1">
              Data Prestasi &amp; Sertifikat
            </h1>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Validasi (ACC / Tolak) sertifikat unggahan siswa dan tambahkan sertifikat tambahan jika kuota mandiri siswa (3 sertifikat) sudah penuh.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              @click="openAddModal"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <i class="fa-solid fa-plus text-xs"></i>
              <span>Tambah Prestasi Siswa</span>
            </button>

            <div
              class="flex items-center gap-2 rounded-xl border px-2.5 py-1 min-h-[40px]"
              :class="isPrestasiSessionOpen
                ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
                : 'border-rose-200 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30'"
            >
              <span
                class="inline-flex items-center gap-1.5 text-xs font-bold px-1"
                :class="isPrestasiSessionOpen ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'"
              >
                <span class="w-2 h-2 rounded-full" :class="isPrestasiSessionOpen ? 'bg-emerald-500' : 'bg-rose-500'"></span>
                <span>{{ isPrestasiSessionOpen ? 'Sesi Dibuka' : 'Sesi Ditutup' }}</span>
              </span>
              <button
                type="button"
                :disabled="isTogglingPrestasiSession"
                @click="handleTogglePrestasiSession"
                class="px-3 py-1.5 rounded-lg text-xs font-bold text-white transition-colors disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                :class="isPrestasiSessionOpen ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'"
              >
                <i v-if="isTogglingPrestasiSession" class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
                <i v-else :class="isPrestasiSessionOpen ? 'fa-solid fa-lock' : 'fa-solid fa-lock-open'" aria-hidden="true"></i>
                <span>{{ isPrestasiSessionOpen ? 'Tutup Sesi' : 'Buka Sesi' }}</span>
              </button>
            </div>
          </div>
        </section>

        <!-- 4 Bento KPI Tiles (2x2) -->
        <section aria-label="Statistik Prestasi" class="lg:col-span-6 grid grid-cols-2 gap-3 sm:gap-4">
          <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
            <p class="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Prestasi</p>
            <p class="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-2 tabular-nums">{{ stats.total }}</p>
          </div>
          <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
            <p class="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">Menunggu ACC</p>
            <p class="font-display text-2xl sm:text-3xl font-extrabold text-amber-700 dark:text-amber-400 mt-2 tabular-nums">{{ stats.pending }}</p>
          </div>
          <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
            <p class="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Disetujui (ACC)</p>
            <p class="font-display text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-2 tabular-nums">{{ stats.approved }}</p>
          </div>
          <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
            <p class="font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">Ditolak</p>
            <p class="font-display text-2xl sm:text-3xl font-extrabold text-rose-700 dark:text-rose-400 mt-2 tabular-nums">{{ stats.rejected }}</p>
          </div>
        </section>
      </div>

      <!-- Filter -->
      <section class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="relative sm:col-span-2 lg:col-span-2">
            <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Cari siswa, kegiatan, penyelenggara..."
              class="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>

          <select
            v-model="filterType"
            class="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="ALL">Semua Jenis Sertifikat</option>
            <option v-for="ctype in CERTIFICATE_TYPES" :key="ctype" :value="ctype">{{ ctype }}</option>
          </select>

          <select
            v-model="filterCategory"
            class="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="ALL">Semua Kategori (Individu / Kelompok)</option>
            <option v-for="cat in COMPETITION_CATEGORIES" :key="cat" :value="cat">{{ cat }}</option>
          </select>

          <select
            v-model="filterLevel"
            class="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="ALL">Semua Tingkat</option>
            <option v-for="lvl in ACHIEVEMENT_LEVELS" :key="lvl" :value="lvl">{{ lvl }}</option>
          </select>

          <select
            v-model="filterRank"
            class="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="ALL">Semua Peringkat / Peran</option>
            <option v-for="rk in ACHIEVEMENT_RANKS" :key="rk" :value="rk">{{ rk }}</option>
          </select>

          <select
            v-model="filterClass"
            class="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="ALL">Semua Kelas</option>
            <option v-for="cls in availableClasses" :key="cls" :value="cls">{{ cls }}</option>
          </select>

          <select
            v-model="filterStatus"
            class="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
          >
            <option value="ALL">Semua Status</option>
            <option value="pending">Menunggu ACC</option>
            <option value="approved">Disetujui (ACC)</option>
            <option value="rejected">Ditolak</option>
          </select>
        </div>

        <!-- Daftar Prestasi -->
        <div v-if="achievementsStore.isLoading && stats.total === 0" class="py-12 text-center text-slate-400 text-sm">
          <i class="fa-solid fa-spinner fa-spin mr-2"></i> Memuat data prestasi...
        </div>

        <div v-else-if="filteredCertificates.length === 0" class="py-12 text-center text-slate-400 text-sm">
          Tidak ada data prestasi yang sesuai dengan filter.
        </div>

        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <article
            v-for="cert in filteredCertificates"
            :key="cert.id"
            class="rounded-[20px] border bg-slate-50/50 dark:bg-slate-800/40 overflow-hidden flex flex-col hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            :class="cert.status === 'approved'
              ? 'border-emerald-200 dark:border-emerald-800/70'
              : cert.status === 'rejected'
                ? 'border-rose-200 dark:border-rose-800/70'
                : 'border-slate-200 dark:border-slate-800'"
          >
            <div class="relative h-44 bg-slate-900 cursor-pointer" @click="lightboxUrl = cert.image_url">
              <img :src="getOptimizedImageUrl(cert.image_url, 600)" :alt="cert.title" loading="lazy" class="w-full h-full object-cover" />
              <span
                class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shadow-xs"
                :class="cert.status === 'approved'
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : cert.status === 'rejected'
                    ? 'bg-rose-600 text-white border-rose-500'
                    : 'bg-amber-500 text-slate-950 border-amber-400'"
              >
                {{ cert.status === 'approved' ? 'Disetujui (ACC)' : cert.status === 'rejected' ? 'Ditolak' : 'Menunggu ACC' }}
              </span>
            </div>

            <div class="p-4 flex-1 flex flex-col justify-between gap-3">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span class="font-bold text-slate-800 dark:text-slate-200 truncate">
                    {{ cert.users?.nama || 'Siswa' }}
                  </span>
                  <span class="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-[11px] font-semibold shrink-0">
                    {{ cert.users?.kelas || '-' }}
                  </span>
                </div>

                <h3 class="font-bold text-sm text-slate-900 dark:text-white line-clamp-2">
                  {{ cert.title }}
                </h3>
                <p class="text-xs text-slate-600 dark:text-slate-300 truncate">
                  <i class="fa-solid fa-building-columns text-slate-400 mr-1"></i>{{ cert.organizer || '-' }}
                </p>
                <div class="flex flex-wrap gap-1.5 pt-0.5">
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
                <p
                  v-if="cert.status === 'rejected' && cert.rejection_reason"
                  class="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800"
                >
                  <strong>Alasan ditolak:</strong> {{ cert.rejection_reason }}
                </p>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70">
                <div class="flex items-center gap-1.5">
                  <button
                    v-if="cert.status !== 'approved'"
                    type="button"
                    @click="handleApprove(cert)"
                    class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <i class="fa-solid fa-check mr-1"></i>ACC
                  </button>
                  <button
                    v-if="cert.status !== 'rejected'"
                    type="button"
                    @click="openRejectModal(cert)"
                    class="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 dark:bg-amber-950 dark:text-amber-200 text-xs font-bold cursor-pointer"
                  >
                    <i class="fa-solid fa-xmark mr-1"></i>Tolak
                  </button>
                </div>

                <button
                  type="button"
                  @click="handleDelete(cert)"
                  class="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  title="Hapus permanen data & foto"
                >
                  <i class="fa-solid fa-trash-can"></i>
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>
    </main>

    <!-- Modal Tambah Prestasi oleh Guru BK -->
    <div
      v-if="isAddModalOpen"
      @click.self="isAddModalOpen = false"
      class="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white">Tambah Prestasi Siswa</h2>
            <p class="text-xs text-slate-500">Guru BK / Admin dapat menambahkan lebih dari 3 sertifikat dan langsung berstatus ACC.</p>
          </div>
          <button type="button" @click="isAddModalOpen = false" class="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 flex items-center justify-center cursor-pointer">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form @submit.prevent="handleAdminAddSubmit" class="space-y-3.5">
          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Cari &amp; Pilih Siswa</label>
            <input
              v-model="studentSearch"
              type="text"
              placeholder="Ketik nama, NIS, atau kelas siswa..."
              class="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm mb-2"
            />
            <select
              v-model="selectedStudentId"
              required
              class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            >
              <option value="" disabled>-- Pilih Siswa --</option>
              <option v-for="s in filteredStudentOptions" :key="s.id" :value="s.id">
                {{ s.nama }} ({{ s.kelas || '-' }} • NIS: {{ s.nis || '-' }})
              </option>
            </select>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Jenis Sertifikat</label>
              <select v-model="formCertificateType" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
                <option v-for="ctype in CERTIFICATE_TYPES" :key="ctype" :value="ctype">{{ ctype }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {{ formCertificateType === 'Lomba / Kejuaraan' ? 'Kategori Lomba' : 'Kategori Kepesertaan' }}
              </label>
              <div class="grid grid-cols-2 gap-2">
                <button
                  v-for="cat in COMPETITION_CATEGORIES"
                  :key="cat"
                  type="button"
                  @click="formCompetitionCategory = cat"
                  class="px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  :class="formCompetitionCategory === cat
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/70'"
                >
                  <i :class="cat === 'Individu' ? 'fa-solid fa-user' : 'fa-solid fa-users'"></i>
                  <span>{{ cat }}</span>
                </button>
              </div>
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {{ formCertificateType === 'Lomba / Kejuaraan' ? 'Nama Kejuaraan' : 'Nama Kegiatan / Sertifikat' }}
            </label>
            <input v-model="formTitle" type="text" required placeholder="Contoh: Juara 1 OSN Biologi / Ketua OSIS" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Penyelenggara</label>
            <input v-model="formOrganizer" type="text" required placeholder="Contoh: Puspresnas Kemendikbud" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Tingkat</label>
              <select v-model="formLevel" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
                <option v-for="lvl in ACHIEVEMENT_LEVELS" :key="lvl" :value="lvl">{{ lvl }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Peringkat / Peran</label>
              <select v-model="formRank" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
                <option v-for="rk in ACHIEVEMENT_RANKS" :key="rk" :value="rk">{{ rk }}</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Foto Sertifikat (Maks. 5 MB)</label>
            <div v-if="formPreviewUrl" class="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900">
              <img :src="formPreviewUrl" alt="Preview" class="w-full h-36 object-contain" />
              <button type="button" @click="clearFormFile" class="absolute top-2 right-2 w-7 h-7 rounded-full bg-rose-600 text-white text-xs flex items-center justify-center cursor-pointer">
                <i class="fa-solid fa-xmark"></i>
              </button>
            </div>
            <input
              v-else
              type="file"
              accept="image/png, image/jpeg, image/jpg, image/webp"
              @change="onAdminFileChange"
              class="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-sky-50 file:text-[#0284C7] cursor-pointer"
            />
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button type="button" @click="isAddModalOpen = false" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer">
              Batal
            </button>
            <button
              type="submit"
              :disabled="isSavingAdmin"
              class="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <i v-if="isSavingAdmin" class="fa-solid fa-spinner fa-spin"></i>
              <span>{{ isSavingAdmin ? 'Menyimpan...' : 'Simpan & ACC' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Tolak Sertifikat -->
    <div
      v-if="rejectTarget"
      @click.self="rejectTarget = null"
      class="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
        <h3 class="text-base font-bold text-slate-900 dark:text-white">Tolak Sertifikat Prestasi?</h3>
        <p class="text-xs text-slate-600 dark:text-slate-400">
          Sertifikat <strong>{{ rejectTarget.title }}</strong> akan ditandai <strong>Ditolak</strong> agar siswa dapat melihat alasan dan menghapus/mengunggah ulang perbaikannya.
        </p>
        <div>
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Alasan Penolakan (Opsional)</label>
          <input
            v-model="rejectReason"
            type="text"
            placeholder="Contoh: Foto buram / tidak terbaca, silakan unggah ulang"
            class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
          />
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" @click="rejectTarget = null" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer">
            Batal
          </button>
          <button type="button" @click="confirmReject" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer">
            Tolak Sertifikat
          </button>
        </div>
      </div>
    </div>

    <!-- Lightbox -->
    <div
      v-if="lightboxUrl"
      @click.self="lightboxUrl = ''"
      class="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div class="relative max-w-3xl max-h-[90vh]">
        <button
          type="button"
          @click="lightboxUrl = ''"
          class="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-white text-slate-900 font-bold shadow-lg flex items-center justify-center cursor-pointer"
        >
          <i class="fa-solid fa-xmark"></i>
        </button>
        <img :src="lightboxUrl" alt="Preview Sertifikat" class="max-h-[85vh] rounded-2xl shadow-2xl object-contain" />
      </div>
    </div>
  </div>
</template>
