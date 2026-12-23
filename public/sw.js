// A network-only worker. Never queue, replay or store transactions. Let the
// browser retire this worker after all its clients close, without taking over tabs.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.search) return;

  event.respondWith(
    fetch(request, { cache: "no-store" }).catch(
      () =>
        new Response(
          `<!doctype html><html lang="th"><meta charset="utf-8">
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <title>อิ่มดี · ออฟไลน์</title>
          <body><main><h1>เชื่อมต่ออิ่มดีไม่ได้</h1>
          <p>กรุณาตรวจสอบอินเทอร์เน็ต หากโอนเงินแล้ว ให้ตรวจการจองก่อนโอนซ้ำ</p>
          <a href="/">ลองเปิดหน้าแรกอีกครั้ง</a></main></body></html>`,
          {
            status: 503,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
              "Content-Security-Policy": "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
              "Referrer-Policy": "no-referrer",
              "X-Content-Type-Options": "nosniff",
            },
          },
        ),
    ),
  );
});
