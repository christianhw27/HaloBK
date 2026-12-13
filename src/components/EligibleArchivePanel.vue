<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useEligibleStore } from '@/stores/eligible'
import AppSelect from '@/components/AppSelect.vue'

const props = defineProps({
  isAdmin: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['open-detail', 'open-certs', 'open-snbp', 'toast'])

const eligibleStore = useEligibleStore()
const selectedYear = ref(null)
const searchQuery = ref('')
const classFilter = ref('ALL')
const statusFilter = ref('ALL') // 'ALL' | 'active' | 'withdrawn'
const snbpFilter = ref('ALL') // 'ALL' | 'passed' | 'failed' | 'pending'
const expandedRows = ref({})
const currentPage = ref(1)
const pageSize = ref('50') // '25' | '50' | '100' | 'ALL'

onMounted(async () => {
  await eligibleStore.fetchArchiveYears()
})

async function openFolder(year) {
  selectedYear.value = year
  searchQuery.value = ''
  classFilter.value = 'ALL'
  statusFilter.value = 'ALL'
  snbpFilter.value = 'ALL'
  expandedRows.value = {}
  currentPage.value = 1
  await eligibleStore.fetchArchiveByYear(year, props.isAdmin)
}

function backToFolders() {
  selectedYear.value = null
  searchQuery.value = ''
  classFilter.value = 'ALL'
  statusFilter.value = 'ALL'
  snbpFilter.value = 'ALL'
  expandedRows.value = {}
  currentPage.value = 1
}

function toggleRow(id) {
  expandedRows.value = {
    ...expandedRows.value,
    [id]: !expandedRows.value[id]
  }
}

function getStudentName(item) {
  return props.isAdmin ? (item.users?.nama || 'Siswa') : (item.nama || 'Siswa')
}

function getStudentClass(item) {
  return props.isAdmin ? (item.users?.kelas || '-') : (item.kelas || '-')
}

function getChoice(item, priority) {
  if (props.isAdmin) {
    const choices = item.eligible_choices || []
    const found = choices.find(c => c.priority === priority) || (priority === 1 ? choices[0] : choices[1])
    if (!found) return null
    return {
      uni: found.universities?.name || '-',
      major: found.majors ? `${found.majors.degree || 'S1'} ${found.majors.name}` : '-'
    }
  }
  if (priority === 1) {
    if (!item.choice_1_uni) return null
    return { uni: item.choice_1_uni, major: item.choice_1_major || '-' }
  }
  if (!item.choice_2_uni) return null
  return { uni: item.choice_2_uni, major: item.choice_2_major || '-' }
}

function getAdminOverallAvg(item) {
  const grades = item.eligible_grades || []
  if (!grades.length) return Number(item.overall_average || 0)
  const avgs = grades
    .map(g => {
      const filled = [g.sem_1, g.sem_2, g.sem_3, g.sem_4, g.sem_5]
        .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
        .map(Number)
      return filled.length > 0 ? filled.reduce((a, b) => a + b, 0) / filled.length : null
    })
    .filter(v => v !== null)
  if (!avgs.length) return Number(item.overall_average || 0)
  return Number((avgs.reduce((a, b) => a + b, 0) / avgs.length).toFixed(2))
}

function getCertCount(studentId) {
  return (eligibleStore.archiveCertificates || []).filter(c => c.student_id === studentId).length
}

const availableClasses = computed(() => {
  const set = new Set()
  for (const item of eligibleStore.archiveStudents || []) {
    const raw = String(getStudentClass(item) || '').trim()
    if (raw && raw !== '-' && raw.toLowerCase() !== 'null') {
      set.add(raw)
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }))
})

