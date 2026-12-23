-- Run separately, before using this value.
alter type public.order_status add value if not exists 'slip_rejected' after 'slip_submitted';
