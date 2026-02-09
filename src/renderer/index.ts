import { VAD } from './vad';
import { createClient, LiveTranscriptionEvents } from '@deepgram/sdk';

const statusIndicator = document.getElementById('status')!;
const transcriptDiv = document.getElementById('transcript')!;
const btnEn = document.getElementById('btn-en')!;
const btnZh = document.getElementById('btn-zh')!;
const btnSmart = document.getElementById('btn-smart')!;
const smartStatus = document.getElementById('smart-status')!;
const ghostText = document.getElementById('ghost-text')!;
const orbContainer = document.getElementById('orb-container')!;
const orbWrapper = document.getElementById('orb-wrapper')!;
const settingsModal = document.getElementById('settings-modal')!;
const btnSettings = document.getElementById('btn-settings')!;
const btnSettingsSave = document.getElementById('settings-save')!;
const btnSettingsCancel = document.getElementById('settings-cancel')!;

const inputHotkey = document.getElementById('setting-hotkey') as HTMLInputElement;
const inputGemini = document.getElementById('setting-gemini') as HTMLInputElement;
const inputDgEn = document.getElementById('setting-dg-en') as HTMLInputElement;
const inputDgZh = document.getElementById('setting-dg-zh') as HTMLInputElement;

let vad: VAD;
let deepgram: any;
let dgConnection: any;

let currentLanguage = 'en-US';
let currentModel = 'nova-3';
let isActive = true; // Global active state
let isSmartMode = false;
let lastCaretPos: { x: number; y: number; height: number } | null = null;
let scaleFactor = 1;
let ghostTextTimeout: any = null;
let lastInjectedText = '';
let lastInjectedTime = 0;
let isRefining = false;
let nextSequenceId = 0;
let nextIdToInject = 0;
let isSpeaking = false;
let isSettingsOpen = false;
const injectionMap = new Map<number, { text: string; turnaround: number }>();
const pendingUtterances = new Map<number, string>(); // To track current UI state of all sentences

const repositionGhostText = (pos: { x: number; y: number; height: number }) => {
  if (!pos || pos.x <= 0 || pos.y <= 0) return;
  // Calculate vertical offset based on element height
  const height = ghostText.offsetHeight || 38;
  ghostText.style.left = `${pos.x + 10}px`; // Small horizontal offset
  ghostText.style.top = `${pos.y - height - 5}px`; // Place exactly above the caret line
  ghostText.style.visibility = 'visible';
};

// Track caret position (Recursive Timeout is safer for slow shell calls)
let pollTimeout: any = null;
const pollCaret = async () => {
  if (pollTimeout) clearTimeout(pollTimeout);
  if (!isActive) {
    pollTimeout = setTimeout(pollCaret, 1000);
    return;
  }
  try {
    const pos = await (window as any).electronAPI.getCaretPosition();
    // Safety check for Infinity/NaN
    if (pos && isFinite(pos.x) && isFinite(pos.y)) {
      if (!lastCaretPos) console.log(`Caret Found: ${pos.x}, ${pos.y} (Scale: ${scaleFactor})`);
      lastCaretPos = pos;
      // Update Ghost Text position in real-time if it is visible
      if (parseFloat(ghostText.style.opacity) > 0) {
        repositionGhostText(pos);
      }
    }
  } catch (__e) {
    console.error('Caret poll IPC error:', __e);
  }
  pollTimeout = setTimeout(pollCaret, 150); // Faster polling for stickier tracking
};

const updateGhostTextUI = () => {
  if (pendingUtterances.size === 0) {
    if (!isSpeaking) {
      hideGhostText(300); // Faster hide when done
    } else {
      // If we are still speaking but queue is empty,
      // we might have cleared a previous final sentence.
      // We should probably show nothing or the current interim.
    }
    return;
  }

  const sortedIds = Array.from(pendingUtterances.keys()).sort((a, b) => a - b);
  const preview = sortedIds.map((id) => pendingUtterances.get(id)).join(' ... ');

  showGhostText(preview);
};

