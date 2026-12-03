<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  modelValue: {
    type: [String, Number, Boolean],
    default: ''
  },
  options: {
    type: Array,
    default: () => []
  },
  placeholder: {
    type: String,
    default: '-- Pilih --'
  },
  searchable: {
    type: [Boolean, String],
    default: 'auto' // true | false | 'auto' (>= 7 opsi)
  },
  searchPlaceholder: {
    type: String,
    default: 'Cari pilihan...'
  },
  sortAz: {
    type: Boolean,
    default: false
  },
  disabled: {
    type: Boolean,
    default: false
  },
  size: {
    type: String,
    default: 'md' // 'sm' | 'md'
  },
  icon: {
    type: String,
    default: ''
  },
  activeHighlight: {
    type: Boolean,
    default: false
  },
  triggerClass: {
    type: String,
    default: ''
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

const normalizedOptions = computed(() => {
  const mapped = (props.options || []).map((opt) => {
    if (opt !== null && typeof opt === 'object') {
      return {
        value: opt.value,
        label: String(opt.label ?? opt.value ?? ''),
        disabled: Boolean(opt.disabled)
      }
    }
    return {
      value: opt,
      label: String(opt ?? ''),
      disabled: false
    }
  })

  if (props.sortAz) {
    return [...mapped].sort((a, b) =>
      a.label.localeCompare(b.label, 'id', { sensitivity: 'base' })
    )
  }
  return mapped
})

const showSearch = computed(() => {
  if (props.searchable === true) return true
  if (props.searchable === false) return false
  return normalizedOptions.value.length >= 7
})

const selectedOption = computed(() => {
  return normalizedOptions.value.find(
    (opt) => String(opt.value) === String(props.modelValue)
  ) || null
})

const displayText = computed(() => {
  if (selectedOption.value) return selectedOption.value.label
  return props.placeholder
})

const filteredOptions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return normalizedOptions.value
  return normalizedOptions.value.filter((opt) =>
    opt.label.toLowerCase().includes(q)
  )
})

function updateDropdownPosition() {
  if (!triggerRef.value) return
  const rect = triggerRef.value.getBoundingClientRect()
  const viewportHeight = window.innerHeight
  const dropdownMaxHeight = showSearch.value ? 290 : 240
  const spaceBelow = viewportHeight - rect.bottom
  const openUpward = spaceBelow < dropdownMaxHeight && rect.top > spaceBelow

  const minWidth = Math.max(rect.width, 190)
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
  const currentIdx = normalizedOptions.value.findIndex(
    (opt) => String(opt.value) === String(props.modelValue) && !opt.disabled
  )
  highlightedIndex.value = currentIdx >= 0 ? currentIdx : 0
  updateDropdownPosition()
  await nextTick()
  if (showSearch.value) {
    searchInputRef.value?.focus()
  }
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
  if (!option || option.disabled) return
  emit('update:modelValue', option.value)
  emit('change', option.value)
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

  const opts = filteredOptions.value
  if (!opts.length) return

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    let next = highlightedIndex.value + 1
    while (next < opts.length && opts[next].disabled) next++
    if (next < opts.length) highlightedIndex.value = next
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    let prev = highlightedIndex.value - 1
    while (prev >= 0 && opts[prev].disabled) prev--
    if (prev >= 0) highlightedIndex.value = prev
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const target = opts[highlightedIndex.value]
    if (target && !target.disabled) {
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
  const firstEnabled = filteredOptions.value.findIndex((o) => !o.disabled)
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
      class="w-full flex items-center justify-between gap-2 text-left transition-all focus:outline-none cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
      :class="[
        size === 'sm'
          ? 'px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-[#0284C7]/40 focus:border-[#0284C7]'
          : 'px-3.5 py-2.5 rounded-xl text-sm font-medium bg-white dark:bg-slate-800 border focus:border-[#0284C7] focus:ring-4 focus:ring-sky-600/15',
        activeHighlight
          ? 'border-[#0284C7] text-[#0369A1] dark:text-sky-300 font-semibold'
          : size === 'md'
            ? 'border-[#CBD5E1] dark:border-slate-700 text-slate-800 dark:text-slate-100'
            : 'text-slate-800 dark:text-slate-100',
        !selectedOption ? 'text-slate-400 dark:text-slate-500' : '',
        triggerClass
      ]"
    >
      <span class="flex items-center gap-2 min-w-0 flex-1">
        <i v-if="icon" :class="[icon, 'text-slate-400 text-xs sm:text-sm shrink-0']" aria-hidden="true"></i>
        <span class="truncate">{{ displayText }}</span>
      </span>
      <i
        class="fa-solid fa-chevron-down text-[10px] text-slate-400 shrink-0 transition-transform duration-150"
        :class="{ 'rotate-180 text-[#0284C7]': isOpen }"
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
        <!-- Kolom Pencarian (otomatis muncul jika opsi >= 7 atau searchable=true) -->
        <div
          v-if="showSearch"
          class="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex items-center gap-1.5"
        >
          <div class="relative flex-1">
            <i class="fa-solid fa-magnifying-glass text-[11px] text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
            <input
              ref="searchInputRef"
              v-model="searchQuery"
              type="text"
              :placeholder="searchPlaceholder"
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
            v-if="sortAz"
            class="px-1.5 py-1 rounded-md bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 text-[10px] font-bold border border-sky-200/80 dark:border-sky-800 shrink-0"
            title="Diurutkan A-Z"
          >
            A-Z
          </span>
        </div>

        <!-- Daftar Opsi -->
        <ul class="max-h-56 overflow-y-auto py-1 divide-y divide-slate-50 dark:divide-slate-800/60">
          <li v-if="filteredOptions.length === 0" class="px-3 py-4 text-center text-xs text-slate-400">
            Pilihan tidak ditemukan.
          </li>
          <li v-for="(option, idx) in filteredOptions" :key="String(option.value)">
            <button
              type="button"
              :disabled="option.disabled"
              @click="selectOption(option)"
              @mouseenter="!option.disabled && (highlightedIndex = idx)"
              class="w-full px-3 py-2 text-left text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors"
              :class="[
                option.disabled
                  ? 'opacity-45 cursor-not-allowed text-slate-400 dark:text-slate-500'
                  : String(modelValue) === String(option.value)
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 font-semibold'
                    : highlightedIndex === idx
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              ]"
            >
              <span class="truncate">{{ option.label }}</span>
              <i
                v-if="String(modelValue) === String(option.value) && !option.disabled"
                class="fa-solid fa-check text-[11px] text-[#0284C7] dark:text-sky-400 shrink-0"
              ></i>
            </button>
          </li>
        </ul>
      </div>
    </Teleport>
  </div>
</template>
