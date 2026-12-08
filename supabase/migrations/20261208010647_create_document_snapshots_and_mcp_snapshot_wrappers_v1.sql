-- Document Snapshot v1 plus service-role-only MCP wrappers.
create table if not exists public.document_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_document_id uuid not null,
  source_project_id uuid not null,
  source_project_name text not null,
  source_document_title text not null,
  source_section_name text,
  format text not null default 'penulisan-document-snapshot' check (format = 'penulisan-document-snapshot'),
  format_version integer not null default 1 check (format_version >= 1),
  schema_version integer not null default 1 check (schema_version >= 1),
  status text not null default 'completed' check (status in ('completed')),
  document_version integer not null check (document_version >= 1),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  manifest jsonb not null check (jsonb_typeof(manifest) = 'object'),
  manifest_sha256 text not null check (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  captured_at timestamptz not null,
  completed_at timestamptz not null,
  created_at timestamptz not null default now()
);

comment on table public.document_snapshots is
  'Immutable point-in-time snapshots of one chapter/note. Source document/project IDs intentionally have no FK so snapshots survive source deletion.';

create index if not exists document_snapshots_owner_created_idx
  on public.document_snapshots (user_id, created_at desc);
create index if not exists document_snapshots_owner_document_created_idx
  on public.document_snapshots (user_id, source_document_id, created_at desc);
create index if not exists document_snapshots_owner_project_created_idx
  on public.document_snapshots (user_id, source_project_id, created_at desc);

alter table public.document_snapshots enable row level security;
drop policy if exists document_snapshots_select_own on public.document_snapshots;
create policy document_snapshots_select_own
  on public.document_snapshots for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.document_snapshots from anon, authenticated;
grant select on table public.document_snapshots to authenticated;

create or replace function public.capture_document_snapshot_v1(p_document_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_document jsonb;
  v_project_name text;
  v_section_name text;
  v_snapshot_id uuid;
  v_captured_at timestamptz;
  v_payload jsonb;
  v_payload_sha256 text;
  v_manifest jsonb;
  v_manifest_sha256 text;
  v_result jsonb;
  v_version integer;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication diperlukan untuk mengambil snapshot dokumen' using errcode = '28000';
  end if;
  if p_document_id is null then
    raise exception 'document_id tidak boleh null' using errcode = '22004';
  end if;

  v_captured_at := statement_timestamp();
  select pg_catalog.to_jsonb(d), p.name, s.name
    into v_document, v_project_name, v_section_name
  from public.documents d
  join public.projects p on p.id = d.project_id and p.user_id = v_user_id
  left join public.sections s on s.id = d.section_id and s.project_id = d.project_id and s.user_id = v_user_id
  where d.id = p_document_id and d.user_id = v_user_id;

  if v_document is null then
    raise exception 'Dokumen tidak ditemui atau bukan milik pengguna ini' using errcode = 'P0002';
  end if;

  v_version := greatest(coalesce((v_document ->> 'version')::integer, 1), 1);
  v_snapshot_id := pg_catalog.gen_random_uuid();
  v_payload := pg_catalog.jsonb_build_object(
    'document', v_document,
    'project', pg_catalog.jsonb_build_object('id', v_document ->> 'project_id', 'name', v_project_name),
    'section', case when v_section_name is null then null else
      pg_catalog.jsonb_build_object('id', v_document ->> 'section_id', 'name', v_section_name) end
  );
  v_payload_sha256 := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_payload::text, 'UTF8'), 'sha256'), 'hex'
  );
  v_manifest := pg_catalog.jsonb_build_object(
    'format', 'penulisan-document-snapshot',
    'format_version', 1,
    'schema_version', 1,
    'snapshot_id', v_snapshot_id,
    'source_document', pg_catalog.jsonb_build_object(
      'id', v_document ->> 'id',
      'title', v_document ->> 'title',
      'project_id', v_document ->> 'project_id',
      'project_name', v_project_name,
      'section_id', v_document ->> 'section_id',
      'section_name', v_section_name,
      'version', v_version
    ),
    'captured_at', v_captured_at,
    'checksum', pg_catalog.jsonb_build_object('algorithm', 'SHA-256', 'canonicalization', 'pg-jsonb-text-v1'),
    'payload_sha256', v_payload_sha256
  );
  v_manifest_sha256 := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_manifest::text, 'UTF8'), 'sha256'), 'hex'
  );

  insert into public.document_snapshots (
    id, user_id, source_document_id, source_project_id, source_project_name,
    source_document_title, source_section_name, format, format_version, schema_version,
    status, document_version, payload, payload_sha256, manifest, manifest_sha256,
    captured_at, completed_at
  ) values (
    v_snapshot_id, v_user_id, (v_document ->> 'id')::uuid, (v_document ->> 'project_id')::uuid,
    v_project_name, v_document ->> 'title', v_section_name, 'penulisan-document-snapshot',
    1, 1, 'completed', v_version, v_payload, v_payload_sha256, v_manifest,
    v_manifest_sha256, v_captured_at, v_captured_at
  );

  select pg_catalog.jsonb_build_object(
    'snapshot_id', s.id, 'status', s.status,
    'source_document_id', s.source_document_id, 'source_project_id', s.source_project_id,
    'source_project_name', s.source_project_name, 'source_document_title', s.source_document_title,
    'source_section_name', s.source_section_name, 'document_version', s.document_version,
    'captured_at', s.captured_at, 'payload_sha256', s.payload_sha256, 'manifest_sha256', s.manifest_sha256
  ) into v_result
  from public.document_snapshots s where s.id = v_snapshot_id and s.user_id = v_user_id;
  return v_result;
