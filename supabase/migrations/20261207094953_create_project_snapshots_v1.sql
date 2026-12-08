-- Project Snapshot v1: additive schema only.
create table public.project_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source_project_id uuid not null,
  source_project_name text not null,
  format text not null default 'penulisan-project-snapshot',
  format_version integer not null default 1,
  schema_version integer not null default 1,
  status text not null default 'building',
  manifest jsonb not null default '{}'::jsonb,
  manifest_sha256 text,
  project_version integer not null default 1,
  project_count integer not null default 1,
  section_count integer not null default 0,
  document_count integer not null default 0,
  captured_at timestamptz,
  completed_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  constraint project_snapshots_id_user_id_key unique (id, user_id),
  constraint project_snapshots_format_check check (format = 'penulisan-project-snapshot'),
  constraint project_snapshots_format_version_check check (format_version >= 1),
  constraint project_snapshots_schema_version_check check (schema_version >= 1),
  constraint project_snapshots_status_check check (status in ('building', 'completed', 'failed')),
  constraint project_snapshots_manifest_object_check check (jsonb_typeof(manifest) = 'object'),
  constraint project_snapshots_manifest_sha256_check check (manifest_sha256 is null or manifest_sha256 ~ '^[0-9a-f]{64}$'),
  constraint project_snapshots_project_version_check check (project_version >= 1),
  constraint project_snapshots_counts_check check (project_count = 1 and section_count >= 0 and document_count >= 0),
  constraint project_snapshots_completed_integrity_check check (
    status <> 'completed'
    or (manifest_sha256 is not null and captured_at is not null and completed_at is not null and error is null)
  )
);

create table public.project_snapshot_items (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_type text not null,
  source_id uuid not null,
  parent_source_id uuid,
  ordinal integer not null,
  payload jsonb not null,
  payload_sha256 text not null,
  created_at timestamptz not null default now(),
  constraint project_snapshot_items_snapshot_owner_fkey
    foreign key (snapshot_id, user_id) references public.project_snapshots(id, user_id) on delete cascade,
  constraint project_snapshot_items_type_check check (item_type in ('project', 'section', 'document')),
  constraint project_snapshot_items_project_parent_check check (item_type <> 'project' or parent_source_id is null),
  constraint project_snapshot_items_ordinal_check check (ordinal >= 0),
  constraint project_snapshot_items_payload_object_check check (jsonb_typeof(payload) = 'object'),
  constraint project_snapshot_items_sha256_check check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  constraint project_snapshot_items_source_unique unique (snapshot_id, item_type, source_id),
  constraint project_snapshot_items_ordinal_unique unique (snapshot_id, item_type, ordinal)
);

create index project_snapshots_user_created_idx on public.project_snapshots (user_id, created_at desc);
create index project_snapshots_source_project_idx on public.project_snapshots (user_id, source_project_id, created_at desc);
create index project_snapshot_items_user_snapshot_idx on public.project_snapshot_items (user_id, snapshot_id);

alter table public.project_snapshots enable row level security;
alter table public.project_snapshot_items enable row level security;

create policy project_snapshots_select_own on public.project_snapshots
  for select to authenticated using ((select auth.uid()) = user_id);

create policy project_snapshots_insert_own_project on public.project_snapshots
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.projects p where p.id = source_project_id and p.user_id = (select auth.uid()))
  );

create policy project_snapshots_update_own_building on public.project_snapshots
  for update to authenticated
  using ((select auth.uid()) = user_id and status = 'building')
  with check ((select auth.uid()) = user_id and status in ('building', 'completed', 'failed'));

create policy project_snapshots_delete_own on public.project_snapshots
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy project_snapshot_items_select_own on public.project_snapshot_items
  for select to authenticated using ((select auth.uid()) = user_id);

create policy project_snapshot_items_insert_own_building on public.project_snapshot_items
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.project_snapshots s
      where s.id = snapshot_id and s.user_id = (select auth.uid()) and s.status = 'building'
    )
  );

create or replace function public.project_snapshots_guard_update()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if old.status <> 'building' then
    raise exception 'Snapshot yang bukan building tidak boleh diubah';
  end if;
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.source_project_id is distinct from old.source_project_id
     or new.source_project_name is distinct from old.source_project_name
     or new.format is distinct from old.format
     or new.format_version is distinct from old.format_version
     or new.schema_version is distinct from old.schema_version
     or new.project_version is distinct from old.project_version
     or new.created_at is distinct from old.created_at then
    raise exception 'Medan identiti snapshot tidak boleh diubah';
  end if;
  if new.status = 'completed' then
    new.completed_at := coalesce(new.completed_at, now());
    if new.manifest_sha256 is null or new.captured_at is null then
      raise exception 'Snapshot completed memerlukan manifest_sha256 dan captured_at';
    end if;
    new.error := null;
  elsif new.status = 'failed' then
    new.completed_at := null;
    if new.error is null or length(btrim(new.error)) = 0 then
      raise exception 'Snapshot failed memerlukan sebab kegagalan';
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$function$;

create trigger project_snapshots_guard_update_trigger
before update on public.project_snapshots
for each row execute function public.project_snapshots_guard_update();

comment on table public.project_snapshots is
  'Project Snapshot v1 headers; source_project_id intentionally has no FK so snapshots survive source-project deletion.';
comment on table public.project_snapshot_items is
  'Project Snapshot v1 item payloads; authenticated clients may insert only while parent snapshot is building.';
comment on column public.project_snapshots.manifest_sha256 is
  'Lowercase hexadecimal SHA-256 digest of canonical manifest bytes.';
comment on column public.project_snapshot_items.payload_sha256 is
  'Lowercase hexadecimal SHA-256 digest of canonical payload bytes; canonicalization contract is pg-jsonb-text-v1.';

revoke all on public.project_snapshots from anon;
revoke all on public.project_snapshot_items from anon;
grant select, insert, update, delete on public.project_snapshots to authenticated;
grant select, insert on public.project_snapshot_items to authenticated;
grant all on public.project_snapshots to service_role;
grant all on public.project_snapshot_items to service_role;
