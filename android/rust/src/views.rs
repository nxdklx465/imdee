use crate::model::*;

fn icon(name: &str) -> String {
    format!(r##"<svg class="ic" aria-hidden="true"><use href="#i-{name}"/></svg>"##)
}
fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}
fn pill(action: &str, index: usize, selected: usize, label: &str) -> String {
    format!(
        r#"<button class="pill" data-act="{action}" data-id="{index}" aria-pressed="{}">{label}</button>"#,
        selected == index
    )
}
fn options(action: &str, selected: usize, labels: &[&str]) -> String {
    labels
        .iter()
        .enumerate()
        .map(|(i, name)| pill(action, i, selected, name))
        .collect()
}
fn empty(title: &str, action: &str, label: &str) -> String {
    format!(
        r#"<section class="card empty"><img src="/bag.svg" alt=""><h2>{title}</h2><button class="primary" {action}>{label}</button></section>"#
    )
}
fn status() -> &'static str {
    r#"<p class="trial">รุ่นทดลอง · เวลา 16:30 น. · ไม่มีการชำระเงินจริง</p>"#
}
fn head(text: &str) -> String {
    format!(r#"<header><h1>{text}</h1><span class="badge">ทดลอง</span></header>"#)
}
fn thumb(b: &Bag) -> String {
    format!(
        r#"<div class="thumb"><img src="{}" alt=""><div><b>{}</b><p>{}</p><small>รับ {} – {} น.</small></div></div>"#,
        b.image, b.store, b.title, b.start, b.end
    )
}
impl App {
    fn heart(&self, id: usize) -> String {
        let active = self.saved.contains(&id);
        let label = if active {
            "เลิกบันทึก"
        } else {
            "บันทึก"
        };
        format!(
            r#"<button class="favorite round" data-act="save" data-id="{id}" aria-pressed="{active}" aria-label="{label} {}">{}</button>"#,
            BAGS[id].title,
            icon("heart")
        )
    }
    fn grid(&self, ids: &[usize]) -> String {
        let cards:String=ids.iter().map(|&id|{
            let b=&BAGS[id];
            let left=self.stock(id);
            let stock=if left==0{"หมดแล้ว".to_owned()}else{format!("เหลือ {left} ถุง")};
            let disabled=if left==0{"sold"}else{""};
            format!(r##"<article class="food-card card {disabled}">
              <a href="#/store/{id}"><div class="photo"><img alt="" src="{}"><strong>ลด {}%</strong><small>{}{stock}</small></div>
              <div class="info"><h3>{}</h3><p>{}</p><small>{}{}</small><small>{}{} – {} น.</small>
              <div class="price"><b>฿{}</b> <del>฿{}</del></div></div></a>{}</article>"##,
              b.image,((b.original-b.price)*100+b.original/2)/b.original,icon("bag"),b.store,b.title,icon("pin"),b.zone,icon("clock"),b.start,b.end,b.price,b.original,self.heart(id))
        }).collect();
        format!("<div class=\"catalog\">{cards}</div>")
    }
    pub fn results_html(&self) -> String {
        let rows = self.results();
        let mut sorting = String::new();
        for (i, label) in SORT.iter().enumerate() {
            let attr = if i == self.sort { "selected" } else { "" };
            sorting.push_str(&format!("<option value='{i}' {attr}>{label}</option>"));
        }
        let title = if self.search.is_empty() {
            "ถุงใกล้คุณ"
        } else {
            "ผลการค้นหา"
        };
        let content = if rows.is_empty() {
            empty("ไม่พบถุงที่ตรงกัน", "data-act='clear'", "ล้างตัวกรอง")
        } else {
            self.grid(&rows)
        };
        let reset = if self.filter.max_price
            + self.filter.time
            + self.filter.category
            + self.filter.available as usize
            > 0
        {
            "<button class='link' data-act='clear'>ล้างตัวกรอง</button>"
        } else {
            ""
        };
        format!(
            r#"<div class="row"><h2>{title} <em>({})</em></h2><label class="sort">{}<select aria-label="เรียงตาม">{sorting}</select></label></div>{reset}{content}"#,
            rows.len(),
            icon("sort")
        )
    }
    fn home(&self) -> String {
        let pending = self.orders.iter().filter(|o| !o.collected).count();
        let reminder = if pending > 0 {
            format!(
                r##"<a class="reminder" href="#/orders">{} รอรับถุงทดลอง {pending} รายการ {}</a>"##,
                icon("bag"),
                icon("next")
            )
        } else {
            String::new()
        };
        format!(
            r##"<header><div class="wordmark">{}อิ่มดี</div>
          <button class="location" data-act="filter">{} เมืองนครปฐม {}</button>
          <a class="avatar" href="#/profile" aria-label="บัญชี">{}</a></header>
          <div class="find"><label class="search">{}<input maxlength="80" aria-label="ค้นหาร้านหรืออาหาร" placeholder="ค้นหาร้านหรืออาหารที่ชอบ" type="search" value="{}"></label>
          <button class="filter" data-act="filter" aria-label="ตัวกรอง">{}</button></div>
          {reminder}
          <section class="hero" {}>{}<div class="copy"><span>{} ลดอาหารเหลือไปด้วยกัน</span><h1>อิ่มอร่อยสุดคุ้ม<br><mark>ลุ้นทุกถุง!</mark></h1><button data-act="help">จองยังไง {}</button></div></section>
          <div class="rail">{}</div><section id="results">{}</section>"##,
            icon("logo"),
            icon("pin"),
            icon("down"),
            icon("user"),
            icon("search"),
            esc(&self.search),
            icon("filter"),
            if self.search.is_empty() { "" } else { "hidden" },
            include_str!(env!("IMDEE_MASCOT")),
            icon("leaf"),
            icon("arrow"),
            options("zone", self.filter.zone, &ZONES),
            self.results_html()
        )
    }
    fn favorites(&self) -> String {
        let list = if self.history {
            &self.recent
        } else {
            &self.saved
        };
        let rows = if list.is_empty() {
            empty(
                if self.history {
                    "ยังไม่มีถุงที่เปิดดู"
                } else {
                    "แตะหัวใจเพื่อเก็บถุงที่สนใจ"
                },
                "data-act='home'",
                "ค้นหาถุงใกล้คุณ",
            )
        } else {
            self.grid(list)
        };
        format!(
            r#"<div class="rail">{}</div>{rows}"#,
            options("history", self.history as usize, &["ที่บันทึก", "ดูล่าสุด"])
        )
    }
    pub fn quantity_html(&self) -> String {
        let Some(id) = self.detail() else {
            return String::new();
        };
        let max = self.stock(id).min(2);
        if max == 0 {
            return "<button class='primary' disabled>หมดแล้ว</button>".into();
        }
        let n = self.quantity;
        format!(
            r#"<div class="row"><b>จำนวนถุง</b><div class="step"><button aria-label="ลดจำนวน" data-act="minus" {}>−</button><b class="quantity">{n}</b><button aria-label="เพิ่มจำนวน" data-act="plus" {}>+</button></div></div><button class="primary" data-act="review">ลองจอง • ฿{}</button>"#,
            if n <= 1 { "disabled" } else { "" },
            if n >= max { "disabled" } else { "" },
            n * BAGS[id].price
        )
    }
    fn details(&self, id: usize) -> String {
        let b = &BAGS[id];
        format!(
            r##"<div class="cover"><img src="{}" alt="{}"><a class="round" href="#/" aria-label="กลับ">{}</a>{}</div>
        <section class="details"><p class="green">{} · {}</p><h1>{}</h1><p>{}</p>
        <div class="price"><b>฿{}</b><del>฿{}</del><span class="badge">เหลือ {} ถุง</span></div>
        <div class="card pad"><strong>{} รับวันนี้ {} – {} น.</strong><p>{} {}</p></div>
        <h2>ในถุงอาจมีอะไรบ้าง</h2><p>{}</p><div class="card pad"><p class="warning"><b>สารก่อภูมิแพ้</b><br>{}</p>
        <p><b>ควรบริโภคก่อน</b> {}</p><p><b>วิธีเก็บรักษา</b> {}</p></div></section>
        <footer class="bar" id="quantity">{}</footer>"##,
            b.image,
            b.store,
            icon("back"),
            self.heart(id),
            b.category,
            b.zone,
            b.store,
            b.title,
            b.price,
            b.original,
            self.stock(id),
            icon("clock"),
            b.start,
            b.end,
            icon("pin"),
            b.address,
            b.description,
            b.allergens,
            self.day,
            b.storage,
            self.quantity_html()
        )
    }
    fn orders_html(&self) -> String {
        if self.orders.is_empty() {
            return empty("ยังไม่มีรายการทดลอง", "data-act='home'", "เลือกถุงใกล้คุณ");
        }
        let mut result = String::from("<p class='muted'>รายการทดลองใช้รับอาหารที่ร้านจริงไม่ได้</p>");
        for (i, o) in self.orders.iter().enumerate().rev() {
            let b = &BAGS[o.bag];
            let controls = if o.collected {
                format!(
                    "<strong class='green'>{} จำลองการรับถุงสำเร็จ</strong>",
                    icon("check")
                )
            } else {
                format!(
                    r#"<button class="primary" data-act="collect" data-id="{i}">จำลองการรับถุง</button><button class="link" data-act="ask-cancel" data-id="{i}">ยกเลิกการจองทดลอง</button>"#
                )
            };
            result.push_str(&format!(r#"<article class="card pad ticket"><div class="row"><h2>ทดลอง #{:03}</h2><span class="badge">{}</span></div>{}<div class="row"><span>{} ถุง</span><b>รวม ฿{}</b></div>{controls}</article>"#,i+1,if o.collected{"รับแล้ว"}else{"รอรับ"},thumb(b),o.quantity,o.quantity*b.price));
        }
        result
    }
    fn profile(&self) -> String {
        let (meals, total) = self.impact();
        format!(
            r##"<section class="impact"><p>{} ผลลัพธ์จำลอง</p><h1>ช่วยไว้ {meals} มื้อ</h1><h2>ประหยัด ฿{total}</h2><progress value="{}" max="5"></progress><p>เป้าหมายถัดไป {} มื้อ</p></section>
          <section class="card links"><a href="#/favorites">{} ที่บันทึก ({}) {}</a><a href="#/orders">{} การจองทดลอง ({}) {}</a></section>
          <section class="card pad"><h2>อิ่มดี · รุ่นทดลอง</h2><p>รายการจำลองบันทึกบนเครื่องเท่านั้น ไม่มีการโอนเงินหรือส่งคำสั่งไปที่ร้าน</p>
          <button class="link" data-act="ask-reset">เริ่มทดลองใหม่</button></section>"##,
            icon("leaf"),
            meals % 5,
            meals / 5 * 5 + 5,
            icon("heart"),
            self.saved.len(),
            icon("next"),
            icon("receipt"),
            self.orders.len(),
            icon("next")
        )
    }
    pub fn page(&self) -> String {
        if let Some(id) = self.detail() {
            return format!(
                "{}<main class='store'>{}</main>",
                status(),
                self.details(id)
            );
        }
        let (active, body) = match self.route.as_str() {
            "/favorites" => (1, head("ถุงของฉัน") + &self.favorites()),
            "/orders" => (2, head("การจองทดลอง") + &self.orders_html()),
            "/profile" => (3, head("บัญชีของฉัน") + &self.profile()),
            _ => (0, self.home()),
        };
        let tabs = [
            ("/", "compass", "ค้นหาถุง"),
            ("/favorites", "heart", "ที่บันทึก"),
            ("/orders", "receipt", "การจองทดลอง"),
            ("/profile", "user", "บัญชี"),
        ];
        let nav: String = tabs
            .iter()
            .enumerate()
            .map(|(i, (href, pic, label))| {
                let current = if i == active {
                    "aria-current='page'"
                } else {
                    ""
                };
                let count = self.orders.iter().filter(|o| !o.collected).count();
                let badge = if i == 2 && count > 0 {
                    format!("<small>{count}</small>")
                } else {
                    String::new()
                };
                format!(
                    r##"<a class="tab" href="#{href}" {current}>{}{badge}{label}</a>"##,
                    icon(pic)
                )
            })
            .collect();
        format!(
            "{}<main class='screen'>{body}</main><nav class='bar tabbar'>{nav}</nav>",
            status()
        )
    }

    pub fn modal(&self, name: &str) -> String {
        let body=match name{
            "filters"=>{
                let f=self.draft;
                let mut cats=vec!["ทุกประเภท"];cats.extend(BAGS.iter().map(|b|b.category));
                format!(r#"<h2>ตัวกรอง</h2><h3>พื้นที่รับอาหาร</h3><div>{}</div><h3>ประเภทอาหาร</h3><div>{}</div>
                <h3>ราคาต่อถุง</h3><div>{}</div><h3>เวลาเริ่มรับ</h3><div>{}</div>
                <label><input type="checkbox" data-act="available" {}> เฉพาะถุงที่ยังจองได้</label>
                <footer class="row"><button class="link" data-act="reset-filter">ล้างตัวกรอง</button><button class="primary" data-act="apply">ดูผลลัพธ์</button></footer>"#,
                options("draft-zone",f.zone,&ZONES),options("category",f.category,&cats),
                options("budget",f.max_price,&["ไม่จำกัด","ไม่เกิน ฿50","ไม่เกิน ฿80","ไม่เกิน ฿100"]),
                options("time",f.time,&["ทุกเวลา","ก่อน 18 น.","ตั้งแต่ 18 น."]),if f.available{"checked"}else{""})
            }
            "review"=>{
                let Some(id)=self.confirm else{return String::new()};
                let b=&BAGS[id];let qty=self.quantity;
                format!(r#"<h2>ตรวจสอบการจอง</h2>{}<div class="row"><span>{qty} ถุง</span><b>รวม ฿{}</b></div>
                <p class="green">ประหยัด ฿{}</p><p class="warning">การจองทดลองไม่เรียกเก็บเงินและใช้รับอาหารจริงไม่ได้</p>
                <button class="primary" data-act="reserve">ยืนยันการจองทดลอง</button>"#,thumb(b),b.price*qty,(b.original-b.price)*qty)
            }
            "help"=>r#"<h2>วิธีลองจองถุง</h2><p>1. เลือกร้านและตรวจส่วนผสมที่อาจก่ออาการแพ้</p><p>2. เลือกจำนวนถุงและตรวจสอบยอดจำลอง</p><p>3. ทดลองรับถุงที่หน้าการจอง แล้วดูยอดประหยัดในบัญชี</p><button class="primary" data-act="close">เริ่มเลือกถุง</button>"#.into(),
            "ask-reset"=>r#"<h2>เริ่มทดลองใหม่ไหม</h2><p>ล้างการจองและยอดประหยัดทดลอง โดยเก็บรายการโปรดไว้</p><button class="primary" data-act="reset">ล้างรายการทดลอง</button>"#.into(),
            _=>return String::new()
        };
        sheet(&body)
    }
}
pub fn sheet(body: &str) -> String {
    format!(
        r#"<button class="sheet-handle" aria-label="ลากลงหรือแตะเพื่อปิดแผง"></button><button class="round dismiss" aria-label="ปิด" data-act="close">{}</button><section>{body}</section>"#,
        icon("x")
    )
}
