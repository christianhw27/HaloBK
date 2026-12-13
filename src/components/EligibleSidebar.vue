<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useEligibleStore } from '@/stores/eligible'

const props = defineProps({
  activeTab: {
    type: String,
    default: 'siswa'
  }
})

const emit = defineEmits(['update:activeTab', 'tab-change'])

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const eligibleStore = useEligibleStore()

const isDark = ref(false)
const isMobileOpen = ref(false)

function handleLogout() {
  authStore.logout()
  router.push('/')
}

onMounted(() => {
  if (localStorage.getItem('theme') === 'dark') {
    isDark.value = true
    document.documentElement.classList.add('dark')
  } else {
    isDark.value = false
    document.documentElement.classList.remove('dark')
  }
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})

watch(() => route.fullPath, () => {
  isMobileOpen.value = false
})

function handleKeydown(e) {
  if (e.key === 'Escape' && isMobileOpen.value) {
    isMobileOpen.value = false
  }
}

function toggleDarkMode() {
  isDark.value = !isDark.value
  if (isDark.value) {
    document.documentElement.classList.add('dark')
    localStorage.setItem('theme', 'dark')
  } else {
    document.documentElement.classList.remove('dark')
    localStorage.setItem('theme', 'light')
  }
}

function selectTab(tabKey) {
  emit('update:activeTab', tabKey)
  emit('tab-change', tabKey)
  isMobileOpen.value = false
}
</script>

