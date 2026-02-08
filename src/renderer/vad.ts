import * as ort from 'onnxruntime-web';

// Set WASM path to the root where Vite serves public assets
ort.env.wasm.wasmPaths = window.location.origin + '/';
ort.env.wasm.numThreads = 1;
ort.env.wasm.simd = false;

export class VAD {
  private session: ort.InferenceSession | null = null;
  private stateData: Float32Array;
  private contextData: Float32Array;
  private sr: BigInt64Array;

  // Constants from C++ example
  private readonly WINDOW_SIZE = 512;
  private readonly CONTEXT_SIZE = 64;

  constructor() {
    // State: [2, 1, 128]
    this.stateData = new Float32Array(2 * 1 * 128).fill(0);
    // Context: [64]
    this.contextData = new Float32Array(64).fill(0);
    this.sr = new BigInt64Array([16000n]);
  }

  async init(modelPath: string) {
    this.session = await ort.InferenceSession.create(modelPath, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
      enableCpuMemArena: false,
    });
    console.log('VAD Session initialized (V5 with Context)');
  }

  async process(audioChunk: Float32Array): Promise<number> {
    if (!this.session) return 0;

    // Validate chunk size
    if (audioChunk.length !== this.WINDOW_SIZE) {
      console.warn(`VAD expected ${this.WINDOW_SIZE} samples, got ${audioChunk.length}`);
      return 0;
    }

    try {
      // Create input buffer: [context (64) + new_chunk (512)] = 576 samples
      const inputData = new Float32Array(this.CONTEXT_SIZE + this.WINDOW_SIZE);
      inputData.set(this.contextData, 0); // First 64 samples
      inputData.set(audioChunk, this.CONTEXT_SIZE); // Next 512 samples

      const inputTensor = new ort.Tensor('float32', inputData, [1, inputData.length]);
      const stateTensor = new ort.Tensor('float32', this.stateData, [2, 1, 128]);
      const srTensor = new ort.Tensor('int64', this.sr, []);

      const feeds = {
        input: inputTensor,
        sr: srTensor,
        state: stateTensor,
      };

      const results = await this.session.run(feeds);

      // Update state
      if (results.stateN) {
        this.stateData.set(results.stateN.data as Float32Array);
      }

      // Update context: save the LAST 64 samples of the CURRENT input
      // C++: std::copy(new_data.end() - context_samples, new_data.end(), _context.begin());
      // new_data is the 576-sample buffer we just sent.
      const lastSamples = inputData.slice(inputData.length - this.CONTEXT_SIZE);
      this.contextData.set(lastSamples);

      const probability = (results.output.data as Float32Array)[0];
      return probability;
    } catch (e) {
      console.error('VAD Inference error:', e);
      // Reset state on error
      this.stateData.fill(0);
      this.contextData.fill(0);
      return 0;
    }
  }
}
