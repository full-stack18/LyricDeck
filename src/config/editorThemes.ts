export type EditorThemeId =
  | 'dark-modern'
  | 'matrix'
  | 'one-dark-pro'
  | 'tokyo-night'
  | 'dracula'
  | 'catppuccin-mocha'
  | 'monokai-pro'
  | 'gambit-kinetic'
  | 'github-light'
  | 'solarized-light'
  | 'gambit-light'

export type EditorThemeTone = 'dark' | 'light'

export interface EditorThemeCssVars {
  '--editor-bg': string
  '--editor-header-bg': string
  '--editor-panel-bg': string
  '--editor-tab-active-bg': string
  '--editor-tab-active-fg': string
  '--editor-tab-accent': string
  '--editor-border': string
  '--editor-border-subtle': string
  '--editor-line-num': string
  '--editor-line-num-past': string
  '--editor-line-num-active': string
  '--editor-active-row-bg': string
  '--editor-hover-row-bg': string
  '--editor-active-bar': string
  '--editor-text': string
  '--editor-text-secondary': string
  '--editor-text-muted': string
  '--editor-keyword': string
  '--editor-identifier': string
  '--editor-operator': string
  '--editor-bracket': string
  '--editor-string': string
  '--editor-string-active': string
  '--editor-cursor': string
  '--editor-cursor-glow': string
  '--editor-output-prompt': string
  '--editor-output-status': string
  '--editor-output-text': string
  '--editor-output-active': string
  '--editor-active-glow': string
  '--editor-badge-bg': string
  '--editor-badge-fg': string
  '--editor-focus-ring': string
  '--editor-selection-bg': string
  '--editor-selection-fg': string
}

export interface EditorTheme {
  id: EditorThemeId
  name: string
  tone: EditorThemeTone
  hasRainEffect?: boolean
  preview: {
    bg: string
    accent: string
    keyword: string
    string: string
  }
  cssVars: EditorThemeCssVars
}

export const EDITOR_THEME_STORAGE_KEY = 'lyricdeck-editor-theme'
export const DEFAULT_DARK_EDITOR_THEME_ID: EditorThemeId = 'dark-modern'
export const DEFAULT_LIGHT_EDITOR_THEME_ID: EditorThemeId = 'github-light'

