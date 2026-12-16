<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useAlumniStore } from '@/stores/alumni'
import { useNewsStore } from '@/stores/news'
import { NEWS_CATEGORIES, NEWS_CATEGORY_STYLES } from '@/lib/starterNews'
import { getNewsUrl } from '@/lib/slugify'
import PublicNavbar from '@/components/PublicNavbar.vue'
import PublicFooter from '@/components/PublicFooter.vue'

const authStore = useAuthStore()
const alumniStore = useAlumniStore()
const newsStore = useNewsStore()

// State Interaktif & Immersive
const scrollProgress = ref(0)
const toastVisible = ref(false)
const toastMessage = ref('')
const activeCard = ref('instagram') // Default tampilkan Instagram @bksmadangawi, Tracer Study di baliknya

const SOCIABLEKIT_SCRIPT_SRC = 'https://widgets.sociablekit.com/instagram-feed/widget.js'
const INSTAGRAM_PROFILE_URL = 'https://www.instagram.com/bksmadangawi/'
const INSTAGRAM_EMBED_URL = 'https://www.instagram.com/bksmadangawi/embed/'

// Strategi hybrid:
// - Desktop (>= 1024px): native Instagram embed (tanpa pihak ketiga, hemat kuota SociableKIT)
// - Mobile (< 1024px): SociableKIT widget
// - Fallback: kartu tombol Instagram jika SociableKIT error / mencapai batas view
const isDesktopViewport = ref(typeof window !== 'undefined' ? window.innerWidth >= 1024 : true)
const skFailed = ref(false)
const skContainerRef = ref(null)
let mediaQueryList = null
let skObserver = null
let skTimeoutId = null
let skScriptLoaded = false

function cleanupSociableKitChecks() {
  if (skObserver) {
    skObserver.disconnect()
    skObserver = null
  }
  if (skTimeoutId) {
    clearTimeout(skTimeoutId)
    skTimeoutId = null
  }
}

function isSociableKitLimitOrError(el) {
  if (!el) return false
  const text = (el.innerText || el.textContent || '').trim()
  if (!text) return false
  return /view limit|limit reached|monthly view|quota exceeded|exceeded your|upgrade your plan|widget is disabled|widget not found|feed not available|error loading|temporarily unavailable/i.test(text)
}

function startSociableKitWatch() {
  cleanupSociableKitChecks()
  const container = skContainerRef.value
  if (!container) return

  const checkState = () => {
    const feedEl = container.querySelector('.sk-instagram-feed')
    if (!feedEl) return
    if (isSociableKitLimitOrError(feedEl)) {
      skFailed.value = true
      cleanupSociableKitChecks()
    }
  }

  if (typeof MutationObserver !== 'undefined') {
    skObserver = new MutationObserver(checkState)
    skObserver.observe(container, { childList: true, subtree: true, characterData: true })
  }

  // Jika setelah 8 detik belum ada konten yang ter-render, aktifkan fallback tombol
  skTimeoutId = setTimeout(() => {
    const feedEl = skContainerRef.value?.querySelector('.sk-instagram-feed')
    const hasContent = feedEl && (
      feedEl.children.length > 0 &&
      ((feedEl.querySelector('img, iframe, a') !== null) || feedEl.scrollHeight > 120)
    )
    if (!hasContent || isSociableKitLimitOrError(feedEl)) {
      skFailed.value = true
    }
    cleanupSociableKitChecks()
  }, 8000)
}

function ensureSociableKitScript() {
  if (typeof document === 'undefined' || isDesktopViewport.value || skFailed.value) return
  if (skScriptLoaded && skContainerRef.value?.querySelector('.sk-instagram-feed')?.children.length > 0) {
    startSociableKitWatch()
    return
  }

  const existing = document.querySelector(`script[src="${SOCIABLEKIT_SCRIPT_SRC}"]`)
  if (existing) {
    existing.remove()
  }

  const script = document.createElement('script')
  script.src = SOCIABLEKIT_SCRIPT_SRC
  script.defer = true
  script.onload = () => {
    skScriptLoaded = true
  }
  script.onerror = () => {
    skFailed.value = true
    cleanupSociableKitChecks()
  }
  document.body.appendChild(script)
  startSociableKitWatch()
}

function handleViewportChange(e) {
  const nextDesktop = e.matches
  if (isDesktopViewport.value === nextDesktop) return
  isDesktopViewport.value = nextDesktop
  if (nextDesktop) {
    cleanupSociableKitChecks()
  } else if (!skFailed.value) {
    nextTick(() => {
      ensureSociableKitScript()
    })
  }
}

const peelProgress = ref(0) // Selalu bergerak maju 0 -> 1 (kanan bawah -> kiri atas), tidak pernah reverse
const isPeeling = ref(false)
let peelRafId = null

function toggleFlipWidget(nextCard) {
  if (isPeeling.value || activeCard.value === nextCard) return
  if (peelRafId) {
    cancelAnimationFrame(peelRafId)
    peelRafId = null
  }

  const duration = 520
  const startTime = performance.now()
  isPeeling.value = true
  peelProgress.value = 0

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
  }

  function step(now) {
    const elapsed = Math.min(1, (now - startTime) / duration)
    peelProgress.value = easeInOutCubic(elapsed)
    if (elapsed < 1) {
      peelRafId = requestAnimationFrame(step)
    } else {
      activeCard.value = nextCard
      peelProgress.value = 0
      isPeeling.value = false
      peelRafId = null
    }
  }

  peelRafId = requestAnimationFrame(step)
}

// Geometri garis gulungan diagonal dari pojok kanan bawah (d=200) ke kiri atas (d=0)
const peelGeometry = computed(() => {
  const p = peelProgress.value
  const d = 200 * (1 - p)

  // Clip-path halaman Tracer Study (sisi kiri-atas dari garis x + y = d)
  let coverClip = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)'
  if (p > 0.001 && p < 0.999) {
    if (d >= 100) {
      const k = d - 100
      coverClip = `polygon(0% 0%, 100% 0%, 100% ${k.toFixed(2)}%, ${k.toFixed(2)}% 100%, 0% 100%)`
    } else {
      coverClip = `polygon(0% 0%, ${d.toFixed(2)}% 0%, 0% ${d.toFixed(2)}%)`
    }
  } else if (p >= 0.999) {
    coverClip = 'polygon(0% 0%, 0% 0%, 0% 0%)'
  }

  // Lebar silinder gulungan kertas (membesar di tengah, mengecil di kedua ujung)
  const rollW = p > 0.002 && p < 0.998 ? 30 * Math.sin(Math.PI * p) + 5 : 0
  const dBack = Math.max(0, d - rollW)
  const bandPoly = (d1, d2) => {
    const pts = []
    // Garis d2 (sisi kiri-atas gulungan) ke garis d1 (garis lipatan)
    if (d2 <= 100) {
      pts.push(`0% ${d2.toFixed(2)}%`, `${d2.toFixed(2)}% 0%`)
    } else {
      const k2 = d2 - 100
      pts.push(`${k2.toFixed(2)}% 100%`, `100% ${k2.toFixed(2)}%`)
    }
    if (d1 <= 100) {
      pts.push(`${d1.toFixed(2)}% 0%`, `0% ${d1.toFixed(2)}%`)
    } else {
      const k1 = d1 - 100
      pts.push(`100% ${k1.toFixed(2)}%`, `${k1.toFixed(2)}% 100%`)
    }
    return `polygon(${pts.join(', ')})`
  }

  // Jika d2 <= 100 dan d1 > 100 (gulungan melintasi sudut tengah kartu), gabung sudut kanan-atas & kiri-bawah
  const rollClip = (() => {
    if (rollW <= 0) return 'polygon(0% 0%, 0% 0%, 0% 0%)'
    if (dBack <= 100 && d > 100) {
      const k1 = d - 100
      return `polygon(0% ${dBack.toFixed(2)}%, ${dBack.toFixed(2)}% 0%, 100% 0%, 100% ${k1.toFixed(2)}%, ${k1.toFixed(2)}% 100%, 0% 100%)`
    }
    return bandPoly(d, dBack)
  })()

  // Bayangan lembut yang jatuh ke atas halaman Instagram di sisi kanan-bawah garis lipatan
  const shadowW = p > 0.002 && p < 0.998 ? 14 * Math.sin(Math.PI * p) + 3 : 0
  const dShadow = Math.min(200, d + shadowW)
  const shadowClip = (() => {
    if (shadowW <= 0) return 'polygon(0% 0%, 0% 0%, 0% 0%)'
    if (d <= 100 && dShadow > 100) {
      const ks = dShadow - 100
      return `polygon(0% ${d.toFixed(2)}%, ${d.toFixed(2)}% 0%, 100% 0%, 100% ${ks.toFixed(2)}%, ${ks.toFixed(2)}% 100%, 0% 100%)`
    }
    return bandPoly(dShadow, d)
  })()

  // Posisi gradien silinder gulungan agar kilap lengkung kertas selalu tepat di gulungannya
  const gradPos = `${(d / 2).toFixed(1)}% ${(d / 2).toFixed(1)}%`

  return {
    coverClip,
    rollClip,
    shadowClip,
    gradPos,
    showCurl: rollW > 0
  }
})
let toastTimeout = null

