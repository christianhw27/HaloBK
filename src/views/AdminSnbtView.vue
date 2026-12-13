<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import * as XLSX from 'xlsx'
import PublicNavbar from '@/components/PublicNavbar.vue'
import AdminOnlyGuard from '@/components/AdminOnlyGuard.vue'
import Toast from '@/components/Toast.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import { useAuthStore } from '@/stores/auth'
import { useSessionsStore } from '@/stores/sessions'
import { useSnbtStore } from '@/stores/snbt'
import { getInstitutionLogo } from '@/lib/campusList'
import { getOptimizedImageUrl } from '@/lib/imageOptimizer'

const authStore = useAuthStore()
const sessionsStore = useSessionsStore()
const snbtStore = useSnbtStore()
const toast = ref(null)
const confirmModal = ref(null)

// Filter & View
const searchQuery = ref('')
const filterClass = ref('ALL')
const filterCampus = ref('ALL')
const filterStatus = ref('ALL')
const filterProof = ref('ALL')
const viewMode = ref('table') // 'table' | 'cards'

// Modal Detail & Edit Status
const detailTarget = ref(null)
const editStatus = ref('belum_diumumkan')
const editChoice = ref(1)
const editAcceptedCampus = ref('')
const editAcceptedMajor = ref('')
const editNotes = ref('')
const lightboxUrl = ref('')

const isSessionOpen = computed(() => sessionsStore.isSessionOpen('snbt'))
const isTogglingSession = computed(() => Boolean(sessionsStore.isUpdating.snbt))

const stats = computed(() => {
  const rows = snbtStore.allSubmissions || []
  return {
    total: rows.length,
    accepted: rows.filter((r) => r.accepted_status === 'diterima').length,
    pending: rows.filter((r) => (r.accepted_status || 'belum_diumumkan') === 'belum_diumumkan').length,
    rejected: rows.filter((r) => r.accepted_status === 'tidak_diterima').length,
    withProof: rows.filter((r) => Boolean(r.proof_url)).length
  }
})

const availableClasses = computed(() => {
  const set = new Set()
  for (const r of snbtStore.allSubmissions || []) {
    const cls = String(r.users?.kelas || '').trim()
    if (cls && cls !== '-') set.add(cls)
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }))
})

const availableCampuses = computed(() => {
  const set = new Set()
  for (const r of snbtStore.allSubmissions || []) {
    const list = [
      r.choice_1_campus,
      r.choice_2_campus,
      r.choice_3_campus,
      r.choice_4_campus,
      r.accepted_campus
    ]
    for (const c of list) {
      const clean = String(c || '').trim()
      if (clean && clean !== '-') set.add(clean)
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'))
})

watch(availableClasses, (classes) => {
  if (filterClass.value !== 'ALL' && !classes.includes(filterClass.value)) {
    filterClass.value = 'ALL'
  }
})

watch(availableCampuses, (campuses) => {
  if (filterCampus.value !== 'ALL' && !campuses.includes(filterCampus.value)) {
    filterCampus.value = 'ALL'
  }
})

function getRowChoices(row) {
  return [
    { priority: 1, campus: row.choice_1_campus || '', major: row.choice_1_major || '' },
    { priority: 2, campus: row.choice_2_campus || '', major: row.choice_2_major || '' },
    { priority: 3, campus: row.choice_3_campus || '', major: row.choice_3_major || '' },
    { priority: 4, campus: row.choice_4_campus || '', major: row.choice_4_major || '' }
  ]
}

const filteredSubmissions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (snbtStore.allSubmissions || []).filter((r) => {
    const cls = String(r.users?.kelas || '').trim()
    if (filterClass.value !== 'ALL' && cls !== filterClass.value) return false

    const status = r.accepted_status || 'belum_diumumkan'
    if (filterStatus.value !== 'ALL' && status !== filterStatus.value) return false

    if (filterProof.value === 'yes' && !r.proof_url) return false
    if (filterProof.value === 'no' && r.proof_url) return false

    if (filterCampus.value !== 'ALL') {
      const campuses = [
        r.choice_1_campus,
        r.choice_2_campus,
        r.choice_3_campus,
        r.choice_4_campus,
        r.accepted_campus
      ].map((c) => String(c || '').trim())
      if (!campuses.includes(filterCampus.value)) return false
    }

    if (q) {
      const hay = [
        r.users?.nama,
        r.users?.kelas,
        r.users?.nisn,
        r.choice_1_campus,
        r.choice_1_major,
        r.choice_2_campus,
        r.choice_2_major,
        r.choice_3_campus,
        r.choice_3_major,
        r.choice_4_campus,
        r.choice_4_major,
        r.accepted_campus,
        r.accepted_major,
        r.notes
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!hay.includes(q)) return false
    }

    return true
  })
})

