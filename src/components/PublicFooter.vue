<script setup>
import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

const SMA_LOGO_URL = 'https://smadangawi.sch.id/assets/uploads/2017/03/logo-smadangawi-icon.png'
const SMA_WEBSITE_URL = 'https://smadangawi.sch.id/'
const BK_INSTAGRAM_URL = 'https://www.instagram.com/bksmadangawi/'
const BK_YOUTUBE_URL = 'https://www.youtube.com/@ruangbksmada5844'
const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=SMA+Negeri+2+Ngawi+Jalan+Ahmad+Yani+Klitik+Geneng+Ngawi'
const FEEDBACK_FORM_URL = 'https://forms.gle/mkXvUjM8vwRo7AA67'

const currentYear = new Date().getFullYear()
const smaLogoSrc = ref(SMA_LOGO_URL)

function handleLogoError() {
  if (smaLogoSrc.value !== '/logo.png') {
    smaLogoSrc.value = '/logo.png'
  }
}

const portalLinks = [
  { label: 'Portal Berita', to: '/' },
  { label: 'HaloBK Konsultasi', to: '/halobk' },
  { label: 'Tracer Study', to: '/tracer-study' },
  { label: 'Prestasi Siswa', to: '/prestasi' },
  { label: 'SNBT', to: '/snbt' }
]
</script>

