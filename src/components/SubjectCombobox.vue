<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  modelValue: {
    type: [String, Number],
    default: ''
  },
  subjects: {
    type: Array,
    default: () => []
  },
  disabledIds: {
    type: [Set, Array],
    default: () => new Set()
  },
  allowAll: {
    type: Boolean,
    default: false
  },
  allLabel: {
    type: String,
    default: 'Semua Mapel (Rata-Rata Total)'
  },
  placeholder: {
    type: String,
    default: '-- Pilih Mata Pelajaran --'
  },
  disabled: {
    type: Boolean,
    default: false
  },
  size: {
    type: String,
    default: 'md' // 'sm' | 'md'
  },
  activeHighlight: {
    type: Boolean,
    default: false
  },
  id: {
    type: String,
    default: undefined
  }
})

const emit = defineEmits(['update:modelValue', 'change'])

const isOpen = ref(false)
const searchQuery = ref('')
const highlightedIndex = ref(0)
const triggerRef = ref(null)
const dropdownRef = ref(null)
const searchInputRef = ref(null)
const dropdownStyle = ref({})

const disabledIdSet = computed(() => {
  if (props.disabledIds instanceof Set) return props.disabledIds
  return new Set(props.disabledIds || [])
})

// Urutkan mata pelajaran secara alfabetis A-Z
const sortedSubjects = computed(() => {
  return [...(props.subjects || [])].sort((a, b) =>
    (a?.name || '').localeCompare(b?.name || '', 'id', { sensitivity: 'base' })
  )
})

const selectedSubject = computed(() => {
  if (props.allowAll && String(props.modelValue) === 'ALL') return null
  return sortedSubjects.value.find((s) => String(s.id) === String(props.modelValue)) || null
})

const displayText = computed(() => {
  if (props.allowAll && String(props.modelValue) === 'ALL') return props.allLabel
  if (selectedSubject.value) return selectedSubject.value.name
  return props.placeholder
})

const isPlaceholderShown = computed(() => {
  if (props.allowAll && String(props.modelValue) === 'ALL') return false
  return !selectedSubject.value
})

const filteredOptions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = []

  if (props.allowAll) {
    if (!q || props.allLabel.toLowerCase().includes(q) || 'semua'.includes(q)) {
      list.push({ id: 'ALL', name: props.allLabel, isAll: true, isDisabled: false })
    }
  }

  for (const s of sortedSubjects.value) {
    if (q && !(s.name || '').toLowerCase().includes(q)) continue
    const isCurrent = String(props.modelValue) === String(s.id)
    const isDisabled = !isCurrent && disabledIdSet.value.has(s.id)
    list.push({
      ...s,
      isAll: false,
      isDisabled
    })
  }

  return list
})

function updateDropdownPosition() {
  if (!triggerRef.value) return
  const rect = triggerRef.value.getBoundingClientRect()
  const viewportHeight = window.innerHeight
  const dropdownMaxHeight = 290
  const spaceBelow = viewportHeight - rect.bottom
  const openUpward = spaceBelow < dropdownMaxHeight && rect.top > spaceBelow

  const minWidth = Math.max(rect.width, 240)
  const left = Math.min(rect.left, window.innerWidth - minWidth - 8)

  dropdownStyle.value = {
    position: 'fixed',
    left: `${Math.max(8, left)}px`,
    width: `${minWidth}px`,
    zIndex: 9999,
    ...(openUpward
      ? { bottom: `${viewportHeight - rect.top + 4}px` }
      : { top: `${rect.bottom + 4}px` })
  }
}

async function openDropdown() {
  if (props.disabled) return
  isOpen.value = true
  searchQuery.value = ''
  highlightedIndex.value = 0
  updateDropdownPosition()
  await nextTick()
  searchInputRef.value?.focus()
}

function closeDropdown() {
  isOpen.value = false
  searchQuery.value = ''
}

function toggleDropdown() {
  if (isOpen.value) {
    closeDropdown()
  } else {
    openDropdown()
  }
}

function selectOption(option) {
  if (!option || option.isDisabled) return
  emit('update:modelValue', option.id)
  emit('change', option.id)
  closeDropdown()
}

function handleKeydown(e) {
  if (!isOpen.value) {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      openDropdown()
    }
    return
  }

  if (e.key === 'Escape') {
    e.preventDefault()
    closeDropdown()
    triggerRef.value?.focus()
    return
  }

  const options = filteredOptions.value
  if (!options.length) return

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    let next = highlightedIndex.value + 1
    while (next < options.length && options[next].isDisabled) next++
    if (next < options.length) highlightedIndex.value = next
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    let prev = highlightedIndex.value - 1
    while (prev >= 0 && options[prev].isDisabled) prev--
    if (prev >= 0) highlightedIndex.value = prev
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const target = options[highlightedIndex.value]
    if (target && !target.isDisabled) {
      selectOption(target)
    }
  }
}

