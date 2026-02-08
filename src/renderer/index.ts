import { VAD } from './vad';
import { createClient, LiveTranscriptionEvents } from '@deepgram/sdk';

const statusIndicator = document.getElementById('status')!;
const transcriptDiv = document.getElementById('transcript')!;

let vad: VAD;
let deepgram: any;
let dgConnection: any;

const workletCode = `
class AudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.CHUNK_SIZE = 4096;
    this.buffer = new Float32Array(this.CHUNK_SIZE);
    this.bufferIndex = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input.length > 0) {
      // Force Mono: Always take the first channel
      const channelData = input[0];
      for (let i = 0; i < channelData.length; i++) {
        this.buffer[this.bufferIndex++] = channelData[i];
        if (this.bufferIndex >= this.CHUNK_SIZE) {
          this.port.postMessage(this.buffer);
          this.buffer = new Float32Array(this.CHUNK_SIZE);
          this.bufferIndex = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('audio-processor', AudioProcessor);
`;

async function init() {
  console.log('Initializing audio pipeline (System Rate + Resampling + Debug)...');
  try {
    const apiKey = await (window as any).electronAPI.getApiKey();
    if (!apiKey || apiKey === 'your_api_key_here' || apiKey.trim() === '') {
      transcriptDiv.innerText = 'Error: Valid Deepgram API key not found in .env';
      return;
    }
    console.log(
      `Deepgram API Key found: ${apiKey.substring(0, 4)}...${apiKey.substring(apiKey.length - 4)}`
    );

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1, // Try to ask for mono
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const audioContext = new AudioContext(); // System default rate
    if (audioContext.state === 'suspended') await audioContext.resume();
    const sampleRate = audioContext.sampleRate;
    console.log(`Audio Context Sample Rate: ${sampleRate} Hz`);

    const source = audioContext.createMediaStreamSource(stream);

    deepgram = createClient(apiKey);
    dgConnection = deepgram.listen.live({
      model: 'nova-2',
      language: 'en-US',
      smart_format: true,
      encoding: 'linear16',
      sample_rate: sampleRate,
      channels: 1,
      interim_results: true,
      no_delay: true,
      endpointing: 300,
    });

    dgConnection.on(LiveTranscriptionEvents.Open, () => console.log('Deepgram Connection OPENED'));
    dgConnection.on(LiveTranscriptionEvents.Error, (e: any) =>
      console.error('Deepgram Connection ERROR:', e)
    );
    dgConnection.on(LiveTranscriptionEvents.Close, (e: any) =>
      console.log('Deepgram Connection CLOSED', e)
    );
    dgConnection.on(LiveTranscriptionEvents.Metadata, (data: any) =>
      console.log('Deepgram Metadata:', data)
    );

    dgConnection.on(LiveTranscriptionEvents.Transcript, (data: any) => {
      // Log all incoming messages
      console.log('DG Message Received:', data);

      const transcript = data.channel?.alternatives?.[0]?.transcript;
      if (transcript && transcript.trim().length > 0) {
        console.log(`Transcript: "${transcript}" (Final: ${data.is_final})`);
        transcriptDiv.innerText = transcript;

        if (data.is_final) {
          console.log(`Injecting: "${transcript}"`);
          statusIndicator.style.backgroundColor = '#00ff00';
          setTimeout(() => (statusIndicator.style.backgroundColor = ''), 200);
          (window as any).electronAPI.injectText(transcript + ' ');
        }
      } else {
        console.log('Empty transcript received');
      }
    });

    vad = new VAD();
    await vad.init('/silero_vad_v6.2.onnx');

    const blob = new Blob([workletCode], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    await audioContext.audioWorklet.addModule(url);
    const workletNode = new AudioWorkletNode(audioContext, 'audio-processor');

    source.connect(workletNode);
    workletNode.connect(audioContext.destination);

    let isSpeaking = false;
    let hangoverTimeout: any = null;

    const preRollBuffer: Int16Array[] = [];
    const PRE_ROLL_CHUNKS = 10;

    const targetVadRate = 16000;
    const ratio = sampleRate / targetVadRate;
    let vadAccumulator: Float32Array = new Float32Array(0);

    workletNode.port.onmessage = async (event) => {
      const audioFrame = event.data; // Float32Array

      // 1. Prepare for Deepgram (Int16)
      const int16Buffer = new Int16Array(audioFrame.length);
      for (let i = 0; i < audioFrame.length; i++) {
        // Simple clamp and convert
        int16Buffer[i] = Math.max(-1, Math.min(1, audioFrame[i])) * 0x7fff;
      }

      // Ring Buffer
      preRollBuffer.push(int16Buffer);
      if (preRollBuffer.length > PRE_ROLL_CHUNKS) preRollBuffer.shift();

      // 2. Resample for VAD
      const outputLength = Math.floor(audioFrame.length / ratio);
      const resampledFrame = new Float32Array(outputLength);
      for (let i = 0; i < outputLength; i++) {
        const idx = Math.floor(i * ratio);
        if (idx < audioFrame.length) {
          resampledFrame[i] = audioFrame[idx];
        }
      }

      // VAD Accumulator
      const newAcc = new Float32Array(vadAccumulator.length + resampledFrame.length);
      newAcc.set(vadAccumulator);
      newAcc.set(resampledFrame, vadAccumulator.length);
      vadAccumulator = newAcc;

      // Process in 512 chunks
      let maxProb = 0;
      while (vadAccumulator.length >= 512) {
        const chunk = vadAccumulator.slice(0, 512);
        vadAccumulator = vadAccumulator.slice(512);

        const prob = await vad.process(chunk);
        if (prob > maxProb) maxProb = prob;
      }

      if (maxProb > 0.5) {
        if (hangoverTimeout) {
          clearTimeout(hangoverTimeout);
          hangoverTimeout = null;
        }
        if (!isSpeaking) {
          console.log('Speech STARTED');
          isSpeaking = true;
          statusIndicator.classList.add('listening');

          if (dgConnection.getReadyState() === 1) {
            const totalLen = preRollBuffer.reduce((acc, c) => acc + c.length, 0);
            if (totalLen > 0) {
              const combined = new Int16Array(totalLen);
              let offset = 0;
              for (const chunk of preRollBuffer) {
                combined.set(chunk, offset);
                offset += chunk.length;
              }
              console.log(`Sending pre-roll: ${combined.byteLength} bytes`);
              dgConnection.send(combined.buffer);
            }
          } else {
            console.warn('Deepgram NOT ready for pre-roll. State:', dgConnection.getReadyState());
          }
        }
      } else if (isSpeaking && !hangoverTimeout) {
        console.log('Speech STOPPED');
        hangoverTimeout = setTimeout(() => {
          console.log('Hangover ENDED');
          isSpeaking = false;
          statusIndicator.classList.remove('listening');
          hangoverTimeout = null;
        }, 1500);
      }

      if (isSpeaking && dgConnection.getReadyState() === 1) {
        dgConnection.send(int16Buffer.buffer);
        // Debug: Save audio
        (window as any).electronAPI.saveAudioChunk(int16Buffer.buffer);
      }
    };

    transcriptDiv.innerText = 'Ready! Speak now...';
  } catch (error: any) {
    console.error('Initialization failed:', error);
    transcriptDiv.innerText = 'Initialization failed: ' + error.message;
  }
}

init().catch(console.error);
