import assert from 'node:assert/strict';
import test from 'node:test';
import { MPDClient } from './mpd-client.js';

test('parseResponse returns every playlist record', () => {
  const client = new MPDClient();

  assert.deepEqual(client.parseResponse(
    'playlist: First.m3u\nLast-Modified: 2024-01-01T00:00:00Z\n' +
    'playlist: Second.m3u\nLast-Modified: 2024-01-02T00:00:00Z\n',
    ['playlist']
  ), [
    { playlist: 'First.m3u', 'last-modified': '2024-01-01T00:00:00Z' },
    { playlist: 'Second.m3u', 'last-modified': '2024-01-02T00:00:00Z' }
  ]);
});

test('concurrent state requests retain status fields and parse queue records', async () => {
  const client = new MPDClient();
  const writes = [];
  client.socket = { write: data => writes.push(data) };
  client.connected = true;
  client.startIdleMode();

  const status = client.status();
  const song = client.currentSong();
  const queue = client.playlist();

  client.handleData(
    'OK\nvolume: 65\nrepeat: 0\nplaylist: 12\nplaylistlength: 2\n' +
    'state: play\nelapsed: 42.500\nduration: 200.000\nOK\n' +
    'file: first.mp3\nTitle: First\nOK\n' +
    'file: first.mp3\nTitle: First\nfile: second.mp3\nTitle: Second\nOK\n'
  );

  assert.deepEqual(await status, {
    volume: '65', repeat: '0', playlist: '12', playlistlength: '2',
    state: 'play', elapsed: '42.500', duration: '200.000'
  });
  assert.deepEqual(await song, { file: 'first.mp3', title: 'First' });
  assert.deepEqual(await queue, [
    { file: 'first.mp3', title: 'First' },
    { file: 'second.mp3', title: 'Second' }
  ]);
  assert.deepEqual(writes, ['idle\n', 'noidle\n', 'status\n', 'currentsong\n', 'playlistinfo\n', 'idle\n']);
});

test('idle notifications still report changes', () => {
  const client = new MPDClient();
  client.socket = { write() {} };
  client.connected = true;
  let changed;
  client.on('changed', subsystem => { changed = subsystem; });

  client.startIdleMode();
  client.handleData('changed: mixer\nOK\n');

  assert.equal(changed, 'mixer');
});

test('browse and saved playlist commands split their own records', async () => {
  const client = new MPDClient();
  client.socket = { write() {} };
  client.connected = true;

  const browse = client.lsinfo();
  const playlists = client.listPlaylists();
  client.handleData(
    'directory: Music\nLast-Modified: today\nplaylist: Mix.m3u\nOK\n' +
    'playlist: First\nLast-Modified: today\nplaylist: Second\nOK\n'
  );

  assert.deepEqual(await browse, [
    { directory: 'Music', 'last-modified': 'today' },
    { playlist: 'Mix.m3u' }
  ]);
  assert.deepEqual(await playlists, [
    { playlist: 'First', 'last-modified': 'today' },
    { playlist: 'Second' }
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

test('savePlaylist creates a playlist or explicitly replaces it', async () => {
  const client = new MPDClient();
  const commands = [];
  client.command = async (...args) => commands.push(args);

  await client.savePlaylist('New mix');
  await client.savePlaylist('Favorites.m3u', true);

  assert.deepEqual(commands, [
    ['save', ['New mix']],
    ['save', ['Favorites.m3u', 'replace']]
  ]);
});

test('playlist names escape backslashes and quotes in MPD commands', async () => {
  const client = new MPDClient();
  const writes = [];
  client.socket = { write: data => writes.push(data) };
  client.connected = true;

  const save = client.savePlaylist('a\\"b');
  client.handleData('OK\n');
  await save;

  assert.equal(writes[0], 'save "a\\\\\\"b"\n');
});

test('MPD errors reject save and restore idle notifications', async () => {
  const client = new MPDClient();
  const writes = [];
  client.socket = { write: data => writes.push(data) };
  client.connected = true;

  const save = client.savePlaylist('Existing');
  client.handleData('ACK [56@0] {save} Playlist already exists\n');

  await assert.rejects(save, /Playlist already exists/);
  assert.deepEqual(writes, ['save "Existing"\n', 'idle\n']);
});
