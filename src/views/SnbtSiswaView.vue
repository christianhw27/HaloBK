<script setup>
import { computed, onMounted, ref } from 'vue'
import PublicNavbar from '@/components/PublicNavbar.vue'
import CampusCombobox from '@/components/CampusCombobox.vue'
import ProdiCombobox from '@/components/ProdiCombobox.vue'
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

// Form 4 Pilihan Prodi
const choices = ref([
  { priority: 1, campus: '', major: '' },
  { priority: 2, campus: '', major: '' },
  { priority: 3, campus: '', major: '' },
  { priority: 4, campus: '', major: '' }
])

const acceptedStatus = ref('belum_diumumkan') // 'belum_diumumkan' | 'diterima' | 'tidak_diterima'
const acceptedChoice = ref(1)
const acceptedCampus = ref('')
const acceptedMajor = ref('')
const notes = ref('')

// Upload Bukti SNBT
const selectedFile = ref(null)
const previewUrl = ref('')
const existingProofUrl = ref('')
const removeExistingProof = ref(false)
const lightboxUrl = ref('')
const isPageReady = ref(false)

const isAdmin = computed(() => authStore.userRole === 'admin')
const isSessionOpen = computed(() => sessionsStore.isSessionOpen('snbt'))
const isLocked = computed(() => !isAdmin.value && !isSessionOpen.value)

const filledChoicesCount = computed(() => {
  return choices.value.filter((c) => c.campus.trim() && c.major.trim()).length
})

const activeProofDisplayUrl = computed(() => {
  if (previewUrl.value) return previewUrl.value
  if (removeExistingProof.value) return ''
  return existingProofUrl.value || ''
})

const statusLabel = computed(() => {
  if (acceptedStatus.value === 'diterima') return 'Diterima'
  if (acceptedStatus.value === 'tidak_diterima') return 'Tidak Diterima'
  return 'Belum Diumumkan'
})

const statusBadgeClass = computed(() => {
  if (acceptedStatus.value === 'diterima') {
    return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
  }
  if (acceptedStatus.value === 'tidak_diterima') {
    return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800'
  }
  return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
})

function syncFormFromSubmission(sub) {
  if (!sub) {
    choices.value = [
      { priority: 1, campus: '', major: '' },
      { priority: 2, campus: '', major: '' },
      { priority: 3, campus: '', major: '' },
      { priority: 4, campus: '', major: '' }
    ]
    acceptedStatus.value = 'belum_diumumkan'
    acceptedChoice.value = 1
    acceptedCampus.value = ''
    acceptedMajor.value = ''
    notes.value = ''
    existingProofUrl.value = ''
    removeExistingProof.value = false
    return
  }

  choices.value = [
    { priority: 1, campus: sub.choice_1_campus || '', major: sub.choice_1_major || '' },
    { priority: 2, campus: sub.choice_2_campus || '', major: sub.choice_2_major || '' },
    { priority: 3, campus: sub.choice_3_campus || '', major: sub.choice_3_major || '' },
    { priority: 4, campus: sub.choice_4_campus || '', major: sub.choice_4_major || '' }
  ]
  acceptedStatus.value = sub.accepted_status || 'belum_diumumkan'
  acceptedChoice.value = sub.accepted_choice || 1
  acceptedCampus.value = sub.accepted_campus || ''
  acceptedMajor.value = sub.accepted_major || ''
  notes.value = sub.notes || ''
  existingProofUrl.value = sub.proof_url || ''
  removeExistingProof.value = false
}

onMounted(async () => {
  await Promise.all([
    sessionsStore.fetchSessions(),
    snbtStore.fetchMySubmission()
  ])
  syncFormFromSubmission(snbtStore.mySubmission)
  isPageReady.value = true
})

function selectAcceptedChoice(priority) {
  if (isLocked.value) return
  acceptedChoice.value = priority
  const found = choices.value.find((c) => c.priority === priority)
  if (found) {
    acceptedCampus.value = found.campus || ''
    acceptedMajor.value = found.major || ''
  }
}

function handleStatusChange(nextStatus) {
  if (isLocked.value) return
  acceptedStatus.value = nextStatus
  if (nextStatus === 'diterima') {
    const chosen = choices.value.find((c) => c.priority === acceptedChoice.value)
    if (chosen && (chosen.campus || chosen.major)) {
      acceptedCampus.value = chosen.campus || acceptedCampus.value
      acceptedMajor.value = chosen.major || acceptedMajor.value
    } else {
      const firstFilled = choices.value.find((c) => c.campus.trim() || c.major.trim())
      if (firstFilled) {
        acceptedChoice.value = firstFilled.priority
        acceptedCampus.value = firstFilled.campus
        acceptedMajor.value = firstFilled.major
      }
    }
  }
}

