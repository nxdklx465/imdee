export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { release: __IMDEE_RELEASE__ },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
