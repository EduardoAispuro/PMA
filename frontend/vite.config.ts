import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

//Proxy para frontend → backend
//Cuando hagas peticiones desde React, si usas fetch("http://localhost:8000/...") funciona en tu máquina, pero en el contenedor deberías apuntar al nombre del servicio de docker (backend:8000).
//Lo más práctico es configurar un proxy en Vite para desarrollo.

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Permite acceder desde dominios públicos (ngrok) para pruebas en móvil
    // Puedes agregar tu subdominio específico de ngrok aquí o usar patrones.
    // Nota: Vite valida el header Host para prevenir DNS rebinding.
    allowedHosts: [
      'localhost',
      '127.0.0.1',
      // Agrega aquí cada host que necesites permitir (sin regex)
      'b0437d3fb66a.ngrok-free.app',
      'b8afc5aa8fc4.ngrok-free.app',
      // Si ngrok te da un nuevo subdominio, añádelo aquí también
      // 'xxxxxx.ngrok-free.app',
      // 'yyyyyy.ngrok.io',
    ],
    proxy: {
      '/api': {
        target: 'http://backend:8000',
        changeOrigin: true,
        // Importante: no reescribir el path para mantener el prefijo /api que espera FastAPI
      }
    }
  }
})

//Con esto, en el frontend puedes hacer:
//fetch('/api/users')
//y el proxy lo redirigirá a http://backend:8000/users