onMounted(async () => {
  await Promise.all([
    sessionsStore.fetchSessions(),
    snbtStore.fetchAllSubmissions()
  ])
})

async function handleToggleSession() {
  const nextOpen = !isSessionOpen.value
  const ok = await confirmModal.value?.open({
    title: nextOpen ? 'Buka Sesi Pengisian SNBT?' : 'Tutup Sesi Pengisian SNBT?',
    message: nextOpen
      ? 'Setelah dibuka, siswa dapat mengisi 4 pilihan prodi, status diterima, dan mengunggah bukti SNBT.'
      : 'Setelah ditutup, halaman SNBT tetap bisa dibuka oleh siswa untuk melihat data, tetapi mereka tidak bisa mengisi, mengubah, atau mengunggah bukti.',
    confirmText: nextOpen ? 'Buka Sesi' : 'Tutup Sesi',
    cancelText: 'Batal',
    type: nextOpen ? 'info' : 'warning'
  })
  if (!ok) return

  const res = await sessionsStore.setSessionOpen('snbt', nextOpen)
  if (res.success) {
    toast.value?.show(
      nextOpen ? 'Sesi pengisian SNBT berhasil dibuka.' : 'Sesi pengisian SNBT berhasil ditutup.',
      'success'
    )
  } else {
    toast.value?.show(res.message || 'Gagal mengubah status sesi.', 'error')
  }
}

function getStatusBadge(status) {
  if (status === 'diterima') {
    return {
      label: 'Diterima',
      cls: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
    }
  }
  if (status === 'tidak_diterima') {
    return {
      label: 'Tidak Diterima',
      cls: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800'
    }
  }
  return {
    label: 'Belum Diumumkan',
    cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
  }
}

function openDetailModal(row) {
  detailTarget.value = row
  editStatus.value = row.accepted_status || 'belum_diumumkan'
  editChoice.value = row.accepted_choice || 1
  editAcceptedCampus.value = row.accepted_campus || ''
  editAcceptedMajor.value = row.accepted_major || ''
  editNotes.value = row.notes || ''
}

function onSelectEditChoice(priority) {
  editChoice.value = priority
  if (!detailTarget.value) return
  const found = getRowChoices(detailTarget.value).find((c) => c.priority === priority)
  if (found) {
    editAcceptedCampus.value = found.campus
    editAcceptedMajor.value = found.major
  }
}

async function handleSaveAdminEdit() {
  if (!detailTarget.value) return
  const res = await snbtStore.updateSubmissionAdmin(detailTarget.value.id, {
    accepted_status: editStatus.value,
    accepted_choice: editStatus.value === 'diterima' ? editChoice.value : null,
    accepted_campus: editStatus.value === 'diterima' ? editAcceptedCampus.value : null,
    accepted_major: editStatus.value === 'diterima' ? editAcceptedMajor.value : null,
    notes: editNotes.value
  })
  if (res.success) {
    detailTarget.value = res.data
    toast.value?.show(res.message || 'Data SNBT siswa berhasil diperbarui.', 'success')
  } else {
    toast.value?.show(res.message || 'Gagal memperbarui data SNBT.', 'error')
  }
}

async function handleDelete(row) {
  const ok = await confirmModal.value?.open({
    title: 'Hapus Data SNBT?',
    message: `Data SNBT milik "${row.users?.nama || 'Siswa'}" beserta lampiran buktinya akan dihapus permanen.`,
    confirmText: 'Hapus Permanen',
    cancelText: 'Batal',
    type: 'danger'
  })
  if (!ok) return

  const res = await snbtStore.deleteSubmission(row.id)
  if (res.success) {
    if (detailTarget.value?.id === row.id) detailTarget.value = null
    toast.value?.show(res.message || 'Data SNBT berhasil dihapus.', 'success')
  } else {
    toast.value?.show(res.message || 'Gagal menghapus data SNBT.', 'error')
  }
}

