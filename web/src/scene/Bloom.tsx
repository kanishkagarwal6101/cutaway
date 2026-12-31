import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { Vector2 } from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

export function Bloom() {
  const { gl, scene, camera, size } = useThree()
  const composer = useMemo(() => {
    const next = new EffectComposer(gl)
    next.addPass(new RenderPass(scene, camera))
    const bloom = new UnrealBloomPass(
      new Vector2(size.width, size.height),
      0.26,
      0.22,
      0.86,
    )
    next.addPass(bloom)
    next.addPass(new OutputPass())
    return next
  }, [camera, gl, scene, size.height, size.width])

  useEffect(() => {
    composer.setSize(size.width, size.height)
    return () => composer.dispose()
  }, [composer, size.height, size.width])

  useFrame(() => {
    composer.render()
  }, 1)

  return null
}
