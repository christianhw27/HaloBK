<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import AdminOnlyGuard from '@/components/AdminOnlyGuard.vue'
import PublicNavbar from '@/components/PublicNavbar.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import Toast from '@/components/Toast.vue'
import AppSelect from '@/components/AppSelect.vue'
import { XLSX, EXCEL_STYLES, styleRange, styleCell } from '@/lib/excelStyleHelper'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const confirmModal = ref(null)
const toast = ref(null)

const validTabs = ['list', 'manual', 'import', 'promote']
const initialTab = route.query.tab && validTabs.includes(route.query.tab) ? route.query.tab : 'list'
const activeTab = ref(initialTab)

function setTab(tab) {
  activeTab.value = tab
  router.replace({ query: { ...route.query, tab } })
}

watch(() => route.query.tab, (newTab) => {
  if (newTab && validTabs.includes(newTab) && newTab !== activeTab.value) {
    activeTab.value = newTab
  }
})

onMounted(async () => {
  if (authStore.userRole === 'admin') {
    await authStore.fetchAllUsers()
  }
})

// ==========================================
// TAB 1: DAFTAR & KELOLA AKUN
// ==========================================
const userSearch = ref('')
const userRoleFilter = ref('all') // 'all' | 'siswa' | 'admin' | 'user'
const userStatusFilter = ref('all') // 'all' | 'active' | 'inactive'
const userClassFilter = ref('all')
const userCurrentPage = ref(1)
const userItemsPerPage = 25

function isUserActive(u) {
  return u?.is_active !== false
}

function formatDeactivatedDate(dateStr) {
  if (!dateStr) return ''
  try {
    return new Date(dateStr).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  } catch {
    return ''
  }
}

const availableUserClasses = computed(() => {
  const classes = new Set()
  let list = authStore.allUsers || []
  if (userRoleFilter.value === 'all') {
    list = list.filter(u => u.role !== 'admin')
  } else if (userRoleFilter.value === 'user') {
    list = list.filter(u => u.role !== 'siswa' && u.role !== 'admin')
  } else {
    list = list.filter(u => u.role === userRoleFilter.value)
  }
  list.forEach((u) => {
    const k = String(u.kelas || '').trim()
    if (k && k !== '-') classes.add(k)
  })
  return Array.from(classes).sort((a, b) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }))
})

const availableCohorts = computed(() => {
  const cohorts = new Set()
  authStore.allUsers.forEach((u) => {
    if (u.role === 'siswa' && u.angkatan) cohorts.add(Number(u.angkatan))
  })
  return Array.from(cohorts).sort((a, b) => a - b)
})

const existingNisnSet = computed(() => {
  return new Set(authStore.allUsers.map(u => String(u.nisn || '').trim()).filter(Boolean))
})

const filteredUsersList = computed(() => {
  let list = authStore.allUsers
  if (userRoleFilter.value === 'all') {
    list = list.filter(u => u.role !== 'admin')
  } else if (userRoleFilter.value === 'user') {
    list = list.filter(u => u.role !== 'siswa' && u.role !== 'admin')
  } else {
    list = list.filter(u => u.role === userRoleFilter.value)
  }
  if (userStatusFilter.value === 'active') {
    list = list.filter(u => isUserActive(u))
  } else if (userStatusFilter.value === 'inactive') {
    list = list.filter(u => !isUserActive(u))
  }
  if (userClassFilter.value !== 'all') {
    list = list.filter(u => String(u.kelas || '').trim() === userClassFilter.value)
  }
  const q = userSearch.value.trim().toLowerCase()
  if (q) {
    list = list.filter(u =>
      (u.nama && u.nama.toLowerCase().includes(q)) ||
      (u.nisn && String(u.nisn).toLowerCase().includes(q)) ||
      (u.nis && String(u.nis).toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.kelas && u.kelas.toLowerCase().includes(q))
    )
  }
  return list
})

const userTotalPages = computed(() => Math.max(1, Math.ceil(filteredUsersList.value.length / userItemsPerPage)))
const paginatedUsers = computed(() => {
  const start = (userCurrentPage.value - 1) * userItemsPerPage
  return filteredUsersList.value.slice(start, start + userItemsPerPage)
})

watch(availableUserClasses, (classes) => {
  if (userClassFilter.value !== 'all' && !classes.includes(userClassFilter.value)) {
    userClassFilter.value = 'all'
  }
})

watch([userSearch, userRoleFilter, userStatusFilter, userClassFilter], () => {
  userCurrentPage.value = 1
})

const userStats = computed(() => {
  const all = authStore.allUsers
  return {
    total: all.length,
    siswa: all.filter(u => u.role === 'siswa' && isUserActive(u)).length,
    admin: all.filter(u => u.role === 'admin' && isUserActive(u)).length,
    umum: all.filter(u => u.role !== 'siswa' && u.role !== 'admin' && isUserActive(u)).length,
    nonaktif: all.filter(u => !isUserActive(u)).length
  }
})

// Modal Edit Akun
const isEditUserModalOpen = ref(false)
const isSavingUser = ref(false)
const showEditModalPassword = ref(false)
const editUserFeedback = ref({ type: '', text: '' })

const editUserForm = reactive({
  id: '',
  nama: '',
  nis: '',
  nisn: '',
  email: '',
  kelas: '',
  role: 'siswa',
  password: '',
  angkatan: 61,
  tahun_lulus: 2027,
  is_active: true,
  deactivated_reason: '',
  deactivated_note: ''
})

const SMADA_FOUNDING_OFFSET = 1966

function syncTahunFromAngkatan(angkatanVal) {
  const n = Number(angkatanVal)
  if (!Number.isFinite(n) || n < 1 || n > 200) return null
  return Math.trunc(n) + SMADA_FOUNDING_OFFSET
}

function syncAngkatanFromTahun(tahunVal) {
  const y = Number(tahunVal)
  if (!Number.isFinite(y) || y < 1980 || y > 2100) return null
  return Math.trunc(y) - SMADA_FOUNDING_OFFSET
}

function openEditUser(user) {
  editUserForm.id = user.id
  editUserForm.nama = user.nama || ''
  editUserForm.nis = user.nis || ''
  editUserForm.nisn = user.nisn || ''
  editUserForm.email = user.email || ''
  editUserForm.kelas = user.kelas || ''
  editUserForm.role = user.role || 'siswa'
  editUserForm.password = ''
  const initialAngkatan = user.angkatan ? Number(user.angkatan) : (user.tahun_lulus ? syncAngkatanFromTahun(user.tahun_lulus) : 61)
  editUserForm.angkatan = initialAngkatan || 61
  editUserForm.tahun_lulus = user.tahun_lulus ? Number(user.tahun_lulus) : (syncTahunFromAngkatan(editUserForm.angkatan) || 2027)
  editUserForm.is_active = isUserActive(user)
  editUserForm.deactivated_reason = user.deactivated_reason || ''
  editUserForm.deactivated_note = user.deactivated_note || ''
  showEditModalPassword.value = false
  editUserFeedback.value = { type: '', text: '' }
  isEditUserModalOpen.value = true
}

function onEditAngkatanInput() {
  const y = syncTahunFromAngkatan(editUserForm.angkatan)
  if (y !== null) editUserForm.tahun_lulus = y
}

function onEditTahunLulusInput() {
  const a = syncAngkatanFromTahun(editUserForm.tahun_lulus)
  if (a !== null) editUserForm.angkatan = a
}

function closeEditUserModal() {
  isEditUserModalOpen.value = false
  editUserFeedback.value = { type: '', text: '' }
}

async function handleSaveUser() {
  if (!editUserForm.nama.trim()) {
    editUserFeedback.value = { type: 'error', text: 'Nama lengkap pengguna tidak boleh kosong.' }
    return
  }

  if (editUserForm.password.trim()) {
    const p = editUserForm.password.trim()
    if (p.length < 8) {
      editUserFeedback.value = { type: 'error', text: 'Kata sandi baru minimal 8 karakter.' }
      return
    }
    if (!/[A-Z]/.test(p) || !/[0-9]/.test(p)) {
      editUserFeedback.value = { type: 'error', text: 'Kata sandi baru harus mengandung minimal 1 huruf besar dan 1 angka.' }
      return
    }
  }

  isSavingUser.value = true
  editUserFeedback.value = { type: '', text: '' }

  const res = await authStore.adminUpdateUser(editUserForm.id, {
    nama: editUserForm.nama.trim(),
    nis: editUserForm.nis.trim() || null,
    nisn: editUserForm.nisn.trim() || null,
    email: editUserForm.email.trim() || null,
    kelas: editUserForm.kelas.trim() || null,
    role: editUserForm.role,
    password: editUserForm.password.trim() || null,
    angkatan: Number(editUserForm.angkatan) || 61,
    tahun_lulus: Number(editUserForm.tahun_lulus) || 2027
  })

  isSavingUser.value = false
  if (res.success) {
    editUserFeedback.value = { type: 'success', text: 'Perubahan kredensial akun berhasil disimpan!' }
    toast.value?.show('Perubahan akun berhasil disimpan.', 'success')
    setTimeout(() => closeEditUserModal(), 650)
  } else {
    editUserFeedback.value = { type: 'error', text: 'Gagal memperbarui akun: ' + res.message }
  }
}

// Modal Reset Password
const resetModalUser = ref(null)
const resetPasswordInput = ref('')
const isResettingPass = ref(false)
const resetFeedback = ref('')

function openResetPasswordModal(user) {
  resetModalUser.value = user
  resetPasswordInput.value = ''
  resetFeedback.value = ''
}

