<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAlumniStore } from '@/stores/alumni'
import { useEligibleStore } from '@/stores/eligible'
import { useChatStore } from '@/stores/chat'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const alumniStore = useAlumniStore()
const eligibleStore = useEligibleStore()
const chatStore = useChatStore()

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

// Tutup drawer mobile secara otomatis saat rute atau query berpindah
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
</script>

<template>
  <!-- SUB-BAR NAVIGASI KHUSUS MOBILE (< lg) DI BAWAH NAVBAR UTAMA -->
  <div class="lg:hidden sticky top-[71px] sm:top-[79px] z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 w-full max-w-full min-w-0">
    <button
      @click="isMobileOpen = !isMobileOpen"
      type="button"
      class="group inline-flex items-center gap-2 pl-2 pr-3 py-1.5 min-h-[36px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-semibold tracking-tight active:scale-[0.98] transition-colors shrink-0 cursor-pointer"
      :aria-expanded="isMobileOpen"
      aria-label="Buka Menu Tracer Study"
    >
      <i class="fa-solid fa-bars-staggered text-[11px]" aria-hidden="true"></i>
      <span>Menu Tracer Study</span>
      <i class="fa-solid fa-chevron-right text-[10px] opacity-75 group-hover:translate-x-0.5 transition-transform" aria-hidden="true"></i>
    </button>

    <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 min-w-0 truncate">
      <span class="w-1.5 h-1.5 rounded-full bg-[#0369A1] dark:bg-sky-400 shrink-0" aria-hidden="true"></span>
      <span class="truncate">Tracer Study</span>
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

  <!-- SIDEBAR CONTAINER (DESKTOP & MOBILE: FIXED ASIDE DOCKING DI BAWAH TOPBAR) -->
  <aside
    class="fixed top-[71px] sm:top-[79px] left-0 z-[38] lg:z-30 h-[calc(100dvh-71px)] sm:h-[calc(100dvh-79px)] lg:h-[calc(100vh-79px)] w-64 xl:w-72 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between shrink-0 transition-transform duration-200 ease-out"
    :class="isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'"
    aria-label="Navigasi Samping"
  >
    <!-- SISI ATAS: LOGO & MENU UTAMA -->
    <div class="flex-1 flex flex-col overflow-y-auto">
      
      <!-- Brand & Identitas Modul Tracer Study -->
      <div class="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <router-link to="/tracer-study" class="flex items-center gap-2.5 group focus-visible:rounded-xl">
          <div class="w-9 h-9 rounded-xl bg-[#0369A1] text-white flex items-center justify-center text-sm font-bold transition-colors group-hover:bg-[#0284C7]">
            <i class="fa-solid fa-chart-pie" aria-hidden="true"></i>
          </div>
          <div>
            <span class="font-display font-bold text-sm text-slate-900 dark:text-white leading-tight block">
              Tracer Study
            </span>
            <p class="font-mono text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Alumni &amp; Jejak Karir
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
            v-if="authStore.userRole !== 'siswa'"
            class="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md border"
            :class="authStore.userRole === 'admin'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
              : 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'"
          >
            {{ authStore.userRole === 'admin' ? 'Guru BK' : 'Pengunjung' }}
          </span>
        </div>

        <div class="w-full py-2 px-3 rounded-xl text-sm font-semibold flex items-center justify-between border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
          <div class="flex items-center gap-2 truncate">
            <span
              class="w-2 h-2 rounded-full shrink-0"
              :class="authStore.userRole === 'admin' ? 'bg-emerald-500' : (authStore.userRole === 'siswa' ? 'bg-amber-500' : 'bg-[#0369A1]')"
              aria-hidden="true"
            ></span>
            <span class="truncate font-semibold">{{ authStore.userName }}</span>
          </div>
          <span
            v-if="authStore.userRole !== 'siswa'"
            class="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0"
          >
            {{ authStore.userRole === 'admin' ? 'Pengelola' : 'Tamu' }}
          </span>
        </div>
      </div>

      <!-- Menu Navigasi Utama Tracer Study -->
      <nav class="p-3.5 space-y-1 flex-1" aria-label="Menu Tracer Study">
        <div class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500 px-2.5 py-1.5">
          Menu Tracer Study
        </div>

        <!-- 1. Dashboard Tracer Study -->
        <router-link
          to="/tracer-study"
          class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors border"
          :class="route.path === '/tracer-study' || route.path === '/dashboard'
            ? 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
            : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
        >
          <span
            class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
            :class="route.path === '/tracer-study' || route.path === '/dashboard'
              ? 'bg-[#0369A1] text-white'
              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
          >
            <i class="fa-solid fa-chart-pie text-xs" aria-hidden="true"></i>
          </span>
          <span>Dashboard Tracer Study</span>
        </router-link>

        <!-- 2. Direktori Data Alumni -->
        <router-link
          to="/data"
          class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors border"
          :class="route.path === '/data'
            ? 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
            : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
        >
          <span
            class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
            :class="route.path === '/data'
              ? 'bg-[#0369A1] text-white'
              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
          >
            <i class="fa-solid fa-users text-xs" aria-hidden="true"></i>
          </span>
          <span>Direktori Alumni</span>
        </router-link>

        <!-- 3. Lapor Diri (Khusus Alumni / Bukan Siswa Aktif) -->
        <router-link
          v-if="authStore.userRole !== 'siswa'"
          to="/lapor"
          class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors border"
          :class="route.path === '/lapor'
            ? 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
            : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
        >
          <span
            class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
            :class="route.path === '/lapor'
              ? 'bg-[#0369A1] text-white'
              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
          >
            <i class="fa-solid fa-user-plus text-xs" aria-hidden="true"></i>
          </span>
          <span>Formulir Lapor Diri</span>
        </router-link>

        <!-- 4. Verifikasi Laporan ACC (Khusus Guru BK) -->
        <router-link
          v-if="authStore.userRole === 'admin'"
          to="/verifikasi"
          class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center justify-between transition-colors border"
          :class="route.path === '/verifikasi'
            ? 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
            : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
        >
          <div class="flex items-center gap-3">
            <span
              class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
              :class="route.path === '/verifikasi'
                ? 'bg-[#0369A1] text-white'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
            >
              <i class="fa-solid fa-shield-halved text-xs" aria-hidden="true"></i>
            </span>
            <span>Verifikasi Laporan</span>
          </div>
          <span
            v-if="alumniStore.totalPendingCount > 0"
            class="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold tabular-nums"
            :class="route.path === '/verifikasi'
              ? 'bg-[#0369A1] text-white'
              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'"
            aria-label="Antrean pengajuan verifikasi"
          >
            {{ alumniStore.totalPendingCount }}
          </span>
        </router-link>

        <!-- 5. Kelola Data & Excel (Khusus Guru BK) -->
        <router-link
          v-if="authStore.userRole === 'admin'"
          to="/import-export"
          class="w-full px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors border"
          :class="route.path === '/import-export'
            ? 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
            : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'"
        >
          <span
            class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors"
            :class="route.path === '/import-export'
              ? 'bg-[#0369A1] text-white'
              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'"
          >
            <i class="fa-solid fa-database text-xs" aria-hidden="true"></i>
          </span>
          <span>Kelola Data & Excel</span>
        </router-link>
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
          <i v-else class="fa-solid fa-moon text-[#0369A1] text-xs" aria-hidden="true"></i>
          <span>{{ isDark ? 'Mode Terang' : 'Mode Gelap' }}</span>
        </div>
        <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {{ isDark ? 'Gelap' : 'Terang' }}
        </span>
      </button>

      <!-- Informasi Footer Sekolah Ringkas -->
      <div class="text-xs text-slate-500 dark:text-slate-400 pt-1.5 leading-snug">
        <p class="font-semibold text-slate-800 dark:text-slate-300">SMA Negeri 2 Ngawi</p>
        <p class="text-[11px] text-slate-500 dark:text-slate-500 mt-0.5">Ruang Cerita &amp; Tracer Study BK</p>
      </div>
    </div>
  </aside>
</template>

