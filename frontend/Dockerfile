# Imagen base con Node.js
FROM node:20-alpine

# Crear directorio de trabajo
WORKDIR /app

# Copiar package.json y lock (mejor cache de dependencias)
COPY package*.json ./

# Instalar dependencias
RUN npm install

# Copiar todo el proyecto
COPY . .

# Exponer el puerto que usa Vite (5173 por defecto)
EXPOSE 5173

# Ejecutar Vite en modo dev y accesible desde fuera
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
