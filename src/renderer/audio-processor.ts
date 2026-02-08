class AudioProcessor extends AudioWorkletProcessor {
  private buffer: Float32Array = new Float32Array(512);
  private bufferIndex: number = 0;

  process(
    inputs: Float32Array[][],

    _outputs: Float32Array[][],

    _parameters: Record<string, Float32Array>
  ) {
    const input = inputs[0];
    if (input.length > 0) {
      const channelData = input[0];
      for (let i = 0; i < channelData.length; i++) {
        this.buffer[this.bufferIndex++] = channelData[i];
        if (this.bufferIndex >= this.buffer.length) {
          this.port.postMessage(this.buffer);
          this.buffer = new Float32Array(512);
          this.bufferIndex = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('audio-processor', AudioProcessor);
