<template>
  <div class="h-screen h-[100dvh] flex flex-col bg-[#F8FAFC] dark:bg-slate-950 font-sans overflow-hidden">
    <PublicNavbar />
    <Toast ref="toast" />
    <ConfirmModal ref="confirmModal" />

    <AdminOnlyGuard v-if="authStore.userRole !== 'admin'" />

    <div v-else class="flex-1 w-full bg-white dark:bg-slate-900 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden min-h-0">
      <!-- PANEL KIRI: DAFTAR SISWA DENGAN REKAM PELANGGARAN -->
      <aside
        class="flex-1 lg:flex-initial border-r border-slate-200 dark:border-slate-800 flex flex-col bg-white dark:bg-slate-900 h-full min-h-0 lg:col-span-4 xl:col-span-4 2xl:col-span-3"
        :class="mobileView === 'list' ? 'flex' : 'hidden lg:flex'"
      >
        <!-- Header Kiri -->
        <div class="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0 bg-rose-50/30 dark:bg-slate-900">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 flex items-center justify-center text-base font-bold shrink-0">
                <i class="fa-solid fa-triangle-exclamation"></i>
              </div>
              <div class="min-w-0">
                <h1 class="font-display font-extrabold text-sm sm:text-base xl:text-lg text-slate-900 dark:text-white leading-tight">
                  Catatan Pelanggaran
                </h1>
                <p class="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                  {{ studentsWithViolations.length }} Siswa Tercatat
                </p>
              </div>
            </div>

            <div class="flex items-center gap-1.5 shrink-0">
              <router-link
                to="/admin/layanan-bk#rekap-pelanggaran-kelas"
                title="Buka Rekap Pelanggaran per Kelas"
                class="px-2.5 py-2 rounded-xl bg-white hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-xs xl:text-sm shadow-2xs transition-all inline-flex items-center gap-1.5 shrink-0"
              >
                <i class="fa-solid fa-file-lines text-xs text-rose-600 dark:text-rose-400"></i>
                <span class="hidden sm:inline">Rekap</span>
              </router-link>

              <button
                type="button"
                @click="openNewViolationForm()"
                class="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs xl:text-sm shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0 active:scale-95"
              >
                <i class="fa-solid fa-plus text-xs"></i>
                <span>Catat</span>
              </button>
            </div>
          </div>

          <!-- Search -->
          <div class="relative">
            <i class="fa-solid fa-magnifying-glass text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 text-sm"></i>
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Cari siswa pelanggar..."
              class="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500 transition-all shadow-2xs"
            />
          </div>

          <!-- Filter Kelas -->
          <div class="flex items-center flex-wrap gap-1.5 text-xs font-semibold pt-0.5">
            <button
              v-for="grade in availableGradeFilters"
              :key="grade"
              type="button"
              @click="selectedGradeFilter = grade"
              class="px-2.5 xl:px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap text-xs"
              :class="selectedGradeFilter === grade
                ? 'bg-rose-600 text-white font-bold shadow-2xs'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'"
            >
              {{ grade === 'ALL' ? 'Semua' : `Kelas ${grade}` }}
            </button>
          </div>

          <!-- Filter Bidang Pelanggaran -->
          <div class="flex items-center flex-wrap gap-1.5 text-xs font-semibold">
            <button
              v-for="cat in [{ id: 'ALL', label: 'Semua Bidang' }, { id: 'I', label: 'Kepribadian' }, { id: 'II', label: 'Kerajinan' }, { id: 'III', label: 'Kerapian' }]"
              :key="cat.id"
              type="button"
              @click="selectedCategoryFilter = cat.id"
              class="px-2.5 py-1 rounded-lg transition-all cursor-pointer text-[11px]"
              :class="selectedCategoryFilter === cat.id
                ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 font-bold'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200/70'"
            >
              {{ cat.label }}
            </button>
          </div>
        </div>

        <!-- Warning jika tabel belum dibuat di Supabase -->
        <div v-if="violationsStore.loadError" class="m-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          <strong>Info Database:</strong> {{ violationsStore.loadError }}. Pastikan SQL migrasi `student_violations` sudah dijalankan di Supabase.
        </div>

        <!-- Daftar Siswa -->
        <div class="flex-1 overflow-y-auto min-h-0 divide-y divide-slate-100 dark:divide-slate-800/60">
          <div v-if="violationsStore.isLoading && violationsStore.allViolations.length === 0" class="p-6 text-center text-sm text-slate-400">
            <i class="fa-solid fa-spinner fa-spin mr-2"></i>Memuat data pelanggaran...
          </div>

          <div v-else-if="filteredStudents.length === 0" class="p-8 text-center space-y-2">
            <div class="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 flex items-center justify-center mx-auto text-xl">
              <i class="fa-solid fa-clipboard-check"></i>
            </div>
            <p class="text-sm font-bold text-slate-700 dark:text-slate-200">Belum ada pelanggaran tercatat</p>
            <p class="text-xs text-slate-500 dark:text-slate-400">Klik tombol <strong>+ Catat</strong> untuk mencatat pelanggaran siswa aktif.</p>
          </div>

          <button
            v-for="student in filteredStudents"
            :key="student.id"
            type="button"
            @click="selectStudent(student)"
            class="w-full p-3.5 sm:px-4 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            :class="selectedStudent?.id === student.id
              ? 'bg-rose-50/80 dark:bg-rose-950/30 border-l-4 border-l-rose-600'
              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'"
          >
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <div class="w-10 h-10 rounded-full bg-rose-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {{ getInitials(student.nama) }}
              </div>
              <div class="min-w-0 flex-1">
                <p class="font-display text-sm font-bold text-slate-900 dark:text-white truncate">{{ student.nama }}</p>
                <p class="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                  {{ student.kelas || '-' }} &bull; {{ student.count }} kasus
                </p>
              </div>
            </div>
            <span
              class="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold shrink-0 border tabular-nums"
              :class="getPointSeverityMeta(student.totalPoints).badge"
            >
              {{ student.totalPoints }} Poin
            </span>
          </button>
        </div>
      </aside>

      <!-- PANEL KANAN: FORM INPUT PELANGGARAN ATAU RIWAYAT SISWA -->
      <section
        class="flex-1 flex flex-col bg-[#F8FAFC] dark:bg-slate-950 h-full min-h-0 lg:col-span-8 xl:col-span-8 2xl:col-span-9"
        :class="mobileView === 'list' ? 'hidden lg:flex' : 'flex'"
      >
        <!-- MODE 1: FORM INPUT / EDIT PELANGGARAN -->
        <div v-if="isEditorOpen" class="flex-1 flex flex-col h-full min-h-0">
          <!-- Header Form (stack rapi di mobile, sejajar di desktop) -->
          <div class="px-4 sm:px-7 py-3.5 sm:py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                @click="closeEditor"
                class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                title="Kembali ke riwayat siswa"
              >
                <i class="fa-solid fa-arrow-left text-base"></i>
              </button>
              <div class="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 flex items-center justify-center shrink-0 text-sm sm:text-base">
                <i class="fa-solid fa-triangle-exclamation"></i>
              </div>
              <div class="min-w-0 flex-1">
                <h2 class="font-bold text-base sm:text-xl text-slate-900 dark:text-white leading-snug truncate">
                  {{ editingViolationId ? 'Edit Catatan Pelanggaran' : 'Catat Pelanggaran Siswa' }}
                </h2>
                <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  Pilih siswa aktif, jenis pelanggaran beserta poin, foto bukti, dan tindak lanjut Guru BK.
                </p>
              </div>
            </div>

            <div class="flex items-center justify-end gap-2.5 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                @click="closeEditor"
                class="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-center"
              >
                Batal
              </button>
              <button
                type="button"
                @click="handleSubmit"
                :disabled="isSubmitting"
                class="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <i v-if="isSubmitting" class="fa-solid fa-spinner fa-spin text-sm"></i>
                <i v-else class="fa-solid fa-floppy-disk text-sm"></i>
                <span>{{ editingViolationId ? 'Simpan Perubahan' : 'Simpan Pelanggaran' }}</span>
              </button>
            </div>
          </div>

          <!-- Isi Form (Scrollable, penuh selebar panel kanan) -->
          <div class="flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6 min-h-0">
            <div class="w-full grid grid-cols-1 xl:grid-cols-12 gap-5 lg:gap-6">
              <!-- Kolom Kiri (5 cols): Siswa Aktif, Tanggal, Guru BK, Foto -->
              <div class="xl:col-span-5 space-y-5">
                <!-- 1. Pilih Siswa Aktif -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3.5 shadow-2xs">
                  <label class="block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    1. Pilih Siswa Aktif <span class="text-rose-500">*</span>
                  </label>

                  <div v-if="formSelectedStudent" class="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-base font-bold text-slate-900 dark:text-white truncate">{{ formSelectedStudent.nama }}</p>
                      <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                        {{ formSelectedStudent.kelas || 'Kelas -' }}
                        <span v-if="formSelectedStudent.nisn"> &bull; NISN: {{ formSelectedStudent.nisn }}</span>
                      </p>
                    </div>
                    <button
                      v-if="!editingViolationId"
                      type="button"
                      @click="form.student_id = ''"
                      class="text-sm font-bold text-rose-600 hover:underline shrink-0 cursor-pointer"
                    >
                      Ganti
                    </button>
                  </div>

                  <div v-else class="space-y-2.5">
                    <div class="relative">
                      <i class="fa-solid fa-magnifying-glass text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 text-sm"></i>
                      <input
                        v-model="studentSearchQuery"
                        type="search"
                        placeholder="Ketik nama, kelas, atau NISN siswa..."
                        class="w-full pl-10 pr-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                    <div class="max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                      <div v-if="isLoadingStudents" class="p-4 text-center text-sm text-slate-400">
                        Memuat daftar siswa aktif...
                      </div>
                      <div v-else-if="filteredActiveStudents.length === 0" class="p-4 text-center text-sm text-slate-400">
                        Siswa aktif tidak ditemukan.
                      </div>
                      <button
                        v-for="s in filteredActiveStudents.slice(0, 40)"
                        :key="s.id"
                        type="button"
                        @click="form.student_id = s.id; studentSearchQuery = ''"
                        class="w-full px-4 py-3 text-left hover:bg-rose-50/60 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div class="min-w-0">
                          <p class="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 truncate">{{ s.nama }}</p>
                          <p class="text-xs text-slate-500 dark:text-slate-400">{{ s.kelas || '-' }} &bull; NISN {{ s.nisn || '-' }}</p>
                        </div>
                        <i class="fa-solid fa-chevron-right text-xs text-slate-400"></i>
                      </button>
                    </div>
                  </div>
                </div>

                <!-- 2. Tanggal & Guru BK -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-2xs">
                  <div>
                    <label class="block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-2">
                      Tanggal Kejadian
                    </label>
                    <input
                      v-model="form.violation_date"
                      type="date"
                      class="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>

                  <div>
                    <label class="block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-2">
                      Guru BK Pencatat
                    </label>
                    <AppSelect
                      v-model="form.counselor_name"
                      :options="COUNSELORS"
                      placeholder="Pilih Guru BK"
                    />
                  </div>
                </div>

                <!-- 3. Upload Foto Bukti & Surat Pernyataan -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-2xs">
                  <label class="block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Lampiran Foto (Opsional)
                  </label>

                  <!-- Foto Bukti Pelanggaran -->
                  <div class="space-y-2.5">
                    <p class="text-sm font-semibold text-slate-700 dark:text-slate-300">Foto Bukti / Dokumentasi</p>
                    <div v-if="form.photo_evidence_url" class="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 group">
                      <img
                        :src="getOptimizedImageUrl(form.photo_evidence_url, 600)"
                        alt="Foto Bukti"
                        class="w-full h-44 object-cover cursor-pointer"
                        @click="lightboxUrl = form.photo_evidence_url"
                      />
                      <button
                        type="button"
                        @click="confirmRemovePhoto('evidence')"
                        class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-rose-600 text-white text-sm flex items-center justify-center shadow cursor-pointer"
                        title="Hapus foto bukti"
                      >
                        <i class="fa-solid fa-xmark"></i>
                      </button>
                    </div>
                    <button
                      v-else
                      type="button"
                      @click="openUploadPicker('evidence')"
                      :disabled="isUploadingEvidence"
                      class="w-full flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-rose-400 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 text-sm font-semibold text-slate-600 dark:text-slate-300 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <i v-if="isUploadingEvidence" class="fa-solid fa-spinner fa-spin text-rose-600"></i>
                      <i v-else class="fa-solid fa-cloud-arrow-up text-rose-600"></i>
                      <span>{{ isUploadingEvidence ? 'Mengunggah...' : 'Upload Foto Bukti' }}</span>
                    </button>
                  </div>

                  <!-- Foto Surat Pernyataan -->
                  <div class="space-y-2.5">
                    <p class="text-sm font-semibold text-slate-700 dark:text-slate-300">Foto Surat Pernyataan (jika ada)</p>
                    <div v-if="form.photo_statement_url" class="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 group">
                      <img
                        :src="getOptimizedImageUrl(form.photo_statement_url, 600)"
                        alt="Surat Pernyataan"
                        class="w-full h-44 object-cover cursor-pointer"
                        @click="lightboxUrl = form.photo_statement_url"
                      />
                      <button
                        type="button"
                        @click="confirmRemovePhoto('statement')"
                        class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-rose-600 text-white text-sm flex items-center justify-center shadow cursor-pointer"
                        title="Hapus foto surat pernyataan"
                      >
                        <i class="fa-solid fa-xmark"></i>
                      </button>
                    </div>
                    <button
                      v-else
                      type="button"
                      @click="openUploadPicker('statement')"
                      :disabled="isUploadingStatement"
                      class="w-full flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-rose-400 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 text-sm font-semibold text-slate-600 dark:text-slate-300 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <i v-if="isUploadingStatement" class="fa-solid fa-spinner fa-spin text-rose-600"></i>
                      <i v-else class="fa-solid fa-cloud-arrow-up text-rose-600"></i>
                      <span>{{ isUploadingStatement ? 'Mengunggah...' : 'Upload Foto Surat Pernyataan' }}</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Kolom Kanan (7 cols): Pilih Jenis Pelanggaran + Tindak Lanjut -->
              <div class="xl:col-span-7 space-y-5">
                <!-- 4. Jenis Pelanggaran (Dari Tabel Poin Sekolah) -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-2xs">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <label class="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      2. Jenis Pelanggaran <span class="text-rose-500">*</span>
                    </label>
                    <span
                      v-if="selectedCatalogItems.length"
                      class="px-3.5 py-1 rounded-full text-xs sm:text-sm font-extrabold border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                    >
                      {{ selectedCatalogItems.length }} dipilih &bull; +{{ selectedTotalPoints }} Poin
                    </span>
                  </div>
                  <p class="text-xs text-slate-500 dark:text-slate-400 -mt-2">
                    Satu kejadian bisa memuat beberapa jenis pelanggaran (misal bolos sekaligus merokok). Semuanya dicatat dalam satu kasus.
                  </p>

                  <!-- Pelanggaran Terpilih -->
                  <div v-if="selectedCatalogItems.length" class="space-y-2">
                    <div
                      v-for="sel in selectedCatalogItems"
                      :key="sel.code"
                      class="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-start justify-between gap-3"
                    >
                      <div class="min-w-0">
                        <p class="text-xs font-bold text-rose-700 dark:text-rose-300">
                          {{ sel.categoryId }}. {{ sel.categoryName }} &bull; {{ sel.subcategoryName }}
                        </p>
                        <p class="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-0.5">
                          {{ sel.code }} — {{ sel.label }}
                        </p>
                      </div>
                      <div class="flex items-center gap-2 shrink-0">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold border" :class="getPointSeverityMeta(sel.points).badge">+{{ sel.points }}</span>
                        <button
                          type="button"
                          @click="toggleViolationCode(sel.code)"
                          class="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/40 flex items-center justify-center cursor-pointer"
                          title="Hapus dari pilihan"
                        >
                          <i class="fa-solid fa-xmark text-xs"></i>
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- Pemilih Jenis Pelanggaran -->
                  <div class="space-y-3.5">
                    <div class="flex flex-wrap items-center gap-2">
                      <button
                        v-for="cat in [{ id: 'ALL', name: 'Semua' }, ...VIOLATION_CATEGORIES]"
                        :key="cat.id"
                        type="button"
                        @click="catalogCategoryTab = cat.id"
                        class="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                        :class="catalogCategoryTab === cat.id
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'"
                      >
                        {{ cat.id === 'ALL' ? 'Semua Kategori' : `${cat.id}. ${cat.name}` }}
                      </button>
                    </div>

                    <div class="relative">
                      <i class="fa-solid fa-magnifying-glass text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 text-sm"></i>
                      <input
                        v-model="catalogSearchQuery"
                        type="search"
                        placeholder="Cari jenis pelanggaran (misal: terlambat, rokok, HP, bolos, seragam)..."
                        class="w-full pl-10 pr-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div class="max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                      <div v-if="filteredCatalogItems.length === 0" class="p-6 text-center text-sm text-slate-400">
                        Jenis pelanggaran tidak ditemukan.
                      </div>
                      <button
                        v-for="item in filteredCatalogItems"
                        :key="item.code"
                        type="button"
                        @click="toggleViolationCode(item.code)"
                        class="w-full px-4 py-3 text-left hover:bg-rose-50/60 dark:hover:bg-slate-800 flex items-center justify-between gap-3 cursor-pointer"
                        :class="form.violation_codes.includes(item.code) ? 'bg-rose-50/80 dark:bg-rose-950/30' : ''"
                      >
                        <span
                          class="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 text-[10px]"
                          :class="form.violation_codes.includes(item.code) ? 'bg-rose-600 border-rose-600 text-white' : 'border-slate-300 dark:border-slate-600 text-transparent'"
                        >
                          <i class="fa-solid fa-check"></i>
                        </span>
                        <div class="min-w-0 flex-1">
                          <p class="text-xs font-semibold text-slate-400">
                            {{ item.categoryId }}. {{ item.categoryName }} &bull; {{ item.subcategoryName }}
                          </p>
                          <p class="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                            <span class="font-mono text-rose-600 dark:text-rose-400 mr-1.5">{{ item.code }}</span>
                            {{ item.label }}
                          </p>
                        </div>
                        <span
                          class="px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold shrink-0 border"
                          :class="getPointSeverityMeta(item.points).badge"
                        >
                          +{{ item.points }}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <!-- 5. Tindak Lanjut Guru BK -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3.5 shadow-2xs">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <label class="block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 pt-1">
                      3. Tindak Lanjut Guru BK <span class="text-rose-500">*</span>
                    </label>
                    <VoiceInputButton
                      accent="rose"
                      @transcript="t => appendVoiceToField('follow_up', t)"
                      @error="msg => toast?.show(msg, 'error')"
                    />
                  </div>

                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="preset in FOLLOW_UP_PRESETS"
                      :key="preset"
                      type="button"
                      @click="applyFollowUpPreset(preset)"
                      class="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 cursor-pointer"
                    >
                      + {{ preset }}
                    </button>
                  </div>

                  <textarea
                    v-model="form.follow_up"
                    rows="3"
                    placeholder="Tuliskan atau dikte dengan suara tindak lanjut yang dilakukan (misal: Pembinaan lisan, pemanggilan orang tua tanggal ..., membuat surat pernyataan)..."
                    class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  ></textarea>

                  <div class="space-y-1.5">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                      <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400 pt-1">
                        Kronologi / Keterangan Tambahan (Opsional)
                      </label>
                      <VoiceInputButton
                        accent="sky"
                        @transcript="t => appendVoiceToField('description', t)"
                        @error="msg => toast?.show(msg, 'error')"
                      />
                    </div>
                    <textarea
                      v-model="form.description"
                      rows="2"
                      placeholder="Catatan atau dikte kronologi singkat kejadian..."
                      class="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    ></textarea>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- MODE 2: EMPTY STATE (BELUM PILIH SISWA) -->
        <div v-else-if="!selectedStudent" class="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <div class="w-16 h-16 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center text-2xl mb-4 shadow-sm">
            <i class="fa-solid fa-triangle-exclamation"></i>
          </div>
          <h2 class="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
            Catatan Pelanggaran Siswa
          </h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
            Pilih siswa di sebelah kiri untuk melihat riwayat pelanggaran dan akumulasi poinnya, atau klik tombol di bawah untuk mencatat pelanggaran baru.
          </p>
          <button
            type="button"
            @click="openNewViolationForm()"
            class="mt-5 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <i class="fa-solid fa-plus"></i>
            <span>Catat Pelanggaran Siswa</span>
          </button>
        </div>

        <!-- MODE 3: RIWAYAT PELANGGARAN SISWA TERPILIH -->
        <div v-else class="flex-1 flex flex-col h-full min-h-0">
          <!-- Header Detail Siswa (Responsif 375px / 768px / 1024px) -->
          <div class="px-4 sm:px-6 py-3.5 sm:py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div class="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  @click="mobileView = 'list'"
                  class="w-9 h-9 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 flex items-center justify-center lg:hidden shrink-0 cursor-pointer"
                >
                  <i class="fa-solid fa-arrow-left text-sm"></i>
                </button>

                <div class="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-rose-600 text-white flex items-center justify-center font-bold text-sm sm:text-base shrink-0">
                  {{ getInitials(selectedStudent.nama) }}
                </div>

                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 flex-wrap">
                    <h2 class="font-display font-extrabold text-base sm:text-lg lg:text-xl text-slate-900 dark:text-white leading-tight break-words">
                      {{ selectedStudent.nama }}
                    </h2>
                    <span
                      v-if="selectedStudent.kelas"
                      class="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {{ selectedStudent.kelas }}
                    </span>
                    <span
                      class="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-md border tabular-nums"
                      :class="getPointSeverityMeta(selectedStudent.totalPoints).badge"
                    >
                      Total: {{ selectedStudent.totalPoints }} Poin
                    </span>
                  </div>
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    <span v-if="selectedStudent.nisn">NISN: {{ selectedStudent.nisn }}</span>
                    <span v-if="selectedStudent.nisn && selectedStudent.nis" class="text-slate-300">&bull;</span>
                    <span v-if="selectedStudent.nis">NIS: {{ selectedStudent.nis }}</span>
                    <span class="text-slate-300">&bull;</span>
                    <span class="font-bold text-rose-600 dark:text-rose-400">{{ selectedStudentViolations.length }} Kasus Pelanggaran</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2 shrink-0 flex-wrap justify-end w-full md:w-auto pt-1 md:pt-0 border-t border-slate-100 dark:border-slate-800 md:border-0">
                <button
                  type="button"
                  @click="openNewViolationForm(selectedStudent)"
                  class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm shadow-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <i class="fa-solid fa-plus text-xs"></i>
                  <span>Tambah Pelanggaran</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Timeline Pelanggaran -->
          <div class="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-4 min-h-0">
            <div
              v-for="item in selectedStudentViolations"
              :key="item.id"
              class="bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="space-y-1 min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold border tabular-nums" :class="getPointSeverityMeta(item.points).badge">
                      Total +{{ item.points }} Poin ({{ getPointSeverityMeta(item.points).label }})
                    </span>
                    <span v-if="getViolationItems(item).length > 1" class="px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
                      {{ getViolationItems(item).length }} Jenis Pelanggaran
                    </span>
                  </div>
                  <ul class="space-y-1.5 pt-0.5">
                    <li v-for="vi in getViolationItems(item)" :key="vi.code" class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-mono text-[10px] text-slate-400">{{ vi.category_id }}. {{ vi.category_name }} &bull; {{ vi.subcategory_name }}</p>
                        <h3 class="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                          <span class="font-mono text-rose-600 dark:text-rose-400 mr-1.5">{{ vi.code }}</span>{{ vi.label }}
                        </h3>
                      </div>
                      <span class="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border tabular-nums shrink-0" :class="getPointSeverityMeta(vi.points).badge">+{{ vi.points }}</span>
                    </li>
                  </ul>
                  <p class="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <i class="fa-regular fa-calendar mr-1"></i>{{ formatDate(item.violation_date || item.created_at) }}
                    &nbsp;&bull;&nbsp;
                    <i class="fa-solid fa-user-tie mr-1"></i>{{ item.counselor_name }}
                  </p>
                </div>

                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    @click="openEditViolationForm(item)"
                    class="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                    title="Edit"
                  >
                    <i class="fa-solid fa-pen text-xs"></i>
                  </button>
                  <button
                    type="button"
                    @click="handleDelete(item)"
                    class="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                    title="Hapus"
                  >
                    <i class="fa-solid fa-trash text-xs"></i>
                  </button>
                </div>
              </div>

              <!-- Tindak Lanjut Box -->
              <div class="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60">
                <p class="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 mb-0.5">
                  Tindak Lanjut Guru BK
                </p>
                <p class="text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line">
                  {{ item.follow_up }}
                </p>
              </div>

              <!-- Kronologi Tambahan -->
              <p v-if="item.description" class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
                <strong class="text-slate-700 dark:text-slate-200">Kronologi:</strong> {{ item.description }}
              </p>

              <!-- Foto Bukti & Surat Pernyataan -->
              <div v-if="item.photo_evidence_url || item.photo_statement_url" class="flex flex-wrap gap-3 pt-1">
                <button
                  v-if="item.photo_evidence_url"
                  type="button"
                  @click="lightboxUrl = item.photo_evidence_url"
                  class="group relative w-28 h-24 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <img :src="getOptimizedImageUrl(item.photo_evidence_url, 300)" alt="Bukti" class="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  <span class="absolute bottom-1 left-1 right-1 text-[10px] font-bold bg-slate-900/75 text-white px-1.5 py-0.5 rounded text-center">Bukti</span>
                </button>
                <button
                  v-if="item.photo_statement_url"
                  type="button"
                  @click="lightboxUrl = item.photo_statement_url"
                  class="group relative w-28 h-24 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <img :src="getOptimizedImageUrl(item.photo_statement_url, 300)" alt="Surat Pernyataan" class="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  <span class="absolute bottom-1 left-1 right-1 text-[10px] font-bold bg-slate-900/75 text-white px-1.5 py-0.5 rounded text-center">Surat Pernyataan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Pilihan Sumber Upload Foto (Kamera HP / Galeri) -->
    <div
      v-if="uploadPickerTarget"
      @click.self="uploadPickerTarget = ''"
      class="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
    >
      <div class="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900 dark:text-white">
            {{ uploadPickerTarget === 'evidence' ? 'Unggah Foto Bukti' : 'Unggah Foto Surat Pernyataan' }}
          </h3>
          <button
            type="button"
            @click="uploadPickerTarget = ''"
            class="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div class="space-y-2.5">
          <label class="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 text-sm font-bold text-rose-700 dark:text-rose-300 cursor-pointer transition-colors">
            <div class="w-9 h-9 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
              <i class="fa-solid fa-camera"></i>
            </div>
            <div>
              <div>Ambil Foto (Kamera HP)</div>
              <div class="text-xs font-normal text-rose-600/80 dark:text-rose-300/80">Buka kamera langsung untuk memotret</div>
            </div>
            <input type="file" accept="image/*" capture="environment" class="hidden" @change="onPickerFileSelected" />
          </label>
          <label class="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors">
            <div class="w-9 h-9 rounded-lg bg-slate-700 dark:bg-slate-600 text-white flex items-center justify-center shrink-0">
              <i class="fa-regular fa-images"></i>
            </div>
            <div>
              <div>Pilih dari Galeri / File</div>
              <div class="text-xs font-normal text-slate-500 dark:text-slate-400">Unggah foto yang sudah tersimpan</div>
            </div>
            <input type="file" accept="image/*" class="hidden" @change="onPickerFileSelected" />
          </label>
        </div>
      </div>
    </div>

    <!-- Lightbox Foto -->
    <div
      v-if="lightboxUrl"
      @click.self="lightboxUrl = ''"
      class="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div class="relative max-w-3xl max-h-[90vh]">
        <button
          type="button"
          @click="lightboxUrl = ''"
          class="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-white text-slate-900 font-bold shadow-lg flex items-center justify-center cursor-pointer"
        >
          <i class="fa-solid fa-xmark"></i>
        </button>
        <img :src="lightboxUrl" alt="Preview Lampiran" class="max-h-[85vh] rounded-2xl shadow-2xl object-contain" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import PublicNavbar from '@/components/PublicNavbar.vue'
