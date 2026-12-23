use std::fmt::Write;

pub struct Bag {
    pub id: &'static str,
    pub store: &'static str,
    pub category: &'static str,
    pub zone: &'static str,
    pub address: &'static str,
    pub image: &'static str,
    pub title: &'static str,
    pub description: &'static str,
    pub allergens: &'static str,
    pub storage: &'static str,
    pub start: &'static str,
    pub end: &'static str,
    pub price: u32,
    pub original: u32,
    pub stock: u32,
}

// Generated only from the four sample stores, never from the live database.
include!(env!("IMDEE_CATALOG"));

#[derive(Clone, Copy, Default)]
pub struct Filter {
    pub zone: usize,
    pub category: usize,
    pub max_price: usize,
    pub time: usize,
    pub available: bool,
}
pub const ZONES: [&str; 4] = ["ทั้งหมด", "รอบ ม.ศิลปากร", "องค์พระปฐมเจดีย์", "ถนนทรงพล"];
pub const BUDGET: [u32; 4] = [0, 50, 80, 100];
pub const SORT: [&str; 4] = ["แนะนำ", "ราคาต่ำสุด", "ลดมากสุด", "รับได้เร็วสุด"];

pub struct Order {
    pub bag: usize,
    pub quantity: u32,
    pub collected: bool,
}
#[derive(Default)]
pub struct App {
    pub route: String,
    pub day: String,
    pub search: String,
    pub quantity: u32,
    pub filter: Filter,
    pub draft: Filter,
    pub sort: usize,
    pub saved: Vec<usize>,
    pub recent: Vec<usize>,
    pub history: bool,
    pub orders: Vec<Order>,
    pub confirm: Option<usize>,
}

