export const VIOLATION_CATEGORIES = [
  {
    id: 'I',
    name: 'KEPRIBADIAN (PERILAKU)',
    color: 'rose',
    subcategories: [
      {
        id: 'I.A',
        name: 'KETERTIBAN',
        items: [
          { code: 'I.A.1', label: 'Makan dan minum di dalam kelas saat berlangsungnya pelajaran', points: 2 },
          { code: 'I.A.2', label: 'Membuang sampah tidak pada tempatnya', points: 2 },
          { code: 'I.A.3', label: 'Kecepatan berkendaraan di lingkungan sekolah melebihi 15 km/jam', points: 2 },
          { code: 'I.A.4', label: 'TIDAK MENGERJAKAN Tugas', points: 2 },
          { code: 'I.A.5', label: 'Memarkir sepeda motor pada jam efektif di luar lingkungan sekolah', points: 5 },
          { code: 'I.A.6', label: 'Membuat keributan dan kegaduhan dalam kelas pada saat KBM', points: 5 },
          { code: 'I.A.7', label: 'Membawa barang yang tidak ada kaitannya dengan proses KBM', points: 5 },
          { code: 'I.A.8', label: 'Meninggalkan buku paket perpustakaan dan lainnya di kelas', points: 5 },
          { code: 'I.A.9', label: 'Menggunakan HP selama KBM (kecuali seijin guru kelas)', points: 5 },
          { code: 'I.A.10', label: 'Motor dengan knalpot brong, tanpa spion, atau tanpa lampu', points: 5 },
          { code: 'I.A.11', label: 'Bertengkar dengan teman di lingkungan sekolah', points: 10 },
          { code: 'I.A.12', label: 'Berada di kantin pada waktu jam KBM', points: 10 },
          { code: 'I.A.13', label: 'Melakukan kecurangan saat ulangan atau ujian (ringan)', points: 10 },
          { code: 'I.A.14', label: 'Masuk atau keluar lingkungan sekolah tidak melalui pintu yang disediakan', points: 15 },
          { code: 'I.A.15', label: 'Merusak barang milik sekolah, guru, karyawan, atau siswa', points: 15 },
          { code: 'I.A.16', label: 'Mengotori, mencoret-coret, merusak fasilitas milik sekolah', points: 20 },
          { code: 'I.A.17', label: 'Memalsukan surat ijin', points: 20 },
          { code: 'I.A.18', label: 'Menghilangkan barang milik sekolah, guru, karyawan, atau siswa', points: 25 },
          { code: 'I.A.19', label: 'Melakukan kecurangan saat ulangan atau ujian (berat)', points: 25 },
          { code: 'I.A.20', label: 'Mencuri barang milik sekolah, guru, karyawan, atau siswa', points: 50 },
          { code: 'I.A.21', label: 'Melakukan perbuatan di luar sekolah yang mencemarkan nama sekolah', points: 50 },
          { code: 'I.A.22', label: 'Melakukan perbuatan ASUSILA di luar dan atau di dalam sekolah', points: 100 }
        ]
      },
      {
        id: 'I.B',
        name: 'ROKOK',
        items: [
          { code: 'I.B.1', label: 'Menghisap rokok dalam bentuk apapun di luar sekolah dan masih berseragam sekolah', points: 25 },
          { code: 'I.B.2', label: 'Membawa atau menghisap rokok dalam bentuk apapun di lingkungan sekolah', points: 50 }
        ]
      },
      {
        id: 'I.C',
        name: 'BUKU ATAU FILE',
        items: [
          { code: 'I.C.1', label: 'Membawa atau menjual belikan buku/file terlarang', points: 50 },
          { code: 'I.C.2', label: 'Menyimpan file pornografi/pornoaksi di HP atau PC', points: 50 },
          { code: 'I.C.3', label: 'Memperlihatkan hal tentang pornografi/pornoaksi kepada teman', points: 50 }
        ]
      },
      {
        id: 'I.D',
        name: 'SENJATA',
        items: [
          { code: 'I.D.1', label: 'Membawa atau memperjual belikan senjata tajam di sekolah', points: 50 },
          { code: 'I.D.2', label: 'Menggunakan senjata tajam untuk mengancam dan atau melukai terhadap orang lain', points: 100 }
        ]
      },
      {
        id: 'I.E',
        name: 'NARKOBA / MIRASANTIKA',
        items: [
          { code: 'I.E.1', label: 'Membawa atau menggunakan narkoba/mirasantika di sekolah', points: 100 },
          { code: 'I.E.2', label: 'Memperjual belikan narkoba/mirasantika di dalam atau di luar lingkungan sekolah', points: 100 }
        ]
      },
      {
        id: 'I.F',
        name: 'PERKELAHIAN',
        items: [
          { code: 'I.F.1', label: 'Perkelahian di dalam atau di luar lingkungan sekolah', points: 75 }
        ]
      },
      {
        id: 'I.G',
        name: 'PENISTAAN TERHADAP KEPALA SEKOLAH, GURU, DAN KARYAWAN',
        items: [
          { code: 'I.G.1', label: 'Penistaan dengan ucapan, tulisan, ancaman atau media sosial', points: 75 },
          { code: 'I.G.2', label: 'Penistaan disertai dengan aksi anarkis', points: 100 }
        ]
      }
    ]
  },
  {
    id: 'II',
    name: 'KERAJINAN',
    color: 'amber',
    subcategories: [
      {
        id: 'II.A',
        name: 'KETERLAMBATAN',
        items: [
          { code: 'II.A.1', label: 'Terlambat masuk kelas', points: 5 },
          { code: 'II.A.2', label: 'Ijin keluar kelas saat KBM dan tidak kembali lagi (kecuali dispensasi)', points: 30 },
          { code: 'II.A.3', label: 'Pulang tanpa ijin (bolos)', points: 50 }
        ]
      },
      {
        id: 'II.B',
        name: 'KEHADIRAN',
        items: [
          { code: 'II.B.1', label: 'Siswa tidak masuk karena sakit tanpa keterangan tertulis dari wali murid atau dokter', points: 5 },
          { code: 'II.B.2', label: 'Siswa tidak masuk karena ijin tanpa keterangan tertulis', points: 10 },
          { code: 'II.B.3', label: 'Siswa tidak masuk karena pintu gerbang telah ditutup', points: 15 },
          { code: 'II.B.4', label: 'Siswa tidak masuk tanpa keterangan', points: 15 },
          { code: 'II.B.5', label: 'Siswa tidak mengikuti KBM tanpa keterangan', points: 20 },
          { code: 'II.B.6', label: 'Siswa keluar kelas saat KBM berlangsung tanpa ijin', points: 30 }
        ]
      }
    ]
  },
  {
    id: 'III',
    name: 'KERAPIAN',
    color: 'sky',
    subcategories: [
      {
        id: 'III.A',
        name: 'PAKAIAN',
        items: [
          { code: 'III.A.1', label: 'Memakai seragam tidak rapi sesuai ketentuan', points: 5 },
          { code: 'III.A.2', label: 'Siswa putri memakai seragam yang ketat dan tidak sesuai ketentuan', points: 5 },
          { code: 'III.A.3', label: 'Tidak memakai atribut seragam sesuai ketentuan di lingkungan sekolah', points: 15 },
          { code: 'III.A.4', label: 'Memakai seragam tidak sesuai dengan hari penggunaan yang telah ditentukan', points: 5 },
          { code: 'III.A.5', label: 'Tidak memakai almamater saat upacara bendera', points: 5 },
          { code: 'III.A.6', label: 'Memakai sepatu tidak sesuai ketentuan', points: 5 },
          { code: 'III.A.7', label: 'Memakai atribut selain atribut sekolah di lingkungan sekolah', points: 25 },
          { code: 'III.A.8', label: 'Siswa putri memakai perhiasan yang berlebihan', points: 10 },
          { code: 'III.A.9', label: 'Siswa putri memakai make-up berlebihan', points: 10 },
          { code: 'III.A.10', label: 'Siswa putra bertatto dan atau memakai perhiasan', points: 10 }
        ]
      },
      {
        id: 'III.B',
        name: 'RAMBUT',
        items: [
          { code: 'III.B.1', label: 'Panjang atau potongan rambut tidak sesuai ketentuan', points: 10 },
          { code: 'III.B.2', label: 'Menggunakan pewarna rambut (kecuali hitam)', points: 10 }
        ]
      }
    ]
  }
]