import AdminOnlyGuard from '@/components/AdminOnlyGuard.vue'
import Toast from '@/components/Toast.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import VoiceInputButton from '@/components/VoiceInputButton.vue'
import AppSelect from '@/components/AppSelect.vue'
import { useAuthStore } from '@/stores/auth'
import { COUNSELORS } from '@/stores/chat'
import { useViolationsStore } from '@/stores/violations'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { uploadToCloudinary, deleteCloudinaryAsset } from '@/lib/cloudinary'
import { getOptimizedImageUrl } from '@/lib/imageOptimizer'
import {
  VIOLATION_CATEGORIES,
  FLAT_VIOLATION_ITEMS,
  FOLLOW_UP_PRESETS,
  getPointSeverityMeta,
  getViolationItems
} from '@/lib/violationCatalog'

const authStore = useAuthStore()
const violationsStore = useViolationsStore()
const toast = ref(null)
const confirmModal = ref(null)

const allStudents = ref([])
const isLoadingStudents = ref(false)
const mobileView = ref('list')
const selectedStudentId = ref('')
const searchQuery = ref('')
const selectedGradeFilter = ref('ALL')
const selectedCategoryFilter = ref('ALL')

const isEditorOpen = ref(false)
const editingViolationId = ref(null)
const isSubmitting = ref(false)
const isUploadingEvidence = ref(false)
const isUploadingStatement = ref(false)
const lightboxUrl = ref('')

