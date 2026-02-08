# Nanotype Development Plan

## Phase 1: The Prototype (Completed)
- [x] **Scaffold & Build**: Electron + Vite + TypeScript setup.
- [x] **Audio ears**: MediaDevices + Silero VAD v6.2.
- [x] **Core Brain**: WebSocket streaming to Deepgram Nova-2/3.
- [x] **Ghost Keyboard**: Clipboard Dance via PowerShell (WScript.Shell).
- [x] **Stealth UI**: Floating Orb + Always-on-Top + Focus Safety.
- [x] **Language Support**: Manual EN/ZH toggle with specific models.
- [x] **Latency Optimization**: Sub-500ms turnaround achieved via aggressive flushes.

## Phase 2: The "Instant" Streaming Experience (Completed)
- [x] **Optimistic UI (Ghost Text)**: Floating text bubble that follows the caret.
- [x] **Caret Tracking**: Persistent PowerShell Sidecar for low-latency cursor position retrieval.
- [x] **DPI Scaling**: Support for high-resolution displays.
- [x] **Reliability**: Implemented **Injection Queue** and **Duplicate Transcript Protection**.
- [x] **Stability**: Heartbeat (KeepAlive) logic to maintain long connections.

## Phase 3: Intelligence & Refinement (Completed)
- [x] **LLM Integration**: Integrated Google Gemini (`gemini-flash-latest`) via `@google/genai`.
- [x] **Parallel Architecture**: "Parallel Refine, Serial Inject" for maximum throughput.
- [x] **Contextual UI**: Multi-utterance status icons (🧠, ✅) in the Ghost Text bubble.
- [x] **Visual Polish**: Professional stealth styling with glass-blur effect.

## Phase 4: Native Bridge Evolution (Next Steps)

### 1. Context Injection
- [ ] **Context Awareness**: Use Windows UIA to feed the text *surrounding* the cursor into the LLM so it can complete thoughts accurately.

### 2. Native Bridge Evolution
- [ ] **Direct UIA Injection**: Move beyond the clipboard for apps that support UIA ValuePattern.
- [ ] **Voice Commands**: Implement "Delete last word," "Undo," "New paragraph."

### 3. Polish & Packaging
- [ ] **Settings Panel**: Allow users to customize hotkeys and model names via UI.
- [ ] **Installation**: Configure `electron-builder` for one-click Windows installation.