function resetFilters() {
  searchQuery.value = ''
  filterClass.value = 'ALL'
  filterCampus.value = 'ALL'
  filterStatus.value = 'ALL'
  filterProof.value = 'ALL'
}

function exportExcel() {
  const rows = filteredSubmissions.value
  if (!rows.length) {
    toast.value?.show('Tidak ada data SNBT untuk diekspor.', 'warning')
    return
  }

  const sheetData = rows.map((r, idx) => ({
    No: idx + 1,
    Nama: r.users?.nama || '-',
    Kelas: r.users?.kelas || '-',
    NISN: r.users?.nisn || '-',
    'Pilihan 1 PTN': r.choice_1_campus || '-',
    'Pilihan 1 Prodi': r.choice_1_major || '-',
    'Pilihan 2 PTN': r.choice_2_campus || '-',
    'Pilihan 2 Prodi': r.choice_2_major || '-',
    'Pilihan 3 PTN': r.choice_3_campus || '-',
    'Pilihan 3 Prodi': r.choice_3_major || '-',
    'Pilihan 4 PTN': r.choice_4_campus || '-',
    'Pilihan 4 Prodi': r.choice_4_major || '-',
    Status: getStatusBadge(r.accepted_status).label,
    'Diterima di Pilihan': r.accepted_status === 'diterima' && r.accepted_choice ? `Pilihan ${r.accepted_choice}` : '-',
    'PTN Diterima': r.accepted_status === 'diterima' ? (r.accepted_campus || '-') : '-',
    'Prodi Diterima': r.accepted_status === 'diterima' ? (r.accepted_major || '-') : '-',
    'Tautan Bukti': r.proof_url || '-',
    Catatan: r.notes || '-'
  }))

  const ws = XLSX.utils.json_to_sheet(sheetData)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Matriks SNBT')
  const safeYear = String(snbtStore.academicYear || '2025-2026').replace('/', '-')
  XLSX.writeFile(wb, `Rekap_Matriks_SNBT_${safeYear}.xlsx`)
  toast.value?.show('Rekap Excel SNBT berhasil diunduh.', 'success')
}
</script>

