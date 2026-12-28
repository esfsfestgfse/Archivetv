// Run inside the isolated staging directory assembled by the canary workflow.
import { readFileSync, writeFileSync } from 'node:fs';
for (const dir of ['baseline', 'candidate']) {
  const file = dir + '/realsignal_api_v2_worker.js';
  const src = readFileSync(file, 'utf8');
  const entry = 'async function handlePreparedIaStart(request, env, ctx, id, body) {';
  if (src.split(entry).length !== 2) throw Error('Prepared opening entry point changed');
  writeFileSync(file, src.replace(entry, entry + '\n  const caches = env.testCache;')
    + '\nexport { handlePreparedIaStart, shallowCatalogRefreshCache };\n');
}
const { compatibility_date, compatibility_flags, d1_databases } = JSON.parse(readFileSync('wrangler.api.jsonc'));
const {database_name, database_id} = d1_databases.find(d => d.binding === 'realsignal_catalog');
writeFileSync('preview.json', JSON.stringify({
  name: 'rs-ia-78-preview', main: 'probe.mjs', compatibility_date, compatibility_flags,
  workers_dev: false, preview_urls: false,
  d1_databases: [{ binding: 'CATALOG', database_name, database_id, preview_database_id: database_id }],
}));
