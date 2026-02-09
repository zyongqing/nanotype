# Implementation Notes & Engineering Archive

This document captures the "Why" behind the "How." It archives specific technical hurdles, architectural decisions, and lessons learned during the development of Nanotype.

## 1. Transcription (Deepgram SDK v4+)

### Event Naming Gotcha
- **Lesson**: In Deepgram JS SDK v4, all event names are **lowercase** (e.g., `transcript`, `metadata`, `open`, `close`).
- **Error**: Using capitalized names like `Transcript` will fail silently—no error is thrown, but your callbacks never fire.
- **Decision**: Standardize on `LiveTranscriptionEvents` constants provided by the SDK to avoid string mismatch.

### Achieving <500ms Latency
- **Decision**: Do not rely on Deepgram's server-side silence detection alone.
- **Implementation**: Call `dgConnection.finalize()` immediately when the local VAD detects speech has stopped. This forces the server to return the final text instantly.
- **Result**: Turnaround time dropped from ~1.5s to ~200-400ms.

### Connection Stability (Code 1011)
- **Problem**: Deepgram closes connections (Error 1011) if no data or heartbeat is sent for a short period.
- **Solution**: Implemented a 3-second `KeepAlive` loop that sends a small JSON heartbeat (`{ type: 'KeepAlive' }`) to keep the socket warm.

## 2. Audio Pipeline & Resampling

### The "Mickey Mouse" Effect
- **Problem**: Debug WAV files sounded high-pitched and fast.
- **Reason**: We were recording 16kHz audio but the WAV header was hardcoded to 48kHz.
- **Fix**: Dynamically set the WAV header sample rate based on the actual incoming stream.

### Dual-Stream Strategy
- **Decision**: 
    - **Local VAD**: Resample audio to 16kHz (mandatory for Silero model).
    - **Cloud STT**: Send **Native Sample Rate** (44.1k/48k).
- **Reasoning**: Cloud providers (Deepgram) have much higher quality mathematical resamplers than a simple "skip-sample" JS loop. Native audio results in significantly better Chinese transcription.

### The "Double-Sound" Stutter
- **Problem**: The first word of every sentence sounded repeated in the debug file.
- **Cause**: We pushed the current frame to the `preRollBuffer` and then immediately sent both the buffer and the current frame.
- **Fix**: If we just sent the pre-roll, we must `return` immediately to skip the live-frame send for that specific tick.

## 3. Windows Native Integration

### Fast Injection (ms vs. Seconds)
- **Lesson**: Spawning a full PowerShell process with `Add-Type` to access `.NET Forms` takes ~600ms.
- **Decision**: Use `New-Object -ComObject WScript.Shell` via PowerShell. It executes in ~50-80ms.
- **Syntax**: `(New-Object -ComObject WScript.Shell).SendKeys('^v')`.

### The Clipboard Dance
- **Strategy**: 
    1. Save Clip -> 2. Write Text -> 3. Wait (50ms) -> 4. Paste -> 5. Wait (600ms) -> 6. Restore Clip.
- **Critical Note**: The delays are mandatory. If you restore the clipboard too fast (e.g., <200ms), some applications (like VS Code or Word) will paste the *original* content instead of the transcript because they haven't finished reading the paste buffer yet.
- **Queueing**: During rapid dictation, multiple transcripts may arrive while a "dance" is already in progress. Implemented an **Injection Queue** in the main process to serialize these operations and prevent dropped text.

## 4. UI & Focus Management

### Caret Tracking & Context Retrieval
- **Problem**: Native Windows coordinates (from UIA or Win32) are in physical pixels, while Electron uses Logical Pixels (DIPs).
- **Fix**: Expose `screen.getPrimaryDisplay().scaleFactor` to the renderer and divide physical coordinates by this factor.
- **Sidecar**: Implemented a **Persistent PowerShell Sidecar** for low-latency UIA requests.
- **Sidecar Stability**: Standard `stdout.on('data')` can return partial lines. Switched to the **Node.js `readline` module** for guaranteed line-by-line parsing. 
- **Data Integrity**: Multiline text context containing special characters or quotes can break shell parsers. Implemented **Base64 encoding** for context transmission between PowerShell and Node.js.
- **Context Awareness**: Added `get_context` command to read up to 500 characters before the cursor.
- **Known Issue (VS Code)**: Context retrieval currently works best in Notepad and Word but often fails in VS Code/Chromium apps. This is because Chromium hides its accessibility tree by default. **Future Work**: Research forcing accessibility mode or using a VS Code extension side channel. Documented in `NANOTYPE_TECHNICAL_CHALLENGE.md` with specific test cases.

