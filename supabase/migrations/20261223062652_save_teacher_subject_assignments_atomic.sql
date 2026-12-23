-- Save a teacher assignment's complete class-subject selection atomically.
-- SECURITY INVOKER preserves the caller's RLS context; authorization is checked
-- explicitly as well because this RPC is exposed through PostgREST.
create or replace function public.save_teacher_subject_assignments(
  p_teacher_assignment_id uuid,
  p_class_subject_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_class_id uuid;
  v_batch_id uuid;
  v_academic_year_id uuid;
  v_assignment_status text;
  v_unassigned_at date;
  v_selected_count integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in with a Super Admin account to manage teacher subjects.'
      using errcode = '28000';
  end if;

  if not public.is_super_admin() then
    raise exception 'Only Super Admin can manage teacher subject assignments.'
      using errcode = '42501';
  end if;

  if p_class_subject_ids is null
     or array_position(p_class_subject_ids, null) is not null
     or cardinality(p_class_subject_ids) > 200 then
    raise exception 'Select a valid list of subjects.'
      using errcode = '22023';
  end if;

  select ta.class_id, ta.batch_id, ta.academic_year_id, ta.status, ta.unassigned_at
    into v_class_id, v_batch_id, v_academic_year_id, v_assignment_status, v_unassigned_at
    from public.teacher_assignments as ta
    where ta.id = p_teacher_assignment_id
    for update;

  if not found then
    raise exception 'Teacher assignment was not found.'
      using errcode = 'P0002';
  end if;

  if v_assignment_status <> 'active' or v_unassigned_at is not null then
    raise exception 'This teacher assignment is inactive. Reactivate it before managing subjects.'
      using errcode = '23514';
  end if;

  if v_class_id is null and v_batch_id is not null then
    select b.class_id
      into v_class_id
      from public.batches as b
      where b.id = v_batch_id
        and b.academic_year_id = v_academic_year_id;
    if not found then
      raise exception 'The assigned batch does not match the teacher assignment academic year.'
        using errcode = '23514';
    end if;
  elsif v_class_id is null or v_batch_id is not null then
    raise exception 'Teacher assignment must target one class or one batch.'
      using errcode = '23514';
  end if;

  select count(distinct selected_id)::integer
    into v_selected_count
    from unnest(p_class_subject_ids) as selected(selected_id);
  if v_selected_count <> cardinality(p_class_subject_ids) then
    raise exception 'Remove duplicate subjects and try again.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
      from unnest(p_class_subject_ids) as selected(selected_id)
      left join public.class_subjects as cs on cs.id = selected.selected_id
      left join public.subjects as s on s.id = cs.subject_id
      where cs.id is null
         or cs.class_id <> v_class_id
         or cs.academic_year_id <> v_academic_year_id
         or cs.status <> 'active'
         or s.id is null
         or s.status <> 'active'
  ) then
    raise exception 'One or more subjects are inactive or do not belong to this class and academic year.'
      using errcode = '23514';
  end if;

  update public.teacher_subject_assignments as tsa
    set status = 'inactive', unassigned_at = now()
    where tsa.teacher_assignment_id = p_teacher_assignment_id
      and tsa.status = 'active'
      and not (tsa.class_subject_id = any(p_class_subject_ids));

  insert into public.teacher_subject_assignments (
    teacher_assignment_id, class_subject_id, status, assigned_at, unassigned_at
  )
  select p_teacher_assignment_id, selected.selected_id, 'active', now(), null
    from unnest(p_class_subject_ids) as selected(selected_id)
  on conflict (teacher_assignment_id, class_subject_id)
  do update set
    status = 'active',
    assigned_at = case
      when public.teacher_subject_assignments.status <> 'active' then now()
      else public.teacher_subject_assignments.assigned_at
    end,
    unassigned_at = null;
end;
$function$;

revoke all on function public.save_teacher_subject_assignments(uuid, uuid[]) from public;
revoke all on function public.save_teacher_subject_assignments(uuid, uuid[]) from anon;
grant execute on function public.save_teacher_subject_assignments(uuid, uuid[]) to authenticated;
