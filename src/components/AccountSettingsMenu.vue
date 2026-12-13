<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { usePreferencesStore } from '@/stores/preferences'

const route = useRoute()
const authStore = useAuthStore()
const prefs = usePreferencesStore()

const isOpen = ref(false)
const isSettingsExpanded = ref(false)
const isMobile = ref(false)
const menuRoot = ref(null)
const panelRef = ref(null)

let mediaQuery = null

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

function updateIsMobile() {
  if (typeof window === 'undefined') return
  isMobile.value = window.matchMedia('(max-width: 639px)').matches
}

function toggleMenu() {
  isOpen.value = !isOpen.value
  if (isOpen.value && !authStore.isLoggedIn) {
    isSettingsExpanded.value = true
  }
}

function closeMenu() {
  isOpen.value = false
}

async function handleLogout() {
  closeMenu()
  await authStore.logout()
}

function handleDocumentClick(event) {
  if (!isOpen.value || isMobile.value) return
  if (menuRoot.value && !menuRoot.value.contains(event.target)) {
    closeMenu()
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape' && isOpen.value) {
    closeMenu()
  }
}

watch(() => route.fullPath, () => {
  closeMenu()
})

watch(() => authStore.isLoggedIn, (loggedIn) => {
  if (!loggedIn) isSettingsExpanded.value = true
})