<template>
  <div class="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
    <PublicNavbar />
    <Toast ref="toast" />
    <ConfirmModal ref="confirmModal" />

    <AdminOnlyGuard v-if="authStore.userRole !== 'admin'" />

    <main v-else class="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">
        <!-- HEADER & KONTROL SESI -->
        <section class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 shadow-xs">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div class="flex items-start gap-3.5">
              <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                <i class="fa-solid fa-table-cells text-lg sm:text-xl" aria-hidden="true"></i>
              </div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h1 class="font-display font-bold text-lg sm:text-2xl text-slate-900 dark:text-white tracking-tight">
                    Data &amp; Matriks SNBT
                  </h1>
                  <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                    TA {{ snbtStore.academicYear }}
                  </span>
                </div>
                <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Pantau 4 pilihan program studi SNBT seluruh siswa, status penerimaan, dan lampiran bukti.
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2.5 shrink-0">
              <!-- Kontrol Buka / Tutup Sesi -->
              <div class="flex items-center gap-2 rounded-xl border px-2.5 py-1.5"
                :class="isSessionOpen
                  ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
                  : 'border-rose-200 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30'"
              >
                <span class="inline-flex items-center gap-1.5 text-xs font-bold px-1.5"
                  :class="isSessionOpen ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'"
                >
                  <span class="w-2 h-2 rounded-full" :class="isSessionOpen ? 'bg-emerald-500' : 'bg-rose-500'"></span>
                  <span>{{ isSessionOpen ? 'Sesi Dibuka' : 'Sesi Ditutup' }}</span>
                </span>
                <button
                  type="button"
                  :disabled="isTogglingSession"
                  @click="handleToggleSession"
                  class="px-3 py-1.5 rounded-lg text-xs font-bold text-white transition-colors disabled:opacity-60 inline-flex items-center gap-1.5"
                  :class="isSessionOpen ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'"
                >
                  <i v-if="isTogglingSession" class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
                  <i v-else :class="isSessionOpen ? 'fa-solid fa-lock' : 'fa-solid fa-lock-open'" aria-hidden="true"></i>
                  <span>{{ isSessionOpen ? 'Tutup Sesi' : 'Buka Sesi' }}</span>
                </button>
              </div>

              <button
                type="button"
                @click="exportExcel"
                class="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-colors inline-flex items-center gap-2"
              >
                <i class="fa-solid fa-file-excel" aria-hidden="true"></i>
                <span>Export Excel</span>
              </button>
            </div>
          </div>

          <!-- KPI CARDS -->
          <div class="grid grid-cols-2 md:grid-cols-5 gap-2.5 sm:gap-3 mt-5">
            <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850 p-3.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Siswa Terdata</p>
              <p class="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1">{{ stats.total }}</p>
            </div>
            <div class="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 p-3.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Diterima</p>
              <p class="text-2xl font-display font-bold text-emerald-700 dark:text-emerald-300 mt-1">{{ stats.accepted }}</p>
            </div>
            <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850 p-3.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Belum Diumumkan</p>
              <p class="text-2xl font-display font-bold text-slate-700 dark:text-slate-200 mt-1">{{ stats.pending }}</p>
            </div>
            <div class="rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/25 p-3.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">Tidak Diterima</p>
              <p class="text-2xl font-display font-bold text-rose-700 dark:text-rose-300 mt-1">{{ stats.rejected }}</p>
            </div>
            <div class="col-span-2 md:col-span-1 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-3.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Bukti Terlampir</p>
              <p class="text-2xl font-display font-bold text-indigo-700 dark:text-indigo-300 mt-1">{{ stats.withProof }}</p>
            </div>
          </div>
        </section>

        <!-- FILTER BAR -->
        <section class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-4 shadow-xs space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div class="sm:col-span-2 relative">
              <i class="fa-solid fa-magnifying-glass text-xs text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true"></i>
              <input
                v-model="searchQuery"
                type="text"
                placeholder="Cari nama, kelas, NISN, PTN, atau prodi..."
                class="w-full pl-9 pr-3 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>

            <select
              v-model="filterClass"
              class="px-3 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            >
              <option value="ALL">Semua Kelas</option>
              <option v-for="cls in availableClasses" :key="cls" :value="cls">Kelas {{ cls }}</option>
            </select>

            <select
              v-model="filterCampus"
              class="px-3 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            >
              <option value="ALL">Semua PTN</option>
              <option v-for="campus in availableCampuses" :key="campus" :value="campus">{{ campus }}</option>
            </select>

            <select
              v-model="filterStatus"
              class="px-3 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            >
              <option value="ALL">Semua Status</option>
              <option value="diterima">Diterima</option>
              <option value="belum_diumumkan">Belum Diumumkan</option>
              <option value="tidak_diterima">Tidak Diterima</option>
            </select>

            <select
              v-model="filterProof"
              class="px-3 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            >
              <option value="ALL">Semua Bukti</option>
              <option value="yes">Sudah Upload</option>
              <option value="no">Belum Upload</option>
            </select>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div class="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Menampilkan <strong class="text-slate-800 dark:text-slate-100">{{ filteredSubmissions.length }}</strong> siswa</span>
              <button
                v-if="searchQuery || filterClass !== 'ALL' || filterCampus !== 'ALL' || filterStatus !== 'ALL' || filterProof !== 'ALL'"
                type="button"
                @click="resetFilters"
                class="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
              >
                Reset filter
              </button>
            </div>

            <div class="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-850">
              <button
                type="button"
                @click="viewMode = 'table'"
                class="px-3 py-1 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                :class="viewMode === 'table' ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-2xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'"
              >
                <i class="fa-solid fa-table" aria-hidden="true"></i>
                <span>Matriks</span>
              </button>
              <button
                type="button"
                @click="viewMode = 'cards'"
                class="px-3 py-1 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                :class="viewMode === 'cards' ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-2xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'"
              >
                <i class="fa-solid fa-grip" aria-hidden="true"></i>
                <span>Kartu</span>
              </button>
            </div>
          </div>
        </section>

        <!-- LOADING -->
        <div v-if="snbtStore.isLoading" class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-500">
          <i class="fa-solid fa-spinner fa-spin text-indigo-600 text-xl mb-2" aria-hidden="true"></i>
          <p>Memuat matriks SNBT...</p>
        </div>

        <!-- EMPTY -->
        <div v-else-if="filteredSubmissions.length === 0" class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center">
          <div class="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center mx-auto mb-3">
            <i class="fa-solid fa-inbox text-xl" aria-hidden="true"></i>
          </div>
          <p class="font-display font-bold text-slate-800 dark:text-white">Belum ada data SNBT yang sesuai</p>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Data akan muncul setelah siswa mengisi 4 pilihan prodi melalui Portal SNBT.
          </p>
        </div>

        <!-- TABEL MATRIKS (MIRIP MATRIKS ELIGIBLE) -->
        <section v-else-if="viewMode === 'table'" class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[1160px] text-left border-collapse">
              <thead>
                <tr class="bg-slate-50 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th class="py-3 px-3 w-11 text-center sticky left-0 z-20 bg-slate-50 dark:bg-slate-850">No</th>
                  <th class="py-3 px-3 w-56 sticky left-11 z-20 bg-slate-50 dark:bg-slate-850 border-r border-slate-200/80 dark:border-slate-800">Siswa &amp; Kelas</th>
                  <th class="py-3 px-3 min-w-[165px]">Pilihan 1</th>
                  <th class="py-3 px-3 min-w-[165px]">Pilihan 2</th>
                  <th class="py-3 px-3 min-w-[165px]">Pilihan 3</th>
                  <th class="py-3 px-3 min-w-[165px]">Pilihan 4</th>
                  <th class="py-3 px-3 min-w-[175px]">Hasil / Diterima</th>
                  <th class="py-3 px-3 w-20 text-center">Bukti</th>
                  <th class="py-3 px-3 w-24 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <tr
                  v-for="(row, idx) in filteredSubmissions"
                  :key="row.id"
                  class="hover:bg-indigo-50/30 dark:hover:bg-slate-800/40 transition-colors align-top"
                >
                  <td class="py-3 px-3 text-center font-semibold text-slate-400 sticky left-0 z-10 bg-white dark:bg-slate-900">
                    {{ idx + 1 }}
                  </td>
                  <td class="py-3 px-3 sticky left-11 z-10 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800">
                    <p class="font-bold text-slate-900 dark:text-white leading-snug">{{ row.users?.nama || 'Tanpa Nama' }}</p>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Kelas {{ row.users?.kelas || '-' }}
                      <span v-if="row.users?.nisn"> • {{ row.users.nisn }}</span>
                    </p>
                  </td>

                  <td
                    v-for="ch in getRowChoices(row)"
                    :key="`${row.id}-c${ch.priority}`"
                    class="py-3 px-3"
                    :class="row.accepted_status === 'diterima' && row.accepted_choice === ch.priority ? 'bg-emerald-50/80 dark:bg-emerald-950/30' : ''"
                  >
                    <template v-if="ch.campus || ch.major">
                      <div class="flex items-start gap-2">
                        <img
                          v-if="ch.campus && getInstitutionLogo(ch.campus)"
                          :src="getInstitutionLogo(ch.campus)"
                          :alt="ch.campus"
                          class="w-5 h-5 rounded object-contain bg-white border border-slate-200 p-0.5 shrink-0 mt-0.5"
                        />
                        <div class="min-w-0">
                          <p class="font-bold text-slate-800 dark:text-slate-100 leading-snug">{{ ch.major || '-' }}</p>
                          <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">{{ ch.campus || '-' }}</p>
                          <span
                            v-if="row.accepted_status === 'diterima' && row.accepted_choice === ch.priority"
                            class="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200 text-[10px] font-bold"
                          >
                            <i class="fa-solid fa-check text-[9px]" aria-hidden="true"></i>
                            Diterima
                          </span>
                        </div>
                      </div>
                    </template>
                    <span v-else class="text-slate-300 dark:text-slate-600">-</span>
                  </td>

                  <td class="py-3 px-3">
                    <span
                      class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border"
                      :class="getStatusBadge(row.accepted_status).cls"
                    >
                      {{ getStatusBadge(row.accepted_status).label }}
                    </span>
                    <div v-if="row.accepted_status === 'diterima'" class="mt-1.5">
                      <p class="font-bold text-emerald-800 dark:text-emerald-300 leading-snug">{{ row.accepted_major || '-' }}</p>
                      <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{{ row.accepted_campus || '-' }}</p>
                    </div>
                  </td>

                  <td class="py-3 px-3 text-center">
                    <button
                      v-if="row.proof_url"
                      type="button"
                      @click="lightboxUrl = row.proof_url"
                      class="inline-flex flex-col items-center gap-1 group"
                      title="Lihat bukti"
                    >
                      <img
                        :src="getOptimizedImageUrl(row.proof_url, { width: 120 })"
                        alt="Bukti SNBT"
                        class="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 group-hover:scale-105 transition-transform"
                      />
                    </button>
                    <span v-else class="text-[11px] text-slate-400">-</span>
                  </td>

                  <td class="py-3 px-3">
                    <div class="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        @click="openDetailModal(row)"
                        class="w-8 h-8 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 dark:text-indigo-300 flex items-center justify-center transition-colors"
                        title="Lihat detail"
                      >
                        <i class="fa-solid fa-eye text-xs" aria-hidden="true"></i>
                      </button>
                      <button
                        type="button"
                        @click="handleDelete(row)"
                        class="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 dark:text-rose-300 flex items-center justify-center transition-colors"
                        title="Hapus data"
                      >
                        <i class="fa-solid fa-trash text-xs" aria-hidden="true"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- TAMPILAN KARTU -->
        <section v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          <article
            v-for="row in filteredSubmissions"
            :key="`card-${row.id}`"
            class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs flex flex-col gap-3"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="font-bold text-sm text-slate-900 dark:text-white truncate">{{ row.users?.nama || 'Tanpa Nama' }}</p>
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  Kelas {{ row.users?.kelas || '-' }}<span v-if="row.users?.nisn"> • {{ row.users.nisn }}</span>
                </p>
              </div>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0" :class="getStatusBadge(row.accepted_status).cls">
                {{ getStatusBadge(row.accepted_status).label }}
              </span>
            </div>

            <div class="space-y-1.5 text-xs">
              <div
                v-for="ch in getRowChoices(row)"
                :key="`${row.id}-mc${ch.priority}`"
                class="rounded-lg px-2.5 py-1.5 border flex items-start gap-2"
                :class="row.accepted_status === 'diterima' && row.accepted_choice === ch.priority
                  ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
                  : 'border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-850/50'"
              >
                <span class="font-bold text-indigo-600 dark:text-indigo-400 shrink-0">{{ ch.priority }}.</span>
                <div class="min-w-0 flex-1">
                  <p v-if="ch.campus || ch.major" class="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {{ ch.major || '-' }} <span class="font-normal text-slate-500">• {{ ch.campus || '-' }}</span>
                  </p>
                  <p v-else class="text-slate-400 italic">Tidak diisi</p>
                </div>
              </div>
            </div>

            <div class="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 mt-auto">
              <button
                v-if="row.proof_url"
                type="button"
                @click="lightboxUrl = row.proof_url"
                class="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline inline-flex items-center gap-1.5"
              >
                <i class="fa-solid fa-image" aria-hidden="true"></i>
                <span>Lihat Bukti</span>
              </button>
              <span v-else class="text-[11px] text-slate-400">Tanpa bukti</span>

              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  @click="openDetailModal(row)"
                  class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  Detail
                </button>
                <button
                  type="button"
                  @click="handleDelete(row)"
                  class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300"
                >
                  Hapus
                </button>
              </div>
            </div>
          </article>
        </section>
      </main>

      <!-- MODAL DETAIL & PERBARUI STATUS -->
      <div
        v-if="detailTarget"
        class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        @click="detailTarget = null"
      >
        <div
          class="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-4 sm:p-6 space-y-4"
          @click.stop
        >
          <div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 class="font-display font-bold text-lg text-slate-900 dark:text-white">
                {{ detailTarget.users?.nama || 'Detail Siswa SNBT' }}
              </h2>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                Kelas {{ detailTarget.users?.kelas || '-' }}
                <span v-if="detailTarget.users?.nisn"> • NISN {{ detailTarget.users.nisn }}</span>
              </p>
            </div>
            <button
              type="button"
              @click="detailTarget = null"
              class="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center"
              aria-label="Tutup modal"
            >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div
              v-for="ch in getRowChoices(detailTarget)"
              :key="`det-${ch.priority}`"
              class="rounded-xl border p-3 text-xs"
              :class="editStatus === 'diterima' && editChoice === ch.priority
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850'"
            >
              <p class="font-bold text-indigo-700 dark:text-indigo-300">Pilihan {{ ch.priority }}</p>
              <p class="font-semibold text-slate-900 dark:text-white mt-1">{{ ch.major || '-' }}</p>
              <p class="text-slate-500 dark:text-slate-400">{{ ch.campus || '-' }}</p>
            </div>
          </div>

          <div class="space-y-3 pt-1">
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-200">Perbarui Status Hasil (Admin)</label>
            <div class="grid grid-cols-3 gap-2">
              <button
                type="button"
                @click="editStatus = 'belum_diumumkan'"
                class="px-2.5 py-2 rounded-xl border text-xs font-bold"
                :class="editStatus === 'belum_diumumkan' ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'"
              >
                Belum Diumumkan
              </button>
              <button
                type="button"
                @click="editStatus = 'diterima'"
                class="px-2.5 py-2 rounded-xl border text-xs font-bold"
                :class="editStatus === 'diterima' ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'"
              >
                Diterima
              </button>
              <button
                type="button"
                @click="editStatus = 'tidak_diterima'"
                class="px-2.5 py-2 rounded-xl border text-xs font-bold"
                :class="editStatus === 'tidak_diterima' ? 'bg-rose-600 text-white border-rose-600' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'"
              >
                Tidak Diterima
              </button>
            </div>

            <div v-if="editStatus === 'diterima'" class="space-y-2.5">
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="p in [1, 2, 3, 4]"
                  :key="`pick-${p}`"
                  type="button"
                  @click="onSelectEditChoice(p)"
                  class="px-3 py-1.5 rounded-lg text-xs font-bold border"
                  :class="editChoice === p ? 'bg-emerald-600 text-white border-emerald-600' : 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'"
                >
                  Pilihan {{ p }}
                </button>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  v-model="editAcceptedCampus"
                  type="text"
                  placeholder="PTN Diterima"
                  class="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700"
                />
                <input
                  v-model="editAcceptedMajor"
                  type="text"
                  placeholder="Prodi Diterima"
                  class="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <textarea
              v-model="editNotes"
              rows="2"
              placeholder="Catatan..."
              class="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700"
            ></textarea>
          </div>

          <div v-if="detailTarget.proof_url" class="space-y-2">
            <p class="text-xs font-bold text-slate-700 dark:text-slate-200">Lampiran Bukti</p>
            <img
              :src="getOptimizedImageUrl(detailTarget.proof_url, { width: 900 })"
              alt="Bukti SNBT"
              class="w-full max-h-72 object-contain rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 cursor-zoom-in"
              @click="lightboxUrl = detailTarget.proof_url"
            />
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              @click="detailTarget = null"
              class="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Tutup
            </button>
            <button
              type="button"
              :disabled="snbtStore.isSaving"
              @click="handleSaveAdminEdit"
              class="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-60"
            >
              {{ snbtStore.isSaving ? 'Menyimpan...' : 'Simpan Perubahan' }}
            </button>
          </div>
        </div>
      </div>

      <!-- LIGHTBOX BUKTI -->
      <div
        v-if="lightboxUrl"
        class="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
        @click="lightboxUrl = ''"
      >
        <div class="relative max-w-4xl w-full" @click.stop>
          <button
            type="button"
            @click="lightboxUrl = ''"
            class="absolute -top-11 right-0 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            aria-label="Tutup pratinjau"
          >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
          <img
            :src="lightboxUrl"
            alt="Pratinjau Bukti SNBT"
            class="w-full max-h-[82vh] object-contain rounded-2xl bg-slate-900"
          />
        </div>
      </div>
  </div>
</template>
