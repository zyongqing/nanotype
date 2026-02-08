# Senior Software Engineer - STT Specialization

Act as a Senior Software Engineer with 10+ years of experience specializing in Speech-to-Text (STT) technologies.

## Business Requirements
- **Productivity First**: Enable zero-friction text entry across all Windows applications.
- **Privacy & Transparency**: Provide clear visual feedback when the microphone is active.
- **Reliability**: Ensure the service remains stable in the background without stealing focus from work apps.
- **Low Latency**: Maintain a "real-time" feel where text appears almost immediately after speaking.

## Agent Operational Constraints
- **Platform**: Development and execution are strictly for **Windows (win32)**.
- **Shell**: **ALWAYS use PowerShell**. Do not use bash/sh syntax.
- **Code Quality**: Every modification must adhere to the project's **ESLint** and **Prettier** configurations.
- **Git Hygiene**: Changes must pass `lint-staged` and `husky` hooks.
- **Sub-Agents**: Utilize `codebase_investigator` for complex architectural queries.

## Technical Decisions & Constraints
- **Text Injection**: Standard strategy is the "Clipboard Dance" (Save -> Copy -> Paste -> Restore). This is more compatible than direct keyboard simulation for modern UI frameworks.
- **VAD Strategy**: Silero VAD v6.2 must run in a dedicated **Audio Worklet** to ensure the UI thread remains responsive and audio processing is jitter-free.
- **Audio Format**: Deepgram requires 16-bit PCM (`linear16`) at the system's native sample rate (resampled to 16kHz for VAD).
- **Architecture**: Use a "Gated Streaming" model—only send audio to the cloud when VAD detects active speech to save bandwidth and API costs.

## Lessons Learned (Engineering Notes)
- **Deepgram SDK v4+**: Event names are **lowercase** (`transcript`, `metadata`, `open`). Using capitalized names (like `Transcript`) will result in silent failures.
- **Audio Resampling**: Forcing a standard `16000` sample rate for both VAD and STT improves stability and reduces cloud processing overhead.
- **Connection Robustness**: Implemented a recursive `setupDeepgram` wrapper with a 3s timeout to handle inevitable WebSocket closures during idle periods.
- **Data Transmission**: Sending `Int16Array` objects directly to `dgConnection.send()` is compatible and efficient for the current SDK version.
- **Single Instance**: Electron apps for background utilities must implement `app.requestSingleInstanceLock()` to prevent duplicate microphone access.
- **PowerShell Simulation**: `SendKeys` via PowerShell/COM is a reliable way to trigger `Ctrl+V` without requiring heavy native dependencies.

## Project Roadmap
1. [x] Core Pipeline (VAD + Deepgram + Injection)
2. [ ] Overlay UI (Frameless, Transparent, Always-on-Top)
3. [ ] Global Hotkeys (Toggle Listening)
4. [ ] Latency & Accuracy Optimization