async function confirmResetPassword() {
  if (!resetModalUser.value) return
  const cleanPass = resetPasswordInput.value.trim()
  if (cleanPass.length < 8) {
    resetFeedback.value = 'Kata sandi minimal 8 karakter.'
    return
  }
  if (!/[A-Z]/.test(cleanPass) || !/[0-9]/.test(cleanPass)) {
    resetFeedback.value = 'Kata sandi wajib mengandung minimal 1 huruf besar dan 1 angka.'
    return
  }

  isResettingPass.value = true
  resetFeedback.value = ''
  const res = await authStore.adminResetPassword(resetModalUser.value.id, cleanPass)
  isResettingPass.value = false

  if (res.success) {
    toast.value?.show(`Kata sandi "${resetModalUser.value.nama}" berhasil direset.`, 'success')
    resetModalUser.value = null
  } else {
    resetFeedback.value = res.message || 'Gagal mereset kata sandi.'
  }
}

// Modal Nonaktifkan / Aktifkan Akun
const DEACTIVATE_REASONS = [
  'Pindah Sekolah',
  'Keluar / Mengundurkan Diri',
  'Meninggal Dunia',
  'Kasus Khusus',
  'Lainnya'
]
const deactivateModalUser = ref(null)
const deactivateReason = ref('Pindah Sekolah')
const deactivateNote = ref('')
const isUpdatingActiveStatus = ref(false)
const deactivateFeedback = ref('')

function openDeactivateModal(user) {
  if (!user) return
  if (authStore.currentUser?.id === user.id) {
    toast.value?.show('Anda tidak dapat menonaktifkan akun Anda sendiri.', 'error')
    return
  }
  if (user.role === 'admin') {
    toast.value?.show('Akun Guru BK (Admin) tidak dapat dinonaktifkan.', 'error')
    return
  }
  deactivateModalUser.value = user
  deactivateReason.value = user.deactivated_reason || 'Pindah Sekolah'
  deactivateNote.value = user.deactivated_note || ''
  deactivateFeedback.value = ''
}

function closeDeactivateModal() {
  if (isUpdatingActiveStatus.value) return
  deactivateModalUser.value = null
  deactivateFeedback.value = ''
}

async function confirmDeactivateUser() {
  if (!deactivateModalUser.value) return
  if (!deactivateReason.value.trim()) {
    deactivateFeedback.value = 'Pilih alasan penonaktifan akun.'
    return
  }

  isUpdatingActiveStatus.value = true
  deactivateFeedback.value = ''
  const res = await authStore.adminSetUserActiveStatus(deactivateModalUser.value.id, {
    is_active: false,
    reason: deactivateReason.value,
    note: deactivateNote.value.trim()
  })
  isUpdatingActiveStatus.value = false

  if (res.success) {
    toast.value?.show(res.message || `Akun "${deactivateModalUser.value.nama}" dinonaktifkan.`, 'success')
    deactivateModalUser.value = null
  } else {
    deactivateFeedback.value = res.message || 'Gagal menonaktifkan akun.'
  }
}

async function handleReactivateUser(user) {
  if (!user) return
  const ok = await confirmModal.value?.open({
    title: 'Aktifkan Kembali Akun',
    message: `Aktifkan kembali akun "${user.nama}" agar dapat login kembali ke HaloBK?`,
    confirmText: 'Ya, Aktifkan',
    variant: 'info'
  })
  if (!ok) return

  const res = await authStore.adminSetUserActiveStatus(user.id, { is_active: true })
  if (res.success) {
    toast.value?.show(res.message || `Akun "${user.nama}" berhasil diaktifkan kembali.`, 'success')
    if (isEditUserModalOpen.value && editUserForm.id === user.id) {
      editUserForm.is_active = true
      editUserForm.deactivated_reason = ''
      editUserForm.deactivated_note = ''
    }
  } else {
    toast.value?.show(res.message || 'Gagal mengaktifkan kembali akun.', 'error')
  }
}

// Modal Luluskan Angkatan
const isGraduateModalOpen = ref(false)
const graduateAngkatan = ref(60)
const isGraduating = ref(false)

function openGraduateModal() {
  graduateAngkatan.value = availableCohorts.value[0] || 60
  isGraduateModalOpen.value = true
}

async function confirmGraduateCohort() {
  isGraduating.value = true
  const res = await authStore.adminGraduateCohort(graduateAngkatan.value)
  isGraduating.value = false
  isGraduateModalOpen.value = false

  if (res.success) {
    toast.value?.show(res.message || `Angkatan ${graduateAngkatan.value} berhasil diluluskan.`, 'success')
  } else {
    toast.value?.show('Gagal meluluskan angkatan: ' + (res.message || 'Error'), 'error')
  }
}

// ==========================================
// TAB 2: TAMBAH AKUN MANUAL
// ==========================================
const manualForm = reactive({
  nisn: '',
  nis: '',
  nama: '',
  kelas: 'X 1',
  angkatan: 62,
  tahun_lulus: 2028,
  password: ''
})
const isSavingManual = ref(false)
const manualFeedback = ref({ type: '', text: '' })
const showManualPassword = ref(false)

function onManualAngkatanInput() {
  const y = syncTahunFromAngkatan(manualForm.angkatan)
  if (y !== null) manualForm.tahun_lulus = y
}

function onManualTahunLulusInput() {
  const a = syncAngkatanFromTahun(manualForm.tahun_lulus)
  if (a !== null) manualForm.angkatan = a
}

async function handleCreateManualAccount() {
  manualFeedback.value = { type: '', text: '' }
  const cleanNisn = manualForm.nisn.trim()
  const cleanNama = manualForm.nama.trim()
  const cleanPass = manualForm.password.trim()

  if (!/^\d{8,12}$/.test(cleanNisn)) {
    manualFeedback.value = { type: 'error', text: 'NISN wajib berupa 8–12 digit angka (contoh: 0091234567).' }
    return
  }
  if (!cleanNama) {
    manualFeedback.value = { type: 'error', text: 'Nama lengkap siswa wajib diisi.' }
    return
  }
  if (cleanPass && (cleanPass.length < 8 || !/[A-Z]/.test(cleanPass) || !/[0-9]/.test(cleanPass))) {
    manualFeedback.value = { type: 'error', text: 'Jika diisi, kata sandi awal minimal 8 karakter dengan huruf besar dan angka.' }
    return
  }

  isSavingManual.value = true
  const res = await authStore.adminUpsertStudentAccounts([
    {
      nisn: cleanNisn,
      nis: manualForm.nis.trim(),
      nama: cleanNama,
      kelas: manualForm.kelas.trim(),
      angkatan: Number(manualForm.angkatan) || 62,
      tahun_lulus: Number(manualForm.tahun_lulus) || 2028,
      password: cleanPass
    }
  ])
  isSavingManual.value = false

  if (res.success) {
    const actionLabel = res.updated > 0 ? 'diperbarui' : 'dibuat'
    const msg = `Akun "${cleanNama}" (NISN: ${cleanNisn}) berhasil ${actionLabel}!`
    manualFeedback.value = { type: 'success', text: msg }
    toast.value?.show(msg, 'success')
    manualForm.nisn = ''
    manualForm.nis = ''
    manualForm.nama = ''
    manualForm.password = ''
  } else {
    manualFeedback.value = { type: 'error', text: res.message || 'Gagal menyimpan akun siswa.' }
  }
}

// ==========================================
// TAB 3: IMPORT EXCEL AKUN SISWA (SISWA BARU / NAIK KELAS)
// ==========================================
const importFileName = ref('')
const parsedAccounts = ref([])
const importErrors = ref([])
const importFeedback = ref({ type: '', text: '' })
const isImportingAccounts = ref(false)
const defaultImportAngkatan = ref(62)
const defaultImportTahunLulus = ref(2028)

function onDefaultImportAngkatanInput() {
  const y = syncTahunFromAngkatan(defaultImportAngkatan.value)
  if (y !== null) defaultImportTahunLulus.value = y
}

function onDefaultImportTahunLulusInput() {
  const a = syncAngkatanFromTahun(defaultImportTahunLulus.value)
  if (a !== null) defaultImportAngkatan.value = a
}

