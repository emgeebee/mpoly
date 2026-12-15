import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { once } from 'node:events';
import test from 'node:test';

test('playlist API saves, replaces and reports MPD errors', async (t) => {
  const commands = [];
  const mpd = net.createServer(socket => {
    socket.write('OK MPD 0.24.0\n');
    let buffer = '';
    socket.on('data', data => {
      buffer += data;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        commands.push(line);
        if (line === 'idle') continue;
        if (line === 'save "Existing"') {
          socket.write('ACK [56@0] {save} Playlist already exists\n');
        } else {
          socket.write('OK\n');
        }
      }
    });
  });
  mpd.listen(0, '127.0.0.1');
  await once(mpd, 'listening');
  t.after(() => mpd.close());

  const reservation = net.createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));

  const server = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(port), MPD_HOST: '127.0.0.1', MPD_PORT: String(mpd.address().port) },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (server.exitCode === null) {
      const exited = once(server, 'exit');
      server.kill('SIGTERM');
      await exited;
    }
  });

  const base = `http://127.0.0.1:${port}`;
  let connected = false;
  for (let i = 0; i < 100 && !connected; i++) {
    try {
      connected = (await (await fetch(`${base}/api/status`)).json()).connected;
    } catch {
      // Wait for the HTTP server to start.
    }
    if (!connected) await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(connected, true, 'server connected to fake MPD');

  const post = (path, body) => fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  assert.equal((await post('/api/load-playlist', { name: 'Existing' })).status, 200);
  assert.equal((await post('/api/save-playlist', { name: 'New' })).status, 200);
  assert.equal((await post('/api/save-playlist', { name: 'Existing', replace: true })).status, 200);
  const error = await post('/api/save-playlist', { name: 'Existing' });
  assert.equal(error.status, 500);
  assert.match((await error.json()).error, /already exists/);
  assert.equal((await post('/api/save-playlist', { name: 'Bad\nname' })).status, 400);
  assert.equal((await post('/api/save-playlist', { name: 'New', replace: 'true' })).status, 400);
  assert.equal((await post('/api/load-playlist', { name: '' })).status, 400);
  assert.deepEqual(commands.filter(line => /^(load|save)/.test(line)), [
    'load "Existing"', 'save "New"', 'save "Existing" "replace"', 'save "Existing"'
  ]);
});
