<template>
  <div class="min-h-screen w-full max-w-full overflow-x-clip bg-[#F8FAFC] dark:bg-slate-950 text-slate-700 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
    <PublicNavbar />

    <AdminOnlyGuard v-if="authStore.userRole !== 'admin'" />

    <main v-else class="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5 sm:space-y-6">
      <!-- Hero Banner Utama -->
      <section class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden min-w-0 max-w-full">
        <div class="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
          <div class="min-w-0">
            <p class="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0369A1] dark:text-sky-400">
              Dashboard Layanan BK &bull; Ruang BK SMADA
            </p>

            <h1 class="font-display font-extrabold text-xl sm:text-2xl lg:text-[26px] tracking-tight text-slate-900 dark:text-white leading-tight mt-1.5">
              Rekapitulasi Layanan Konseling &amp; Pelanggaran Siswa
            </h1>
            <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5 max-w-2xl leading-relaxed">
              Pantau statistik layanan bimbingan konseling, sebaran bidang layanan, dan catatan pelanggaran siswa per semester secara terstruktur.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5 w-full lg:w-auto lg:shrink-0">
            <button
              @click="refreshData"
              :disabled="chatStore.isLoadingNotes"
              class="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm border border-slate-200 dark:border-slate-700 transition-colors duration-150 inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <i class="fa-solid fa-rotate text-xs" :class="{ 'animate-spin': chatStore.isLoadingNotes }"></i>
              <span>Muat Ulang</span>
            </button>

            <button
              @click="exportExcel"
              :disabled="filteredNotes.length === 0"
              class="px-4 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white font-semibold text-xs sm:text-sm transition-colors duration-150 inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <i class="fa-solid fa-file-excel text-xs"></i>
              <span>Export Excel</span>
            </button>

            <button
              @click="printReport"
              :disabled="filteredNotes.length === 0"
              class="px-4 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white font-semibold text-xs sm:text-sm transition-colors duration-150 inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <i class="fa-solid fa-print text-xs"></i>
              <span>Cetak Laporan</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Toolbar Filter Periode & Guru BK -->
      <section class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:px-6 sm:py-4 space-y-4">
        <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <!-- Kiri: Judul Toolbar & Info Periode -->
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0369A1] dark:text-sky-400 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-base">
              <i class="fa-solid fa-sliders"></i>
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                  Filter Periode &amp; Guru BK
                </h2>
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold bg-sky-50 text-[#0369A1] dark:bg-sky-950 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                  {{ activePeriodLabel }}
                </span>
              </div>
              <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                Menampilkan <span class="font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">{{ filteredNotes.length }}</span> catatan layanan &amp; pelanggaran
                <span v-if="selectedCounselor !== 'ALL'"> khusus <span class="font-semibold text-[#0284C7] dark:text-sky-400">{{ selectedCounselor }}</span></span>
              </p>
            </div>
          </div>

          <!-- Kanan: Custom Dropdown Guru BK + Reset -->
          <div class="flex flex-wrap items-center gap-2.5">
            <!-- Custom Dropdown: Guru BK -->
            <div class="relative" @click.stop>
              <button
                type="button"
                @click="toggleDropdown('counselor')"
                class="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-all inline-flex items-center gap-2 cursor-pointer shadow-2xs"
                :class="openDropdown === 'counselor'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-[#047857] text-[#047857] dark:text-emerald-300 ring-2 ring-emerald-500/20'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'"
              >
                <i class="fa-solid fa-user-tie text-[#047857] dark:text-emerald-400"></i>
                <span class="max-w-[180px] truncate">{{ selectedCounselor === 'ALL' ? 'Semua Guru BK' : selectedCounselor }}</span>
                <i class="fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform duration-200" :class="{ 'rotate-180': openDropdown === 'counselor' }"></i>
              </button>

              <Transition
                enter-active-class="transition duration-150 ease-out"
                enter-from-class="opacity-0 translate-y-1.5 scale-95"
                enter-to-class="opacity-100 translate-y-0 scale-100"
                leave-active-class="transition duration-100 ease-in"
                leave-from-class="opacity-100 translate-y-0 scale-100"
                leave-to-class="opacity-0 translate-y-1.5 scale-95"
              >
                <div
                  v-if="openDropdown === 'counselor'"
                  class="absolute left-0 sm:left-auto sm:right-0 mt-2 w-64 max-h-72 overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-emerald-100 dark:border-slate-700 shadow-xl py-1.5 z-40"
                >
                  <button
                    type="button"
                    @click="selectedCounselor = 'ALL'; openDropdown = null"
                    class="w-full px-4 py-2 text-left text-xs sm:text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer"
                    :class="selectedCounselor === 'ALL' ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#047857] dark:text-emerald-300' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'"
                  >
                    <span>Semua Guru BK</span>
                    <i v-if="selectedCounselor === 'ALL'" class="fa-solid fa-check text-xs"></i>
                  </button>
                  <button
                    v-for="c in counselorOptions"
                    :key="c"
                    type="button"
                    @click="selectedCounselor = c; openDropdown = null"
                    class="w-full px-4 py-2 text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    :class="selectedCounselor === c ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#047857] dark:text-emerald-300' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'"
                  >
                    <span class="truncate">{{ c }}</span>
                    <i v-if="selectedCounselor === c" class="fa-solid fa-check text-xs shrink-0"></i>
                  </button>
                </div>
              </Transition>
            </div>

            <!-- Reset Filter -->
            <button
              v-if="hasCustomFilter"
              @click="resetFilters"
              type="button"
              class="px-3 py-2 rounded-xl bg-rose-50 text-[#BE123C] hover:bg-rose-100 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <i class="fa-solid fa-rotate-left text-xs"></i>
              <span>Reset</span>
            </button>
          </div>
        </div>

        <!-- Baris Pills Periode Semester (Selalu Menyertakan Tahun untuk Penggunaan Jangka Panjang) -->
        <div class="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <span class="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1 shrink-0">Periode Semester:</span>
          <button
            v-for="pill in semesterPills"
            :key="pill.key"
            type="button"
            @click="selectSemesterPill(pill)"
            class="px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-150 inline-flex items-center gap-2 border cursor-pointer shrink-0"
            :class="isPillActive(pill)
              ? 'bg-[#0369A1] text-white border-[#0369A1]'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200/90 dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-slate-800/80 hover:text-[#0284C7]'"
          >
            <i :class="[pill.icon, 'text-xs', isPillActive(pill) ? 'text-white/90' : 'text-slate-400']"></i>
            <span>{{ pill.label }}</span>
            <span
              class="px-1.5 py-0.5 rounded-md font-mono text-[11px] font-bold tabular-nums"
              :class="isPillActive(pill) ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'"
            >
              {{ pill.count }}
            </span>
          </button>
        </div>
      </section>

      <!-- Loading State -->
      <div v-if="chatStore.isLoadingNotes && chatStore.allStudentNotes.length === 0" class="py-24 text-center">
        <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-sky-100 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-400 mb-3 shadow-sm">
          <i class="fa-solid fa-spinner fa-spin text-2xl"></i>
        </div>
        <p class="text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-300">Memuat data layanan &amp; pelanggaran siswa...</p>
      </div>

      <template v-else>
        <!-- 4 Kartu Statistik Utama (2x2 di Mobile/Tablet, 4 Kolom di Desktop) -->
        <section class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 min-w-0">
          <!-- Pilar 1: Total Layanan BK -->
          <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 min-w-0 flex flex-col justify-between">
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 leading-snug truncate">Total Layanan BK</span>
              <span class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 text-[#047857] dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center text-xs shrink-0">
                <i class="fa-solid fa-book-medical"></i>
              </span>
            </div>
            <div class="font-mono font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white leading-tight tabular-nums">
              {{ stats.totalCatatan }}
            </div>
            <div class="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-snug">
              Konseling, tatap muka, &amp; home visit
            </div>
          </div>

          <!-- Pilar 2: Jumlah Siswa Terlayani -->
          <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 min-w-0 flex flex-col justify-between">
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 leading-snug truncate">Siswa Terlayani</span>
              <span class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-sky-50 text-[#0369A1] dark:bg-sky-950/60 dark:text-sky-300 flex items-center justify-center text-xs shrink-0">
                <i class="fa-solid fa-user-check"></i>
              </span>
            </div>
            <div class="font-mono font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white leading-tight tabular-nums">
              {{ stats.uniqueStudentsServed }}
            </div>
            <div class="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-snug">
              Siswa yang sudah mendapat layanan
            </div>
          </div>

          <!-- Pilar 3: Total Kasus Pelanggaran -->
          <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 min-w-0 flex flex-col justify-between">
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 leading-snug truncate">Kasus Pelanggaran</span>
              <span class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-rose-50 text-[#BE123C] dark:bg-rose-950/60 dark:text-rose-300 flex items-center justify-center text-xs shrink-0">
                <i class="fa-solid fa-triangle-exclamation"></i>
              </span>
            </div>
            <div class="font-mono font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white leading-tight tabular-nums">
              {{ stats.totalPelanggaran }}
            </div>
            <div class="flex flex-wrap items-center gap-1 mt-1.5">
              <span class="px-1.5 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 tabular-nums">
                R: {{ stats.violationByLevel.ringan }}
              </span>
              <span class="px-1.5 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-orange-50 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-800 tabular-nums">
                S: {{ stats.violationByLevel.sedang }}
              </span>
              <span class="px-1.5 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-[#BE123C] dark:text-rose-300 border border-rose-200 dark:border-rose-800 tabular-nums">
                B: {{ stats.violationByLevel.berat }}
              </span>
            </div>
          </div>

          <!-- Pilar 4: Siswa Tercatat Melanggar -->
          <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 min-w-0 flex flex-col justify-between">
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 leading-snug truncate">Siswa Melanggar</span>
              <span class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 flex items-center justify-center text-xs shrink-0">
                <i class="fa-solid fa-user-shield"></i>
              </span>
            </div>
            <div class="font-mono font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white leading-tight tabular-nums">
              {{ stats.uniqueStudentsViolated }}
            </div>
            <div class="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-snug">
              Siswa dengan catatan pelanggaran
            </div>
          </div>
        </section>

        <!-- Grid Diagram Baris 1: Tren Bulanan + Pie Diagram Bidang Layanan -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 min-w-0 max-w-full">
          <!-- Tren Bulanan Layanan & Pelanggaran -->
          <div class="lg:col-span-7 p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-w-0 max-w-full overflow-hidden">
            <div class="border-b border-slate-200 dark:border-slate-800 pb-3.5 mb-5 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0369A1] dark:bg-sky-950/60 dark:text-sky-300 flex items-center justify-center shrink-0 text-sm">
                  <i class="fa-solid fa-chart-column"></i>
                </span>
                <div class="min-w-0">
                  <h3 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
                    Tren Bulanan Layanan &amp; Pelanggaran
                  </h3>
                  <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Perbandingan jumlah catatan layanan BK dan pelanggaran tiap bulan
                  </p>
                </div>
              </div>
              <span class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-[#0369A1] border border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800 shrink-0">
                {{ selectedSemester === 'ALL' ? '12 Bulan' : '6 Bulan' }}
              </span>
            </div>

            <div class="relative h-72 sm:h-80 lg:h-[340px] w-full min-w-0 max-w-full">
              <canvas ref="monthlyChartCanvas"></canvas>
            </div>
          </div>

          <!-- Pie Diagram: Layanan BK yang Sudah Dilakukan -->
          <div class="lg:col-span-5 p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-w-0 max-w-full overflow-hidden">
            <div class="border-b border-slate-200 dark:border-slate-800 pb-3.5 mb-4 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-9 h-9 rounded-xl bg-[#D1FAE5] text-[#047857] dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center shrink-0 text-sm">
                  <i class="fa-solid fa-chart-pie"></i>
                </span>
                <div class="min-w-0">
                  <h3 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
                    Rincian Layanan BK Terlaksana
                  </h3>
                  <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Jenis layanan yang sudah diberikan beserta jumlahnya
                  </p>
                </div>
              </div>
            </div>

            <div class="relative h-56 sm:h-60 w-full min-w-0 max-w-full">
              <div
                v-if="stats.totalCatatan === 0 || serviceCategorySummary.every((c) => c.count === 0)"
                class="absolute inset-0 flex flex-col items-center justify-center text-center text-slate-400 text-xs sm:text-sm"
              >
                <i class="fa-solid fa-chart-pie text-2xl mb-2 opacity-40"></i>
                <span>Belum ada data layanan BK pada periode ini.</span>
              </div>
              <canvas ref="categoryChartCanvas"></canvas>
            </div>

            <!-- Daftar Jumlah per Jenis Layanan -->
            <div class="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
              <div
                v-for="item in serviceCategorySummary"
                :key="item.value"
                class="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs"
              >
                <span class="flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-200 font-medium">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" :style="{ backgroundColor: item.color }"></span>
                  <span class="truncate">{{ item.label }}</span>
                </span>
                <span class="font-mono font-bold text-slate-900 dark:text-white shrink-0 tabular-nums">{{ item.count }}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- Grid Diagram Baris 2: Pie Statistik Pelanggaran + Top Pelanggaran Tersering -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 min-w-0 max-w-full">
          <!-- Pie Diagram: Statistik Pelanggaran per Bidang -->
          <div class="lg:col-span-5 p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-w-0 max-w-full overflow-hidden">
            <div class="border-b border-slate-200 dark:border-slate-800 pb-3.5 mb-4 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-9 h-9 rounded-xl bg-rose-100 text-[#BE123C] dark:bg-rose-950/60 dark:text-rose-300 flex items-center justify-center shrink-0 text-sm">
                  <i class="fa-solid fa-triangle-exclamation"></i>
                </span>
                <div class="min-w-0">
                  <h3 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
                    Statistik Pelanggaran Siswa
                  </h3>
                  <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Sebaran kasus berdasarkan bidang tata tertib &amp; total poin
                  </p>
                </div>
              </div>
              <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-[#BE123C] border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800 shrink-0">
                {{ totalViolationPoints }} Poin
              </span>
            </div>

            <div class="relative h-56 sm:h-60 w-full min-w-0 max-w-full">
              <div
                v-if="stats.totalPelanggaran === 0"
                class="absolute inset-0 flex flex-col items-center justify-center text-center text-slate-400 text-xs sm:text-sm"
              >
                <i class="fa-solid fa-shield-check text-2xl mb-2 opacity-40"></i>
                <span>Tidak ada kasus pelanggaran pada periode ini.</span>
              </div>
              <canvas ref="violationPieCanvas"></canvas>
            </div>

            <div class="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div
                v-for="cat in violationCategorySummary"
                :key="cat.id"
                class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs"
              >
                <span class="flex items-center gap-2 min-w-0 font-semibold text-slate-700 dark:text-slate-200">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" :style="{ backgroundColor: cat.color }"></span>
                  <span class="truncate">{{ cat.label }}</span>
                </span>
                <span class="font-bold text-slate-900 dark:text-white shrink-0">
                  {{ cat.count }} kasus <span class="text-rose-600 dark:text-rose-400">({{ cat.points }} poin)</span>
                </span>
              </div>
            </div>
          </div>

          <!-- Top Pelanggaran Paling Sering Terjadi -->
          <div class="lg:col-span-7 p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-w-0">
            <div class="border-b border-slate-200 dark:border-slate-800 pb-3.5 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#92400E] dark:bg-amber-950/60 dark:text-amber-300 flex items-center justify-center shrink-0 text-sm">
                  <i class="fa-solid fa-ranking-star"></i>
                </span>
                <div class="min-w-0">
                  <h3 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
                    Pelanggaran yang Paling Sering Terjadi
                  </h3>
                  <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Daftar jenis pelanggaran dengan frekuensi kejadian terbanyak
                  </p>
                </div>
              </div>

              <router-link
                to="/admin/pelanggaran"
                class="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-[#BE123C] dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shrink-0 self-start sm:self-auto"
              >
                <span>Buka Catatan Pelanggaran</span>
                <i class="fa-solid fa-arrow-right text-xs"></i>
              </router-link>
            </div>

            <div v-if="topViolations.length === 0" class="flex-1 py-14 flex flex-col items-center justify-center text-center text-sm text-slate-500 dark:text-slate-400">
              <i class="fa-regular fa-circle-check text-3xl text-emerald-400 mb-2"></i>
              <p>Belum ada data pelanggaran pada periode filter yang dipilih.</p>
            </div>

            <div v-else class="space-y-3 flex-1">
              <div
                v-for="(item, idx) in topViolations"
                :key="item.key"
                class="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <span class="w-6 h-6 rounded-lg bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      {{ idx + 1 }}
                    </span>
                    <div class="min-w-0 flex-1">
                      <p class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        <span v-if="item.code" class="font-mono text-rose-600 dark:text-rose-400 mr-1">{{ item.code }}</span>
                        {{ item.label }}
                      </p>
                      <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {{ item.categoryName }}
                      </p>
                    </div>
                  </div>
                  <div class="text-right shrink-0">
                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-100 text-[#BE123C] dark:bg-rose-950/70 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                      {{ item.count }} kasus
                    </span>
                    <p class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                      {{ item.totalPoints }} poin
                    </p>
                  </div>
                </div>

                <!-- Bar proporsi relatif terhadap peringkat #1 -->
                <div class="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    class="h-full bg-rose-600 rounded-full transition-all duration-300"
                    :style="{ width: `${(item.count / topViolations[0].count) * 100}%` }"
                  ></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Baris Bawah: Sebaran Jenjang Kelas + Rekap Aktivitas per Guru BK -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 min-w-0 max-w-full">
          <!-- Sebaran per Jenjang Kelas -->
          <div class="lg:col-span-4 p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-w-0">
            <div class="border-b border-slate-200 dark:border-slate-800 pb-3.5 mb-4 flex items-center gap-3">
              <span class="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#92400E] dark:bg-amber-950/60 dark:text-amber-300 flex items-center justify-center shrink-0 text-sm">
                <i class="fa-solid fa-school"></i>
              </span>
              <div class="min-w-0">
                <h2 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
                  Sebaran Jenjang Kelas
                </h2>
                <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  Akumulasi catatan &amp; pelanggaran tiap tingkat
                </p>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3 flex-1">
              <div
                v-for="grade in gradeBreakdown"
                :key="grade.label"
                class="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800"
              >
                <div class="flex items-center justify-between text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 mb-2">
                  <span>{{ grade.label }}</span>
                  <span class="px-2 py-0.5 rounded-md font-mono text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                    {{ grade.total }} catatan
                  </span>
                </div>

                <!-- Stacked Progress Bar -->
                <div class="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex mb-2.5">
                  <div
                    v-if="grade.total > 0"
                    class="bg-[#10B981] h-full transition-all duration-300"
                    :style="{ width: `${(grade.catatan / grade.total) * 100}%` }"
                  ></div>
                  <div
                    v-if="grade.total > 0"
                    class="bg-[#F43F5E] h-full transition-all duration-300"
                    :style="{ width: `${(grade.pelanggaran / grade.total) * 100}%` }"
                  ></div>
                </div>

                <div class="flex items-center justify-between text-xs">
                  <span class="inline-flex items-center gap-1.5 text-[#047857] dark:text-emerald-300 font-semibold">
                    <span class="w-2 h-2 rounded-full bg-[#10B981]"></span>
                    Catatan: {{ grade.catatan }}
                  </span>
                  <span class="inline-flex items-center gap-1.5 text-[#BE123C] dark:text-rose-400 font-semibold">
                    <span class="w-2 h-2 rounded-full bg-[#F43F5E]"></span>
                    Pelanggaran: {{ grade.pelanggaran }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Rekap Aktivitas per Guru BK -->
          <div class="lg:col-span-8 p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-w-0">
            <div class="border-b border-slate-200 dark:border-slate-800 pb-3.5 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0369A1] dark:bg-sky-950/60 dark:text-sky-300 flex items-center justify-center shrink-0 text-sm">
                  <i class="fa-solid fa-users-gear"></i>
                </span>
                <div class="min-w-0">
                  <h2 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
                    Rekap Aktivitas per Guru BK
                  </h2>
                  <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Ringkasan jumlah layanan, pelanggaran, dan siswa yang ditangani
                  </p>
                </div>
              </div>

              <router-link
                to="/admin/catatan-siswa"
                class="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/60 text-[#0369A1] dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shrink-0 self-start sm:self-auto"
              >
                <span>Buka Buku Catatan</span>
                <i class="fa-solid fa-arrow-right text-xs"></i>
              </router-link>
            </div>

            <div v-if="counselorSummary.length === 0" class="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              <i class="fa-regular fa-folder-open text-3xl text-slate-300 dark:text-slate-700 mb-2 block"></i>
              Belum ada data catatan atau pelanggaran pada periode filter yang dipilih.
            </div>

            <template v-else>
              <!-- Mobile Bento Cards (< sm) -->
              <div class="sm:hidden grid grid-cols-1 gap-3">
                <div
                  v-for="row in counselorSummary"
                  :key="'m-' + row.name"
                  class="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <div class="w-8 h-8 rounded-lg bg-[#0369A1] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {{ getInitials(row.name) }}
                      </div>
                      <span class="font-display font-bold text-sm text-slate-800 dark:text-slate-100 truncate">{{ row.name }}</span>
                    </div>
                    <span class="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">Total: {{ row.total }}</span>
                  </div>
                  <div class="grid grid-cols-3 gap-2 font-mono text-[11px] text-center">
                    <div class="p-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 text-[#047857] dark:text-emerald-300">
                      <span class="block text-[9px] uppercase opacity-75">Layanan</span>
                      <strong class="text-sm tabular-nums">{{ row.catatan }}</strong>
                    </div>
                    <div class="p-2 rounded-xl bg-rose-50/80 dark:bg-rose-950/40 text-[#BE123C] dark:text-rose-300">
                      <span class="block text-[9px] uppercase opacity-75">Kasus</span>
                      <strong class="text-sm tabular-nums">{{ row.pelanggaran }}</strong>
                    </div>
                    <div class="p-2 rounded-xl bg-sky-50/80 dark:bg-sky-950/40 text-[#0369A1] dark:text-sky-300">
                      <span class="block text-[9px] uppercase opacity-75">Siswa</span>
                      <strong class="text-sm tabular-nums">{{ row.uniqueStudents }}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Desktop & Tablet Table (sm+) -->
              <div class="hidden sm:block overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-slate-200 dark:border-slate-800 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                      <th class="py-3.5 px-4 rounded-tl-xl">Guru BK</th>
                      <th class="py-3.5 px-3 text-center">Layanan BK</th>
                      <th class="py-3.5 px-3 text-center">Pelanggaran</th>
                      <th class="py-3.5 px-3 text-center">Total Catatan</th>
                      <th class="py-3.5 px-4 text-center rounded-tr-xl">Siswa Ditangani</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    <tr
                      v-for="row in counselorSummary"
                      :key="row.name"
                      class="hover:bg-sky-50/40 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td class="py-3.5 px-4">
                        <div class="flex items-center gap-3">
                          <div class="w-8 h-8 rounded-lg bg-[#0369A1] text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {{ getInitials(row.name) }}
                          </div>
                          <span class="font-display font-semibold text-slate-800 dark:text-slate-100">{{ row.name }}</span>
                        </div>
                      </td>
                      <td class="py-3.5 px-3 text-center">
                        <span class="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-md font-mono text-xs font-bold tabular-nums bg-emerald-50 dark:bg-emerald-950/60 text-[#047857] dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800">
                          {{ row.catatan }}
                        </span>
                      </td>
                      <td class="py-3.5 px-3 text-center">
                        <span class="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-md font-mono text-xs font-bold tabular-nums bg-rose-50 dark:bg-rose-950/60 text-[#BE123C] dark:text-rose-300 border border-rose-200/80 dark:border-rose-800">
                          {{ row.pelanggaran }}
                        </span>
                      </td>
                      <td class="py-3.5 px-3 text-center font-mono font-bold text-base text-slate-900 dark:text-white tabular-nums">
                        {{ row.total }}
                      </td>
                      <td class="py-3.5 px-4 text-center">
                        <span class="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-md font-mono text-xs font-bold tabular-nums bg-sky-50 dark:bg-sky-950/60 text-[#0369A1] dark:text-sky-300 border border-sky-200/80 dark:border-sky-800">
                          {{ row.uniqueStudents }}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </template>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import Chart from 'chart.js/auto'
import { XLSX, EXCEL_STYLES, styleCell, styleRange, makeInCellBar } from '@/lib/excelStyleHelper'
import PublicNavbar from '@/components/PublicNavbar.vue'
import AdminOnlyGuard from '@/components/AdminOnlyGuard.vue'
import { useAuthStore } from '@/stores/auth'
import { COUNSELORS, NOTE_CATEGORIES, useChatStore } from '@/stores/chat'
import { useViolationsStore } from '@/stores/violations'
import { getPointSeverityMeta } from '@/lib/violationCatalog'

const authStore = useAuthStore()
const chatStore = useChatStore()
const violationsStore = useViolationsStore()

const allRecords = computed(() => {
  const notes = chatStore.allStudentNotes.map((n) => ({
    ...n,
    record_type: n.record_type || 'catatan'
  }))

  const violations = violationsStore.allViolations.map((v) => ({
    id: `viol-${v.id}`,
    student_id: v.student_id,
    student_name: v.student_name,
    student_class: v.student_class,
    counselor_name: v.counselor_name,
    record_type: 'pelanggaran',
    violation_level: getPointSeverityMeta(v.points).level,
    category_id: v.category_id || '',
    category_name: v.category_name || 'Lainnya',
    violation_code: v.violation_code || '',
    violation_label: v.violation_label || v.title || 'Pelanggaran',
    points: Number(v.points) || 0,
    category: v.category_name,
    title: `${v.violation_code} - ${v.violation_label} (+${v.points} Poin)`,
    content: v.follow_up || v.description || '',
    created_at: v.violation_date || v.created_at
  }))

  return [...notes, ...violations]
})

const getCurrentAcademicYear = () => {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  return m >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}

const getNoteAcademicPeriod = (dateStr) => {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return null
  const y = d.getFullYear()
  const m = d.getMonth()
  const academicYear = m >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`
  const semester = m >= 6 ? 'ganjil' : 'genap'
  return { academicYear, semester, month: m }
}

const getCurrentSemester = () => {
  return new Date().getMonth() >= 6 ? 'ganjil' : 'genap'
}

const selectedAcademicYear = ref(getCurrentAcademicYear())
const selectedSemester = ref(getCurrentSemester())
const selectedCounselor = ref('ALL')
const openDropdown = ref(null)

const monthlyChartCanvas = ref(null)
const categoryChartCanvas = ref(null)
const violationPieCanvas = ref(null)
let monthlyChartInstance = null
let categoryChartInstance = null
let violationPieInstance = null

const getYearPair = (academicYear) => {
  const [startStr, endStr] = String(academicYear || '').split('/')
  const startYear = parseInt(startStr, 10)
  const endYear = parseInt(endStr, 10)
  return {
    startYear: Number.isNaN(startYear) ? '' : startYear,
    endYear: Number.isNaN(endYear) ? '' : endYear
  }
}

const counselorFilteredNotes = computed(() => {
  return allRecords.value.filter((note) => {
    const period = getNoteAcademicPeriod(note.created_at)
    if (!period) return false
    if (selectedCounselor.value !== 'ALL' && note.counselor_name !== selectedCounselor.value) {
      return false
    }
    return true
  })
})

const semesterPills = computed(() => {
  const countsBySemKey = new Map()
  for (const note of counselorFilteredNotes.value) {
    const period = getNoteAcademicPeriod(note.created_at)
    if (!period) continue
    const k = `${period.academicYear}|${period.semester}`
    countsBySemKey.set(k, (countsBySemKey.get(k) || 0) + 1)
  }

  const pills = [
    {
      key: 'ALL|ALL',
      academicYear: 'ALL',
      semester: 'ALL',
      label: 'Semua Periode',
      icon: 'fa-solid fa-layer-group',
      count: counselorFilteredNotes.value.length
    }
  ]

  const currentAy = getCurrentAcademicYear()
  const currentSem = getCurrentSemester()

  for (const ay of academicYearOptions.value) {
    const { startYear, endYear } = getYearPair(ay)
    const genapKey = `${ay}|genap`
    const ganjilKey = `${ay}|ganjil`

    const genapCount = countsBySemKey.get(genapKey) || 0
    const ganjilCount = countsBySemKey.get(ganjilKey) || 0

    if (genapCount > 0 || (ay === currentAy && currentSem === 'genap')) {
      pills.push({
        key: genapKey,
        academicYear: ay,
        semester: 'genap',
        label: `Genap ${endYear}`,
        icon: 'fa-regular fa-calendar-check',
        count: genapCount
      })
    }

    if (ganjilCount > 0 || (ay === currentAy && currentSem === 'ganjil')) {
      pills.push({
        key: ganjilKey,
        academicYear: ay,
        semester: 'ganjil',
        label: `Ganjil ${startYear}`,
        icon: 'fa-regular fa-calendar-check',
        count: ganjilCount
      })
    }
  }

  return pills
})

const selectSemesterPill = (pill) => {
  selectedAcademicYear.value = pill.academicYear
  selectedSemester.value = pill.semester
}

const isPillActive = (pill) => {
  return selectedAcademicYear.value === pill.academicYear && selectedSemester.value === pill.semester
}

const toggleDropdown = (name) => {
  openDropdown.value = openDropdown.value === name ? null : name
}

const closeDropdowns = () => {
  openDropdown.value = null
}

const academicYearOptions = computed(() => {
  const years = new Set([getCurrentAcademicYear()])
  for (const note of allRecords.value) {
    const period = getNoteAcademicPeriod(note.created_at)
    if (period) years.add(period.academicYear)
  }
  return Array.from(years).sort((a, b) => b.localeCompare(a))
})

const counselorOptions = computed(() => {
  const names = new Set(COUNSELORS.map((c) => (typeof c === 'string' ? c : c.name)).filter(Boolean))
  for (const note of allRecords.value) {
    if (note.counselor_name) names.add(note.counselor_name)
  }
  return Array.from(names)
})

const hasCustomFilter = computed(() => {
  return (
    selectedAcademicYear.value !== getCurrentAcademicYear() ||
    selectedSemester.value !== getCurrentSemester() ||
    selectedCounselor.value !== 'ALL'
  )
})

const resetFilters = () => {
  selectedAcademicYear.value = getCurrentAcademicYear()
  selectedSemester.value = getCurrentSemester()
  selectedCounselor.value = 'ALL'
}

const activePeriodLabel = computed(() => {
  if (selectedAcademicYear.value === 'ALL') return 'Semua Periode'
  const { startYear, endYear } = getYearPair(selectedAcademicYear.value)
  if (selectedSemester.value === 'ganjil') return `Ganjil ${startYear} (Jul – Des)`
  if (selectedSemester.value === 'genap') return `Genap ${endYear} (Jan – Jun)`
  return `TA ${selectedAcademicYear.value}`
})

const baseYearAndCounselorNotes = computed(() => {
  return allRecords.value.filter((note) => {
    const period = getNoteAcademicPeriod(note.created_at)
    if (!period) return false
    if (selectedAcademicYear.value !== 'ALL' && period.academicYear !== selectedAcademicYear.value) {
      return false
    }
    if (selectedCounselor.value !== 'ALL' && note.counselor_name !== selectedCounselor.value) {
      return false
    }
    return true
  })
})

const semesterCounts = computed(() => {
  let ganjil = 0
  let genap = 0
  for (const note of baseYearAndCounselorNotes.value) {
    const period = getNoteAcademicPeriod(note.created_at)
    if (period?.semester === 'ganjil') ganjil += 1
    else if (period?.semester === 'genap') genap += 1
  }
  return {
    ALL: baseYearAndCounselorNotes.value.length,
    ganjil,
    genap
  }
})

const filteredNotes = computed(() => {
  return baseYearAndCounselorNotes.value.filter((note) => {
    if (selectedSemester.value === 'ALL') return true
    const period = getNoteAcademicPeriod(note.created_at)
    return period?.semester === selectedSemester.value
  })
})

const getStudentKey = (note) => {
  return note.student_id || `${note.student_name || ''}-${note.student_class || ''}`
}

const getInitials = (name) => {
  const parts = String(name || 'BK').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase()
}

const stats = computed(() => {
  let totalCatatan = 0
  let totalPelanggaran = 0
  const servedStudents = new Set()
  const violatedStudents = new Set()
  const violationByLevel = { ringan: 0, sedang: 0, berat: 0 }

  for (const note of filteredNotes.value) {
    const key = getStudentKey(note)
    if (note.record_type === 'pelanggaran') {
      totalPelanggaran += 1
      violatedStudents.add(key)
      const lvl = note.violation_level
      if (lvl === 'ringan' || lvl === 'sedang' || lvl === 'berat') {
        violationByLevel[lvl] += 1
      }
    } else {
      totalCatatan += 1
      servedStudents.add(key)
    }
  }

  return {
    totalCatatan,
    totalPelanggaran,
    uniqueStudentsServed: servedStudents.size,
    uniqueStudentsViolated: violatedStudents.size,
    violationByLevel
  }
})

const gradeBreakdown = computed(() => {
  const buckets = {
    X: { label: 'Kelas X', catatan: 0, pelanggaran: 0, total: 0 },
    XI: { label: 'Kelas XI', catatan: 0, pelanggaran: 0, total: 0 },
    XII: { label: 'Kelas XII', catatan: 0, pelanggaran: 0, total: 0 },
    LAINNYA: { label: 'Lainnya / Belum Diisi', catatan: 0, pelanggaran: 0, total: 0 }
  }

  for (const note of filteredNotes.value) {
    const cls = (note.student_class || '').trim().toUpperCase()
    let target = 'LAINNYA'
    if (cls.startsWith('XII')) target = 'XII'
    else if (cls.startsWith('XI')) target = 'XI'
    else if (cls.startsWith('X')) target = 'X'

    if (note.record_type === 'pelanggaran') buckets[target].pelanggaran += 1
    else buckets[target].catatan += 1
    buckets[target].total += 1
  }

  return [buckets.X, buckets.XI, buckets.XII, buckets.LAINNYA]
})

const counselorSummary = computed(() => {
  const map = new Map()

  for (const note of filteredNotes.value) {
    const name = note.counselor_name || 'Tidak Diketahui'
    if (!map.has(name)) {
      map.set(name, {
        name,
        catatan: 0,
        pelanggaran: 0,
        total: 0,
        students: new Set()
      })
    }
    const entry = map.get(name)
    if (note.record_type === 'pelanggaran') entry.pelanggaran += 1
    else entry.catatan += 1
    entry.total += 1
    entry.students.add(getStudentKey(note))
  }

  return Array.from(map.values())
    .map((item) => ({
      name: item.name,
      catatan: item.catatan,
      pelanggaran: item.pelanggaran,
      total: item.total,
      uniqueStudents: item.students.size
    }))
    .sort((a, b) => b.total - a.total)
})

const getMonthSlots = () => {
  const allMonths = [
    { index: 6, label: 'Jul' },
    { index: 7, label: 'Agu' },
    { index: 8, label: 'Sep' },
    { index: 9, label: 'Okt' },
    { index: 10, label: 'Nov' },
    { index: 11, label: 'Des' },
    { index: 0, label: 'Jan' },
    { index: 1, label: 'Feb' },
    { index: 2, label: 'Mar' },
    { index: 3, label: 'Apr' },
    { index: 4, label: 'Mei' },
    { index: 5, label: 'Jun' }
  ]

  if (selectedSemester.value === 'ganjil') return allMonths.slice(0, 6)
  if (selectedSemester.value === 'genap') return allMonths.slice(6, 12)
  return allMonths
}

const SERVICE_PALETTE = ['#0284C7', '#7C3AED', '#0EA5E9', '#047857', '#F59E0B', '#0D9488', '#E11D48']

const serviceCategorySummary = computed(() => {
  const validValues = new Set(NOTE_CATEGORIES.map((c) => c.id))
  const counts = new Map(NOTE_CATEGORIES.map((c) => [c.id, 0]))
  let otherCount = 0

  for (const n of filteredNotes.value) {
    if (n.record_type === 'pelanggaran') continue
    const raw = String(n.category || '').trim().toLowerCase()
    if (!raw) {
      counts.set('umum', (counts.get('umum') || 0) + 1)
    } else if (validValues.has(raw)) {
      counts.set(raw, (counts.get(raw) || 0) + 1)
    } else {
      otherCount += 1
    }
  }

  const list = NOTE_CATEGORIES.map((cat, idx) => ({
    value: cat.id,
    label: cat.label,
    color: SERVICE_PALETTE[idx % SERVICE_PALETTE.length],
    count: counts.get(cat.id) || 0
  }))

  if (otherCount > 0) {
    list.push({
      value: 'other',
      label: 'Lainnya',
      color: '#64748B',
      count: otherCount
    })
  }

  return list
})

const violationCategorySummary = computed(() => {
  const groups = [
    { id: 'I', label: 'I. Kepribadian (Perilaku)', color: '#E11D48', count: 0, points: 0 },
    { id: 'II', label: 'II. Kerajinan', color: '#F59E0B', count: 0, points: 0 },
    { id: 'III', label: 'III. Kerapian', color: '#0284C7', count: 0, points: 0 },
    { id: 'OTHER', label: 'Lainnya / Catatan Lama', color: '#64748B', count: 0, points: 0 }
  ]

  for (const n of filteredNotes.value) {
    if (n.record_type !== 'pelanggaran') continue
    const target = groups.find((g) => g.id === n.category_id) || groups[3]
    target.count += 1
    target.points += Number(n.points) || 0
  }

  return groups.filter((g) => g.id !== 'OTHER' || g.count > 0)
})

const totalViolationPoints = computed(() => {
  return violationCategorySummary.value.reduce((sum, g) => sum + g.points, 0)
})

const topViolations = computed(() => {
  const map = new Map()
  for (const n of filteredNotes.value) {
    if (n.record_type !== 'pelanggaran') continue
    const code = n.violation_code || ''
    const label = n.violation_label || n.title || 'Pelanggaran'
    const key = code || label
    if (!map.has(key)) {
      map.set(key, {
        key,
        code,
        label,
        categoryName: n.category_name || 'Tata Tertib Sekolah',
        count: 0,
        totalPoints: 0
      })
    }
    const entry = map.get(key)
    entry.count += 1
    entry.totalPoints += Number(n.points) || 0
  }

  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.totalPoints - a.totalPoints)
    .slice(0, 5)
})

const destroyCharts = () => {
  if (monthlyChartInstance) {
    monthlyChartInstance.destroy()
    monthlyChartInstance = null
  }
  if (categoryChartInstance) {
    categoryChartInstance.destroy()
    categoryChartInstance = null
  }
  if (violationPieInstance) {
    violationPieInstance.destroy()
    violationPieInstance = null
  }
}

const createSliceLabelsPlugin = (id) => ({
  id,
  afterDatasetsDraw(chart) {
    try {
      const { ctx, data } = chart
      const dataset = data.datasets[0]
      const meta = chart.getDatasetMeta(0)
      if (!meta || !meta.data || !dataset) return

      const total = dataset.data.reduce((sum, v) => sum + (Number(v) || 0), 0)
      if (total === 0) return

      ctx.save()
      ctx.font = 'bold 11px Poppins, sans-serif'
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      meta.data.forEach((element, i) => {
        const val = Number(dataset.data[i]) || 0
        const pct = (val / total) * 100
        if (pct >= 5 && element && typeof element.tooltipPosition === 'function') {
          const pos = element.tooltipPosition()
          if (pos && typeof pos.x === 'number' && !isNaN(pos.x)) {
            ctx.save()
            ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
            ctx.shadowBlur = 4
            ctx.fillText(`${pct.toFixed(1)}%`, pos.x, pos.y)
            ctx.restore()
          }
        }
      })
      ctx.restore()
    } catch (e) {
      console.warn(`${id} error:`, e)
    }
  }
})

const renderCharts = () => {
  destroyCharts()
  const isDark = document.documentElement.classList.contains('dark')

  if (monthlyChartCanvas.value) {
    const slots = getMonthSlots()
    const catatanData = slots.map((s) =>
      filteredNotes.value.filter(
        (n) => n.record_type !== 'pelanggaran' && new Date(n.created_at).getMonth() === s.index
      ).length
    )
    const pelanggaranData = slots.map((s) =>
      filteredNotes.value.filter(
        (n) => n.record_type === 'pelanggaran' && new Date(n.created_at).getMonth() === s.index
      ).length
    )

    monthlyChartInstance = new Chart(monthlyChartCanvas.value, {
      type: 'bar',
      data: {
        labels: slots.map((s) => s.label),
        datasets: [
          {
            label: 'Catatan BK',
            data: catatanData,
            backgroundColor: '#047857',
            borderRadius: 8
          },
          {
            label: 'Pelanggaran',
            data: pelanggaranData,
            backgroundColor: '#E11D48',
            borderRadius: 8
          }
        ]
      },
      plugins: [
        {
          id: 'monthlyBarLabelsPlugin',
          afterDatasetsDraw(chart) {
            try {
              const { ctx, data } = chart
              ctx.save()
              ctx.textAlign = 'center'
              ctx.textBaseline = 'bottom'
              ctx.font = 'bold 11px Poppins, sans-serif'
              ctx.fillStyle = isDark ? '#f1f5f9' : '#0f172a'

              data.datasets.forEach((dataset, datasetIndex) => {
                if (!chart.isDatasetVisible(datasetIndex)) return
                const meta = chart.getDatasetMeta(datasetIndex)
                if (!meta || !meta.data) return

                meta.data.forEach((bar, index) => {
                  const val = Number(dataset.data[index]) || 0
                  if (val > 0 && bar && typeof bar.x === 'number' && typeof bar.y === 'number') {
                    ctx.fillText(String(val), bar.x, bar.y - 4)
                  }
                })
              })
              ctx.restore()
            } catch (e) {
              console.warn('monthlyBarLabelsPlugin error:', e)
            }
          }
        }
      ],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: { top: 20 }
        },
        plugins: {
          legend: {
            position: 'top',
            labels: { usePointStyle: true, boxWidth: 8, padding: 16 }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            grace: '18%',
            ticks: { precision: 0, font: { size: 11, family: 'Poppins' } },
            grid: { color: 'rgba(148, 163, 184, 0.15)' }
          },
          x: {
            grid: { display: false }
          }
        }
      }
    })
  }

  const activeServices = serviceCategorySummary.value.filter((c) => c.count > 0)
  if (categoryChartCanvas.value && activeServices.length > 0) {
    categoryChartInstance = new Chart(categoryChartCanvas.value, {
      type: 'doughnut',
      data: {
        labels: activeServices.map((c) => c.label),
        datasets: [
          {
            data: activeServices.map((c) => c.count),
            backgroundColor: activeServices.map((c) => c.color),
            borderWidth: 2,
            borderColor: isDark ? '#0f172a' : '#ffffff',
            hoverOffset: 6
          }
        ]
      },
      plugins: [createSliceLabelsPlugin('categorySliceLabelsPlugin')],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '60%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { usePointStyle: true, boxWidth: 8, padding: 12, font: { size: 11 } }
          }
        }
      }
    })
  }

  if (violationPieCanvas.value && stats.value.totalPelanggaran > 0) {
    const activeViols = violationCategorySummary.value.filter((v) => v.count > 0)
    violationPieInstance = new Chart(violationPieCanvas.value, {
      type: 'pie',
      data: {
        labels: activeViols.map((v) => v.label),
        datasets: [
          {
            data: activeViols.map((v) => v.count),
            backgroundColor: activeViols.map((v) => v.color),
            borderWidth: 2,
            borderColor: isDark ? '#0f172a' : '#ffffff',
            hoverOffset: 6
          }
        ]
      },
      plugins: [createSliceLabelsPlugin('violationSliceLabelsPlugin')],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { usePointStyle: true, boxWidth: 8, padding: 12, font: { size: 11 } }
          }
        }
      }
    })
  }
}

const refreshData = async () => {
  await Promise.all([
    chatStore.fetchAllStudentNotes(),
    violationsStore.fetchAllViolations()
  ])
  await nextTick()
  renderCharts()
}

const getCategoryLabel = (val) => {
  return NOTE_CATEGORIES.find((c) => c.id === val)?.label || val || 'Umum'
}

const formatDateTime = (dateStr) => {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

const exportExcel = () => {
  const wb = XLSX.utils.book_new()
  const counselorLabel = selectedCounselor.value === 'ALL' ? 'Semua Guru BK' : selectedCounselor.value
  const exportedAt = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  })

  // =========================================================================
  // SHEET 1: RINGKASAN BERWARNA & TERSTRUKTUR
  // =========================================================================
  const summaryRows = [
    ['LAPORAN LAYANAN KONSELING & PELANGGARAN SISWA — SMA NEGERI 2 NGAWI', '', '', '', ''],
    [`Periode: ${activePeriodLabel.value} | Guru BK: ${counselorLabel} | Diekspor: ${exportedAt}`, '', '', '', ''],
    [],
    ['RINGKASAN STATISTIK UTAMA', '', '', '', ''],
    ['Indikator', 'Jumlah', 'Keterangan', '', ''],
    ['Total Layanan BK', stats.value.totalCatatan, 'Catatan konseling, bimbingan & kunjungan', '', ''],
    ['Jumlah Siswa Terlayani', stats.value.uniqueStudentsServed, 'Siswa unik penerima layanan BK', '', ''],
    ['Total Kasus Pelanggaran', stats.value.totalPelanggaran, `Total ${totalViolationPoints.value} poin tata tertib`, '', ''],
    ['- Pelanggaran Ringan', stats.value.violationByLevel.ringan, 'Poin < 20', '', ''],
    ['- Pelanggaran Sedang', stats.value.violationByLevel.sedang, 'Poin 20 – 49', '', ''],
    ['- Pelanggaran Berat', stats.value.violationByLevel.berat, 'Poin >= 50', '', ''],
    ['Siswa Tercatat Melanggar', stats.value.uniqueStudentsViolated, 'Siswa unik tercatat pelanggaran', '', ''],
    [],
    ['RINCIAN PER BIDANG LAYANAN BK', '', '', '', ''],
    ['Bidang Layanan', 'Jumlah', 'Grafik Proporsi Layanan BK', '', ''],
    ...serviceCategorySummary.value.map((s) => [
      s.label,
      s.count,
      makeInCellBar(s.count, stats.value.totalCatatan, 16),
      '',
      ''
    ]),
    [],
    ['REKAP PENANGANAN PER GURU BK', '', '', '', ''],
    ['Guru BK', 'Layanan BK', 'Pelanggaran', 'Total Catatan', 'Siswa Ditangani'],
    ...counselorSummary.value.map((r) => [r.name, r.catatan, r.pelanggaran, r.total, r.uniqueStudents])
  ]

  const counselorTotalRowIdx = summaryRows.length
  const totalBk = counselorSummary.value.reduce((a, b) => a + b.catatan, 0)
  const totalViol = counselorSummary.value.reduce((a, b) => a + b.pelanggaran, 0)
  const totalAll = counselorSummary.value.reduce((a, b) => a + b.total, 0)
  const totalStudents = counselorSummary.value.reduce((a, b) => a + b.uniqueStudents, 0)
  summaryRows.push(['TOTAL', totalBk, totalViol, totalAll, totalStudents])

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows)

  const serviceStartRow = 15
  const serviceEndRow = serviceStartRow + serviceCategorySummary.value.length - 1
  const counselorSectionRow = serviceEndRow + 2
  const counselorHeaderRow = counselorSectionRow + 1
  const counselorStartRow = counselorHeaderRow + 1
  const counselorEndRow = counselorTotalRowIdx - 1

  wsSummary['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 4 } },
    { s: { r: 13, c: 0 }, e: { r: 13, c: 4 } },
    { s: { r: 14, c: 2 }, e: { r: 14, c: 4 } },
    { s: { r: counselorSectionRow, c: 0 }, e: { r: counselorSectionRow, c: 4 } }
  ]
  for (let r = 4; r <= 11; r++) {
    wsSummary['!merges'].push({ s: { r, c: 2 }, e: { r, c: 4 } })
  }
  for (let r = serviceStartRow; r <= serviceEndRow; r++) {
    wsSummary['!merges'].push({ s: { r, c: 2 }, e: { r, c: 4 } })
  }

  // Banner & Sub-banner
  styleRange(wsSummary, 0, 0, 0, 4, EXCEL_STYLES.banner('0369A1'))
  styleRange(wsSummary, 1, 0, 1, 4, EXCEL_STYLES.subBanner('E0F2FE', '0369A1'))

  // Section 1: Statistik Utama
  styleRange(wsSummary, 3, 0, 3, 2, EXCEL_STYLES.sectionTitle('0F172A'))
  styleRange(wsSummary, 4, 0, 4, 4, EXCEL_STYLES.tableHeader('0284C7'))
  styleRange(wsSummary, 5, 0, 11, 4, (r, c) => {
    const align = c === 1 ? 'center' : 'left'
    if (r === 5) return EXCEL_STYLES.badge('D1FAE5', '065F46', align)
    if (r === 7) return EXCEL_STYLES.badge('FFE4E6', '9F1239', align)
    if (r === 8) return EXCEL_STYLES.badge('FEF3C7', '92400E', align)
    if (r === 9) return EXCEL_STYLES.badge('FFEDD5', '9A3412', align)
    if (r === 10) return EXCEL_STYLES.badge('FFE4E6', '9F1239', align)
    return EXCEL_STYLES.cell({ zebra: r % 2 === 0, align, bold: c === 1 })
  })

  // Section 2: Bidang Layanan BK + In-Cell Bar Chart
  styleRange(wsSummary, 13, 0, 13, 4, EXCEL_STYLES.sectionTitle('047857'))
  styleRange(wsSummary, 14, 0, 14, 4, EXCEL_STYLES.tableHeader('059669'))
  styleRange(wsSummary, serviceStartRow, 0, serviceEndRow, 4, (r, c) => {
    if (c >= 2) {
      return EXCEL_STYLES.cell({
        zebra: (r - serviceStartRow) % 2 === 1,
        align: 'left',
        bold: true,
        textRgb: '047857'
      })
    }
    return EXCEL_STYLES.cell({
      zebra: (r - serviceStartRow) % 2 === 1,
      align: c === 1 ? 'center' : 'left',
      bold: c === 1
    })
  })

  // Section 3: Rekap Guru BK
  styleRange(wsSummary, counselorSectionRow, 0, counselorSectionRow, 4, EXCEL_STYLES.sectionTitle('0369A1'))
  styleRange(wsSummary, counselorHeaderRow, 0, counselorHeaderRow, 4, EXCEL_STYLES.tableHeader('0284C7'))
  if (counselorEndRow >= counselorStartRow) {
    styleRange(wsSummary, counselorStartRow, 0, counselorEndRow, 4, (r, c) =>
      EXCEL_STYLES.cell({ zebra: (r - counselorStartRow) % 2 === 1, align: c === 0 ? 'left' : 'center', bold: c === 3 })
    )
  }
  styleRange(wsSummary, counselorTotalRowIdx, 0, counselorTotalRowIdx, 4, (r, c) =>
    EXCEL_STYLES.totalRow(c === 0 ? 'left' : 'center')
  )

  wsSummary['!cols'] = [
    { wch: 32 },
    { wch: 15 },
    { wch: 15 },
    { wch: 16 },
    { wch: 18 }
  ]
  wsSummary['!rows'] = [{ hpt: 32 }, { hpt: 22 }]

  // =========================================================================
  // SHEET 2: DETAIL DATA BERWARNA & AUTO-FILTER
  // =========================================================================
  const detailRows = [
    ['DETAIL CATATAN LAYANAN BK & PELANGGARAN SISWA — SMA NEGERI 2 NGAWI', '', '', '', '', '', '', '', '', ''],
    [`Periode: ${activePeriodLabel.value} | Filter Guru BK: ${counselorLabel} | Total Data: ${filteredNotes.value.length}`, '', '', '', '', '', '', '', '', ''],
    [],
    ['No', 'Tanggal', 'Nama Siswa', 'Kelas', 'Jenis', 'Tingkat / Poin', 'Bidang Layanan', 'Judul / Jenis Pelanggaran', 'Guru BK', 'Isi Catatan / Tindak Lanjut'],
    ...filteredNotes.value.map((n, idx) => {
      const isViol = n.record_type === 'pelanggaran'
      const lvl = isViol ? (n.violation_level || 'ringan').toUpperCase() : '-'
      const lvlText = isViol ? `${lvl} (+${Number(n.points) || 0} Poin)` : '-'
      return [
        idx + 1,
        formatDateTime(n.created_at),
        n.student_name || '-',
        n.student_class || '-',
        isViol ? 'Pelanggaran' : 'Catatan BK',
        lvlText,
        isViol ? (n.category_name || 'Tata Tertib') : getCategoryLabel(n.category),
        n.title || '-',
        n.counselor_name || '-',
        n.content || '-'
      ]
    })
  ]

  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows)
  wsDetail['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 9 } }
  ]
  if (filteredNotes.value.length > 0) {
    wsDetail['!autofilter'] = { ref: `A4:J${4 + filteredNotes.value.length}` }
  }

  styleRange(wsDetail, 0, 0, 0, 9, EXCEL_STYLES.banner('0F172A'))
  styleRange(wsDetail, 1, 0, 1, 9, EXCEL_STYLES.subBanner('F1F5F9', '334155'))
  styleRange(wsDetail, 3, 0, 3, 9, EXCEL_STYLES.tableHeader('0369A1'))

  filteredNotes.value.forEach((n, idx) => {
    const r = 4 + idx
    const zebra = idx % 2 === 1
    const isViol = n.record_type === 'pelanggaran'
    const lvl = (n.violation_level || 'ringan').toLowerCase()

    styleCell(wsDetail, r, 0, EXCEL_STYLES.cell({ zebra, align: 'center', bold: true }))
    styleCell(wsDetail, r, 1, EXCEL_STYLES.cell({ zebra, align: 'center' }))
    styleCell(wsDetail, r, 2, EXCEL_STYLES.cell({ zebra, bold: true }))
    styleCell(wsDetail, r, 3, EXCEL_STYLES.cell({ zebra, align: 'center' }))
    styleCell(
      wsDetail,
      r,
      4,
      isViol
        ? EXCEL_STYLES.badge('FFE4E6', '9F1239', 'center')
        : EXCEL_STYLES.badge('D1FAE5', '065F46', 'center')
    )
    styleCell(
      wsDetail,
      r,
      5,
      !isViol
        ? EXCEL_STYLES.cell({ zebra, align: 'center', textRgb: '94A3B8' })
        : lvl === 'berat'
          ? EXCEL_STYLES.badge('FFE4E6', '9F1239', 'center')
          : lvl === 'sedang'
            ? EXCEL_STYLES.badge('FFEDD5', '9A3412', 'center')
            : EXCEL_STYLES.badge('FEF3C7', '92400E', 'center')
    )
    styleCell(
      wsDetail,
      r,
      6,
      isViol
        ? EXCEL_STYLES.cell({ zebra, align: 'center' })
        : EXCEL_STYLES.badge('E0F2FE', '0369A1', 'center')
    )
    styleCell(wsDetail, r, 7, EXCEL_STYLES.cell({ zebra, bold: true }))
    styleCell(wsDetail, r, 8, EXCEL_STYLES.cell({ zebra }))
    styleCell(wsDetail, r, 9, EXCEL_STYLES.cell({ zebra }))
  })

  wsDetail['!cols'] = [
    { wch: 6 },   // No
    { wch: 18 },  // Tanggal
    { wch: 28 },  // Nama Siswa
    { wch: 11 },  // Kelas
    { wch: 14 },  // Jenis
    { wch: 20 },  // Tingkat / Poin
    { wch: 20 },  // Bidang Layanan
    { wch: 36 },  // Judul
    { wch: 24 },  // Guru BK
    { wch: 46 }   // Isi Catatan
  ]
  wsDetail['!rows'] = [{ hpt: 32 }, { hpt: 22 }, { hpt: 10 }, { hpt: 26 }]

  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan')
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail Data')

  const safePeriod = activePeriodLabel.value.replace(/[^a-zA-Z0-9_-]+/g, '_')
  XLSX.writeFile(wb, `Laporan_Layanan_BK_${safePeriod}.xlsx`)
}

const escapeHtml = (str) => {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const printReport = () => {
  const w = window.open('', '_blank', 'width=1024,height=760')
  if (!w) return

  const monthlyChartImg = monthlyChartCanvas.value ? monthlyChartCanvas.value.toDataURL('image/png') : ''
  const categoryChartImg = categoryChartCanvas.value && stats.value.totalCatatan > 0
    ? categoryChartCanvas.value.toDataURL('image/png')
    : ''
  const violationChartImg = violationPieCanvas.value && stats.value.totalPelanggaran > 0
    ? violationPieCanvas.value.toDataURL('image/png')
    : ''

  const counselorRowsHtml = counselorSummary.value
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.name)}</td>
        <td style="text-align:center;">${r.catatan}</td>
        <td style="text-align:center;">${r.pelanggaran}</td>
        <td style="text-align:center;font-weight:bold;">${r.total}</td>
        <td style="text-align:center;">${r.uniqueStudents}</td>
      </tr>`
    )
    .join('')

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Layanan BK - ${escapeHtml(activePeriodLabel.value)}</title>
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: Arial, sans-serif; color: #0f172a; padding: 28px; line-height: 1.45; }
    .banner { background: #0369a1; color: #ffffff; padding: 16px 20px; border-radius: 10px; margin-bottom: 14px; }
    .banner h1 { font-size: 19px; margin: 0 0 4px; }
    .meta { font-size: 12px; color: #e0f2fe; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #f8fafc; }
    .card-bk { border-color: #a7f3d0; background: #ecfdf5; }
    .card-viol { border-color: #fecdd3; background: #fff1f2; }
    .card-label { font-size: 11px; color: #475569; margin-bottom: 6px; font-weight: bold; }
    .card-val { font-size: 22px; font-weight: bold; }
    .sub { font-size: 11px; color: #64748b; margin-top: 4px; }
    .charts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 22px; }
    .chart-box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #ffffff; page-break-inside: avoid; }
    .chart-box.full { grid-column: 1 / -1; }
    .chart-title { font-size: 13px; font-weight: bold; color: #0369a1; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
    .chart-img { width: 100%; max-height: 240px; object-fit: contain; display: block; margin: 0 auto; }
    h2 { font-size: 15px; margin: 18px 0 8px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #0369a1; color: #ffffff; font-weight: bold; }
    tr:nth-child(even) td { background: #f8fafc; }
    .footer { margin-top: 32px; display: flex; justify-content: flex-end; font-size: 12px; }
    .sign { text-align: center; width: 220px; }
    .sign-line { margin-top: 64px; border-top: 1px solid #0f172a; padding-top: 4px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="banner">
    <h1>Laporan Rekapitulasi Layanan Bimbingan &amp; Konseling — SMA Negeri 2 Ngawi</h1>
    <div class="meta">
      Periode: <strong>${escapeHtml(activePeriodLabel.value)}</strong> &nbsp;|&nbsp;
      Guru BK: <strong>${escapeHtml(selectedCounselor.value === 'ALL' ? 'Semua Guru BK' : selectedCounselor.value)}</strong> &nbsp;|&nbsp;
      Dicetak: ${escapeHtml(new Date().toLocaleDateString('id-ID'))}
    </div>
  </div>

  <div class="grid">
    <div class="card card-bk">
      <div class="card-label">Total Layanan BK</div>
      <div class="card-val" style="color:#047857;">${stats.value.totalCatatan}</div>
    </div>
    <div class="card">
      <div class="card-label">Jumlah Siswa Terlayani</div>
      <div class="card-val" style="color:#0369a1;">${stats.value.uniqueStudentsServed}</div>
    </div>
    <div class="card card-viol">
      <div class="card-label">Total Kasus Pelanggaran</div>
      <div class="card-val" style="color:#be123c;">${stats.value.totalPelanggaran}</div>
      <div class="sub">Ringan: ${stats.value.violationByLevel.ringan} | Sedang: ${stats.value.violationByLevel.sedang} | Berat: ${stats.value.violationByLevel.berat}</div>
    </div>
    <div class="card">
      <div class="card-label">Siswa Tercatat Melanggar</div>
      <div class="card-val">${stats.value.uniqueStudentsViolated}</div>
    </div>
  </div>

  <div class="charts-grid">
    ${monthlyChartImg ? `
      <div class="chart-box full">
        <div class="chart-title">Tren Bulanan Layanan &amp; Pelanggaran</div>
        <img class="chart-img" src="${monthlyChartImg}" alt="Grafik Tren Bulanan" />
      </div>
    ` : ''}
    ${categoryChartImg ? `
      <div class="chart-box">
        <div class="chart-title">Rincian Layanan BK Terlaksana</div>
        <img class="chart-img" src="${categoryChartImg}" alt="Grafik Layanan BK" />
      </div>
    ` : ''}
    ${violationChartImg ? `
      <div class="chart-box">
        <div class="chart-title">Statistik Pelanggaran per Bidang</div>
        <img class="chart-img" src="${violationChartImg}" alt="Grafik Pelanggaran" />
      </div>
    ` : ''}
  </div>

  <h2 style="font-size:15px;margin:0 0 8px;">Rekap Aktivitas per Guru BK</h2>
  <table>
    <thead>
      <tr>
        <th>Guru BK</th>
        <th style="text-align:center;">Layanan BK</th>
        <th style="text-align:center;">Pelanggaran</th>
        <th style="text-align:center;">Total Catatan</th>
        <th style="text-align:center;">Siswa Ditangani</th>
      </tr>
    </thead>
    <tbody>
      ${counselorRowsHtml || '<tr><td colspan="5" style="text-align:center;">Tidak ada data</td></tr>'}
    </tbody>
  </table>

  <div class="footer">
    <div class="sign">
      <div>Koordinator / Guru BK</div>
      <div class="sign-line">${escapeHtml(authStore.userName || 'Admin BK')}</div>
    </div>
  </div>

  <script>
    window.onload = function() { window.print(); };
  <\/script>
</body>
</html>`

  w.document.open()
  w.document.write(html)
  w.document.close()
}

watch([filteredNotes, selectedSemester], async () => {
  await nextTick()
  renderCharts()
})

onMounted(async () => {
  window.addEventListener('click', closeDropdowns)
  if (authStore.userRole === 'admin') {
    await refreshData()
  }
})

onUnmounted(() => {
  window.removeEventListener('click', closeDropdowns)
  destroyCharts()
})
</script>