// Fitur Simpan / Bookmark Berita (localStorage)
const savedBookmarks = ref(new Set())
const onlySaved = ref(false)

function loadBookmarks() {
  try {
    const raw = localStorage.getItem('smada_saved_news')
    if (raw) {
      savedBookmarks.value = new Set(JSON.parse(raw))
    }
  } catch (e) {
    savedBookmarks.value = new Set()
  }
}

function toggleBookmark(newsId) {
  if (savedBookmarks.value.has(newsId)) {
    savedBookmarks.value.delete(newsId)
    showToast('Berita dihapus dari daftar tersimpan')
  } else {
    savedBookmarks.value.add(newsId)
    showToast('Berita disimpan ke daftar baca nanti')
  }
  try {
    localStorage.setItem('smada_saved_news', JSON.stringify([...savedBookmarks.value]))
  } catch (e) {
    // Abaikan jika storage penuh
  }
}

function isBookmarked(newsId) {
  return savedBookmarks.value.has(newsId)
}

// Fitur Salin Tautan (Share)
function copyNewsLink(item) {
  const url = window.location.origin + getNewsUrl(item)
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url)
      .then(() => showToast('Tautan berita berhasil disalin ke clipboard!'))
      .catch(() => showToast('Gagal menyalin tautan'))
  } else {
    showToast('Tautan: ' + url)
  }
}

function showToast(msg) {
  toastMessage.value = msg
  toastVisible.value = true
  if (toastTimeout) clearTimeout(toastTimeout)
  toastTimeout = setTimeout(() => {
    toastVisible.value = false
  }, 2600)
}

// Indikator Scroll Progress
function handleScroll() {
  const scrollTop = window.scrollY || document.documentElement.scrollTop
  const docHeight = document.documentElement.scrollHeight - window.innerHeight
  if (docHeight > 0) {
    scrollProgress.value = Math.min(100, Math.max(0, (scrollTop / docHeight) * 100))
  }
}

// Scroll Reveal Animation (IntersectionObserver)
let scrollObserver = null

function initScrollObserver() {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return

  if (scrollObserver) {
    scrollObserver.disconnect()
  }

  scrollObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed')
          scrollObserver.unobserve(entry.target)
        }
      })
    },
    {
      threshold: 0.05,
      rootMargin: '0px 0px -20px 0px',
    }
  )

  const elements = document.querySelectorAll('.reveal-on-scroll:not(.is-revealed)')
  elements.forEach((el) => scrollObserver.observe(el))
}

// Jumlah berita per kategori
function getCategoryCount(category) {
  if (category === 'ALL') {
    return newsStore.publishedNews.length
  }
  return newsStore.publishedNews.filter((n) => n.category === category).length
}

// Daftar berita yang ditampilkan (termasuk filter bookmark)
const isSearchActive = computed(() => newsStore.searchQuery.trim().length > 0)

const displayedNews = computed(() => {
  let list = newsStore.filteredPublishedNews
  if (onlySaved.value) {
    list = list.filter((n) => savedBookmarks.value.has(n.id))
  }
  return list
})

function selectCategory(cat) {
  onlySaved.value = false
  newsStore.selectedCategory = cat
}

function toggleSavedFilter() {
  onlySaved.value = !onlySaved.value
}

function clearSearch() {
  newsStore.searchQuery = ''
}

// Data ringkas sebaran & kampus favorit alumni (dihitung di memori dari alumniStore, 0 egress tambahan)
const alumniDistribution = computed(() => {
  const s = alumniStore.statistics
  const segments = [
    { label: 'PTN', count: s.ptnCount || 0, barClass: 'bg-[#0369A1]', dotClass: 'bg-[#0369A1]' },
    { label: 'PTS', count: s.ptsCount || 0, barClass: 'bg-sky-400', dotClass: 'bg-sky-400' },
    { label: 'Kedinasan & TNI', count: (s.kedinasanCount || 0) + (s.tniPolriCount || 0), barClass: 'bg-teal-600', dotClass: 'bg-teal-600' },
    { label: 'Kerja & Usaha', count: (s.kerjaCount || 0) + (s.wirausahaCount || 0), barClass: 'bg-slate-400 dark:bg-slate-500', dotClass: 'bg-slate-400 dark:bg-slate-500' },
  ].filter((item) => item.count > 0)

  const totalTracked = segments.reduce((sum, item) => sum + item.count, 0)
  return segments.map((item) => ({
    ...item,
    pct: totalTracked > 0 ? Math.round((item.count / totalTracked) * 100) : 0,
  }))
})