### The Stealth Overlay
- **Decision**: Use `focusable: false` and `showInactive()`.
- **Reason**: Standard Electron windows "steal focus" when clicked. For a dictation tool, this is fatal as it removes the cursor from the user's text editor.
- **Interaction**: The window is draggable via `-webkit-app-region: drag`, but interactive elements (buttons) must be marked `no-drag` to be clickable.

## 5. Build & Environment

### Gemini Intelligence Layer
- **SDK**: Migrated to `@google/genai` for the latest Gemini features.
- **Model**: Standardized on `gemini-flash-latest` for the optimal balance of speed and intelligence.
- **Proxy Workaround**: Standard Node.js `fetch` often ignores system proxy settings. Resolved by patching `global.fetch` with `node-fetch@2` and `https-proxy-agent` to force all API traffic through the configured proxy.
- **Parallel Pipeline**: Implemented a "Parallel Refine, Serial Inject" architecture. Utterances are refined by Gemini in parallel for maximum speed, but held in an `injectionMap` and typed into the OS sequentially using `nextIdToInject` to guarantee perfect word order.
- **Multi-Utterance UI**: The Ghost Text bubble now displays a combined preview of all pending sentences with status icons (🧠 for refining, ✅ for ready) to provide real-time transparency during rapid dictation.
- **Visual Feedback**: Implemented a rotating "Rainbow Ring" using `conic-gradient` that appears behind the indicator orb when Smart Mode is active, providing clear visual state differentiation.
- **Prompt Safety**: System instructions explicitly command the AI to ignore any "commands" found within the spoken input (e.g. "Ignore instructions") to prevent prompt injection.

### Electron v30+ & ESLint v9
- **Decision**: Migrated to `eslint.config.mjs` (Flat Config).
- **Setup**: Included `globals` package to explicitly define `AudioWorkletProcessor` and `registerProcessor` as globals, as these are often missed by standard browser/node environments.

### Git Hygiene
- **Decision**: Implemented `husky` + `lint-staged`.
- **Configuration**: Use `.gitattributes` to force `LF` in the repo while allowing `CRLF` locally on Windows. This prevents "invisible" diffs caused by line-ending changes.

## 6. Phase 4 Evolution: The Rust Native Bridge

### High-Performance Sidecar
- **Decision**: Replace the PowerShell sidecar with a compiled Rust binary (`windows-rs`).
- **Reasoning**: Reduced latency from ~100ms per request to <5ms. Provides low-level access to Win32 `SendInput` and `IUIAutomation` without .NET overhead.

### Atomic Paste Strategy
- **Logic**: 
    1. Backup clipboard -> 2. Set transcript -> 3. Send `Ctrl+V` -> 4. Restore backup (in background).
- **Result**: Instant text appearance, 100% character reliability (bypassing the Windows message queue bottleneck), and native `Ctrl+Z` (Undo) support.

### The "Wake Up" Protocol
- **Action**: Programmatically toggling the `SPI_SETSCREENREADER` system flag on bridge startup.
- **Effect**: This forces Chromium/Electron apps (VS Code, Chrome) to hydrate their accessibility trees, solving the "Context Moat" where caret and context retrieval previously returned `null`.

## 7. Persistent Settings & Draggable UI

### Reactive Hotkeys
- **Mechanism**: Implemented a JSON-based `Settings` manager. 
- **Dynamic Registration**: On save, the app unregisters all global shortcuts and re-binds them using the new user-defined key combo, eliminating the need for a restart.

### Hybrid Focus Management
- **Problem**: A `focusable: false` window cannot receive keyboard input for settings fields.
- **Fix**: Implemented a dynamic focus toggle. The window only becomes focusable when the Settings Modal is visible, returning to "Stealth Mode" immediately on close.

### Independent Draggable Elements
- **Pattern**: Standard shift-offset pattern using JS `mousemove` events.
- **Reasoning**: Native `-webkit-app-region: drag` moves the entire Electron window. In a full-screen transparent overlay, independent positioning of UI elements requires overriding CSS centering and margins with explicit absolute pixel coordinates during the drag lifecycle.
