export const studioMigration = `
ALTER TABLE flowminate.versions ADD COLUMN process_id text NOT NULL DEFAULT 'main';
CREATE INDEX versions_by_process ON flowminate.versions (tenant,process_id,version DESC);
ALTER TABLE flowminate.runs DROP CONSTRAINT runs_status_check,
  ADD CONSTRAINT runs_status_check CHECK(status IN ('pending','created','rejected','completed'));
CREATE TABLE flowminate.processes(
  tenant text NOT NULL, id text NOT NULL, archived boolean NOT NULL DEFAULT false,
  PRIMARY KEY(tenant,id)
);
CREATE TABLE flowminate.deliveries(
  tenant text NOT NULL,run_id uuid NOT NULL,node_id text NOT NULL,action text NOT NULL,
  state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','processing','delivered','simulated','failed')),
  data jsonb NOT NULL, config jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant,run_id,node_id), FOREIGN KEY(tenant,run_id) REFERENCES flowminate.runs
);
CREATE INDEX pending_deliveries ON flowminate.deliveries (tenant,created_at) WHERE state='queued';
${['processes', 'deliveries']
  .map(
    (table) => `
ALTER TABLE flowminate.${table} ENABLE ROW LEVEL SECURITY;
ALTER TABLE flowminate.${table} FORCE ROW LEVEL SECURITY;
CREATE POLICY by_tenant ON flowminate.${table}
  USING (tenant=current_setting('flowminate.tenant',true))
  WITH CHECK (tenant=current_setting('flowminate.tenant',true));`,
  )
  .join('\n')}`