const topCampuses = computed(() => {
  const counts = new Map()
  const list = alumniStore.alumniList || []

  for (const a of list) {
    if (a.category === 'Siswa Aktif' || a.isSiswa) continue
    if (String(a.cohort) === '2027') continue
    if (!['PTN', 'PTS', 'Kedinasan'].includes(a.category)) continue

    const rawName = String(a.institution || '').trim()
    if (!rawName || rawName === '-') continue
    const lower = rawName.toLowerCase()
    if (
      lower.includes('sma negeri 2 ngawi') ||
      lower.includes('sman 2 ngawi') ||
      lower.includes('persiapan ulang') ||
      lower.includes('gap year') ||
      lower === 'belum mengisi'
    ) {
      continue
    }

    const existing = counts.get(lower)
    if (existing) {
      existing.count += 1
    } else {
      counts.set(lower, { name: rawName, count: 1 })
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
})

function resetNewsFilters() {
  onlySaved.value = false
  newsStore.selectedCategory = 'ALL'
  newsStore.searchQuery = ''
}

function getCategoryStyle(category) {
  return NEWS_CATEGORY_STYLES[category] || NEWS_CATEGORY_STYLES['Pengumuman BK']
}

function isWideArchiveCard(idx) {
  return idx === 0 && !onlySaved.value && newsStore.selectedCategory === 'ALL' && !newsStore.searchQuery
}

// Hindari slot kosong di baris terakhir bento grid 2-kolom (mobile & tablet)
function isOrphanMobileCard(idx) {
  const hasWide = displayedNews.value.length > 0 && isWideArchiveCard(0)
  const compactCount = hasWide ? displayedNews.value.length - 1 : displayedNews.value.length
  const compactIdx = hasWide ? idx - 1 : idx
  return compactCount % 2 === 1 && compactIdx === compactCount - 1 && compactIdx >= 0
}

onMounted(() => {
  newsStore.fetchNews()
  alumniStore.fetchData()
  loadBookmarks()

  window.addEventListener('scroll', handleScroll, { passive: true })
  handleScroll()

  if (typeof window !== 'undefined' && window.matchMedia) {
    mediaQueryList = window.matchMedia('(min-width: 1024px)')
    isDesktopViewport.value = mediaQueryList.matches
    if (mediaQueryList.addEventListener) {
      mediaQueryList.addEventListener('change', handleViewportChange)
    } else if (mediaQueryList.addListener) {
      mediaQueryList.addListener(handleViewportChange)
    }
  }

  nextTick(() => {
    if (!isDesktopViewport.value) {
      ensureSociableKitScript()
    }
    initScrollObserver()
  })
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
  if (mediaQueryList) {
    if (mediaQueryList.removeEventListener) {
      mediaQueryList.removeEventListener('change', handleViewportChange)
    } else if (mediaQueryList.removeListener) {
      mediaQueryList.removeListener(handleViewportChange)
    }
    mediaQueryList = null
  }
  cleanupSociableKitChecks()
  if (scrollObserver) scrollObserver.disconnect()
  if (toastTimeout) clearTimeout(toastTimeout)
  if (peelRafId) cancelAnimationFrame(peelRafId)
})

watch(
  () => [newsStore.isLoading, displayedNews.value.length, newsStore.selectedCategory, onlySaved.value, isSearchActive.value],
  () => {
    nextTick(() => {
      initScrollObserver()
    })
  }
)
</script>

<template>
  <div class="min-h-screen w-full max-w-full bg-[#F8FAFC] dark:bg-slate-950 text-slate-700 dark:text-slate-200 flex flex-col font-sans transition-colors duration-200 overflow-x-clip relative">
    
    <!-- READING PROGRESS BAR -->
    <div
      class="fixed top-0 left-0 right-0 h-[2px] bg-transparent z-[70] pointer-events-none"
      aria-hidden="true"
    >
      <div
        class="h-full bg-[#0284C7] transition-[width] duration-100 ease-out"
        :style="{ width: `${scrollProgress}%` }"
      ></div>
    </div>

    <!-- Tautan Aksesibilitas Skip to Content -->
    <a
      href="#portal-main"
      class="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 z-50 px-4 py-2 bg-[#0369A1] text-white font-semibold rounded-xl shadow-lg"
    >
      Lewati ke konten berita
    </a>

    <!-- NAVBAR RESMI -->
    <PublicNavbar />

    <!-- STRIP INFORMASI CEPAT: RUNNING TEXT (TICKER) MARQUEE -->
    <section aria-label="Informasi Terkini Berjalan" class="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 overflow-hidden">
      <div class="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-1.5 sm:py-2 flex items-center gap-2.5 sm:gap-3 text-xs sm:text-sm">
        
        <!-- BADGE INFO TERKINI -->
        <div class="flex items-center gap-2 shrink-0 z-20">
          <span class="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 border border-amber-300/70 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 font-bold text-[10px] sm:text-[11px] uppercase tracking-wider">
            <span class="w-1.5 h-1.5 rounded-full bg-amber-600 dark:bg-amber-400"></span>
            <span>Info Terkini</span>
          </span>
        </div>

        <!-- CONTAINER TEKS BERJALAN (MARQUEE) -->
        <div
          class="relative flex-1 overflow-hidden min-w-0 flex items-center select-none py-0.5"
          title="Arahkan kursor atau sentuh untuk menjeda teks"
        >
          <!-- Fade Gradien Samping -->
          <div class="pointer-events-none absolute left-0 top-0 bottom-0 w-4 sm:w-6 bg-gradient-to-r from-white dark:from-slate-900 to-transparent z-10"></div>
          <div class="pointer-events-none absolute right-0 top-0 bottom-0 w-6 sm:w-10 bg-gradient-to-l from-white dark:from-slate-900 to-transparent z-10"></div>

          <!-- Seamless Looping Marquee Track -->
          <div class="running-ticker-track text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100">
            <div class="flex items-center shrink-0 pr-12">
              <span>{{ newsStore.tickerText }}</span>
            </div>
            <div class="flex items-center shrink-0 pr-12" aria-hidden="true">
              <span>{{ newsStore.tickerText }}</span>
            </div>
          </div>
        </div>

      </div>
    </section>

    <!-- KONTEN UTAMA PORTAL BERITA -->
    <main id="portal-main" class="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-7 lg:py-9 space-y-5 sm:space-y-8 lg:space-y-10">
      
      <!-- MASTHEAD EDITORIAL + PENCARIAN UTAMA -->
      <header class="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 pb-3.5 sm:pb-4 border-b border-slate-200 dark:border-slate-800">
        <div class="min-w-0">
          <p class="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.07em] sm:tracking-[0.14em] text-[#0369A1] dark:text-sky-400 leading-snug">
            Buletin Bimbingan Konseling <span aria-hidden="true">&bull;</span> <span class="whitespace-nowrap">SMA Negeri 2 Ngawi</span>
          </p>
          <h2 class="font-display font-extrabold text-xl sm:text-3xl text-slate-900 dark:text-white tracking-tight leading-tight mt-0.5">
            Warta &amp; Informasi Sekolah
          </h2>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1">
            Kabar akademik, jalur PTN, beasiswa, dan kegiatan siswa
          </p>
        </div>

        <!-- Pencarian Berita Interaktif (Langsung di Atas) -->
        <div class="w-full md:w-80 lg:w-[340px] relative shrink-0">
          <label for="public-news-search" class="sr-only">Cari berita atau pengumuman</label>
          <i class="fa-solid fa-magnifying-glass text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 text-sm pointer-events-none" aria-hidden="true"></i>
          <input
            id="public-news-search"
            v-model="newsStore.searchQuery"
            type="search"
            placeholder="Cari berita, beasiswa, PTN..."
            class="w-full pl-10 pr-9 py-2 sm:py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-sky-500/20 transition-colors shadow-2xs [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            v-if="newsStore.searchQuery"
            type="button"
            @click="clearSearch"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Bersihkan pencarian"
            aria-label="Bersihkan pencarian"
          >
            <i class="fa-solid fa-xmark text-xs"></i>
          </button>
        </div>
      </header>

      <!-- SEKSI 1: LEAD STORY + SIDEBAR (SPLIT EDITORIAL, OTOMATIS DISEMBUNYIKAN SAAT MENCARI) -->
      <section v-if="!isSearchActive" id="berita-utama" class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-stretch" aria-label="Sorotan Berita Utama">
        
        <!-- KOLOM KIRI (8/12): BERITA UTAMA -->
        <div class="lg:col-span-8 min-w-0 flex flex-col">
          <!-- Loading State -->
          <div
            v-if="newsStore.isLoading"
            class="flex-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 sm:p-12 text-center space-y-3 flex flex-col items-center justify-center"
          >
            <i class="fa-solid fa-spinner fa-spin text-2xl text-[#0284C7]" aria-hidden="true"></i>
            <p class="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Memuat kabar terbaru dari ruang Bimbingan Konseling...
            </p>
          </div>

          <!-- Artikel Utama (Headline) -->
          <article
            v-else-if="newsStore.featuredNews"
            class="reveal-on-scroll flex-1 flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors duration-200 group"
          >
            <!-- Visual Sampul Artikel Utama -->
            <router-link
              v-if="newsStore.featuredNews.imageUrl"
              :to="getNewsUrl(newsStore.featuredNews)"
              class="relative block w-full aspect-[16/10] sm:aspect-video lg:aspect-auto lg:flex-1 lg:min-h-[380px] bg-slate-100 dark:bg-slate-800 overflow-hidden border-b border-slate-200 dark:border-slate-800"
            >
              <img
                :src="newsStore.featuredNews.imageUrl"
                :alt="newsStore.featuredNews.title"
                width="960"
                height="540"
                fetchpriority="high"
                class="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
              />
              <div class="absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent"></div>
              
              <!-- Badge Sorotan Utama -->
              <span class="absolute top-3 left-3 sm:top-4 sm:left-4 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md bg-slate-900/85 text-amber-300 font-bold text-[10px] sm:text-[11px] uppercase tracking-wider border border-white/10">
                Sorotan Utama
              </span>
            </router-link>

            <!-- Sampul Tanpa Gambar -->
            <router-link
              v-else
              :to="getNewsUrl(newsStore.featuredNews)"
              class="block w-full aspect-[16/9] sm:aspect-[16/8] lg:aspect-auto lg:flex-1 lg:min-h-[380px] bg-slate-50 dark:bg-slate-800/70 p-4 sm:p-8 flex flex-col justify-between border-b border-slate-200 dark:border-slate-800 relative overflow-hidden"
            >
              <div class="flex items-center justify-between gap-2">
                <span
                  class="px-2.5 py-0.5 rounded-md text-[11px] sm:text-xs font-semibold border"
                  :class="getCategoryStyle(newsStore.featuredNews.category).badge"
                >
                  {{ newsStore.featuredNews.category }}
                </span>
                <span class="px-2 sm:px-2.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 border border-amber-300/70 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
                  Sorotan Utama
                </span>
              </div>

              <div class="flex items-end justify-between gap-4 pt-4 sm:pt-6">
                <div class="space-y-0.5 sm:space-y-1">
                  <span class="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Buletin Bimbingan Konseling
                  </span>
                  <p class="font-display font-bold text-base sm:text-2xl text-slate-900 dark:text-white">
                    SMA Negeri 2 Ngawi
                  </p>
                </div>
                <div
                  class="w-10 h-10 sm:w-12 sm:h-12 rounded-xl border flex items-center justify-center text-lg sm:text-xl shrink-0"
                  :class="[getCategoryStyle(newsStore.featuredNews.category).iconBg, getCategoryStyle(newsStore.featuredNews.category).accentText]"
                >
                  <i :class="getCategoryStyle(newsStore.featuredNews.category).icon" aria-hidden="true"></i>
                </div>
              </div>
            </router-link>

            <!-- Konten Berita Utama -->
            <div class="p-4 sm:p-6 lg:p-8 space-y-2.5 sm:space-y-3.5 lg:space-y-4 shrink-0">
              <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <span
                  class="order-1 px-2.5 py-0.5 rounded-md text-[11px] sm:text-xs font-semibold border shrink-0"
                  :class="getCategoryStyle(newsStore.featuredNews.category).badge"
                >
                  {{ newsStore.featuredNews.category }}
                </span>

                <div class="order-3 sm:order-2 w-full sm:w-auto sm:mr-auto flex items-center gap-2 text-[11px] sm:text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span class="whitespace-nowrap">
                    {{ newsStore.formatNewsDate(newsStore.featuredNews.createdAt) }}
                  </span>
                  <span class="text-slate-300 dark:text-slate-700" aria-hidden="true">&bull;</span>
                  <span class="whitespace-nowrap">
                    {{ newsStore.estimateReadTime(newsStore.featuredNews.content) }}
                  </span>
                </div>

                <!-- Tombol Aksi Cepat: Simpan & Salin Tautan -->
                <div class="order-2 sm:order-3 flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    @click.stop="toggleBookmark(newsStore.featuredNews.id)"
                    class="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-amber-600 hover:border-amber-300 dark:hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
                    :title="isBookmarked(newsStore.featuredNews.id) ? 'Hapus dari tersimpan' : 'Simpan berita'"
                  >
                    <i :class="isBookmarked(newsStore.featuredNews.id) ? 'fa-solid fa-bookmark text-amber-500' : 'fa-regular fa-bookmark'" class="text-xs sm:text-sm"></i>
                  </button>
                  <button
                    type="button"
                    @click.stop="copyNewsLink(newsStore.featuredNews)"
                    class="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-[#0284C7] hover:border-sky-300 dark:hover:text-sky-300 flex items-center justify-center transition-colors cursor-pointer"
                    title="Salin tautan berita"
                  >
                    <i class="fa-regular fa-share-from-square text-xs sm:text-sm"></i>
                  </button>
                </div>
              </div>

              <h1 class="font-editorial font-semibold text-[1.28rem] sm:text-[1.75rem] lg:text-[2.1rem] text-slate-900 dark:text-white leading-[1.26] sm:leading-[1.2] tracking-tight">
                <router-link
                  :to="getNewsUrl(newsStore.featuredNews)"
                  class="hover:text-[#0369A1] dark:hover:text-sky-400 transition-colors"
                >
                  {{ newsStore.featuredNews.title }}
                </router-link>
              </h1>

              <p class="text-[13px] sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3 sm:line-clamp-none">
                {{ newsStore.featuredNews.summary }}
              </p>

              <div class="pt-3 sm:pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5 sm:gap-4">
                <div class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <div class="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0369A1] dark:text-sky-300 flex items-center justify-center text-[11px] sm:text-xs font-bold shrink-0">
                    BK
                  </div>
                  <span class="truncate"><span class="hidden sm:inline">Ditulis oleh </span><strong class="text-slate-900 dark:text-slate-200 font-semibold">{{ newsStore.featuredNews.author }}</strong></span>
                </div>

                <router-link
                  :to="getNewsUrl(newsStore.featuredNews)"
                  class="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[38px] sm:min-h-[40px] shrink-0 group/btn"
                >
                  <span>Baca Selengkapnya</span>
                  <i class="fa-solid fa-arrow-right text-[11px] sm:text-xs group-hover/btn:translate-x-0.5 transition-transform" aria-hidden="true"></i>
                </router-link>
              </div>
            </div>
          </article>

          <!-- Skeleton Loading State Hero Article -->
          <div
            v-if="newsStore.isLoading"
            class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden animate-pulse"
          >
            <div class="aspect-[16/9] w-full bg-slate-200 dark:bg-slate-800"></div>
            <div class="p-6 sm:p-8 space-y-4">
              <div class="h-6 w-28 bg-slate-200 dark:bg-slate-800 rounded-md"></div>
              <div class="h-7 w-3/4 bg-slate-200 dark:bg-slate-800 rounded"></div>
              <div class="h-4 w-full bg-slate-100 dark:bg-slate-800/70 rounded"></div>
              <div class="h-4 w-2/3 bg-slate-100 dark:bg-slate-800/70 rounded"></div>
            </div>
          </div>

          <!-- Empty State Jika Belum Ada Berita Sama Sekali -->
          <div
            v-else-if="!newsStore.isLoading && !newsStore.featuredNews"
            class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 sm:p-12 text-center space-y-4"
          >
            <div class="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0369A1] dark:text-sky-400 flex items-center justify-center mx-auto text-xl">
              <i class="fa-regular fa-newspaper" aria-hidden="true"></i>
            </div>
            <div class="space-y-1.5 max-w-md mx-auto">
              <h1 class="font-display font-bold text-2xl text-slate-900 dark:text-white leading-[1.3]">
                Portal Informasi BK SMA Negeri 2 Ngawi
              </h1>
              <p class="text-sm sm:text-base text-slate-500 dark:text-slate-400 leading-[1.6]">
                Belum ada artikel berita yang diterbitkan saat ini. Kunjungi kembali secara berkala untuk update informasi terbaru.
              </p>
            </div>
          </div>
        </div>

        <!-- KOLOM KANAN (4/12): WIDGET INSTAGRAM / TRACER STUDY & KABAR PILIHAN -->
        <aside class="lg:col-span-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4 sm:gap-6 min-w-0 items-start md:items-stretch lg:items-start">
          
          <!-- Kartu Interaktif Instagram @bksmadangawi <-> Tracer Study (Real Paper Roll) -->
          <div class="reveal-on-scroll paper-roll-stage rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <!-- KARTU INSTAGRAM EMBED @bksmadangawi -->
            <div
              class="paper-roll-sheet relative rounded-2xl bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
              :class="{
                'z-[3]': activeCard === 'instagram',
                'z-[1]': activeCard !== 'instagram',
                'pointer-events-none': activeCard !== 'instagram' || isPeeling,
                'will-change-[clip-path]': activeCard === 'instagram' && isPeeling
              }"
              :style="activeCard === 'instagram' && isPeeling ? { clipPath: peelGeometry.coverClip } : undefined"
            >
              <div class="bg-white dark:bg-slate-900 flex-1 flex flex-col">
                <!-- Header Ringkas Instagram Resmi (Desktop & Fallback) -->
                <a
                  v-if="isDesktopViewport || skFailed"
                  :href="INSTAGRAM_PROFILE_URL"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                      <i class="fa-brands fa-instagram text-sm" aria-hidden="true"></i>
                    </div>
                    <div class="min-w-0">
                      <div class="text-xs font-bold text-slate-900 dark:text-white truncate leading-tight">
                        @bksmadangawi
                      </div>
                      <div class="text-[10.5px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                        Instagram Resmi BK SMADA
                      </div>
                    </div>
                  </div>
                  <i class="fa-solid fa-arrow-up-right-from-square text-[11px] text-slate-400 shrink-0" aria-hidden="true"></i>
                </a>

                <!-- 1) DESKTOP: Embed Native Instagram (tanpa pihak ketiga, hemat kuota SociableKIT) -->
                <div
                  v-if="isDesktopViewport"
                  class="w-full flex-1 bg-white dark:bg-slate-900 overflow-hidden p-0 m-0 leading-none"
                >
                  <iframe
                    :src="INSTAGRAM_EMBED_URL"
                    title="Instagram @bksmadangawi"
                    class="w-full h-[402px] border-0 block bg-white m-0 p-0"
                    loading="lazy"
                    scrolling="no"
                  ></iframe>
                </div>

                <!-- 2) MOBILE: Live Embed via SociableKIT -->
                <div
                  v-else-if="!skFailed"
                  ref="skContainerRef"
                  class="sk-embed-wrapper w-full min-h-[240px] bg-white dark:bg-slate-900 overflow-hidden px-1.5 pt-1.5 pb-0 relative"
                >
                  <div class="sk-instagram-feed w-full" data-embed-id="25735348"></div>
                </div>

                <!-- 3) FALLBACK: UI Kartu Tombol saat SociableKIT error / mencapai batas view -->
                <div
                  v-else
                  class="flex-1 px-5 py-7 pb-10 flex flex-col items-center justify-center text-center gap-3.5 bg-white dark:bg-slate-900"
                >
                  <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 via-pink-500 to-amber-400 text-white flex items-center justify-center shadow-sm">
                    <i class="fa-brands fa-instagram text-2xl" aria-hidden="true"></i>
                  </div>
                  <div class="space-y-1 max-w-[240px]">
                    <h3 class="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                      BK SMAN 2 Ngawi
                    </h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Pantau postingan, Reels, dan informasi terbaru BK SMADA langsung di Instagram.
                    </p>
                  </div>
                  <a
                    :href="INSTAGRAM_PROFILE_URL"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs"
                  >
                    <i class="fa-brands fa-instagram text-sm" aria-hidden="true"></i>
                    <span>Kunjungi @bksmadangawi</span>
                  </a>
                </div>
              </div>

              <!-- Ujung Kertas Terkelupas -> Selalu Menggulung Maju Kanan Bawah ke Kiri Atas -->
              <button
                v-show="activeCard === 'instagram' && !isPeeling"
                type="button"
                @click="toggleFlipWidget('tracer')"
                class="corner-peel corner-peel-tracer group"
                title="Gulung halaman untuk melihat Tracer Study Alumni"
                aria-label="Lihat Tracer Study Alumni"
              >
                <span class="corner-peel-reveal">
                  <i class="fa-solid fa-chart-pie text-white text-xs drop-shadow-xs"></i>
                </span>
                <span class="corner-peel-flap"></span>
                <span class="corner-peel-hint">Alumni</span>
              </button>
            </div>

            <!-- KARTU TRACER STUDY -->
            <div
              class="paper-roll-sheet relative rounded-2xl bg-white dark:bg-slate-900 overflow-hidden"
              :class="{
                'z-[3]': activeCard === 'tracer',
                'z-[1]': activeCard !== 'tracer',
                'pointer-events-none': activeCard !== 'tracer' || isPeeling,
                'will-change-[clip-path]': activeCard === 'tracer' && isPeeling
              }"
              :style="activeCard === 'tracer' && isPeeling ? { clipPath: peelGeometry.coverClip } : undefined"
            >
              <div class="bg-white dark:bg-slate-900 h-full">
                <div class="p-5 sm:p-6 pb-8 h-full flex flex-col justify-between gap-4">
                  <div class="space-y-4">
                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[11px] font-semibold uppercase tracking-wide text-[#0369A1] dark:text-sky-400">
                          Ruang Alumni SMADA
                        </span>
                        <span class="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          <span class="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true"></span>
                          Live Data
                        </span>
                      </div>
                      <h2 class="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white leading-[1.3]">
                        Jejak &amp; Cerita Alumni SMADA
                      </h2>
                      <p class="text-xs text-slate-500 dark:text-slate-400">
                        Sebaran kuliah &amp; karir lulusan SMAN 2 Ngawi.
                      </p>
                    </div>

                    <!-- Statistik Riil dari Store Alumni -->
                    <div class="grid grid-cols-2 gap-3">
                      <div class="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                        <div class="text-[11px] font-medium text-slate-500 dark:text-slate-400">Alumni Terdata</div>
                        <div class="font-display font-bold text-2xl text-slate-900 dark:text-white mt-0.5 tabular-nums leading-tight">
                          <span v-if="alumniStore.isLoading" class="inline-block h-6 w-14 bg-slate-200 dark:bg-slate-700 rounded animate-pulse align-middle"></span>
                          <template v-else>{{ alumniStore.statistics.total }}</template>
                        </div>
                      </div>
                      <div class="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                        <div class="text-[11px] font-medium text-slate-500 dark:text-slate-400">Kuliah PTN &amp; PTS</div>
                        <div class="font-display font-bold text-2xl text-slate-900 dark:text-white mt-0.5 tabular-nums leading-tight">
                          <span v-if="alumniStore.isLoading" class="inline-block h-6 w-14 bg-slate-200 dark:bg-slate-700 rounded animate-pulse align-middle"></span>
                          <template v-else>{{ alumniStore.statistics.ptnCount + alumniStore.statistics.ptsCount }}</template>
                        </div>
                      </div>
                    </div>

                    <!-- Visual Bar Sebaran Ringkas (Desktop & Mobile, grid 2x2 seimbang) -->
                    <div v-if="!alumniStore.isLoading && alumniDistribution.length" class="space-y-2.5 pt-0.5">
                      <div class="flex w-full h-2.5 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 gap-0.5">
                        <div
                          v-for="seg in alumniDistribution"
                          :key="seg.label"
                          :class="seg.barClass"
                          :style="{ width: `${seg.pct}%` }"
                          :title="`${seg.label}: ${seg.count} (${seg.pct}%)`"
                        ></div>
                      </div>
                      <div class="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <span
                          v-for="seg in alumniDistribution"
                          :key="`legend-${seg.label}`"
                          class="flex items-center justify-between gap-2 min-w-0"
                        >
                          <span class="flex items-center gap-1.5 min-w-0">
                            <span :class="['w-2 h-2 rounded-full shrink-0', seg.dotClass]" aria-hidden="true"></span>
                            <span class="truncate">{{ seg.label }}</span>
                          </span>
                          <span class="font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">{{ seg.pct }}%</span>
                        </span>
                      </div>
                    </div>

                    <!-- Top 3 Kampus Favorit (khusus Mobile untuk mengisi ruang ekstra dengan ringan) -->
                    <div
                      v-if="!alumniStore.isLoading && topCampuses.length"
                      class="lg:hidden pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2"
                    >
                      <div class="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        Top Kampus
                      </div>
                      <ul class="divide-y divide-slate-100 dark:divide-slate-800">
                        <li
                          v-for="(campus, idx) in topCampuses"
                          :key="campus.name"
                          class="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                        >
                          <span class="flex items-center gap-2.5 min-w-0">
                            <span class="text-[11px] font-bold text-[#0369A1] dark:text-sky-400 tabular-nums w-3 shrink-0">{{ idx + 1 }}</span>
                            <span class="text-slate-700 dark:text-slate-200 font-medium truncate" :title="campus.name">
                              {{ campus.name }}
                            </span>
                          </span>
                          <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                            {{ campus.count }}
                          </span>
                        </li>
                      </ul>
                    </div>

                    <!-- Skeleton ringkas saat loading -->
                    <div v-else-if="alumniStore.isLoading" class="space-y-3 pt-1">
                      <div class="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse"></div>
                      <div class="lg:hidden h-20 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"></div>
                    </div>
                  </div>

                  <!-- Beri jarak aman di bawah & kanan agar CTA tidak tertutup corner-peel IG BK (max 76px) -->
                  <div class="space-y-2.5 pt-1">
                    <router-link
                      to="/tracer-study"
                      class="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#0369A1] hover:bg-[#075985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors group"
                    >
                      <span>Buka Dashboard Tracer Study</span>
                      <i class="fa-solid fa-arrow-right text-xs group-hover:translate-x-0.5 transition-transform" aria-hidden="true"></i>
                    </router-link>

                    <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-snug pr-20 min-h-[28px] flex items-center">
                      Data resmi BK SMA Negeri 2 Ngawi.
                    </p>
                  </div>
                </div>
              </div>

              <!-- Ujung Kertas Terkelupas -> Selalu Menggulung Maju Kanan Bawah ke Kiri Atas -->
              <button
                v-show="activeCard === 'tracer' && !isPeeling"
                type="button"
                @click="toggleFlipWidget('instagram')"
                class="corner-peel corner-peel-ig group"
                title="Gulung halaman untuk lihat Instagram @bksmadangawi"
                aria-label="Lihat Instagram @bksmadangawi"
              >
                <span class="corner-peel-reveal">
                  <i class="fa-brands fa-instagram text-white text-xs drop-shadow-xs"></i>
                </span>
                <span class="corner-peel-flap"></span>
                <span class="corner-peel-hint">IG BK</span>
              </button>
            </div>

            <!-- BAYANGAN GULUNGAN JATUH KE HALAMAN BAWAH -->
            <div
              v-if="peelGeometry.showCurl"
              class="paper-roll-shadow pointer-events-none"
              :style="{
                clipPath: peelGeometry.shadowClip,
                backgroundPosition: peelGeometry.gradPos
              }"
              aria-hidden="true"
            ></div>

            <!-- SILINDER GULUNGAN KERTAS -->
            <div
              v-if="peelGeometry.showCurl"
              class="paper-roll-cylinder pointer-events-none"
              :style="{
                clipPath: peelGeometry.rollClip,
                backgroundPosition: peelGeometry.gradPos
              }"
              aria-hidden="true"
            ></div>
          </div>

          <!-- Daftar Sorotan Sekunder Bernomor (Editorial Index) -->
          <div
            v-if="newsStore.secondaryHighlights.length > 0"
            class="reveal-on-scroll rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 h-full flex flex-col justify-between gap-3 sm:gap-4"
          >
            <div class="space-y-3 sm:space-y-4">
              <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5 sm:pb-3">
                <h2 class="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <span class="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true"></span>
                  <span>Kabar Pilihan Lainnya</span>
                </h2>
                <a href="#arsip-berita" class="text-xs font-semibold text-[#0369A1] dark:text-sky-400 hover:underline">
                  Lihat Semua
                </a>
              </div>

              <div class="divide-y divide-slate-100 dark:divide-slate-800">
                <router-link
                  v-for="(item, idx) in newsStore.secondaryHighlights"
                  :key="item.id"
                  :to="getNewsUrl(item)"
                  class="w-full text-left py-2.5 sm:py-3 first:pt-1 last:pb-1 flex items-start gap-3 sm:gap-3.5 group block transition-colors"
                >
                  <span class="font-mono font-semibold text-xs sm:text-sm text-slate-300 dark:text-slate-600 group-hover:text-[#0284C7] dark:group-hover:text-sky-400 tabular-nums shrink-0 leading-none pt-0.5 transition-colors">
                    0{{ idx + 1 }}
                  </span>
                  <div class="min-w-0 space-y-0.5 sm:space-y-1">
                    <div class="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider" :class="getCategoryStyle(item.category).accentText">
                      {{ item.category }}
                    </div>
                    <h3 class="font-display font-semibold text-[13px] sm:text-sm text-slate-900 dark:text-slate-100 group-hover:text-[#0369A1] dark:group-hover:text-sky-400 transition-colors line-clamp-2 leading-snug">
                      {{ item.title }}
                    </h3>
                    <div class="font-mono text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                      {{ newsStore.formatNewsDate(item.createdAt) }}
                    </div>
                  </div>
                </router-link>
              </div>
            </div>
          </div>

        </aside>
      </section>

      <!-- SEKSI 2: FILTER KATEGORI & ARSIP GRID BERITA -->
      <section
        id="arsip-berita"
        class="space-y-4 sm:space-y-6"
        :class="isSearchActive ? 'pt-0 border-t-0' : 'pt-5 sm:pt-8 border-t border-slate-200 dark:border-slate-800'"
        aria-labelledby="archive-heading"
      >
        
        <div class="reveal-on-scroll flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4">
          <div>
            <h2 id="archive-heading" class="font-display font-extrabold text-lg sm:text-2xl text-slate-900 dark:text-white leading-[1.3] tracking-tight">
              {{ isSearchActive ? 'Hasil Pencarian Berita' : 'Arsip Kabar & Pengumuman' }}
            </h2>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1">
              {{ isSearchActive ? 'Menampilkan kabar yang cocok di seluruh arsip dan sorotan utama.' : 'Kumpulan informasi sekolah, tips masuk kampus, beasiswa, dan kabar alumni.' }}
            </p>
          </div>
        </div>

        <!-- Tabs Filter Kategori (Horizontal Swipe di Mobile, Wrap di Tablet/Desktop) -->
        <div
          class="reveal-on-scroll flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 pb-1 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap"
          role="tablist"
          aria-label="Filter kategori berita"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="!onlySaved && newsStore.selectedCategory === 'ALL'"
            @click="selectCategory('ALL')"
            class="shrink-0 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all min-h-[36px] sm:min-h-[38px] inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer"
            :class="!onlySaved && newsStore.selectedCategory === 'ALL'
              ? 'bg-slate-900 text-white dark:bg-[#0369A1] shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-slate-300 hover:text-slate-900 dark:hover:border-slate-700 dark:hover:text-white'"
          >
            <span>Semua</span>
            <span
              class="font-mono text-[10px] sm:text-[11px] tabular-nums"
              :class="!onlySaved && newsStore.selectedCategory === 'ALL'
                ? 'text-slate-300 dark:text-sky-100'
                : 'text-slate-400 dark:text-slate-500'"
            >
              {{ getCategoryCount('ALL') }}
            </span>
          </button>

          <button
            v-for="cat in NEWS_CATEGORIES"
            :key="cat"
            type="button"
            role="tab"
            :aria-selected="!onlySaved && newsStore.selectedCategory === cat"
            @click="selectCategory(cat)"
            class="shrink-0 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all min-h-[36px] sm:min-h-[38px] inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
            :class="!onlySaved && newsStore.selectedCategory === cat
              ? 'bg-slate-900 text-white dark:bg-[#0369A1] shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-slate-300 hover:text-slate-900 dark:hover:border-slate-700 dark:hover:text-white'"
          >
            <span>{{ cat }}</span>
            <span
              v-if="getCategoryCount(cat) > 0"
              class="font-mono text-[10px] sm:text-[11px] tabular-nums"
              :class="!onlySaved && newsStore.selectedCategory === cat
                ? 'text-slate-300 dark:text-sky-100'
                : 'text-slate-400 dark:text-slate-500'"
            >
              {{ getCategoryCount(cat) }}
            </span>
          </button>

          <button
            v-if="savedBookmarks.size > 0"
            type="button"
            role="tab"
            :aria-selected="onlySaved"
            @click="toggleSavedFilter"
            class="shrink-0 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all min-h-[36px] sm:min-h-[38px] inline-flex items-center gap-1.5 sm:gap-2 sm:ml-auto cursor-pointer whitespace-nowrap"
            :class="onlySaved
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100'"
          >
            <i class="fa-solid fa-bookmark text-xs"></i>
            <span>Disimpan</span>
            <span class="font-mono text-[10px] sm:text-[11px] tabular-nums opacity-85">
              {{ savedBookmarks.size }}
            </span>
          </button>
        </div>

        <!-- Info Hasil Filter / Pencarian Aktif -->
        <div
          v-if="newsStore.searchQuery || onlySaved || newsStore.selectedCategory !== 'ALL'"
          class="flex items-center justify-between text-xs sm:text-sm text-slate-500 dark:text-slate-400 px-1"
        >
          <span>
            Menampilkan <strong class="text-slate-900 dark:text-white">{{ displayedNews.length }}</strong> berita
            <span v-if="newsStore.searchQuery">untuk kata kunci "<em>{{ newsStore.searchQuery }}</em>"</span>
            <span v-if="onlySaved">yang Anda simpan</span>
          </span>
          <button
            type="button"
            @click="resetNewsFilters"
            class="text-[#0284C7] dark:text-sky-400 font-semibold hover:underline flex items-center gap-1"
          >
            <i class="fa-solid fa-rotate-left text-xs"></i>
            <span>Reset filter</span>
          </button>
        </div>

        <!-- Error State -->
        <div
          v-if="newsStore.errorMessage"
          role="alert"
          class="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[#BE123C] dark:text-rose-200 text-sm sm:text-base flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="flex items-center gap-2.5">
            <i class="fa-solid fa-circle-exclamation text-[#E11D48]" aria-hidden="true"></i>
            <span>{{ newsStore.errorMessage }}</span>
          </div>
          <button
            type="button"
            @click="newsStore.fetchNews()"
            class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold self-start sm:self-auto"
          >
            Muat Ulang
          </button>
        </div>

        <!-- Skeleton Loading State Grid Berita (Bento Responsif Mobile 2 Kolom -> Tablet 6 -> Desktop 12) -->
        <div
          v-if="newsStore.isLoading"
          class="grid grid-cols-2 md:grid-cols-6 lg:grid-cols-12 gap-2.5 sm:gap-4 lg:gap-5"
        >
          <div
            v-for="i in 5"
            :key="i"
            :class="i === 1 ? 'col-span-2 md:col-span-6 lg:col-span-8' : 'col-span-1 md:col-span-3 lg:col-span-4'"
            class="rounded-2xl sm:rounded-[20px] bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 overflow-hidden animate-pulse flex flex-col justify-between"
          >
            <div>
              <div class="aspect-[16/10] w-full bg-slate-200 dark:bg-slate-800"></div>
              <div class="p-3 sm:p-5 space-y-2 sm:space-y-3">
                <div class="h-4 sm:h-5 w-20 sm:w-24 bg-slate-200 dark:bg-slate-800 rounded-md"></div>
                <div class="h-4 sm:h-5 w-full bg-slate-200 dark:bg-slate-800 rounded"></div>
                <div class="hidden sm:block h-4 w-3/4 bg-slate-100 dark:bg-slate-800/70 rounded"></div>
              </div>
            </div>
            <div class="px-3 py-2 sm:px-5 sm:py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div class="h-3.5 sm:h-4 w-16 sm:w-28 bg-slate-100 dark:bg-slate-800 rounded"></div>
              <div class="h-3.5 sm:h-4 w-10 sm:w-16 bg-slate-200 dark:bg-slate-800 rounded"></div>
            </div>
          </div>
        </div>

        <!-- Bento Grid Kartu Berita (Mobile 2 Kolom -> Tablet 6 Kolom -> Desktop 12 Kolom) -->
        <div
          v-else-if="displayedNews.length > 0"
          class="grid grid-cols-2 md:grid-cols-6 lg:grid-cols-12 gap-2.5 sm:gap-4 lg:gap-5"
        >
          <article
            v-for="(item, idx) in displayedNews"
            :key="item.id"
            class="reveal-on-scroll rounded-2xl sm:rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] dark:hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.45)] transition-all duration-200 group"
            :class="isWideArchiveCard(idx)
              ? 'col-span-2 md:col-span-6 lg:col-span-8 grid grid-cols-1 md:grid-cols-12'
              : (isOrphanMobileCard(idx)
                ? 'col-span-2 md:col-span-6 lg:col-span-4 grid grid-cols-12 lg:flex lg:flex-col lg:justify-between'
                : 'col-span-1 md:col-span-3 lg:col-span-4 flex flex-col justify-between')"
            :style="{ '--stagger': (idx % 6) + 1 }"
          >
            <!-- MODE BENTO WIDE (ARTIKEL PERTAMA SAAT TIDAK DIFILTER) -->
            <template v-if="isWideArchiveCard(idx)">
              <router-link
                v-if="item.imageUrl"
                :to="getNewsUrl(item)"
                class="md:col-span-6 relative block aspect-[16/10] md:aspect-auto md:min-h-[260px] bg-slate-100 dark:bg-slate-800 overflow-hidden border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800"
              >
                <img
                  :src="item.imageUrl"
                  :alt="item.title"
                  width="800"
                  height="500"
                  loading="lazy"
                  class="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </router-link>

              <router-link
                v-else
                :to="getNewsUrl(item)"
                class="md:col-span-6 aspect-[16/9] md:aspect-auto md:min-h-[260px] bg-slate-50 dark:bg-slate-800/70 p-4 sm:p-6 flex flex-col justify-between border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Arsip Pilihan
                  </span>
                  <div
                    class="w-9 h-9 rounded-lg border flex items-center justify-center"
                    :class="[getCategoryStyle(item.category).iconBg, getCategoryStyle(item.category).accentText]"
                  >
                    <i :class="getCategoryStyle(item.category).icon" class="text-sm" aria-hidden="true"></i>
                  </div>
                </div>
                <span class="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Buletin BK SMA Negeri 2 Ngawi
                </span>
              </router-link>

              <div class="md:col-span-6 p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4">
                <div class="space-y-2.5 sm:space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <span
                      class="text-[11px] font-semibold px-2.5 py-0.5 rounded-md border"
                      :class="getCategoryStyle(item.category).badge"
                    >
                      {{ item.category }}
                    </span>

                    <div class="flex items-center gap-1">
                      <button
                        type="button"
                        @click.prevent.stop="toggleBookmark(item.id)"
                        class="w-8 h-8 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                        :title="isBookmarked(item.id) ? 'Hapus bookmark' : 'Simpan artikel'"
                      >
                        <i :class="isBookmarked(item.id) ? 'fa-solid fa-bookmark text-amber-500' : 'fa-regular fa-bookmark'" class="text-xs"></i>
                      </button>
                      <button
                        type="button"
                        @click.prevent.stop="copyNewsLink(item)"
                        class="w-8 h-8 rounded-lg text-slate-400 hover:text-[#0284C7] hover:bg-sky-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                        title="Salin tautan artikel"
                      >
                        <i class="fa-regular fa-share-from-square text-xs"></i>
                      </button>
                    </div>
                  </div>

                  <h3 class="font-editorial font-semibold text-lg sm:text-2xl text-[#0F172A] dark:text-white leading-snug line-clamp-3">
                    <router-link
                      :to="getNewsUrl(item)"
                      class="hover:text-[#0369A1] dark:hover:text-sky-400 transition-colors"
                    >
                      {{ item.title }}
                    </router-link>
                  </h3>

                  <p class="text-[13px] sm:text-sm text-[#334155] dark:text-slate-300 leading-relaxed line-clamp-2 sm:line-clamp-3">
                    {{ item.summary }}
                  </p>
                </div>

                <div class="pt-2.5 sm:pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span class="truncate">
                    {{ item.author }} &bull; <span class="font-mono">{{ newsStore.formatNewsDate(item.createdAt) }}</span>
                  </span>

                  <router-link
                    :to="getNewsUrl(item)"
                    class="font-semibold text-[#0369A1] dark:text-sky-400 hover:underline shrink-0 inline-flex items-center gap-1.5 group/btn"
                  >
                    <span>Baca</span>
                    <i class="fa-solid fa-arrow-right text-[10px] group-hover/btn:translate-x-0.5 transition-transform" aria-hidden="true"></i>
                  </router-link>
                </div>
              </div>
            </template>

            <!-- MODE BENTO COMPACT (4 KOLOM DESKTOP, 2 KOLOM MOBILE/TABLET + HORIZONTAL JIKA ORPHAN DI BARIS AKHIR) -->
            <template v-else>
              <div
                class="relative"
                :class="isOrphanMobileCard(idx) ? 'col-span-5 md:col-span-5 lg:col-span-12' : ''"
              >
                <router-link
                  v-if="item.imageUrl"
                  :to="getNewsUrl(item)"
                  class="relative block w-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                  :class="isOrphanMobileCard(idx)
                    ? 'h-full min-h-[124px] sm:min-h-[160px] lg:min-h-0 lg:aspect-[16/10] border-r lg:border-r-0 lg:border-b border-slate-100 dark:border-slate-800'
                    : 'aspect-[16/10] border-b border-slate-100 dark:border-slate-800'"
                >
                  <img
                    :src="item.imageUrl"
                    :alt="item.title"
                    width="640"
                    height="400"
                    loading="lazy"
                    class="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                </router-link>

                <router-link
                  v-else
                  :to="getNewsUrl(item)"
                  class="w-full bg-slate-50 dark:bg-slate-800/70 p-3 sm:p-5 flex flex-col justify-between"
                  :class="isOrphanMobileCard(idx)
                    ? 'h-full min-h-[124px] sm:min-h-[160px] lg:min-h-0 lg:aspect-[16/10] border-r lg:border-r-0 lg:border-b border-slate-100 dark:border-slate-800'
                    : 'aspect-[16/10] border-b border-slate-100 dark:border-slate-800'"
                >
                  <div class="flex items-center justify-between gap-1.5 sm:gap-2">
                    <div
                      class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border flex items-center justify-center shrink-0"
                      :class="[getCategoryStyle(item.category).iconBg, getCategoryStyle(item.category).accentText]"
                    >
                      <i :class="getCategoryStyle(item.category).icon" class="text-xs sm:text-sm" aria-hidden="true"></i>
                    </div>
                  </div>
                  <span class="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                    Buletin BK SMADA
                  </span>
                </router-link>

                <!-- Bookmark Cepat Mengambang Khusus Mobile (Agar Label Kategori di Bawah Tidak Sempit) -->
                <button
                  type="button"
                  @click.prevent.stop="toggleBookmark(item.id)"
                  class="sm:hidden absolute top-2 right-2 w-7 h-7 rounded-lg bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200/80 dark:border-slate-700/80 shadow-xs text-slate-500 hover:text-amber-500 flex items-center justify-center transition-colors z-10"
                  :title="isBookmarked(item.id) ? 'Hapus bookmark' : 'Simpan artikel'"
                >
                  <i :class="isBookmarked(item.id) ? 'fa-solid fa-bookmark text-amber-500' : 'fa-regular fa-bookmark'" class="text-[11px]"></i>
                </button>
              </div>

              <div
                class="flex flex-col justify-between flex-1"
                :class="isOrphanMobileCard(idx) ? 'col-span-7 md:col-span-7 lg:col-span-12' : ''"
              >
                <div class="p-2.5 sm:p-5 space-y-1.5 sm:space-y-2.5">
                  <div class="flex items-center justify-between gap-1.5 sm:gap-2">
                    <span
                      class="text-[10px] sm:text-[11px] font-semibold px-2 sm:px-2.5 py-0.5 rounded-md border truncate max-w-full"
                      :class="getCategoryStyle(item.category).badge"
                    >
                      {{ item.category }}
                    </span>

                    <!-- Aksi Cepat Kartu Desktop/Tablet: Bookmark & Share -->
                    <div class="hidden sm:flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        @click.prevent.stop="toggleBookmark(item.id)"
                        class="w-7 h-7 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                        :title="isBookmarked(item.id) ? 'Hapus bookmark' : 'Simpan artikel'"
                      >
                        <i :class="isBookmarked(item.id) ? 'fa-solid fa-bookmark text-amber-500' : 'fa-regular fa-bookmark'" class="text-xs"></i>
                      </button>
                      <button
                        type="button"
                        @click.prevent.stop="copyNewsLink(item)"
                        class="w-7 h-7 rounded-lg text-slate-400 hover:text-[#0284C7] hover:bg-sky-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                        title="Salin tautan artikel"
                      >
                        <i class="fa-regular fa-share-from-square text-xs"></i>
                      </button>
                    </div>
                  </div>

                  <h3 class="font-display font-bold text-[12.5px] sm:text-base lg:text-lg text-[#0F172A] dark:text-white leading-[1.35] line-clamp-2">
                    <router-link
                      :to="getNewsUrl(item)"
                      class="hover:text-[#0369A1] dark:hover:text-sky-400 transition-colors"
                    >
                      {{ item.title }}
                    </router-link>
                  </h3>

                  <p class="hidden sm:line-clamp-2 text-xs sm:text-sm text-[#334155] dark:text-slate-300 leading-relaxed">
                    {{ item.summary }}
                  </p>
                </div>

                <div class="px-2.5 py-2 sm:px-5 sm:py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 sm:gap-3 text-[10.5px] sm:text-xs text-slate-500 dark:text-slate-400">
                  <span class="font-mono truncate">
                    {{ newsStore.formatNewsDate(item.createdAt) }}<span class="hidden sm:inline"> &bull; {{ newsStore.estimateReadTime(item.content) }}</span>
                  </span>

                  <router-link
                    :to="getNewsUrl(item)"
                    class="font-semibold text-[#0369A1] dark:text-sky-400 hover:underline shrink-0 inline-flex items-center gap-1 sm:gap-1.5 group/btn"
                  >
                    <span>Baca</span>
                    <i class="fa-solid fa-arrow-right text-[9px] sm:text-[10px] group-hover/btn:translate-x-0.5 transition-transform" aria-hidden="true"></i>
                  </router-link>
                </div>
              </div>
            </template>
          </article>
        </div>

        <!-- Empty State Arsip Berita (Tanpa tombol Kelola Berita) -->
        <div
          v-else-if="!newsStore.isLoading"
          class="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 text-center space-y-4 shadow-sm"
        >
          <div class="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto text-xl">
            <i class="fa-solid fa-magnifying-glass"></i>
          </div>
          <div class="space-y-1">
            <p class="font-bold text-base text-[#0F172A] dark:text-slate-200">
              {{ onlySaved ? 'Belum ada berita yang Anda simpan.' : ((newsStore.selectedCategory !== 'ALL' || newsStore.searchQuery) ? 'Tidak ada berita yang sesuai dengan filter atau kata kunci Anda.' : 'Belum ada berita tambahan di luar sorotan utama.') }}
            </p>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {{ onlySaved ? 'Klik ikon bookmark pada artikel mana saja untuk menyimpannya ke daftar ini.' : 'Coba gunakan kata kunci lain atau tampilkan seluruh kategori berita.' }}
            </p>
          </div>
          <div class="flex items-center justify-center gap-3 pt-2">
            <button
              v-if="newsStore.selectedCategory !== 'ALL' || newsStore.searchQuery || onlySaved"
              type="button"
              @click="resetNewsFilters"
              class="px-4 py-2 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-sm font-semibold min-h-[40px] transition-colors shadow-sm"
            >
              Tampilkan Semua Berita
            </button>
          </div>
        </div>

      </section>

    </main>

    <!-- FLOATING TOAST NOTIFICATION (SALIN TAUTAN & BOOKMARK) -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 translate-y-3 scale-95"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 translate-y-3 scale-95"
    >
      <div
        v-if="toastVisible"
        class="fixed bottom-4 left-3.5 right-3.5 sm:left-auto sm:bottom-6 sm:right-6 z-[80] flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900/95 dark:bg-white/95 text-white dark:text-slate-900 shadow-2xl backdrop-blur-md border border-slate-700/50 dark:border-slate-200 text-xs sm:text-sm font-semibold pointer-events-none"
        role="status"
        aria-live="polite"
      >
        <div class="w-6 h-6 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0 text-xs">
          <i class="fa-solid fa-check"></i>
        </div>
        <span>{{ toastMessage }}</span>
      </div>
    </Transition>

    <!-- FOOTER INSTITUSIONAL -->
    <PublicFooter />

  </div>
