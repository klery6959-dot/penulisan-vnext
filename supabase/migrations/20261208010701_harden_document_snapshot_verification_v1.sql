-- Harden Document Snapshot v1: bind payload fields to the immutable header as well as checksums.
create or replace function public.verify_document_snapshot_v1(p_snapshot_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_snapshot public.document_snapshots%rowtype;
  v_payload_hash text;
  v_manifest_hash text;
  v_payload_ok boolean;
  v_payload_header_ok boolean;
  v_manifest_ok boolean;
  v_valid boolean;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication diperlukan untuk mengesahkan snapshot dokumen'
      using errcode = '28000';
  end if;
  if p_snapshot_id is null then
    raise exception 'snapshot_id tidak boleh null' using errcode = '22004';
  end if;

  select * into v_snapshot from public.document_snapshots s
  where s.id = p_snapshot_id and s.user_id = v_user_id;
  if not found then
    raise exception 'Snapshot dokumen tidak ditemui atau bukan milik pengguna ini'
      using errcode = 'P0002';
  end if;

  v_payload_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_snapshot.payload::text, 'UTF8'), 'sha256'), 'hex'
  );
  v_manifest_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_snapshot.manifest::text, 'UTF8'), 'sha256'), 'hex'
  );

  v_payload_ok := v_payload_hash = v_snapshot.payload_sha256;
  v_payload_header_ok := coalesce(
       v_snapshot.payload -> 'document' ->> 'id' = v_snapshot.source_document_id::text
   and v_snapshot.payload -> 'document' ->> 'project_id' = v_snapshot.source_project_id::text
   and v_snapshot.payload -> 'document' ->> 'title' = v_snapshot.source_document_title
   and coalesce(v_snapshot.payload -> 'document' ->> 'version', '1') = v_snapshot.document_version::text
   and v_snapshot.payload -> 'project' ->> 'id' = v_snapshot.source_project_id::text
   and v_snapshot.payload -> 'project' ->> 'name' = v_snapshot.source_project_name
   and v_snapshot.payload -> 'section' ->> 'name' is not distinct from v_snapshot.source_section_name,
   false
  );

  v_manifest_ok := coalesce(
       v_manifest_hash = v_snapshot.manifest_sha256
   and v_snapshot.manifest ->> 'format' = v_snapshot.format
   and v_snapshot.manifest -> 'format_version' = pg_catalog.to_jsonb(v_snapshot.format_version)
   and v_snapshot.manifest -> 'schema_version' = pg_catalog.to_jsonb(v_snapshot.schema_version)
   and v_snapshot.manifest ->> 'snapshot_id' = v_snapshot.id::text
   and v_snapshot.manifest -> 'source_document' ->> 'id' = v_snapshot.source_document_id::text
   and v_snapshot.manifest -> 'source_document' ->> 'project_id' = v_snapshot.source_project_id::text
   and v_snapshot.manifest -> 'source_document' ->> 'title' = v_snapshot.source_document_title
   and v_snapshot.manifest -> 'source_document' ->> 'project_name' = v_snapshot.source_project_name
   and v_snapshot.manifest -> 'source_document' ->> 'section_name' is not distinct from v_snapshot.source_section_name
   and v_snapshot.manifest -> 'source_document' -> 'version' = pg_catalog.to_jsonb(v_snapshot.document_version)
   and v_snapshot.manifest -> 'captured_at' = pg_catalog.to_jsonb(v_snapshot.captured_at)
   and v_snapshot.manifest ->> 'payload_sha256' = v_snapshot.payload_sha256
   and v_snapshot.manifest -> 'checksum' ->> 'algorithm' = 'SHA-256'
   and v_snapshot.manifest -> 'checksum' ->> 'canonicalization' = 'pg-jsonb-text-v1',
   false
  );

  v_valid := v_snapshot.status = 'completed' and v_payload_ok and v_payload_header_ok and v_manifest_ok;
  return pg_catalog.jsonb_build_object(
    'valid', coalesce(v_valid, false),
    'status', case when coalesce(v_valid, false) then 'verified' else 'integrity_failed' end,
    'snapshot_id', v_snapshot.id,
    'source_document_id', v_snapshot.source_document_id,
    'source_project_id', v_snapshot.source_project_id,
    'verified_at', pg_catalog.statement_timestamp(),
    'checks', pg_catalog.jsonb_build_object(
      'payload_sha256', v_payload_ok,
      'payload_header_match', v_payload_header_ok,
      'manifest_sha256', v_manifest_hash = v_snapshot.manifest_sha256,
      'manifest_header_match', v_manifest_ok
    ),
    'issues', pg_catalog.jsonb_build_object(
      'payload_hash_mismatch', not v_payload_ok,
      'payload_header_mismatch', not v_payload_header_ok,
      'manifest_mismatch', not v_manifest_ok
    ),
    'payload_sha256_expected', v_snapshot.payload_sha256,
    'payload_sha256_actual', v_payload_hash,
    'manifest_sha256_expected', v_snapshot.manifest_sha256,
    'manifest_sha256_actual', v_manifest_hash
  );
end;
$function$;
