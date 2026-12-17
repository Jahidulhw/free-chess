const SAMPLE_SIZE = 60
const ITERATIONS = 8
const MIN_CONTRAST = 60

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)))
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`
}

function luminance([r, g, b]) {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

function distance(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
}

function kMeansTwo(pixels) {
  let sorted = [...pixels].sort((a, b) => luminance(a) - luminance(b))
  let centroids = [sorted[0], sorted[sorted.length - 1]]

  for (let iter = 0; iter < ITERATIONS; iter += 1) {
    const buckets = [[], []]
    for (const pixel of pixels) {
      const d0 = distance(pixel, centroids[0])
      const d1 = distance(pixel, centroids[1])
      buckets[d0 <= d1 ? 0 : 1].push(pixel)
    }
    centroids = buckets.map((bucket, i) => {
      if (bucket.length === 0) return centroids[i]
      const sum = bucket.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0])
      return [sum[0] / bucket.length, sum[1] / bucket.length, sum[2] / bucket.length]
    })
  }

  const [a, b] = centroids
  const [lightC, darkC] = luminance(a) >= luminance(b) ? [a, b] : [b, a]
  return { lightC, darkC }
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load image for color extraction'))
    img.src = dataUrl
  })
}

export async function extractTwoColors(dataUrl) {
  const img = await loadImage(dataUrl)
  const canvas = document.createElement('canvas')
  canvas.width = SAMPLE_SIZE
  canvas.height = SAMPLE_SIZE
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
  const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE)

  const pixels = []
  for (let i = 0; i < data.length; i += 4) {
    pixels.push([data[i], data[i + 1], data[i + 2]])
  }

  let { lightC, darkC } = kMeansTwo(pixels)

  if (luminance(lightC) - luminance(darkC) < MIN_CONTRAST) {
    lightC = lightC.map((v) => Math.min(255, v + MIN_CONTRAST / 2))
    darkC = darkC.map((v) => Math.max(0, v - MIN_CONTRAST / 2))
  }

  return {
    light: rgbToHex(...lightC),
    dark: rgbToHex(...darkC),
  }
}