function onCampusChange(idx, newCampus) {
  if (choices.value[idx].campus !== newCampus) {
    choices.value[idx].campus = newCampus
    choices.value[idx].major = ''
    if (acceptedStatus.value === 'diterima' && acceptedChoice.value === idx + 1) {
      acceptedCampus.value = newCampus
      acceptedMajor.value = ''
    }
  }
}

function onMajorChange(idx, newMajor) {
  choices.value[idx].major = newMajor
  if (acceptedStatus.value === 'diterima' && acceptedChoice.value === idx + 1) {
    acceptedMajor.value = newMajor
  }
}

function onPickProofFile(event) {
  if (isLocked.value) return
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return

  if (!file.type.startsWith('image/')) {
    toast.value?.show('Lampiran bukti harus berupa berkas gambar (JPG, PNG, atau WEBP).', 'error')
    return
  }

  if (file.size > 5 * 1024 * 1024) {
    toast.value?.show('Ukuran berkas melebihi batas maksimal 5 MB!', 'error')
    return
  }

  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  selectedFile.value = file
  previewUrl.value = URL.createObjectURL(file)
  removeExistingProof.value = false
}

async function handleRemoveProof() {
  if (isLocked.value) return
  if (selectedFile.value) {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    selectedFile.value = null
    previewUrl.value = ''
    return
  }

  const ok = await confirmModal.value?.open({
    title: 'Hapus Bukti SNBT?',
    message: 'Foto bukti yang sudah diunggah akan dihapus saat Anda menekan tombol Simpan Data SNBT.',
    confirmText: 'Hapus',
    cancelText: 'Batal',
    type: 'warning'
  })
  if (!ok) return
  removeExistingProof.value = true
}

function getChoiceLogo(campusName) {
  return getInstitutionLogo(campusName)
}

function formatUpdatedAt(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
}

