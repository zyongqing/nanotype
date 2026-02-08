# Nanotype

**Nanotype** is a low-latency, "Voice Operating System" utility designed for Windows. It allows you to dictate text into **any** application with extreme speed and minimal friction.

## 🚀 Key Features

- **Extreme Low Latency**: Sub-500ms turnaround from speech end to text injection.
- **Floating Orb UI**: A non-intrusive, always-on-top, transparent status indicator.
- **Global Hotkey**: Toggle dictation instantly with `Ctrl+Space`.
- **Focus Safety**: Non-focusable window logic ensures you never lose your place in your editor.
- **Multilingual**: Toggle between English (Nova-3) and Mandarin Chinese (Nova-2).
- **High Fidelity**: Streams native 48kHz audio for maximum transcription accuracy.
- **Local VAD**: Uses Silero VAD v6.2 locally to gate audio, ensuring privacy and saving bandwidth.

## 🛠️ Prerequisites

- **Node.js**: v20 or higher.
- **Deepgram API Key**: Required for the Speech-to-Text engine.
- **Windows (win32)**: Currently optimized for the Windows environment.

## 📦 Installation & Setup

1.  **Clone the repository**:
    ```powershell
    git clone <repository-url>
    cd nanotype
    ```

2.  **Install dependencies**:
    ```powershell
    npm install
    ```

3.  **Environment Configuration**:
    Create a `.env` file in the root directory and add your Deepgram API key:
    ```env
    DEEPGRAM_API_KEY=your_api_key_here
    ```

4.  **Run the application**:
    ```powershell
    npm run dev
    ```

## ⌨️ Usage

- **Toggle Dictation**: Press `Ctrl+Space` to pause or resume the service.
- **Switch Language**: Use the **EN** or **ZH** buttons on the floating orb.
- **Reposition**: Click and drag the orb to any part of your screen.
- **Dictate**: Simply speak while the orb is blue (Ready) or pulsing green (Listening). Text will be injected automatically at your cursor.

## 📖 Documentation

For deeper details, refer to:
- **[REQUIREMENTS.md](./REQUIREMENTS.md)**: Detailed project vision and functional specs.
- **[NOTES.md](./NOTES.md)**: Technical archive of implementation decisions and lessons learned.
- **[AGENTS.md](./AGENTS.md)**: Instructions for AI agents working on this project.

## 🏗️ Development

- **Linting**: `npm run lint`
- **Formatting**: `npm run format` (Prettier)
- **Build**: `npm run build`

## 📄 License & Author

- **Author**: Gemini
- **License**: ISC