<template>
  <!-- SUB-BAR NAVIGASI KHUSUS MOBILE (< lg) DI BAWAH NAVBAR UTAMA -->
  <div class="lg:hidden sticky top-[71px] sm:top-[79px] z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 w-full max-w-full min-w-0">
    <button
      @click="isMobileOpen = !isMobileOpen"
      type="button"
      class="group inline-flex items-center gap-2 pl-2 pr-3 py-1.5 min-h-[36px] rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold tracking-tight active:scale-[0.98] transition-colors shrink-0 cursor-pointer"
      :aria-expanded="isMobileOpen"
      aria-label="Buka Menu Eligible"
    >
      <i class="fa-solid fa-bars-staggered text-[11px]" aria-hidden="true"></i>
      <span>Menu Eligible</span>
      <i class="fa-solid fa-chevron-right text-[10px] opacity-75 group-hover:translate-x-0.5 transition-transform" aria-hidden="true"></i>
    </button>

    <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 text-[11px] font-semibold text-purple-700 dark:text-purple-300 min-w-0 truncate">
      <span class="w-1.5 h-1.5 rounded-full bg-purple-600 shrink-0" aria-hidden="true"></span>
      <span class="truncate">{{ authStore.userRole === 'admin' ? 'Kelola SNBP' : 'Portal SNBP' }}</span>
    </div>
  </div>

  <!-- BACKDROP OVERLAY UNTUK MOBILE DRAWER (DI BAWAH TOPBAR) -->
  <Transition
    enter-active-class="transition-opacity duration-200 ease-out"
    enter-from-class="opacity-0"
    enter-to-class="opacity-100"
    leave-active-class="transition-opacity duration-150 ease-in"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="isMobileOpen"
      @click="isMobileOpen = false"
      class="lg:hidden fixed inset-x-0 bottom-0 top-[71px] sm:top-[79px] z-[35] bg-slate-950/55 backdrop-blur-xs"
      aria-hidden="true"
    ></div>
  </Transition>

  <!-- SIDEBAR CONTAINER MODUL ELIGIBLE (DESKTOP & MOBILE: FIXED ASIDE DOCKING DI BAWAH TOPBAR) -->
  <aside
    class="fixed top-[71px] sm:top-[79px] left-0 z-[38] lg:z-30 h-[calc(100dvh-71px)] sm:h-[calc(100dvh-79px)] lg:h-[calc(100vh-79px)] w-64 xl:w-72 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between shrink-0 transition-transform duration-200 ease-out"
    :class="isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'"
    aria-label="Navigasi Samping Modul Eligible"
  >
    <!-- SISI ATAS: LOGO & MENU UTAMA -->
    <div class="flex-1 flex flex-col overflow-y-auto">
      
      <!-- Brand & Identitas Modul -->
      <div class="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <router-link :to="authStore.userRole === 'admin' ? '/admin/eligible' : '/eligible'" class="flex items-center gap-2.5 group focus-visible:rounded-xl">
          <div class="w-9 h-9 rounded-xl bg-purple-700 text-white flex items-center justify-center text-sm font-bold transition-colors group-hover:bg-purple-800">
            <i class="fa-solid fa-award" aria-hidden="true"></i>
          </div>
          <div>
            <span class="font-display font-bold text-sm text-slate-900 dark:text-white leading-tight block">
              Siswa Eligible
            </span>
            <p class="font-mono text-[11px] text-purple-700 dark:text-purple-300 font-medium mt-0.5">
              Seleksi SNBP
            </p>
          </div>
        </router-link>

        <!-- Tombol Tutup Khusus Mobile Drawer -->
        <button
          @click="isMobileOpen = false"
          type="button"
          class="lg:hidden w-8 h-8 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center"
          aria-label="Tutup menu navigasi"
        >
          <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
        </button>
      </div>

      <!-- Kartu Status Akun Pengguna -->
      <div class="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30">
        <div class="flex items-center justify-between mb-2">
          <span class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
            Masuk Sebagai
          </span>
          <span
            class="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md border"
            :class="authStore.userRole === 'admin'
              ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800'
              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'"
          >
            {{ authStore.userRole === 'admin' ? 'Guru BK' : 'Siswa Eligible' }}
          </span>
        </div>

        <div class="w-full py-2 px-3 rounded-xl text-sm font-semibold flex items-center justify-between border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
          <div class="flex items-center gap-2 truncate">
            <span
              class="w-2 h-2 rounded-full shrink-0"
              :class="authStore.userRole === 'admin' ? 'bg-purple-600' : 'bg-amber-500'"
              aria-hidden="true"
            ></span>
            <span class="truncate font-semibold">{{ authStore.userName }}</span>
          </div>
          <span class="font-mono text-[11px] font-medium text-purple-700 dark:text-purple-300 shrink-0">
            {{ eligibleStore.currentAcademicYear }}
          </span>
        </div>
      </div>

      <!-- Menu Navigasi Utama Modul Eligible -->
      <nav class="p-3.5 space-y-1 flex-1" aria-label="Menu Modul Eligible">
        <div class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500 px-2.5 py-1.5">
          Menu Seleksi SNBP
        </div>

        <!-- JIKA USER ADALAH ADMIN / GURU BK -->
        <template v-if="authStore.userRole === 'admin'">
          <!-- 1. Daftar Siswa -->
          <button
            type="button"
            @click="selectTab('siswa')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center justify-between transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'siswa'
              ? 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                :class="props.activeTab === 'siswa'
                  ? 'bg-purple-700 text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
              >
                <i class="fa-solid fa-users-gear text-xs" aria-hidden="true"></i>
              </span>
              <span class="truncate">Daftar Siswa &amp; Kuota</span>
            </div>
            <span class="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold tabular-nums bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300">
              {{ eligibleStore.allEligibleStudents.length }}
            </span>
          </button>

          <!-- 2. Validasi / ACC Ganda -->
          <button
            type="button"
            @click="selectTab('validasi')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center justify-between transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'validasi'
              ? 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                :class="props.activeTab === 'validasi'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
              >
                <i class="fa-solid fa-check-double text-xs" aria-hidden="true"></i>
              </span>
              <span class="truncate">Validasi / ACC Ganda</span>
            </div>
          </button>

          <!-- 3. Matriks Nilai & Ranking -->
          <button
            type="button"
            @click="selectTab('ranking')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'ranking'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <span
              class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
              :class="props.activeTab === 'ranking'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
            >
              <i class="fa-solid fa-table-list text-xs" aria-hidden="true"></i>
            </span>
            <span class="truncate">Matriks &amp; Auto-Ranking</span>
          </button>

          <!-- 4. Master Mata Pelajaran -->
          <button
            type="button"
            @click="selectTab('mapel')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'mapel'
              ? 'bg-indigo-50 text-indigo-900 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <span
              class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
              :class="props.activeTab === 'mapel'
                ? 'bg-indigo-700 text-white'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
            >
              <i class="fa-solid fa-book-open text-xs" aria-hidden="true"></i>
            </span>
            <span class="truncate">Master Mata Pelajaran</span>
          </button>

          <!-- 5. Sinkronisasi Data SNPMB -->
          <button
            type="button"
            @click="selectTab('sync')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'sync'
              ? 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <span
              class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
              :class="props.activeTab === 'sync'
                ? 'bg-sky-700 text-white'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
            >
              <i class="fa-solid fa-cloud-arrow-down text-xs" aria-hidden="true"></i>
            </span>
            <span class="truncate">Sinkronisasi SNPMB</span>
          </button>

          <!-- 6. Arsip Eligible Tahunan -->
          <button
            type="button"
            @click="selectTab('arsip')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'arsip'
              ? 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <span
              class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
              :class="props.activeTab === 'arsip'
                ? 'bg-amber-600 text-white'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
            >
              <i class="fa-solid fa-folder-open text-xs" aria-hidden="true"></i>
            </span>
            <span class="truncate">Arsip Eligible</span>
          </button>
        </template>

        <!-- JIKA USER ADALAH SISWA ELIGIBLE -->
        <template v-else>
          <!-- 1. Pilihan PTN -->
          <button
            type="button"
            @click="selectTab('pilihan')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'pilihan'
              ? 'bg-purple-50 text-purple-900 border-purple-200 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                :class="props.activeTab === 'pilihan'
                  ? 'bg-purple-700 text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
              >
                <i class="fa-solid fa-building-columns text-xs" aria-hidden="true"></i>
              </span>
              <span class="truncate">1. Pilihan PTN &amp; Prodi</span>
            </div>
            <span
              v-if="eligibleStore.myEligibleData?.choice_status === 'rejected'"
              class="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0"
            >
              Revisi
            </span>
          </button>

          <!-- 2. Nilai Rapor S1-S5 -->
          <button
            type="button"
            @click="selectTab('nilai')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'nilai'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                :class="props.activeTab === 'nilai'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
              >
                <i class="fa-solid fa-graduation-cap text-xs" aria-hidden="true"></i>
              </span>
              <span class="truncate">2. Nilai Rapor S1–S5</span>
            </div>
            <span
              v-if="eligibleStore.myEligibleData?.grade_status === 'rejected'"
              class="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0"
            >
              Revisi
            </span>
          </button>

          <!-- 3. Portofolio Sertifikat -->
          <button
            type="button"
            @click="selectTab('sertifikat')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'sertifikat'
              ? 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                :class="props.activeTab === 'sertifikat'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
              >
                <i class="fa-solid fa-certificate text-xs" aria-hidden="true"></i>
              </span>
              <span class="truncate">3. Portofolio Sertifikat</span>
            </div>
            <span
              v-if="eligibleStore.myCertificates.some(c => c.status === 'rejected')"
              class="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0"
            >
              Revisi
            </span>
          </button>

          <!-- 4. Kartu KIP (Opsional) -->
          <button
            type="button"
            @click="selectTab('kip')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'kip'
              ? 'bg-teal-50 text-teal-900 border-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                :class="props.activeTab === 'kip'
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
              >
                <i class="fa-solid fa-id-card text-xs" aria-hidden="true"></i>
              </span>
              <span class="truncate">4. KIP</span>
            </div>
            <span
              v-if="eligibleStore.myEligibleData?.kip_photo_url"
              class="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0"
            >
              Terunggah
            </span>
          </button>

          <!-- 5. Arsip Eligible Tahunan -->
          <button
            type="button"
            @click="selectTab('arsip')"
            class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors border text-left cursor-pointer"
            :class="props.activeTab === 'arsip'
              ? 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800'
              : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
          >
            <span
              class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
              :class="props.activeTab === 'arsip'
                ? 'bg-sky-700 text-white'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
            >
              <i class="fa-solid fa-folder-open text-xs" aria-hidden="true"></i>
            </span>
            <span class="truncate">5. Arsip Eligible</span>
          </button>
        </template>
      </nav>
    </div>

    <!-- SISI BAWAH: TEMA & INFO SISTEM -->
    <div class="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2 bg-slate-50/50 dark:bg-slate-900">
      <!-- Tombol Keluar dari Akun -->
      <button
        @click="handleLogout"
        type="button"
        class="w-full py-2 px-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-rose-950/20 hover:bg-rose-50 dark:hover:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
      >
        <div class="flex items-center gap-2">
          <i class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true"></i>
          <span>Keluar dari Akun</span>
        </div>
        <i class="fa-solid fa-chevron-right text-[10px] opacity-60" aria-hidden="true"></i>
      </button>

      <!-- Tombol Pengubah Tema -->
      <button
        @click="toggleDarkMode"
        type="button"
        class="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
      >
        <div class="flex items-center gap-2.5">
          <i v-if="isDark" class="fa-solid fa-sun text-amber-400 text-xs" aria-hidden="true"></i>
          <i v-else class="fa-solid fa-moon text-purple-700 text-xs" aria-hidden="true"></i>
          <span>{{ isDark ? 'Mode Terang' : 'Mode Gelap' }}</span>
        </div>
        <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {{ isDark ? 'Gelap' : 'Terang' }}
        </span>
      </button>

      <!-- Informasi Footer Sekolah -->
      <div class="text-xs text-slate-500 dark:text-slate-400 pt-1.5 leading-snug">
        <p class="font-semibold text-slate-800 dark:text-slate-300">SMA Negeri 2 Ngawi</p>
        <p class="text-[11px] text-slate-400 mt-0.5">Modul Seleksi Siswa Eligible SNBP</p>
      </div>
    </div>
  </aside>
</template>
