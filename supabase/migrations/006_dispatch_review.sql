-- Hold public and SMS reports for explicit dispatch review.
alter table public.incidents
  add column if not exists dispatcher_confirmation_required boolean not null default false,
  add column if not exists dispatcher_reviewed_at timestamptz,
  add column if not exists dispatcher_reviewed_by uuid references auth.users(id) on delete set null;

alter table public.incidents drop constraint if exists incidents_status_check;
alter table public.incidents add constraint incidents_status_check
  check (status in ('triaged', 'dispatched', 'en_route', 'handed_over', 'dismissed'));

-- The prototype used to attach a provisional hospital on intake. Remove the provisional
-- assignment from existing open, unassigned public/SMS cases before they can be routed.
update public.incidents set
  dispatcher_confirmation_required = true, selected_hospital_id = null, nearest_hospital_id = null,
  routing_snapshot = '[]'::jsonb, recommended_etdc_min = null, nearest_etdc_min = null,
  sms_payload = regexp_replace(sms_payload, '[^|]*$', 'NONE')
where status = 'triaged' and dispatcher_reviewed_at is null and not dispatcher_confirmation_required and source_mode in ('public_report', 'offline_sync', 'sms_fallback')
  and not exists (select 1 from public.handovers where incident_id = incidents.id);

-- Insert the report and update/insert its parent in one transaction. Return null when the
-- lookup snapshot has changed and the caller must repeat duplicate detection.
create or replace function public.commit_report_intake(
  p_incident jsonb, p_report jsonb, p_expected_parent_updated_at timestamptz,
  p_window_start timestamptz, p_min_lat double precision, p_max_lat double precision, p_seen_ids uuid[]
) returns jsonb language plpgsql set search_path = '' as $$
declare
  incoming public.incidents := jsonb_populate_record(null::public.incidents, p_incident);
  observation public.incident_reports := jsonb_populate_record(null::public.incident_reports, p_report);
  saved_incident public.incidents;
  saved_report public.incident_reports;
begin
  -- Serialize concurrent public/SMS commits, including concurrent first reports at one scene.
  perform pg_advisory_xact_lock(27130981);

  if observation.client_offline_id is not null then
    select * into saved_report from public.incident_reports
      where client_offline_id = observation.client_offline_id;
    if found then
      select * into strict saved_incident from public.incidents where id = saved_report.incident_id;
      return jsonb_build_object('incident', saved_incident, 'report', saved_report, 'deduplicated', true);
    end if;
  end if;

  if exists (
    select 1 from public.incidents
    where status in ('triaged', 'dispatched', 'en_route')
      and created_at >= p_window_start and crash_lat between p_min_lat and p_max_lat
      and not (id = any(p_seen_ids))
  ) then
    return null;
  end if;

  if p_expected_parent_updated_at is null then
    insert into public.incidents (
      incident_code, client_offline_id, source_mode, crash_lat, crash_lng,
      corridor_zone, location_label, avpu, bleeding, airway, mechanism, triage_level,
      triage_score, triage_reasons, sms_payload, dispatcher_confirmation_required
    ) values (
      incoming.incident_code, observation.client_offline_id, observation.source_mode, observation.crash_lat,
      observation.crash_lng, 'PENDING_DISPATCH_REVIEW', observation.location_label, incoming.avpu,
      incoming.bleeding, incoming.airway, incoming.mechanism, incoming.triage_level,
      incoming.triage_score, incoming.triage_reasons, incoming.sms_payload, true
    ) returning * into saved_incident;
  else
    update public.incidents set
      avpu = incoming.avpu, bleeding = incoming.bleeding, airway = incoming.airway,
      mechanism = incoming.mechanism, triage_level = incoming.triage_level,
      triage_score = incoming.triage_score, triage_reasons = incoming.triage_reasons,
      sms_payload = incoming.sms_payload, report_count = report_count + 1,
      escalation_log = incoming.escalation_log, dispatcher_confirmation_required = true
    where id = incoming.id and updated_at = p_expected_parent_updated_at
      and status in ('triaged', 'dispatched', 'en_route')
    returning * into saved_incident;
    if not found then return null; end if;
  end if;

  insert into public.incident_reports (
    incident_id, report_code, reporter_token, client_offline_id, source_mode, language,
    crash_lat, crash_lng, location_label, avpu, bleeding, airway, mechanism,
    triage_level, triage_score, merged_into_existing, triggered_escalation
  ) values (
    saved_incident.id, observation.report_code, observation.reporter_token, observation.client_offline_id,
    observation.source_mode, observation.language, observation.crash_lat, observation.crash_lng,
    observation.location_label, observation.avpu, observation.bleeding, observation.airway, observation.mechanism,
    observation.triage_level, observation.triage_score, observation.merged_into_existing, observation.triggered_escalation
  ) returning * into saved_report;

  return jsonb_build_object('incident', saved_incident, 'report', saved_report, 'deduplicated', false);