const studentSearchQuery = ref('')
const catalogCategoryTab = ref('ALL')
const catalogSearchQuery = ref('')

const form = ref({
  student_id: '',
  violation_codes: [],
  violation_date: new Date().toISOString().slice(0, 10),
  counselor_name: COUNSELORS[0] || 'Guru BK SMADA',
  follow_up: '',
  description: '',
  photo_evidence_url: '',
  photo_statement_url: ''
})

async function fetchActiveStudents() {
  if (!isSupabaseConfigured || !supabase) return
  isLoadingStudents.value = true
  try {
    const pageSize = 1000
    let from = 0
    const collected = []
    while (true) {
      const { data, error } = await supabase
        .from('users')
        .select('id, nama, nis, nisn, kelas, role')
        .eq('role', 'siswa')
        .order('nama', { ascending: true })
        .range(from, from + pageSize - 1)
      if (error) throw error
      if (data?.length) collected.push(...data)
      if (!data || data.length < pageSize) break
      from += pageSize
    }
    allStudents.value = collected
  } catch (err) {
    toast.value?.show('Gagal memuat daftar siswa aktif: ' + (err.message || ''), 'error')
  } finally {
    isLoadingStudents.value = false
  }
}

const studentsWithViolations = computed(() => {
  const map = new Map()
  for (const v of violationsStore.allViolations) {
    if (selectedCategoryFilter.value !== 'ALL' && !getViolationItems(v).some((i) => i.category_id === selectedCategoryFilter.value)) {
      continue
    }
    if (!map.has(v.student_id)) {
      map.set(v.student_id, {
        id: v.student_id,
        nama: v.student_name,
        kelas: v.student_class || '',
        nisn: v.student_nisn || '',
        nis: v.student_nis || '',
        count: 0,
        totalPoints: 0
      })
    }
    const entry = map.get(v.student_id)
    entry.count += 1
    entry.totalPoints += Number(v.points) || 0
  }
  return Array.from(map.values()).sort((a, b) => b.totalPoints - a.totalPoints)
})

