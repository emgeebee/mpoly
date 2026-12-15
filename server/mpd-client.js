import net from 'net';
import { EventEmitter } from 'events';

export class MPDClient extends EventEmitter {
  constructor() {
    super();
    this.socket = null;
    this.buffer = '';
    this.partialLine = '';
    this.callbacks = [];
    this.isIdle = false;
    this.connected = false;
  }

  connect(host = 'localhost', port = 6600, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      let ready = false;
      this.socket = net.createConnection(port, host);
      this.socket.setTimeout(timeoutMs);

      this.socket.on('connect', () => {
        this.connected = true;
      });

      this.socket.on('timeout', () => {
        if (!ready) {
          this.socket.destroy(new Error(`timed out after ${timeoutMs}ms`));
        }
      });

      this.socket.on('data', (data) => {
        this.handleData(data.toString());
      });

      this.socket.on('error', (err) => {
        this.connected = false;
        reject(err);
      });

      this.socket.on('close', () => {
        this.connected = false;
        this.isIdle = false;
        this.buffer = '';
        this.partialLine = '';
        const pending = this.callbacks;
        this.callbacks = [];
        pending.forEach((callback) => callback(new Error('Connection to MPD closed')));
        if (ready) {
          this.emit('disconnected');
        }
      });

      // Wait for the initial OK message
      const initialCallback = (err, data) => {
        if (err) {
          reject(err);
        } else {
          ready = true;
          this.socket.setTimeout(0);
          this.emit('ready');
          resolve();
          this.startIdleMode();
        }
      };
      this.callbacks.push(initialCallback);
    });
  }

  handleData(data) {
    const lines = (this.partialLine + data).split('\n');
    this.partialLine = lines.pop();

    for (const line of lines) {
      if (line.startsWith('OK')) {
        this.flushBuffer(null);
      } else if (line.startsWith('ACK')) {
        const error = line.substring(4);
        this.flushBuffer(new Error(error));
      } else if (line) {
        this.buffer += line + '\n';
      }
    }
  }

  flushBuffer(error) {
    const callback = this.callbacks.shift();
    if (callback) {
      const result = error ? null : this.buffer;
      this.buffer = '';
      callback(error, result);
    }
  }

  parseResponse(buffer, recordKeys = []) {
    const lines = buffer.trim().split('\n');
    const items = [];
    let currentItem = {};

    for (const line of lines) {
      const colonIndex = line.indexOf(':');
      if (colonIndex === -1) continue;

      const key = line.substring(0, colonIndex).toLowerCase();
      const value = line.substring(colonIndex + 2);

      if (recordKeys.includes(key) && Object.keys(currentItem).length > 0) {
        items.push(currentItem);
        currentItem = {};
      }

      currentItem[key] = value;
    }

    if (Object.keys(currentItem).length > 0) {
      items.push(currentItem);
    }

    // If we have multiple items, return array; otherwise return single object
    return items.length > 1 ? items : (items.length === 1 ? items[0] : currentItem);
  }

  command(cmd, args = []) {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.connected) {
        return reject(new Error('Not connected to MPD'));
      }

      // Exit idle mode if active; MPD answers noidle with OK, which the
      // pending idle callback consumes
      if (this.isIdle) {
        this.isIdle = false;
        this.socket.write('noidle\n');
      }

      let commandStr = cmd;
      if (args.length > 0) {
        const escapedArgs = args.map(arg => `"${String(arg).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
        commandStr += ' ' + escapedArgs.join(' ');
      }
      commandStr += '\n';

      this.callbacks.push((err, data) => {
        if (err) {
          reject(err);
        } else {
          const recordKeys = {
            lsinfo: ['file', 'directory', 'playlist'],
            listplaylists: ['playlist'],
            playlistinfo: ['file']
          }[cmd] || [];
          resolve(this.parseResponse(data, recordKeys));
        }
        // Re-enter idle mode after command completes, including an MPD error.
        if (cmd !== 'idle') {
          this.startIdleMode();
        }
      });

      this.socket.write(commandStr);
    });
  }

  startIdleMode() {
    if (this.isIdle || !this.connected) return;
    
    this.isIdle = true;
    this.callbacks.push((err, data) => {
      this.isIdle = false;
      if (!err && data) {
        // Parse changed subsystem
        const subsystem = this.parseResponse(data).changed || null;
        if (subsystem) {
          this.emit('changed', subsystem);
        }
      }
      // Continue idle loop
      if (this.connected) {
        this.startIdleMode();
      }
    });

    this.socket.write('idle\n');
  }

  // High-level API methods
  async status() {
    return this.command('status');
  }

  async listPlaylists() {
    return this.command('listplaylists');
  }  

  async currentSong() {
    return this.command('currentsong');
  }

  async play(pos) {
    return this.command('play', pos !== undefined ? [pos] : []);
  }

  async pause(state = 1) {
    return this.command('pause', [state]);
  }

  async stop() {
    return this.command('stop');
  }

  async next() {
    return this.command('next');
  }

  async previous() {
    return this.command('previous');
  }

  async playlist() {
    return this.command('playlistinfo');
  }

  async clear() {
    return this.command('clear');
  }

  async add(uri) {
    return this.command('add', [uri]);
  }

  async loadPlaylist(name) {
    return this.command('load', [name]);
  }

  async savePlaylist(name, replace = false) {
    return this.command('save', replace ? [name, 'replace'] : [name]);
  }

  async delete(pos) {
    return this.command('delete', [pos]);
  }

  async move(from, to) {
    return this.command('move', [from, to]);
  }

  async lsinfo(path = '') {
    return this.command('lsinfo', path ? [path] : []);
  }

  async update() {
    return this.command('update');
  }

  async setVolume(vol) {
    return this.command('setvol', [vol]);
  }

  async seek(pos, time) {
    return this.command('seek', [pos, time]);
  }

  async shuffle() {
    return this.command('shuffle');
  }

  async repeat(state) {
    return this.command('repeat', [state ? 1 : 0]);
  }

  async random(state) {
    return this.command('random', [state ? 1 : 0]);
  }

  disconnect() {
    if (this.socket) {
      this.removeAllListeners();
      this.socket.destroy();
      this.socket = null;
    }
  }
}
