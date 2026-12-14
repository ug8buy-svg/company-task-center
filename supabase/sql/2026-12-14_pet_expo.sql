-- 寵物展帳務（2026-12-14）
-- 已在線上 company-task-center 執行。只新增欄位與新表，不改動既有資料。

-- 帳務類型：travel = 旅展（既有資料預設）、pet = 寵物展
alter table accounting_records add column if not exists kind text not null default 'travel';

-- 商品清單（跨展覽共用）
create table if not exists pet_products (
  id uuid primary key default gen_random_uuid(),
  code text,
  name text not null,
  price integer not null default 0,
  vip_price integer,               -- 空白 = 一般價 85 折（四捨五入）
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 每場展覽帶去的數量（庫存每場各自算：剩餘 = 帶去 - 賣出）
create table if not exists pet_expo_stock (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references accounting_records(id) on delete cascade,
  product_id uuid not null references pet_products(id) on delete cascade,
  carried_qty integer not null default 0,
  created_at timestamptz not null default now(),
  unique (record_id, product_id)
);

-- 銷售單（一位客人一筆）
create table if not exists pet_expo_sales (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references accounting_records(id) on delete cascade,
  sale_date date not null,
  is_member boolean not null default false,   -- 用會員價（85 折）
  discount integer not null default 0,        -- 額外折扣金額
  total integer not null default 0,           -- 成交金額（折扣後）
  no_commission boolean not null default false,
  note text,
  ship boolean not null default false,
  ship_name text,
  ship_phone text,
  ship_address text,
  shipped boolean not null default false,
  created_at timestamptz not null default now()
);

-- 銷售明細
create table if not exists pet_expo_sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references pet_expo_sales(id) on delete cascade,
  product_id uuid references pet_products(id) on delete set null,  -- 年卡為空
  name text not null,
  is_card boolean not null default false,
  qty integer not null default 1,
  unit_price integer not null default 0,
  subtotal integer not null default 0,
  created_at timestamptz not null default now()
);

-- 權限設定與既有帳務表一致（allow_all）
alter table pet_products enable row level security;
alter table pet_expo_stock enable row level security;
alter table pet_expo_sales enable row level security;
alter table pet_expo_sale_items enable row level security;
create policy allow_all on pet_products for all using (true) with check (true);
create policy allow_all on pet_expo_stock for all using (true) with check (true);
create policy allow_all on pet_expo_sales for all using (true) with check (true);
create policy allow_all on pet_expo_sale_items for all using (true) with check (true);

-- 現場自己帶走（不寄送）時每件減多少（例：跳台 100）。2026-12-14 追加。
alter table pet_products add column if not exists takeaway_discount integer not null default 0;