</template>

<style scoped>
/* Wrapper responsif SociableKIT Instagram Feed */
.sk-embed-wrapper :deep(.sk-instagram-feed),
.sk-embed-wrapper :deep(.sk-instagram-feed > *) {
  width: 100% !important;
  max-width: 100% !important;
  margin-left: auto;
  margin-right: auto;
}

/* Rapatkan spasi atas/bawah bawaan container widget */
.sk-embed-wrapper :deep(.sk-instagram-feed .sk_ig_profile_info),
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-ig-profile-info) {
  padding-top: 8px !important;
  padding-bottom: 8px !important;
  margin-bottom: 4px !important;
}

/* Perkecil logo/avatar profil agar tidak mendominasi kartu */
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-ig-profile-pic),
.sk-embed-wrapper :deep(.sk-instagram-feed .sk_ig_profile_pic),
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-ww-instagram-profile-pic),
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-profile-image) {
  width: 48px !important;
  height: 48px !important;
  max-width: 48px !important;
  max-height: 48px !important;
  margin-bottom: 6px !important;
}

/* Rapatkan judul nama akun */
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-ig-profile-name),
.sk-embed-wrapper :deep(.sk-instagram-feed .sk_ig_profile_name),
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-profile-name) {
  font-size: 14px !important;
  line-height: 1.25 !important;
  margin-bottom: 2px !important;
}

