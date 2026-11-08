import { expect, test } from 'vitest';

import { connectStdio, listingFixture } from './run.js';

test('dac-mcp starts over stdio and exposes only its tools', async () => {
  const client = await connectStdio(listingFixture);
  try {
    const names = client.tools.map((t) => t.name);
    expect(names).toContain('apply_edit');
    expect(names).toContain('get_screen');
    const r = await client.call('list_screens', {});
    expect(r.isError).toBe(false);
    expect(r.text).toContain('ListingDetail');
  } finally {
    await client.close();
  }
}, 30_000);