end;
$function$;

create or replace function public.verify_document_snapshot_v1(p_snapshot_id uuid)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_snapshot public.document_snapshots%rowtype;
  v_payload_hash text;
  v_manifest_hash text;
  v_payload_ok boolean;
  v_manifest_ok boolean;
  v_valid boolean;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication diperlukan untuk mengesahkan snapshot dokumen' using errcode = '28000';
  end if;
  if p_snapshot_id is null then
    raise exception 'snapshot_id tidak boleh null' using errcode = '22004';
  end if;
  select * into v_snapshot from public.document_snapshots s
  where s.id = p_snapshot_id and s.user_id = v_user_id;
  if not found then
    raise exception 'Snapshot dokumen tidak ditemui atau bukan milik pengguna ini' using errcode = 'P0002';
  end if;

  v_payload_hash := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_snapshot.payload::text, 'UTF8'), 'sha256'), 'hex');
  v_manifest_hash := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_snapshot.manifest::text, 'UTF8'), 'sha256'), 'hex');
  v_payload_ok := v_payload_hash = v_snapshot.payload_sha256;
  v_manifest_ok :=
       v_manifest_hash = v_snapshot.manifest_sha256
   and v_snapshot.manifest ->> 'format' = v_snapshot.format
   and v_snapshot.manifest -> 'format_version' = pg_catalog.to_jsonb(v_snapshot.format_version)
   and v_snapshot.manifest -> 'schema_version' = pg_catalog.to_jsonb(v_snapshot.schema_version)
   and v_snapshot.manifest ->> 'snapshot_id' = v_snapshot.id::text
   and v_snapshot.manifest -> 'source_document' ->> 'id' = v_snapshot.source_document_id::text
   and v_snapshot.manifest -> 'source_document' ->> 'project_id' = v_snapshot.source_project_id::text
   and v_snapshot.manifest -> 'source_document' ->> 'title' = v_snapshot.source_document_title
   and v_snapshot.manifest -> 'source_document' ->> 'project_name' = v_snapshot.source_project_name
   and v_snapshot.manifest -> 'source_document' ->> 'section_name' is not distinct from pg_catalog.to_jsonb(v_snapshot.source_section_name) ->> 0
   and v_snapshot.manifest -> 'source_document' -> 'version' = pg_catalog.to_jsonb(v_snapshot.document_version)
   and v_snapshot.manifest -> 'captured_at' = pg_catalog.to_jsonb(v_snapshot.captured_at)
   and v_snapshot.manifest ->> 'payload_sha256' = v_snapshot.payload_sha256
   and v_snapshot.manifest -> 'checksum' ->> 'algorithm' = 'SHA-256'
   and v_snapshot.manifest -> 'checksum' ->> 'canonicalization' = 'pg-jsonb-text-v1';

  v_valid := v_snapshot.status = 'completed' and v_payload_ok and coalesce(v_manifest_ok, false);
  return pg_catalog.jsonb_build_object(
    'valid', coalesce(v_valid, false),
    'status', case when coalesce(v_valid, false) then 'verified' else 'integrity_failed' end,
    'snapshot_id', v_snapshot.id, 'source_document_id', v_snapshot.source_document_id,
    'source_project_id', v_snapshot.source_project_id, 'verified_at', pg_catalog.statement_timestamp(),
    'checks', pg_catalog.jsonb_build_object(
      'payload_sha256', v_payload_ok, 'manifest_sha256', v_manifest_hash = v_snapshot.manifest_sha256,
      'manifest_header_match', coalesce(v_manifest_ok, false)
    ),
    'issues', pg_catalog.jsonb_build_object('payload_hash_mismatch', not v_payload_ok, 'manifest_mismatch', not v_manifest_ok),
    'payload_sha256_expected', v_snapshot.payload_sha256, 'payload_sha256_actual', v_payload_hash,
    'manifest_sha256_expected', v_snapshot.manifest_sha256, 'manifest_sha256_actual', v_manifest_hash
  );
