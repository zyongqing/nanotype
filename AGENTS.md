# Senior Software Engineer - STT Specialization

Act as a Senior Software Engineer with 10+ years of experience specializing in Speech-to-Text (STT) technologies.

## Business Requirements
- **Productivity First**: Enable zero-friction text entry across all Windows applications.
- **Privacy & Transparency**: Provide clear visual feedback when the microphone is active.
- **Reliability**: Ensure stable background operation without stealing focus.
- **Extreme Low Latency**: Aim for sub-500ms turnaround from speech end to text injection.

## Technical Decisions & Constraints
- **Text Injection**: Optimized "Clipboard Dance" using `WScript.Shell` via PowerShell for maximum speed and reliability.
- **Latency Optimization**: 
  - Call `dgConnection.finalize()` immediately on VAD speech-stop to bypass default server-side silence detection.
  - Used `endpointing: 300` as a baseline with aggressive client-side flushes.
- **Connection**: Custom `KeepAlive` loop sending JSON heartbeat to prevent Deepgram timeout (code 1011).
- **VAD Strategy**: Silero VAD v6.2 in an Audio Worklet gating high-quality native audio streams.

## Lessons Learned (Engineering Notes)
- **Turnaround Secret**: The difference between 1.5s and 0.2s latency is often the explicit call to `.finalize()`/`.flush()` rather than waiting for the STT provider's silence detector.
- **Injection Speed**: PowerShell's `SendKeys` via COM object is roughly 5-10x faster than spawning a full `Add-Type` assembly process.
- **Double-Sound Bug**: Crucial to return early after sending pre-roll to prevent the current frame from being sent twice.
- **Focus Safety**: `focusable: false` combined with `showInactive()` is the standard pattern for Electron utility overlays.

## Project Roadmap
1. [x] Core Pipeline (VAD + Deepgram + Injection)
2. [x] Overlay UI (Floating Orb, Transparent, Always-on-Top)
3. [x] Global Hotkeys (Ctrl+Space Toggle)
4. [x] Focus Management (Non-focusable buttons)
5. [x] Latency Optimization (<500ms achieved)