function normalizeStringId(val) {
  if (val === null || val === undefined) return ''
  return String(val).replace(/['"\s]/g, '').trim()
}

function handleExcelUpload(event) {
  const file = event.target?.files?.[0]
  if (!file) return

  importFileName.value = file.name
  parsedAccounts.value = []
  importErrors.value = []
  importFeedback.value = { type: '', text: '' }

  const reader = new FileReader()
  reader.onload = (e) => {
    try {
      const data = new Uint8Array(e.target.result)
      const workbook = XLSX.read(data, { type: 'array', raw: false })
      const sheetName = workbook.SheetNames[0]
      const worksheet = workbook.Sheets[sheetName]
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', raw: false })

      if (!rows || rows.length < 2) {
        importFeedback.value = { type: 'error', text: 'File Excel kosong atau hanya berisi header.' }
        return
      }

      const headers = rows[0].map(h => String(h || '').trim().toLowerCase())
      const findCol = (keywords) => headers.findIndex(h => keywords.some(k => h.includes(k)))

      const nisnIdx = findCol(['nisn'])
      const nisIdx = findCol(['nis'])
      const namaIdx = findCol(['nama'])
      const kelasIdx = findCol(['kelas'])
      const angkatanIdx = findCol(['angkatan'])
      const tahunLulusIdx = findCol(['tahun lulus', 'tahun_lulus', 'lulus'])
      const passIdx = findCol(['password', 'sandi', 'kata sandi'])

      if (nisnIdx === -1 || namaIdx === -1) {
        importFeedback.value = {
          type: 'error',
          text: 'Kolom wajib "NISN" dan "Nama" tidak ditemukan pada baris header pertama.'
        }
        return
      }

      const validRows = []
      const errs = []

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i]
        if (!row || row.every(cell => String(cell || '').trim() === '')) continue

        const nisn = normalizeStringId(row[nisnIdx])
        const nis = nisIdx !== -1 && nisIdx !== nisnIdx ? normalizeStringId(row[nisIdx]) : ''
        const nama = String(row[namaIdx] || '').trim()
        const kelas = kelasIdx !== -1 ? String(row[kelasIdx] || '').trim() : ''
        const rawAngkatan = angkatanIdx !== -1 && String(row[angkatanIdx] || '').trim() !== '' ? Number(row[angkatanIdx]) : null
        const rawTahunLulus = tahunLulusIdx !== -1 && String(row[tahunLulusIdx] || '').trim() !== '' ? Number(row[tahunLulusIdx]) : null

        let angkatan = Number.isFinite(rawAngkatan) ? rawAngkatan : null
        let tahun_lulus = Number.isFinite(rawTahunLulus) ? rawTahunLulus : null

        if (angkatan !== null && tahun_lulus === null) {
          tahun_lulus = syncTahunFromAngkatan(angkatan) ?? defaultImportTahunLulus.value
        } else if (tahun_lulus !== null && angkatan === null) {
          angkatan = syncAngkatanFromTahun(tahun_lulus) ?? defaultImportAngkatan.value
        } else if (angkatan === null && tahun_lulus === null) {
          angkatan = defaultImportAngkatan.value
          tahun_lulus = defaultImportTahunLulus.value
        }

        const password = passIdx !== -1 ? String(row[passIdx] || '').trim() : ''

        if (!/^\d{8,12}$/.test(nisn) || !nama) {
          errs.push(`Baris ${i + 1}: NISN ("${nisn}") atau Nama ("${nama}") tidak valid.`)
          continue
        }

        validRows.push({
          nisn,
          nis,
          nama,
          kelas,
          angkatan,
          tahun_lulus,
          password,
          isExisting: existingNisnSet.value.has(nisn)
        })
      }

      parsedAccounts.value = validRows
      importErrors.value = errs
      if (validRows.length === 0) {
        importFeedback.value = { type: 'error', text: 'Tidak ada baris akun valid yang siap diimpor.' }
      }
    } catch (err) {
      importFeedback.value = { type: 'error', text: 'Gagal membaca berkas Excel: ' + err.message }
    } finally {
      if (event.target) event.target.value = ''
    }
  }
  reader.readAsArrayBuffer(file)
}

async function executeBulkAccountImport() {
  if (parsedAccounts.value.length === 0) return
  isImportingAccounts.value = true
  importFeedback.value = { type: '', text: '' }

  // Kirim payload per batch 150 akun agar aman dari batas payload
  const batchSize = 150
  let totalCreated = 0
  let totalUpdated = 0
  let totalSkipped = 0

  try {
    for (let i = 0; i < parsedAccounts.value.length; i += batchSize) {
      const chunk = parsedAccounts.value.slice(i, i + batchSize).map(item => ({
        nisn: item.nisn,
        nis: item.nis,
        nama: item.nama,
        kelas: item.kelas,
        angkatan: item.angkatan,
        tahun_lulus: item.tahun_lulus,
        password: item.password
      }))

      const res = await authStore.adminUpsertStudentAccounts(chunk)
      if (!res.success) {
        throw new Error(res.message || 'Gagal memproses batch akun.')
      }
      totalCreated += Number(res.created || 0)
      totalUpdated += Number(res.updated || 0)
      totalSkipped += Number(res.skipped || 0)
    }

    const msg = `Sinkronisasi selesai! ${totalCreated} akun baru dibuat, ${totalUpdated} akun diperbarui (naik kelas/profil), ${totalSkipped} dilewati.`
    importFeedback.value = { type: 'success', text: msg }
    toast.value?.show(msg, 'success')
    parsedAccounts.value = []
    importFileName.value = ''
  } catch (err) {
    importFeedback.value = { type: 'error', text: err.message }
    toast.value?.show(err.message, 'error')
  } finally {
    isImportingAccounts.value = false
  }
}

function downloadAccountTemplate() {
  const rows = [
    ['NISN', 'NIS', 'Nama', 'Kelas', 'Angkatan', 'Tahun Lulus', 'Password'],
    ['0091234567', '18501', 'Contoh Siswa Baru', 'X 1', String(defaultImportAngkatan.value), String(defaultImportTahunLulus.value), 'Smada2026'],
    ['0087654321', '18102', 'Contoh Siswa Naik Kelas', 'XI 2', '61', '2027', '']
  ]

  const ws = XLSX.utils.aoa_to_sheet(rows)
  // Paksa kolom NISN & NIS menjadi string agar angka 0 di depan tidak terhapus
  for (let r = 1; r < rows.length; r++) {
    ws[XLSX.utils.encode_cell({ r, c: 0 })] = { t: 's', v: rows[r][0] }
    ws[XLSX.utils.encode_cell({ r, c: 1 })] = { t: 's', v: rows[r][1] }
  }
  ws['!cols'] = [
    { wch: 15 },
    { wch: 10 },
    { wch: 28 },
    { wch: 10 },
    { wch: 10 },
    { wch: 13 },
    { wch: 16 }
  ]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Template Akun Siswa')
  XLSX.writeFile(wb, 'Template_Import_Akun_Siswa_SMADA.xlsx')
}

// ==========================================
// TAB 4: KENAIKAN JENJANG & KELULUSAN
// ==========================================
const syncSnbpOnGraduate = ref(true)
const isGraduatingXII = ref(false)
const isPromotingXI = ref(false)
const isPromotingX = ref(false)
const gradeXFileName = ref('')
const gradeXPreviewRows = ref([])

function detectGradeLevel(kelasStr) {
  const k = String(kelasStr || '').trim().toUpperCase()
  if (/^XII(\s|-|_|$)/.test(k)) return 'XII'
  if (/^XI(\s|-|_|$)/.test(k)) return 'XI'
  if (/^X(\s|-|_|$)/.test(k)) return 'X'
  return ''
}

const gradeCounts = computed(() => {
  let x = 0
  let xi = 0
  let xii = 0
  let alumni = 0
  for (const u of authStore.allUsers || []) {
    if (!isUserActive(u)) continue
    if (u.role === 'user') {
      alumni++
    } else if (u.role === 'siswa') {
      const lvl = detectGradeLevel(u.kelas)
      if (lvl === 'X') x++
      else if (lvl === 'XI') xi++
      else if (lvl === 'XII') xii++
    }
  }
  return { x, xi, xii, alumni }
})

const validGradeXRows = computed(() => gradeXPreviewRows.value.filter(r => r.isValid))

async function handleGraduateXII() {
  const ok = await confirmModal.value?.open({
    title: 'Luluskan Semua Siswa Kelas XII',
    message: `Ubah ${gradeCounts.value.xii} siswa kelas XII menjadi Alumni? Mereka tidak akan lagi tercatat sebagai siswa aktif dan dapat mengisi Tracer Study.`,
    confirmText: 'Ya, Luluskan Kelas XII',
    variant: 'warning'
  })
  if (!ok) return

  isGraduatingXII.value = true
  const res = await authStore.adminGraduateGradeXII(syncSnbpOnGraduate.value)
  isGraduatingXII.value = false
  toast.value?.show(res.message || 'Proses kelulusan selesai.', res.success ? 'success' : 'error')
}

async function handlePromoteXIToXII() {
  const ok = await confirmModal.value?.open({
    title: 'Naikkan Semua Siswa Kelas XI ke XII',
    message: `Naikkan ${gradeCounts.value.xi} siswa kelas XI menjadi kelas XII dengan nomor kelas yang sama?`,
    confirmText: 'Ya, Naikkan XI ke XII',
    variant: 'info'
  })
  if (!ok) return

  isPromotingXI.value = true
  const res = await authStore.adminPromoteXIToXII()
  isPromotingXI.value = false
  toast.value?.show(res.message || 'Kenaikan kelas XI ke XII selesai.', res.success ? 'success' : 'error')
}