// Hanya tampilkan jenjang kelas yang benar-benar memiliki anggota
const availableGradeFilters = computed(() => {
  const present = new Set()
  for (const s of studentsWithViolations.value) {
    const cls = String(s.kelas || '').trim().toUpperCase()
    if (cls.startsWith('XII')) present.add('XII')
    else if (cls.startsWith('XI')) present.add('XI')
    else if (cls.startsWith('X')) present.add('X')
  }
  return ['ALL', ...['X', 'XI', 'XII'].filter((g) => present.has(g))]
})

watch(availableGradeFilters, (grades) => {
  if (selectedGradeFilter.value !== 'ALL' && !grades.includes(selectedGradeFilter.value)) {
    selectedGradeFilter.value = 'ALL'
  }
})

const filteredStudents = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return studentsWithViolations.value.filter((s) => {
    if (selectedGradeFilter.value !== 'ALL') {
      const cls = String(s.kelas || '').trim().toUpperCase()
      if (selectedGradeFilter.value === 'XII' && !cls.startsWith('XII')) return false
      if (selectedGradeFilter.value === 'XI' && (!cls.startsWith('XI') || cls.startsWith('XII'))) return false
      if (selectedGradeFilter.value === 'X' && (!cls.startsWith('X') || cls.startsWith('XI'))) return false
    }
    if (q) {
      const text = `${s.nama} ${s.kelas} ${s.nisn} ${s.nis}`.toLowerCase()
      if (!text.includes(q)) return false
    }
    return true
  })
})

