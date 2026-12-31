import { Color, type MeshStandardMaterial } from 'three'

export const GLASS_CYAN = '#8fe7ff'
export const GLASS_AMBER = '#e0b15a'
export const GLASS_RED = '#e25b5b'

export function pieceColor(options: {
  error: boolean
  active: boolean
}) {
  if (options.error) return GLASS_RED
  if (options.active) return GLASS_AMBER
  return GLASS_CYAN
}

export function pathHasError(
  errors: { path: string }[],
  path: string,
) {
  return errors.some(
    (error) => error.path === path || error.path.startsWith(`${path}/`),
  )
}

export function applyGlassFresnel(material: MeshStandardMaterial, tint: string) {
  const color = new Color(tint)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFresnelColor = { value: color }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uFresnelColor;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `float fresnel = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.4);
         gl_FragColor.rgb += uFresnelColor * fresnel * 0.95;
         gl_FragColor.a = clamp(gl_FragColor.a + fresnel * 0.42, 0.0, 1.0);
         #include <dithering_fragment>`,
      )
  }
  material.customProgramCacheKey = () => `glass-fresnel-${tint}`
  material.needsUpdate = true
}
