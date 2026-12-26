import fs from 'node:fs/promises';

const contactEmail = process.env.PUBLIC_EXILE_CONTACT_EMAIL;
if (!contactEmail) throw new Error('PUBLIC_EXILE_CONTACT_EMAIL is required');

/** Kinds of items that players can trade on the currency exchange. */
const EXCHANGE_CLASSES = new Set([
  'StackableCurrency',
  'AtlasCurrency',
  'SoulCore',
  'Omen',
  'Support Skill Gem',
  'UncutSkillGemStackable',
  'UncutReservationGemStackable',
  'UncutSupportGemStackable',
  'IncubatorStackable',
  'MapFragment',
  'VaultKey',
  'PinnacleKeyStackable',
  'Breachstone',
  'Expedition2Logbooks'
]);

async function fetchJson(url: string, headers: Record<string, string> = {}) {
  const response = await fetch(url, { headers: { Accept: 'application/json', ...headers } });
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return response.json();
}

async function writeCache(name: string, content: unknown) {
  const file = new URL(`../src/lib/server/cache/${name}`, import.meta.url);
  await fs.writeFile(file, JSON.stringify(content, null, 2));
  console.log(`Updated ${name}`);
}

async function updateStats() {
  const data = await fetchJson('https://www.pathofexile.com/api/trade2/data/stats', {
    'User-Agent': `OAuth oriath-scales/1.0.0 (contact: ${contactEmail})`
  });
  await writeCache('stats.json', { lastUpdated: new Date().toISOString(), data });
}

/** The currency exchange lists items by game file, so prices need the names that players see. */
async function updateExchangeItems() {
  const items: Record<string, { item_class: string; name: string }> = await fetchJson(
    'https://repoe-fork.github.io/poe2/base_items.json'
  );
  const names = Object.entries(items)
    .filter(([, { item_class, name }]) => EXCHANGE_CLASSES.has(item_class) && name)
    .map(([id, { name }]) => [id, name])
    .sort();
  await writeCache('exchange-items.json', Object.fromEntries(names));
}

await Promise.all([updateStats(), updateExchangeItems()]);
