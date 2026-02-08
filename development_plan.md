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

## Phase 3: Intelligence & Refinement (Current)

### 1. Intelligence Layer (Text Refinement)
- [x] **LLM Integration**: Integrated Google Gemini (`gemini-flash-latest`) via `@google/genai` for real-time grammar correction and disfluency removal.
- [ ] **Context-Awareness**: Use Windows UIA to feed the text *surrounding* the cursor into the LLM.

### 2. User Experience Polish
- [x] **Visual Polish**: Transitioned Ghost Text from "Debug Yellow" to professional stealth styling (glass-blur, subtle colors).
- [x] **Smart Toggle**: Added 🧠 button to UI to enable/disable LLM refinement.
- [ ] **Auto-Punctuation**: Fine-tune model settings for natural flow.
- [ ] **Custom Vocabulary**: Dictionary for technical terms and user names.

### 3. Native Bridge Evolution
- [ ] **Direct UIA Injection**: Move beyond the clipboard for apps that support UIA ValuePattern.
- [ ] **Voice Commands**: Implement "Delete last word," "Undo," "New paragraph."
