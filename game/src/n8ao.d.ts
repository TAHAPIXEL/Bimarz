declare module 'n8ao' {
  import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
  import type { PerspectiveCamera, Scene } from 'three';
  export class N8AOPass extends Pass {
    constructor(scene: Scene, camera: PerspectiveCamera, width?: number, height?: number);
    configuration: {
      aoSamples: number; denoiseSamples: number; denoiseRadius: number; accumulationThreshold: number;
      kernelRadius: number; distanceRadius: number; distanceExponent: number; thickness: number;
      scale: number; resolutionScale: number; radiusExponent: number; falloff: number;
      cameraNear: number; cameraFar: number; backgroundWhite: boolean; halfRes: boolean;
      screenSpaceRadius: boolean; orthoMode: number; blendMode: 'multiply' | 'add';
      accumulateFrames: number; gammaCorrection: boolean;
    };
    debugMode: number;
  }
  export const DepthType: Record<string, number>;
}
