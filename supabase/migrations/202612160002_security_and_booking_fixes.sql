-- Booking, profile, and storage hardening.

update public.availability_blocks
set end_date = end_date
where end_date < start_date;

alter table public.availability_blocks
drop constraint if exists availability_blocks_end_date_check;
alter table public.availability_blocks
add constraint availability_blocks_end_date_check check (end_date > start_date);

create or replace function public.prevent_profile_privilege_change()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.role is distinct from old.role then
    if public.is_admin() then
      null;
    elsif not (old.role = 'tenant' and new.role = 'owner') then
      raise exception 'لا يمكن تغيير نوع الحساب مباشرة';
    end;
  end if;
  if not public.is_admin() and new.is_disabled is distinct from old.is_disabled then
    raise exception 'لا يمكن تعطيل الحساب من واجهة المستخدم';
  end if;
  return new;
end;
$$;

drop policy if exists "owners manage property images" on public.property_images;
create policy "owners manage property images" on public.property_images for all
using (
  exists (
    select 1 from public.properties p
    where p.id = property_id and p.owner_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.properties p
    where p.id = property_id and p.owner_id = auth.uid()
  )
);

drop policy if exists "owners delete property images" on storage.objects;
create policy "owners delete property images" on storage.objects for delete to authenticated
using(bucket_id='property-images' and (storage.foldername(name))[1]=auth.uid()::text);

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
  if p_unit_count is null or p_unit_count <= 0 or p_guests is null or p_guests <= 0 then
    raise exception 'بيانات الحجز غير صالحة';
  end if;
  if p_start_date is null or p_start_date < current_date then
    raise exception 'لا يمكن الحجز في تاريخ سابق';
  end if;

  select * into v_property from properties where id = p_property_id for update;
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
    v_end := (p_start_date + (p_unit_count * interval '1 month'))::date;
  else
    raise exception 'نوع المدة غير صالح';
  end if;
  if v_unit_price is null or v_unit_price <= 0 then raise exception 'المالك لم يحدد سعراً صالحاً لهذه المدة'; end if;
  if v_end <= p_start_date then raise exception 'فترة الحجز غير صالحة'; end if;

  if exists (
    select 1 from bookings b
    where b.property_id = p_property_id
      and b.status = 'accepted'
      and b.start_date < v_end and b.end_date > p_start_date
  ) or exists (
    select 1 from availability_blocks a
    where a.property_id = p_property_id
      and a.start_date < v_end and a.end_date > p_start_date
  ) then raise exception 'الفترة المطلوبة غير متاحة'; end if;

  if exists (
    select 1 from bookings b
    where b.property_id = p_property_id
      and b.tenant_id = auth.uid()
      and b.status = 'pending'
      and b.start_date = p_start_date
      and b.end_date = v_end
      and b.rent_unit = p_rent_unit
      and b.unit_count = p_unit_count
  ) then raise exception 'سبق إرسال طلب مماثل'; end if;

  v_total := round(v_unit_price * p_unit_count, 2);
  select (value->>'rate')::numeric into v_rate from platform_settings where key = 'commission_rate';
  v_rate := coalesce(v_rate, 0.05);
  insert into bookings(property_id,tenant_id,owner_id,start_date,end_date,rent_unit,unit_count,guests,unit_price,total,commission_rate)
  values(p_property_id,auth.uid(),v_property.owner_id,p_start_date,v_end,p_rent_unit,p_unit_count,p_guests,v_unit_price,v_total,v_rate)
  returning id into v_booking_id;
  insert into commissions(booking_id,owner_id,amount,status)
  values(v_booking_id,v_property.owner_id,round(v_total*v_rate,2),'not_due');
  insert into notifications(user_id,title,body,type,entity_id)
  values(v_property.owner_id,'طلب حجز جديد','ورد طلب حجز جديد لعقارك','booking_created',v_booking_id::text);
  return v_booking_id;
end;
$$;
