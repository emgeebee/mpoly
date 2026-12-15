import React, { useState } from 'react';
import './Playlist.css';

function Playlist({ playlist, status, api, connected, loadedPlaylist }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const currentSongPos = parseInt(status?.song || -1);

  const handleSave = async (playlistName, replace) => {
    if (replace && !window.confirm(`Replace "${playlistName}" with the entire current queue?`)) return;
    setSaving(true);
    setSaveError('');
    try {
      await api.savePlaylist(playlistName, replace);
      if (!replace) setName('');
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePlay = (index) => {
    api.play(index);
  };

  const handleDelete = (index) => {
    if (confirm('Remove this track from playlist?')) {
      api.delete(index);
    }
  };

  const handleMoveUp = (index) => {
    if (index > 0) {
      api.move(index, index - 1);
    }
  };

  const handleMoveDown = (index) => {
    if (index < playlist.length - 1) {
      api.move(index, index + 1);
    }
  };

  return (
    <div className="playlist-panel">
      <div className="playlist-header">
        <h2>Playlist ({playlist.length})</h2>
        <button onClick={api.clear} className="btn-clear">
          Clear All
        </button>
      </div>
      <form className="playlist-save" onSubmit={(event) => {
        event.preventDefault();
        handleSave(name.trim(), false);
      }}>
        <label htmlFor="playlist-name">Save queue as</label>
        <input id="playlist-name" value={name} onChange={event => setName(event.target.value)}
          placeholder="Playlist name" disabled={!connected || saving} />
        <button type="submit" disabled={!connected || saving || !name.trim()}>Save new</button>
        {loadedPlaylist && (
          <button type="button" disabled={!connected || saving}
            onClick={() => handleSave(loadedPlaylist, true)}>Update loaded</button>
        )}
      </form>
      {loadedPlaylist && <div className="playlist-loaded">Loaded: {loadedPlaylist} (loading adds to the queue)</div>}
      {saveError && <div className="playlist-save-error" role="alert">{saveError}</div>}
      
      <div className="playlist-items">
        {playlist.length === 0 ? (
          <div className="empty-playlist">Playlist is empty</div>
        ) : (
          playlist.map((track, index) => (
            <div 
              key={index}
              className={`playlist-item ${index === currentSongPos ? 'active' : ''}`}
            >
              <div className="playlist-item-controls">
                <button 
                  onClick={() => handleMoveUp(index)}
                  disabled={index === 0}
                  className="btn-move"
                  title="Move up"
                >
                  ▲
                </button>
                <button 
                  onClick={() => handleMoveDown(index)}
                  disabled={index === playlist.length - 1}
                  className="btn-move"
                  title="Move down"
                >
                  ▼
                </button>
              </div>
              <div className="playlist-item-info" onClick={() => handlePlay(index)}>
                <div className="playlist-item-title">
                  {track.title || track.file}
                </div>
                <div className="playlist-item-meta">
                  {track.artist && <span>{track.artist}</span>}
                  {track.album && <span> - {track.album}</span>}
                </div>
              </div>
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(index);
                }}
                className="btn-delete"
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default Playlist;