const filteredStudents = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (eligibleStore.archiveStudents || []).filter(item => {
    if (classFilter.value !== 'ALL' && String(getStudentClass(item) || '').trim() !== classFilter.value) return false
    if (statusFilter.value === 'active' && item.is_withdrawn) return false
    if (statusFilter.value === 'withdrawn' && !item.is_withdrawn) return false
    if (props.isAdmin && snbpFilter.value !== 'ALL') {
      const res = item.snbp_result || 'pending'
      if (res !== snbpFilter.value) return false
    }
    if (!q) return true

    const name = getStudentName(item).toLowerCase()
    const cls = getStudentClass(item).toLowerCase()
    const p1 = getChoice(item, 1)
    const p2 = getChoice(item, 2)
    const c1 = `${p1?.uni || ''} ${p1?.major || ''}`.toLowerCase()
    const c2 = `${p2?.uni || ''} ${p2?.major || ''}`.toLowerCase()
    return name.includes(q) || cls.includes(q) || c1.includes(q) || c2.includes(q)
  })
})

const numericPageSize = computed(() => {
  if (pageSize.value === 'ALL') return Math.max(filteredStudents.value.length, 1)
  return Number(pageSize.value) || 50
})

const totalPages = computed(() => {
  if (!filteredStudents.value.length || pageSize.value === 'ALL') return 1
  return Math.max(1, Math.ceil(filteredStudents.value.length / numericPageSize.value))
})

const pageStartIndex = computed(() => {
  if (pageSize.value === 'ALL') return 0
  return (currentPage.value - 1) * numericPageSize.value
})

const paginatedStudents = computed(() => {
  if (pageSize.value === 'ALL') return filteredStudents.value
  return filteredStudents.value.slice(pageStartIndex.value, pageStartIndex.value + numericPageSize.value)
})

watch([searchQuery, classFilter, statusFilter, snbpFilter, pageSize], () => {
  currentPage.value = 1
})

watch(availableClasses, (classes) => {
  if (classFilter.value !== 'ALL' && !classes.includes(classFilter.value)) {
    classFilter.value = 'ALL'
  }
})

watch(totalPages, (total) => {
  if (currentPage.value > total) {
    currentPage.value = total
  }
})

function handleExportArchive() {
  if (!selectedYear.value) return
  const res = eligibleStore.exportArchiveExcel(selectedYear.value)
  emit('toast', {
    type: res.success ? 'success' : 'error',
    text: res.message
  })
}
</script>

