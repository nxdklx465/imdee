-- Existing installations only. Commit this file before running 02.
alter type public.order_status add value if not exists 'slip_submitted' before 'paid';
