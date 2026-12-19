// Shell coordinates are in the same units as the 675-unit Mad Labs reference.
export const VAPE_SCALE = .116 / 675

// Distance from the grip centre to the mouthpiece, hand inset and resting yaw.
export const vapes = {
  vape: { tipOffset: 41 * VAPE_SCALE, pinch: .004, yaw: -.16 },
  muha: { tipOffset: 0, pinch: .012, yaw: -.12 },
  geekbar: { tipOffset: 38 * VAPE_SCALE, pinch: .005, yaw: -.62 },
}

export const isVape = item => Object.hasOwn(vapes, item)
