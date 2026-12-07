<script setup>
import { computed, onMounted, ref } from 'vue'
import PublicNavbar from '@/components/PublicNavbar.vue'
import Toast from '@/components/Toast.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import { useAuthStore } from '@/stores/auth'
import {
  useAchievementsStore,
  ACHIEVEMENT_LEVELS,
  ACHIEVEMENT_RANKS
} from '@/stores/achievements'
import { getOptimizedImageUrl } from '@/lib/imageOptimizer'

const authStore = useAuthStore()
const achievementsStore = useAchievementsStore()
const toast = ref(null)
const confirmModal = ref(null)

// Form input prestasi
const formTitle = ref('')
const formOrganizer = ref('')
const formLevel = ref('Kabupaten/Kota')
const formRank = ref('Juara 1')
const selectedFile = ref(null)
const selectedPreviewUrl = ref('')
const showSourcePicker = ref(false)
const isSubmitting = ref(false)

// Filter list prestasi milik sendiri
const searchQuery = ref('')
const filterLevel = ref('ALL')
const filterRank = ref('ALL')
const filterStatus = ref('ALL')
const lightboxUrl = ref('')

const myCount = computed(() => (achievementsStore.myCertificates || []).length)
const isLimitReached = computed(() => myCount.value >= 5)

const filteredCertificates = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (achievementsStore.myCertificates || []).filter((c) => {
    if (filterLevel.value !== 'ALL' && (c.level || '') !== filterLevel.value) return false
    if (filterRank.value !== 'ALL' && (c.rank || '') !== filterRank.value) return false
    if (filterStatus.value !== 'ALL' && (c.status || 'pending') !== filterStatus.value) return false
    if (q) {
      const hay = `${c.title || ''} ${c.organizer || ''} ${c.level || ''} ${c.rank || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

onMounted(async () => {
  await achievementsStore.fetchMyCertificates()
})

function onPickFile(event) {
  const file = event.target.files?.[0]
  showSourcePicker.value = false
  event.target.value = ''
  if (!file) return

  if (file.size > 5 * 1024 * 1024) {
    toast.value?.show('Ukuran berkas melebihi batas maksimal 5 MB!', 'error')
    return
  }

  selectedFile.value = file
  if (selectedPreviewUrl.value) URL.revokeObjectURL(selectedPreviewUrl.value)
  selectedPreviewUrl.value = URL.createObjectURL(file)
}

function clearSelectedFile() {
  selectedFile.value = null
  if (selectedPreviewUrl.value) {
    URL.revokeObjectURL(selectedPreviewUrl.value)
    selectedPreviewUrl.value = ''
  }
}

async function handleSubmit() {
  if (!formTitle.value.trim() || !formOrganizer.value.trim() || !selectedFile.value) {
    toast.value?.show('Nama kejuaraan, penyelenggara, dan foto sertifikat wajib diisi!', 'error')
    return
  }

  isSubmitting.value = true
  const res = await achievementsStore.addMyCertificate({
    title: formTitle.value,
    organizer: formOrganizer.value,
    level: formLevel.value,
    rank: formRank.value,
    file: selectedFile.value
  })
  isSubmitting.value = false

  if (res.success) {
    toast.value?.show(res.message, 'success')
    formTitle.value = ''
    formOrganizer.value = ''
    formLevel.value = 'Kabupaten/Kota'
    formRank.value = 'Juara 1'
    clearSelectedFile()
  } else {
    toast.value?.show(res.message || 'Gagal mengunggah prestasi.', 'error')
  }
}

async function handleDelete(cert) {
  if (cert.status === 'approved') {
    toast.value?.show('Sertifikat yang sudah di-ACC Guru BK tidak dapat dihapus.', 'error')
    return
  }

  const ok = await confirmModal.value?.open({
    title: 'Hapus Sertifikat Prestasi?',
    message: `Sertifikat "${cert.title}" beserta berkas fotonya di cloud akan dihapus permanen.`,
    confirmText: 'Ya, Hapus Permanen',
    cancelText: 'Batal',
    type: 'danger'
  })
  if (!ok) return

  const res = await achievementsStore.deleteCertificate(cert.id)
  if (res.success) {
    toast.value?.show(res.message, 'success')
  } else {
    toast.value?.show(res.message || 'Gagal menghapus sertifikat.', 'error')
  }
}

function statusBadge(status) {
  if (status === 'approved') {
    return {
      label: 'Disetujui (ACC)',
      cls: 'bg-emerald-600 text-white border-emerald-500'
    }
  }
  if (status === 'rejected') {
    return {
      label: 'Ditolak',
      cls: 'bg-rose-600 text-white border-rose-500'
    }
  }
  return {
    label: 'Menunggu ACC',
    cls: 'bg-amber-500 text-slate-950 border-amber-400'
  }
}
</script>

<template>
  <div class="min-h-screen w-full max-w-full overflow-x-clip bg-[#F8FAFC] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans flex flex-col">
    <PublicNavbar />
    <Toast ref="toast" />
    <ConfirmModal ref="confirmModal" />

    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <!-- Bento Header: Judul (8 cols) + Kuota Sertifikat (4 cols) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <section class="lg:col-span-8 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between gap-3">
          <div>
            <p class="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-400">
              Portofolio Prestasi &bull; SMA Negeri 2 Ngawi
            </p>
            <h1 class="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white tracking-tight mt-1">
              Prestasi &amp; Sertifikat Siswa
            </h1>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Catat prestasi kejuaraan kamu di sini. Sertifikat yang di-ACC Guru BK otomatis terhubung ke Portal Siswa Eligible.
            </p>
          </div>
        </section>

        <section class="lg:col-span-4 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Kuota Sertifikat
            </span>
            <span
              class="px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold border"
              :class="isLimitReached
                ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'"
            >
              {{ isLimitReached ? 'Penuh' : 'Tersedia' }}
            </span>
          </div>

          <div class="flex items-baseline gap-1.5">
            <span class="font-mono font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white tabular-nums">
              {{ myCount }}
            </span>
            <span class="font-mono text-sm font-semibold text-slate-400 tabular-nums">/ 5 Sertifikat</span>
          </div>

          <div class="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-300"
              :class="isLimitReached ? 'bg-rose-500' : 'bg-amber-500'"
              :style="{ width: `${Math.min(100, (myCount / 5) * 100)}%` }"
            ></div>
          </div>
        </section>
      </div>

      <!-- Form Input Prestasi -->
      <section class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Input Prestasi &amp; Unggah Sertifikat
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Maksimal <strong>5 sertifikat</strong> dan maksimal <strong>5 unggahan per hari</strong>. Jika butuh menambahkan lebih dari 5, hubungi Guru BK.
            </p>
          </div>
        </div>

        <div
          v-if="isLimitReached"
          class="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-start gap-3"
        >
          <i class="fa-solid fa-circle-info text-amber-600 mt-0.5 shrink-0"></i>
          <span>
            Kuota unggah mandiri kamu sudah penuh (<strong>5 / 5 sertifikat</strong>). Hapus salah satu sertifikat yang belum di-ACC jika ingin mengganti, atau hubungi Guru BK jika ingin menambahkan prestasi tambahan.
          </span>
        </div>

        <form v-else @submit.prevent="handleSubmit" class="space-y-4">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Kejuaraan <span class="text-rose-500">*</span>
              </label>
              <input
                v-model="formTitle"
                type="text"
                required
                placeholder="Contoh: Olimpiade Sains Nasional (OSN) Matematika"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Penyelenggara <span class="text-rose-500">*</span>
              </label>
              <input
                v-model="formOrganizer"
                type="text"
                required
                placeholder="Contoh: Puspresnas Kemendikbud / Universitas Airlangga"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Tingkat <span class="text-rose-500">*</span>
              </label>
              <select
                v-model="formLevel"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              >
                <option v-for="lvl in ACHIEVEMENT_LEVELS" :key="lvl" :value="lvl">{{ lvl }}</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Peringkat <span class="text-rose-500">*</span>
              </label>
              <select
                v-model="formRank"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              >
                <option v-for="rk in ACHIEVEMENT_RANKS" :key="rk" :value="rk">{{ rk }}</option>
              </select>
            </div>
          </div>

          <!-- Upload Foto Sertifikat -->
          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Foto Sertifikat (JPG / PNG / WebP, Maks. 5 MB) <span class="text-rose-500">*</span>
            </label>

            <div v-if="selectedPreviewUrl" class="relative w-full max-w-sm rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900">
              <img :src="selectedPreviewUrl" alt="Preview Sertifikat" class="w-full h-44 object-contain" />
              <button
                type="button"
                @click="clearSelectedFile"
                class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                title="Ganti file"
              >
                <i class="fa-solid fa-xmark"></i>
              </button>
            </div>

            <button
              v-else
              type="button"
              @click="showSourcePicker = true"
              class="w-full sm:w-auto min-w-[260px] flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-amber-500 hover:bg-amber-50/50 dark:hover:bg-amber-950/20 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
            >
              <i class="fa-solid fa-cloud-arrow-up text-amber-600"></i>
              <span>Upload Foto Sertifikat</span>
            </button>
          </div>

          <div class="flex justify-end pt-2">
            <button
              type="submit"
              :disabled="isSubmitting || !formTitle.trim() || !formOrganizer.trim() || !selectedFile"
              class="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm shadow-sm transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <i v-if="isSubmitting" class="fa-solid fa-spinner fa-spin"></i>
              <i v-else class="fa-solid fa-paper-plane"></i>
              <span>{{ isSubmitting ? 'Mengunggah...' : 'Simpan & Ajukan ACC' }}</span>
            </button>
          </div>
        </form>
      </section>

      <!-- Daftar & Filter Prestasi Saya -->
      <section class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Daftar Prestasi Saya
            </h2>
            <span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {{ filteredCertificates.length }}
            </span>
          </div>
          <span class="text-xs text-slate-500 dark:text-slate-400">
            Menampilkan prestasi milik {{ authStore.userName }}
          </span>
        </div>

        <!-- Baris Filter -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="relative">
            <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Cari nama kejuaraan / penyelenggara..."
              class="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>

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
            <option value="ALL">Semua Peringkat</option>
            <option v-for="rk in ACHIEVEMENT_RANKS" :key="rk" :value="rk">{{ rk }}</option>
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

        <!-- Loading / Empty / List -->
        <div v-if="achievementsStore.isLoading && myCount === 0" class="py-12 text-center text-slate-400 text-sm">
          <i class="fa-solid fa-spinner fa-spin mr-2"></i> Memuat data prestasi...
        </div>

        <div v-else-if="filteredCertificates.length === 0" class="py-12 text-center text-slate-400 text-sm">
          {{ myCount === 0 ? 'Belum ada prestasi yang diunggah.' : 'Tidak ada prestasi yang cocok dengan filter.' }}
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
            <div class="relative h-44 bg-slate-900 border-b border-slate-200 dark:border-slate-700 cursor-pointer" @click="lightboxUrl = cert.image_url">
              <img :src="getOptimizedImageUrl(cert.image_url, 600)" :alt="cert.title" loading="lazy" class="w-full h-full object-cover" />
              <span
                class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shadow-xs"
                :class="statusBadge(cert.status).cls"
              >
                {{ statusBadge(cert.status).label }}
              </span>
            </div>

            <div class="p-4 flex-1 flex flex-col justify-between gap-3">
              <div class="space-y-1.5">
                <h3 class="font-bold text-sm text-slate-900 dark:text-white line-clamp-2">
                  {{ cert.title }}
                </h3>
                <p class="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <i class="fa-solid fa-building-columns text-slate-400 text-[11px] shrink-0"></i>
                  <span class="truncate">{{ cert.organizer || '-' }}</span>
                </p>
                <div class="flex flex-wrap gap-1.5 pt-1">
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
                  <strong>Catatan Guru BK:</strong> {{ cert.rejection_reason }}
                </p>
              </div>

              <div class="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                <button
                  type="button"
                  @click="lightboxUrl = cert.image_url"
                  class="text-xs font-semibold text-[#0284C7] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  <i class="fa-solid fa-magnifying-glass-plus mr-1"></i>Lihat Foto
                </button>

                <button
                  v-if="cert.status !== 'approved'"
                  type="button"
                  @click="handleDelete(cert)"
                  class="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  <i class="fa-solid fa-trash-can"></i> Hapus
                </button>
                <span v-else class="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <i class="fa-solid fa-lock text-[11px]"></i> Terkunci (ACC)
                </span>
              </div>
            </div>
          </article>
        </div>
      </section>
    </main>

    <!-- Pilihan Sumber Upload (Kamera HP / Galeri) -->
    <div
      v-if="showSourcePicker"
      @click.self="showSourcePicker = false"
      class="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
    >
      <div class="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900 dark:text-white">Unggah Foto Sertifikat</h3>
          <button type="button" @click="showSourcePicker = false" class="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 flex items-center justify-center cursor-pointer">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div class="space-y-2.5">
          <label class="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 text-sm font-bold text-sky-800 dark:text-sky-200 cursor-pointer transition-colors">
            <div class="w-9 h-9 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
              <i class="fa-solid fa-camera"></i>
            </div>
            <div>
              <div>Ambil Foto (Kamera HP)</div>
              <div class="text-xs font-normal text-sky-700/80 dark:text-sky-300/80">Potret sertifikat langsung</div>
            </div>
            <input type="file" accept="image/*" capture="environment" class="hidden" @change="onPickFile" />
          </label>
          <label class="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors">
            <div class="w-9 h-9 rounded-lg bg-slate-700 dark:bg-slate-600 text-white flex items-center justify-center shrink-0">
              <i class="fa-regular fa-images"></i>
            </div>
            <div>
              <div>Pilih dari Galeri / File</div>
              <div class="text-xs font-normal text-slate-500 dark:text-slate-400">Unggah foto sertifikat tersimpan</div>
            </div>
            <input type="file" accept="image/png, image/jpeg, image/jpg, image/webp" class="hidden" @change="onPickFile" />
          </label>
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
