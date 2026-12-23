mod model;
mod views;

use model::App;
use std::cell::RefCell;

// The WebView writes a bounded UTF-8 command, then copies back the result
// before the next call. Rust owns the buffers, page state and transitions.
thread_local! {
    static APP:RefCell<App>=RefCell::new(App::default());
    static INPUT:RefCell<[u8;4096]>=const { RefCell::new([0;4096]) };
    static OUTPUT:RefCell<String>=const { RefCell::new(String::new()) };
}

#[no_mangle]
pub extern "C" fn input() -> *mut u8 {
    INPUT.with(|buf| buf.borrow_mut().as_mut_ptr())
}
#[no_mangle]
pub extern "C" fn output() -> *const u8 {
    OUTPUT.with(|buf| buf.borrow().as_ptr())
}
#[no_mangle]
pub extern "C" fn dispatch(len: usize) -> usize {
    if len > 4096 {
        return 0;
    }
    INPUT.with(|buf| {
        let data = buf.borrow();
        let Ok(command) = std::str::from_utf8(&data[..len]) else {
            return 0;
        };
        let (key, value) = command.split_once(':').unwrap_or((command, ""));
        let result = APP.with(|cell| handle(&mut cell.borrow_mut(), key, value));
        let length = result.len();
        OUTPUT.with(|buf| buf.replace(result));
        length
    })
}

fn handle(app: &mut App, key: &str, value: &str) -> String {
    match key {
        "page" => app.page(),
        "results" => app.results_html(),
        "quantity" => app.quantity_html(),
        "snapshot" => app.snapshot(),
        "library" => app.library(),
        "modal" => app.modal(value),
        "ask-cancel" => {
            let Ok(id) = value.parse::<usize>() else {
                return String::new();
            };
            if !app.orders.get(id).is_some_and(|o| !o.collected) {
                return String::new();
            }
            views::sheet(&format!(
                r#"<h2>ยกเลิกการจองนี้ไหม</h2><p>จำนวนถุงจะกลับไปอยู่ในหน้าร้านทดลอง</p>
                <button class="primary" data-act="cancel" data-id="{id}">ยืนยันยกเลิกการจอง</button>"#
            ))
        }
        _ => app.event(key, value).to_string(),
    }
}
