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
- **VAD Strategy**: Silero VAD v6.2 runs in an **Audio Worklet**. High-quality audio is gated and sent to STT providers only when speech is active.
- **Audio Quality**: Preserve the **Native Sample Rate** (44.1kHz/48kHz) for cloud STT providers to leverage their superior server-side resamplers.
- **Debug Recording**: Uses an **asynchronous WriteStream** in the main process to prevent disk I/O from blocking the audio thread and causing jitter.

## Lessons Learned (Engineering Notes)
- **Startup Stutter**: The "double sound" effect at the start of speech was caused by the current frame being included in both the pre-roll buffer and the immediate live stream. Fixed by returning early after pre-roll transmission.
- **Jitter Root Cause**: Synchronous file operations (`appendFileSync`) in the main process can block the event loop, causing dropped samples in high-resolution audio streams.
- **Model Specifics**: Nova-3 is superior for English, but Nova-2 remains the preferred choice for Mandarin Chinese in this context.
- **Deepgram Events**: Standardized on `LiveTranscriptionEvents` constants to ensure cross-version compatibility.

## Project Roadmap
1. [x] Core Pipeline (VAD + Deepgram + Injection)
2. [ ] Overlay UI (Frameless, Transparent, Always-on-Top)
3. [ ] Global Hotkeys (Toggle Listening)
4. [ ] Latency & Accuracy Optimization