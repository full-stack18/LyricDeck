<div align="center">
  <img src="./public/logo-lyricdeck.png" alt="LyricDeck Logo" width="110" />

  <h1>LyricDeck</h1>

  <p>
    Reproductor de música con letras sincronizadas (<code>.lrc</code>) en tiempo real, estética <strong>VS Code Dark Modern</strong>, efecto <em>typewriter</em> a 60 fps y modo grabación <code>16:9</code> / <code>9:16</code>.
  </p>

  <!-- Descomenta y reemplaza cuando lo despliegues -->
  <!-- <p><a href="https://tu-demo.vercel.app"><strong>Ver demo en vivo</strong></a></p> -->

  <p>
    <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest" />
    <img src="https://img.shields.io/badge/Web_Audio_API-181818?style=flat-square&logo=soundcharts&logoColor=38bdf8" alt="Web Audio API" />
  </p>
</div>

---

## Estado del proyecto

- **Frontend:** Completado con arquitectura modular en React + TypeScript y diseño adaptable (desktop y móvil).
- **Integraciones client-side:** Búsqueda automática de letras sincronizadas con **LRCLIB** y portadas de álbum mediante **iTunes Search API** (sin backend ni API keys).
- **Calidad y rendimiento:** `44/44` pruebas unitarias en verde con **Vitest**, `0` errores/warnings en **oxlint** y compilación limpia en Vite (`~383 ms`).

## Características principales

- **Modos IDE y Terminal:** Vista dividida estilo VS Code (`const lyrics = [...]` + consola `OUTPUT` / `TERMINAL` con historial interactivo) y modo Terminal independiente.
- **9 temas del editor:** Incluye **Dark Modern**, **Matrix** (con lluvia sutil de caracteres en `canvas`), **One Dark Pro**, **Tokyo Night**, **Dracula**, **Catppuccin Mocha**, **Monokai Pro**, **GitHub Light** y **Solarized Light**, con persistencia en `localStorage`.
- **Typewriter fluido a 60 fps:** Renderizado mediante `requestAnimationFrame` fuera del ciclo de render de React, sincronizado con audio real (`<audio>`) y respetando `prefers-reduced-motion`.
- **Búsqueda y sincronización inteligente:**
  - Carga automática de letras `.lrc` desde **LRCLIB** y portadas desde **iTunes Search API** puntuadas por coincidencia de título, artista y duración.
  - Editor de sincronización con **Offset** persistente por canción (`±0.1s`, `±0.5s`, `±1s`, `±5s`) y botón **"Fijar línea 1 aquí"** para audios con intro larga.
- **Visualizador y resplandor ambiental:** Onda fluida multicapa con **Web Audio API** en `<canvas>` HiDPI y *ambient glow* envolvente extraído del color dominante de la portada que pulsa suavemente con los graves.
- **Modo Grabación y Pantalla Completa:** Marcos limpios en **`16:9`** y **`9:16`** con controles auto-ocultables, barra de progreso minimalista, `MarqueeText` inteligente para títulos largos y atajo `F` para pantalla completa.

## Atajos de teclado

| Tecla | Acción |
| --- | --- |
| `R` | Entrar / salir del Modo Grabación |
| `F` | Activar / desactivar Pantalla Completa |
| `Espacio` | Reproducir / pausar audio |

## Instalación y uso local

```bash
# Clonar el repositorio
git clone [https://github.com/full-stack18/LyricDeck.git](https://github.com/full-stack18/LyricDeck.git)
cd LyricDeck

# Instalar dependencias
pnpm install

# Levantar en desarrollo
pnpm dev
```

## Scripts disponibles

```bash
pnpm run test    # Ejecuta las pruebas unitarias con Vitest
pnpm run lint    # Verifica reglas de código con oxlint
pnpm run build   # Compila TypeScript y genera el build de producción
```

## Autor

**Juan Pedro Chaupin Sota (Jdev)**  
[GitHub](https://github.com/full-stack18) · [Portafolio](https://jdev-portafolio.vercel.app)