onMounted(() => {
  prefs.initPreferences()
  updateIsMobile()
  mediaQuery = window.matchMedia('(max-width: 639px)')
  mediaQuery.addEventListener('change', updateIsMobile)
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  if (mediaQuery) mediaQuery.removeEventListener('change', updateIsMobile)
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div ref="menuRoot" class="relative shrink-0">
    <!-- Trigger Saat Sudah Login: 1 Tombol Avatar + Chevron -->
    <button
      v-if="authStore.isLoggedIn"
      type="button"
      @click.stop="toggleMenu"
      class="flex items-center gap-1.5 pl-1 pr-2 py-1 min-h-[40px] sm:min-h-[44px] rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
      :class="isOpen || route.path === '/profil'
        ? 'bg-sky-50 dark:bg-sky-950/60 border-[#0284C7] dark:border-sky-500'
        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'"
      :aria-expanded="isOpen"
      aria-haspopup="true"
      aria-label="Menu akun dan pengaturan"
    >
      <div class="w-8 h-8 sm:w-8 sm:h-8 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-gradient-to-br from-[#0284C7] to-[#0369A1] text-white font-display font-bold text-xs">
        <img
          v-if="authStore.currentUser?.foto_url"
          :src="authStore.currentUser.foto_url"
          :alt="'Foto profil ' + authStore.userName"
          width="32"
          height="32"
          class="w-full h-full object-cover"
        />
        <span v-else>{{ userInitial }}</span>
      </div>
      <i
        class="fa-solid fa-chevron-down text-[10px] text-slate-500 dark:text-slate-400 transition-transform duration-150"
        :class="isOpen ? 'rotate-180 text-[#0284C7] dark:text-sky-400' : ''"
        aria-hidden="true"
      ></i>
    </button>

    <!-- Trigger Saat Belum Login (Tamu): 1 Tombol Pengaturan Tampilan -->
    <button
      v-else
      type="button"
      @click.stop="toggleMenu"
      class="w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
      :class="isOpen
        ? 'bg-sky-50 dark:bg-sky-950/60 border-[#0284C7] dark:border-sky-500 text-[#0369A1] dark:text-sky-300'
        : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'"
      :aria-expanded="isOpen"
      aria-haspopup="true"
      aria-label="Pengaturan tampilan dan aksesibilitas"
      title="Pengaturan tampilan dan aksesibilitas"
    >
      <i class="fa-solid fa-sliders text-sm" aria-hidden="true"></i>
    </button>

    <!-- Popover (Desktop) / Bottom Sheet (Mobile) -->
    <Teleport :disabled="!isMobile" to="body">
      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition duration-120 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="isOpen"
          :class="isMobile
            ? 'fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-end justify-center'
            : 'contents'"
          @click.self="closeMenu"
        >
          <div
            ref="panelRef"
            role="dialog"
            :aria-label="authStore.isLoggedIn ? 'Menu akun dan pengaturan' : 'Pengaturan tampilan dan aksesibilitas'"
            :class="isMobile
              ? 'w-full max-w-lg rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-2xl pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-h-[85vh] overflow-y-auto'
              : 'absolute right-0 top-full mt-2.5 w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl shadow-slate-900/10 dark:shadow-black/40 overflow-hidden z-50'"
          >
            <!-- Pegangan Drag Visual (Mobile Bottom Sheet) -->
            <div v-if="isMobile" class="flex justify-center pt-3 pb-1" aria-hidden="true">
              <span class="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700"></span>
            </div>

            <!-- Header Identitas (Sudah Login) -->
            <div
              v-if="authStore.isLoggedIn"
              class="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3"
            >
              <div class="w-10 h-10 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-gradient-to-br from-[#0284C7] to-[#0369A1] text-white font-display font-bold text-sm">
                <img
                  v-if="authStore.currentUser?.foto_url"
                  :src="authStore.currentUser.foto_url"
                  :alt="'Foto profil ' + authStore.userName"
                  width="40"
                  height="40"
                  class="w-full h-full object-cover"
                />
                <span v-else>{{ userInitial }}</span>
              </div>
              <div class="min-w-0 flex-1">
                <p class="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {{ authStore.userName || 'Pengguna' }}
                </p>
                <p class="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {{ userRoleLabel }}
                </p>
              </div>
              <button
                v-if="isMobile"
                type="button"
                @click="closeMenu"
                class="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0"
                aria-label="Tutup menu"
              >
                <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
              </button>
            </div>

            <!-- Header Tamu (Belum Login) -->
            <div
              v-else
              class="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
            >
              <div>
                <p class="text-sm font-bold text-slate-900 dark:text-white">Pengaturan Tampilan</p>
                <p class="text-xs text-slate-500 dark:text-slate-400">Tema dan aksesibilitas baca</p>
              </div>
              <button
                v-if="isMobile"
                type="button"
                @click="closeMenu"
                class="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0"
                aria-label="Tutup pengaturan"
              >
                <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
              </button>
            </div>

            <!-- Isi Menu -->
            <div class="p-2 space-y-1">
              <!-- Menu: Profil Biodata (Hanya Jika Login) -->
              <router-link
                v-if="authStore.isLoggedIn"
                to="/profil"
                @click="closeMenu"
                class="flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
                :class="route.path === '/profil' ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0369A1] dark:text-sky-300' : ''"
              >
                <span class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <i class="fa-regular fa-user text-xs" aria-hidden="true"></i>
                </span>
                <div class="flex-1 min-w-0">
                  <p class="leading-tight">Profil Biodata</p>
                  <p class="text-[11px] font-normal text-slate-500 dark:text-slate-400 leading-snug">
                    {{ isGuruOrAdmin ? 'Kelola foto dan data akun' : 'Data diri dan foto profil' }}
                  </p>
                </div>
                <i class="fa-solid fa-chevron-right text-[10px] text-slate-400 shrink-0" aria-hidden="true"></i>
              </router-link>

              <!-- Accordion: Pengaturan & Aksesibilitas -->
              <div class="rounded-xl overflow-hidden" :class="isSettingsExpanded ? 'bg-slate-50/90 dark:bg-slate-800/50' : ''">
                <button
                  v-if="authStore.isLoggedIn"
                  type="button"
                  @click="isSettingsExpanded = !isSettingsExpanded"
                  :aria-expanded="isSettingsExpanded"
                  class="w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-left text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
                >
                  <span class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                    <i class="fa-solid fa-sliders text-xs" aria-hidden="true"></i>
                  </span>
                  <div class="flex-1 min-w-0">
                    <p class="leading-tight">Pengaturan</p>
                    <p class="text-[11px] font-normal text-slate-500 dark:text-slate-400 truncate leading-snug">
                      {{ settingsSummary }}
                    </p>
                  </div>
                  <i
                    class="fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform duration-150 shrink-0"
                    :class="isSettingsExpanded ? 'rotate-180 text-[#0284C7] dark:text-sky-400' : ''"
                    aria-hidden="true"
                  ></i>
                </button>

                <!-- Panel Kontrol Aksesibilitas & Tema -->
                <div v-if="isSettingsExpanded || !authStore.isLoggedIn" class="px-3 pb-3 pt-1.5 space-y-4">
                  <!-- Tema Tampilan -->
                  <div class="space-y-2">
                    <span class="block text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                      Tema Tampilan
                    </span>
                    <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                      <button
                        type="button"
                        @click="prefs.setTheme('light')"
                        class="flex items-center justify-center gap-2 min-h-[38px] sm:min-h-[36px] rounded-lg text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0284C7]"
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
                        class="flex items-center justify-center gap-2 min-h-[38px] sm:min-h-[36px] rounded-lg text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0284C7]"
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
                    <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                      <button
                        v-for="opt in fontOptions"
                        :key="opt.value"
                        type="button"
                        @click="prefs.setFontScale(opt.value)"
                        class="flex flex-col items-center justify-center min-h-[42px] sm:min-h-[40px] rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0284C7]"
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

                  <!-- Mode Disleksia -->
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
                      class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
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

                  <!-- Reset jika ada perubahan aksesibilitas -->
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

              <!-- Garis Pemisah & Logout (Hanya Jika Login) -->
              <template v-if="authStore.isLoggedIn">
                <div class="my-1 border-t border-slate-200 dark:border-slate-800"></div>
                <button
                  type="button"
                  @click="handleLogout"
                  class="w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                >
                  <span class="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <i class="fa-solid fa-arrow-right-from-bracket text-xs" aria-hidden="true"></i>
                  </span>
                  <span>Keluar dari Akun</span>
                </button>
              </template>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
