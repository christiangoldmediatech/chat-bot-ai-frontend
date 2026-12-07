<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' })

const activeBot = useActiveBotStore()
</script>

<template>
  <JourneyBoardView :bot-id="activeBot.botId" :bots-loaded="activeBot.loaded" />
</template>
