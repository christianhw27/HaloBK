<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAlumniStore } from '@/stores/alumni'
import DetailModal from '@/components/DetailModal.vue'
import EditModal from '@/components/EditModal.vue'
import AppSelect from '@/components/AppSelect.vue'
import { CATEGORY_COLORS } from '@/lib/initialData'
import { getInstitutionLogo } from '@/lib/campusList'

const router = useRouter()
const authStore = useAuthStore()
const alumniStore = useAlumniStore()

const isTeacherOrAdmin = computed(() => {
  return authStore.userRole === 'admin' || authStore.userRole === 'guru'
})

onMounted(() => {
  alumniStore.fetchData()
})

const selectedAlumni = ref(null)
const isModalOpen = ref(false)

const selectedEditAlumni = ref(null)
const isEditModalOpen = ref(false)

const currentPage = ref(1)
const itemsPerPage = 12
const viewMode = ref('grid') // 'grid' | 'table'

// Input pencarian lokal dengan debounce 150ms agar pengetikan tetap mulus pada ribuan data
const searchInput = ref(alumniStore.searchQuery || '')
let searchDebounceTimer = null

watch(searchInput, (val) => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(() => {
    alumniStore.searchQuery = val
    currentPage.value = 1
  }, 150)
})

watch(() => alumniStore.searchQuery, (val) => {
  if (val !== searchInput.value) {
    searchInput.value = val || ''
  }
})

onUnmounted(() => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
})

const cohorts = ['ALL', '2027', '2026', '2025', '2024', '2023', '2022', '2021', '2020']
const categories = ['ALL', 'Siswa Aktif', 'PTN', 'PTS', 'Kedinasan', 'TNI/Polri', 'Bekerja', 'Wirausaha', 'Pelatihan / LPK', 'Belum Lapor Diri']

const hasActiveFilters = computed(() => {
  return (
    alumniStore.selectedCohort !== 'ALL' ||
    alumniStore.selectedCategory !== 'ALL' ||
    alumniStore.selectedCampus !== 'ALL' ||
    Boolean(alumniStore.searchQuery && alumniStore.searchQuery.trim())
  )
})

const categoryCounts = computed(() => {
  const baseList = alumniStore.selectedCohort === 'ALL'
    ? alumniStore.alumniList
    : alumniStore.alumniList.filter(a => String(a.cohort) === String(alumniStore.selectedCohort))

  const counts = { ALL: baseList.length }
  for (const a of baseList) {
    const cat = (a.category === 'Masa Tunggu') ? 'Belum Lapor Diri' : a.category
    counts[cat] = (counts[cat] || 0) + 1
  }
  return counts
})

const totalPages = computed(() => {
  return Math.ceil(alumniStore.filteredAlumni.length / itemsPerPage) || 1
})

const paginatedList = computed(() => {
  const start = (currentPage.value - 1) * itemsPerPage
  return alumniStore.filteredAlumni.slice(start, start + itemsPerPage)
})

function setCohort(c) {
  alumniStore.selectedCohort = c
  currentPage.value = 1
}

function setCategory(cat) {
  alumniStore.selectedCategory = cat
  currentPage.value = 1
}

function clearFilters() {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  searchInput.value = ''
  alumniStore.selectedCohort = 'ALL'
  alumniStore.selectedCategory = 'ALL'
  alumniStore.selectedCampus = 'ALL'
  alumniStore.searchQuery = ''
  currentPage.value = 1
}

function clearSearch() {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  searchInput.value = ''
  alumniStore.searchQuery = ''
  currentPage.value = 1
}

function openDetail(item) {
  selectedAlumni.value = item
  isModalOpen.value = true
}

function openEdit(item) {
  if (!item?.id) return
  const routeData = router.resolve({ name: 'edit-siswa', params: { id: item.id } })
  window.open(routeData.href, '_blank', 'noopener,noreferrer')
}

