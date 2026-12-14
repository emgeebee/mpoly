import assert from 'node:assert/strict';
import test from 'node:test';
import { MPDClient } from './mpd-client.js';

test('parseResponse returns every playlist record', () => {
  const client = new MPDClient();

  assert.deepEqual(client.parseResponse(
    'playlist: First.m3u\nLast-Modified: 2024-01-01T00:00:00Z\n' +
    'playlist: Second.m3u\nLast-Modified: 2024-01-02T00:00:00Z\n'
  ), [
    { playlist: 'First.m3u', 'last-modified': '2024-01-01T00:00:00Z' },
    { playlist: 'Second.m3u', 'last-modified': '2024-01-02T00:00:00Z' }
  ]);
});

test('loadPlaylist asks MPD to load the playlist into the current queue', async () => {
  const client = new MPDClient();
  let command;
  client.command = async (...args) => {
    command = args;
  };

  await client.loadPlaylist('Favorites.m3u');

  assert.deepEqual(command, ['load', ['Favorites.m3u']]);
});