<template>
  <footer class="w-full bg-slate-100/90 dark:bg-slate-900 border-t border-slate-300/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-400 transition-colors duration-200">
    <!-- Garis Aksen Empat Pilar BK sebagai batas tegas antara konten dan footer -->
    <div
      class="h-1 w-full bg-gradient-to-r from-[#0284C7] via-[#E11D48] via-[#F59E0B] to-[#10B981]"
      aria-hidden="true"
    ></div>

    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-9 pb-7 sm:pt-12 sm:pb-9">
      <!-- Grid 3 Kolom Asimetris selaras dengan masthead editorial -->
      <div class="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-10 lg:gap-12 items-start">

        <!-- Kolom 1: Identitas Sekolah & Kanal Resmi -->
        <div :class="authStore.isLoggedIn ? 'md:col-span-5' : 'md:col-span-7'" class="space-y-4">
          <div class="flex items-center gap-3.5">
            <a
              :href="SMA_WEBSITE_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="shrink-0 w-11 h-11 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 flex items-center justify-center hover:border-[#0284C7] dark:hover:border-sky-500 transition-colors"
              title="Kunjungi Website Resmi SMA Negeri 2 Ngawi"
            >
              <img
                :src="smaLogoSrc"
                alt="Logo SMA Negeri 2 Ngawi"
                width="36"
                height="36"
                class="w-full h-full object-contain"
                loading="lazy"
                @error="handleLogoError"
              />
            </a>
            <div class="min-w-0">
              <p class="font-display font-extrabold text-base sm:text-lg text-slate-900 dark:text-white tracking-tight leading-tight">
                Ruang BK SMADA
              </p>
              <p class="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                Bimbingan &amp; Konseling SMA Negeri 2 Ngawi
              </p>
            </div>
          </div>

          <p class="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-md">
            Portal informasi resmi, layanan konsultasi siswa, pencatatan prestasi, dan tracer study alumni SMA Negeri 2 Ngawi.
          </p>

          <!-- Kanal Resmi: 3 kolom rata di mobile (tanpa tombol yatim), wrap rapi di desktop -->
          <div class="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 pt-0.5">
            <a
              :href="BK_INSTAGRAM_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] px-2 sm:px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0284C7] hover:text-[#0369A1] dark:hover:border-sky-500 dark:hover:text-sky-300 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
              aria-label="Instagram Resmi BK SMADA Ngawi"
            >
              <i class="fa-brands fa-instagram text-sm text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true"></i>
              <span class="sm:hidden truncate">Instagram</span>
              <span class="hidden sm:inline">@bksmadangawi</span>
            </a>

            <a
              :href="BK_YOUTUBE_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] px-2 sm:px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0284C7] hover:text-[#0369A1] dark:hover:border-sky-500 dark:hover:text-sky-300 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
              aria-label="Channel YouTube Ruang BK SMADA"
            >
              <i class="fa-brands fa-youtube text-sm text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true"></i>
              <span class="sm:hidden truncate">YouTube</span>
              <span class="hidden sm:inline">YouTube BK</span>
            </a>

            <a
              :href="SMA_WEBSITE_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] px-2 sm:px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0284C7] hover:text-[#0369A1] dark:hover:border-sky-500 dark:hover:text-sky-300 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
              aria-label="Website Resmi SMA Negeri 2 Ngawi"
            >
              <i class="fa-solid fa-globe text-xs text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true"></i>
              <span class="sm:hidden truncate">Website</span>
              <span class="hidden sm:inline">smadangawi.sch.id</span>
            </a>
          </div>
        </div>

        <!-- Kolom 2 (3/12): Navigasi Portal (Hanya Saat Sudah Login) -->
        <nav
          v-if="authStore.isLoggedIn"
          aria-label="Navigasi Footer"
          class="md:col-span-3 space-y-3 pt-5 border-t border-slate-200/90 dark:border-slate-800 md:pt-0 md:border-t-0"
        >
          <h3 class="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0369A1] dark:text-sky-400">
            Navigasi Portal
          </h3>
          <ul class="flex flex-wrap gap-x-5 gap-y-1 md:flex-col md:gap-1 text-sm">
            <li v-for="item in portalLinks" :key="item.to">
              <router-link
                :to="item.to"
                class="inline-flex items-center min-h-[38px] md:min-h-[32px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#0369A1] dark:hover:text-sky-400 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] rounded"
              >
                {{ item.label }}
              </router-link>
            </li>
          </ul>
        </nav>

        <!-- Kolom 3: Alamat & Jam Layanan -->
        <div
          :class="authStore.isLoggedIn ? 'md:col-span-4' : 'md:col-span-5'"
          class="space-y-3 pt-5 border-t border-slate-200/90 dark:border-slate-800 md:pt-0 md:border-t-0"
        >
          <h3 class="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0369A1] dark:text-sky-400">
            Alamat &amp; Layanan
          </h3>

          <address class="not-italic space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
            <div class="flex items-start gap-2.5">
              <i class="fa-solid fa-location-dot text-xs text-slate-400 dark:text-slate-500 mt-1 shrink-0" aria-hidden="true"></i>
              <p class="leading-relaxed">
                Jalan Ahmad Yani Tromol Pos 7, Klitik, Kec. Geneng, Kab. Ngawi, Jawa Timur 63217
              </p>
            </div>

            <div class="flex items-start gap-2.5">
              <i class="fa-solid fa-clock text-xs text-slate-400 dark:text-slate-500 mt-1 shrink-0" aria-hidden="true"></i>
              <p class="leading-relaxed">
                <span class="font-semibold text-slate-800 dark:text-slate-200">Senin sampai Jumat</span>, 07.00 sampai 15.00 WIB
              </p>
            </div>
          </address>

          <div class="pt-0.5">
            <a
              :href="MAPS_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-bold text-[#0369A1] dark:text-sky-400 hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] rounded"
            >
              <span>Lihat lokasi di Google Maps</span>
              <i class="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true"></i>
            </a>
          </div>
        </div>
      </div>

      <!-- Baris Ajakan Masukan / Lapor Bug (Jelas & Menonjol tanpa ramai) -->
      <div class="mt-7 sm:mt-8 p-4 sm:px-5 sm:py-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-2xs">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/70 border border-sky-200/80 dark:border-sky-800 text-[#0369A1] dark:text-sky-300 flex items-center justify-center shrink-0">
            <i class="fa-regular fa-comment-dots text-sm" aria-hidden="true"></i>
          </div>
          <div class="min-w-0">
            <p class="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              Nemu bug atau punya saran fitur?
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
              Bantu kami perbaiki fitur &amp; tampilan web ini.
            </p>
          </div>
        </div>

        <a
          :href="FEEDBACK_FORM_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs sm:text-sm font-semibold transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] shadow-2xs"
        >
          <span>Kirim Masukan</span>
          <i class="fa-solid fa-arrow-up-right-from-square text-[11px]" aria-hidden="true"></i>
        </a>
      </div>

      <!-- Baris Bawah / Copyright -->
      <div class="mt-6 pt-5 border-t border-slate-300/70 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 text-center sm:text-left">
        <p>
          &copy; {{ currentYear }} <span class="font-semibold text-slate-800 dark:text-slate-200">Bimbingan Konseling SMA Negeri 2 Ngawi</span>. Hak cipta dilindungi.
        </p>
        <p class="hidden sm:block font-mono text-[11px] text-slate-500 dark:text-slate-400">
          Ruang BK SMADA
        </p>
      </div>
    </div>
  </footer>
</template>
