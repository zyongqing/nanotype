use serde::{Deserialize, Serialize};
use std::io::{self, BufRead};
use windows::core::*;
use windows::Win32::Foundation::*;
use windows::Win32::System::Com::*;
use windows::Win32::System::DataExchange::*;
use windows::Win32::System::Memory::*;
use windows::Win32::System::Ole::*;
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::Input::KeyboardAndMouse::*;
use windows::Win32::UI::WindowsAndMessaging::*;

#[derive(Deserialize)]
#[serde(tag = "cmd")]
enum Command {
    #[serde(rename = "inject")]
    Inject { text: String },
    #[serde(rename = "get")]
    GetCaret,
    #[serde(rename = "get_context")]
    GetContext,
}

#[derive(Serialize)]
struct Response {
    status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<serde_json::Value>,
}

fn main() -> Result<()> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let _ = SystemParametersInfoW(
            SPI_SETSCREENREADER,
            1,
            None,
            SPIF_SENDCHANGE | SPIF_SENDWININICHANGE,
        );
    }

    let stdin = io::stdin();
    for line in stdin.lock().lines() {
        let line = line.unwrap_or_default();
        if line.is_empty() {
            continue;
        }

        match serde_json::from_str::<Command>(&line) {
            Ok(Command::Inject { text }) => {
                if inject_text_paste_with_restore(&text) {
                    send_response("ok", None);
                } else {
                    send_response("error", None);
                }
            }
            Ok(Command::GetCaret) => {
                if let Some(pos) = get_caret_uia() {
                    send_response("ok", Some(serde_json::to_value(pos).unwrap()));
                } else {
                    send_response("null", None);
                }
            }
            Ok(Command::GetContext) => {
                if let Some(ctx) = get_context_uia() {
                    send_response("ok", Some(serde_json::to_value(ctx).unwrap()));
                } else {
                    send_response("null", None);
                }
            }
            Err(e) => {
                eprintln!("[Bridge] JSON Error: {}", e);
                send_response("error", None);
            }
        }
    }
    Ok(())
}

fn send_response(status: &str, data: Option<serde_json::Value>) {
    let resp = Response {
        status: status.to_string(),
        data,
    };
    println!("{}", serde_json::to_string(&resp).unwrap());
}

fn get_automation() -> Option<IUIAutomation> {
    unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_ALL).ok() }
}

fn get_focused_element(automation: &IUIAutomation) -> Option<IUIAutomationElement> {
    unsafe {
        let mut element = automation.GetFocusedElement().ok()?;
        if let Ok(class_name) = element.CurrentClassName() {
            let class_name_str = class_name.to_string();
            if class_name_str.contains("Chrome") || class_name_str.contains("Codelens") {
                let condition = automation
                    .CreatePropertyCondition(
                        UIA_IsTextPatternAvailablePropertyId,
                        &VARIANT::from(true),
                    )
                    .ok()?;
                if let Ok(child) = element.FindFirst(TreeScope_Descendants, &condition) {
                    element = child;
                }
            }
        }
        Some(element)
    }
}

fn set_clipboard_text(text: &str) -> bool {
    unsafe {
        let mut utf16: Vec<u16> = text.encode_utf16().collect();
        utf16.push(0);
        let size = utf16.len() * 2;
        if let Ok(h_mem) = GlobalAlloc(GMEM_MOVEABLE, size) {
            let p_mem = GlobalLock(h_mem);
            if !p_mem.is_null() {
                std::ptr::copy_nonoverlapping(utf16.as_ptr(), p_mem as *mut u16, utf16.len());
                let _ = GlobalUnlock(h_mem);
                if SetClipboardData(CF_UNICODETEXT.0 as u32, HANDLE(h_mem.0)).is_ok() {
                    return true;
                }
            }
            let _ = GlobalFree(h_mem);
        }
        false
    }
}

