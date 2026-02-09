# Nanotype Development Plan

## Phase 1: The Prototype (Completed)
- [x] **Scaffold & Build**: Electron + Vite + TypeScript setup.
- [x] **Audio ears**: MediaDevices + Silero VAD v6.2.
- [x] **Core Brain**: WebSocket streaming to Deepgram Nova-2/3.
- [x] **Ghost Keyboard**: Clipboard Dance via PowerShell (WScript.Shell).
- [x] **Stealth UI**: Floating Orb + Always-on-Top + Focus Safety.
- [x] **Language Support**: Manual EN/ZH toggle with specific models.
- [x] **Latency Optimization**: Sub-500ms turnaround achieved.

## Phase 2: The "Instant" Streaming Experience (Completed)
- [x] **Optimistic UI (Ghost Text)**: Floating text bubble that follows the caret.
- [x] **Caret Tracking**: Persistent PowerShell Sidecar for low-latency cursor position retrieval.
- [x] **DPI Scaling**: Support for high-resolution displays.
- [x] **Reliability**: Implemented **Injection Queue** and **Duplicate Transcript Protection**.
- [x] **Stability**: Heartbeat (KeepAlive) logic to maintain long connections.

## Phase 3: Intelligence & Refinement (Completed)
- [x] **LLM Integration**: Integrated Google Gemini via `@google/genai`.
- [x] **Parallel Architecture**: "Parallel Refine, Serial Inject" for maximum throughput.
- [x] **Contextual UI**: Multi-utterance status icons (🧠, ✅) in the Ghost Text bubble.
- [x] **Visual Polish**: Professional stealth styling with **Rainbow Halo** for Smart Mode.

## Phase 4: Context Awareness & Native Bridge (Current)

### 1. Context Injection
- [x] **Context Awareness**: Implemented `get_context` sidecar command with Base64 integrity.
- [x] **Technical Documentation**: Created `NANOTYPE_TECHNICAL_CHALLENGE.md` with reproduction test cases.
- [ ] **IDE Integration**: Research side-channels for reliable context in VS Code/Chrome.

### 2. Native Bridge Evolution
- [x] **Direct UIA Injection**: Native Rust bridge with "Atomic Paste" and "Wake Up" protocol.
- [ ] **Voice Commands**: Implement "Delete last word," "Undo," "New paragraph" via Command Mode (Modifier Key).

### 3. Polish & Packaging
- [ ] **Settings Panel**: Allow users to customize hotkeys and model names via UI.
- [ ] **Production Build**: Finalize code signing and Windows installer.
