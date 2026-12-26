<template>
  <img class="weather-mark" :src="src" alt="" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { conditionSymbolName, weatherSymbolUrl } from './symbols'
import type { TimeOfDay } from './types'

const props = defineProps<{
  code: number
  tod: TimeOfDay
}>()

const src = computed(() => weatherSymbolUrl(conditionSymbolName(props.code, props.tod)))
</script>

<style scoped>
.weather-mark {
  display: block;
  width: 1.15em;
  height: 1.15em;
  flex: none;
  object-fit: contain;
}
</style>
