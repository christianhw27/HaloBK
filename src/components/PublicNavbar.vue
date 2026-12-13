<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useEligibleStore } from '@/stores/eligible'
import { useChatStore } from '@/stores/chat'
import { usePreferencesStore } from '@/stores/preferences'
import AccountSettingsMenu from '@/components/AccountSettingsMenu.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const eligibleStore = useEligibleStore()
const chatStore = useChatStore()
const prefs = usePreferencesStore()

const isScrolled = ref(false)
const isMobileMenuOpen = ref(false)
const activeDropdown = ref(null) // 'berita' | 'akademik' | 'alumni' | null
const isEligibleModalOpen = ref(false)

const isGuruOrAdmin = computed(() => authStore.userRole === 'admin' || authStore.userRole === 'guru')

const userInitial = computed(() => {
  return authStore.userName ? authStore.userName.trim().charAt(0).toUpperCase() : 'U'
})

const userRoleLabel = computed(() => {
  if (authStore.userRole === 'admin') return 'Administrator BK'
  if (authStore.userRole === 'guru') return 'Guru BK'
  return authStore.currentUser?.kelas ? `Siswa ${authStore.currentUser.kelas}` : 'Siswa'
})

const settingsSummary = computed(() => {
  const parts = []
  if (prefs.fontScale !== 'md') parts.push(prefs.fontScaleLabel)
  if (prefs.dyslexiaMode) parts.push('Disleksia')
  parts.push(prefs.isDark ? 'Gelap' : 'Terang')
  return parts.join(', ')
})

const fontOptions = [
  { value: 'sm', label: 'Kecil', preview: 'A', sizeClass: 'text-xs' },
  { value: 'md', label: 'Normal', preview: 'A', sizeClass: 'text-sm' },
  { value: 'lg', label: 'Besar', preview: 'A', sizeClass: 'text-base' }
]

const isMobileSettingsOpen = ref(false)

async function handleMobileLogout() {
  isMobileMenuOpen.value = false
  await authStore.logout()
}

function handleWindowScroll() {
  isScrolled.value = window.scrollY > 8
}

// Mobile Accordion
const mobileOpenSection = ref(null)

function toggleDropdown(name) {
  if (activeDropdown.value === name) {
    activeDropdown.value = null
  } else {
    activeDropdown.value = name
    if (name === 'akademik' && authStore.isLoggedIn && !isGuruOrAdmin.value && !eligibleStore.isEligible) {
      eligibleStore.checkMyEligibleStatus()
    }
  }
}

function closeDropdown() {
  activeDropdown.value = null
}

function handleClickOutside(e) {
  const nav = document.getElementById('public-desktop-nav')
  if (nav && !nav.contains(e.target)) {
    closeDropdown()
  }
}

function handleKeydown(e) {
  if (e.key === 'Escape') {
    closeDropdown()
    isMobileMenuOpen.value = false
    isEligibleModalOpen.value = false
  }
}

watch(() => route.fullPath, () => {
  closeDropdown()
  isMobileMenuOpen.value = false
})

onMounted(() => {
  prefs.initPreferences()
  handleWindowScroll()
  window.addEventListener('scroll', handleWindowScroll, { passive: true })
  document.addEventListener('click', handleClickOutside)
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleWindowScroll)
  document.removeEventListener('click', handleClickOutside)
  window.removeEventListener('keydown', handleKeydown)
})

function navigateToNews(hash = '#arsip-berita') {
  closeDropdown()
  isMobileMenuOpen.value = false
  if (route.path === '/') {
    const el = document.querySelector(hash)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  } else {
    router.push(`/${hash}`)
  }
}

function openEligibleModal() {
  closeDropdown()
  isMobileMenuOpen.value = false
  isEligibleModalOpen.value = true
}

function toggleMobileAccordion(section) {
  mobileOpenSection.value = mobileOpenSection.value === section ? null : section
}

function handleMobileHaloBKClick() {
  isMobileMenuOpen.value = false
  if (isGuruOrAdmin.value) {
    router.push('/admin/chat')
  } else {
    router.push('/halobk')
  }
}
</script>