async function handleSave() {
  if (isLocked.value) {
    toast.value?.show('Sesi pengisian SNBT sedang ditutup oleh Guru BK.', 'warning')
    return
  }

  if (filledChoicesCount.value === 0) {
    toast.value?.show('Isi minimal 1 pilihan PTN & Program Studi terlebih dahulu.', 'warning')
    return
  }

  if (acceptedStatus.value === 'diterima') {
    const targetChoice = choices.value.find((c) => c.priority === acceptedChoice.value)
    const finalCampus = (acceptedCampus.value || targetChoice?.campus || '').trim()
    const finalMajor = (acceptedMajor.value || targetChoice?.major || '').trim()
    if (!finalCampus || !finalMajor) {
      toast.value?.show('Lengkapi nama PTN & Program Studi tempat Anda diterima.', 'warning')
      return
    }
    acceptedCampus.value = finalCampus
    acceptedMajor.value = finalMajor
  }

  const res = await snbtStore.saveMySubmission({
    choice_1_campus: choices.value[0].campus,
    choice_1_major: choices.value[0].major,
    choice_2_campus: choices.value[1].campus,
    choice_2_major: choices.value[1].major,
    choice_3_campus: choices.value[2].campus,
    choice_3_major: choices.value[2].major,
    choice_4_campus: choices.value[3].campus,
    choice_4_major: choices.value[3].major,
    accepted_status: acceptedStatus.value,
    accepted_choice: acceptedStatus.value === 'diterima' ? acceptedChoice.value : null,
    accepted_campus: acceptedStatus.value === 'diterima' ? acceptedCampus.value : null,
    accepted_major: acceptedStatus.value === 'diterima' ? acceptedMajor.value : null,
    notes: notes.value,
    proofFile: selectedFile.value,
    removeExistingProof: removeExistingProof.value
  })

  if (res.success) {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    selectedFile.value = null
    previewUrl.value = ''
    syncFormFromSubmission(res.data)
    toast.value?.show(res.message || 'Data SNBT berhasil disimpan.', 'success')
  } else {
    toast.value?.show(res.message || 'Gagal menyimpan data SNBT.', 'error')
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
    <PublicNavbar />
    <Toast ref="toast" />
    <ConfirmModal ref="confirmModal" />

    <main class="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5">
      <!-- HEADER -->
      <section class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 shadow-xs">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div class="flex items-start gap-3.5">
            <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-sm">
              <i class="fa-solid fa-file-signature text-lg sm:text-xl" aria-hidden="true"></i>
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="font-display font-bold text-lg sm:text-2xl text-slate-900 dark:text-white tracking-tight">
                  Portal Pendataan SNBT
                </h1>
                <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  TA {{ snbtStore.academicYear }}
                </span>
              </div>
              <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Catat 4 pilihan program studi SNBT, hasil diterima di mana, dan lampirkan bukti pengumuman atau kartu peserta.
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <span
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border"
              :class="isSessionOpen
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'"
            >
              <i :class="isSessionOpen ? 'fa-solid fa-lock-open' : 'fa-solid fa-lock'" class="text-[11px]" aria-hidden="true"></i>
              <span>{{ isSessionOpen ? 'Sesi Pengisian Dibuka' : 'Sesi Pengisian Ditutup' }}</span>
            </span>
          </div>
        </div>

        <!-- Ringkasan Cepat Bento -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 mt-5">
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850 p-3">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Pilihan Terisi</p>
            <p class="text-xl sm:text-2xl font-display font-bold text-indigo-700 dark:text-indigo-300 mt-1">
              {{ filledChoicesCount }}<span class="text-sm font-semibold text-slate-400"> / 4</span>
            </p>
          </div>
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850 p-3">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Status Hasil</p>
            <div class="mt-1.5">
              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border" :class="statusBadgeClass">
                {{ statusLabel }}
              </span>
            </div>
          </div>
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850 p-3">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Lampiran Bukti</p>
            <p class="text-xs sm:text-sm font-bold mt-1.5 flex items-center gap-1.5" :class="activeProofDisplayUrl ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'">
              <i :class="activeProofDisplayUrl ? 'fa-solid fa-circle-check' : 'fa-regular fa-clock'" aria-hidden="true"></i>
              <span>{{ activeProofDisplayUrl ? 'Terlampir' : 'Belum Upload' }}</span>
            </p>
          </div>
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850 p-3">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Terakhir Diubah</p>
            <p class="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1.5 truncate">
              {{ snbtStore.mySubmission?.updated_at ? formatUpdatedAt(snbtStore.mySubmission.updated_at) : 'Belum ada data' }}
            </p>
          </div>
        </div>
      </section>

      <!-- BANNER SESI DITUTUP -->
      <div
        v-if="isLocked"
        class="rounded-2xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-3.5 flex items-start gap-3"
        role="status"
      >
        <div class="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
          <i class="fa-solid fa-lock text-sm" aria-hidden="true"></i>
        </div>
        <div class="min-w-0 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <p class="font-bold">Sesi pengisian SNBT sedang ditutup oleh Guru BK</p>
          <p class="mt-0.5 text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
            Halaman ini tetap dapat Anda buka untuk melihat data yang sudah tercatat, namun pengisian, perubahan pilihan, maupun unggah bukti dinonaktifkan sementara hingga sesi dibuka kembali.
          </p>
        </div>
      </div>

      <!-- LOADING -->
      <div v-if="!isPageReady" class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
        <i class="fa-solid fa-spinner fa-spin text-indigo-600 text-lg mb-2" aria-hidden="true"></i>
        <p>Memuat data SNBT Anda...</p>
      </div>

      <!-- FORM UTAMA -->
      <form v-else @submit.prevent="handleSave" class="space-y-5">
        <!-- 1. 4 PILIHAN PROGRAM STUDI -->
        <section class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-4">
          <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
                <i class="fa-solid fa-list-ol text-indigo-600 dark:text-indigo-400" aria-hidden="true"></i>
                <span>1. Empat Pilihan Program Studi</span>
              </h2>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Isi sesuai urutan prioritas pada akun SNPMB Anda (minimal 1 pilihan wajib diisi).
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            <div
              v-for="(item, idx) in choices"
              :key="item.priority"
              class="rounded-2xl border p-3.5 sm:p-4 space-y-3 transition-colors"
              :class="acceptedStatus === 'diterima' && acceptedChoice === item.priority
                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/60'"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {{ item.priority }}
                  </span>
                  <span class="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                    Pilihan {{ item.priority }}
                  </span>
                  <span v-if="item.priority === 1" class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    Utama
                  </span>
                  <span
                    v-if="acceptedStatus === 'diterima' && acceptedChoice === item.priority"
                    class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 inline-flex items-center gap-1"
                  >
                    <i class="fa-solid fa-check text-[9px]" aria-hidden="true"></i>
                    Diterima
                  </span>
                </div>

                <img
                  v-if="item.campus && getChoiceLogo(item.campus)"
                  :src="getChoiceLogo(item.campus)"
                  :alt="item.campus"
                  class="w-7 h-7 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                />
              </div>

              <div class="space-y-2.5">
                <div>
                  <label :for="`snbt-campus-${item.priority}`" class="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Perguruan Tinggi Negeri (PTN)
                  </label>
                  <CampusCombobox
                    :id="`snbt-campus-${item.priority}`"
                    :model-value="item.campus"
                    :only-ptn="true"
                    :disabled="isLocked"
                    placeholder="Cari nama PTN (contoh: ITS, UNESA, UGM)..."
                    @update:model-value="(val) => onCampusChange(idx, val)"
                  />
                </div>

                <div>
                  <label :for="`snbt-major-${item.priority}`" class="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Program Studi
                  </label>
                  <ProdiCombobox
                    :id="`snbt-major-${item.priority}`"
                    :model-value="item.major"
                    :campus="item.campus"
                    :disabled="isLocked || !item.campus"
                    placeholder="Pilih atau ketik program studi..."
                    @update:model-value="(val) => onMajorChange(idx, val)"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 2. HASIL SELEKSI & DITERIMA DI MANA -->
        <section class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-4">
          <div class="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <i class="fa-solid fa-bullseye text-indigo-600 dark:text-indigo-400" aria-hidden="true"></i>
              <span>2. Hasil Seleksi (Diterima di Mana)</span>
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Perbarui bagian ini setelah pengumuman resmi SNBT dirilis.
            </p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              :disabled="isLocked"
              @click="handleStatusChange('belum_diumumkan')"
              class="px-3.5 py-3 rounded-xl border text-left transition-all flex items-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
              :class="acceptedStatus === 'belum_diumumkan'
                ? 'border-indigo-400 bg-indigo-50/80 text-indigo-900 dark:bg-indigo-950/50 dark:border-indigo-600 dark:text-indigo-200 ring-1 ring-indigo-400/40'
                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300'"
            >
              <i class="fa-regular fa-clock text-base shrink-0" aria-hidden="true"></i>
              <div>
                <p class="text-xs sm:text-sm font-bold">Belum Diumumkan</p>
                <p class="text-[11px] opacity-75">Menunggu hasil resmi</p>
              </div>
            </button>

            <button
              type="button"
              :disabled="isLocked"
              @click="handleStatusChange('diterima')"
              class="px-3.5 py-3 rounded-xl border text-left transition-all flex items-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
              :class="acceptedStatus === 'diterima'
                ? 'border-emerald-400 bg-emerald-50/80 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-600 dark:text-emerald-200 ring-1 ring-emerald-400/40'
                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300'"
            >
              <i class="fa-solid fa-circle-check text-base shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true"></i>
              <div>
                <p class="text-xs sm:text-sm font-bold">Diterima</p>
                <p class="text-[11px] opacity-75">Lulus seleksi SNBT</p>
              </div>
            </button>

            <button
              type="button"
              :disabled="isLocked"
              @click="handleStatusChange('tidak_diterima')"
              class="px-3.5 py-3 rounded-xl border text-left transition-all flex items-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
              :class="acceptedStatus === 'tidak_diterima'
                ? 'border-rose-400 bg-rose-50/80 text-rose-900 dark:bg-rose-950/50 dark:border-rose-600 dark:text-rose-200 ring-1 ring-rose-400/40'
                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300'"
            >
              <i class="fa-solid fa-circle-xmark text-base shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true"></i>
              <div>
                <p class="text-xs sm:text-sm font-bold">Tidak Diterima</p>
                <p class="text-[11px] opacity-75">Belum lulus SNBT</p>
              </div>
            </button>
          </div>

          <div v-if="acceptedStatus === 'diterima'" class="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3">
            <p class="text-xs font-bold text-emerald-900 dark:text-emerald-200">
              Pilih nomor pilihan tempat Anda diterima:
            </p>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                v-for="item in choices"
                :key="`acc-${item.priority}`"
                type="button"
                :disabled="isLocked"
                @click="selectAcceptedChoice(item.priority)"
                class="px-3 py-2 rounded-xl border text-left text-xs transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                :class="acceptedChoice === item.priority
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-800 text-slate-700 dark:text-slate-200 hover:border-emerald-400'"
              >
                <p class="font-bold">Pilihan {{ item.priority }}</p>
                <p class="text-[10px] opacity-85 truncate mt-0.5">{{ item.major || 'Belum diisi' }}</p>
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label class="block text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 mb-1">
                  PTN Diterima
                </label>
                <input
                  v-model="acceptedCampus"
                  type="text"
                  :disabled="isLocked"
                  placeholder="Otomatis dari pilihan di atas"
                  class="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-70"
                />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 mb-1">
                  Program Studi Diterima
                </label>
                <input
                  v-model="acceptedMajor"
                  type="text"
                  :disabled="isLocked"
                  placeholder="Otomatis dari pilihan di atas"
                  class="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-70"
                />
              </div>
            </div>
          </div>
        </section>

        <!-- 3. LAMPIRAN BUKTI & CATATAN -->
        <section class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-4">
          <div class="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <i class="fa-solid fa-paperclip text-indigo-600 dark:text-indigo-400" aria-hidden="true"></i>
              <span>3. Lampiran Bukti &amp; Catatan</span>
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Unggah foto atau screenshot kartu peserta / pengumuman SNBT (format JPG, PNG, WEBP, maks. 5 MB).
            </p>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="space-y-3">
              <div
                v-if="activeProofDisplayUrl"
                class="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-850 group"
              >
                <img
                  :src="previewUrl || getOptimizedImageUrl(activeProofDisplayUrl, { width: 900 })"
                  alt="Bukti SNBT"
                  class="w-full max-h-64 object-contain bg-slate-900/5 dark:bg-slate-950 cursor-zoom-in"
                  @click="lightboxUrl = activeProofDisplayUrl"
                />
                <div class="p-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    @click="lightboxUrl = activeProofDisplayUrl"
                    class="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline flex items-center gap-1.5"
                  >
                    <i class="fa-solid fa-magnifying-glass-plus" aria-hidden="true"></i>
                    <span>Perbesar</span>
                  </button>
                  <div v-if="!isLocked" class="flex items-center gap-2">
                    <label class="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer">
                      Ganti
                      <input type="file" accept="image/*" class="hidden" @change="onPickProofFile" />
                    </label>
                    <button
                      type="button"
                      @click="handleRemoveProof"
                      class="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </div>

              <label
                v-else
                class="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors"
                :class="isLocked
                  ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-400 cursor-not-allowed'
                  : 'border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 hover:border-indigo-400 cursor-pointer text-slate-600 dark:text-slate-300'"
              >
                <div class="w-11 h-11 rounded-2xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center mb-2.5">
                  <i class="fa-solid fa-cloud-arrow-up text-lg" aria-hidden="true"></i>
                </div>
                <p class="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                  {{ isLocked ? 'Upload bukti dinonaktifkan' : 'Klik untuk unggah bukti SNBT' }}
                </p>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Foto/screenshot pengumuman atau kartu peserta (maks. 5 MB)
                </p>
                <input
                  type="file"
                  accept="image/*"
                  class="hidden"
                  :disabled="isLocked"
                  @change="onPickProofFile"
                />
              </label>
            </div>

            <div class="flex flex-col">
              <label for="snbt-notes" class="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Catatan Tambahan (Opsional)
              </label>
              <textarea
                id="snbt-notes"
                v-model="notes"
                rows="6"
                :disabled="isLocked"
                placeholder="Contoh: Nomor peserta, info jadwal daftar ulang, atau keterangan lainnya..."
                class="flex-1 w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-65 disabled:cursor-not-allowed resize-none"
              ></textarea>
            </div>
          </div>
        </section>

        <!-- TOMBOL SIMPAN -->
        <div class="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <p class="text-xs text-slate-500 dark:text-slate-400">
            <template v-if="isLocked">
              Mode lihat saja karena sesi pengisian sedang ditutup oleh Guru BK.
            </template>
            <template v-else>
              Pastikan pilihan dan bukti sudah sesuai sebelum menyimpan.
            </template>
          </p>

          <button
            type="submit"
            :disabled="isLocked || snbtStore.isSaving"
            class="w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-sm text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed shadow-sm transition-all inline-flex items-center justify-center gap-2"
          >
            <i v-if="snbtStore.isSaving" class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
            <i v-else-if="isLocked" class="fa-solid fa-lock" aria-hidden="true"></i>
            <i v-else class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
            <span>{{ snbtStore.isSaving ? 'Menyimpan...' : (isLocked ? 'Sesi Ditutup' : 'Simpan Data SNBT') }}</span>
          </button>
        </div>
      </form>
    </main>

    <!-- LIGHTBOX BUKTI -->
    <div
      v-if="lightboxUrl"
      class="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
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