const selectedStudent = computed(() => {
  if (!selectedStudentId.value) return null
  return studentsWithViolations.value.find((s) => s.id === selectedStudentId.value) || null
})

const selectedStudentViolations = computed(() => {
  if (!selectedStudentId.value) return []
  return violationsStore.allViolations.filter((v) => v.student_id === selectedStudentId.value)
})

const filteredActiveStudents = computed(() => {
  const q = studentSearchQuery.value.trim().toLowerCase()
  if (!q) return allStudents.value
  return allStudents.value.filter((s) =>
    `${s.nama || ''} ${s.kelas || ''} ${s.nisn || ''} ${s.nis || ''}`.toLowerCase().includes(q)
  )
})

const formSelectedStudent = computed(() => {
  if (!form.value.student_id) return null
  return (
    allStudents.value.find((s) => s.id === form.value.student_id) ||
    studentsWithViolations.value.find((s) => s.id === form.value.student_id) ||
    null
  )
})

const selectedCatalogItems = computed(() =>
  form.value.violation_codes
    .map((code) => FLAT_VIOLATION_ITEMS.find((i) => i.code === code))
    .filter(Boolean)
)

const selectedTotalPoints = computed(() =>
  selectedCatalogItems.value.reduce((sum, i) => sum + (Number(i.points) || 0), 0)
)

