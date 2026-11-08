import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { expect, test, vi } from 'vitest';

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

test('closes the spawned server when listing tools fails', async () => {
  const list = vi
    .spyOn(Client.prototype, 'listTools')
    .mockRejectedValue(new Error('list failed'));
  const close = vi.spyOn(Client.prototype, 'close');
  try {
    await expect(connectStdio(listingFixture)).rejects.toThrow('list failed');
    expect(close).toHaveBeenCalledTimes(1);
  } finally {
    list.mockRestore();
    close.mockRestore();
  }
}, 30_000);