<template>
  <section class="space-y-6">
    <!-- HEADER ARSIP -->
    <div class="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="flex items-start gap-3.5">
        <div class="w-11 h-11 rounded-2xl bg-sky-100 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 flex items-center justify-center text-lg shrink-0 border border-sky-200 dark:border-sky-800">
          <i class="fa-solid fa-folder-open"></i>
        </div>
        <div>
          <h2 class="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
            Arsip Eligible Tahunan
          </h2>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            <template v-if="isAdmin">
              Rekap historis lengkap siswa eligible dari tahun ke tahun (pilihan PTN, nilai rapor, sertifikat, &amp; status pengunduran diri).
            </template>
            <template v-else>
              Referensi daftar siswa eligible dan pilihan PTN/Prodi dari tahun ke tahun (nilai &amp; sertifikat dirahasiakan demi privasi).
            </template>
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <button
          v-if="selectedYear"
          type="button"
          @click="backToFolders"
          class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors"
        >
          <i class="fa-solid fa-arrow-left text-xs"></i>
          <span>Semua Folder</span>
        </button>
        <button
          v-if="isAdmin && selectedYear && filteredStudents.length > 0"
          type="button"
          @click="handleExportArchive"
          class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-xs transition-colors"
        >
          <i class="fa-solid fa-file-excel"></i>
          <span>Ekspor Excel {{ selectedYear }}</span>
        </button>
      </div>
    </div>

    <!-- PESAN ERROR RPC / AKSES -->
    <div
      v-if="eligibleStore.archiveError"
      class="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2.5"
    >
      <i class="fa-solid fa-circle-exclamation text-rose-600 shrink-0"></i>
      <span>{{ eligibleStore.archiveError }}</span>
    </div>

    <!-- LOADING -->
    <div v-if="eligibleStore.isArchiveLoading" class="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
      <div class="w-10 h-10 border-4 border-sky-200 border-t-[#0284C7] rounded-full animate-spin mx-auto mb-3"></div>
      <p class="text-sm font-medium text-slate-500 dark:text-slate-400">Memuat data arsip eligible...</p>
    </div>

    <!-- TAMPILAN FOLDER TAHUNAN -->
    <div v-else-if="!selectedYear">
      <div v-if="eligibleStore.archiveYears.length === 0" class="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
        <i class="fa-regular fa-folder-open text-4xl text-slate-300 dark:text-slate-700"></i>
        <p class="text-sm font-semibold text-slate-600 dark:text-slate-400">Belum ada folder arsip eligible yang tersimpan.</p>
      </div>

      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <button
          v-for="folder in eligibleStore.archiveYears"
          :key="folder.academic_year"
          type="button"
          @click="openFolder(folder.academic_year)"
          class="group text-left p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0284C7] dark:hover:border-sky-500 shadow-xs hover:shadow-md transition-all flex flex-col gap-4"
        >
          <div class="flex items-center justify-between">
            <div class="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-500 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-center text-2xl group-hover:scale-105 transition-transform">
              <i class="fa-solid fa-folder"></i>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 text-[#0369A1] dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
              {{ folder.total_count }} Siswa
            </span>
          </div>

          <div>
            <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white group-hover:text-[#0284C7] dark:group-hover:text-sky-400 transition-colors">
              Eligible {{ folder.academic_year }}
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Klik folder untuk melihat daftar &amp; pilihan PTN
            </p>
          </div>

          <div class="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
            <span class="text-emerald-700 dark:text-emerald-400">
              <i class="fa-solid fa-circle-check mr-1"></i> {{ folder.active_count }} Aktif
            </span>
            <span v-if="folder.withdrawn_count > 0" class="text-rose-600 dark:text-rose-400">
              <i class="fa-solid fa-user-xmark mr-1"></i> {{ folder.withdrawn_count }} Mengundurkan Diri
            </span>
          </div>
        </button>
      </div>
    </div>

    <!-- ISI FOLDER TAHUN TERPILIH -->
    <div v-else class="space-y-4">
      <!-- Bar Pencarian & Filter -->
      <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
            <i class="fa-solid fa-folder-open text-amber-500"></i>
            <span>Arsip {{ selectedYear }}</span>
            <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {{ filteredStudents.length }} siswa
            </span>
          </div>

          <span class="lg:hidden text-[11px] text-slate-500 dark:text-slate-400">
            Ketuk baris untuk rincian lengkap
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-row gap-2.5">
          <div class="relative sm:col-span-2 lg:flex-1">
            <i class="fa-solid fa-magnifying-glass text-xs text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Cari nama, kelas, atau PTN/prodi..."
              class="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>
          <div v-if="availableClasses.length > 0" class="w-full lg:w-40">
            <AppSelect
              v-model="classFilter"
              :options="[
                { value: 'ALL', label: 'Semua Kelas' },
                ...availableClasses.map(c => ({ value: c, label: `Kelas ${c}` }))
              ]"
              :active-highlight="classFilter !== 'ALL'"
            />
          </div>
          <div class="w-full lg:w-44">
            <AppSelect
              v-model="statusFilter"
              :options="[
                { value: 'ALL', label: 'Semua Status' },
                { value: 'active', label: 'Aktif SNBP' },
                { value: 'withdrawn', label: 'Mengundurkan Diri' }
              ]"
              :active-highlight="statusFilter !== 'ALL'"
            />
          </div>
          <div v-if="isAdmin" class="w-full lg:w-48">
            <AppSelect
              v-model="snbpFilter"
              :options="[
                { value: 'ALL', label: 'Semua Hasil SNBP' },
                { value: 'passed', label: 'Lolos SNBP' },
                { value: 'failed', label: 'Tidak Lolos SNBP' },
                { value: 'pending', label: 'Belum Diumumkan' }
              ]"
              :active-highlight="snbpFilter !== 'ALL'"
            />
          </div>
        </div>
      </div>

      <!-- Tabel Arsip -->
      <div v-if="filteredStudents.length === 0" class="p-10 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
        Tidak ada siswa yang sesuai dengan pencarian pada arsip {{ selectedYear }}.
      </div>

      <div v-else class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <!-- TAMPILAN MOBILE & TABLET: Tabel Padat 3 Kolom + Tap untuk Detail (Tanpa Geser Kanan-Kiri) -->
        <div class="lg:hidden">
          <table class="w-full table-fixed text-left text-xs border-collapse">
            <thead class="bg-slate-50 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 text-[10px] uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th class="w-10 px-2 py-2.5 text-center">No</th>
                <th class="px-2.5 py-2.5">Siswa &amp; Pilihan Utama</th>
                <th class="w-24 sm:w-32 px-2.5 py-2.5 text-right">Info</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              <template v-for="(item, idx) in paginatedStudents" :key="`m-${item.id}`">
                <tr
                  @click="toggleRow(item.id)"
                  class="cursor-pointer select-none transition-colors"
                  :class="item.is_withdrawn
                    ? 'bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/70 dark:hover:bg-rose-950/40'
                    : expandedRows[item.id]
                      ? 'bg-sky-50/60 dark:bg-sky-950/25'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'"
                  :aria-expanded="Boolean(expandedRows[item.id])"
                >
                  <td class="px-2 py-2.5 text-center font-mono font-bold text-[11px] text-slate-500 align-top">
                    {{ pageStartIndex + idx + 1 }}
                  </td>
                  <td class="px-2.5 py-2.5 min-w-0 align-top">
                    <div class="flex items-baseline gap-1.5 min-w-0">
                      <span class="font-bold text-slate-900 dark:text-white truncate">
                        {{ getStudentName(item) }}
                      </span>
                      <span class="text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                        {{ getStudentClass(item) }}
                      </span>
                    </div>
                    <p v-if="item.is_withdrawn" class="text-[11px] text-rose-700 dark:text-rose-300 truncate mt-0.5">
                      <i class="fa-solid fa-user-xmark text-[9px] mr-1"></i>
                      Mengundurkan Diri
                    </p>
                    <p v-else-if="getChoice(item, 1)" class="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                      {{ getChoice(item, 1).uni }} &bull; {{ getChoice(item, 1).major }}
                    </p>
                    <p v-else class="text-[11px] text-slate-400 italic mt-0.5">
                      Belum mengisi pilihan PTN
                    </p>
                  </td>
                  <td class="px-2.5 py-2.5 text-right align-middle">
                    <div class="inline-flex items-center justify-end gap-1.5">
                      <template v-if="isAdmin">
                        <span
                          v-if="item.is_withdrawn"
                          class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300"
                        >
                          Batal
                        </span>
                        <span
                          v-else-if="item.snbp_result === 'passed'"
                          class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                        >
                          Lolos P{{ item.snbp_passed_choice || 1 }}
                        </span>
                        <span
                          v-else-if="getAdminOverallAvg(item) > 0"
                          class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-50 text-[#0284C7] dark:bg-sky-950/60 dark:text-sky-300"
                        >
                          {{ getAdminOverallAvg(item).toFixed(2) }}
                        </span>
                      </template>
                      <template v-else>
                        <span
                          v-if="item.is_withdrawn"
                          class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300"
                        >
                          Mundur
                        </span>
                        <span
                          v-else
                          class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        >
                          Aktif
                        </span>
                      </template>

                      <i
                        class="fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform duration-200"
                        :class="{ 'rotate-180 text-[#0284C7] dark:text-sky-400': expandedRows[item.id] }"
                      ></i>
                    </div>
                  </td>
                </tr>

                <!-- Drawer Rincian Baris -->
                <tr
                  v-if="expandedRows[item.id]"
                  :class="item.is_withdrawn ? 'bg-rose-50/40 dark:bg-rose-950/20' : 'bg-slate-50/80 dark:bg-slate-800/40'"
                >
                  <td colspan="3" class="px-3 pb-3.5 pt-2">
                    <div class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 p-3 space-y-2.5 text-xs">
                      <!-- Status Lengkap & Kelas -->
                      <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                        <span class="font-semibold text-slate-600 dark:text-slate-300">
                          Kelas {{ getStudentClass(item) }}
                        </span>
                        <span
                          v-if="item.is_withdrawn"
                          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                        >
                          <i class="fa-solid fa-user-xmark text-[9px]"></i>
                          Mengundurkan Diri
                        </span>
                        <span
                          v-else
                          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        >
                          <i class="fa-solid fa-circle-check text-[9px]"></i>
                          Aktif SNBP
                        </span>
                      </div>

                      <!-- Isi Pilihan atau Alasan Mengundurkan Diri -->
                      <div v-if="item.is_withdrawn" class="text-[11px] text-rose-700 dark:text-rose-300 space-y-1">
                        <p class="italic">Pilihan PTN &amp; Prodi dikunci karena mengundurkan diri.</p>
                        <p v-if="item.withdrawn_reason" class="font-medium">Alasan: {{ item.withdrawn_reason }}</p>
                      </div>
                      <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div class="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-2.5 py-2">
                          <p class="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">Pilihan 1</p>
                          <template v-if="getChoice(item, 1)">
                            <p class="font-bold text-slate-900 dark:text-white leading-snug mt-0.5">{{ getChoice(item, 1).uni }}</p>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400">{{ getChoice(item, 1).major }}</p>
                          </template>
                          <p v-else class="text-[11px] text-slate-400 mt-0.5">-</p>
                        </div>

                        <div class="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-2.5 py-2">
                          <p class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Pilihan 2</p>
                          <template v-if="getChoice(item, 2)">
                            <p class="font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">{{ getChoice(item, 2).uni }}</p>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400">{{ getChoice(item, 2).major }}</p>
                          </template>
                          <p v-else class="text-[11px] text-slate-400 mt-0.5">-</p>
                        </div>
                      </div>

                      <!-- Aksi Admin -->
                      <div v-if="isAdmin" class="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <span
                          v-if="item.is_withdrawn"
                          class="text-[11px] italic text-rose-600/80 dark:text-rose-400/80"
                        >
                          Hasil SNBP: Mengundurkan Diri
                        </span>
                        <button
                          v-else
                          type="button"
                          @click.stop="emit('open-snbp', item)"
                          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer"
                          :class="item.snbp_result === 'passed'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
                            : item.snbp_result === 'failed'
                              ? 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'"
                        >
                          <i
                            :class="item.snbp_result === 'passed'
                              ? 'fa-solid fa-trophy text-[10px]'
                              : item.snbp_result === 'failed'
                                ? 'fa-solid fa-circle-xmark text-[10px]'
                                : 'fa-solid fa-clock text-[10px]'"
                          ></i>
                          <span>
                            {{
                              item.snbp_result === 'passed'
                                ? `Lolos Pilihan ${item.snbp_passed_choice || 1}`
                                : item.snbp_result === 'failed'
                                  ? 'Tidak Lolos'
                                  : 'Belum Diumumkan'
                            }}
                          </span>
                        </button>

                        <div class="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            @click.stop="emit('open-detail', item)"
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-mono font-bold text-[11px] cursor-pointer"
                          >
                            <span>{{ getAdminOverallAvg(item) > 0 ? getAdminOverallAvg(item).toFixed(2) : 'Nilai' }}</span>
                            <i class="fa-solid fa-eye text-[10px] opacity-80"></i>
                          </button>

                          <button
                            v-if="getCertCount(item.student_id) > 0"
                            type="button"
                            @click.stop="emit('open-certs', item)"
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800 cursor-pointer"
                          >
                            <i class="fa-solid fa-award text-[10px]"></i>
                            <span>{{ getCertCount(item.student_id) }}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <!-- TAMPILAN DESKTOP: Tabel Lengkap Menyamping -->
        <div class="hidden lg:block overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead class="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[11px] uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th class="px-4 py-3.5 w-12 text-center">No</th>
                <th class="px-4 py-3.5 min-w-[180px]">Siswa &amp; Kelas</th>
                <th class="px-4 py-3.5 min-w-[140px]">Status</th>
                <th class="px-4 py-3.5 min-w-[220px]">Pilihan 1 PTN &amp; Prodi</th>
                <th class="px-4 py-3.5 min-w-[220px]">Pilihan 2 PTN &amp; Prodi</th>
                <template v-if="isAdmin">
                  <th class="px-4 py-3.5 min-w-[165px]">Hasil SNBP</th>
                  <th class="px-4 py-3.5 text-center w-28">Nilai Rapor</th>
                  <th class="px-4 py-3.5 text-center w-28">Sertifikat</th>
                </template>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              <tr
                v-for="(item, idx) in paginatedStudents"
                :key="item.id"
                :class="item.is_withdrawn
                  ? 'bg-rose-50/75 dark:bg-rose-950/25 hover:bg-rose-100/70 dark:hover:bg-rose-950/40'
                  : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'"
              >
                <td class="px-4 py-3 text-center font-bold text-slate-500">{{ pageStartIndex + idx + 1 }}</td>
                <td class="px-4 py-3">
                  <p class="font-bold text-slate-900 dark:text-white">{{ getStudentName(item) }}</p>
                  <p class="text-xs text-slate-500 dark:text-slate-400">Kelas {{ getStudentClass(item) }}</p>
                </td>
                <td class="px-4 py-3">
                  <span
                    v-if="item.is_withdrawn"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                  >
                    <i class="fa-solid fa-user-xmark text-[10px]"></i>
                    Mengundurkan Diri
                  </span>
                  <span
                    v-else
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                  >
                    <i class="fa-solid fa-circle-check text-[10px]"></i>
                    Aktif SNBP
                  </span>
                  <p v-if="item.is_withdrawn && item.withdrawn_reason" class="text-[11px] text-rose-700 dark:text-rose-300 mt-1">
                    {{ item.withdrawn_reason }}
                  </p>
                </td>
                <td class="px-4 py-3">
                  <template v-if="item.is_withdrawn">
                    <span class="text-xs italic text-rose-600/80 dark:text-rose-400/80">Dikunci (Mengundurkan Diri)</span>
                  </template>
                  <template v-else-if="getChoice(item, 1)">
                    <p class="font-bold text-slate-800 dark:text-slate-100">{{ getChoice(item, 1).uni }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400">{{ getChoice(item, 1).major }}</p>
                  </template>
                  <span v-else class="text-xs text-slate-400">-</span>
                </td>
                <td class="px-4 py-3">
                  <template v-if="item.is_withdrawn">
                    <span class="text-xs italic text-rose-600/80 dark:text-rose-400/80">-</span>
                  </template>
                  <template v-else-if="getChoice(item, 2)">
                    <p class="font-semibold text-slate-800 dark:text-slate-100">{{ getChoice(item, 2).uni }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400">{{ getChoice(item, 2).major }}</p>
                  </template>
                  <span v-else class="text-xs text-slate-400">-</span>
                </td>
                <template v-if="isAdmin">
                  <!-- Hasil SNBP -->
                  <td class="px-4 py-3">
                    <div class="flex flex-col items-start gap-1">
                      <span
                        v-if="item.is_withdrawn"
                        class="text-xs italic text-rose-600/80 dark:text-rose-400/80"
                      >
                        Mengundurkan Diri
                      </span>
                      <button
                        v-else
                        type="button"
                        @click="emit('open-snbp', item)"
                        class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer"
                        :class="item.snbp_result === 'passed'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800 hover:bg-emerald-200/70'
                          : item.snbp_result === 'failed'
                            ? 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 hover:bg-slate-300/70'
                            : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 hover:bg-amber-100'"
                        title="Klik untuk ubah hasil kelulusan SNBP"
                      >
                        <i
                          :class="item.snbp_result === 'passed'
                            ? 'fa-solid fa-trophy text-[10px]'
                            : item.snbp_result === 'failed'
                              ? 'fa-solid fa-circle-xmark text-[10px]'
                              : 'fa-solid fa-clock text-[10px]'"
                        ></i>
                        <span>
                          {{
                            item.snbp_result === 'passed'
                              ? `Lolos Pilihan ${item.snbp_passed_choice || 1}`
                              : item.snbp_result === 'failed'
                                ? 'Tidak Lolos'
                                : 'Belum Diumumkan'
                          }}
                        </span>
                      </button>
                    </div>
                  </td>

                  <!-- Nilai Rapor (klik untuk rincian S1-S5) -->
                  <td class="px-4 py-3 text-center">
                    <button
                      type="button"
                      @click="emit('open-detail', item)"
                      class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/80 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-mono font-bold text-xs transition-colors cursor-pointer"
                      title="Lihat rincian nilai rapor S1-S5"
                    >
                      <span>{{ getAdminOverallAvg(item) > 0 ? getAdminOverallAvg(item).toFixed(2) : 'Lihat' }}</span>
                      <i class="fa-solid fa-eye text-[10px] opacity-80"></i>
                    </button>
                  </td>

                  <!-- Sertifikat (klik untuk preview) -->
                  <td class="px-4 py-3 text-center">
                    <button
                      v-if="getCertCount(item.student_id) > 0"
                      type="button"
                      @click="emit('open-certs', item)"
                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800 transition-colors cursor-pointer"
                      title="Lihat sertifikat prestasi"
                    >
                      <i class="fa-solid fa-award text-[10px]"></i>
                      <span>{{ getCertCount(item.student_id) }}</span>
                    </button>
                    <span v-else class="text-xs text-slate-400">0</span>
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Bar Pagination untuk Ratusan Data -->
        <div
          v-if="filteredStudents.length > 25"
          class="px-3.5 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300"
        >
          <span>
            Menampilkan <strong>{{ pageStartIndex + 1 }}–{{ pageStartIndex + paginatedStudents.length }}</strong> dari <strong>{{ filteredStudents.length }}</strong> siswa
          </span>

          <div class="flex items-center gap-2 ml-auto">
            <div class="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
              <button
                v-for="size in ['25', '50', '100', 'ALL']"
                :key="size"
                type="button"
                @click="pageSize = size"
                class="px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer"
                :class="pageSize === size
                  ? 'bg-[#0284C7] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'"
              >
                {{ size === 'ALL' ? 'Semua' : size }}
              </button>
            </div>

            <div v-if="totalPages > 1" class="inline-flex items-center gap-1">
              <button
                type="button"
                :disabled="currentPage <= 1"
                @click="currentPage--"
                class="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                aria-label="Halaman sebelumnya"
              >
                <i class="fa-solid fa-chevron-left text-[10px]"></i>
              </button>
              <span class="px-1.5 font-mono text-[11px] font-bold">
                {{ currentPage }}/{{ totalPages }}
              </span>
              <button
                type="button"
                :disabled="currentPage >= totalPages"
                @click="currentPage++"
                class="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                aria-label="Halaman berikutnya"
              >
                <i class="fa-solid fa-chevron-right text-[10px]"></i>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
