create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role text not null default 'tenant' check (role in ('tenant','owner','admin')),
  is_disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.districts (
  id bigint generated always as identity primary key,
  city text not null check (city in ('الخرطوم','أم درمان','بحري')),
  name text not null,
  is_active boolean not null default true,
  unique(city, name)
);

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null,
  property_type text not null,
  city text not null check (city in ('الخرطوم','أم درمان','بحري')),
  district_id bigint not null references public.districts(id),
  bedrooms integer not null default 0 check (bedrooms >= 0),
  bathrooms integer not null default 0 check (bathrooms >= 0),
  capacity integer not null check (capacity > 0),
  amenities jsonb not null default '{}'::jsonb,
  daily_price numeric(14,2) check (daily_price is null or daily_price >= 0),
  weekly_price numeric(14,2) check (weekly_price is null or weekly_price >= 0),
  monthly_price numeric(14,2) check (monthly_price is null or monthly_price >= 0),
  phone text,
  whatsapp text,
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','paused')),
  rejection_reason text,
  terms_accepted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (daily_price is not null or weekly_price is not null or monthly_price is not null)
);

create table if not exists public.property_images (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  storage_path text not null,
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id),
  tenant_id uuid not null references auth.users(id),
  owner_id uuid not null references auth.users(id),
  start_date date not null,
  end_date date not null,
  rent_unit text not null check (rent_unit in ('daily','weekly','monthly')),
  unit_count integer not null check (unit_count > 0),
  guests integer not null check (guests > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  total numeric(14,2) not null check (total >= 0),
  commission_rate numeric(6,4) not null default 0.05 check (commission_rate >= 0 and commission_rate <= 1),
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled','completion_pending','completed')),
  owner_confirmed_completion boolean not null default false,
  tenant_confirmed_completion boolean not null default false,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.commissions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  owner_id uuid not null references auth.users(id),
  amount numeric(14,2) not null check (amount >= 0),
  status text not null default 'not_due' check (status in ('not_due','due','collected','exempt')),
  due_at timestamptz,
  collected_at timestamptz,
  collection_method text,
  collection_reference text,
  collected_by uuid references auth.users(id),
  exemption_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id),
  reporter_id uuid references auth.users(id),
  reason text not null,
  details text,
  status text not null default 'new' check (status in ('new','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  type text not null,
  entity_id text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings(key, value)
values ('commission_rate', '{"rate": 0.05}'::jsonb)
on conflict (key) do nothing;

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id),
  action text not null,
  entity_type text,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists properties_city_status_idx on public.properties(city, status);
create index if not exists properties_owner_idx on public.properties(owner_id);
create index if not exists bookings_property_dates_idx on public.bookings(property_id, start_date, end_date);
create index if not exists bookings_tenant_idx on public.bookings(tenant_id);
create index if not exists notifications_user_read_idx on public.notifications(user_id, is_read);

alter table public.bookings drop constraint if exists bookings_no_accepted_overlap;
alter table public.bookings add constraint bookings_no_accepted_overlap
exclude using gist (
  property_id with =,
  daterange(start_date, end_date, '[)') with &&
) where (status = 'accepted');

create or replace function public.is_admin()
returns boolean language sql security definer stable
set search_path = public as $$
  select exists(select 1 from admin_users where user_id = auth.uid());
$$;

alter table public.profiles enable row level security;
alter table public.admin_users enable row level security;
alter table public.districts enable row level security;
alter table public.properties enable row level security;
alter table public.property_images enable row level security;
alter table public.availability_blocks enable row level security;
alter table public.bookings enable row level security;
alter table public.commissions enable row level security;
alter table public.reports enable row level security;
alter table public.notifications enable row level security;
alter table public.platform_settings enable row level security;
alter table public.admin_audit_logs enable row level security;

drop policy if exists "public approved properties" on public.properties;
create policy "public approved properties" on public.properties for select using (status = 'approved');
drop policy if exists "owners manage own properties" on public.properties;
create policy "owners manage own properties" on public.properties for all
using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "public districts" on public.districts;
create policy "public districts" on districts for select using (is_active);

drop policy if exists "public property images" on public.property_images;
create policy "public property images" on public.property_images for select using (
  exists(select 1 from public.properties p where p.id = property_id and p.status = 'approved')
);

drop policy if exists "profiles read own" on public.profiles;
create policy "profiles read own" on public.profiles for select using (auth.uid() = id);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update using (auth.uid() = id);

drop policy if exists "tenant or owner bookings" on public.bookings;
create policy "tenant or owner bookings" on public.bookings for select
using (auth.uid() = tenant_id or auth.uid() = owner_id);
drop policy if exists "notifications own" on public.notifications;
create policy "notifications own" on public.notifications for all using (auth.uid() = user_id);

drop policy if exists "owners manage availability" on public.availability_blocks;
create policy "owners manage availability" on public.availability_blocks for all
using (exists(select 1 from public.properties p where p.id=property_id and p.owner_id=auth.uid()))
with check (exists(select 1 from public.properties p where p.id=property_id and p.owner_id=auth.uid()));

drop policy if exists "admins read all profiles" on public.profiles;
create policy "admins read all profiles" on public.profiles for select using (public.is_admin());
drop policy if exists "admins manage properties" on public.properties;
create policy "admins manage properties" on public.properties for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins manage districts" on public.districts;
create policy "admins manage districts" on public.districts for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins read bookings" on public.bookings;
create policy "admins read bookings" on public.bookings for select using (public.is_admin());
drop policy if exists "admins manage commissions" on public.commissions;
create policy "admins manage commissions" on public.commissions for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins manage reports" on public.reports;
create policy "admins manage reports" on public.reports for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins read audit" on public.admin_audit_logs;
create policy "admins read audit" on public.admin_audit_logs for select using (public.is_admin());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, phone, role)
  values(new.id, coalesce(new.raw_user_meta_data->>'full_name','مستخدم سكنك'), coalesce(new.raw_user_meta_data->>'phone'), 'tenant')
  on conflict(id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.prevent_profile_privilege_change()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    if not (old.role = 'tenant' and new.role = 'owner') then
      raise exception 'لا يمكن تغيير نوع الحساب مباشرة';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role before update on public.profiles for each row execute function public.prevent_profile_privilege_change();

create or replace function public.prevent_property_sensitive_changes()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_admin() then
    if new.status is distinct from old.status then
      if new.status not in ('draft','pending','paused') then
        raise exception 'حالة الإعلان غير مسموح بها';
      end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_property_status on public.properties;
create trigger protect_property_status before update on public.properties for each row execute function public.prevent_property_sensitive_changes();

drop policy if exists "authenticated create reports" on public.reports;
create policy "authenticated create reports" on public.reports for insert
with check (auth.uid() is not null and auth.uid() = reporter_id);

create or replace function public.admin_set_property_status(
  p_property_id uuid,
  p_status text,
  p_reason text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'صلاحيات الإدارة مطلوبة'; end if;
  if p_status not in ('approved','rejected','paused') then raise exception 'حالة غير صالحة'; end if;
  update public.properties set status=p_status,rejection_reason=p_reason,updated_at=now() where id=p_property_id;
  insert into public.admin_audit_logs(admin_id,action,entity_type,entity_id,details)
  values(auth.uid(),'set_property_status','property',p_property_id::text,jsonb_build_object('status',p_status,'reason',p_reason));
  insert into public.notifications(user_id,title,body,type,entity_id)
  select owner_id,
    case p_status when 'approved' then 'تم اعتماد عقارك' when 'rejected' then 'تم رفض عقارك' else 'تم إيقاف عقارك' end,
    coalesce(p_reason,'راجع حالة العقار من لوحة المالك'), 'property_status', p_property_id::text
  from public.properties where id=p_property_id;
end;
$$;

create or replace function public.admin_collect_commission(
  p_commission_id uuid,
  p_method text,
  p_reference text
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'صلاحيات الإدارة مطلوبة'; end if;
  update public.commissions set status='collected',collected_at=now(),collection_method=p_method,
    collection_reference=p_reference,collected_by=auth.uid(),updated_at=now()
  where id=p_commission_id and status='due';
  insert into public.admin_audit_logs(admin_id,action,entity_type,entity_id,details)
  values(auth.uid(),'collect_commission','commission',p_commission_id::text,
    jsonb_build_object('method',p_method,'reference',p_reference));
end;
$$;

create or replace function public.admin_add_district(p_city text,p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'صلاحيات الإدارة مطلوبة'; end if;
  if p_city not in ('الخرطوم','أم درمان','بحري') then raise exception 'المدينة غير صالحة'; end if;
  insert into public.districts(city,name) values(p_city,p_name)
  on conflict(city,name) do update set is_active=true;
  insert into public.admin_audit_logs(admin_id,action,entity_type,entity_id,details)
  values(auth.uid(),'add_district','district',p_name,jsonb_build_object('city',p_city));
end;
$$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('property-images','property-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,
allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "owners upload property images" on storage.objects;
create policy "owners upload property images" on storage.objects for insert to authenticated
with check(bucket_id='property-images' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "owners update property images" on storage.objects;
create policy "owners update property images" on storage.objects for update to authenticated
using(bucket_id='property-images' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "public read property images" on storage.objects;
create policy "public read property images" on storage.objects for select
using(bucket_id='property-images');

create or replace function public.create_booking(
  p_property_id uuid,
  p_start_date date,
  p_rent_unit text,
  p_unit_count integer,
  p_guests integer
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_property properties%rowtype;
  v_end date;
  v_unit_price numeric;
  v_total numeric;
  v_booking_id uuid;
  v_rate numeric;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if p_unit_count <= 0 or p_guests <= 0 then raise exception 'بيانات الحجز غير صالحة'; end if;

  select * into v_property from properties where id = p_property_id for share;
  if not found or v_property.status <> 'approved' then raise exception 'العقار غير متاح للحجز'; end if;
  if p_guests > v_property.capacity then raise exception 'عدد الأشخاص يتجاوز سعة العقار'; end if;

  if p_rent_unit = 'daily' then
    v_unit_price := v_property.daily_price;
    v_end := p_start_date + p_unit_count;
  elsif p_rent_unit = 'weekly' then
    v_unit_price := v_property.weekly_price;
    v_end := p_start_date + (p_unit_count * 7);
  elsif p_rent_unit = 'monthly' then
    v_unit_price := v_property.monthly_price;
    v_end := p_start_date + (p_unit_count * interval '1 month');
  else
    raise exception 'نوع المدة غير صالح';
  end if;
  if v_unit_price is null then raise exception 'المالك لم يحدد سعراً لهذه المدة'; end if;
  if v_end < p_start_date then raise exception 'فترة الحجز غير صالحة'; end if;

  if exists (
    select 1 from bookings b
    where b.property_id = p_property_id and b.status = 'accepted'
      and b.start_date < v_end and b.end_date > p_start_date
  ) or exists (
    select 1 from availability_blocks a
    where a.property_id = p_property_id
      and a.start_date < v_end and a.end_date >= p_start_date
  ) then raise exception 'الفترة المطلوبة غير متاحة'; end if;

  v_total := v_unit_price * p_unit_count;
  select (value->>'rate')::numeric into v_rate from platform_settings where key = 'commission_rate';
  v_rate := coalesce(v_rate, 0.05);
  insert into bookings(property_id,tenant_id,owner_id,start_date,end_date,rent_unit,unit_count,guests,unit_price,total,commission_rate)
  values(p_property_id,auth.uid(),v_property.owner_id,p_start_date,v_end,p_rent_unit,p_unit_count,p_guests,v_unit_price,v_total,v_rate)
  returning id into v_booking_id;
  insert into commissions(booking_id,owner_id,amount,status)
  values(v_booking_id,v_property.owner_id,v_total*v_rate,'not_due');
  insert into notifications(user_id,title,body,type,entity_id)
  values(v_property.owner_id,'طلب حجز جديد','ورد طلب حجز جديد لعقارك','booking_created',v_booking_id::text);
  return v_booking_id;
end;
$$;

create or replace function public.accept_booking(p_booking_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_booking bookings%rowtype;
begin
  select * into v_booking from bookings where id = p_booking_id for update;
  if not found or v_booking.owner_id <> auth.uid() then raise exception 'غير مصرح'; end if;
  if v_booking.status <> 'pending' then raise exception 'الطلب ليس قيد الانتظار'; end if;

  perform 1 from properties where id = v_booking.property_id for update;
  if exists (
    select 1 from bookings b
    where b.property_id = v_booking.property_id and b.id <> v_booking.id
      and b.status = 'accepted'
      and b.start_date < v_booking.end_date and b.end_date > v_booking.start_date
  ) then raise exception 'الفترة أصبحت محجوزة'; end if;

  update bookings set status='accepted', updated_at=now() where id=p_booking_id;
  insert into notifications(user_id,title,body,type,entity_id)
  values(v_booking.tenant_id,'تم قبول طلب الحجز','وافق المالك على طلبك','booking_accepted',p_booking_id::text);

  update bookings b set status='rejected', updated_at=now(),
    cancellation_reason='الفترة غير متاحة بعد قبول حجز متداخل'
  where b.property_id=v_booking.property_id and b.status='pending' and b.id<>p_booking_id
    and b.start_date<v_booking.end_date and b.end_date>v_booking.start_date;

  insert into notifications(user_id,title,body,type,entity_id)
  select b.tenant_id,'تم رفض طلب الحجز','المالك قبل حجزاً متعارضاً لهذا العقار','booking_rejected',b.id::text
  from bookings b
  where b.property_id=v_booking.property_id and b.status='rejected'
    and b.start_date<v_booking.end_date and b.end_date>v_booking.start_date;
end;
$$;

create or replace function public.confirm_booking_completion(p_booking_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v bookings%rowtype;
begin
  select * into v from bookings where id=p_booking_id;
  if not found then raise exception 'الحجز غير موجود'; end if;
  if auth.uid()=v.owner_id then
    update bookings set owner_confirmed_completion=true,status='completion_pending',updated_at=now() where id=p_booking_id;
  elsif auth.uid()=v.tenant_id then
    update bookings set tenant_confirmed_completion=true,status='completion_pending',updated_at=now() where id=p_booking_id;
  else raise exception 'غير مصرح'; end if;
  select * into v from bookings where id=p_booking_id;
  if v.owner_confirmed_completion and v.tenant_confirmed_completion then
    update bookings set status='completed',updated_at=now() where id=p_booking_id;
    update commissions set status='due',due_at=now(),updated_at=now() where booking_id=p_booking_id;
  end if;
end;
$$;

create or replace function public.reject_booking(p_booking_id uuid,p_reason text default null)
returns void language plpgsql security definer set search_path=public as $$
declare v bookings%rowtype;
begin
  select * into v from bookings where id=p_booking_id for update;
  if not found or v.owner_id<>auth.uid() then raise exception 'غير مصرح'; end if;
  if v.status<> 'pending' then raise exception 'الطلب ليس قيد الانتظار'; end if;
  update bookings set status='rejected',cancellation_reason=p_reason,updated_at=now() where id=p_booking_id;
  insert into notifications(user_id,title,body,type,entity_id)
  values(v.tenant_id,'تم رفض طلب الحجز',coalesce(p_reason,'رفض المالك طلب الحجز'),'booking_rejected',p_booking_id::text);
end;
$$;

create or replace function public.cancel_booking(p_booking_id uuid,p_reason text default null)
returns void language plpgsql security definer set search_path=public as $$
declare v bookings%rowtype;
begin
  select * into v from bookings where id=p_booking_id for update;
  if not found or v.tenant_id<>auth.uid() then raise exception 'غير مصرح'; end if;
  if v.status not in ('pending','accepted') then raise exception 'لا يمكن إلغاء هذا الحجز'; end if;
  update bookings set status='cancelled',cancellation_reason=p_reason,updated_at=now() where id=p_booking_id;
  insert into notifications(user_id,title,body,type,entity_id)
  values(v.owner_id,'تم إلغاء الحجز',coalesce(p_reason,'ألغى المستأجر الحجز'),'booking_cancelled',p_booking_id::text);
  update commissions set status='not_due',updated_at=now() where booking_id=p_booking_id;
end;
$$;
