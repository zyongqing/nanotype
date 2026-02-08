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
- **VAD Strategy**: Silero VAD v6.2 runs in an **Audio Worklet** to ensure responsive audio processing.
- **Multilingual Support**: Uses a manual toggle for reliability. English is powered by **Nova-3** (highest accuracy), while Chinese uses **Nova-2** (proven stability).
- **UI State Machine**: 
  - Blue: Connected and Ready.
  - Pulsing Green: Speech detected (VAD Active).
  - White Flash: Text successfully injected.
- **Architecture**: Gated streaming model with 16kHz resampling for all STT providers.

## Lessons Learned (Engineering Notes)
- **Model Specifics**: Nova-3 is superior for English, but Nova-2 remains the better choice for Mandarin Chinese as of this version.
- **Event Handling**: Manual connection management (using `.finish()` and `setupDeepgram`) is necessary when switching models/languages to avoid connection state conflicts.
- **UI Dragging**: `-webkit-app-region: drag` is effective for frameless windows but must be disabled (`no-drag`) for interactive elements like buttons.
- **PowerShell Simulation**: `SendKeys` via PowerShell/COM remains the most robust zero-dependency injection method on Windows.

## Project Roadmap
1. [x] Core Pipeline (VAD + Deepgram + Injection)
2. [ ] Overlay UI (Frameless, Transparent, Always-on-Top)
3. [ ] Global Hotkeys (Toggle Listening)
4. [ ] Latency & Accuracy Optimization