function toggleViolationCode(code) {
  const list = form.value.violation_codes
  form.value.violation_codes = list.includes(code) ? list.filter((c) => c !== code) : [...list, code]
}

const filteredCatalogItems = computed(() => {
  const q = catalogSearchQuery.value.trim().toLowerCase()
  return FLAT_VIOLATION_ITEMS.filter((item) => {
    if (catalogCategoryTab.value !== 'ALL' && item.categoryId !== catalogCategoryTab.value) {
      return false
    }
    if (q) {
      const text = `${item.code} ${item.label} ${item.categoryName} ${item.subcategoryName}`.toLowerCase()
      if (!text.includes(q)) return false
    }
    return true
  })
})

function selectStudent(student) {
  selectedStudentId.value = student.id
  isEditorOpen.value = false
  mobileView.value = 'detail'
}

function openNewViolationForm(presetStudent = null) {
  editingViolationId.value = null
  form.value = {
    student_id: presetStudent?.id || '',
    violation_codes: [],
    violation_date: new Date().toISOString().slice(0, 10),
    counselor_name: authStore.userName && COUNSELORS.includes(authStore.userName)
      ? authStore.userName
      : (COUNSELORS[0] || 'Guru BK SMADA'),
    follow_up: '',
    description: '',
    photo_evidence_url: '',
    photo_statement_url: ''
  }
  studentSearchQuery.value = ''
  catalogSearchQuery.value = ''
  catalogCategoryTab.value = 'ALL'
  isEditorOpen.value = true
  mobileView.value = 'detail'
}

