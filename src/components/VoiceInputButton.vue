<template>
  <div class="inline-flex flex-col items-end gap-1.5 max-w-full">
    <button
      type="button"
      @click="toggleListening"
      :title="buttonTitle"
      class="px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer select-none active:scale-95"
      :class="buttonClass"
    >
      <span
        v-if="isListening"
        class="w-2 h-2 rounded-full bg-rose-500 animate-ping shrink-0"
        aria-hidden="true"
      ></span>
      <i
        class="fa-solid text-xs shrink-0"
        :class="isListening ? 'fa-stop' : 'fa-microphone'"
        aria-hidden="true"
      ></i>
      <span>{{ isListening ? 'Hentikan Suara' : 'Dikte Suara' }}</span>
    </button>

    <!-- Live Interim Preview saat sedang berbicara -->
    <div
      v-if="isListening && interimText"
      class="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-200 max-w-xs sm:max-w-sm shadow-2xs italic"
    >
      <i class="fa-solid fa-wave-square mr-1.5 text-rose-500"></i>
      <span>{{ interimText }}</span>
    </div>
  </div>
</template>

<script>
// Pastikan hanya satu mikrofon aktif di satu waktu di seluruh halaman
let stopCurrentlyActiveMic = null
</script>

<script setup>
import { computed, onUnmounted, ref } from 'vue'

const props = defineProps({
  accent: {
    type: String,
    default: 'emerald' // 'emerald' | 'rose' | 'sky'
  },
  lang: {
    type: String,
    default: 'id-ID'
  }
})

const emit = defineEmits(['transcript', 'error'])

const isListening = ref(false)
const interimText = ref('')
let recognition = null
let lastFinalIndex = -1

const SpeechRecognitionCtor =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition || null
    : null

const isSupported = computed(() => Boolean(SpeechRecognitionCtor))

const buttonTitle = computed(() => {
  if (!isSupported.value) {
    return 'Dikte suara belum didukung di browser ini (gunakan Chrome, Edge, atau Safari).'
  }
  return isListening.value
    ? 'Klik untuk menghentikan dikte suara'
    : 'Isi kolom ini menggunakan suara (Bahasa Indonesia)'
})

const buttonClass = computed(() => {
  if (!isSupported.value) {
    return 'bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700'
  }
  if (isListening.value) {
    return 'bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-500/30 hover:bg-rose-700'
  }
  if (props.accent === 'rose') {
    return 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
  }
  if (props.accent === 'sky') {
    return 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
  }
  return 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
})

function stopListening() {
  if (recognition) {
    try {
      recognition.stop()
    } catch {
      // ignore if already stopped
    }
  }
  isListening.value = false
  interimText.value = ''
  if (stopCurrentlyActiveMic === stopListening) {
    stopCurrentlyActiveMic = null
  }
}

function startListening() {
  if (!SpeechRecognitionCtor) {
    emit('error', 'Browser ini belum mendukung fitur dikte suara. Gunakan Google Chrome, Edge, atau Safari.')
    return
  }

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    emit('error', 'Fitur mikrofon membutuhkan koneksi HTTPS atau localhost.')
    return
  }

  if (stopCurrentlyActiveMic && stopCurrentlyActiveMic !== stopListening) {
    stopCurrentlyActiveMic()
  }

  try {
    recognition = new SpeechRecognitionCtor()
    recognition.lang = props.lang
    recognition.interimResults = true
    recognition.continuous = true
    lastFinalIndex = -1
    interimText.value = ''

    recognition.onstart = () => {
      isListening.value = true
      stopCurrentlyActiveMic = stopListening
    }

    recognition.onresult = (event) => {
      let currentInterim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i]
        const text = (res[0]?.transcript || '').trim()
        if (!text) continue

        if (res.isFinal) {
          if (i > lastFinalIndex) {
            lastFinalIndex = i
            emit('transcript', text)
          }
        } else {
          currentInterim += (currentInterim ? ' ' : '') + text
        }
      }
      interimText.value = currentInterim
    }

    recognition.onerror = (event) => {
      const code = event?.error
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        emit('error', 'Izin mikrofon ditolak. Aktifkan izin mikrofon di pengaturan browser Anda.')
      } else if (code === 'audio-capture') {
        emit('error', 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.')
      } else if (code === 'network') {
        emit('error', 'Koneksi internet diperlukan untuk pengenalan suara.')
      } else if (code !== 'no-speech' && code !== 'aborted') {
        emit('error', 'Pengenalan suara terhenti: ' + code)
      }
      stopListening()
    }

    recognition.onend = () => {
      isListening.value = false
      interimText.value = ''
      if (stopCurrentlyActiveMic === stopListening) {
        stopCurrentlyActiveMic = null
      }
    }

    recognition.start()
  } catch (err) {
    emit('error', 'Gagal memulai mikrofon: ' + (err?.message || 'Terjadi kesalahan'))
    stopListening()
  }
}

function toggleListening() {
  if (isListening.value) {
    stopListening()
  } else {
    startListening()
  }
}

onUnmounted(() => {
  if (isListening.value) {
    stopListening()
  }
})
</script>
