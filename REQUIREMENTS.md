# Nanotype: Project Requirements & Specification

## 1. Project Vision: The "Voice OS"
Nanotype is designed to be a "Voice Operating System" layer—a frictionless interface that allows users to type into **any** desktop application using their voice. Unlike traditional dictation software which is often slow, modal, and inaccurate, Nanotype aims to be:
- **Invisible**: It runs in the background ("stealth mode").
- **Universal**: It works in IDEs, chat apps, browsers, and legacy ERPs without plugins.
- **Instant**: It targets sub-500ms latency to maintain cognitive flow.
- **Intent-Driven**: It refines text using LLMs rather than just transcribing phonemes.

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

### 3.2 Transcription & Intelligence ("The Brain")
- **Provider**: Deepgram Nova-2 (Chinese/Multilingual) and Nova-3 (English).
- **Multi-Language**: Support manual toggling between English (`en-US`) and Mandarin Chinese (`zh-CN`).
- **Refinement (Smart Mode)**: Use Google Gemini (`gemini-flash-latest`) to fix grammar, remove disfluencies ("um", "uh"), and ignore spoken instructions (prompt injection safety).
- **Context-Aware Completion**: (Beta) Uses surrounding text to improve accuracy and flow. *Currently optimized for Notepad and Word; limited support for VS Code.*
- **Parallel Pipeline**: Process multiple utterances in parallel via LLM while maintaining strict sequential injection order to guarantee word flow.

### 3.3 Text Injection ("The Ghost Keyboard")
- **Mechanism**: Use the **Atomic Paste Injection** strategy:
    1.  Write transcript to system clipboard.
    2.  Simulate `Ctrl+V` (Paste) event via Win32 `SendInput`.
    3.  Restore original clipboard content (background/session-based).
- **Implementation**: Native **Rust Sidecar** (`nanotype-bridge`) using the `windows-rs` crate for sub-5ms latency and direct COM access.
- **Queueing**: Implemented an injection queue to handle rapid dictation without dropping or jumbling text, with dynamic cool-down timers.

### 3.4 User Interface ("The Face")
- **Ghost Text Overlay**: A full-screen transparent layer that displays interim and refining results directly at the user's caret position.
- **Caret Tracking**: Real-time tracking of the system-wide text cursor using a native Rust/UIA bridge.
- **Visual Feedback**:
    - **Orb**: Pulsing states (Blue=Ready, Green=Listening, White=Success).
    - **Status Icons**: `🧠` for refining, `✅` for ready-to-inject.
    - **Hover Interaction**: Transparent controls that become interactive only on mouse hover.

### 3.5 Control
- **Global Hotkey**: `Ctrl+Space` toggles the "Listening" state on/off.
- **Interaction**: The UI supports drag-and-drop for repositioning.

## 4. Technical Constraints & Decisions

### 4.1 Platform
- **Target**: Windows (win32) primarily.
- **Shell**: High-performance Native Rust Bridge (sidecar) for OS interop (UIA/Win32).

### 4.2 Code Standards
- **Framework**: Electron + TypeScript + Vite.
- **Quality**: ESLint v9 + Prettier (with `husky` and `lint-staged` hooks).
- **Audio**: Native Sample Rate streaming for STT; 16kHz for local VAD.

## 5. Roadmap

### Phase 1 & 2: Core & Instant Experience (Completed)
- [x] Basic Audio Loop (Record -> Transcribe -> Paste).
- [x] Local VAD Gating & Low-Latency (<500ms).
- [x] Floating Stealth UI & Global Hotkeys.
- [x] **LLM Refinement**: Integrated Gemini for grammar and filler removal.
- [x] **Ghost Text**: Real-time caret-following text preview.
- [x] **Parallelism**: Parallel LLM refinement with ordered sequential injection.

### Phase 3: Native Bridge & Ecosystem (Completed)

- [ ] **Context Awareness**: Use Windows UIA to feed the text *surrounding* the cursor into the LLM.

- [x] **Native Bridge**: Native Rust sidecar for sub-5ms latency and OS interop.

- [x] **Atomic Injection**: Bypassed message queue bottlenecks via Atomic Paste Injection.



### Phase 4: Polish & Voice Commands (Next Steps)

- [ ] **Voice Commands**: Implement "Delete last word," "Undo," "New paragraph" via Command Mode.

- [ ] **UI Polish**: Add a history view and settings panel.
