<script setup>
import { ref, watch, onUnmounted, nextTick } from 'vue'

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false
  },
  title: {
    type: String,
    default: 'Ambil Foto dengan Kamera'
  }
})

const emit = defineEmits(['close', 'capture', 'fallback-file'])

const videoRef = ref(null)
const canvasRef = ref(null)
const stream = ref(null)
const facingMode = ref('environment') // 'environment' | 'user'
const capturedDataUrl = ref('')
const capturedBlob = ref(null)
const errorMsg = ref('')
const isStarting = ref(false)

function stopStream() {
  if (stream.value) {
    stream.value.getTracks().forEach((t) => t.stop())
    stream.value = null
  }
}

async function startCamera() {
  stopStream()
  errorMsg.value = ''
  capturedDataUrl.value = ''
  capturedBlob.value = null
  isStarting.value = true

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    isStarting.value = false
    errorMsg.value = 'Browser tidak mendukung akses kamera langsung. Gunakan tombol pilih file kamera di bawah.'
    return
  }

  try {
    const mediaStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode.value },
        width: { ideal: 1280 },
        height: { ideal: 960 }
      },
      audio: false
    })
    stream.value = mediaStream
    await nextTick()
    if (videoRef.value) {
      videoRef.value.srcObject = mediaStream
      await videoRef.value.play().catch(() => {})
    }
  } catch (err) {
    errorMsg.value =
      err?.name === 'NotAllowedError'
        ? 'Izin kamera ditolak. Aktifkan izin kamera di browser atau gunakan unggah file.'
        : 'Kamera tidak ditemukan atau sedang dipakai aplikasi lain.'
  } finally {
    isStarting.value = false
  }
}

function switchCamera() {
  facingMode.value = facingMode.value === 'environment' ? 'user' : 'environment'
  startCamera()
}

function capturePhoto() {
  if (!videoRef.value || !canvasRef.value) return
  const video = videoRef.value
  const canvas = canvasRef.value
  const w = video.videoWidth || 1280
  const h = video.videoHeight || 720
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.drawImage(video, 0, 0, w, h)
  capturedDataUrl.value = canvas.toDataURL('image/jpeg', 0.9)
  canvas.toBlob(
    (blob) => {
      capturedBlob.value = blob
    },
    'image/jpeg',
    0.9
  )
}

function retakePhoto() {
  capturedDataUrl.value = ''
  capturedBlob.value = null
}

function confirmCapture() {
  if (!capturedBlob.value) return
  const file = new File([capturedBlob.value], `kamera-${Date.now()}.jpg`, {
    type: 'image/jpeg'
  })
  emit('capture', file)
  closeModal()
}

function closeModal() {
  stopStream()
  capturedDataUrl.value = ''
  capturedBlob.value = null
  errorMsg.value = ''
  emit('close')
}

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      startCamera()
    } else {
      stopStream()
    }
  }
)

onUnmounted(() => {
  stopStream()
})
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="isOpen"
        @click.self="closeModal"
        class="fixed inset-0 z-[95] bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
          <!-- Header -->
          <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center">
                <i class="fa-solid fa-camera text-sm"></i>
              </span>
              <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">
                {{ title }}
              </h3>
            </div>
            <button
              type="button"
              @click="closeModal"
              class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center cursor-pointer"
              aria-label="Tutup kamera"
            >
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <!-- Viewport Kamera / Preview -->
          <div class="p-4 space-y-4">
            <div class="relative rounded-2xl overflow-hidden bg-slate-950 aspect-[4/3] flex items-center justify-center border border-slate-200 dark:border-slate-800">
              <div v-if="isStarting" class="text-white/80 text-xs font-semibold flex flex-col items-center gap-2">
                <i class="fa-solid fa-spinner fa-spin text-xl"></i>
                <span>Membuka kamera...</span>
              </div>

              <div v-else-if="errorMsg" class="p-5 text-center space-y-3">
                <i class="fa-solid fa-video-slash text-3xl text-rose-400"></i>
                <p class="text-xs sm:text-sm text-slate-200 leading-relaxed">{{ errorMsg }}</p>
                <button
                  type="button"
                  @click="emit('fallback-file'); closeModal()"
                  class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  Pilih File / Kamera Bawaan
                </button>
              </div>

              <img
                v-else-if="capturedDataUrl"
                :src="capturedDataUrl"
                alt="Hasil tangkapan kamera"
                class="w-full h-full object-contain"
              />

              <video
                v-else
                ref="videoRef"
                autoplay
                playsinline
                muted
                class="w-full h-full object-cover"
              ></video>

              <!-- Tombol Ganti Kamera (Depan/Belakang) -->
              <button
                v-if="!errorMsg && !capturedDataUrl && !isStarting"
                type="button"
                @click="switchCamera"
                class="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-slate-900/70 hover:bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-xs cursor-pointer"
                title="Ganti kamera depan/belakang"
              >
                <i class="fa-solid fa-camera-rotate"></i>
                <span>Putar</span>
              </button>
            </div>

            <canvas ref="canvasRef" class="hidden"></canvas>

            <!-- Tombol Aksi -->
            <div class="flex items-center justify-between gap-2">
              <button
                type="button"
                @click="closeModal"
                class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>

              <div v-if="!errorMsg && !isStarting" class="flex items-center gap-2">
                <template v-if="capturedDataUrl">
                  <button
                    type="button"
                    @click="retakePhoto"
                    class="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <i class="fa-solid fa-rotate-left"></i>
                    <span>Ulangi</span>
                  </button>
                  <button
                    type="button"
                    @click="confirmCapture"
                    class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <i class="fa-solid fa-check"></i>
                    <span>Gunakan Foto Ini</span>
                  </button>
                </template>
                <button
                  v-else
                  type="button"
                  @click="capturePhoto"
                  class="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <i class="fa-solid fa-camera"></i>
                  <span>Ambil Foto</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
