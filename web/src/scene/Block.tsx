type BlockProps = {
  size?: number
}

export function Block({ size = 1.35 }: BlockProps) {
  return (
    <mesh>
      <boxGeometry args={[size, size, size]} />
      <meshStandardMaterial color="#7a776f" roughness={0.78} metalness={0.02} />
    </mesh>
  )
}
