# Phase 1 Development Plan: The "Typing" Dictaphone Prototype

## 1. Project Initialization & Infrastructure
- [x] **Scaffold Electron App**: Initialize a new TypeScript-based Electron project using Vite.
- [x] **Configure Build System**: Set up `electron-builder` and `electron-vite`.
- [x] **Security**: Initial setup (Context Isolation, Preload). *Note: CSP needs refinement to remove dev warnings.*

## 2. Audio Pipeline (The "Ears")
- [x] **Audio Capture**: Implement `MediaDevices.getUserMedia` with noise suppression.
- [x] **Local VAD Integration**:
    - [x] Silero VAD v6.2 (ONNX) in Renderer.
    - [x] Audio Worklet for low-latency processing.
    - [x] Ring Buffer (Pre-roll) to capture start of speech.
- [x] **Streaming Architecture**:
    - [x] WebSocket connection to Deepgram Nova-2 (SDK v4).
    - [x] Gated streaming (only send audio when VAD is active).
    - [x] Handle real-time transcripts and metadata.

## 3. Native Bridge & Injection (The "Ghost Keyboard")
- [ ] **Focus Management**:
    - [ ] Research/Implement native window detection to avoid stealing focus.
    - [ ] Set `setIgnoreMouseEvents(true)` for the overlay.
- [x] **Text Injection Strategies**:
    - [x] **Clipboard Dance**: Save clip -> Copy -> `Ctrl+V` (PowerShell) -> Restore clip.

## 4. User Interface (The "Face")
- [ ] **Overlay Window**:
    - [ ] Convert main window to frameless, transparent, always-on-top.
    - [ ] Position window appropriately (e.g., bottom-right or near cursor).
- [x] **Visual Feedback**:
    - [x] Basic state indicators (Status light).
    - [x] Real-time transcript display in UI.

## 5. Logic & State Management
- [x] **State Management**: Basic implementation of `isSpeaking` logic and hangover timer.
- [ ] **Hotkeys**: Register global shortcuts (e.g., `Ctrl+Space`) to toggle dictation.

## 6. Testing & Refinement
- [x] **Audio Quality Verification**: Debug WAV saving implemented and verified.
- [ ] **Latency Test**: Optimize for <1s turnaround.
- [ ] **Application Compatibility**: Currently tested in Notepad.