/* Perkecil padding bawah bawaan widget & link atribusi (tetap tampil) */
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-ig-feed-container),
.sk-embed-wrapper :deep(.sk-instagram-feed .sk_branding) {
  padding-bottom: 4px !important;
  margin-bottom: 0 !important;
}

/* Perkecil ikon Instagram di pojok foto agar tidak menutupi teks thumbnail */
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-ww-instagram-feed-item svg),
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-ig-post-icon),
.sk-embed-wrapper :deep(.sk-instagram-feed .sk-ig-icon) {
  max-width: 16px !important;
  max-height: 16px !important;
}

.sk-embed-wrapper :deep(iframe) {
  width: 100% !important;
  max-width: 100% !important;
  border: 0;
}

/* Continuous Marquee Ticker */
@keyframes continuous-marquee-scroll {
  0% {
    transform: translate3d(0, 0, 0);
  }
  100% {
    transform: translate3d(-50%, 0, 0);
  }
}

.running-ticker-track {
  display: inline-flex !important;
  width: max-content !important;
  white-space: nowrap !important;
  will-change: transform;
  animation: continuous-marquee-scroll 28s linear infinite !important;
}

.running-ticker-track:hover {
  animation-play-state: paused !important;
}

/* SCROLL REVEAL ANIMATION */
.reveal-on-scroll {
  opacity: 0;
  transform: translateY(32px) scale(0.985);
  transition: opacity 0.75s cubic-bezier(0.16, 1, 0.3, 1),
              transform 0.75s cubic-bezier(0.16, 1, 0.3, 1);
  will-change: opacity, transform;
  transition-delay: calc(var(--stagger, 0) * 80ms);
}