end;
$function$;

create or replace function public.capture_project_snapshot_for_user_v1(p_project_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
begin
  if auth.role() is distinct from 'service_role' or p_user_id is null then
    raise exception 'Akses MCP tidak dibenarkan' using errcode = '42501';
  end if;
  perform pg_catalog.set_config('request.jwt.claim.sub', p_user_id::text, true);
  return public.capture_project_snapshot_v1(p_project_id);
end;
$function$;

create or replace function public.capture_document_snapshot_for_user_v1(p_document_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
begin
  if auth.role() is distinct from 'service_role' or p_user_id is null then
    raise exception 'Akses MCP tidak dibenarkan' using errcode = '42501';
  end if;
  perform pg_catalog.set_config('request.jwt.claim.sub', p_user_id::text, true);
  return public.capture_document_snapshot_v1(p_document_id);
end;
$function$;

create or replace function public.verify_project_snapshot_for_user_v1(p_snapshot_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
begin
  if auth.role() is distinct from 'service_role' or p_user_id is null then
    raise exception 'Akses MCP tidak dibenarkan' using errcode = '42501';
  end if;
  perform pg_catalog.set_config('request.jwt.claim.sub', p_user_id::text, true);
  return public.verify_project_snapshot_v1(p_snapshot_id);
end;
$function$;

create or replace function public.verify_document_snapshot_for_user_v1(p_snapshot_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
begin
  if auth.role() is distinct from 'service_role' or p_user_id is null then
    raise exception 'Akses MCP tidak dibenarkan' using errcode = '42501';
  end if;
  perform pg_catalog.set_config('request.jwt.claim.sub', p_user_id::text, true);
  return public.verify_document_snapshot_v1(p_snapshot_id);
end;
$function$;

revoke all on function public.capture_document_snapshot_v1(uuid) from public, anon, service_role;
grant execute on function public.capture_document_snapshot_v1(uuid) to authenticated;
revoke all on function public.verify_document_snapshot_v1(uuid) from public, anon, service_role;
grant execute on function public.verify_document_snapshot_v1(uuid) to authenticated;

revoke all on function public.capture_project_snapshot_for_user_v1(uuid, uuid) from public, anon, authenticated;
grant execute on function public.capture_project_snapshot_for_user_v1(uuid, uuid) to service_role;
revoke all on function public.capture_document_snapshot_for_user_v1(uuid, uuid) from public, anon, authenticated;
grant execute on function public.capture_document_snapshot_for_user_v1(uuid, uuid) to service_role;
revoke all on function public.verify_project_snapshot_for_user_v1(uuid, uuid) from public, anon, authenticated;
grant execute on function public.verify_project_snapshot_for_user_v1(uuid, uuid) to service_role;
revoke all on function public.verify_document_snapshot_for_user_v1(uuid, uuid) from public, anon, authenticated;
grant execute on function public.verify_document_snapshot_for_user_v1(uuid, uuid) to service_role;