const processInjectionSequence = async () => {
  while (injectionMap.has(nextIdToInject)) {
    const { text, turnaround } = injectionMap.get(nextIdToInject)!;
    injectionMap.delete(nextIdToInject);
    pendingUtterances.delete(nextIdToInject);

    console.log(`[Sequence] Injecting ID ${nextIdToInject}. Total Turnaround: ${turnaround}ms`);
    await (window as any).electronAPI.injectText(text + ' ');

    nextIdToInject++;
    pollCaret();
  }
  updateGhostTextUI();
};

const showGhostText = async (text: string) => {
  if (ghostTextTimeout) clearTimeout(ghostTextTimeout);

  // 1. Content update
  ghostText.innerText = text;

  // 2. Refresh position IMMEDIATELY to avoid jump
  try {
    const pos = await (window as any).electronAPI.getCaretPosition();
    if (pos && pos.x > 0 && pos.y > 0) {
      lastCaretPos = pos;
      // Disable transition for the "jump" to current caret
      ghostText.style.transition = 'none';
      repositionGhostText(pos);
      // Re-enable transition for smooth following
      setTimeout(() => (ghostText.style.transition = 'opacity 0.2s ease'), 10);
    } else if (lastCaretPos) {
      repositionGhostText(lastCaretPos);
    }
  } catch (e) {
    if (lastCaretPos) repositionGhostText(lastCaretPos);
  }

  // 3. Fade in
  ghostText.style.opacity = '1';
};

const hideGhostText = (delay = 0) => {
  // Don't hide if we still have pending work!
  if (isRefining || pendingUtterances.size > 0) return;

  if (ghostTextTimeout) clearTimeout(ghostTextTimeout);
  ghostTextTimeout = setTimeout(() => {
    ghostText.style.opacity = '0';
    // Clear text after fade out
    setTimeout(() => {
      if (parseFloat(ghostText.style.opacity) === 0) {
        ghostText.innerText = '';
        ghostText.style.visibility = 'hidden';
      }
    }, 300);
  }, delay);
};

