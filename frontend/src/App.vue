<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router';
</script>

<template>
  <div class="layout">
    <aside class="sidebar">
      <h1 class="brand">Real Sky</h1>
      <nav>
        <RouterLink to="/">Dashboard</RouterLink>
        <RouterLink to="/properties">Properties</RouterLink>
        <RouterLink to="/customers">Customers</RouterLink>
        <RouterLink to="/equipment-sales">Equipment sales</RouterLink>
      </nav>
    </aside>
    <main class="content">
      <RouterView />
    </main>
  </div>
</template>
