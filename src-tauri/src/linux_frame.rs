use gtk::prelude::*;
use tauri::WebviewWindow;

// The page draws the rounded corners (see `data-frame` in chrome.css), so the
// frame around it needs the same radius and nothing painted underneath.
const FRAME_CSS: &[u8] = b"
.mdview-window, .mdview-window.background { background: transparent; }
.mdview-window > decoration, .mdview-window > decoration-overlay { border-radius: 12px; }
.mdview-window.maximized > decoration, .mdview-window.fullscreen > decoration,
.mdview-window.tiled > decoration { border-radius: 0; }
";

/// Gives the window GTK's own frame without GTK's title bar.
///
/// On Wayland, Tauri attaches a title bar widget even to an undecorated window.
/// Hiding that widget and turning decorations on leaves only the frame: GTK
/// draws the shadow and handles edge resizing outside the content, so scrollbars
/// at the window edge stay usable and the desktop can tile the window. X11 would
/// add a second title bar, so it keeps the plain window.
pub fn apply(window: &WebviewWindow) {
    let target = window.clone();
    let _ = window.run_on_main_thread(move || {
        let Ok(gtk_window) = target.gtk_window() else {
            return;
        };
        if !gtk_window.display().backend().is_wayland() {
            return;
        }
        let Some(titlebar) = gtk_window.titlebar() else {
            return;
        };
        let provider = gtk::CssProvider::new();
        if provider.load_from_data(FRAME_CSS).is_ok() {
            let context = gtk_window.style_context();
            context.add_class("mdview-window");
            if let Some(screen) = GtkWindowExt::screen(&gtk_window) {
                gtk::StyleContext::add_provider_for_screen(
                    &screen,
                    &provider,
                    gtk::STYLE_PROVIDER_PRIORITY_APPLICATION,
                );
            }
        }
        titlebar.set_no_show_all(true);
        titlebar.hide();
        gtk_window.set_decorated(true);
    });
}
