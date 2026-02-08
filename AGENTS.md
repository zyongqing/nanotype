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

## Technical Decisions & Constraints
- **UI Strategy**: Implemented as a **Floating Overlay Orb** (120x180px) in the bottom-right corner.
  - **Window Properties**: `frameless`, `transparent`, `alwaysOnTop`, `skipTaskbar`.
  - **Interaction**: Draggable via CSS `-webkit-app-region: drag`.
- **Text Injection**: Standard strategy is the "Clipboard Dance" (Save -> Copy -> Paste -> Restore).
- **VAD Strategy**: Silero VAD v6.2 runs in an **Audio Worklet**. High-quality audio is gated and sent to STT providers only when speech is active.
- **Multilingual Support**: Uses a manual toggle for reliability. English (Nova-3) and Chinese (Nova-2).
- **Audio Quality**: Preserve the **Native Sample Rate** (44.1kHz/48kHz) for cloud STT providers.
- **Debug Recording**: Uses an **asynchronous WriteStream** in the main process to prevent disk I/O from blocking the audio thread.

## Lessons Learned (Engineering Notes)
- **Window Positioning**: Using `electron.screen.getPrimaryDisplay()` allows precise placement relative to the user's work area.
- **Startup Stutter**: The "double sound" effect at the start of speech was caused by the current frame being included in both the pre-roll buffer and the immediate live stream.
- **Jitter Root Cause**: Synchronous file operations in the main process can block the event loop, causing dropped samples.
- **Model Specifics**: Nova-3 is superior for English, but Nova-2 remains the preferred choice for Mandarin Chinese.
- **Deepgram Events**: Standardized on `LiveTranscriptionEvents` constants to ensure cross-version compatibility.

## Project Roadmap
1. [x] Core Pipeline (VAD + Deepgram + Injection)
2. [x] Overlay UI (Floating Orb, Transparent, Always-on-Top)
3. [x] Global Hotkeys (Ctrl+Space Toggle)
4. [ ] Focus Management (Prevent Focus Stealing)
5. [ ] Latency & Accuracy Optimization