// Handle Mouse Ignore logic for the full-screen overlay
orbContainer.addEventListener('mouseenter', () => {
  (window as any).electronAPI.setIgnoreMouse(false);
});
orbContainer.addEventListener('mouseleave', () => {
  if (!isSettingsOpen) {
    (window as any).electronAPI.setIgnoreMouse(true);
  }
});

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
  pollCaret(); // Start tracking cursor position immediately
  try {
    // Load Settings
    let settings = await (window as any).electronAPI.getSettings();
    currentModel = settings.deepgramModelEN;

    btnSettings.onclick = (e) => {
      e.stopPropagation();

      isSettingsOpen = true;

      (window as any).electronAPI.setIgnoreMouse(false); // Enable interaction

      (window as any).electronAPI.setFocusable(true); // Allow typing

      inputHotkey.value = settings.hotkey;

      inputGemini.value = settings.geminiModel;

      inputDgEn.value = settings.deepgramModelEN;

      inputDgZh.value = settings.deepgramModelZH;

      settingsModal.style.display = 'block';
    };

    btnSettingsCancel.onclick = () => {
      settingsModal.style.display = 'none';

      isSettingsOpen = false;

      (window as any).electronAPI.setIgnoreMouse(true);

      (window as any).electronAPI.setFocusable(false); // Restore stealth
    };

    btnSettingsSave.onclick = async () => {
      const newSettings = {
        hotkey: inputHotkey.value,

        geminiModel: inputGemini.value,

        deepgramModelEN: inputDgEn.value,

        deepgramModelZH: inputDgZh.value,

        restoreDelay: settings.restoreDelay, // Keep existing
      };

      await (window as any).electronAPI.updateSettings(newSettings);

      settings = newSettings;

      // Update local models immediately

      currentModel =
        currentLanguage === 'en-US' ? settings.deepgramModelEN : settings.deepgramModelZH;

      settingsModal.style.display = 'none';

      isSettingsOpen = false;

      (window as any).electronAPI.setIgnoreMouse(true); // Return to click-through

      (window as any).electronAPI.setFocusable(false); // Restore stealth

      console.log('Settings updated and saved.');
    };

    // Standard JS-based dragging helper
    const setupDraggable = (el: HTMLElement) => {
      let shiftX = 0;
      let shiftY = 0;

      const onMouseMove = (e: MouseEvent) => {
        el.style.left = `${e.clientX - shiftX}px`;
        el.style.top = `${e.clientY - shiftY}px`;
        el.style.bottom = 'auto';
        el.style.right = 'auto';
        el.style.transform = 'none';
        el.style.margin = '0';
      };

      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        el.style.cursor = '';
      };

      el.addEventListener('mousedown', (e: MouseEvent) => {
        if (['INPUT', 'BUTTON', 'SELECT'].includes((e.target as HTMLElement).tagName)) return;

        const rect = el.getBoundingClientRect();
        shiftX = e.clientX - rect.left;
        shiftY = e.clientY - rect.top;

        el.style.cursor = 'grabbing';
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        e.preventDefault();
      });
    };

    setupDraggable(orbContainer);
    setupDraggable(settingsModal);

    scaleFactor = await (window as any).electronAPI.getScaleFactor();
    console.log(`DPI Scale Factor: ${scaleFactor}`);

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
    const systemSampleRate = audioContext.sampleRate;
    console.log(`System Sample Rate: ${systemSampleRate} Hz`);

    const source = audioContext.createMediaStreamSource(stream);

    deepgram = createClient(apiKey);

    let speechStartTime = 0;
    let speechEndTime = 0;

    const setupDeepgram = () => {
      console.log(`Connecting to Deepgram (${currentLanguage}/${currentModel})...`);
      dgConnection = deepgram.listen.live({
        model: currentModel,
        language: currentLanguage,
        smart_format: true,
        encoding: 'linear16',
        sample_rate: systemSampleRate,
        channels: 1,
        interim_results: true,
        no_delay: true,
        endpointing: 300,
        keep_alive: true, // Enable KeepAlive at protocol level
      });

      if ((dgConnection as any).keepAlive) {
        clearInterval((dgConnection as any).keepAlive);
      }

      // Manual KeepAlive: Send a small JSON message every 3s to keep the socket warm
      (dgConnection as any).keepAlive = setInterval(() => {
        if (dgConnection && dgConnection.getReadyState() === 1) {
          // In SDK v4, we send a JSON string for keep-alive
          dgConnection.send(JSON.stringify({ type: 'KeepAlive' }));
        }
      }, 3000);

      dgConnection.on(LiveTranscriptionEvents.Open, () => {
        console.log('Deepgram Connection OPENED');
        statusIndicator.classList.add('ready');
      });
      dgConnection.on(LiveTranscriptionEvents.Error, (e: any) => {
        console.error('Deepgram Connection ERROR:', e);
        statusIndicator.classList.remove('ready', 'listening');
      });
      dgConnection.on(LiveTranscriptionEvents.Close, (e: any) => {
        console.log('Deepgram Connection CLOSED.', e);
        if ((dgConnection as any).keepAlive) {
          clearInterval((dgConnection as any).keepAlive);
        }
        statusIndicator.classList.remove('ready', 'listening');
        if (e.code !== 1000 && e.code !== 1001) {
          console.log('Reconnecting in 3s...');
          setTimeout(setupDeepgram, 3000);
        }
      });
      dgConnection.on(LiveTranscriptionEvents.Metadata, (data: any) =>
        console.log('Deepgram Metadata:', data)
      );

      dgConnection.on(LiveTranscriptionEvents.Transcript, (data: any) => {
        const transcript = data.channel?.alternatives?.[0]?.transcript;

        if (transcript && transcript.trim().length > 0) {
          const now = Date.now();

          const latency = speechStartTime ? now - speechStartTime : 0;

          const turnaround = speechEndTime ? now - speechEndTime : 0;

          console.log(
            `Transcript: "${transcript}" (Final: ${data.is_final}, Total: ${latency}ms, Turnaround: ${turnaround}ms)`
          );

          transcriptDiv.innerText = transcript;

          if (!data.is_final) {
            // Live interim result

            showGhostText(transcript);
          }

          if (data.is_final) {
            const nowTime = Date.now();

            if (transcript === lastInjectedText && nowTime - lastInjectedTime < 500) {
              console.log('Skipping fast duplicate final transcript.');

              return;
            }

            lastInjectedText = transcript;

            lastInjectedTime = nowTime;

            const seqId = nextSequenceId++;

            pendingUtterances.set(seqId, isSmartMode ? `${transcript} 🧠...` : transcript);

            updateGhostTextUI();

            statusIndicator.style.backgroundColor = '#ffffff';

            statusIndicator.style.boxShadow = '0 0 30px #ffffff';

            setTimeout(() => {
              statusIndicator.style.backgroundColor = '';

              statusIndicator.style.boxShadow = '';
            }, 150);

            if (isSmartMode) {
              (async () => {
                isRefining = true;

                try {
                  const llmStart = Date.now();

                  // Fetch OS Context right before LLM call

                  const context = await (window as any).electronAPI.getContext();

                  const resultObj = await (window as any).electronAPI.refineText(
                    transcript,
                    context
                  );

                  const duration = Date.now() - llmStart;

                  const refined = resultObj.text;

                  console.log(`[LLM] ID ${seqId} done in ${duration}ms`);

                  // Mark as Ready in the UI

                  pendingUtterances.set(seqId, `${refined} ✅`);

                  updateGhostTextUI();

                  injectionMap.set(seqId, { text: refined, turnaround: turnaround + duration });
                } catch (e) {
                  console.error(`[LLM] ID ${seqId} error:`, e);

                  pendingUtterances.set(seqId, transcript); // Remove icon on error

                  injectionMap.set(seqId, { text: transcript, turnaround: turnaround });
                } finally {
                  isRefining = false;

                  processInjectionSequence();
                }
              })();
            } else {
              injectionMap.set(seqId, { text: transcript, turnaround });

              processInjectionSequence();
            }

            if (!isSpeaking) {
              speechStartTime = 0;
            }

            speechEndTime = 0;
          }
        } else {
          console.log('Empty transcript received');
        }
      });
    };

    const switchLanguage = (lang: string, model: string) => {
      if (currentLanguage === lang) return;
      console.log(`Switching to ${lang}...`);
      currentLanguage = lang;
      currentModel = model;

      // Update UI
      btnEn.classList.toggle('active', lang === 'en-US');
      btnZh.classList.toggle('active', lang === 'zh-CN');

      // Close current connection and restart
      if (dgConnection) {
        // We use a standard close code to avoid the auto-reconnect loop
        dgConnection.finish();
      }
      setupDeepgram();
    };

    btnEn.addEventListener('click', () => switchLanguage('en-US', settings.deepgramModelEN));
    btnZh.addEventListener('click', () => switchLanguage('zh-CN', settings.deepgramModelZH));
    btnSmart.onmousedown = (e) => {
      e.stopPropagation();
      isSmartMode = !isSmartMode;
      btnSmart.classList.toggle('active', isSmartMode);
      orbWrapper.classList.toggle('smart-active', isSmartMode);
      smartStatus.innerText = `Smart: ${isSmartMode ? 'ON' : 'OFF'}`;
      smartStatus.style.color = isSmartMode ? '#33aaff' : '#888';
      console.log(`🧠 Smart Mode: ${isSmartMode ? 'ON' : 'OFF'}`);

      // Visual feedback to force a renderer tick
      statusIndicator.style.transform = 'scale(1.2)';
      setTimeout(() => (statusIndicator.style.transform = ''), 100);
    };

    setupDeepgram();

    vad = new VAD();
    await vad.init('/silero_vad_v6.2.onnx');

    const blob = new Blob([workletCode], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    await audioContext.audioWorklet.addModule(url);
    const workletNode = new AudioWorkletNode(audioContext, 'audio-processor');

    source.connect(workletNode);
    workletNode.connect(audioContext.destination);

    let hangoverTimeout: any = null;

    const preRollBuffer: Int16Array[] = [];
    const PRE_ROLL_CHUNKS = 10;

    const targetRate = 16000;
    const ratio = systemSampleRate / targetRate;
    let vadAccumulator: Float32Array = new Float32Array(0);

    workletNode.port.onmessage = async (event) => {
      if (!isActive) {
        statusIndicator.classList.remove('ready', 'listening');

        hideGhostText();

        return;
      }

      // Ensure ready class is present if active

      if (dgConnection && dgConnection.getReadyState() === 1) {
        statusIndicator.classList.add('ready');
      }

      const audioFrame = event.data; // Float32Array (System Rate)

      // 1. High-quality Int16 for Deepgram/Debug

      const highQualInt16 = new Int16Array(audioFrame.length);

      for (let i = 0; i < audioFrame.length; i++) {
        highQualInt16[i] = Math.max(-1, Math.min(1, audioFrame[i])) * 0x7fff;
      }

      // 2. Resample to 16kHz ONLY for VAD

      const outputLength = Math.floor(audioFrame.length / ratio);

      const resampledFrameVAD = new Float32Array(outputLength);

      for (let i = 0; i < outputLength; i++) {
        const idx = Math.floor(i * ratio);

        if (idx < audioFrame.length) {
          resampledFrameVAD[i] = audioFrame[idx];
        }
      }

      // Ring Buffer (High Quality)

      preRollBuffer.push(highQualInt16);

      if (preRollBuffer.length > PRE_ROLL_CHUNKS) preRollBuffer.shift();

      // 3. VAD Accumulator

      const newAcc = new Float32Array(vadAccumulator.length + resampledFrameVAD.length);

      newAcc.set(vadAccumulator);

      newAcc.set(resampledFrameVAD, vadAccumulator.length);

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
          console.log('Speech RESUMED (Hangover cleared)');

          clearTimeout(hangoverTimeout);

          hangoverTimeout = null;

          if (ghostTextTimeout) clearTimeout(ghostTextTimeout); // Clear here too

          speechEndTime = 0;

          if (speechStartTime === 0) {
            speechStartTime = Date.now();
          }
        }

        if (!isSpeaking) {
          console.log('Speech STARTED');

          if (ghostTextTimeout) clearTimeout(ghostTextTimeout); // Cancel any pending hide

          speechStartTime = Date.now();

          speechEndTime = 0;

          isSpeaking = true;

          statusIndicator.classList.add('listening');

          if (dgConnection && dgConnection.getReadyState() === 1) {
            const totalLen = preRollBuffer.reduce((acc, c) => acc + c.length, 0);

            if (totalLen > 0) {
              const combined = new Int16Array(totalLen);

              let offset = 0;

              for (const chunk of preRollBuffer) {
                combined.set(chunk, offset);

                offset += chunk.length;
              }

              console.log(`Sending pre-roll: ${combined.byteLength} bytes`);

              dgConnection.send(combined);

              (window as any).electronAPI.saveAudioChunk(combined.buffer, systemSampleRate);
            }

            return;
          }
        }
      } else if (isSpeaking && !hangoverTimeout) {
        console.log('Speech STOPPING (Hangover started)');

        speechEndTime = Date.now();

        // Force Deepgram to finalize the current utterance immediately

        if (dgConnection && dgConnection.getReadyState() === 1) {
          dgConnection.finalize();
        }

        hangoverTimeout = setTimeout(() => {
          console.log('Speech STOPPED (Hangover ended)');

          isSpeaking = false;

          statusIndicator.classList.remove('listening');

          hangoverTimeout = null;

          hideGhostText(300); // Faster hide
        }, 1000);
      }

      if (isSpeaking && dgConnection.getReadyState() === 1) {
        dgConnection.send(highQualInt16);

        (window as any).electronAPI.saveAudioChunk(highQualInt16.buffer, systemSampleRate);
      }
    };

    transcriptDiv.innerText = 'Ready! Speak now...';

    (window as any).electronAPI.onToggleDictation(() => {
      isActive = !isActive;

      console.log(`Dictation state changed: ${isActive ? 'ACTIVE' : 'INACTIVE'}`);

      if (!isActive) {
        statusIndicator.classList.remove('ready', 'listening');

        transcriptDiv.innerText = 'Paused (Press Ctrl+Space to resume)';

        hideGhostText();
      } else {
        transcriptDiv.innerText = 'Resumed! Ready...';

        pollCaret();
      }
    });

    pollCaret();
  } catch (error: any) {
    console.error('Initialization failed:', error);

    transcriptDiv.innerText = 'Initialization failed: ' + error.message;
  }
}

init().catch(console.error);