export const EDITOR_THEMES: readonly EditorTheme[] = [
  {
    id: 'dark-modern',
    name: 'Dark Modern',
    tone: 'dark',
    preview: {
      bg: '#1e1e1e',
      accent: '#38bdf8',
      keyword: '#c084fc',
      string: '#e5d0a8',
    },
    cssVars: {
      '--editor-bg': '#1e1e1e',
      '--editor-header-bg': '#181818',
      '--editor-panel-bg': '#181818',
      '--editor-tab-active-bg': '#1e1e1e',
      '--editor-tab-active-fg': '#e5e5e5',
      '--editor-tab-accent': '#38bdf8',
      '--editor-border': '#2b2b2b',
      '--editor-border-subtle': '#262626',
      '--editor-line-num': '#6e6e6e',
      '--editor-line-num-past': '#555555',
      '--editor-line-num-active': '#e5e5e5',
      '--editor-active-row-bg': 'rgba(255, 255, 255, 0.06)',
      '--editor-hover-row-bg': '#2a2d2e',
      '--editor-active-bar': '#38bdf8',
      '--editor-text': '#e5e5e5',
      '--editor-text-secondary': '#d4d4d4',
      '--editor-text-muted': '#8c8c8c',
      '--editor-keyword': '#c084fc',
      '--editor-identifier': '#7dd3fc',
      '--editor-operator': '#8c8c8c',
      '--editor-bracket': '#d4d4d4',
      '--editor-string': 'rgba(200, 185, 154, 0.84)',
      '--editor-string-active': '#e5d0a8',
      '--editor-cursor': '#38bdf8',
      '--editor-cursor-glow': 'rgba(56, 189, 248, 0.42)',
      '--editor-output-prompt': '#38bdf8',
      '--editor-output-status': '#34d399',
      '--editor-output-text': 'rgba(140, 140, 140, 0.88)',
      '--editor-output-active': '#e5e5e5',
      '--editor-active-glow': 'rgba(255, 255, 255, 0.1)',
      '--editor-badge-bg': 'rgba(56, 189, 248, 0.15)',
      '--editor-badge-fg': '#7dd3fc',
      '--editor-focus-ring': 'rgba(56, 189, 248, 0.72)',
      '--editor-selection-bg': 'rgba(56, 189, 248, 0.24)',
      '--editor-selection-fg': '#e5e5e5',
    },
  },
  {
    id: 'matrix',
    name: 'Matrix',
    tone: 'dark',
    hasRainEffect: true,
    preview: {
      bg: '#050a05',
      accent: '#00ff41',
      keyword: '#00c832',
      string: '#8cffad',
    },
    cssVars: {
      '--editor-bg': '#050a05',
      '--editor-header-bg': '#030703',
      '--editor-panel-bg': '#040804',
      '--editor-tab-active-bg': '#050a05',
      '--editor-tab-active-fg': '#00ff41',
      '--editor-tab-accent': '#00ff41',
      '--editor-border': '#0e3016',
      '--editor-border-subtle': '#0a2210',
      '--editor-line-num': '#2c7a40',
      '--editor-line-num-past': '#1c522a',
      '--editor-line-num-active': '#00ff41',
      '--editor-active-row-bg': 'rgba(0, 255, 65, 0.085)',
      '--editor-hover-row-bg': 'rgba(0, 255, 65, 0.045)',
      '--editor-active-bar': '#00ff41',
      '--editor-text': '#d2ffe0',
      '--editor-text-secondary': '#63e084',
      '--editor-text-muted': '#3a9151',
      '--editor-keyword': '#00ff41',
      '--editor-identifier': '#52ff82',
      '--editor-operator': '#2f8a47',
      '--editor-bracket': '#00c832',
      '--editor-string': 'rgba(66, 214, 108, 0.85)',
      '--editor-string-active': '#a3ffbd',
      '--editor-cursor': '#00ff41',
      '--editor-cursor-glow': 'rgba(0, 255, 65, 0.58)',
      '--editor-output-prompt': '#00ff41',
      '--editor-output-status': '#00c832',
      '--editor-output-text': 'rgba(84, 196, 114, 0.82)',
      '--editor-output-active': '#b8ffca',
      '--editor-active-glow': 'rgba(0, 255, 65, 0.28)',
      '--editor-badge-bg': 'rgba(0, 255, 65, 0.14)',
      '--editor-badge-fg': '#7cff9e',
      '--editor-focus-ring': 'rgba(0, 255, 65, 0.7)',
      '--editor-selection-bg': 'rgba(0, 255, 65, 0.24)',
      '--editor-selection-fg': '#050a05',
    },
  },
  {
    id: 'one-dark-pro',
    name: 'One Dark Pro',
    tone: 'dark',
    preview: {
      bg: '#282c34',
      accent: '#61afef',
      keyword: '#c678dd',
      string: '#98c379',
    },
    cssVars: {
      '--editor-bg': '#282c34',
      '--editor-header-bg': '#21252b',
      '--editor-panel-bg': '#21252b',
      '--editor-tab-active-bg': '#282c34',
      '--editor-tab-active-fg': '#e6ecf5',
      '--editor-tab-accent': '#528bff',
      '--editor-border': '#353b45',
      '--editor-border-subtle': '#2f343e',
      '--editor-line-num': '#636d83',
      '--editor-line-num-past': '#4b5263',
      '--editor-line-num-active': '#e6ecf5',
      '--editor-active-row-bg': 'rgba(97, 175, 239, 0.1)',
      '--editor-hover-row-bg': 'rgba(255, 255, 255, 0.045)',
      '--editor-active-bar': '#528bff',
      '--editor-text': '#d7dce5',
      '--editor-text-secondary': '#abb2bf',
      '--editor-text-muted': '#767f91',
      '--editor-keyword': '#c678dd',
      '--editor-identifier': '#e06c75',
      '--editor-operator': '#7f848e',
      '--editor-bracket': '#abb2bf',
      '--editor-string': 'rgba(152, 195, 121, 0.85)',
      '--editor-string-active': '#b5e394',
      '--editor-cursor': '#528bff',
      '--editor-cursor-glow': 'rgba(82, 139, 255, 0.45)',
      '--editor-output-prompt': '#61afef',
      '--editor-output-status': '#98c379',
      '--editor-output-text': 'rgba(171, 178, 191, 0.78)',
      '--editor-output-active': '#eef2f7',
      '--editor-active-glow': 'rgba(97, 175, 239, 0.14)',
      '--editor-badge-bg': 'rgba(97, 175, 239, 0.16)',
      '--editor-badge-fg': '#8ec8f6',
      '--editor-focus-ring': 'rgba(97, 175, 239, 0.7)',
      '--editor-selection-bg': 'rgba(82, 139, 255, 0.28)',
      '--editor-selection-fg': '#f0f4fa',
    },
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    tone: 'dark',
    preview: {
      bg: '#1a1b26',
      accent: '#7aa2f7',
      keyword: '#bb9af7',
      string: '#9ece6a',
    },
    cssVars: {
      '--editor-bg': '#1a1b26',
      '--editor-header-bg': '#16161e',
      '--editor-panel-bg': '#16161e',
      '--editor-tab-active-bg': '#1a1b26',
      '--editor-tab-active-fg': '#c0caf5',
      '--editor-tab-accent': '#7aa2f7',
      '--editor-border': '#292e42',
      '--editor-border-subtle': '#232738',
      '--editor-line-num': '#565f89',
      '--editor-line-num-past': '#414868',
      '--editor-line-num-active': '#c0caf5',
      '--editor-active-row-bg': 'rgba(122, 162, 247, 0.11)',
      '--editor-hover-row-bg': 'rgba(192, 202, 245, 0.045)',
      '--editor-active-bar': '#7aa2f7',
      '--editor-text': '#c0caf5',
      '--editor-text-secondary': '#a9b1d6',
      '--editor-text-muted': '#6c76a3',
      '--editor-keyword': '#bb9af7',
      '--editor-identifier': '#7aa2f7',
      '--editor-operator': '#89ddff',
      '--editor-bracket': '#9aa5ce',
      '--editor-string': 'rgba(158, 206, 106, 0.85)',
      '--editor-string-active': '#c3e88d',
      '--editor-cursor': '#7aa2f7',
      '--editor-cursor-glow': 'rgba(122, 162, 247, 0.48)',
      '--editor-output-prompt': '#7dcfff',
      '--editor-output-status': '#9ece6a',
      '--editor-output-text': 'rgba(169, 177, 214, 0.78)',
      '--editor-output-active': '#e6ebff',
      '--editor-active-glow': 'rgba(122, 162, 247, 0.18)',
      '--editor-badge-bg': 'rgba(122, 162, 247, 0.16)',
      '--editor-badge-fg': '#9ab9ff',
      '--editor-focus-ring': 'rgba(122, 162, 247, 0.72)',
      '--editor-selection-bg': 'rgba(122, 162, 247, 0.28)',
      '--editor-selection-fg': '#e6ebff',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    tone: 'dark',
    preview: {
      bg: '#282a36',
      accent: '#bd93f9',
      keyword: '#ff79c6',
      string: '#f1fa8c',
    },
    cssVars: {
      '--editor-bg': '#282a36',
      '--editor-header-bg': '#21222c',
      '--editor-panel-bg': '#21222c',
      '--editor-tab-active-bg': '#282a36',
      '--editor-tab-active-fg': '#f8f8f2',
      '--editor-tab-accent': '#ff79c6',
      '--editor-border': '#3b3e52',
      '--editor-border-subtle': '#313445',
      '--editor-line-num': '#6f79a3',
      '--editor-line-num-past': '#525a7a',
      '--editor-line-num-active': '#f8f8f2',
      '--editor-active-row-bg': 'rgba(189, 147, 249, 0.12)',
      '--editor-hover-row-bg': 'rgba(248, 248, 242, 0.05)',
      '--editor-active-bar': '#bd93f9',
      '--editor-text': '#f8f8f2',
      '--editor-text-secondary': '#d6d8ea',
      '--editor-text-muted': '#8a94bd',
      '--editor-keyword': '#ff79c6',
      '--editor-identifier': '#8be9fd',
      '--editor-operator': '#ff79c6',
      '--editor-bracket': '#f8f8f2',
      '--editor-string': 'rgba(241, 250, 140, 0.84)',
      '--editor-string-active': '#fafdb3',
      '--editor-cursor': '#bd93f9',
      '--editor-cursor-glow': 'rgba(189, 147, 249, 0.48)',
      '--editor-output-prompt': '#bd93f9',
      '--editor-output-status': '#50fa7b',
      '--editor-output-text': 'rgba(214, 216, 234, 0.72)',
      '--editor-output-active': '#ffffff',
      '--editor-active-glow': 'rgba(189, 147, 249, 0.18)',
      '--editor-badge-bg': 'rgba(189, 147, 249, 0.18)',
      '--editor-badge-fg': '#d8bfff',
      '--editor-focus-ring': 'rgba(189, 147, 249, 0.72)',
      '--editor-selection-bg': 'rgba(189, 147, 249, 0.28)',
      '--editor-selection-fg': '#ffffff',
    },
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    tone: 'dark',
    preview: {
      bg: '#1e1e2e',
      accent: '#cba6f7',
      keyword: '#f38ba8',
      string: '#a6e3a1',
    },
    cssVars: {
      '--editor-bg': '#1e1e2e',
      '--editor-header-bg': '#181825',
      '--editor-panel-bg': '#181825',
      '--editor-tab-active-bg': '#1e1e2e',
      '--editor-tab-active-fg': '#cdd6f4',
      '--editor-tab-accent': '#cba6f7',
      '--editor-border': '#313244',
      '--editor-border-subtle': '#272838',
      '--editor-line-num': '#6c7086',
      '--editor-line-num-past': '#505368',
      '--editor-line-num-active': '#cdd6f4',
      '--editor-active-row-bg': 'rgba(203, 166, 247, 0.11)',
      '--editor-hover-row-bg': 'rgba(205, 214, 244, 0.045)',
      '--editor-active-bar': '#cba6f7',
      '--editor-text': '#cdd6f4',
      '--editor-text-secondary': '#bac2de',
      '--editor-text-muted': '#7f849c',
      '--editor-keyword': '#cba6f7',
      '--editor-identifier': '#89b4fa',
      '--editor-operator': '#94e2d5',
      '--editor-bracket': '#9399b2',
      '--editor-string': 'rgba(166, 227, 161, 0.85)',
      '--editor-string-active': '#c7f4c2',
      '--editor-cursor': '#f5c2e7',
      '--editor-cursor-glow': 'rgba(245, 194, 231, 0.48)',
      '--editor-output-prompt': '#89b4fa',
      '--editor-output-status': '#a6e3a1',
      '--editor-output-text': 'rgba(186, 194, 222, 0.74)',
      '--editor-output-active': '#f2f4ff',
      '--editor-active-glow': 'rgba(203, 166, 247, 0.18)',
      '--editor-badge-bg': 'rgba(203, 166, 247, 0.16)',
      '--editor-badge-fg': '#ddc4fc',
      '--editor-focus-ring': 'rgba(203, 166, 247, 0.72)',
      '--editor-selection-bg': 'rgba(203, 166, 247, 0.28)',
      '--editor-selection-fg': '#f2f4ff',
    },
  },
  {
    id: 'monokai-pro',
    name: 'Monokai Pro',
    tone: 'dark',
    preview: {
      bg: '#2d2a2e',
      accent: '#ffd866',
      keyword: '#ff6188',
      string: '#a9dc76',
    },
    cssVars: {
      '--editor-bg': '#2d2a2e',
      '--editor-header-bg': '#221f22',
      '--editor-panel-bg': '#221f22',
      '--editor-tab-active-bg': '#2d2a2e',
      '--editor-tab-active-fg': '#fcfcfa',
      '--editor-tab-accent': '#ffd866',
      '--editor-border': '#403e41',
      '--editor-border-subtle': '#363337',
      '--editor-line-num': '#7a787c',
      '--editor-line-num-past': '#5b595c',
      '--editor-line-num-active': '#fcfcfa',
      '--editor-active-row-bg': 'rgba(255, 216, 102, 0.1)',
      '--editor-hover-row-bg': 'rgba(252, 252, 250, 0.05)',
      '--editor-active-bar': '#ffd866',
      '--editor-text': '#fcfcfa',
      '--editor-text-secondary': '#d6d4d0',
      '--editor-text-muted': '#939293',
      '--editor-keyword': '#ff6188',
      '--editor-identifier': '#78dce8',
      '--editor-operator': '#ab9df2',
      '--editor-bracket': '#c1c0c0',
      '--editor-string': 'rgba(255, 216, 102, 0.84)',
      '--editor-string-active': '#ffe79e',
      '--editor-cursor': '#ffd866',
      '--editor-cursor-glow': 'rgba(255, 216, 102, 0.45)',
      '--editor-output-prompt': '#78dce8',
      '--editor-output-status': '#a9dc76',
      '--editor-output-text': 'rgba(193, 192, 192, 0.78)',
      '--editor-output-active': '#ffffff',
      '--editor-active-glow': 'rgba(255, 216, 102, 0.14)',
      '--editor-badge-bg': 'rgba(255, 216, 102, 0.16)',
      '--editor-badge-fg': '#ffe082',
      '--editor-focus-ring': 'rgba(255, 216, 102, 0.7)',
      '--editor-selection-bg': 'rgba(255, 216, 102, 0.24)',
      '--editor-selection-fg': '#fcfcfa',
    },
  },
  {
    id: 'gambit-kinetic',
    name: 'Gambit Kinetic',
    tone: 'dark',
    preview: {
      bg: '#0b0710',
      accent: '#ff2e93',
      keyword: '#b84dff',
      string: '#ff8bd1',
    },
    cssVars: {
      '--editor-bg': '#0b0710',
      '--editor-header-bg': '#130c1c',
      '--editor-panel-bg': '#100a18',
      '--editor-tab-active-bg': '#0b0710',
      '--editor-tab-active-fg': '#ffe6f5',
      '--editor-tab-accent': '#ff2e93',
      '--editor-border': '#2e1842',
      '--editor-border-subtle': '#221133',
      '--editor-line-num': '#724d91',
      '--editor-line-num-past': '#4e3266',
      '--editor-line-num-active': '#ff8bd1',
      '--editor-active-row-bg': 'rgba(255, 46, 147, 0.12)',
      '--editor-hover-row-bg': 'rgba(184, 77, 255, 0.08)',
      '--editor-active-bar': '#ff2e93',
      '--editor-text': '#f6eafc',
      '--editor-text-secondary': '#d7bee8',
      '--editor-text-muted': '#9673b0',
      '--editor-keyword': '#ff2e93',
      '--editor-identifier': '#b84dff',
      '--editor-operator': '#ff8bd1',
      '--editor-bracket': '#c894f5',
      '--editor-string': 'rgba(255, 139, 209, 0.84)',
      '--editor-string-active': '#ffc2e6',
      '--editor-cursor': '#ff2e93',
      '--editor-cursor-glow': 'rgba(255, 46, 147, 0.56)',
      '--editor-output-prompt': '#ff2e93',
      '--editor-output-status': '#b84dff',
      '--editor-output-text': 'rgba(215, 190, 232, 0.8)',
      '--editor-output-active': '#ffe6f5',
      '--editor-active-glow': 'rgba(255, 46, 147, 0.28)',
      '--editor-badge-bg': 'rgba(184, 77, 255, 0.18)',
      '--editor-badge-fg': '#ff8bd1',
      '--editor-focus-ring': 'rgba(255, 46, 147, 0.72)',
      '--editor-selection-bg': 'rgba(255, 46, 147, 0.28)',
      '--editor-selection-fg': '#fff5fb',
    },
  },
  {
    id: 'github-light',
    name: 'GitHub Light',
    tone: 'light',
    preview: {
      bg: '#ffffff',
      accent: '#0969da',
      keyword: '#cf222e',
      string: '#0a3069',
    },
    cssVars: {
      '--editor-bg': '#ffffff',
      '--editor-header-bg': '#f6f8fa',
      '--editor-panel-bg': '#f6f8fa',
      '--editor-tab-active-bg': '#ffffff',
      '--editor-tab-active-fg': '#1f2328',
      '--editor-tab-accent': '#0969da',
      '--editor-border': '#d0d7de',
      '--editor-border-subtle': '#e1e6ec',
      '--editor-line-num': '#8c959f',
      '--editor-line-num-past': '#b0b8c1',
      '--editor-line-num-active': '#0969da',
      '--editor-active-row-bg': 'rgba(9, 105, 218, 0.08)',
      '--editor-hover-row-bg': 'rgba(208, 215, 222, 0.35)',
      '--editor-active-bar': '#0969da',
      '--editor-text': '#1f2328',
      '--editor-text-secondary': '#424a53',
      '--editor-text-muted': '#656d76',
      '--editor-keyword': '#cf222e',
      '--editor-identifier': '#0550ae',
      '--editor-operator': '#656d76',
      '--editor-bracket': '#57606a',
      '--editor-string': 'rgba(10, 48, 105, 0.86)',
      '--editor-string-active': '#0550ae',
      '--editor-cursor': '#0969da',
      '--editor-cursor-glow': 'rgba(9, 105, 218, 0.28)',
      '--editor-output-prompt': '#0969da',
      '--editor-output-status': '#1a7f37',
      '--editor-output-text': 'rgba(87, 96, 106, 0.88)',
      '--editor-output-active': '#0f172a',
      '--editor-active-glow': 'rgba(9, 105, 218, 0.12)',
      '--editor-badge-bg': 'rgba(9, 105, 218, 0.1)',
      '--editor-badge-fg': '#0550ae',
      '--editor-focus-ring': 'rgba(9, 105, 218, 0.55)',
      '--editor-selection-bg': 'rgba(9, 105, 218, 0.18)',
      '--editor-selection-fg': '#0f172a',
    },
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    tone: 'light',
    preview: {
      bg: '#fdf6e3',
      accent: '#268bd2',
      keyword: '#859900',
      string: '#2aa198',
    },
    cssVars: {
      '--editor-bg': '#fdf6e3',
      '--editor-header-bg': '#eee8d5',
      '--editor-panel-bg': '#f5efdc',
      '--editor-tab-active-bg': '#fdf6e3',
      '--editor-tab-active-fg': '#073642',
      '--editor-tab-accent': '#cb4b16',
      '--editor-border': '#d8d0ba',
      '--editor-border-subtle': '#e3dcc7',
      '--editor-line-num': '#8c999c',
      '--editor-line-num-past': '#b2baba',
      '--editor-line-num-active': '#cb4b16',
      '--editor-active-row-bg': 'rgba(38, 139, 210, 0.1)',
      '--editor-hover-row-bg': 'rgba(238, 232, 213, 0.85)',
      '--editor-active-bar': '#cb4b16',
      '--editor-text': '#073642',
      '--editor-text-secondary': '#43565e',
      '--editor-text-muted': '#6c7c80',
      '--editor-keyword': '#859900',
      '--editor-identifier': '#268bd2',
      '--editor-operator': '#586e75',
      '--editor-bracket': '#586e75',
      '--editor-string': 'rgba(42, 161, 152, 0.9)',
      '--editor-string-active': '#16706a',
      '--editor-cursor': '#268bd2',
      '--editor-cursor-glow': 'rgba(38, 139, 210, 0.28)',
      '--editor-output-prompt': '#268bd2',
      '--editor-output-status': '#6f8000',
      '--editor-output-text': 'rgba(88, 110, 117, 0.86)',
      '--editor-output-active': '#073642',
      '--editor-active-glow': 'rgba(38, 139, 210, 0.12)',
      '--editor-badge-bg': 'rgba(203, 75, 22, 0.12)',
      '--editor-badge-fg': '#b34112',
      '--editor-focus-ring': 'rgba(38, 139, 210, 0.55)',
      '--editor-selection-bg': 'rgba(38, 139, 210, 0.2)',
      '--editor-selection-fg': '#073642',
    },
  },
  {
    id: 'gambit-light',
    name: 'Gambit Light',
    tone: 'light',
    preview: {
      bg: '#faf7fc',
      accent: '#c81e70',
      keyword: '#7e22ce',
      string: '#1f1429',
    },
    cssVars: {
      '--editor-bg': '#faf7fc',
      '--editor-header-bg': '#f1ebf5',
      '--editor-panel-bg': '#f4eff8',
      '--editor-tab-active-bg': '#faf7fc',
      '--editor-tab-active-fg': '#1f1429',
      '--editor-tab-accent': '#c81e70',
      '--editor-border': '#dccde6',
      '--editor-border-subtle': '#e7dcef',
      '--editor-line-num': '#8c739e',
      '--editor-line-num-past': '#b5a2c4',
      '--editor-line-num-active': '#c81e70',
      '--editor-active-row-bg': 'rgba(200, 30, 112, 0.08)',
      '--editor-hover-row-bg': 'rgba(126, 34, 206, 0.07)',
      '--editor-active-bar': '#c81e70',
      '--editor-text': '#1f1429',
      '--editor-text-secondary': '#452e59',
      '--editor-text-muted': '#6d5480',
      '--editor-keyword': '#c81e70',
      '--editor-identifier': '#7e22ce',
      '--editor-operator': '#9f2c8d',
      '--editor-bracket': '#5b3e73',
      '--editor-string': 'rgba(126, 34, 206, 0.86)',
      '--editor-string-active': '#6b18b0',
      '--editor-cursor': '#c81e70',
      '--editor-cursor-glow': 'rgba(200, 30, 112, 0.3)',
      '--editor-output-prompt': '#c81e70',
      '--editor-output-status': '#7e22ce',
      '--editor-output-text': 'rgba(69, 46, 89, 0.84)',
      '--editor-output-active': '#1f1429',
      '--editor-active-glow': 'rgba(200, 30, 112, 0.14)',
      '--editor-badge-bg': 'rgba(200, 30, 112, 0.12)',
      '--editor-badge-fg': '#a3175c',
      '--editor-focus-ring': 'rgba(200, 30, 112, 0.56)',
      '--editor-selection-bg': 'rgba(200, 30, 112, 0.18)',
      '--editor-selection-fg': '#1f1429',
    },
  },
] as const

const EDITOR_THEME_MAP = new Map<EditorThemeId, EditorTheme>(
  EDITOR_THEMES.map((theme) => [theme.id, theme]),
)

export function isEditorThemeId(value: unknown): value is EditorThemeId {
  return typeof value === 'string' && EDITOR_THEME_MAP.has(value as EditorThemeId)
}

export function getDefaultEditorThemeId(mode: EditorThemeTone): EditorThemeId {
  return mode === 'dark'
    ? DEFAULT_DARK_EDITOR_THEME_ID
    : DEFAULT_LIGHT_EDITOR_THEME_ID
}

export function getEditorTheme(
  id: string | null | undefined,
  fallbackMode: EditorThemeTone = 'dark',
): EditorTheme {
  if (isEditorThemeId(id)) {
    const match = EDITOR_THEME_MAP.get(id)
    if (match) return match
  }
  return EDITOR_THEME_MAP.get(getDefaultEditorThemeId(fallbackMode))!
}

export function loadEditorThemeId(): EditorThemeId | null {
  if (typeof window === 'undefined') return null
  try {
    const saved = window.localStorage.getItem(EDITOR_THEME_STORAGE_KEY)
    return isEditorThemeId(saved) ? saved : null
  } catch {
    return null
  }
}

export function saveEditorThemeId(id: EditorThemeId): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(EDITOR_THEME_STORAGE_KEY, id)
  } catch {
    // Ignore storage access errors
  }
}
