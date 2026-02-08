# Phase 1 Development Plan: The "Typing" Dictaphone Prototype

## 1. Project Initialization & Infrastructure
- [x] **Scaffold Electron App**: Initialize a new TypeScript-based Electron project using Vite.
- [x] **Configure Build System**: Set up `electron-builder` and `electron-vite`.
- [x] **Security**: Initial setup (Context Isolation, Preload).
- [x] **Development Environment**: Configured ESLint v9, Prettier, and Git hooks for Windows-first development.

## 2. Audio Pipeline (The "Ears")
- [x] **Audio Capture**: Implement `MediaDevices.getUserMedia` with noise suppression.
- [x] **Local VAD Integration**:
    - [x] Silero VAD v6.2 (ONNX) in Renderer.
    - [x] Audio Worklet for low-latency processing.
    - [x] Ring Buffer (Pre-roll) to capture start of speech.
- [x] **Streaming Architecture**:
    - [x] WebSocket connection to Deepgram Nova-2/Nova-3 (SDK v4).
    - [x] Gated streaming (only send audio when VAD is active).
    - [x] **Dual-Rate Processing**: Native 48kHz for STT accuracy, 16kHz for local VAD.
    - [x] **Stability**: Auto-reconnection and KeepAlive logic implemented.

## 3. Native Bridge & Injection (The "Ghost Keyboard")
- [x] **Focus Management**:
    - [x] **Non-Focusing Window**: Configured `focusable: false` and `showInactive()`.
    - [x] UI elements no longer steal focus from the target application.
- [x] **Text Injection Strategies**:
    - [x] **Clipboard Dance**: Save clip -> Copy -> `Ctrl+V` (PowerShell/COM) -> Restore clip.
    - [x] **Optimization**: Switched to `WScript.Shell` for reliable, fast injection (~50-100ms).

## 4. User Interface (The "Face")
- [x] **Overlay Window**:
    - [x] Set `alwaysOnTop: true`, `frame: false`, `transparent: true`.
    - [x] **Floating Orb UI**: Small compact orb in bottom-right corner.
    - [x] **Native Feel**: `skipTaskbar: true` and window dragging.
- [x] **Visual Feedback**:
    - [x] Multi-state indicator (Blue=Ready, Pulsing Green=Listening, White=Success).
    - [x] Real-time transcript display in UI.
    - [x] **Language Toggle**: Support for EN (Nova-3) and ZH (Nova-2) with hover-transparency.

## 5. Logic & State Management
- [x] **State Management**: Implementation of `isSpeaking` logic, `isActive` toggle, and hangover timer.
- [x] **Hotkeys**: Registered `Ctrl+Space` global shortcut to toggle dictation state.

## 6. Testing & Refinement
- [x] **Audio Quality Verification**: High-quality asynchronous debug WAV recording implemented.
- [x] **Latency Test**: Achieved **sub-500ms turnaround** via `dgConnection.finalize()` and optimized injection.
- [x] **Language Accuracy**: Optimized for Mandarin Chinese via high-res audio streaming.