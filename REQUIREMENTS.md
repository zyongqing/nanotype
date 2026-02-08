# Nanotype: Project Requirements & Specification

## 1. Project Vision: The "Voice OS"
Nanotype is designed to be a "Voice Operating System" layer—a frictionless interface that allows users to type into **any** desktop application using their voice. Unlike traditional dictation software which is often slow, modal, and inaccurate, Nanotype aims to be:
- **Invisible**: It runs in the background ("stealth mode").
- **Universal**: It works in IDEs, chat apps, browsers, and legacy ERPs without plugins.
- **Instant**: It targets sub-500ms latency to maintain cognitive flow.
- **Intent-Driven**: (Phase 2) It will eventually refine text using LLMs rather than just transcribing phonemes.

## 2. Business Objectives
1.  **Zero-Friction Input**: The user should never have to open a special window to dictate. They press a hotkey, speak, and text appears where their cursor is.
2.  **Privacy & Transparency**: The user must always know when the microphone is active (visual feedback) and trust that audio is not recorded constantly (Local VAD gating).
3.  **Reliability**: The application must never crash the target application or "steal focus," forcing the user to click back to their work.
4.  **Professional Speed**: The system must be fast enough for a power user to replace keyboard typing for sentences and paragraphs.

## 3. Functional Requirements

### 3.1 Audio Pipeline ("The Ears")
- **Capture**: Capture system microphone audio at high fidelity (44.1kHz/48kHz).
- **Voice Activity Detection (VAD)**:
    - **Local Processing**: Run Silero VAD v6.2 locally (in an Audio Worklet) to detect speech vs. silence.
    - **Gated Streaming**: Only transmit audio to the cloud when speech is detected to save bandwidth and ensure privacy.
    - **Pre-Roll**: Buffer the last 300-500ms of audio to ensure the start of the sentence is not cut off.
- **Streaming**: Use persistent WebSockets for bidirectional audio/text flow (Deepgram SDK v4).

### 3.2 Transcription ("The Brain")
- **Provider**: Deepgram Nova-2 (Chinese/Multilingual) and Nova-3 (English).
- **Multi-Language**:
    - Support manual toggling between English (`en-US`) and Mandarin Chinese (`zh-CN`).
    - Use specific models optimized for each language.
- **Latency Optimization**:
    - Force-finalize transcription immediately upon VAD "Silence" detection.
    - Keep sockets open with `KeepAlive` packets to prevent connection startup latency.

### 3.3 Text Injection ("The Ghost Keyboard")
- **Mechanism**: Use the "Clipboard Dance" strategy:
    1.  Save current clipboard content.
    2.  Write transcript to clipboard.
    3.  Simulate `Ctrl+V` (Paste) event.
    4.  Restore original clipboard content.
- **Implementation**: On Windows, use `WScript.Shell` via PowerShell for the fastest, most reliable execution (~50ms injection time).
- **Safety**: Verify injection success and handle edge cases where the clipboard is locked.

### 3.4 User Interface ("The Face")
- **Ghost Text Overlay**: A full-screen transparent layer that displays interim transcription results directly at the user's caret position.
- **Caret Tracking**: Real-time tracking of the system-wide text cursor using a hybrid UIA/Win32 persistent sidecar.
- **Floating Orb**: A minimal, frameless, transparent window (120x180px) for status and controls.
- **Positioning**: Automatically placed in the bottom-right of the primary display.
- **Stealth**: `skipTaskbar: true` (does not appear in taskbar/Alt-Tab).
- **Focus Management**: The window must be **Non-Focusable** (`focusable: false`). Interacting with it (e.g., clicking language toggle) must *not* remove focus from the user's active editor.
- **Visual States**:
    - **Blue**: Connected & Ready.
    - **Pulsing Green**: Listening (Speech Detected).
    - **White Flash**: Text Injected.
    - **Gray**: Inactive/Paused.

### 3.5 Control
- **Global Hotkey**: `Ctrl+Space` toggles the "Listening" state on/off.
- **Interaction**: The UI supports drag-and-drop for repositioning (via CSS `-webkit-app-region: drag`), but buttons must remain clickable (`no-drag`).

## 4. Technical Constraints & Decisions

### 4.1 Platform
- **Target**: Windows (win32) primarily.
- **Shell**: Use PowerShell for all system interactions. Avoid compilation-heavy native modules (`node-gyp`) if possible to ensure easy portability.

### 4.2 Code Standards
- **Framework**: Electron + TypeScript + Vite.
- **Quality**: ESLint v9 + Prettier (with `husky` and `lint-staged` hooks).
- **Audio**:
    - Send **Native Sample Rate** audio to Deepgram (Cloud resampling is superior).
    - Resample to **16kHz** locally *only* for the VAD model.

### 4.3 Architecture
- **Main Process**: Handles global shortcuts, system clipboard, window management, and debug file I/O (using asynchronous streams).
- **Renderer Process**: Handles Audio Context, VAD inference (OnnxRuntime Web), WebSocket streaming, and UI logic.
- **Communication**: IPC bridges for secure communication between Main and Renderer.

## 5. Roadmap

### Phase 1: The Prototype (Completed)
- [x] Basic Audio Loop (Record -> Transcribe -> Paste).
- [x] Local VAD Gating.
- [x] Low-Latency Optimization (<500ms).
- [x] Floating Stealth UI.
- [x] Global Hotkeys.

### Phase 2: Intelligence & Context (Next Steps)
- [ ] **LLM Refinement**: Pass raw transcripts to a fast LLM (e.g., Groq/Llama-3 or GPT-4o-mini) to fix grammar and remove disfluencies ("um", "uh") before pasting.
- [ ] **Context Injection**: Use OS Accessibility APIs (UI Automation on Windows) to read the text *around* the cursor to help the AI understand context (e.g., "Complete this function...").
- [ ] **Optimistic UI**: Display "ghost text" (gray preview) near the cursor while the user speaks, replacing it with the final text upon completion.
