-- Allow staff to cancel their own pending leave request.
-- RLS can't restrict which columns change, so this goes through a
-- SECURITY DEFINER function that enforces ownership + pending status.
create or replace function public.cancel_own_leave_request(p_leave_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_membership uuid;
  v_status text;
begin
  select organization_id, staff_membership_id, status
    into v_org, v_membership, v_status
    from public.leave_requests
   where id = p_leave_id;

  if v_org is null then
    raise exception 'Leave request not found';
  end if;

  if not exists (
    select 1 from public.staff_memberships
     where id = v_membership
       and user_id = auth.uid()
       and organization_id = v_org
  ) then
    raise exception 'You can only cancel your own leave requests';
  end if;

  if v_status <> 'pending' then
    raise exception 'Only pending requests can be cancelled';
  end if;

  update public.leave_requests
     set status = 'cancelled'
   where id = p_leave_id;
end;
$$;

revoke all on function public.cancel_own_leave_request(uuid) from public;
grant execute on function public.cancel_own_leave_request(uuid) to authenticated;