function openEditViolationForm(item) {
  editingViolationId.value = item.id
  form.value = {
    student_id: item.student_id,
    violation_codes: getViolationItems(item).map((i) => i.code),
    violation_date: item.violation_date || new Date(item.created_at).toISOString().slice(0, 10),
    counselor_name: item.counselor_name || COUNSELORS[0] || 'Guru BK SMADA',
    follow_up: item.follow_up || '',
    description: item.description || '',
    photo_evidence_url: item.photo_evidence_url || '',
    photo_statement_url: item.photo_statement_url || ''
  }
  catalogSearchQuery.value = ''
  catalogCategoryTab.value = 'ALL'
  isEditorOpen.value = true
  mobileView.value = 'detail'
}

function closeEditor() {
  isEditorOpen.value = false
  if (!selectedStudentId.value) mobileView.value = 'list'
}

function applyFollowUpPreset(preset) {
  const cur = form.value.follow_up.trim()
  if (!cur) {
    form.value.follow_up = preset
  } else if (!cur.includes(preset)) {
    form.value.follow_up = `${cur}; ${preset}`
  }
}

function appendVoiceToField(field, transcript) {
  const clean = String(transcript || '').trim()
  if (!clean) return
  const cur = String(form.value[field] || '').trim()
  const capitalize = !cur || /[.!?\n]$/.test(cur)
  const chunk = capitalize ? clean.charAt(0).toUpperCase() + clean.slice(1) : clean
  form.value[field] = cur ? `${cur} ${chunk}` : chunk
}

const uploadPickerTarget = ref('') // 'evidence' | 'statement' | ''

function openUploadPicker(target) {
  uploadPickerTarget.value = target
}

async function onPickerFileSelected(event) {
  const file = event.target.files?.[0]
  const target = uploadPickerTarget.value
  uploadPickerTarget.value = ''
  event.target.value = ''
  if (!file || !target) return
  await uploadFileToTarget(file, target)
}

