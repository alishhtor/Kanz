-- ============================================================================
-- تطبيق كنز (Kanz) — مخطط قاعدة البيانات المشفرة (Supabase PostgreSQL + RLS)
-- نفّذ هذا الملف مرة واحدة في Supabase -> SQL Editor
-- ============================================================================

-- 1. جدول السجلات المشفرة للمستخدم (المحافظ، الحسابات، الحركات، الميزانيات، الإعدادات)
-- ملاحظة أمنية: كل الحقول المالية مشفرة داخل المتصفح بـ AES-256-GCM قبل وصولها هنا.
create table if not exists public.vault_blobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('wallet', 'contact', 'transaction', 'category', 'budget', 'settings')),
  entity_id text not null,
  ciphertext text not null,
  iv text not null,
  version integer not null default 1,
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, entity_type, entity_id)
);

create index if not exists idx_vault_blobs_user_updated
  on public.vault_blobs (user_id, updated_at desc);

alter table public.vault_blobs enable row level security;

drop policy if exists "Users manage own encrypted vault blobs" on public.vault_blobs;
create policy "Users manage own encrypted vault blobs"
  on public.vault_blobs
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2. جدول الروابط الحية المشفرة (للقراءة فقط للعملاء والشركات)
-- المفتاح الخاص بفك التشفير (#k=...) يبقى في رابط المشاركة ولا يُرسل للسيرفر أبداً.
create table if not exists public.shared_ledgers (
  share_token text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  contact_entity_id text not null,
  ciphertext text not null,
  iv text not null,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_shared_ledgers_owner
  on public.shared_ledgers (owner_id);

create index if not exists idx_shared_ledgers_owner_contact
  on public.shared_ledgers (owner_id, contact_entity_id);

alter table public.shared_ledgers enable row level security;

drop policy if exists "Owners manage their shared ledgers" on public.shared_ledgers;
create policy "Owners manage their shared ledgers"
  on public.shared_ledgers
  for all
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Anyone with active share token can read ciphertext" on public.shared_ledgers;
create policy "Anyone with active share token can read ciphertext"
  on public.shared_ledgers
  for select
  to anon, authenticated
  using (is_active = true);

-- 3. جدول حزمة المفتاح الرئيسي المغلّف (Zero-Knowledge Cross-Device Key Sync)
-- المفتاح الرئيسي يُغلف داخل المتصفح بكلمة مرور المستخدم (PBKDF2 + AES-256-GCM) قبل حفظه هنا.
create table if not exists public.vault_key_bundles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  wrapped_key text not null,
  iv text not null,
  salt text not null,
  iterations integer not null default 250000,
  updated_at timestamptz not null default now()
);

alter table public.vault_key_bundles enable row level security;

drop policy if exists "Users manage own wrapped master key" on public.vault_key_bundles;
create policy "Users manage own wrapped master key"
  on public.vault_key_bundles
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- تفعيل التحديث اللحظي (Realtime) لجدول الروابط المشتركة
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'shared_ledgers'
  ) then
    alter publication supabase_realtime add table public.shared_ledgers;
  end if;
end $$;
