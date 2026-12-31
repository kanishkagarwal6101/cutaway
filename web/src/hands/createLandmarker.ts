import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerOptions,
} from '@mediapipe/tasks-vision'

const WASM_PATH = '/mediapipe/wasm'
const MODEL_PATH = '/mediapipe/hand_landmarker.task'

async function createWithDelegate(
  delegate: 'GPU' | 'CPU',
): Promise<HandLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(WASM_PATH)
  const options: HandLandmarkerOptions = {
    baseOptions: {
      modelAssetPath: MODEL_PATH,
      delegate,
    },
    runningMode: 'VIDEO',
    numHands: 2,
  }
  return HandLandmarker.createFromOptions(vision, options)
}

export async function createHandLandmarker(): Promise<HandLandmarker> {
  try {
    return await createWithDelegate('GPU')
  } catch {
    return await createWithDelegate('CPU')
  }
}