function handleClickOutside(e) {
  if (!isOpen.value) return
  const clickedTrigger = triggerRef.value?.contains(e.target)
  const clickedDropdown = dropdownRef.value?.contains(e.target)
  if (!clickedTrigger && !clickedDropdown) {
    closeDropdown()
  }
}

watch(searchQuery, () => {
  const firstEnabled = filteredOptions.value.findIndex((o) => !o.isDisabled)
  highlightedIndex.value = firstEnabled >= 0 ? firstEnabled : 0
})

onMounted(() => {
  document.addEventListener('mousedown', handleClickOutside)
  window.addEventListener('resize', updateDropdownPosition)
  window.addEventListener('scroll', updateDropdownPosition, true)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside)
  window.removeEventListener('resize', updateDropdownPosition)
  window.removeEventListener('scroll', updateDropdownPosition, true)
})
</script>

<template>
  <div class="relative w-full">
    <button
      :id="id"
      ref="triggerRef"
      type="button"
      :disabled="disabled"
      @click="toggleDropdown"
      @keydown="handleKeydown"
      class="w-full flex items-center justify-between gap-2 text-left transition-colors focus:outline-none disabled:opacity-75 disabled:cursor-not-allowed"
      :class="[
        size === 'sm'
          ? 'px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-1 focus:ring-[#0284C7]'
          : 'px-3 py-2.5 rounded-xl text-sm font-medium bg-white dark:bg-slate-800 border focus:border-[#0284C7] focus:ring-4 focus:ring-sky-600/15',
        size === 'md' && activeHighlight
          ? 'border-[#0284C7] text-[#0369A1] dark:text-sky-300 font-semibold'
          : size === 'md'
            ? 'border-[#CBD5E1] dark:border-slate-700 text-slate-800 dark:text-slate-200'
            : '',
        isPlaceholderShown ? 'text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'
      ]"
    >
      <span class="truncate">{{ displayText }}</span>
      <i
        class="fa-solid fa-chevron-down text-[10px] text-slate-400 shrink-0 transition-transform duration-150"
        :class="{ 'rotate-180': isOpen }"
      ></i>
    </button>

    <Teleport to="body">
      <div
        v-if="isOpen"
        ref="dropdownRef"
        :style="dropdownStyle"
        @keydown="handleKeydown"
        class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden"
      >
        <!-- Search Box + Indikator Urut A-Z -->
        <div class="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex items-center gap-1.5">
          <div class="relative flex-1">
            <i class="fa-solid fa-magnifying-glass text-[11px] text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
            <input
              ref="searchInputRef"
              v-model="searchQuery"
              type="text"
              placeholder="Cari mata pelajaran..."
              class="w-full pl-7 pr-6 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
            />
            <button
              v-if="searchQuery"
              type="button"
              @click="searchQuery = ''; searchInputRef?.focus()"
              class="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
              title="Hapus pencarian"
            >
              <i class="fa-solid fa-xmark text-[11px]"></i>
            </button>
          </div>
          <span
            class="px-1.5 py-1 rounded-md bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 text-[10px] font-bold border border-sky-200/80 dark:border-sky-800 shrink-0"
            title="Diurutkan A-Z"
          >
            A-Z
          </span>
        </div>

        <!-- Daftar Opsi -->
        <ul class="max-h-56 overflow-y-auto py-1 divide-y divide-slate-50 dark:divide-slate-800/60">
          <li v-if="filteredOptions.length === 0" class="px-3 py-4 text-center text-xs text-slate-400">
            Mata pelajaran tidak ditemukan.
          </li>
          <li
            v-for="(option, idx) in filteredOptions"
            :key="option.id"
          >
            <button
              type="button"
              :disabled="option.isDisabled"
              @click="selectOption(option)"
              @mouseenter="!option.isDisabled && (highlightedIndex = idx)"
              class="w-full px-3 py-2 text-left text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors"
              :class="[
                option.isDisabled
                  ? 'opacity-45 cursor-not-allowed text-slate-400 dark:text-slate-500'
                  : String(modelValue) === String(option.id)
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 font-semibold'
                    : highlightedIndex === idx
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              ]"
            >
              <span class="truncate">{{ option.name }}</span>
              <span v-if="option.isDisabled" class="text-[10px] font-semibold text-slate-400 shrink-0">
                Dipilih
              </span>
              <i
                v-else-if="String(modelValue) === String(option.id)"
                class="fa-solid fa-check text-[11px] text-[#0284C7] dark:text-sky-400 shrink-0"
              ></i>
            </button>
          </li>
        </ul>
      </div>
    </Teleport>
  </div>
</template>