fn get_clipboard_text() -> Option<String> {
    unsafe {
        let h_data = GetClipboardData(CF_UNICODETEXT.0 as u32).ok()?;
        let p_data = GlobalLock(HGLOBAL(h_data.0)) as *const u16;
        if p_data.is_null() {
            return None;
        }

        let mut len = 0;
        while *p_data.add(len) != 0 {
            len += 1;
        }
        let slice = std::slice::from_raw_parts(p_data, len);
        let result = String::from_utf16_lossy(slice);

        let _ = GlobalUnlock(HGLOBAL(h_data.0));
        Some(result)
    }
}

fn inject_text_paste_with_restore(text: &str) -> bool {
    unsafe {
        if OpenClipboard(None).is_err() {
            return false;
        }

        // 1. Backup existing text if any
        let backup = get_clipboard_text();

        // 2. Set new text
        let _ = EmptyClipboard();
        if !set_clipboard_text(text) {
            let _ = CloseClipboard();
            return false;
        }
        let _ = CloseClipboard();

        // 3. Send Ctrl+V
        let inputs = [
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_CONTROL,
                        wScan: 0,
                        dwFlags: KEYBD_EVENT_FLAGS(0),
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VIRTUAL_KEY(0x56),
                        wScan: 0,
                        dwFlags: KEYBD_EVENT_FLAGS(0),
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VIRTUAL_KEY(0x56),
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_CONTROL,
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
        ];
        SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);

        // 4. Restore backup after a tiny delay
        if let Some(old_text) = backup {
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(150));
                if OpenClipboard(None).is_ok() {
                    let _ = EmptyClipboard();
                    set_clipboard_text(&old_text);
                    let _ = CloseClipboard();
                }
            });
        }
    }
    true
}

#[derive(Serialize)]
struct CaretPos {
    x: f64,
    y: f64,
    height: f64,
}

fn get_caret_uia() -> Option<CaretPos> {
    unsafe {
        let automation = get_automation()?;
        let element = get_focused_element(&automation)?;
        let pattern: IUIAutomationTextPattern = element
            .GetCurrentPattern(UIA_TextPatternId)
            .ok()?
            .cast()
            .ok()?;
        let selection = pattern.GetSelection().ok()?;
        if selection.Length().ok()? > 0 {
            let range = selection.GetElement(0).ok()?;
            let sa_ptr = range.GetBoundingRectangles().ok()?;
            let lbound = SafeArrayGetLBound(sa_ptr, 1).ok()?;
            let ubound = SafeArrayGetUBound(sa_ptr, 1).ok()?;
            let count = ubound - lbound + 1;
            if count >= 4 {
                let mut p_data: *mut f64 = std::ptr::null_mut();
                if SafeArrayAccessData(sa_ptr, &mut p_data as *mut _ as *mut _).is_ok() {
                    let data = std::slice::from_raw_parts(p_data, count as usize);
                    if data[0] > 0.0 && data[1] > 0.0 {
                        let pos = CaretPos {
                            x: data[0],
                            y: data[1],
                            height: data[3],
                        };
                        let _ = SafeArrayUnaccessData(sa_ptr);
                        let _ = SafeArrayDestroy(sa_ptr);
                        return Some(pos);
                    }
                }
            }
            let _ = SafeArrayDestroy(sa_ptr);
        }
        None
    }
}

fn get_context_uia() -> Option<String> {
    unsafe {
        let automation = get_automation()?;
        let element = get_focused_element(&automation)?;
        let pattern: IUIAutomationTextPattern = element
            .GetCurrentPattern(UIA_TextPatternId)
            .ok()?
            .cast()
            .ok()?;
        let selection = pattern.GetSelection().ok()?;
        if selection.Length().ok()? > 0 {
            let range = selection.GetElement(0).ok()?;
            let clone = range.Clone().ok()?;
            let _ =
                clone.MoveEndpointByUnit(TextPatternRangeEndpoint_Start, TextUnit_Character, -500);
            return Some(clone.GetText(-1).ok()?.to_string());
        }
        None
    }
}