function downloadGradeXTemplate() {
  const studentsX = (authStore.allUsers || [])
    .filter(u => u.role === 'siswa' && isUserActive(u) && detectGradeLevel(u.kelas) === 'X')
    .sort((a, b) => (a.kelas || '').localeCompare(b.kelas || '', 'id') || (a.nama || '').localeCompare(b.nama || '', 'id'))

  if (studentsX.length === 0) {
    toast.value?.show('Tidak ada siswa aktif di kelas X saat ini.', 'error')
    return
  }

  const rows = [
    ['DAFTAR SISWA KELAS X — TEMPLATE KENAIKAN KE KELAS XI (SMADA NGAWI)', '', '', '', ''],
    ['Isi kolom "Kelas XI Baru" (contoh: XI 1, XI 2). Kosongkan jika siswa tidak naik kelas.', '', '', '', ''],
    ['NISN', 'NIS', 'Nama Siswa', 'Kelas Saat Ini', 'Kelas XI Baru'],
    ...studentsX.map(u => [
      String(u.nisn || ''),
      String(u.nis || ''),
      u.nama || '',
      u.kelas || '',
      ''
    ])
  ]

  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } }
  ]

  styleRange(ws, 0, 0, 0, 4, EXCEL_STYLES.banner('0369A1'))
  styleRange(ws, 1, 0, 1, 4, EXCEL_STYLES.subBanner('E0F2FE', '0369A1'))
  styleRange(ws, 2, 0, 2, 4, EXCEL_STYLES.tableHeader('0284C7'))

  for (let i = 0; i < studentsX.length; i++) {
    const r = 3 + i
    const zebra = i % 2 === 1
    // Paksa NISN & NIS menjadi text agar angka 0 di depan aman
    const addrNisn = XLSX.utils.encode_cell({ r, c: 0 })
    const addrNis = XLSX.utils.encode_cell({ r, c: 1 })
    if (ws[addrNisn]) ws[addrNisn].t = 's'
    if (ws[addrNis]) ws[addrNis].t = 's'

    styleCell(ws, r, 0, EXCEL_STYLES.cell({ zebra, align: 'center' }))
    styleCell(ws, r, 1, EXCEL_STYLES.cell({ zebra, align: 'center' }))
    styleCell(ws, r, 2, EXCEL_STYLES.cell({ zebra, bold: true }))
    styleCell(ws, r, 3, EXCEL_STYLES.cell({ zebra, align: 'center' }))
    styleCell(ws, r, 4, EXCEL_STYLES.badge('FEF3C7', '92400E', 'center'))
  }

  ws['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 32 }, { wch: 16 }, { wch: 18 }]
  ws['!rows'] = [{ hpt: 30 }, { hpt: 22 }, { hpt: 24 }]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Kenaikan X ke XI')
  XLSX.writeFile(wb, 'Template_Kenaikan_Kelas_X_ke_XI_SMADA.xlsx')
}

async function handleGradeXFileUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return
  gradeXFileName.value = file.name
  gradeXPreviewRows.value = []

  try {
    const buf = await file.arrayBuffer()
    const wb = XLSX.read(buf, { type: 'array' })
    const ws = wb.Sheets[wb.SheetNames[0]]
    const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' })

    const headerIdx = rawRows.findIndex(r =>
      r.some(cell => String(cell).toLowerCase().includes('nisn')) &&
      r.some(cell => String(cell).toLowerCase().includes('kelas'))
    )
    if (headerIdx === -1) {
      toast.value?.show('Format Excel tidak sesuai. Gunakan template Daftar Kelas X.', 'error')
      return
    }

    const headers = rawRows[headerIdx].map(h => String(h).trim().toLowerCase())
    const idxNisn = headers.findIndex(h => h.includes('nisn'))
    const idxNis = headers.findIndex(h => h === 'nis')
    const idxNama = headers.findIndex(h => h.includes('nama'))
    const idxOld = headers.findIndex(h => h.includes('saat ini') || h.includes('lama'))
    const idxNew = headers.findIndex(h => h.includes('baru') || h.includes('xi'))

    const studentMapByNisn = new Map()
    const studentMapByNis = new Map()
    for (const u of authStore.allUsers || []) {
      if (u.role !== 'siswa') continue
      if (u.nisn) studentMapByNisn.set(String(u.nisn).trim(), u)
      if (u.nis) studentMapByNis.set(String(u.nis).trim(), u)
    }

    const parsed = []
    for (let i = headerIdx + 1; i < rawRows.length; i++) {
      const r = rawRows[i]
      const nisn = idxNisn >= 0 ? String(r[idxNisn] ?? '').trim() : ''
      const nis = idxNis >= 0 ? String(r[idxNis] ?? '').trim() : ''
      const newKelas = idxNew >= 0 ? String(r[idxNew] ?? '').trim() : ''
      if (!nisn && !nis) continue

      const matched = (nisn && studentMapByNisn.get(nisn)) || (nis && studentMapByNis.get(nis)) || null
      const nama = matched?.nama || (idxNama >= 0 ? String(r[idxNama] ?? '').trim() : '')
      const oldKelas = matched?.kelas || (idxOld >= 0 ? String(r[idxOld] ?? '').trim() : '')

      let errorLabel = ''
      if (!matched) errorLabel = 'NISN/NIS tidak ditemukan'
      else if (!newKelas) errorLabel = 'Kelas XI Baru kosong'

      parsed.push({
        nisn,
        nis,
        nama,
        oldKelas,
        new_kelas: newKelas,
        isValid: Boolean(matched && newKelas),
        errorLabel
      })
    }

    gradeXPreviewRows.value = parsed
  } catch (err) {
    toast.value?.show('Gagal membaca file Excel: ' + (err.message || ''), 'error')
  } finally {
    event.target.value = ''
  }
}

