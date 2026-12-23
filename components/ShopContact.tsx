import type { Store } from "@/types/database";
export default function ShopContact({ store }: { store: Store }) {
  return (
    <div className="space-y-1 text-sm break-words">
      <b>ติดต่อ {store.name}</b>
      {store.contact_phone && (
        <a
          className="block underline text-emerald-800"
          href={"tel:" + store.contact_phone}
        >
          โทร {store.contact_phone}
        </a>
      )}
      <a
        className="block text-emerald-800 underline"
        target="_blank"
        rel="noreferrer"
        href={store.google_maps_url}
      >
        ติดต่อที่ร้าน · {store.address}
      </a>
    </div>
  );
}
