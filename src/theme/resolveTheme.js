function hexToRgb(hex) {
  const clean = hex.replace('#', '')
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean
  const num = parseInt(full, 16)
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 }
}

function toRgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const NOTATION_STYLE = {
  color: '#ffffff',
  textShadow: '0 0 2px #000, 0 0 2px #000, 0 0 3px #000, 0 1px 1px rgba(0,0,0,0.9)',
  fontWeight: 600,
}

export function resolveTheme(theme) {
  if (!theme) {
    return {
      boardStyle: {},
      lightSquareStyle: {},
      darkSquareStyle: {},
      notationStyle: NOTATION_STYLE,
    }
  }

  const isImageMode = theme.kind === 'custom' && theme.mode === 'image' && theme.image

  if (isImageMode) {
    const alpha = Math.max(0, Math.min(100, theme.opacity ?? 60)) / 100
    return {
      boardStyle: {
        backgroundImage: `url(${theme.image})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      },
      lightSquareStyle: { backgroundColor: toRgba(theme.light, alpha) },
      darkSquareStyle: { backgroundColor: toRgba(theme.dark, alpha) },
      notationStyle: NOTATION_STYLE,
    }
  }

  return {
    boardStyle: {},
    lightSquareStyle: { backgroundColor: theme.light },
    darkSquareStyle: { backgroundColor: theme.dark },
    notationStyle: NOTATION_STYLE,
  }
}
