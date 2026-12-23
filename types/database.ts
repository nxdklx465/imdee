export type Role = "customer" | "merchant" | "admin";
export type Status =
  | "pending_payment"
  | "slip_submitted"
  | "slip_rejected"
  | "paid"
  | "completed"
  | "cancelled";
export type User = {
  id: string;
  line_user_id: string;
  display_name: string;
  picture_url: string | null;
  role: Role;
  saved_meals_count: number;
  saved_money_total: number;
  created_at: string;
};
export type Store = {
  id: string;
  owner_id: string;
  name: string;
  category: string;
  zone: string;
  address: string;
  google_maps_url: string;
  image_url: string;
  is_active: boolean;
  contact_phone: string | null;
};
export type Bag = {
  id: string;
  store_id: string;
  title: string;
  description: string;
  original_price: number;
  discount_price: number;
  quantity_available: number;
  pickup_start_time: string;
  pickup_end_time: string;
  pickup_date: string;
  // Existing installations may have historical bags without food information.
  allergens: string | null;
  best_before: string | null;
  storage_instructions: string | null;
  updated_at: string;
};
export type Attempt = {
  id: string;
  order_id: string;
  submitted_by: string;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  decision: "approved" | "rejected" | "unpaid" | null;
  reason: string | null;
};
type OrderArgs = { p_actor: string; p_order: string };
type ReviewArgs = OrderArgs & { p_attempt: string; p_reason: string };
export type Order = {
  pickup_date: string;
  pickup_start_time: string;
  pickup_end_time: string;
  pickup_inferred: boolean;
  request_id: string | null;
  current_attempt: string | null;
  rejection_reason: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  resolution_note: string | null;
  id: string;
  order_code: string;
  user_id: string;
  bag_id: string;
  store_id: string;
  quantity: number;
  total_price: number;
  slip_image_url: string | null;
  status: Status;
  expires_at: string;
  created_at: string;
  completed_at: string | null;
  payment_verified_at: string | null;
  payment_verified_by: string | null;
  original_total: number;
};
type Table<T, K extends keyof T> = {
  Row: T;
  Insert: Pick<T, K> & Partial<T>;
  Update: Partial<T>;
  Relationships: [];
};
export type Database = {
  public: {
    Tables: {
      slip_attempts: Table<
        Attempt & { storage_path: string },
        "order_id" | "storage_path" | "submitted_by"
      >;
      users: Table<User, "line_user_id" | "display_name">;
      stores: Table<Store, Exclude<keyof Store, "id" | "is_active">>;
      surprise_bags: Table<
        Bag,
        Exclude<keyof Bag, "id" | "updated_at" | "pickup_date">
      >;
      orders: Table<
        Order,
        Exclude<
          keyof Order,
          | "id"
          | "created_at"
          | "status"
          | "completed_at"
          | "slip_image_url"
          | "payment_verified_at"
          | "payment_verified_by"
          | "pickup_inferred"
          | "request_id"
          | "current_attempt"
          | "rejection_reason"
          | "resolved_at"
          | "resolved_by"
          | "resolution_note"
        >
      >;
    } & {
      order_events: Table<
        { store_id: string; changed_at: string },
        "store_id" | "changed_at"
      >;
    };
    Views: Record<never, never>;
    Functions: {
      reservation_shop: { Args: { p_bag: string }; Returns: string | null };
      next_order_code: { Args: { p_when: string }; Returns: string };
      reserve_once: {
        Args: {
          p_user_id: string;
          p_bag_id: string;
          p_quantity: number;
          p_request: string;
        };
        Returns: string;
      };
      payment_allowed: { Args: { o: Order; ts: string }; Returns: boolean };
      checkout_state: {
        Args: OrderArgs;
        Returns: {
          allowed: boolean;
          total: number;
          attempt: string | null;
          status: Status;
          now: string;
          expires: string;
        } | null;
      };
      review_slip: {
        Args: ReviewArgs & { p_approve: boolean };
        Returns: boolean;
      };
      resolve_unpaid: {
        Args: Omit<ReviewArgs, "p_attempt"> & { p_attempt: string | null };
        Returns: boolean;
      };
      attempt_log: { Args: OrderArgs; Returns: Attempt[] };
      slip_path: {
        Args: OrderArgs & { p_attempt: string };
        Returns: string | null;
      };
      submit_evidence: {
        Args: OrderArgs & { p_path: string; p_prior: string | null };
        Returns: boolean;
      };
      cancel_pending: {
        Args: { p_actor: string; p_order: string };
        Returns: boolean;
      };
      new_bag: {
        Args: {
          p_allergens: string;
          p_best_before: string;
          p_storage: string;
          p_actor: string;
          p_store: string;
          p_title: string;
          p_description: string;
          p_original: number;
          p_discount: number;
          p_qty: number;
          p_start: string;
          p_end: string;
        };
        Returns: boolean;
      };
      reserve_surprise_bag: {
        Args: { p_user_id: string; p_bag_id: string; p_quantity: number };
        Returns: string;
      };
      release_expired_orders: { Args: Record<never, never>; Returns: number };
      attach_slip: {
        Args: { p_actor: string; p_order: string; p_path: string };
        Returns: boolean;
      };
      verify_payment: {
        Args: { p_actor: string; p_order: string };
        Returns: boolean;
      };
      booking_open: { Args: { b: Bag; at_time: string }; Returns: boolean };
      complete_pickup: {
        Args: { p_actor: string; p_order: string };
        Returns: boolean;
      };
      sync_line: {
        Args: { p_line: string; p_name: string; p_picture: string | null };
        Returns: string;
      };
      app_snapshot: { Args: { p_actor: string }; Returns: unknown };
      daily_payouts: { Args: { p_actor: string }; Returns: Payout[] };
      payout_summary: { Args: { p_actor: string }; Returns: Payout[] };
      inventory: {
        Args: {
          p_actor: string;
          p_store: string;
          p_bag: string | null;
          p_delta: number;
          p_start: string | null;
          p_end: string | null;
          p_active: boolean | null;
        };
        Returns: boolean;
      };
      manage_store: {
        Args: Database["public"]["Functions"]["save_store"]["Args"] & {
          p_phone: string;
        };
        Returns: boolean;
      };
      save_store: {
        Args: {
          p_actor: string;
          p_store: string | null;
          p_owner: string;
          p_name: string;
          p_category: string;
          p_zone: string;
          p_address: string;
          p_map: string;
          p_image: string;
        };
        Returns: boolean;
      };
    };
    Enums: { user_role: Role; order_status: Status };
    CompositeTypes: Record<never, never>;
  };
};
export type Payout = {
  store_id: string;
  day: string;
  gross: number;
  gp: number;
  net: number;
};