.reveal-on-scroll.is-revealed {
  opacity: 1 !important;
  transform: translateY(0) scale(1) !important;
}

/* EFEK KERTAS MENGGULUNG DIAGONAL (REAL PAGE CURL / PAPER ROLL) */
.paper-roll-stage {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.paper-roll-sheet {
  grid-area: 1 / 1;
}

.paper-roll-shadow {
  grid-area: 1 / 1;
  z-index: 2;
  background-image: linear-gradient(135deg, rgba(15, 23, 42, 0.24) 0%, rgba(15, 23, 42, 0.08) 50%, rgba(15, 23, 42, 0) 100%);
  background-size: 200% 200%;
  will-change: clip-path;
}

.paper-roll-cylinder {
  grid-area: 1 / 1;
  z-index: 4;
  background-image: linear-gradient(
    135deg,
    #cbd5e1 0%,
    #f1f5f9 22%,
    #ffffff 48%,
    #f8fafc 72%,
    #94a3b8 100%
  );
  background-size: 200% 200%;
  filter: drop-shadow(-4px -4px 10px rgba(15, 23, 42, 0.22));
  will-change: clip-path;
}

.dark .paper-roll-cylinder {
  background-image: linear-gradient(
    135deg,
    #0f172a 0%,
    #1e293b 25%,
    #475569 50%,
    #1e293b 76%,
    #020617 100%
  );
}

/* PAGE PEEL / CORNER CURL (UJUNG TERKELUPAS LUCU) */
.corner-peel {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 54px;
  height: 54px;
  cursor: pointer;
  z-index: 20;
  border: 0;
  padding: 0;
  background: transparent;
  animation: peelBreeze 2.2s ease-in-out infinite;
  will-change: width, height;
  transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1),
              height 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes peelBreeze {
  0%, 100% {
    width: 48px;
    height: 48px;
  }
  30% {
    width: 62px;
    height: 60px;
  }
  55% {
    width: 52px;
    height: 52px;
  }
  78% {
    width: 58px;
    height: 56px;
  }
}

.corner-peel:hover {
  animation: none;
  width: 66px;
  height: 66px;
}

@media (prefers-reduced-motion: reduce) {
  .corner-peel {
    animation: none;
    width: 52px;
    height: 52px;
  }
}

.corner-peel-reveal {
  position: absolute;
  inset: 0;
  clip-path: polygon(100% 0, 100% 100%, 0 100%);
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 9px;
}

.corner-peel-ig .corner-peel-reveal {
  background: linear-gradient(135deg, #e11d48 0%, #f59e0b 100%);
}

.corner-peel-tracer .corner-peel-reveal {
  background: linear-gradient(135deg, #0369a1 0%, #0284c7 65%, #38bdf8 100%);
}

.corner-peel-flap {
  position: absolute;
  inset: 0;
  clip-path: polygon(0 0, 100% 0, 0 100%);
  background: linear-gradient(135deg, #ffffff 0%, #e2e8f0 58%, #cbd5e1 100%);
  filter: drop-shadow(-2px -2px 4px rgba(15, 23, 42, 0.16));
}

.dark .corner-peel-flap {
  background: linear-gradient(135deg, #334155 0%, #1e293b 65%, #0f172a 100%);
}

.corner-peel-hint {
  position: absolute;
  right: 58px;
  bottom: 10px;
  padding: 3px 8px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
  background: rgba(15, 23, 42, 0.85);
  color: #ffffff;
  opacity: 0.92;
  transform: translateX(0);
  pointer-events: none;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

@media (min-width: 1024px) {
  .corner-peel-hint {
    opacity: 0;
    transform: translateX(6px);
  }
  .corner-peel:hover .corner-peel-hint {
    opacity: 1;
    transform: translateX(0);
  }
}

.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.no-scrollbar::-webkit-scrollbar {
  display: none;
}
</style>
