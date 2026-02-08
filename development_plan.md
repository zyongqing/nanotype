# Nanotype Development Plan

## Phase 1: The Prototype (Completed)
- [x] **Scaffold & Build**: Electron + Vite + TypeScript setup.
- [x] **Audio ears**: MediaDevices + Silero VAD v6.2.
- [x] **Core Brain**: WebSocket streaming to Deepgram Nova-2/3.
- [x] **Ghost Keyboard**: Clipboard Dance via PowerShell (WScript.Shell).
- [x] **Stealth UI**: Floating Orb + Always-on-Top + Focus Safety.
- [x] **Language Support**: Manual EN/ZH toggle with specific models.
- [x] **Latency Optimization**: Sub-500ms turnaround achieved via aggressive flushes.

## Phase 2: The "Instant" Streaming Experience (Current)

### 1. Optimistic UI (Ghost Text)
- [x] **Real-time Preview**: Implemented floating text bubble.
- [x] **Ghost Overlay**: Caret-following text bubble implemented with sub-250ms polling.
- [ ] **Visual Polish**: Revert from "Debug Yellow" to professional stealth styling.

### 2. Native Bridge Upgrade (Windows UIA)
- [ ] **Direct Injection**: Move beyond the "Clipboard Dance" by implementing Windows **UI Automation (UIA)**.
- [x] **Caret Tracking**: Hybrid UIA + Win32 implementation with DPI scaling support.
- [x] **Reliability**: Implemented **Injection Queue** to handle rapid successive utterances.

### 3. Intelligence Layer (Text Refinement)
- [ ] **LLM Integration**: Pass the final raw transcript to a fast LLM (Groq/Llama-3) for grammar correction.
- [ ] **Context-Awareness**: Feed the text *surrounding* the cursor into the LLM.

### 4. Advanced Stability
- [x] **Error Recovery**: Auto-reconnection and Heartbeat (KeepAlive) logic.
- [ ] **Resource Management**: Implement automatic "sleep" for the VAD model when inactive.

## Phase 3: The "Voice OS" Ecosystem
- [ ] **Custom Vocabulary**: User-defined dictionary for technical terms/names.
- [ ] **Voice Commands**: "Delete last sentence," "New paragraph," "Undo."
- [ ] **Cross-Platform**: Bring the Phase 2 optimizations to macOS.