async function handleDelete(alumni) {
  if (confirm(`Hapus data "${alumni.name}" secara permanen dari database?`)) {
    const res = await alumniStore.deleteAlumni(alumni.id)
    if (!res.success) {
      alert('Gagal menghapus data: ' + res.message)
    }
  }
}

function openWhatsApp(phone, name, inst) {
  if (!phone || phone === '-') return
  let cleanNumber = phone.replace(/[^0-9]/g, '')
  if (cleanNumber.startsWith('0')) cleanNumber = '62' + cleanNumber.slice(1)
  const text = encodeURIComponent(`Halo Kak ${name}, salam dari siswa SMADA Ngawi. Ingin bertanya mengenai pengalaman di ${inst}...`)
  window.open(`https://wa.me/${cleanNumber}?text=${text}`, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="space-y-6 w-full max-w-full min-w-0">
    
    <!-- Header Halaman & Filter Pengendali Direktori -->
    <section class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden min-w-0 max-w-full" aria-labelledby="directory-heading">
      <!-- Baris 1: Header Judul & Tombol Aksi -->
      <div class="p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 min-w-0">
        <div>
          <p class="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0369A1] dark:text-sky-400">
            Direktori Alumni &bull; Tracer Study
          </p>
          <h1 id="directory-heading" class="font-display font-extrabold text-xl sm:text-2xl lg:text-[26px] text-slate-900 dark:text-white tracking-tight mt-1">
            Kenalan &amp; Jejak Alumni SMADA
          </h1>
          <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Jelajahi tempat kuliah, kampus tujuan, serta kisah karir lulusan SMA Negeri 2 Ngawi.
          </p>
        </div>

        <div class="flex items-center gap-2 self-start md:self-auto shrink-0">
          <!-- Toggle Tampilan: Kartu vs Tabel -->
          <div class="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">
            <button
              @click="viewMode = 'grid'"
              type="button"
              class="px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
              :class="viewMode === 'grid' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
              aria-label="Tampilan Kartu"
            >
              <i class="fa-solid fa-grip" aria-hidden="true"></i>
              <span class="hidden sm:inline">Kartu</span>
            </button>
            <button
              @click="viewMode = 'table'"
              type="button"
              class="px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
              :class="viewMode === 'table' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
              aria-label="Tampilan Tabel"
            >
              <i class="fa-solid fa-table-list" aria-hidden="true"></i>
              <span class="hidden sm:inline">Tabel</span>
            </button>
          </div>

          <!-- Tombol Export Excel (Khusus Guru BK / Pengelola) -->
          <button
            v-if="authStore.userRole === 'admin'"
            @click="alumniStore.exportExcel"
            type="button"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <i class="fa-solid fa-file-excel text-sm" aria-hidden="true"></i>
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      <!-- Baris 2: Toolbar Pencarian, Dropdown Angkatan & Kampus -->
      <div class="p-4 sm:px-6 sm:py-3.5 bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 w-full max-w-4xl min-w-0">
          
          <!-- Search Bar (Lebar Penuh di Mobile & Ramping di Desktop) -->
          <div class="relative w-full sm:flex-1 min-w-0">
            <label for="alumni-search" class="sr-only">Pencarian Alumni</label>
            <i class="fa-solid fa-magnifying-glass text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 text-sm" aria-hidden="true"></i>
            <input
              id="alumni-search"
              v-model="searchInput"
              type="text"
              placeholder="Cari nama alumni, kampus, posisi, prodi..."
              class="w-full pl-9 pr-8 py-2.5 sm:py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-sm text-[#0F172A] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#0284C7] focus:ring-4 focus:ring-sky-600/20 transition-all"
            />
            <button
              v-if="searchInput"
              @click="clearSearch"
              type="button"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm p-1"
              aria-label="Bersihkan pencarian"
            >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:flex items-center gap-2.5 shrink-0">
            <!-- Dropdown Filter Angkatan -->
            <div class="w-full lg:w-52 shrink-0">
              <AppSelect
                v-model="alumniStore.selectedCohort"
                @change="currentPage = 1"
                icon="fa-regular fa-calendar"
                :options="[
                  { value: 'ALL', label: 'Semua Angkatan' },
                  ...cohorts.filter(x => x !== 'ALL').map(c => {
                    const yr = parseInt(c, 10)
                    const smada = !isNaN(yr) && yr > 1966 ? yr - 1966 : null
                    return { value: c, label: smada ? `Angkatan ${c} / ${smada}` : `Angkatan ${c}` }
                  })
                ]"
                :active-highlight="alumniStore.selectedCohort !== 'ALL'"
              />
            </div>

            <!-- Dropdown Filter Kampus / Instansi -->
            <div class="w-full lg:w-64 shrink-0">
              <AppSelect
                v-model="alumniStore.selectedCampus"
                @change="currentPage = 1"
                icon="fa-solid fa-building-columns"
                :searchable="true"
                search-placeholder="Cari nama kampus / instansi..."
                :options="[
                  { value: 'ALL', label: 'Semua Kampus / Instansi' },
                  ...alumniStore.availableCampuses.map(c => ({
                    value: c.value,
                    label: `${c.label} (${c.count})`
                  }))
                ]"
                :active-highlight="alumniStore.selectedCampus !== 'ALL'"
              />
            </div>
          </div>
        </div>

        <!-- Ringkasan Hasil & Reset -->
        <div class="flex items-center gap-2 self-start sm:self-auto text-sm text-slate-500 dark:text-slate-400 shrink-0">
          <span v-if="alumniStore.isLoading" class="inline-flex items-center gap-1.5 text-xs text-sky-600 dark:text-sky-400 font-semibold">
            <i class="fa-solid fa-spinner fa-spin text-xs"></i>
            <span>Memuat direktori alumni...</span>
          </span>
          <span v-else>Menemukan <strong class="text-slate-800 dark:text-slate-200 font-semibold">{{ alumniStore.filteredAlumni.length }}</strong> alumni</span>
          <button
            v-if="!alumniStore.isLoading && hasActiveFilters"
            @click="clearFilters"
            type="button"
            class="px-2.5 py-1 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 text-xs font-medium transition-colors flex items-center gap-1"
          >
            <i class="fa-solid fa-rotate-left text-xs" aria-hidden="true"></i>
            <span>Reset</span>
          </button>
        </div>
      </div>

      <!-- Baris 3: Segmented Tab Bar Kategori Jalur & Karir -->
      <div class="px-3 sm:px-6 py-2.5 sm:py-3 w-full max-w-full min-w-0 overflow-x-auto flex items-center gap-2 no-scrollbar">
        <button
          v-for="cat in categories"
          :key="cat"
          @click="setCategory(cat)"
          type="button"
          class="px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-all flex items-center gap-2 shrink-0 border cursor-pointer"
          :class="alumniStore.selectedCategory === cat
            ? 'bg-[#0369A1] text-white border-[#0369A1] font-semibold'
            : 'bg-white dark:bg-slate-900 text-[#334155] dark:text-slate-400 border-slate-200/80 dark:border-slate-800 hover:bg-sky-50/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'"
        >
          <span>{{ cat === 'ALL' ? 'Semua Kategori' : cat }}</span>
          <span
            class="px-1.5 py-0.5 rounded-md font-mono text-[11px] font-semibold tabular-nums"
            :class="alumniStore.selectedCategory === cat
              ? 'bg-white/20 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'"
          >
            <span v-if="alumniStore.isLoading" class="inline-block w-4 h-2 bg-slate-300/70 dark:bg-slate-700 rounded animate-pulse align-middle"></span>
            <template v-else>{{ categoryCounts[cat] || 0 }}</template>
          </span>
        </button>
      </div>

    </section>

    <!-- SKELETON LOADING STATE: GRID -->
    <div
      v-if="alumniStore.isLoading && viewMode === 'grid'"
      class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-5"
    >
      <div
        v-for="i in 8"
        :key="i"
        class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4 animate-pulse"
      >
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0"></div>
              <div class="space-y-1.5">
                <div class="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded"></div>
                <div class="h-3 w-24 bg-slate-100 dark:bg-slate-800/70 rounded"></div>
              </div>
            </div>
            <div class="h-5 w-16 bg-slate-200 dark:bg-slate-800 rounded-full"></div>
          </div>

          <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-2">
            <div class="h-4 w-40 bg-slate-200 dark:bg-slate-800 rounded"></div>
            <div class="h-3 w-48 bg-slate-100 dark:bg-slate-800/70 rounded"></div>
          </div>

          <div class="h-3 w-full bg-slate-100 dark:bg-slate-800/60 rounded"></div>
        </div>

        <div class="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <div class="h-9 flex-1 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
          <div class="h-9 w-10 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>
        </div>
      </div>
    </div>

    <!-- SKELETON LOADING STATE: TABLE -->
    <div
      v-else-if="alumniStore.isLoading && viewMode === 'table'"
      class="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 w-full"
    >
      <table class="w-full text-left text-sm">
        <thead class="bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm border-b border-slate-200 dark:border-slate-700">
          <tr>
            <th class="p-3.5 whitespace-nowrap">Nama Alumni</th>
            <th class="p-3.5 whitespace-nowrap">Kelas / Angkatan</th>
            <th class="p-3.5 whitespace-nowrap">Kategori</th>
            <th class="p-3.5 whitespace-nowrap">Instansi / Kampus</th>
            <th class="p-3.5 whitespace-nowrap">Jurusan / Posisi</th>
            <th class="p-3.5 whitespace-nowrap">Jalur</th>
            <th class="p-3.5 text-right whitespace-nowrap">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
          <tr v-for="i in 8" :key="i" class="animate-pulse">
            <td class="p-3.5">
              <div class="flex items-center gap-2.5">
                <div class="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0"></div>
                <div class="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded"></div>
              </div>
            </td>
            <td class="p-3.5"><div class="h-4 w-20 bg-slate-200 dark:bg-slate-800 rounded"></div></td>
            <td class="p-3.5"><div class="h-5 w-14 bg-slate-200 dark:bg-slate-800 rounded-full"></div></td>
            <td class="p-3.5"><div class="h-4 w-36 bg-slate-200 dark:bg-slate-800 rounded"></div></td>
            <td class="p-3.5"><div class="h-4 w-28 bg-slate-200 dark:bg-slate-800 rounded"></div></td>
            <td class="p-3.5"><div class="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded"></div></td>
            <td class="p-3.5 text-right"><div class="h-7 w-16 bg-slate-200 dark:bg-slate-800 rounded-lg ml-auto"></div></td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- KONTEN: Tampilan Grid Kartu (Lebar Optimal 3–4 Kolom di Layar Lebar) -->
    <div
      v-else-if="paginatedList.length > 0 && viewMode === 'grid'"
      class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4"
    >
      <div
        v-for="alumni in paginatedList"
        :key="alumni.id"
        class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between"
        :class="CATEGORY_COLORS[alumni.category]?.cardAccent"
      >
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-3">
              <div v-if="alumni.photo" class="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700 shadow-2xs">
                <img :src="alumni.photo" :alt="'Foto ' + alumni.name" loading="lazy" decoding="async" class="w-full h-full object-cover" />
              </div>
              <div
                v-else
                class="w-11 h-11 rounded-xl font-bold flex items-center justify-center text-base border shrink-0 shadow-2xs"
                :class="CATEGORY_COLORS[alumni.category]?.avatar || 'bg-sky-100 text-[#0369A1] border-sky-200'"
              >
                {{ alumni.name ? alumni.name.charAt(0) : 'A' }}
              </div>
              <div>
                <h2 class="font-display font-bold text-base text-slate-900 dark:text-white leading-tight">
                  {{ alumni.name }}
                </h2>
                <p class="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  Angkatan {{ alumni.cohort }} &bull; Kelas {{ alumni.classRoom }}<template v-if="alumni.nisn && alumni.nisn !== '-'"> &bull; <span class="text-sky-600 dark:text-sky-400 font-medium">NISN: {{ alumni.nisn }}</span></template><template v-if="alumni.nis && alumni.nis !== '-'"> &bull; NIS: {{ alumni.nis }}</template>
                </p>
              </div>
            </div>

            <span
              class="px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0 whitespace-nowrap inline-block"
              :class="CATEGORY_COLORS[alumni.category]?.badge || 'bg-slate-100 text-slate-700 border-slate-200'"
            >
              {{ alumni.category }}
            </span>
          </div>

          <!-- Kotak Rincian Instansi & Program -->
          <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
            <div class="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <img
                v-if="getInstitutionLogo(alumni.institution)"
                :src="getInstitutionLogo(alumni.institution)"
                :alt="`Logo ${alumni.institution}`"
                class="w-5 h-5 rounded-md object-contain bg-white dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 shrink-0 shadow-2xs"
                loading="lazy"
                @error="(e) => e.target.style.display = 'none'"
              />
              <i v-else class="fa-solid fa-building-columns text-[#0284C7] dark:text-sky-400 text-sm shrink-0" aria-hidden="true"></i>
              <span class="truncate">{{ alumni.institution }}</span>
            </div>
            <div class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <i class="fa-solid fa-graduation-cap text-amber-500 text-xs shrink-0" aria-hidden="true"></i>
              <span class="truncate">
                <template v-if="alumni.category === 'Masa Tunggu' || alumni.category === 'Belum Lapor Diri'">
                  {{ alumni.major && alumni.major !== '-' ? alumni.major : 'Belum Memilih Program Studi / Karir' }}
                </template>
                <template v-else>
                  {{ alumni.major }} <span v-if="alumni.pathway && alumni.pathway !== '-'" class="text-slate-400 dark:text-slate-500 font-normal">(Jalur {{ alumni.pathway }})</span>
                </template>
              </span>
            </div>
          </div>

          <!-- Pesan Alumni -->
          <p v-if="alumni.message" class="text-sm text-slate-600 dark:text-slate-400 italic line-clamp-2">
            "{{ alumni.message }}"
          </p>
        </div>

        <!-- Tombol Aksi -->
        <div class="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5">
          <button
            @click="openDetail(alumni)"
            type="button"
            class="flex-1 py-2 px-3 rounded-xl bg-sky-50 hover:bg-[#0369A1] hover:text-white dark:bg-sky-950/40 dark:hover:bg-[#0369A1] text-[#0369A1] dark:text-sky-200 border border-sky-200/80 dark:border-sky-800 text-sm font-semibold transition-colors flex items-center justify-center gap-1.5"
          >
            <i class="fa-regular fa-eye text-sm" aria-hidden="true"></i>
            <span>Detail</span>
          </button>

          <button
            v-if="alumni.phone && alumni.phone !== '-'"
            @click="openWhatsApp(alumni.phone, alumni.name, alumni.institution)"
            type="button"
            class="py-2 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-sm font-semibold transition-colors flex items-center justify-center gap-1.5"
            :title="'Hubungi ' + alumni.name + ' via WhatsApp'"
          >
            <i class="fa-brands fa-whatsapp text-emerald-600" aria-hidden="true"></i>
            <span>Chat</span>
          </button>

          <!-- Aksi Khusus Guru BK (Edit & Hapus) -->
          <a
            v-if="isTeacherOrAdmin"
            :href="router.resolve({ name: 'edit-siswa', params: { id: alumni.id } }).href"
            target="_blank"
            class="p-2 rounded-lg bg-slate-100 hover:bg-[#E0F2FE] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0369A1] dark:text-sky-400 text-sm transition-colors flex items-center justify-center"
            title="Edit biodata siswa/alumni (buka di tab baru)"
            aria-label="Edit data alumni"
          >
            <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
          </a>

          <button
            v-if="isTeacherOrAdmin"
            @click="handleDelete(alumni)"
            type="button"
            class="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 text-sm transition-colors"
            title="Hapus data alumni"
          >
            <i class="fa-solid fa-trash" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </div>

    <!-- KONTEN: Tampilan Tabel Data Institusional (Full Width) -->
    <div v-else-if="paginatedList.length > 0 && viewMode === 'table'" class="overflow-x-auto rounded-[20px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 w-full">
      <table class="w-full text-left text-sm">
        <thead class="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-mono text-[11px] uppercase tracking-[0.06em] font-semibold border-b border-slate-200 dark:border-slate-700">
          <tr>
            <th class="p-3.5 whitespace-nowrap">Nama Alumni</th>
            <th class="p-3.5 whitespace-nowrap">Kelas / Angkatan</th>
            <th class="p-3.5 whitespace-nowrap">Kategori</th>
            <th class="p-3.5 whitespace-nowrap">Instansi / Kampus</th>
            <th class="p-3.5 whitespace-nowrap">Jurusan / Posisi</th>
            <th class="p-3.5 whitespace-nowrap">Jalur</th>
            <th class="p-3.5 text-right whitespace-nowrap">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
          <tr
            v-for="alumni in paginatedList"
            :key="alumni.id"
            class="hover:bg-sky-50/40 dark:hover:bg-slate-800/40 transition-colors"
          >
            <td class="p-3.5 font-semibold text-slate-900 dark:text-white">
              <div class="flex items-center gap-2.5">
                <div v-if="alumni.photo" class="w-8 h-8 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                  <img :src="alumni.photo" :alt="alumni.name" loading="lazy" decoding="async" class="w-full h-full object-cover" />
                </div>
                <div
                  v-else
                  class="w-8 h-8 rounded-xl font-bold flex items-center justify-center text-sm shrink-0 border"
                  :class="CATEGORY_COLORS[alumni.category]?.avatar || 'bg-sky-100 text-[#0369A1] border-sky-200'"
                >
                  {{ alumni.name.charAt(0) }}
                </div>
                <span>{{ alumni.name }}</span>
              </div>
            </td>
            <td class="p-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
              <div>{{ alumni.classRoom }} ({{ alumni.cohort }})</div>
              <div v-if="alumni.nisn && alumni.nisn !== '-'" class="text-xs font-mono font-medium text-sky-600 dark:text-sky-400">
                NISN: {{ alumni.nisn }}
              </div>
              <div v-if="alumni.nis && alumni.nis !== '-'" class="text-xs text-slate-400 font-mono">
                NIS: {{ alumni.nis }}
              </div>
            </td>
            <td class="p-3.5 whitespace-nowrap">
              <span
                class="px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap inline-block shrink-0"
                :class="CATEGORY_COLORS[alumni.category]?.badge || 'bg-slate-100 text-slate-700'"
              >
                {{ alumni.category }}
              </span>
            </td>
            <td class="p-3.5 text-slate-800 dark:text-slate-200 font-medium">
              <div class="flex items-center gap-2">
                <img
                  v-if="getInstitutionLogo(alumni.institution)"
                  :src="getInstitutionLogo(alumni.institution)"
                  :alt="`Logo ${alumni.institution}`"
                  class="w-4 h-4 rounded object-contain bg-white dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                  loading="lazy"
                  @error="(e) => e.target.style.display = 'none'"
                />
                <i v-else class="fa-solid fa-building-columns text-slate-400 text-sm shrink-0" aria-hidden="true"></i>
                <span class="truncate">{{ alumni.institution }}</span>
              </div>
            </td>
            <td class="p-3.5 text-slate-600 dark:text-slate-300">
              {{ alumni.major }}
            </td>
            <td class="p-3.5 text-slate-500 dark:text-slate-400">
              {{ (alumni.category === 'Masa Tunggu' || alumni.category === 'Belum Lapor Diri') ? '-' : (alumni.pathway || '-') }}
            </td>
            <td class="p-3.5 text-right whitespace-nowrap">
              <button
                @click="openDetail(alumni)"
                type="button"
                class="px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 hover:bg-[#0369A1] hover:text-white dark:hover:bg-[#0369A1] text-[#0369A1] dark:text-sky-200 border border-sky-200/80 dark:border-sky-800 text-xs sm:text-sm font-semibold transition-colors mr-1"
              >
                Detail
              </button>
              <button
                v-if="alumni.phone && alumni.phone !== '-'"
                @click="openWhatsApp(alumni.phone, alumni.name, alumni.institution)"
                type="button"
                class="px-2.5 py-1.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm font-semibold hover:bg-emerald-100 transition-colors mr-1"
                title="Hubungi via WhatsApp"
              >
                <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
              </button>
              <a
                v-if="isTeacherOrAdmin"
                :href="router.resolve({ name: 'edit-siswa', params: { id: alumni.id } }).href"
                target="_blank"
                class="px-2.5 py-1.5 rounded bg-slate-100 hover:bg-[#E0F2FE] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0369A1] dark:text-sky-400 text-xs sm:text-sm font-semibold transition-colors mr-1 inline-flex items-center justify-center"
                title="Edit biodata siswa/alumni (buka di tab baru)"
              >
                <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
              </a>
              <button
                v-if="isTeacherOrAdmin"
                @click="handleDelete(alumni)"
                type="button"
                class="px-2.5 py-1.5 rounded bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm font-semibold transition-colors"
                title="Hapus data alumni"
              >
                <i class="fa-solid fa-trash" aria-hidden="true"></i>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Tampilan Kosong (Empty State) -->
    <div
      v-else-if="!alumniStore.isLoading"
      class="p-12 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
    >
      <div class="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto text-lg">
        <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
      </div>
      <h3 class="font-semibold text-base sm:text-lg text-slate-900 dark:text-slate-100">
        Tidak ada data alumni yang cocok
      </h3>
      <p class="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
        Kriteria filter atau kata kunci pencarian Anda tidak menghasilkan data yang sesuai.
      </p>
      <button
        @click="clearFilters"
        type="button"
        class="mt-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold transition-colors"
      >
        Hapus Semua Filter
      </button>
    </div>

    <!-- Kontrol Navigasi Halaman (Pagination) -->
    <div v-if="totalPages > 1" class="flex items-center justify-center gap-2 pt-2" aria-label="Navigasi Halaman Direktori">
      <button
        :disabled="currentPage === 1"
        @click="currentPage--"
        type="button"
        class="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        Sebelumnya
      </button>

      <span class="text-sm font-medium text-slate-600 dark:text-slate-400 px-2">
        Halaman {{ currentPage }} dari {{ totalPages }}
      </span>

      <button
        :disabled="currentPage === totalPages"
        @click="currentPage++"
        type="button"
        class="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        Selanjutnya
      </button>
    </div>

    <!-- Modal Detail Alumni -->
    <DetailModal
      :is-open="isModalOpen"
      :alumni="selectedAlumni"
      @close="isModalOpen = false"
    />

    <!-- Modal Edit Alumni (Khusus Guru BK) -->
    <EditModal
      :is-open="isEditModalOpen"
      :alumni="selectedEditAlumni"
      @close="isEditModalOpen = false"
    />

  </div>
</template>
