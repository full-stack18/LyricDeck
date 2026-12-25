<div align="center">
  <img src="./public/logo-lyricdeck.png" alt="LyricDeck Logo" width="110" />

  <h1>LyricDeck</h1>

  <p>
    Reproductor de música con letras sincronizadas (<code>.lrc</code>) en tiempo real, estética <strong>VS Code Dark Modern</strong>, efecto <em>typewriter</em> a 60 fps y modo grabación <code>16:9</code> / <code>9:16</code>.
  </p>

  <p><a href="https://lyricdeck.vercel.app"><strong>Ver demo en vivo</strong></a></p>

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

- **Frontend:** Completado y desplegado en producción (100% *client-side*, sin backend ni API keys).
- **Integraciones:** Búsqueda automática de letras sincronizadas con **LRCLIB**, portadas oficiales vía **iTunes Search API** y lectura local de metadatos **ID3** (`title`, `artist`, `album` y portada de respaldo).
- **Calidad y rendimiento:** `83/83` pruebas unitarias en verde con **Vitest** (17 archivos), `0` errores/warnings en **oxlint** y compilación limpia en Vite (`~604 ms`).

## Características principales

- **Modos IDE y Terminal interactiva:** Vista dividida estilo VS Code (`OUTPUT` / `TERMINAL` con letra sincronizada en vivo) y consola de comandos desplegable (`>_ Shell`) con `play`, `pause`, `toggle`, `theme`, `lang`, `offset`, `trad`, `clear` y `help`.
- **9 temas y 5 lenguajes:** Temas **Dark Modern**, **Matrix** (lluvia en `canvas`), **One Dark Pro**, **Tokyo Night**, **Dracula**, **Catppuccin Mocha**, **Monokai Pro**, **GitHub Light** y **Solarized Light**. Sintaxis intercambiable entre **TypeScript**, **Python**, **Rust**, **C++** y **JSON**.
- **Typewriter a 60 fps y cursores personalizables:** Renderizado con `requestAnimationFrame`, cursores seleccionables (**Bloque**, **Línea fina**, **Subrayado** y **Neón**) y respeto a `prefers-reduced-motion`.
- **Pestañas de sesión y respaldo local:** Múltiples canciones abiertas tipo tabs con crossfade suave al cambiar, indicador de modificado (`●`), persistencia de letras/offset/traducciones en `localStorage` y **Exportar / Importar sesión** (`.lyricdeck.json`).
- **Traducción en paralelo opcional:** Comentarios de traducción (`// ...` o `# ...`) activables desde el editor.
- **Modo Grabación y 7 efectos de marco:** Marcos limpios en **`16:9`** y **`9:16`** con **Resplandor**, **Aurora**, **Borde Neón**, **Blur de portada**, **CRT / Scanlines**, **Partículas** reactivas a los graves y **Minimalista**.
- **Poster PNG ("Share Lyric"):** Exporta tarjetas en alta resolución (`1080×1350` o `1200×675`) de 1 a 5 versos consecutivos en diseño **Clásico** o **Lateral**.
- **Notificaciones estilo VS Code:** Toasts discretos para cambios de tema, offset, metadatos ID3, sesiones y descargas.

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