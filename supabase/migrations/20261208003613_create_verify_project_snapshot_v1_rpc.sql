CREATE OR REPLACE FUNCTION public.verify_project_snapshot_v1(p_snapshot_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_snapshot public.project_snapshots%ROWTYPE;
  v_item_count bigint := 0;
  v_project_items bigint := 0;
  v_section_count bigint := 0;
  v_document_count bigint := 0;
  v_bad_payload_hashes bigint := 0;
  v_bad_ordinals bigint := 0;
  v_bad_relationships bigint := 0;
  v_manifest_items jsonb := '[]'::jsonb;
  v_manifest_hash text;
  v_manifest_items_match boolean := false;
  v_manifest_header_match boolean := false;
  v_counts_match boolean := false;
  v_valid boolean := false;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication diperlukan untuk mengesahkan snapshot'
      USING errcode = '28000';
  END IF;

  IF p_snapshot_id IS NULL THEN
    RAISE EXCEPTION 'snapshot_id tidak boleh null'
      USING errcode = '22004';
  END IF;

  SELECT *
    INTO v_snapshot
  FROM public.project_snapshots s
  WHERE s.id = p_snapshot_id
    AND s.user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Snapshot tidak ditemui atau bukan milik pengguna ini'
      USING errcode = 'P0002';
  END IF;

  IF v_snapshot.status <> 'completed' THEN
    RETURN pg_catalog.jsonb_build_object(
      'valid', false,
      'status', v_snapshot.status,
      'snapshot_id', v_snapshot.id,
      'reason', 'Snapshot belum berada dalam status completed; tiada checksum disahkan.'
    );
  END IF;

  SELECT
    count(*),
    count(*) FILTER (WHERE i.item_type = 'project'),
    count(*) FILTER (WHERE i.item_type = 'section'),
    count(*) FILTER (WHERE i.item_type = 'document'),
    count(*) FILTER (
      WHERE i.payload_sha256 IS DISTINCT FROM pg_catalog.encode(
        extensions.digest(
          pg_catalog.convert_to(i.payload::text, 'UTF8'),
          'sha256'
        ),
        'hex'
      )
    )
  INTO
    v_item_count,
    v_project_items,
    v_section_count,
    v_document_count,
    v_bad_payload_hashes
  FROM public.project_snapshot_items i
  WHERE i.snapshot_id = v_snapshot.id
    AND i.user_id = v_user_id;

  SELECT count(*)
  INTO v_bad_ordinals
  FROM (
    SELECT i.item_type
    FROM public.project_snapshot_items i
    WHERE i.snapshot_id = v_snapshot.id
      AND i.user_id = v_user_id
    GROUP BY i.item_type
    HAVING min(i.ordinal) <> 0
        OR max(i.ordinal) <> count(*) - 1
  ) ordinal_issues;

  SELECT count(*)
  INTO v_bad_relationships
  FROM public.project_snapshot_items i
  WHERE i.snapshot_id = v_snapshot.id
    AND i.user_id = v_user_id
    AND (
      (i.item_type = 'project'
        AND (i.source_id <> v_snapshot.source_project_id
          OR i.parent_source_id IS NOT NULL
          OR i.payload ->> 'id' IS DISTINCT FROM i.source_id::text))
      OR
      (i.item_type = 'section'
        AND (i.parent_source_id IS DISTINCT FROM v_snapshot.source_project_id
          OR i.payload ->> 'id' IS DISTINCT FROM i.source_id::text))
      OR
      (i.item_type = 'document'
        AND (i.payload ->> 'id' IS DISTINCT FROM i.source_id::text
          OR (i.parent_source_id IS NOT NULL AND NOT EXISTS (
            SELECT 1
            FROM public.project_snapshot_items parent
            WHERE parent.snapshot_id = i.snapshot_id
              AND parent.user_id = i.user_id
              AND parent.item_type = 'section'
              AND parent.source_id = i.parent_source_id
          ))))
    );

  SELECT coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'item_type', i.item_type,
        'source_id', i.source_id,
        'parent_source_id', i.parent_source_id,
        'ordinal', i.ordinal,
        'payload_sha256', i.payload_sha256
      )
      ORDER BY
        CASE i.item_type WHEN 'project' THEN 0 WHEN 'section' THEN 1 ELSE 2 END,
        i.ordinal
    ),
    '[]'::jsonb
  )
  INTO v_manifest_items
  FROM public.project_snapshot_items i
  WHERE i.snapshot_id = v_snapshot.id
    AND i.user_id = v_user_id;

  v_manifest_hash := pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(v_snapshot.manifest::text, 'UTF8'),
      'sha256'
    ),
    'hex'
  );

  v_manifest_items_match :=
    v_snapshot.manifest -> 'items' = v_manifest_items;

  v_manifest_header_match :=
       v_snapshot.manifest ->> 'format' = v_snapshot.format
   AND v_snapshot.manifest -> 'format_version' = pg_catalog.to_jsonb(v_snapshot.format_version)
   AND v_snapshot.manifest -> 'schema_version' = pg_catalog.to_jsonb(v_snapshot.schema_version)
   AND v_snapshot.manifest ->> 'snapshot_id' = v_snapshot.id::text
   AND v_snapshot.manifest -> 'source_project' ->> 'id' = v_snapshot.source_project_id::text
   AND v_snapshot.manifest -> 'source_project' ->> 'name' = v_snapshot.source_project_name
   AND v_snapshot.manifest -> 'source_project' -> 'version' = pg_catalog.to_jsonb(v_snapshot.project_version)
   AND v_snapshot.manifest -> 'counts' -> 'projects' = pg_catalog.to_jsonb(v_snapshot.project_count)
   AND v_snapshot.manifest -> 'counts' -> 'sections' = pg_catalog.to_jsonb(v_snapshot.section_count)
   AND v_snapshot.manifest -> 'counts' -> 'documents' = pg_catalog.to_jsonb(v_snapshot.document_count)
   AND v_snapshot.manifest -> 'counts' -> 'items' = pg_catalog.to_jsonb(v_item_count)
   AND v_snapshot.manifest -> 'checksum' ->> 'algorithm' = 'SHA-256'
   AND v_snapshot.manifest -> 'checksum' ->> 'canonicalization' = 'pg-jsonb-text-v1';

  v_counts_match :=
       v_snapshot.project_count = v_project_items
   AND v_snapshot.section_count = v_section_count
   AND v_snapshot.document_count = v_document_count
   AND v_snapshot.project_count = 1
   AND v_item_count = v_project_items + v_section_count + v_document_count;

  v_valid :=
       v_bad_payload_hashes = 0
   AND v_bad_ordinals = 0
   AND v_bad_relationships = 0
   AND v_manifest_items_match
   AND v_manifest_header_match
   AND v_counts_match
   AND v_manifest_hash = v_snapshot.manifest_sha256;

  RETURN pg_catalog.jsonb_build_object(
    'valid', v_valid,
    'status', CASE WHEN v_valid THEN 'verified' ELSE 'integrity_failed' END,
    'snapshot_id', v_snapshot.id,
    'source_project_id', v_snapshot.source_project_id,
    'verified_at', pg_catalog.statement_timestamp(),
    'counts', pg_catalog.jsonb_build_object(
      'items', v_item_count,
      'projects', v_project_items,
      'sections', v_section_count,
      'documents', v_document_count
    ),
    'checks', pg_catalog.jsonb_build_object(
      'payload_sha256', v_bad_payload_hashes = 0,
      'manifest_sha256', v_manifest_hash = v_snapshot.manifest_sha256,
      'manifest_items_match', v_manifest_items_match,
      'manifest_header_match', v_manifest_header_match,
      'counts_match', v_counts_match,
      'ordinals_contiguous', v_bad_ordinals = 0,
      'relationships_valid', v_bad_relationships = 0
    ),
    'issues', pg_catalog.jsonb_build_object(
      'payload_hash_mismatches', v_bad_payload_hashes,
      'ordinal_groups_with_gaps', v_bad_ordinals,
      'invalid_relationships', v_bad_relationships
    ),
    'manifest_sha256_expected', v_snapshot.manifest_sha256,
    'manifest_sha256_actual', v_manifest_hash
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.verify_project_snapshot_v1(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.verify_project_snapshot_v1(uuid) TO authenticated;

COMMENT ON FUNCTION public.verify_project_snapshot_v1(uuid) IS
'Read-only integrity verification for an owned completed Project Snapshot. Recomputes item and manifest SHA-256 digests and validates counts, manifest entries, ordinal continuity, and item relationships.';