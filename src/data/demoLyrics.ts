import { parseLrc, type ParsedLrc } from '../utils/lrcParser'

export const demoLrcRaw = `[ti:Frecuencia Nocturna]
[ar:Nexo Lunar]
[00:02.00]Se enciende la ciudad detrás del cristal
[00:06.50]Un pulso azul cruza la oscuridad
[00:11.20]Cada segundo dibuja un compás
[00:15.80]El ruido baja y nos deja escuchar
[00:20.40]Corre el tiempo en líneas de luz
[00:25.10]Sin mapa ni prisa, solo el ritmo y tú
[00:29.90]Donde termina la estática gris
[00:34.60]Empieza el eco que vuelve hacia mí
[00:39.20]Guardamos notas en la memoria
[00:44.00]Versos pequeños que cambian la historia
[00:48.80]Si el silencio tarda en responder
[00:53.50]Dale al play y vuelve a encender
[00:58.20]Entre sombras brilla la señal
[01:03.00]Como un faro limpio al final del dial`

export const demoLyrics: ParsedLrc = parseLrc(demoLrcRaw)
