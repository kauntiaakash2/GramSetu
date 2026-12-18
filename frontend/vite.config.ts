import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig({resolve:{alias:{'@':new URL('./src',import.meta.url).pathname}},plugins:[react(),tailwindcss()],server:{host:'127.0.0.1',strictPort:true}})
