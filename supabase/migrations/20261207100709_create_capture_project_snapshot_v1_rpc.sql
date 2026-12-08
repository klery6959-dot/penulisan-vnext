create or replace function public.capture_project_snapshot_v1(p_project_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_project jsonb;
  v_sections jsonb;
  v_documents jsonb;
  v_snapshot_id uuid;
  v_captured_at timestamptz;
  v_item jsonb;
  v_ordinal bigint;
  v_payload_sha256 text;
  v_manifest_items jsonb := '[]'::jsonb;
  v_manifest jsonb;
  v_manifest_sha256 text;
  v_section_count integer := 0;
  v_document_count integer := 0;
  v_result jsonb;
  v_updated integer;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentication diperlukan untuk mengambil snapshot'
      using errcode = '28000';
  end if;

  if p_project_id is null then
    raise exception 'project_id tidak boleh null'
      using errcode = '22004';
  end if;

  v_captured_at := statement_timestamp();

  -- One MVCC statement snapshot captures the project and all its children.
  select
    pg_catalog.to_jsonb(p),
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.to_jsonb(s)
          order by s.position nulls last, s.created_at, s.id
        )
        from public.sections s
        where s.project_id = p.id
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.to_jsonb(d)
          order by
            s.position nulls first,
            s.id nulls first,
            d.position nulls last,
            d.created_at,
            d.id
        )
        from public.documents d
        left join public.sections s on s.id = d.section_id
        where d.project_id = p.id
      ),
      '[]'::jsonb
    )
  into v_project, v_sections, v_documents
  from public.projects p
  where p.id = p_project_id
    and p.user_id = v_user_id;

  if v_project is null then
    raise exception 'Projek tidak ditemui atau bukan milik pengguna ini'
      using errcode = 'P0002';
  end if;

  v_snapshot_id := pg_catalog.gen_random_uuid();

  insert into public.project_snapshots (
    id, user_id, source_project_id, source_project_name,
    format, format_version, schema_version, status,
    project_version, project_count, section_count,
    document_count, captured_at
  )
  values (
    v_snapshot_id, v_user_id, p_project_id, v_project ->> 'name',
    'penulisan-project-snapshot', 1, 1, 'building',
    coalesce((v_project ->> 'version')::integer, 1),
    1, 0, 0, v_captured_at
  );

  -- Project item.
  v_payload_sha256 := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_project::text, 'UTF8'), 'sha256'),
    'hex'
  );

  insert into public.project_snapshot_items (
    snapshot_id, user_id, item_type, source_id,
    parent_source_id, ordinal, payload, payload_sha256
  )
  values (v_snapshot_id, v_user_id, 'project', p_project_id, null, 0, v_project, v_payload_sha256);

  v_manifest_items := v_manifest_items || pg_catalog.jsonb_build_array(
    pg_catalog.jsonb_build_object(
      'item_type', 'project', 'source_id', p_project_id,
      'parent_source_id', null, 'ordinal', 0,
      'payload_sha256', v_payload_sha256
    )
  );

  -- Sections preserve source UUID and persisted position.
  for v_item, v_ordinal in
    select e.value, e.ordinality
    from pg_catalog.jsonb_array_elements(v_sections)
      with ordinality as e(value, ordinality)
  loop
    v_payload_sha256 := pg_catalog.encode(
      extensions.digest(pg_catalog.convert_to(v_item::text, 'UTF8'), 'sha256'),
      'hex'
    );

    insert into public.project_snapshot_items (
      snapshot_id, user_id, item_type, source_id,
      parent_source_id, ordinal, payload, payload_sha256
    )
    values (
      v_snapshot_id, v_user_id, 'section', (v_item ->> 'id')::uuid,
      p_project_id, (v_ordinal - 1)::integer, v_item, v_payload_sha256
    );

    v_manifest_items := v_manifest_items || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'item_type', 'section', 'source_id', v_item ->> 'id',
        'parent_source_id', p_project_id, 'ordinal', (v_ordinal - 1)::integer,
        'payload_sha256', v_payload_sha256
      )
    );
    v_section_count := v_section_count + 1;
  end loop;

  -- Documents preserve content, project/section UUIDs and persisted position.
  for v_item, v_ordinal in
    select e.value, e.ordinality
    from pg_catalog.jsonb_array_elements(v_documents)
      with ordinality as e(value, ordinality)
  loop
    v_payload_sha256 := pg_catalog.encode(
      extensions.digest(pg_catalog.convert_to(v_item::text, 'UTF8'), 'sha256'),
      'hex'
    );

    insert into public.project_snapshot_items (
      snapshot_id, user_id, item_type, source_id,
      parent_source_id, ordinal, payload, payload_sha256
    )
    values (
      v_snapshot_id, v_user_id, 'document', (v_item ->> 'id')::uuid,
      nullif(v_item ->> 'section_id', '')::uuid,
      (v_ordinal - 1)::integer, v_item, v_payload_sha256
    );

    v_manifest_items := v_manifest_items || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'item_type', 'document', 'source_id', v_item ->> 'id',
        'parent_source_id', v_item ->> 'section_id',
        'ordinal', (v_ordinal - 1)::integer,
        'payload_sha256', v_payload_sha256
      )
    );
    v_document_count := v_document_count + 1;
  end loop;

  v_manifest := pg_catalog.jsonb_build_object(
    'format', 'penulisan-project-snapshot',
    'format_version', 1,
    'schema_version', 1,
    'snapshot_id', v_snapshot_id,
    'source_project', pg_catalog.jsonb_build_object(
      'id', p_project_id,
      'name', v_project ->> 'name',
      'version', coalesce((v_project ->> 'version')::integer, 1)
    ),
    'captured_at', v_captured_at,
    'counts', pg_catalog.jsonb_build_object(
      'projects', 1,
      'sections', v_section_count,
      'documents', v_document_count,
      'items', 1 + v_section_count + v_document_count
    ),
    'checksum', pg_catalog.jsonb_build_object(
      'algorithm', 'SHA-256',
      'canonicalization', 'pg-jsonb-text-v1'
    ),
    'items', v_manifest_items
  );

  v_manifest_sha256 := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_manifest::text, 'UTF8'), 'sha256'),
    'hex'
  );

  update public.project_snapshots
  set
    manifest = v_manifest,
    manifest_sha256 = v_manifest_sha256,
    project_count = 1,
    section_count = v_section_count,
    document_count = v_document_count,
    status = 'completed',
    error = null
  where id = v_snapshot_id
    and user_id = v_user_id
    and status = 'building';

  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'Gagal melengkapkan header snapshot';
  end if;

  select pg_catalog.jsonb_build_object(
    'snapshot_id', s.id,
    'status', s.status,
    'source_project_id', s.source_project_id,
    'source_project_name', s.source_project_name,
    'captured_at', s.captured_at,
    'completed_at', s.completed_at,
    'counts', pg_catalog.jsonb_build_object(
      'projects', s.project_count,
      'sections', s.section_count,
      'documents', s.document_count,
      'items', s.project_count + s.section_count + s.document_count
    ),
    'manifest_sha256', s.manifest_sha256
  )
  into v_result
  from public.project_snapshots s
  where s.id = v_snapshot_id
    and s.user_id = v_user_id;

  return v_result;
end;
$function$;

revoke all on function public.capture_project_snapshot_v1(uuid) from public;
revoke all on function public.capture_project_snapshot_v1(uuid) from anon;
grant execute on function public.capture_project_snapshot_v1(uuid) to authenticated;
