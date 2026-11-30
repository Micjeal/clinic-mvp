-- Patient self-service account deletion.
--
-- Anonymizes the patient record in place: direct identifiers are scrubbed,
-- is_active is cleared, and the auth link is removed so the account cannot
-- be used to reach the record again. Clinical records (encounters,
-- prescriptions, lab results, invoices) are retained and stay linked via
-- patient_id for care continuity and audit purposes. Upcoming appointments
-- that have not started care are cancelled first, while auth_user_id still
-- links the patient so the appointment transition guard accepts the
-- patient-initiated cancellation.

create or replace function public.delete_patient_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_patient public.patients%rowtype;
begin
  if v_uid is null then
    raise exception 'authentication required';
  end if;

  select * into v_patient
    from public.patients
   where auth_user_id = v_uid
     and is_active = true
   for update;

  if not found then
    raise exception 'no active patient account found';
  end if;

  update public.appointments
     set status = 'cancelled'
   where patient_id = v_patient.id
     and status in ('requested','scheduled','confirmed')
     and scheduled_start > now();

  update public.patients
     set is_active = false,
         first_name = 'Deleted',
         middle_name = null,
         last_name = 'Patient',
         date_of_birth = null,
         phone = null,
         email = null,
         national_id = null,
         address_line = null,
         city = null,
         district = null,
         emergency_contact_name = null,
         emergency_contact_phone = null,
         allergies_summary = null,
         auth_user_id = null,
         updated_at = now()
   where id = v_patient.id;

  insert into public.audit_logs
    (organization_id, actor_user_id, action, entity_type, entity_id, before_data, after_data)
  values
    (v_patient.organization_id, v_uid, 'patient.account.delete', 'patient', v_patient.id,
     jsonb_build_object('patient_number', v_patient.patient_number, 'is_active', true),
     jsonb_build_object('patient_number', v_patient.patient_number, 'is_active', false));
end;
$$;

revoke all on function public.delete_patient_account() from public, anon;
grant execute on function public.delete_patient_account() to authenticated;