async function uploadFileToTarget(file, target) {
  if (!file) return
  if (target === 'evidence') isUploadingEvidence.value = true
  else isUploadingStatement.value = true

  try {
    const res = await uploadToCloudinary(file, { folder: 'halobk_violations' })
    const url = typeof res === 'string' ? res : (res?.secure_url || res?.url || '')
    if (url) {
      if (target === 'evidence') form.value.photo_evidence_url = url
      else form.value.photo_statement_url = url
      toast.value?.show('Foto berhasil diunggah', 'success')
    } else {
      toast.value?.show('Gagal mendapatkan URL foto dari server upload', 'error')
    }
  } catch (err) {
    toast.value?.show('Gagal mengunggah foto: ' + (err.message || ''), 'error')
  } finally {
    if (target === 'evidence') isUploadingEvidence.value = false
    else isUploadingStatement.value = false
  }
}

async function handlePhotoUpload(event, target) {
  const file = event.target.files?.[0]
  if (!file) return
  await uploadFileToTarget(file, target)
  event.target.value = ''
}

async function handleSubmit() {
  if (!formSelectedStudent.value) {
    toast.value?.show('Silakan pilih siswa aktif terlebih dahulu', 'error')
    return
  }
  if (!selectedCatalogItems.value.length) {
    toast.value?.show('Silakan pilih minimal satu jenis pelanggaran dari daftar', 'error')
    return
  }
  if (!form.value.follow_up.trim()) {
    toast.value?.show('Silakan isi tindak lanjut Guru BK', 'error')
    return
  }

  isSubmitting.value = true
  const student = formSelectedStudent.value

  const buildPayload = () => {
    const items = selectedCatalogItems.value
    const first = items[0]
    return {
      student_id: student.id,
      student_name: student.nama,
      student_class: student.kelas || null,
      student_nisn: student.nisn || null,
      student_nis: student.nis || null,
      counselor_name: form.value.counselor_name,
      category_id: first.categoryId,
      category_name: first.categoryName,
      subcategory_id: first.subcategoryId,
      subcategory_name: first.subcategoryName,
      violation_code: first.code,
      violation_label: items.length > 1 ? items.map((i) => i.label).join('; ') : first.label,
      points: items.reduce((sum, i) => sum + (Number(i.points) || 0), 0),
      violation_items: items.map((i) => ({
        code: i.code,
        label: i.label,
        points: i.points,
        category_id: i.categoryId,
        category_name: i.categoryName,
        subcategory_id: i.subcategoryId,
        subcategory_name: i.subcategoryName
      })),
      violation_date: form.value.violation_date,
      description: form.value.description.trim() || null,
      follow_up: form.value.follow_up.trim(),
      photo_evidence_url: form.value.photo_evidence_url || null,
      photo_statement_url: form.value.photo_statement_url || null
    }
  }

  const res = editingViolationId.value
    ? await violationsStore.updateViolation(editingViolationId.value, buildPayload())
    : await violationsStore.createViolation(buildPayload())

  isSubmitting.value = false

  if (res.success) {
    toast.value?.show(
      editingViolationId.value ? 'Catatan pelanggaran diperbarui' : 'Pelanggaran siswa berhasil dicatat',
      'success'
    )
    selectedStudentId.value = student.id
    isEditorOpen.value = false
    mobileView.value = 'detail'
  } else {
    toast.value?.show(res.error || 'Gagal menyimpan data pelanggaran', 'error')
  }
}

async function confirmRemovePhoto(target) {
  const url = target === 'evidence' ? form.value.photo_evidence_url : form.value.photo_statement_url
  if (!url) return

  const ok = await confirmModal.value?.open({
    title: target === 'evidence' ? 'Hapus Foto Bukti?' : 'Hapus Foto Surat Pernyataan?',
    message: 'Foto lampiran ini akan dihapus dari catatan pelanggaran.',
    confirmText: 'Ya, Hapus Foto',
    cancelText: 'Batal',
    type: 'danger'
  })
  if (!ok) return

  const existing = editingViolationId.value
    ? violationsStore.allViolations.find((v) => v.id === editingViolationId.value)
    : null
  const savedUrl = target === 'evidence' ? existing?.photo_evidence_url : existing?.photo_statement_url

  if (target === 'evidence') form.value.photo_evidence_url = ''
  else form.value.photo_statement_url = ''

  // Jika foto baru diunggah dan belum tersimpan di database, langsung bersihkan dari Cloudinary
  if (url !== savedUrl) {
    await deleteCloudinaryAsset({ imageUrl: url })
  }
}

async function handleDelete(item) {
  const ok = await confirmModal.value?.open({
    title: 'Hapus Catatan Pelanggaran?',
    message: `Catatan "${item.violation_label}" (${item.points} poin) beserta foto lampirannya akan dihapus permanen.`,
    confirmText: 'Ya, Hapus Permanen',
    cancelText: 'Batal',
    type: 'danger'
  })
  if (!ok) return

  const res = await violationsStore.deleteViolation(item.id)
  if (res.success) {
    toast.value?.show('Catatan pelanggaran dihapus', 'success')
    if (selectedStudentViolations.value.length === 0) {
      selectedStudentId.value = ''
      mobileView.value = 'list'
    }
  } else {
    toast.value?.show(res.error || 'Gagal menghapus pelanggaran', 'error')
  }
}

function getInitials(name) {
  const parts = String(name || 'SW').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase()
}

function formatDate(dateStr) {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
}

onMounted(async () => {
  if (authStore.userRole === 'admin') {
    await Promise.all([fetchActiveStudents(), violationsStore.fetchAllViolations()])
    if (studentsWithViolations.value.length > 0 && window.innerWidth >= 1024) {
      selectedStudentId.value = studentsWithViolations.value[0].id
    }
  }
})
</script>
