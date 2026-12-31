export const draftMigration = `
CREATE TABLE flowminate.drafts (
 tenant text NOT NULL, owner_id text NOT NULL, process_id text NOT NULL,
 base_version integer NOT NULL, revision uuid NOT NULL, flow jsonb NOT NULL,
 PRIMARY KEY (tenant, owner_id, process_id),
 FOREIGN KEY (tenant,base_version) REFERENCES flowminate.versions
);
ALTER TABLE flowminate.drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE flowminate.drafts FORCE ROW LEVEL SECURITY;
CREATE POLICY own_drafts ON flowminate.drafts
 USING (tenant=current_setting('flowminate.tenant',true) AND owner_id=current_setting('flowminate.user',true))
 WITH CHECK (tenant=current_setting('flowminate.tenant',true) AND owner_id=current_setting('flowminate.user',true));`