export const FLAT_VIOLATION_ITEMS = VIOLATION_CATEGORIES.flatMap((cat) =>
  cat.subcategories.flatMap((sub) =>
    sub.items.map((item) => ({
      ...item,
      categoryId: cat.id,
      categoryName: cat.name,
      subcategoryId: sub.id,
      subcategoryName: sub.name
    }))
  )
)

export const FOLLOW_UP_PRESETS = [
  'Pembinaan lisan & peringatan',
  'Membuat surat pernyataan bermaterai',
  'Pembersihan / penertiban langsung di sekolah',
  'Pemanggilan orang tua / wali murid',
  'Konseling lanjutan dengan Guru BK',
  'Koordinasi dengan Wali Kelas & Kesiswaan',
  'Skorsing / pembinaan khusus'
]

export function getPointSeverityMeta(points) {
  const p = Number(points) || 0
  if (p >= 50) {
    return {
      level: 'berat',
      label: 'Berat',
      badge: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800'
    }
  }
  if (p >= 15) {
    return {
      level: 'sedang',
      label: 'Sedang',
      badge: 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800'
    }
  }
  return {
    level: 'ringan',
    label: 'Ringan',
    badge: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800'
  }
}

// Satu kejadian bisa memuat beberapa jenis pelanggaran (kolom violation_items berisi daftar item).
// Data lama tanpa violation_items dianggap kejadian dengan satu pelanggaran.
export function getViolationItems(record) {
  if (!record) return []
  if (Array.isArray(record.violation_items) && record.violation_items.length > 0) {
    return record.violation_items
  }
  if (!record.violation_code) return []
  return [
    {
      code: record.violation_code,
      label: record.violation_label,
      points: Number(record.points) || 0,
      category_id: record.category_id,
      category_name: record.category_name,
      subcategory_id: record.subcategory_id,
      subcategory_name: record.subcategory_name
    }
  ]
}