end;
$$;

-- Commit an explicitly confirmed dispatch, its mock handover and any override together.
-- The row version prevents a racing report from being dispatched without another review.
create or replace function public.commit_reviewed_dispatch(
  p_incident_id uuid, p_expected_updated_at timestamptz, p_assignment jsonb,
  p_eta_minutes numeric, p_packet jsonb, p_override jsonb
) returns jsonb language plpgsql set search_path = '' as $$
declare
  assignment public.incidents := jsonb_populate_record(null::public.incidents, p_assignment);
  reason public.dispatch_overrides := jsonb_populate_record(null::public.dispatch_overrides, p_override);
  saved_incident public.incidents;
  saved_handover public.handovers;
  saved_override public.dispatch_overrides;
begin
  update public.incidents set
    status = 'dispatched', selected_hospital_id = assignment.selected_hospital_id,
    nearest_hospital_id = assignment.nearest_hospital_id, corridor_zone = assignment.corridor_zone,
    recommended_etdc_min = assignment.recommended_etdc_min, nearest_etdc_min = assignment.nearest_etdc_min,
    routing_snapshot = assignment.routing_snapshot
  where id = p_incident_id and updated_at = p_expected_updated_at
    and not dispatcher_confirmation_required and status in ('triaged', 'dispatched', 'en_route')
  returning * into saved_incident;
  if not found then return null; end if;

  insert into public.handovers (
    incident_id, hospital_id, eta_minutes, mock_packet_payload
  ) values (saved_incident.id, saved_incident.selected_hospital_id, p_eta_minutes, p_packet)
  on conflict (incident_id) do update set
    hospital_id = excluded.hospital_id, eta_minutes = excluded.eta_minutes,
    mock_packet_payload = excluded.mock_packet_payload, acknowledged_by_er = false, acknowledged_at = null
  returning * into saved_handover;

  if p_override is not null then
    insert into public.dispatch_overrides (
      incident_id, dispatcher_user_id, recommended_hospital_id, chosen_hospital_id,
      recommended_etdc_min, chosen_etdc_min, reason_code, notes
    ) values (
      saved_incident.id, reason.dispatcher_user_id, reason.recommended_hospital_id,
      saved_incident.selected_hospital_id, reason.recommended_etdc_min, reason.chosen_etdc_min,
      reason.reason_code, reason.notes
    ) returning * into saved_override;
  end if;
  return jsonb_build_object('incident', saved_incident, 'handover', saved_handover, 'override', saved_override);
end;
$$;

revoke execute on function public.commit_report_intake(jsonb, jsonb, timestamptz, timestamptz, double precision, double precision, uuid[]) from public, anon, authenticated;
grant execute on function public.commit_report_intake(jsonb, jsonb, timestamptz, timestamptz, double precision, double precision, uuid[]) to service_role;
revoke execute on function public.commit_reviewed_dispatch(uuid, timestamptz, jsonb, numeric, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.commit_reviewed_dispatch(uuid, timestamptz, jsonb, numeric, jsonb, jsonb) to service_role;