fn valid_id(s: &str) -> Option<usize> {
    s.parse::<usize>().ok().filter(|&id| id < BAGS.len())
}
fn add_front(list: &mut Vec<usize>, id: usize) {
    list.retain(|&i| i != id);
    list.insert(0, id);
}
impl App {
    pub fn stock(&self, id: usize) -> u32 {
        let used: u32 = self
            .orders
            .iter()
            .filter(|o| o.bag == id)
            .map(|o| o.quantity)
            .sum();
        BAGS[id].stock.saturating_sub(used)
    }
    pub fn detail(&self) -> Option<usize> {
        self.route.strip_prefix("/store/").and_then(valid_id)
    }
    pub fn results(&self) -> Vec<usize> {
        let f = self.filter;
        let q = self.search.trim().to_lowercase();
        let mut rows: Vec<_> = (0..BAGS.len())
            .filter(|&id| {
                let b = &BAGS[id];
                (f.zone == 0 || ZONES[f.zone] == b.zone)
                    && (f.category == 0 || BAGS[f.category - 1].category == b.category)
                    && (f.max_price == 0 || b.price <= BUDGET[f.max_price])
                    && (f.time == 0 || (f.time == 1) == (b.start < "18:00"))
                    && (!f.available || self.stock(id) > 0)
                    && [b.title, b.store, b.zone, b.description, b.category]
                        .iter()
                        .any(|s| s.to_lowercase().contains(&q))
            })
            .collect();
        rows.sort_by_key(|&id| {
            let b = &BAGS[id];
            (
                self.stock(id) == 0,
                match self.sort {
                    1 => b.price,
                    2 => b.price * 10000 / b.original,
                    3 => b.start.replace(':', "").parse().unwrap_or(0),
                    _ => 0,
                },
            )
        });
        rows
    }
    pub fn impact(&self) -> (u32, u32) {
        self.orders
            .iter()
            .filter(|o| o.collected)
            .fold((0, 0), |(count, value), o| {
                let b = &BAGS[o.bag];
                (
                    count + o.quantity,
                    value + (b.original - b.price) * o.quantity,
                )
            })
    }
    fn book(&mut self, id: usize, qty: u32, collected: bool) -> bool {
        if id >= BAGS.len() || !(1..=2).contains(&qty) || self.stock(id) < qty {
            return false;
        }
        self.orders.push(Order {
            bag: id,
            quantity: qty,
            collected,
        });
        true
    }
    pub fn snapshot(&self) -> String {
        let mut result = String::new();
        for order in &self.orders {
            let _ = write!(
                result,
                "{},{},{};",
                BAGS[order.bag].id, order.quantity, order.collected as u8
            );
        }
        result
    }
    pub fn restore(&mut self, records: &str) {
        self.orders.clear();
        for entry in records.split(';') {
            let parts: Vec<_> = entry.split(',').collect();
            if let [key, qty, flag] = parts.as_slice() {
                if let Some(id) = BAGS.iter().position(|b| b.id == *key) {
                    if ["0", "1"].contains(flag) {
                        self.book(id, qty.parse().unwrap_or(0), *flag == "1");
                    }
                }
            }
        }
    }
    pub fn library(&self) -> String {
        let ids = |list: &[usize]| {
            list.iter()
                .map(|&i| format!("\"{}\"", BAGS[i].id))
                .collect::<Vec<_>>()
                .join(",")
        };
        format!(
            "{{\"saved\":[{}],\"recent\":[{}]}}",
            ids(&self.saved),
            ids(&self.recent)
        )
    }
    pub fn event(&mut self, action: &str, value: &str) -> &'static str {
        let n = value.parse::<usize>().unwrap_or(usize::MAX);
        match action {
            "date" => {
                self.day = value
                    .chars()
                    .filter(|c| c.is_ascii_digit() || matches!(*c, 'ก'..='๙' | ' ' | '.'))
                    .take(32)
                    .collect()
            }
            "restore" => self.restore(value),
            "saved" | "recent" => {
                let list = if action == "saved" {
                    &mut self.saved
                } else {
                    &mut self.recent
                };
                list.clear();
                for key in value.split(',') {
                    if let Some(id) = BAGS.iter().position(|b| b.id == key) {
                        if !list.contains(&id) {
                            list.push(id)
                        }
                    }
                }
            }
            "route" => {
                self.route = value.to_owned();
                self.quantity = 1;
                self.confirm = None;
                if let Some(id) = self.detail() {
                    add_front(&mut self.recent, id)
                }
                return "page";
            }
            "query" => {
                self.search = value.chars().take(80).collect();
                return "results";
            }
            "save" if n < BAGS.len() => {
                if self.saved.contains(&n) {
                    self.saved.retain(|&id| id != n)
                } else {
                    add_front(&mut self.saved, n)
                }
                return if self.route == "/favorites" {
                    "page"
                } else {
                    "heart"
                };
            }
            "history" => {
                self.history = n == 1;
                return "page";
            }
            "sort" if n < SORT.len() => {
                self.sort = n;
                return "results";
            }
            "zone" if n < ZONES.len() => {
                self.filter.zone = n;
                return "results";
            }
            "filter" => {
                self.draft = self.filter;
                return "filters";
            }
            "draft-zone" if n < ZONES.len() => self.draft.zone = n,
            "category" if n <= BAGS.len() => self.draft.category = n,
            "budget" if n < BUDGET.len() => self.draft.max_price = n,
            "time" if n <= 2 => self.draft.time = n,
            "available" => self.draft.available = !self.draft.available,
            "reset-filter" => {
                self.draft = Filter::default();
                return "filters";
            }
            "apply" => {
                self.filter = self.draft;
                return "page";
            }
            "clear" => {
                self.filter = Filter::default();
                self.search.clear();
                return "page";
            }
            "minus" | "plus" => {
                if let Some(id) = self.detail() {
                    self.quantity = if action == "plus" {
                        (self.quantity + 1).min(2).min(self.stock(id))
                    } else {
                        self.quantity.saturating_sub(1).max(1)
                    };
                    return "quantity";
                }
            }
            "review" => {
                self.confirm = self.detail().filter(|&i| self.stock(i) >= self.quantity);
                if self.confirm.is_some() {
                    return "review";
                }
            }
            "reserve" => {
                if let Some(id) = self.confirm.take() {
                    if self.detail() == Some(id) && self.book(id, self.quantity, false) {
                        return "booked";
                    }
                }
            }
            "collect" if n < self.orders.len() && !self.orders[n].collected => {
                self.orders[n].collected = true;
                return "collected";
            }
            "cancel" if n < self.orders.len() && !self.orders[n].collected => {
                self.orders.remove(n);
                return "cancelled";
            }
            "reset" => {
                self.orders.clear();
                return "reset";
            }
            "close" => self.confirm = None,
            _ => {}
        }
        "none"
    }
}
