<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' })

const activeBot = useActiveBotStore()
</script>

<template>
  <FollowupsView :bot-id="activeBot.botId" :bots-loaded="activeBot.loaded" />
</template>