<template>
  <header
    class="sticky top-0 z-40 w-full max-w-full shrink-0 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b transition-all duration-200"
    :class="isScrolled ? 'border-sky-300/80 dark:border-slate-700 shadow-md shadow-sky-900/5 dark:shadow-black/20' : 'border-sky-200/70 dark:border-slate-800'"
  >
    <!-- Garis Aksen Empat Pilar BK -->
    <div class="h-1.5 w-full bg-gradient-to-r from-[#0284C7] via-[#E11D48] via-[#F59E0B] to-[#10B981]" aria-hidden="true"></div>

    <div class="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-2 sm:gap-4">
      
      <!-- LOGO & IDENTITAS SEKOLAH -->
      <router-link to="/" class="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0 min-h-[44px] group" @click="closeDropdown">
        <img
          src="/logo.png"
          alt="Logo SMA Negeri 2 Ngawi"
          width="40"
          height="40"
          class="w-8 h-8 sm:w-10 sm:h-10 rounded-xl object-contain bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 p-0.5 shadow-xs shrink-0 group-hover:scale-105 transition-transform"
        />
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="font-display font-bold text-sm sm:text-lg xl:text-xl text-[#0F172A] dark:text-white tracking-tight whitespace-nowrap">
              Ruang BK SMADA
            </span>
          </div>
          <p class="text-[10px] sm:text-xs text-[#64748B] dark:text-slate-400 truncate -mt-0.5">
            SMA Negeri 2 Ngawi
          </p>
        </div>
      </router-link>

      <!-- 3 TOMBOL UTAMA NAVIGASI DESKTOP (BERITA, AKADEMIK, ALUMNI) - HANYA MUNCUL JIKA SUDAH LOGIN -->
      <nav v-if="authStore.isLoggedIn" id="public-desktop-nav" class="hidden lg:flex items-center gap-1 xl:gap-2 relative" aria-label="Navigasi Utama">
        
        <!-- 1. TOMBOL BERITA (UNTUK SISWA / NON-ADMIN: LANGSUNG KE ARSIP BERITA) -->
        <button
          v-if="!isGuruOrAdmin"
          type="button"
          @click="navigateToNews('#arsip-berita')"
          class="px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 border border-transparent"
          :class="route.path === '/' && !activeDropdown
            ? 'text-[#0284C7] dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60'
            : 'text-slate-700 dark:text-slate-200 hover:text-[#0284C7] dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'"
        >
          <i class="fa-regular fa-newspaper text-sm" aria-hidden="true"></i>
          <span>Berita</span>
        </button>

        <!-- 1. TOMBOL BERITA (KHUSUS GURU BK / ADMIN: DROPDOWN PORTAL & KELOLA BERITA) -->
        <div v-else class="relative">
          <button
            type="button"
            @click.stop="toggleDropdown('berita')"
            class="px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 border"
            :class="activeDropdown === 'berita'
              ? 'bg-[#0284C7] text-white border-sky-600 shadow-sm'
              : 'border-transparent text-slate-700 dark:text-slate-200 hover:text-[#0284C7] dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'"
            aria-haspopup="true"
            :aria-expanded="activeDropdown === 'berita'"
          >
            <i class="fa-regular fa-newspaper text-sm" aria-hidden="true"></i>
            <span>Berita</span>
            <i
              class="fa-solid fa-chevron-down text-xs transition-transform duration-200"
              :class="{ 'rotate-180': activeDropdown === 'berita' }"
              aria-hidden="true"
            ></i>
          </button>

          <!-- DROPDOWN PANEL BERITA (KHUSUS GURU BK / ADMIN) -->
          <Transition
            enter-active-class="transition duration-150 ease-out"
            enter-from-class="opacity-0 translate-y-2 scale-95"
            enter-to-class="opacity-100 translate-y-0 scale-100"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100 translate-y-0 scale-100"
            leave-to-class="opacity-0 translate-y-2 scale-95"
          >
            <div
              v-if="activeDropdown === 'berita'"
              class="absolute left-0 mt-2 w-[350px] sm:w-[385px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-2.5 z-50 focus:outline-none space-y-1.5"
              role="menu"
            >
              <div class="px-2 pb-1.5 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Layanan Berita BK
                </span>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Informasi Sekolah
                </span>
              </div>

              <!-- Item 1: Portal & Arsip Berita -->
              <button
                type="button"
                @click="navigateToNews('#arsip-berita')"
                class="w-full text-left px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 hover:bg-sky-50/80 dark:bg-slate-850 dark:hover:bg-slate-800/80 transition-all cursor-pointer group flex items-center gap-3"
                role="menuitem"
              >
                <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-[#0284C7] to-[#075985] text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                  <i class="fa-regular fa-newspaper text-sm" aria-hidden="true"></i>
                </div>
                <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                  <span class="font-display font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white group-hover:text-[#0284C7] dark:group-hover:text-sky-300 leading-snug">
                    Portal &amp; Arsip Berita
                  </span>
                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 shrink-0">
                    Publik
                  </span>
                </div>
                <i class="fa-solid fa-chevron-right text-xs text-slate-400 group-hover:text-[#0284C7] group-hover:translate-x-0.5 transition-all shrink-0"></i>
              </button>

              <!-- Item 2: Kelola Berita (Khusus Guru BK) -->
              <router-link
                to="/kelola-berita"
                @click="closeDropdown"
                class="px-3 py-2.5 rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-r from-rose-50/70 to-white dark:from-slate-900 dark:to-rose-950/30 hover:border-rose-400 dark:hover:border-rose-700 hover:shadow-sm transition-all group flex items-center gap-3"
                role="menuitem"
              >
                <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-rose-500 to-rose-700 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                  <i class="fa-solid fa-pen-to-square text-sm" aria-hidden="true"></i>
                </div>
                <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                  <span class="font-display font-bold text-sm sm:text-[15px] text-rose-700 dark:text-rose-300 leading-snug">
                    Kelola Berita
                  </span>
                  <span class="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 shrink-0">
                    Guru BK
                  </span>
                </div>
                <i class="fa-solid fa-chevron-right text-xs text-rose-400 group-hover:translate-x-0.5 transition-all shrink-0"></i>
              </router-link>
            </div>
          </Transition>
        </div>

        <!-- 2. TOMBOL AKADEMIK (DROPDOWN KE BAWAH) -->
        <div class="relative">
          <button
            type="button"
            @click.stop="toggleDropdown('akademik')"
            class="px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 border"
            :class="activeDropdown === 'akademik'
              ? 'bg-[#0284C7] text-white border-sky-600 shadow-sm'
              : 'border-transparent text-slate-700 dark:text-slate-200 hover:text-[#0284C7] dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'"
            aria-haspopup="true"
            :aria-expanded="activeDropdown === 'akademik'"
          >
            <i class="fa-solid fa-graduation-cap text-sm" aria-hidden="true"></i>
            <span>Akademik</span>
            <i
              class="fa-solid fa-chevron-down text-xs transition-transform duration-200"
              :class="{ 'rotate-180': activeDropdown === 'akademik' }"
              aria-hidden="true"
            ></i>
          </button>

          <!-- DROPDOWN PANEL AKADEMIK -->
          <Transition
            enter-active-class="transition duration-150 ease-out"
            enter-from-class="opacity-0 translate-y-2 scale-95"
            enter-to-class="opacity-100 translate-y-0 scale-100"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100 translate-y-0 scale-100"
            leave-to-class="opacity-0 translate-y-2 scale-95"
          >
            <div
              v-if="activeDropdown === 'akademik'"
              class="absolute left-0 mt-2 w-[350px] sm:w-[385px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-2.5 z-50 focus:outline-none space-y-1.5"
              role="menu"
            >
              <div class="px-2 pb-1.5 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Layanan Akademik BK
                </span>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Seleksi Masuk PTN
                </span>
              </div>

              <!-- Pilihan 1: Khusus Guru BK / Admin -->
              <template v-if="isGuruOrAdmin">
                <router-link
                  to="/admin/eligible"
                  @click="closeDropdown"
                  class="w-full text-left px-3 py-2.5 rounded-xl border border-purple-200/80 dark:border-purple-900/60 bg-gradient-to-r from-purple-50/70 to-white dark:from-slate-900 dark:to-purple-950/30 hover:border-purple-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-purple-600 to-purple-700 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-award text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-purple-900 dark:text-purple-200 leading-snug">
                      Kelola Siswa Eligible
                    </span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 shrink-0">
                      Guru BK
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-purple-400 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>

                <router-link
                  to="/admin/snbt"
                  @click="closeDropdown"
                  class="w-full text-left px-3 py-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-r from-indigo-50/70 to-white dark:from-slate-900 dark:to-indigo-950/30 hover:border-indigo-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-table-cells text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-indigo-900 dark:text-indigo-200 leading-snug">
                      Data &amp; Matriks SNBT
                    </span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 shrink-0">
                      Guru BK
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>

                <router-link
                  to="/admin/prestasi"
                  @click="closeDropdown"
                  class="w-full text-left px-3 py-2.5 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-r from-amber-50/70 to-white dark:from-slate-900 dark:to-amber-950/30 hover:border-amber-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-trophy text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-amber-950 dark:text-amber-200 leading-snug">
                      Data Prestasi Siswa
                    </span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 shrink-0">
                      Guru BK
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-amber-400 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>

                <router-link
                  to="/kelola-akun"
                  @click="closeDropdown"
                  class="w-full text-left px-3 py-2.5 rounded-xl border border-teal-200/80 dark:border-teal-900/60 bg-gradient-to-r from-teal-50/70 to-white dark:from-slate-900 dark:to-teal-950/30 hover:border-teal-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-teal-600 to-teal-700 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-users-gear text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-teal-950 dark:text-teal-200 leading-snug">
                      Kelola Akun &amp; Kenaikan Kelas
                    </span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 shrink-0">
                      Guru BK
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-teal-500 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>
              </template>

              <!-- Pilihan Non-Admin (Siswa / Pengunjung) -->
              <template v-else>
                <!-- Pilihan 2a: Khusus Siswa Terdaftar Eligible (Urutan 1: Atas, sama dengan Admin) -->
                <router-link
                  v-if="authStore.isLoggedIn && eligibleStore.isEligible"
                  to="/eligible"
                  @click="closeDropdown"
                  class="w-full text-left px-3 py-2.5 rounded-xl border border-purple-200/80 dark:border-purple-900/60 bg-gradient-to-r from-purple-50/70 to-white dark:from-slate-900 dark:to-purple-950/30 hover:border-purple-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-purple-600 to-purple-700 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-award text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-purple-900 dark:text-purple-200 leading-snug">
                      Portal Siswa Eligible
                    </span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 shrink-0">
                      Eligible
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-purple-500 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>

                <!-- Loading State: Sedang Memeriksa Status Eligible -->
                <div
                  v-else-if="authStore.isLoggedIn && !isGuruOrAdmin && eligibleStore.isCheckingEligible"
                  class="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400"
                >
                  <i class="fa-solid fa-spinner fa-spin text-purple-600 text-base"></i>
                  <span>Memeriksa status Siswa Eligible Anda...</span>
                </div>

                <!-- Pilihan 2b: Pengunjung / Siswa Non-Eligible (Locked Info Modal) -->
                <button
                  v-else
                  type="button"
                  @click="openEligibleModal"
                  class="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 hover:bg-purple-50/70 dark:bg-slate-850 dark:hover:bg-slate-800/80 transition-all cursor-pointer group block"
                  role="menuitem"
                >
                  <div class="flex items-start gap-3.5">
                    <div class="relative w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <i class="fa-solid fa-award text-xl" aria-hidden="true"></i>
                      <span class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px] shadow-sm border-2 border-white dark:border-slate-900">
                        <i class="fa-solid fa-lock text-[9px]" aria-hidden="true"></i>
                      </span>
                    </div>

                    <div class="min-w-0 flex-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white group-hover:text-purple-700 dark:group-hover:text-purple-300 transition-colors">
                          Eligible Siswa
                        </span>
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-200 dark:border-rose-900 shrink-0">
                          <i class="fa-solid fa-lock text-[9px]"></i>
                          <span>Terkunci</span>
                        </span>
                      </div>
                      <p class="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        Pemeringkatan kuota siswa eligible untuk pendaftaran jalur SNBP.
                      </p>
                    </div>
                  </div>

                  <div class="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                    <span class="flex items-center gap-1.5">
                      <i class="fa-solid fa-circle-info text-[10px]"></i>
                      Status &amp; info pembukaan
                    </span>
                    <span class="text-slate-400 dark:text-slate-500 font-normal text-[10px]">Klik untuk melihat</span>
                  </div>
                </button>

                <!-- Pilihan 2c: Portal SNBT (Semua Siswa Login) -->
                <router-link
                  v-if="authStore.isLoggedIn"
                  to="/snbt"
                  @click="closeDropdown"
                  class="w-full text-left px-3 py-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-r from-indigo-50/70 to-white dark:from-slate-900 dark:to-indigo-950/30 hover:border-indigo-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-file-signature text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-indigo-900 dark:text-indigo-200 leading-snug">
                      Portal SNBT
                    </span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 shrink-0">
                      Siswa
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-indigo-500 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>

                <!-- Pilihan 3: Menu Prestasi & Sertifikat (Urutan 3: Bawah, sama dengan Admin) -->
                <router-link
                  v-if="authStore.isLoggedIn"
                  to="/prestasi"
                  @click="closeDropdown"
                  class="w-full text-left px-3 py-2.5 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-r from-amber-50/70 to-white dark:from-slate-900 dark:to-amber-950/30 hover:border-amber-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-trophy text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-amber-950 dark:text-amber-200 leading-snug">
                      Prestasi &amp; Sertifikat
                    </span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 shrink-0">
                      Siswa
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-amber-500 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>
              </template>
            </div>
          </Transition>
        </div>

        <!-- 3. TOMBOL ALUMNI (DROPDOWN KE BAWAH: TRACER STUDY) -->
        <div class="relative">
          <button
            type="button"
            @click.stop="toggleDropdown('alumni')"
            class="px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 border"
            :class="activeDropdown === 'alumni'
              ? 'bg-[#0284C7] text-white border-sky-600 shadow-sm'
              : 'border-transparent text-slate-700 dark:text-slate-200 hover:text-[#0284C7] dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'"
            aria-haspopup="true"
            :aria-expanded="activeDropdown === 'alumni'"
          >
            <i class="fa-solid fa-user-group text-sm" aria-hidden="true"></i>
            <span>Alumni</span>
            <i
              class="fa-solid fa-chevron-down text-xs transition-transform duration-200"
              :class="{ 'rotate-180': activeDropdown === 'alumni' }"
              aria-hidden="true"
            ></i>
          </button>

          <!-- DROPDOWN PANEL ALUMNI -->
          <Transition
            enter-active-class="transition duration-150 ease-out"
            enter-from-class="opacity-0 translate-y-2 scale-95"
            enter-to-class="opacity-100 translate-y-0 scale-100"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100 translate-y-0 scale-100"
            leave-to-class="opacity-0 translate-y-2 scale-95"
          >
            <div
              v-if="activeDropdown === 'alumni'"
              class="absolute left-0 mt-2 w-[350px] sm:w-[385px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-2.5 z-50 focus:outline-none"
              role="menu"
            >
              <div class="px-2 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Layanan Alumni SMADA
                </span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                  Resmi
                </span>
              </div>

              <!-- Item: Dashboard Tracer Study -->
              <router-link
                to="/tracer-study"
                @click="closeDropdown"
                class="px-3 py-2.5 rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-gradient-to-r from-sky-50/70 to-white dark:from-slate-900 dark:to-sky-950/30 hover:border-sky-400 dark:hover:border-sky-700 hover:shadow-sm transition-all group flex items-center gap-3"
                role="menuitem"
              >
                <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-[#0284C7] to-[#075985] text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                  <i class="fa-solid fa-chart-pie text-sm" aria-hidden="true"></i>
                </div>
                <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                  <span class="font-display font-bold text-sm sm:text-[15px] text-[#0284C7] dark:text-sky-300 leading-snug">
                    Dashboard Tracer Study
                  </span>
                  <span class="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 shrink-0">
                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Aktif
                  </span>
                </div>
                <i class="fa-solid fa-chevron-right text-xs text-sky-400 group-hover:translate-x-0.5 transition-all shrink-0"></i>
              </router-link>
            </div>
          </Transition>
        </div>

        <!-- 4. TOMBOL HALOBK DESKTOP (HANYA MUNCUL JIKA SUDAH LOGIN) -->
        <template v-if="authStore.isLoggedIn">
          <!-- DROPDOWN KHUSUS GURU BK / ADMIN: STUDIO CHAT & BUKU CATATAN SISWA -->
          <div v-if="isGuruOrAdmin" class="relative">
            <button
              type="button"
              @click.stop="toggleDropdown('halobk')"
              class="px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 border cursor-pointer"
              :class="activeDropdown === 'halobk' || route.path.startsWith('/admin/chat') || route.path.startsWith('/admin/catatan-siswa') || route.path.startsWith('/admin/pelanggaran') || route.path.startsWith('/admin/layanan-bk')
                ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800 shadow-2xs'
                : 'border-transparent text-slate-700 dark:text-slate-200 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50/70 dark:hover:bg-slate-800/80'"
              aria-haspopup="true"
              :aria-expanded="activeDropdown === 'halobk'"
            >
              <i class="fa-solid fa-headset text-sm" aria-hidden="true"></i>
              <span>HaloBK</span>
              <span
                v-if="chatStore.unreadCount > 0"
                class="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-amber-500 text-slate-950"
              >
                {{ chatStore.unreadCount }}
              </span>
              <i
                class="fa-solid fa-chevron-down text-xs transition-transform duration-200"
                :class="{ 'rotate-180': activeDropdown === 'halobk' }"
                aria-hidden="true"
              ></i>
            </button>

            <!-- DROPDOWN PANEL HALOBK GURU BK -->
            <Transition
              enter-active-class="transition duration-150 ease-out"
              enter-from-class="opacity-0 translate-y-2 scale-95"
              enter-to-class="opacity-100 translate-y-0 scale-100"
              leave-active-class="transition duration-100 ease-in"
              leave-from-class="opacity-100 translate-y-0 scale-100"
              leave-to-class="opacity-0 translate-y-2 scale-95"
            >
              <div
                v-if="activeDropdown === 'halobk'"
                class="absolute right-0 sm:right-auto sm:left-0 mt-2 w-[350px] sm:w-[385px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-2.5 z-50 focus:outline-none space-y-1.5"
                role="menu"
              >
                <div class="px-2 pb-1.5 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Studio Bimbingan Konseling
                  </span>
                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                    Guru BK
                  </span>
                </div>

                <!-- 1. Studio Chat Konseling -->
                <router-link
                  to="/admin/chat"
                  @click="closeDropdown"
                  class="px-3 py-2.5 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-r from-amber-50/70 to-white dark:from-slate-900 dark:to-amber-950/30 hover:border-amber-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-headset text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-amber-800 dark:text-amber-300 leading-snug">
                      Studio Chat Konseling
                    </span>
                    <div class="flex items-center gap-1 shrink-0">
                      <span class="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        Live
                      </span>
                      <span
                        v-if="chatStore.unreadCount > 0"
                        class="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-500 text-slate-950"
                      >
                        {{ chatStore.unreadCount }}
                      </span>
                    </div>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-amber-500 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>

                <!-- 2. Dashboard Layanan BK -->
                <router-link
                  to="/admin/layanan-bk"
                  @click="closeDropdown"
                  class="px-3 py-2.5 rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-gradient-to-r from-sky-50/70 to-white dark:from-slate-900 dark:to-sky-950/30 hover:border-sky-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-chart-pie text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-sky-900 dark:text-sky-200 leading-snug">
                      Dashboard Layanan BK
                    </span>
                    <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 shrink-0">
                      Rekap
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-sky-500 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>

                <!-- 3. Buku Catatan Siswa -->
                <router-link
                  to="/admin/catatan-siswa"
                  @click="closeDropdown"
                  class="px-3 py-2.5 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-r from-emerald-50/70 to-white dark:from-slate-900 dark:to-emerald-950/30 hover:border-emerald-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-book-bookmark text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-emerald-900 dark:text-emerald-200 leading-snug">
                      Buku Catatan Siswa
                    </span>
                    <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 shrink-0">
                      Dossier
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-emerald-500 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>

                <!-- 4. Catatan Pelanggaran Siswa -->
                <router-link
                  to="/admin/pelanggaran"
                  @click="closeDropdown"
                  class="px-3 py-2.5 rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-r from-rose-50/70 to-white dark:from-slate-900 dark:to-rose-950/30 hover:border-rose-400 hover:shadow-sm transition-all group flex items-center gap-3"
                  role="menuitem"
                >
                  <div class="w-9 h-9 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                    <i class="fa-solid fa-triangle-exclamation text-sm" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span class="font-display font-bold text-sm sm:text-[15px] text-rose-800 dark:text-rose-200 leading-snug">
                      Catatan Pelanggaran Siswa
                    </span>
                    <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 shrink-0">
                      Poin
                    </span>
                  </div>
                  <i class="fa-solid fa-chevron-right text-xs text-rose-400 group-hover:translate-x-0.5 transition-all shrink-0"></i>
                </router-link>
              </div>
            </Transition>
          </div>

          <!-- UNTUK SISWA: TOMBOL LANGSUNG KE HALOBK -->
          <router-link
            v-else
            to="/halobk"
            class="px-3.5 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 border border-amber-300/90 dark:border-amber-800 bg-amber-50/80 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70 shadow-2xs"
            :class="route.path === '/halobk' ? 'ring-2 ring-amber-500/40 bg-amber-100 dark:bg-amber-900/60' : ''"
            title="Buka Surat Konsultasi HaloBK"
          >
            <span class="relative flex h-2 w-2">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <i class="fa-solid fa-envelope-open-text text-sm" aria-hidden="true"></i>
            <span>HaloBK</span>
          </router-link>
        </template>
      </nav>

      <!-- AKSI KANAN NAVBAR (Desktop: Akun/Pengaturan + Login tamu | Mobile: Bersih hanya tombol menu) -->
      <div class="flex items-center gap-2 shrink-0">
        <!-- Menu Akun, Pengaturan Aksesibilitas & Tema (Khusus Desktop; di Mobile masuk ke dalam Drawer) -->
        <div class="hidden lg:block">
          <AccountSettingsMenu />
        </div>

        <!-- Tombol Masuk / Login (Jika Belum Login - Desktop) -->
        <router-link
          v-if="!authStore.isLoggedIn"
          to="/login"
          class="hidden lg:inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-sm font-semibold shadow-xs transition-colors duration-150 min-h-[44px]"
          title="Masuk sebagai Guru BK atau Pengunjung"
        >
          <i class="fa-solid fa-arrow-right-to-bracket text-sm" aria-hidden="true"></i>
          <span>Masuk / Login</span>
        </router-link>

        <!-- Tombol Menu Mobile Hamburger (Ponsel & Tablet Portrait) -->
        <button
          type="button"
          @click="isMobileMenuOpen = true"
          class="lg:hidden w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200/80 dark:hover:bg-slate-800 text-[#334155] dark:text-slate-200 border border-[#E2E8F0] dark:border-slate-700 flex items-center justify-center transition-colors shrink-0"
          aria-label="Buka Menu Navigasi"
        >
          <i class="fa-solid fa-bars text-base" aria-hidden="true"></i>
        </button>
      </div>

    </div>
  </header>

  <!-- MOBILE NAVIGATION DRAWER -->
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="isMobileMenuOpen"
        class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end"
        @click.self="isMobileMenuOpen = false"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu Navigasi Seluler"
          class="w-[90vw] max-w-[340px] bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between shadow-2xl overflow-y-auto overflow-x-hidden box-border"
        >
          <div class="space-y-4">
            <!-- Header Drawer -->
            <div class="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <div class="flex items-center gap-2.5 min-w-0">
                <img src="/logo.png" alt="Logo BK SMADA" class="w-8 h-8 rounded-lg object-contain shrink-0" />
                <span class="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                  Ruang BK SMADA
                </span>
              </div>
              <button
                type="button"
                @click="isMobileMenuOpen = false"
                class="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0"
                aria-label="Tutup menu"
              >
                <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
              </button>
            </div>

            <!-- Kartu Profil Akun (Saat Sudah Login) -->
            <router-link
              v-if="authStore.isLoggedIn"
              to="/profil"
              @click="isMobileMenuOpen = false"
              class="flex items-center gap-3 p-3 rounded-2xl border transition-colors group"
              :class="route.path === '/profil'
                ? 'bg-sky-50 dark:bg-sky-950/60 border-[#0284C7] dark:border-sky-500'
                : 'bg-slate-50/90 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'"
            >
              <div class="w-11 h-11 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-gradient-to-br from-[#0284C7] to-[#0369A1] text-white font-display font-bold text-sm shadow-2xs">
                <img
                  v-if="authStore.currentUser?.foto_url"
                  :src="authStore.currentUser.foto_url"
                  :alt="'Foto profil ' + authStore.userName"
                  width="44"
                  height="44"
                  class="w-full h-full object-cover"
                />
                <span v-else>{{ userInitial }}</span>
              </div>
              <div class="min-w-0 flex-1">
                <p class="text-sm font-bold text-slate-900 dark:text-white truncate leading-snug">
                  {{ authStore.userName || 'Pengguna' }}
                </p>
                <p class="text-xs text-slate-500 dark:text-slate-400 truncate leading-snug">
                  {{ userRoleLabel }}
                </p>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-[#0369A1] dark:text-sky-400 shrink-0 group-hover:border-[#0284C7] transition-colors">
                Profil
              </span>
            </router-link>

            <!-- Accordion Links: HaloBK, Berita, Akademik, Alumni (hanya muncul jika sudah login) -->
            <nav v-if="authStore.isLoggedIn" class="space-y-3" aria-label="Tautan Menu Seluler">
              
              <!-- 0. MENU HALOBK (HANYA MUNCUL JIKA SUDAH LOGIN) -->
              <template v-if="authStore.isLoggedIn">
                <!-- Jika Guru BK / Admin: Accordion HaloBK (Chat Konseling & Catatan Siswa) -->
                <div v-if="isGuruOrAdmin" class="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <button
                    type="button"
                    @click="toggleMobileAccordion('halobk')"
                    class="w-full text-left px-3.5 py-3 bg-slate-50/70 dark:bg-slate-850 text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between"
                  >
                    <div class="flex items-center gap-3">
                      <div class="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 flex items-center justify-center text-sm">
                        <i class="fa-solid fa-headset" aria-hidden="true"></i>
                      </div>
                      <div class="flex items-center gap-1.5">
                        <span>HaloBK</span>
                        <span class="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-emerald-500 text-white animate-pulse">
                          LIVE
                        </span>
                        <span
                          v-if="chatStore.unreadCount > 0"
                          class="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-amber-500 text-slate-950 shadow-xs"
                        >
                          {{ chatStore.unreadCount }}
                        </span>
                      </div>
                    </div>
                    <i
                      class="fa-solid fa-chevron-down text-xs transition-transform duration-200 text-slate-500"
                      :class="{ 'rotate-180': mobileOpenSection === 'halobk' }"
                    ></i>
                  </button>

                  <div v-if="mobileOpenSection === 'halobk'" class="p-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <!-- Item 1: Chat Konseling (Kuning / Amber) -->
                    <router-link
                      to="/admin/chat"
                      @click="isMobileMenuOpen = false"
                      class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-left flex items-center gap-2.5 block border border-amber-200 dark:border-amber-900/60"
                    >
                      <div class="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-headset"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-amber-800 dark:text-amber-300 leading-snug">Chat Konseling</span>
                        <div class="flex items-center gap-1 shrink-0">
                          <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            LIVE
                          </span>
                          <span
                            v-if="chatStore.unreadCount > 0"
                            class="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-amber-500 text-slate-950 shadow-xs"
                          >
                            {{ chatStore.unreadCount }}
                          </span>
                        </div>
                      </div>
                    </router-link>

                    <!-- Item 2: Dashboard Layanan BK -->
                    <router-link
                      to="/admin/layanan-bk"
                      @click="isMobileMenuOpen = false"
                      class="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-left flex items-center gap-2.5 block border border-sky-200 dark:border-sky-900/60"
                    >
                      <div class="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-chart-pie"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-sky-900 dark:text-sky-200 leading-snug">Dashboard Layanan BK</span>
                        <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 shrink-0">
                          Rekap
                        </span>
                      </div>
                    </router-link>

                    <!-- Item 3: Buku Catatan Siswa (Hijau / Emerald) -->
                    <router-link
                      to="/admin/catatan-siswa"
                      @click="isMobileMenuOpen = false"
                      class="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-left flex items-center gap-2.5 block border border-emerald-200 dark:border-emerald-900/60"
                    >
                      <div class="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-book-bookmark"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-emerald-900 dark:text-emerald-200 leading-snug">Buku Catatan Siswa</span>
                        <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 shrink-0">
                          Dossier
                        </span>
                      </div>
                    </router-link>

                    <!-- Item 4: Catatan Pelanggaran Siswa -->
                    <router-link
                      to="/admin/pelanggaran"
                      @click="isMobileMenuOpen = false"
                      class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-left flex items-center gap-2.5 block border border-rose-200 dark:border-rose-900/60"
                    >
                      <div class="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-triangle-exclamation"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-rose-900 dark:text-rose-200 leading-snug">Catatan Pelanggaran</span>
                        <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 shrink-0">
                          Poin
                        </span>
                      </div>
                    </router-link>
                  </div>
                </div>

                <!-- Jika Siswa Biasa: Tombol HaloBK Langsung (Ukuran Seragam) -->
                <div v-else class="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <router-link
                    to="/halobk"
                    @click="isMobileMenuOpen = false"
                    class="w-full text-left px-3.5 py-3 bg-slate-50/70 dark:bg-slate-850 hover:bg-sky-50 dark:hover:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between transition-colors block"
                  >
                    <div class="flex items-center gap-3">
                      <div class="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 flex items-center justify-center text-sm">
                        <i class="fa-solid fa-headset" aria-hidden="true"></i>
                      </div>
                      <div class="flex items-center gap-1.5">
                        <span>HaloBK</span>
                        <span class="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-emerald-500 text-white animate-pulse">
                          LIVE
                        </span>
                      </div>
                    </div>
                    <i class="fa-solid fa-arrow-right text-xs text-slate-400" aria-hidden="true"></i>
                  </router-link>
                </div>
              </template>
              
              <!-- 1. Menu Berita (Untuk Siswa / Umum: Langsung Navigasi ke Berita, Ukuran Seragam) -->
              <div v-if="!isGuruOrAdmin" class="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <button
                  type="button"
                  @click="navigateToNews('#arsip-berita')"
                  class="w-full text-left px-3.5 py-3 bg-slate-50/70 dark:bg-slate-850 hover:bg-sky-50 dark:hover:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between transition-colors"
                >
                  <div class="flex items-center gap-3">
                    <div class="w-8 h-8 rounded-lg bg-sky-100 text-[#0284C7] dark:bg-sky-950/70 dark:text-sky-300 flex items-center justify-center text-sm">
                      <i class="fa-regular fa-newspaper" aria-hidden="true"></i>
                    </div>
                    <span>Berita &amp; Informasi</span>
                  </div>
                  <i class="fa-solid fa-arrow-right text-xs text-slate-400" aria-hidden="true"></i>
                </button>
              </div>

              <!-- 1. Menu Berita (Khusus Guru BK / Admin: Accordion Portal & Kelola Berita) -->
              <div v-else class="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <button
                  type="button"
                  @click="toggleMobileAccordion('berita')"
                  class="w-full text-left px-3.5 py-3 bg-slate-50/70 dark:bg-slate-850 text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between"
                >
                  <div class="flex items-center gap-3">
                    <div class="w-8 h-8 rounded-lg bg-sky-100 text-[#0284C7] dark:bg-sky-950/70 dark:text-sky-300 flex items-center justify-center text-sm">
                      <i class="fa-regular fa-newspaper" aria-hidden="true"></i>
                    </div>
                    <span>Berita &amp; Informasi</span>
                  </div>
                  <i
                    class="fa-solid fa-chevron-down text-xs transition-transform duration-200 text-slate-500"
                    :class="{ 'rotate-180': mobileOpenSection === 'berita' }"
                  ></i>
                </button>

                <div v-if="mobileOpenSection === 'berita'" class="p-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <!-- Item 1: Portal & Arsip Berita -->
                  <button
                    type="button"
                    @click="navigateToNews('#arsip-berita')"
                    class="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-left flex items-center gap-2.5"
                  >
                    <div class="w-8 h-8 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0 text-xs">
                      <i class="fa-regular fa-newspaper"></i>
                    </div>
                    <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                      <span class="font-bold text-sm text-slate-900 dark:text-white leading-snug">Portal &amp; Arsip Berita</span>
                      <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 shrink-0">Publik</span>
                    </div>
                  </button>

                  <!-- Item 2: Kelola Berita -->
                  <router-link
                    to="/kelola-berita"
                    @click="isMobileMenuOpen = false"
                    class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-left flex items-center gap-2.5 block border border-rose-200 dark:border-rose-900/60"
                  >
                    <div class="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0 text-xs">
                      <i class="fa-solid fa-pen-to-square"></i>
                    </div>
                    <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                      <span class="font-bold text-sm text-rose-700 dark:text-rose-300 leading-snug">Kelola Berita</span>
                      <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 shrink-0">Guru BK</span>
                    </div>
                  </router-link>
                </div>
              </div>

              <!-- 2. Menu Akademik -->
              <div class="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <button
                  type="button"
                  @click="toggleMobileAccordion('akademik')"
                  class="w-full text-left px-3.5 py-3 bg-slate-50/70 dark:bg-slate-850 text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between"
                >
                  <div class="flex items-center gap-3">
                    <div class="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 flex items-center justify-center text-sm">
                      <i class="fa-solid fa-graduation-cap" aria-hidden="true"></i>
                    </div>
                    <span>Akademik</span>
                  </div>
                  <i
                    class="fa-solid fa-chevron-down text-xs transition-transform duration-200 text-slate-500"
                    :class="{ 'rotate-180': mobileOpenSection === 'akademik' }"
                  ></i>
                </button>

                <div v-if="mobileOpenSection === 'akademik'" class="p-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <!-- Guru BK / Admin -->
                  <template v-if="isGuruOrAdmin">
                    <router-link
                      to="/admin/eligible"
                      @click="isMobileMenuOpen = false"
                      class="w-full p-2.5 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50 dark:bg-purple-950/40 text-left flex items-center gap-2.5 block"
                    >
                      <div class="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-award"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-purple-900 dark:text-purple-200 leading-snug">Kelola Eligible</span>
                        <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 shrink-0">Guru BK</span>
                      </div>
                    </router-link>

                    <router-link
                      to="/admin/snbt"
                      @click="isMobileMenuOpen = false"
                      class="w-full p-2.5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 text-left flex items-center gap-2.5 block"
                    >
                      <div class="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-table-cells"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-indigo-900 dark:text-indigo-200 block leading-snug">Data &amp; Matriks SNBT</span>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 shrink-0">Guru BK</span>
                      </div>
                    </router-link>

                    <router-link
                      to="/admin/prestasi"
                      @click="isMobileMenuOpen = false"
                      class="w-full p-2.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-left flex items-center gap-2.5 block"
                    >
                      <div class="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-trophy"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-amber-950 dark:text-amber-200 block leading-snug">Data Prestasi Siswa</span>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 shrink-0">Guru BK</span>
                      </div>
                    </router-link>

                    <router-link
                      to="/kelola-akun"
                      @click="isMobileMenuOpen = false"
                      class="w-full p-2.5 rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/30 text-left flex items-center gap-2.5 block"
                    >
                      <div class="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-users-gear"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-teal-950 dark:text-teal-200 block leading-snug">Kelola Akun &amp; Kenaikan Kelas</span>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 shrink-0">Guru BK</span>
                      </div>
                    </router-link>
                  </template>

                  <!-- Siswa / Pengunjung (Urutan sama: 1. Eligible, 2. Prestasi) -->
                  <template v-else>
                    <!-- Siswa Eligible -->
                    <router-link
                      v-if="authStore.isLoggedIn && eligibleStore.isEligible"
                      to="/eligible"
                      @click="isMobileMenuOpen = false"
                      class="w-full p-2.5 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50 dark:bg-purple-950/40 text-left flex items-center gap-2.5 block"
                    >
                      <div class="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-award"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-purple-900 dark:text-purple-200 leading-snug">Portal Siswa Eligible</span>
                        <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 shrink-0">Eligible</span>
                      </div>
                    </router-link>

                    <!-- Non-Eligible / Pengunjung -->
                    <button
                      v-else
                      type="button"
                      @click="openEligibleModal"
                      class="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-left flex items-center gap-2.5"
                    >
                      <div class="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-lock"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-slate-900 dark:text-white leading-snug">Eligible</span>
                        <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 shrink-0">Terkunci</span>
                      </div>
                    </button>

                    <!-- Portal SNBT (Semua Siswa) -->
                    <router-link
                      v-if="authStore.isLoggedIn"
                      to="/snbt"
                      @click="isMobileMenuOpen = false"
                      class="w-full p-2.5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 text-left flex items-center gap-2.5 block"
                    >
                      <div class="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-file-signature"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-indigo-900 dark:text-indigo-200 leading-snug">Portal SNBT</span>
                        <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 shrink-0">Siswa</span>
                      </div>
                    </router-link>

                    <!-- Prestasi & Sertifikat (Semua Siswa) -->
                    <router-link
                      v-if="authStore.isLoggedIn"
                      to="/prestasi"
                      @click="isMobileMenuOpen = false"
                      class="w-full p-2.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-left flex items-center gap-2.5 block"
                    >
                      <div class="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid fa-trophy"></i>
                      </div>
                      <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <span class="font-bold text-sm text-amber-950 dark:text-amber-200 leading-snug">Prestasi &amp; Sertifikat</span>
                        <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 shrink-0">Siswa</span>
                      </div>
                    </router-link>
                  </template>
                </div>
              </div>

              <!-- 3. Menu Alumni (Tracer Study) -->
              <div class="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <button
                  type="button"
                  @click="toggleMobileAccordion('alumni')"
                  class="w-full text-left px-3.5 py-3 bg-slate-50/70 dark:bg-slate-850 text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between"
                >
                  <div class="flex items-center gap-3">
                    <div class="w-8 h-8 rounded-lg bg-sky-100 text-[#0284C7] dark:bg-sky-950/70 dark:text-sky-300 flex items-center justify-center text-sm">
                      <i class="fa-solid fa-user-group" aria-hidden="true"></i>
                    </div>
                    <span>Alumni</span>
                  </div>
                  <i
                    class="fa-solid fa-chevron-down text-xs transition-transform duration-200 text-slate-500"
                    :class="{ 'rotate-180': mobileOpenSection === 'alumni' }"
                  ></i>
                </button>

                <div v-if="mobileOpenSection === 'alumni'" class="p-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <router-link
                    to="/tracer-study"
                    @click="isMobileMenuOpen = false"
                    class="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-left flex items-center gap-2.5 block border border-sky-200 dark:border-sky-900/60"
                  >
                    <div class="w-8 h-8 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0 text-xs">
                      <i class="fa-solid fa-chart-pie"></i>
                    </div>
                    <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
                      <span class="font-bold text-sm text-[#0284C7] dark:text-sky-300 leading-snug">Dashboard Tracer Study</span>
                      <span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 shrink-0">Aktif</span>
                    </div>
                  </router-link>
                </div>
              </div>
            </nav>

            <!-- Pengaturan Tampilan & Aksesibilitas (Tersedia untuk Login & Tamu di Mobile Drawer) -->
            <div class="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <button
                type="button"
                @click="isMobileSettingsOpen = !isMobileSettingsOpen"
                :aria-expanded="isMobileSettingsOpen"
                class="w-full text-left px-3.5 py-3 bg-slate-50/70 dark:bg-slate-850 text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-8 h-8 rounded-lg bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300 flex items-center justify-center text-sm shrink-0">
                    <i class="fa-solid fa-sliders" aria-hidden="true"></i>
                  </div>
                  <div class="min-w-0">
                    <p class="leading-tight">Pengaturan</p>
                    <p class="text-[11px] font-normal text-slate-500 dark:text-slate-400 truncate leading-snug">
                      {{ settingsSummary }}
                    </p>
                  </div>
                </div>
                <i
                  class="fa-solid fa-chevron-down text-xs transition-transform duration-200 text-slate-500 shrink-0"
                  :class="{ 'rotate-180 text-[#0284C7] dark:text-sky-400': isMobileSettingsOpen }"
                  aria-hidden="true"
                ></i>
              </button>

              <div v-if="isMobileSettingsOpen" class="p-3.5 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <!-- Tema Tampilan -->
                <div class="space-y-2">
                  <span class="block text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                    Tema Tampilan
                  </span>
                  <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-700">
                    <button
                      type="button"
                      @click="prefs.setTheme('light')"
                      class="flex items-center justify-center gap-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors"
                      :class="!prefs.isDark
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
                      :aria-pressed="!prefs.isDark"
                    >
                      <i class="fa-solid fa-sun text-xs" :class="!prefs.isDark ? 'text-amber-500' : ''" aria-hidden="true"></i>
                      <span>Terang</span>
                    </button>
                    <button
                      type="button"
                      @click="prefs.setTheme('dark')"
                      class="flex items-center justify-center gap-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors"
                      :class="prefs.isDark
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
                      :aria-pressed="prefs.isDark"
                    >
                      <i class="fa-solid fa-moon text-xs" :class="prefs.isDark ? 'text-sky-400' : ''" aria-hidden="true"></i>
                      <span>Gelap</span>
                    </button>
                  </div>
                </div>

                <!-- Ukuran Teks -->
                <div class="space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                      Ukuran Teks
                    </span>
                    <span class="text-[11px] font-semibold text-[#0369A1] dark:text-sky-400">
                      {{ prefs.fontScaleLabel }}
                    </span>
                  </div>
                  <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-700">
                    <button
                      v-for="opt in fontOptions"
                      :key="opt.value"
                      type="button"
                      @click="prefs.setFontScale(opt.value)"
                      class="flex flex-col items-center justify-center min-h-[42px] rounded-lg font-semibold transition-colors"
                      :class="prefs.fontScale === opt.value
                        ? 'bg-white dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
                      :aria-pressed="prefs.fontScale === opt.value"
                    >
                      <span :class="opt.sizeClass" class="font-bold leading-none">{{ opt.preview }}</span>
                      <span class="text-[10px] leading-tight mt-0.5">{{ opt.label }}</span>
                    </button>
                  </div>
                </div>

                <!-- Mode Ramah Disleksia -->
                <div class="flex items-center justify-between gap-3 pt-0.5">
                  <div class="min-w-0">
                    <p class="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Mode Ramah Disleksia
                    </p>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      Font Atkinson &amp; spasi lebih lega
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="prefs.dyslexiaMode"
                    aria-label="Aktifkan mode ramah disleksia"
                    @click="prefs.toggleDyslexiaMode()"
                    class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors"
                    :class="prefs.dyslexiaMode
                      ? 'bg-[#0284C7] border-[#0284C7]'
                      : 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600'"
                  >
                    <span
                      class="inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150"
                      :class="prefs.dyslexiaMode ? 'translate-x-6' : 'translate-x-1'"
                    ></span>
                  </button>
                </div>

                <button
                  v-if="prefs.hasCustomAccessibility"
                  type="button"
                  @click="prefs.resetAccessibility()"
                  class="w-full py-1.5 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-[#0369A1] dark:hover:text-sky-400 transition-colors"
                >
                  Kembalikan pengaturan teks ke normal
                </button>
              </div>
            </div>
          </div>

          <!-- Drawer Footer: Logout (Login) / Masuk (Tamu) -->
          <div class="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              v-if="authStore.isLoggedIn"
              type="button"
              @click="handleMobileLogout"
              class="w-full py-3 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 border border-rose-200/80 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-sm font-semibold flex items-center justify-center gap-2 min-h-[44px] transition-colors"
            >
              <i class="fa-solid fa-arrow-right-from-bracket text-xs" aria-hidden="true"></i>
              <span>Keluar dari Akun</span>
            </button>

            <router-link
              v-else
              to="/login"
              @click="isMobileMenuOpen = false"
              class="w-full py-3 px-4 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-sm font-semibold flex items-center justify-center gap-2 min-h-[44px] transition-colors shadow-xs"
            >
              <i class="fa-solid fa-arrow-right-to-bracket" aria-hidden="true"></i>
              <span>Masuk / Login</span>
            </router-link>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>

  <!-- MODAL INFORMASI: ELIGIBLE TERKUNCI -->
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 scale-95"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-if="isEligibleModalOpen"
        class="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
        @click.self="isEligibleModalOpen = false"
      >
        <div
          role="dialog"
          aria-modal="true"
          class="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-7 text-center space-y-4"
        >
          <!-- Icon Bulat Gembok -->
          <div class="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 dark:bg-amber-950/80 dark:text-amber-400 mx-auto flex items-center justify-center text-2xl shadow-inner border border-amber-200 dark:border-amber-800">
            <i class="fa-solid fa-lock" aria-hidden="true"></i>
          </div>

          <div class="space-y-2">
            <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 text-xs font-bold uppercase tracking-wider">
              <span>Status: Terkunci (Locked)</span>
            </div>
            <h3 class="font-display font-bold text-xl text-slate-900 dark:text-white">
              Layanan Siswa Eligible (SNBP)
            </h3>
            <p class="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Fitur pemeringkatan dan kuota siswa <strong>Eligible SNBP</strong> saat ini masih dikunci oleh sistem. Layanan ini akan dibuka secara resmi oleh Guru BK SMA Negeri 2 Ngawi saat periode seleksi SNBP telah tiba.
            </p>
          </div>

          <div class="pt-2">
            <button
              type="button"
              @click="isEligibleModalOpen = false"
              class="w-full py-3 px-5 rounded-2xl bg-[#0369A1] hover:bg-[#075985] text-white font-semibold text-sm transition-colors shadow-sm"
            >
              Saya Mengerti
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