async function handlePromoteXToXI() {
  if (validGradeXRows.value.length === 0) return
  const ok = await confirmModal.value?.open({
    title: 'Terapkan Kenaikan Kelas X ke XI',
    message: `Perbarui kelas ${validGradeXRows.value.length} siswa sesuai file pembagian kelas XI baru?`,
    confirmText: 'Ya, Terapkan Kenaikan',
    variant: 'info'
  })
  if (!ok) return

  isPromotingX.value = true
  const payload = validGradeXRows.value.map(r => ({
    nisn: r.nisn,
    nis: r.nis,
    new_kelas: r.new_kelas
  }))
  const res = await authStore.adminPromoteXToXI(payload)
  isPromotingX.value = false
  toast.value?.show(res.message || 'Kenaikan kelas X ke XI selesai.', res.success ? 'success' : 'error')
  if (res.success) {
    gradeXPreviewRows.value = []
    gradeXFileName.value = ''
  }
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-slate-950 font-sans">
    <PublicNavbar />

    <AdminOnlyGuard v-if="authStore.userRole !== 'admin'" />

    <div v-else class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5 w-full min-w-0">
    <!-- Top Bento Row: Header Studio + 2x2 KPI Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
      <section class="lg:col-span-7 p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
        <div>
          <p class="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0F766E] dark:text-teal-400">
            Manajemen Kredensial &amp; Angkatan
          </p>
          <h1 class="text-2xl sm:text-3xl font-display font-extrabold text-slate-900 dark:text-white tracking-tight mt-1.5">
            Kelola Akun Siswa &amp; Pengguna
          </h1>
          <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
            Buat akun siswa baru (manual/Excel), perbarui kelas saat naik kelas, reset kata sandi, atau luluskan angkatan ke Alumni.
          </p>
        </div>

        <div class="flex items-center justify-between gap-3 flex-wrap pt-3 border-t border-slate-100 dark:border-slate-800">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-mono text-xs font-semibold tabular-nums">
              TOTAL TERDAFTAR: <strong class="text-[#0F766E] dark:text-teal-400">{{ userStats.total }}</strong>
            </span>
            <button
              v-if="userStats.nonaktif > 0"
              type="button"
              @click="setTab('list'); userStatusFilter = userStatusFilter === 'inactive' ? 'all' : 'inactive'"
              class="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-mono text-xs font-semibold tabular-nums cursor-pointer transition-colors"
              title="Tampilkan akun yang dinonaktifkan"
            >
              <i class="fa-solid fa-user-slash mr-1"></i>NONAKTIF: <strong>{{ userStats.nonaktif }}</strong>
            </button>
          </div>
          <button
            type="button"
            @click="openGraduateModal"
            class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs sm:text-sm font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            title="Ubah status siswa 1 angkatan menjadi Alumni"
          >
            <i class="fa-solid fa-graduation-cap"></i>
            <span>Luluskan Angkatan</span>
          </button>
        </div>
      </section>

      <!-- 2x2 Bento KPI Tiles -->
      <section class="lg:col-span-5 grid grid-cols-2 gap-3 sm:gap-3.5">
        <div class="p-4 rounded-[20px] bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 flex flex-col justify-between">
          <span class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0F766E] dark:text-teal-300">Total Akun</span>
          <div class="font-mono text-2xl sm:text-3xl font-bold text-[#0F766E] dark:text-teal-200 tabular-nums mt-2">{{ userStats.total }}</div>
        </div>
        <div class="p-4 rounded-[20px] bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 flex flex-col justify-between">
          <span class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0369A1] dark:text-sky-300">Siswa Aktif</span>
          <div class="font-mono text-2xl sm:text-3xl font-bold text-[#0369A1] dark:text-sky-200 tabular-nums mt-2">{{ userStats.siswa }}</div>
        </div>
        <div class="p-4 rounded-[20px] bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex flex-col justify-between">
          <span class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#047857] dark:text-emerald-300">Guru BK / Admin</span>
          <div class="font-mono text-2xl sm:text-3xl font-bold text-[#047857] dark:text-emerald-200 tabular-nums mt-2">{{ userStats.admin }}</div>
        </div>
        <div class="p-4 rounded-[20px] bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 flex flex-col justify-between">
          <span class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#92400E] dark:text-amber-300">Alumni / Umum</span>
          <div class="font-mono text-2xl sm:text-3xl font-bold text-[#92400E] dark:text-amber-200 tabular-nums mt-2">{{ userStats.umum }}</div>
        </div>
      </section>
    </div>

    <!-- Tab Navigation -->
    <div class="flex overflow-x-auto no-scrollbar items-center gap-1.5 p-1.5 bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold" role="tablist">
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'list'"
        @click="setTab('list')"
        class="shrink-0 whitespace-nowrap px-4 py-2.5 rounded-[14px] transition-all flex items-center gap-2 cursor-pointer font-display"
        :class="activeTab === 'list' ? 'bg-[#0F766E] text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'"
      >
        <i class="fa-solid fa-users"></i>
        <span>1. Daftar Akun</span>
        <span class="font-mono text-[11px] px-1.5 py-0.5 rounded-md" :class="activeTab === 'list' ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'">{{ userStats.total }}</span>
      </button>

      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'manual'"
        @click="setTab('manual')"
        class="shrink-0 whitespace-nowrap px-4 py-2.5 rounded-[14px] transition-all flex items-center gap-2 cursor-pointer font-display"
        :class="activeTab === 'manual' ? 'bg-[#0369A1] text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'"
      >
        <i class="fa-solid fa-user-plus"></i>
        <span>2. Tambah Akun Manual</span>
      </button>

      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'import'"
        @click="setTab('import')"
        class="shrink-0 whitespace-nowrap px-4 py-2.5 rounded-[14px] transition-all flex items-center gap-2 cursor-pointer font-display"
        :class="activeTab === 'import' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'"
      >
        <i class="fa-solid fa-file-excel"></i>
        <span>3. Import Excel Akun Siswa</span>
      </button>

      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'promote'"
        @click="setTab('promote')"
        class="shrink-0 whitespace-nowrap px-4 py-2.5 rounded-[14px] transition-all flex items-center gap-2 cursor-pointer font-display"
        :class="activeTab === 'promote' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'"
      >
        <i class="fa-solid fa-stairs"></i>
        <span>4. Kenaikan Jenjang</span>
      </button>
    </div>

    <!-- ======================================================= -->
    <!-- TAB 1: DAFTAR & KELOLA AKUN                             -->
    <!-- ======================================================= -->
    <section v-if="activeTab === 'list'" class="p-4 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
      <!-- Filter & Pencarian -->
      <div class="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
        <div class="relative flex-1">
          <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
          <input
            v-model="userSearch"
            type="search"
            placeholder="Cari nama siswa, NISN, NIS, email, atau kelas..."
            class="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#0F766E] focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-2 sm:flex items-center gap-2 flex-wrap">
          <div class="sm:w-44">
            <AppSelect
              v-model="userRoleFilter"
              :options="[
                { value: 'all', label: 'Semua Peran' },
                { value: 'siswa', label: 'Siswa Aktif' },
                { value: 'admin', label: 'Guru BK (Admin)' },
                { value: 'user', label: 'Alumni / Umum' }
              ]"
              :active-highlight="userRoleFilter !== 'all'"
            />
          </div>

          <div class="sm:w-44">
            <AppSelect
              v-model="userStatusFilter"
              :options="[
                { value: 'all', label: 'Semua Status' },
                { value: 'active', label: 'Akun Aktif' },
                { value: 'inactive', label: `Nonaktif (${userStats.nonaktif})` }
              ]"
              :active-highlight="userStatusFilter !== 'all'"
            />
          </div>

          <div class="col-span-2 sm:col-span-1 sm:w-44">
            <AppSelect
              v-model="userClassFilter"
              :options="[
                { value: 'all', label: 'Semua Kelas' },
                ...availableUserClasses.map(cls => ({ value: cls, label: `Kelas ${cls}` }))
              ]"
              :active-highlight="userClassFilter !== 'all'"
            />
          </div>
        </div>
      </div>

      <!-- Mobile & Tablet Bento Cards -->
      <div class="md:hidden">
        <div v-if="authStore.isLoadingUsers" class="p-8 text-center text-slate-500 text-sm">
          <i class="fa-solid fa-spinner fa-spin mr-2"></i>Memuat daftar akun...
        </div>
        <div v-else-if="paginatedUsers.length === 0" class="p-8 text-center text-slate-400 text-sm border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          Tidak ada akun yang cocok dengan filter pencarian.
        </div>
        <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <article
            v-for="user in paginatedUsers"
            :key="'m-' + user.id"
            class="p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-colors"
            :class="isUserActive(user)
              ? 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
              : 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-900/60'"
          >
            <div class="space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <h3 class="font-display font-bold text-sm truncate" :class="isUserActive(user) ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'">{{ user.nama }}</h3>
                  </div>
                  <p class="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">{{ user.email || '-' }}</p>
                </div>
                <span
                  v-if="isUserActive(user)"
                  class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                  :class="user.role === 'admin'
                    ? 'bg-emerald-50 text-[#047857] border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
                    : (user.role === 'siswa'
                      ? 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800'
                      : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700')"
                >
                  {{ user.role === 'admin' ? 'Guru BK' : (user.role === 'siswa' ? 'Siswa' : 'Alumni') }}
                </span>
                <span
                  v-else
                  class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800"
                >
                  <i class="fa-solid fa-user-slash mr-1"></i>Nonaktif
                </span>
              </div>

              <div v-if="!isUserActive(user)" class="px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-slate-900/80 border border-rose-200/80 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200 space-y-0.5">
                <div class="font-semibold flex items-center justify-between gap-2">
                  <span>{{ user.deactivated_reason || 'Dinonaktifkan' }}</span>
                  <span v-if="user.deactivated_at" class="font-mono text-[10px] text-rose-600/80 dark:text-rose-300/80">{{ formatDeactivatedDate(user.deactivated_at) }}</span>
                </div>
                <p v-if="user.deactivated_note" class="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">{{ user.deactivated_note }}</p>
              </div>

              <div class="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                <div class="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80">
                  <span class="block text-[9px] uppercase text-slate-400">NISN / NIS</span>
                  <span class="font-semibold text-slate-800 dark:text-slate-200 truncate block">{{ user.nisn || user.nis || '-' }}</span>
                </div>
                <div class="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80">
                  <span class="block text-[9px] uppercase text-slate-400">Kelas / Angkatan</span>
                  <span class="font-semibold text-slate-800 dark:text-slate-200 truncate block">{{ user.kelas ? 'Kls ' + user.kelas : 'Umum' }} · {{ user.angkatan || '-' }}</span>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
              <button
                type="button"
                @click="openEditUser(user)"
                class="flex-1 px-2 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-xs font-semibold cursor-pointer"
              >
                <i class="fa-solid fa-pen-to-square mr-1"></i>Edit
              </button>
              <button
                type="button"
                @click="openResetPasswordModal(user)"
                class="flex-1 px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-[#92400E] dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-xs font-semibold cursor-pointer"
              >
                <i class="fa-solid fa-rotate-left mr-1"></i>Reset
              </button>
              <button
                v-if="isUserActive(user) && user.role !== 'admin' && authStore.currentUser?.id !== user.id"
                type="button"
                @click="openDeactivateModal(user)"
                class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold cursor-pointer"
                title="Nonaktifkan akun"
              >
                <i class="fa-solid fa-user-slash"></i>
              </button>
              <button
                v-else-if="!isUserActive(user)"
                type="button"
                @click="handleReactivateUser(user)"
                class="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold cursor-pointer"
                title="Aktifkan kembali akun"
              >
                <i class="fa-solid fa-user-check"></i>
              </button>
            </div>
          </article>
        </div>
      </div>

      <!-- Tabel Akun (Desktop) -->
      <div class="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table class="w-full text-left border-collapse text-xs sm:text-sm">
          <thead class="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 font-mono text-[11px] uppercase font-semibold tracking-[0.06em]">
            <tr>
              <th class="p-3.5">Pengguna</th>
              <th class="p-3.5">NISN / NIS</th>
              <th class="p-3.5">Kelas &amp; Angkatan</th>
              <th class="p-3.5">Peran</th>
              <th class="p-3.5">Keamanan Sandi</th>
              <th class="p-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-if="authStore.isLoadingUsers">
              <td colspan="6" class="p-8 text-center text-slate-500">
                <i class="fa-solid fa-spinner fa-spin mr-2"></i>Memuat daftar akun...
              </td>
            </tr>
            <tr v-else-if="paginatedUsers.length === 0">
              <td colspan="6" class="p-8 text-center text-slate-400">
                Tidak ada akun yang cocok dengan filter pencarian.
              </td>
            </tr>
            <tr
              v-for="user in paginatedUsers"
              :key="user.id"
              class="transition-colors"
              :class="isUserActive(user)
                ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                : 'bg-rose-50/35 dark:bg-rose-950/15 hover:bg-rose-50/60 dark:hover:bg-rose-950/25'"
            >
              <td class="p-3.5">
                <div class="font-display font-bold flex items-center gap-2 flex-wrap" :class="isUserActive(user) ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'">
                  <span>{{ user.nama }}</span>
                </div>
                <div class="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{{ user.email || '-' }}</div>
                <div v-if="!isUserActive(user) && user.deactivated_note" class="text-[11px] text-rose-700/90 dark:text-rose-300/90 mt-1 max-w-xs truncate" :title="user.deactivated_note">
                  <i class="fa-solid fa-circle-info mr-1 text-[10px]"></i>{{ user.deactivated_note }}
                </div>
              </td>
              <td class="p-3.5 font-mono text-xs space-y-0.5 tabular-nums">
                <div v-if="user.nisn" class="font-semibold text-slate-800 dark:text-slate-200">NISN: {{ user.nisn }}</div>
                <div v-if="user.nis" class="text-slate-500">NIS: {{ user.nis }}</div>
                <div v-if="!user.nisn && !user.nis" class="text-slate-400">-</div>
              </td>
              <td class="p-3.5 whitespace-nowrap">
                <div class="font-semibold text-slate-800 dark:text-slate-200">{{ user.kelas ? 'Kelas ' + user.kelas : 'Umum' }}</div>
                <div class="font-mono text-[11px] text-slate-500 tabular-nums">Angkatan {{ user.angkatan || '-' }} ({{ user.tahun_lulus || '-' }})</div>
              </td>
              <td class="p-3.5 whitespace-nowrap">
                <div class="flex flex-col items-start gap-1">
                  <span
                    class="px-2.5 py-0.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5"
                    :class="user.role === 'admin'
                      ? 'bg-emerald-50 text-[#047857] border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
                      : (user.role === 'siswa'
                        ? 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800'
                        : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700')"
                  >
                    {{ user.role === 'admin' ? 'Guru BK (Admin)' : (user.role === 'siswa' ? 'Siswa Aktif' : 'Alumni / Umum') }}
                  </span>
                  <span
                    v-if="!isUserActive(user)"
                    class="px-2 py-0.5 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800"
                    :title="user.deactivated_at ? 'Dinonaktifkan pada ' + formatDeactivatedDate(user.deactivated_at) : ''"
                  >
                    <i class="fa-solid fa-user-slash text-[10px]"></i>
                    <span>Nonaktif · {{ user.deactivated_reason || 'Lainnya' }}</span>
                  </span>
                </div>
              </td>
              <td class="p-3.5 whitespace-nowrap">
                <span v-if="isUserActive(user)" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-mono text-xs font-semibold">
                  <i class="fa-solid fa-shield-halved text-emerald-600 text-xs"></i>
                  <span>Bcrypt Aman</span>
                </span>
                <span v-else class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-mono text-xs font-semibold">
                  <i class="fa-solid fa-lock text-rose-500 text-xs"></i>
                  <span>Login Diblokir</span>
                </span>
              </td>
              <td class="p-3.5 text-right whitespace-nowrap">
                <div class="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    @click="openEditUser(user)"
                    class="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-xs font-semibold cursor-pointer"
                  >
                    <i class="fa-solid fa-pen-to-square mr-1"></i>Edit
                  </button>
                  <button
                    type="button"
                    @click="openResetPasswordModal(user)"
                    class="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-[#92400E] dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-xs font-semibold cursor-pointer"
                  >
                    <i class="fa-solid fa-rotate-left mr-1"></i>Reset
                  </button>
                  <button
                    v-if="isUserActive(user) && user.role !== 'admin' && authStore.currentUser?.id !== user.id"
                    type="button"
                    @click="openDeactivateModal(user)"
                    class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold cursor-pointer"
                    title="Nonaktifkan akun (data tetap tersimpan)"
                  >
                    <i class="fa-solid fa-user-slash mr-1"></i>Nonaktifkan
                  </button>
                  <button
                    v-else-if="!isUserActive(user)"
                    type="button"
                    @click="handleReactivateUser(user)"
                    class="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold cursor-pointer"
                    title="Aktifkan kembali akun"
                  >
                    <i class="fa-solid fa-user-check mr-1"></i>Aktifkan
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Paginasi -->
      <div v-if="userTotalPages > 1" class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 text-xs sm:text-sm">
        <div class="font-mono text-xs text-slate-500 tabular-nums">
          Menampilkan {{ ((userCurrentPage - 1) * userItemsPerPage) + 1 }}–{{ Math.min(userCurrentPage * userItemsPerPage, filteredUsersList.length) }} dari {{ filteredUsersList.length }} akun
        </div>
        <div class="flex items-center gap-2">
          <button
            :disabled="userCurrentPage === 1"
            @click="userCurrentPage--"
            type="button"
            class="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold disabled:opacity-40 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Sebelumnya
          </button>
          <span class="font-mono text-xs font-semibold tabular-nums px-2">{{ userCurrentPage }} / {{ userTotalPages }}</span>
          <button
            :disabled="userCurrentPage === userTotalPages"
            @click="userCurrentPage++"
            type="button"
            class="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold disabled:opacity-40 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Berikutnya
          </button>
        </div>
      </div>
    </section>

    <!-- ======================================================= -->
    <!-- TAB 2: TAMBAH AKUN MANUAL                               -->
    <!-- ======================================================= -->
    <section v-if="activeTab === 'manual'" class="p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 max-w-3xl">
      <div class="border-b border-slate-100 dark:border-slate-800 pb-3.5">
        <p class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0369A1] dark:text-sky-400">Registrasi Tunggal</p>
        <h2 class="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2 mt-0.5">
          <i class="fa-solid fa-user-plus text-[#0369A1]"></i>
          <span>Tambah Akun Siswa Manual</span>
        </h2>
        <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          Gunakan untuk mendaftarkan siswa pindahan atau siswa baru satu per satu. Kata sandi otomatis dienkripsi Bcrypt di server.
        </p>
      </div>

      <div v-if="manualFeedback.text" class="p-3.5 rounded-xl text-xs sm:text-sm font-semibold border" :class="manualFeedback.type === 'success' ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'">
        {{ manualFeedback.text }}
      </div>

      <form @submit.prevent="handleCreateManualAccount" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">NISN (10 Digit) <span class="text-rose-500">*</span></label>
          <input v-model="manualForm.nisn" type="text" inputmode="numeric" placeholder="0091234567" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono" required />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">NIS</label>
          <input v-model="manualForm.nis" type="text" placeholder="18501" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Nama Lengkap Siswa <span class="text-rose-500">*</span></label>
          <input v-model="manualForm.nama" type="text" placeholder="Nama lengkap sesuai ijazah/rapor" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" required />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Kelas</label>
          <input v-model="manualForm.kelas" type="text" placeholder="X 1" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Angkatan</label>
            <input v-model.number="manualForm.angkatan" @input="onManualAngkatanInput" type="number" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Tahun Lulus</label>
            <input v-model.number="manualForm.tahun_lulus" @input="onManualTahunLulusInput" type="number" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
          </div>
        </div>
        <div class="sm:col-span-2">
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Kata Sandi Awal (Opsional)</label>
          <div class="relative">
            <input
              v-model="manualForm.password"
              :type="showManualPassword ? 'text' : 'password'"
              placeholder="Kosongkan untuk sandi otomatis: Smada + 4 digit akhir NISN"
              class="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <button type="button" @click="showManualPassword = !showManualPassword" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">
              <i :class="showManualPassword ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'"></i>
            </button>
          </div>
        </div>

        <div class="sm:col-span-2 pt-2">
          <button
            type="submit"
            :disabled="isSavingManual"
            class="px-6 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white font-bold text-sm shadow-sm cursor-pointer disabled:opacity-50"
          >
            <i v-if="isSavingManual" class="fa-solid fa-spinner fa-spin mr-1.5"></i>
            <span>{{ isSavingManual ? 'Menyimpan...' : 'Buat / Perbarui Akun Siswa' }}</span>
          </button>
        </div>
      </form>
    </section>

    <!-- ======================================================= -->
    <!-- TAB 3: IMPORT EXCEL AKUN SISWA (BARU / NAIK KELAS)      -->
    <!-- ======================================================= -->
    <section v-if="activeTab === 'import'" class="p-5 sm:p-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
        <div>
          <p class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-600 dark:text-amber-400">Sinkronisasi Massal</p>
          <h2 class="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2 mt-0.5">
            <i class="fa-solid fa-file-excel text-amber-600"></i>
            <span>Import Excel Akun Siswa (Kelas X Baru &amp; Naik Kelas)</span>
          </h2>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Jika NISN belum terdaftar, sistem membuat akun baru. Jika NISN sudah ada, sistem hanya memperbarui kelas &amp; profil tanpa menimpa kata sandi siswa.
          </p>
        </div>

        <button
          type="button"
          @click="downloadAccountTemplate"
          class="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-[#047857] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm font-bold flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <i class="fa-solid fa-download"></i>
          <span>Unduh Template Akun (.xlsx)</span>
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
        <div>
          <label class="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Angkatan Default (jika kolom kosong)</label>
          <input v-model.number="defaultImportAngkatan" @input="onDefaultImportAngkatanInput" type="number" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono tabular-nums" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Tahun Lulus Default</label>
          <input v-model.number="defaultImportTahunLulus" @input="onDefaultImportTahunLulusInput" type="number" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono tabular-nums" />
        </div>
      </div>

      <label class="block p-6 rounded-2xl border-2 border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 hover:bg-amber-50 text-center cursor-pointer transition-colors">
        <i class="fa-solid fa-cloud-arrow-up text-2xl text-amber-600 mb-2"></i>
        <p class="text-sm font-bold text-slate-800 dark:text-slate-200">
          {{ importFileName || 'Klik untuk memilih file Excel (.xlsx / .xls / .csv)' }}
        </p>
        <p class="text-xs text-slate-500 mt-1">Kolom wajib: NISN, Nama. Opsional: NIS, Kelas, Angkatan, Tahun Lulus, Password.</p>
        <input type="file" accept=".xlsx,.xls,.csv" class="hidden" @change="handleExcelUpload" />
      </label>

      <div v-if="importFeedback.text" class="p-3.5 rounded-xl text-xs sm:text-sm font-semibold border" :class="importFeedback.type === 'success' ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'">
        {{ importFeedback.text }}
      </div>

      <div v-if="importErrors.length > 0" class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1 max-h-36 overflow-y-auto">
        <div class="font-bold">Baris dilewati ({{ importErrors.length }}):</div>
        <div v-for="(err, idx) in importErrors" :key="idx">{{ err }}</div>
      </div>

      <div v-if="parsedAccounts.length > 0" class="space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span class="text-sm font-bold text-slate-800 dark:text-slate-200">
            Pratinjau {{ parsedAccounts.length }} Akun Siap Diproses
          </span>
          <button
            type="button"
            @click="executeBulkAccountImport"
            :disabled="isImportingAccounts"
            class="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs sm:text-sm shadow-sm cursor-pointer disabled:opacity-50"
          >
            <i v-if="isImportingAccounts" class="fa-solid fa-spinner fa-spin mr-1.5"></i>
            <span>{{ isImportingAccounts ? 'Memproses...' : 'Simpan / Sinkronkan Semua Akun' }}</span>
          </button>
        </div>

        <div class="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-80">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300 sticky top-0">
              <tr>
                <th class="p-2.5">Status</th>
                <th class="p-2.5">NISN</th>
                <th class="p-2.5">NIS</th>
                <th class="p-2.5">Nama</th>
                <th class="p-2.5">Kelas</th>
                <th class="p-2.5">Angkatan</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              <tr v-for="(acc, idx) in parsedAccounts.slice(0, 100)" :key="idx">
                <td class="p-2.5">
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    :class="acc.isExisting ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-800'"
                  >
                    {{ acc.isExisting ? 'Update / Naik Kelas' : 'Akun Baru' }}
                  </span>
                </td>
                <td class="p-2.5 font-mono">{{ acc.nisn }}</td>
                <td class="p-2.5 font-mono">{{ acc.nis || '-' }}</td>
                <td class="p-2.5 font-semibold">{{ acc.nama }}</td>
                <td class="p-2.5">{{ acc.kelas || '-' }}</td>
                <td class="p-2.5">{{ acc.angkatan }} ({{ acc.tahun_lulus }})</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- ======================================================= -->
    <!-- TAB 4: KENAIKAN JENJANG & KELULUSAN (XII -> XI -> X)    -->
    <!-- ======================================================= -->
    <section v-if="activeTab === 'promote'" class="space-y-4 sm:space-y-5">
      <!-- Ringkasan Jumlah Siswa Per Jenjang -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800/80">
          <p class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0369A1] dark:text-sky-300">Siswa Kelas X</p>
          <p class="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1.5 font-mono tabular-nums">{{ gradeCounts.x }}</p>
        </div>
        <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800/80">
          <p class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0F766E] dark:text-teal-300">Siswa Kelas XI</p>
          <p class="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1.5 font-mono tabular-nums">{{ gradeCounts.xi }}</p>
        </div>
        <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80">
          <p class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-700 dark:text-amber-300">Siswa Kelas XII</p>
          <p class="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1.5 font-mono tabular-nums">{{ gradeCounts.xii }}</p>
        </div>
        <div class="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80">
          <p class="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-700 dark:text-emerald-300">Akun Alumni</p>
          <p class="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1.5 font-mono tabular-nums">{{ gradeCounts.alumni }}</p>
        </div>
      </div>

      <!-- Langkah 1: Kelas XII -> Alumni -->
      <div class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-l-4 border-l-amber-500 overflow-hidden">
        <div class="px-5 sm:px-6 py-4 bg-amber-50/70 dark:bg-amber-950/25 border-b border-amber-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-start gap-3.5">
            <span class="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs">
              1
            </span>
            <div>
              <h2 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                Kelulusan Kelas XII &rarr; Alumni
              </h2>
              <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                Mengubah peran seluruh siswa kelas <strong>XII</strong> ({{ gradeCounts.xii }} siswa) menjadi <strong>Alumni</strong> agar dapat mengisi Tracer Study, sekaligus mengosongkan kelas XII.
              </p>
            </div>
          </div>

          <button
            type="button"
            @click="handleGraduateXII"
            :disabled="isGraduatingXII || gradeCounts.xii === 0"
            class="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs sm:text-sm shadow-sm transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i v-if="isGraduatingXII" class="fa-solid fa-spinner fa-spin"></i>
            <i v-else class="fa-solid fa-graduation-cap"></i>
            <span>{{ isGraduatingXII ? 'Memproses...' : `Luluskan Kelas XII (${gradeCounts.xii})` }}</span>
          </button>
        </div>

        <div class="p-4 sm:px-6">
          <label class="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
            <input v-model="syncSnbpOnGraduate" type="checkbox" class="w-4 h-4 accent-amber-600 rounded" />
            <span>Otomatis sinkronkan pilihan PTN &amp; Prodi ke <strong>Tracer Study</strong> bagi siswa Eligible yang sudah ditandai <strong>Lolos SNBP</strong>.</span>
          </label>
        </div>
      </div>

      <!-- Langkah 2: Kelas XI -> XII (Otomatis 1 Klik) -->
      <div class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-l-4 border-l-[#0F766E] overflow-hidden">
        <div class="px-5 sm:px-6 py-4 bg-teal-50/70 dark:bg-teal-950/25 border-b border-teal-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-start gap-3.5">
            <span class="w-10 h-10 rounded-xl bg-[#0F766E] text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs">
              2
            </span>
            <div>
              <h2 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                Kenaikan Kelas XI &rarr; XII (Otomatis)
              </h2>
              <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                Menaikkan seluruh siswa kelas <strong>XI</strong> ({{ gradeCounts.xi }} siswa) menjadi kelas <strong>XII</strong> dengan nomor kelas yang sama (contoh: <code class="font-mono font-bold">XI 1 &rarr; XII 1</code>).
              </p>
            </div>
          </div>

          <button
            type="button"
            @click="handlePromoteXIToXII"
            :disabled="isPromotingXI || gradeCounts.xi === 0 || gradeCounts.xii > 0"
            class="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs sm:text-sm shadow-sm transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i v-if="isPromotingXI" class="fa-solid fa-spinner fa-spin"></i>
            <i v-else class="fa-solid fa-arrow-up-right-from-square"></i>
            <span>{{ isPromotingXI ? 'Menaikkan...' : `Naikkan XI ke XII (${gradeCounts.xi})` }}</span>
          </button>
        </div>

        <div v-if="gradeCounts.xii > 0" class="p-4 sm:px-6">
          <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <i class="fa-solid fa-triangle-exclamation text-rose-600 shrink-0"></i>
            <span>Kelas XII masih berisi <strong>{{ gradeCounts.xii }} siswa</strong>. Selesaikan Langkah 1 terlebih dahulu agar kelas XII lama tidak bercampur.</span>
          </div>
        </div>
      </div>

      <!-- Langkah 3: Kelas X -> XI (Acak via Template Excel) -->
      <div class="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-l-4 border-l-[#0284C7] overflow-hidden">
        <div class="px-5 sm:px-6 py-4 bg-sky-50/70 dark:bg-sky-950/25 border-b border-sky-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-start gap-3.5">
            <span class="w-10 h-10 rounded-xl bg-[#0284C7] text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs">
              3
            </span>
            <div>
              <h2 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                Kenaikan Kelas X &rarr; XI (Acak via Excel)
              </h2>
              <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                Unduh daftar siswa kelas <strong>X</strong> ({{ gradeCounts.x }} siswa), isi kolom <strong>Kelas XI Baru</strong> di Excel, lalu unggah kembali untuk memperbarui kelas secara massal.
              </p>
            </div>
          </div>

          <button
            type="button"
            @click="downloadGradeXTemplate"
            :disabled="gradeCounts.x === 0"
            class="px-4 py-2.5 rounded-xl bg-white hover:bg-sky-100 dark:bg-slate-800 dark:hover:bg-sky-900/70 text-[#0369A1] dark:text-sky-300 border border-sky-300 dark:border-sky-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 shadow-2xs"
          >
            <i class="fa-solid fa-download"></i>
            <span>Unduh Daftar Kelas X (.xlsx)</span>
          </button>
        </div>

        <div class="p-4 sm:p-6 space-y-4">
          <div
            v-if="gradeCounts.xi > 0"
            class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2"
          >
            <i class="fa-solid fa-triangle-exclamation text-rose-600 shrink-0"></i>
            <span>Kelas XI masih berisi <strong>{{ gradeCounts.xi }} siswa</strong>. Selesaikan Langkah 2 terlebih dahulu agar kelas XI lama dan baru tidak bercampur.</span>
          </div>

          <label class="flex flex-col sm:flex-row items-center justify-center gap-2.5 px-4 py-5 rounded-2xl border-2 border-dashed border-sky-300 dark:border-slate-700 hover:border-[#0284C7] bg-sky-50/40 dark:bg-slate-800/40 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors">
            <i class="fa-solid fa-file-arrow-up text-lg text-[#0284C7]"></i>
            <span>{{ gradeXFileName ? `File dipilih: ${gradeXFileName}` : 'Klik untuk Upload Excel Pembagian Kelas XI Baru (.xlsx)' }}</span>
            <input type="file" accept=".xlsx,.xls,.csv" class="hidden" @change="handleGradeXFileUpload" />
          </label>

          <!-- Preview Hasil Baca Excel Kelas X -> XI -->
          <div v-if="gradeXPreviewRows.length > 0" class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                Preview: <span class="text-emerald-600">{{ validGradeXRows.length }} valid</span>
                <span v-if="gradeXPreviewRows.length - validGradeXRows.length > 0" class="text-rose-600 ml-2">
                  ({{ gradeXPreviewRows.length - validGradeXRows.length }} dilewati / kelas baru kosong)
                </span>
              </p>
              <button
                type="button"
                @click="handlePromoteXToXI"
                :disabled="isPromotingX || validGradeXRows.length === 0 || gradeCounts.xi > 0"
                class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i v-if="isPromotingX" class="fa-solid fa-spinner fa-spin"></i>
                <i v-else class="fa-solid fa-check"></i>
                <span>{{ isPromotingX ? 'Menyimpan...' : `Terapkan Kenaikan (${validGradeXRows.length} Siswa)` }}</span>
              </button>
            </div>

            <div class="max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-50 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300 sticky top-0">
                  <tr>
                    <th class="p-2.5">Status</th>
                    <th class="p-2.5">NISN</th>
                    <th class="p-2.5">Nama</th>
                    <th class="p-2.5">Kelas Lama</th>
                    <th class="p-2.5">Kelas XI Baru</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr v-for="(row, i) in gradeXPreviewRows.slice(0, 100)" :key="i">
                    <td class="p-2.5">
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                        :class="row.isValid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'"
                      >
                        {{ row.isValid ? 'Cocok' : row.errorLabel }}
                      </span>
                    </td>
                    <td class="p-2.5 font-mono">{{ row.nisn || row.nis || '-' }}</td>
                    <td class="p-2.5 font-semibold">{{ row.nama || '-' }}</td>
                    <td class="p-2.5">{{ row.oldKelas || '-' }}</td>
                    <td class="p-2.5 font-bold text-[#0369A1] dark:text-sky-300">{{ row.new_kelas || '-' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <!-- Langkah 4: Pintasan Import Siswa Baru Kelas X -->
      <div class="p-5 sm:px-6 rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-l-4 border-l-emerald-500 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-3.5">
          <span class="w-10 h-10 rounded-xl bg-emerald-600 text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs">
            4
          </span>
          <div>
            <p class="font-bold text-base text-slate-900 dark:text-white">Siswa Baru (Kelas X)</p>
            <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300">Setelah kelas X naik ke XI, masukkan akun siswa baru melalui tab Import Excel Akun Siswa.</p>
          </div>
        </div>
        <button
          type="button"
          @click="setTab('import')"
          class="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs sm:text-sm shrink-0 cursor-pointer flex items-center gap-1.5 shadow-sm"
        >
          <i class="fa-solid fa-file-excel"></i>
          <span>Buka Import Siswa Baru</span>
        </button>
      </div>
    </section>

    <!-- MODAL EDIT AKUN -->
    <div v-if="isEditUserModalOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]" @click.self="closeEditUserModal">
      <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-[24px] border border-teal-200/80 dark:border-slate-800 shadow-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
            <i class="fa-solid fa-user-pen text-[#0F766E]"></i>
            <span>Edit Kredensial Akun</span>
          </h3>
          <button type="button" @click="closeEditUserModal" class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div v-if="!editUserForm.is_active" class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-start justify-between gap-3">
          <div class="text-xs text-rose-800 dark:text-rose-200 space-y-0.5">
            <p class="font-bold flex items-center gap-1.5">
              <i class="fa-solid fa-user-slash"></i>
              <span>Akun Nonaktif ({{ editUserForm.deactivated_reason || 'Lainnya' }})</span>
            </p>
            <p v-if="editUserForm.deactivated_note" class="text-[11px] text-rose-700/90 dark:text-rose-300/90">{{ editUserForm.deactivated_note }}</p>
          </div>
          <button
            type="button"
            @click="handleReactivateUser(authStore.allUsers.find(u => u.id === editUserForm.id))"
            class="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
          >
            Aktifkan
          </button>
        </div>

        <div v-if="editUserFeedback.text" class="p-3 rounded-xl text-xs font-semibold border" :class="editUserFeedback.type === 'success' ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'">
          {{ editUserFeedback.text }}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
          <div class="sm:col-span-2">
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">Nama Lengkap</label>
            <input v-model="editUserForm.nama" type="text" class="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
          </div>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">NISN</label>
            <input v-model="editUserForm.nisn" type="text" class="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
          </div>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">NIS</label>
            <input v-model="editUserForm.nis" type="text" class="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
          </div>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">Kelas</label>
            <input v-model="editUserForm.kelas" type="text" class="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
          </div>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">Peran (Role)</label>
            <AppSelect
              v-model="editUserForm.role"
              :options="[
                { value: 'siswa', label: 'Siswa Aktif' },
                { value: 'user', label: 'Alumni / Umum' },
                { value: 'admin', label: 'Guru BK (Admin)' }
              ]"
              placeholder="Pilih Peran"
            />
          </div>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">Angkatan</label>
            <input v-model.number="editUserForm.angkatan" @input="onEditAngkatanInput" type="number" class="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
          </div>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tahun Lulus</label>
            <input v-model.number="editUserForm.tahun_lulus" @input="onEditTahunLulusInput" type="number" class="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
          </div>
          <div class="sm:col-span-2">
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">Kata Sandi Baru (Opsional)</label>
            <div class="relative">
              <input v-model="editUserForm.password" :type="showEditModalPassword ? 'text' : 'password'" placeholder="Kosongkan jika tidak ingin mengubah sandi" class="w-full px-3.5 py-2 pr-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              <button type="button" @click="showEditModalPassword = !showEditModalPassword" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer">
                <i :class="showEditModalPassword ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'"></i>
              </button>
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button type="button" @click="closeEditUserModal" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">Batal</button>
          <button type="button" @click="handleSaveUser" :disabled="isSavingUser" class="px-5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {{ isSavingUser ? 'Menyimpan...' : 'Simpan Perubahan' }}
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL RESET PASSWORD -->
    <div v-if="resetModalUser" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]" @click.self="resetModalUser = null">
      <div class="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl border border-amber-200 dark:border-slate-800 shadow-2xl p-5 space-y-3.5">
        <h3 class="font-bold text-base text-slate-900 dark:text-white">Reset Kata Sandi</h3>
        <p class="text-xs text-slate-500">Masukkan kata sandi baru untuk <strong>{{ resetModalUser.nama }}</strong> (min. 8 karakter, ada huruf besar &amp; angka).</p>
        <input v-model="resetPasswordInput" type="text" placeholder="Contoh: Smada2026" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
        <p v-if="resetFeedback" class="text-xs text-rose-600 font-semibold">{{ resetFeedback }}</p>
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" @click="resetModalUser = null" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer">Batal</button>
          <button type="button" @click="confirmResetPassword" :disabled="isResettingPass" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50">
            {{ isResettingPass ? 'Mereset...' : 'Simpan Sandi' }}
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL NONAKTIFKAN AKUN -->
    <div v-if="deactivateModalUser" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]" @click.self="closeDeactivateModal">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-[24px] border border-rose-200 dark:border-rose-900/70 shadow-2xl p-5 sm:p-6 space-y-4">
        <div class="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <i class="fa-solid fa-user-slash"></i>
            </div>
            <div>
              <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">Nonaktifkan Akun</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                <strong>{{ deactivateModalUser.nama }}</strong>
                <span v-if="deactivateModalUser.kelas"> · Kelas {{ deactivateModalUser.kelas }}</span>
              </p>
            </div>
          </div>
          <button type="button" @click="closeDeactivateModal" class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2">
          <i class="fa-solid fa-database text-[#0F766E] mt-0.5 shrink-0"></i>
          <span>Akun tidak dapat login dan dilewati saat kenaikan jenjang, tetapi seluruh data riwayat siswa tetap tersimpan aman di sistem.</span>
        </div>

        <div class="space-y-2">
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300">Alasan Penonaktifan <span class="text-rose-500">*</span></label>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="reason in DEACTIVATE_REASONS"
              :key="reason"
              type="button"
              @click="deactivateReason = reason"
              class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer"
              :class="deactivateReason === reason
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-rose-300'"
            >
              {{ reason }}
            </button>
          </div>
        </div>

        <div class="space-y-1.5">
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300">Keterangan Tambahan (Opsional)</label>
          <textarea
            v-model="deactivateNote"
            rows="3"
            placeholder="Misal: Pindah ke SMAN 1 ..., mengundurkan diri tanggal ..., atau catatan kasus singkat..."
            class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-rose-500 focus:outline-none resize-none"
          ></textarea>
        </div>

        <p v-if="deactivateFeedback" class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-semibold">
          {{ deactivateFeedback }}
        </p>

        <div class="flex justify-end gap-2 pt-1">
          <button type="button" @click="closeDeactivateModal" :disabled="isUpdatingActiveStatus" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50">
            Batal
          </button>
          <button
            type="button"
            @click="confirmDeactivateUser"
            :disabled="isUpdatingActiveStatus"
            class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <i v-if="isUpdatingActiveStatus" class="fa-solid fa-spinner fa-spin"></i>
            <span>{{ isUpdatingActiveStatus ? 'Menyimpan...' : 'Nonaktifkan Akun' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL LULUSKAN ANGKATAN -->
    <div v-if="isGraduateModalOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]" @click.self="isGraduateModalOpen = false">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-amber-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 space-y-4">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
            <i class="fa-solid fa-graduation-cap"></i>
          </div>
          <div>
            <h3 class="font-bold text-base text-slate-900 dark:text-white">Luluskan Angkatan ke Alumni</h3>
            <p class="text-xs text-slate-500">Ubah seluruh akun siswa aktif pada angkatan terpilih menjadi Alumni (`user`).</p>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Pilih / Masukkan Nomor Angkatan</label>
          <input v-model.number="graduateAngkatan" type="number" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
        </div>
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" @click="isGraduateModalOpen = false" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer">Batal</button>
          <button type="button" @click="confirmGraduateCohort" :disabled="isGraduating" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50">
            {{ isGraduating ? 'Memproses...' : 'Ya, Luluskan Angkatan' }}
          </button>
        </div>
      </div>
    </div>

    <ConfirmModal ref="confirmModal" />
    <Toast ref="toast" />
    </div>
  </div>
</template>
