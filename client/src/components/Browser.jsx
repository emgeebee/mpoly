import React, { useState, useEffect } from 'react';
import './Browser.css';

function Browser({ api, connected }) {
  const [currentPath, setCurrentPath] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadPath = async (path) => {
    setLoading(true);
    try {
      if (path === 'playlists') {
        const data = await api.fetchPlaylists();
        setItems(data.playlists || []);
      } else {
        const [browseData, playlistData] = await Promise.all([
          api.browse(path),
          path ? Promise.resolve({ playlists: [] }) : api.fetchPlaylists()
        ]);
        setItems([...(browseData.items || []), ...(playlistData.playlists || [])]);
      }
    } catch (error) {
      console.error('Error browsing:', error);
    } finally {
      setLoading(false);
    }
  };


  const handleAddFolder = (directory) => {
    if (window.confirm(`Add all tracks from "${directory.split('/').pop()}" to playlist?`)) {
      api.add(directory);
    }
  };

  const goUp = () => {
    const parts = currentPath.split('/').filter(Boolean);
    parts.pop();
    setCurrentPath(parts.join('/'));
  };

  const goHome = () => {
    setCurrentPath('');
  };


const handleItemClick = (item) => {
  if (item.directory) {
    setCurrentPath(item.directory);
  } else if (item.file) {
    api.add(item.file);
  } else if (item.playlist) {
    api.loadPlaylist(item.playlist);
  }
};

useEffect(() => {
  if (connected) {
    loadPath(currentPath);
  } else {
    setItems([]);
  }
}, [currentPath, connected]);

  return (
    <div className="browser">
      <div className="browser-header">
        <h2>Browse Library</h2>
        <div className="browser-nav">
          <button onClick={goHome} disabled={!currentPath}>
            🏠 Home
          </button>
          <button onClick={goUp} disabled={!currentPath}>
            ⬆ Up
          </button>
          <button onClick={api.update}>
            🔄 Update Library
          </button>
        </div>
      </div>

      <div className="browser-path">
        {currentPath || '/'}
      </div>

      <div className="browser-items">
        {!connected ? (
          <div className="empty">Library unavailable while MPD is offline</div>
        ) : loading ? (
          <div className="loading">Loading...</div>
        ) : items.length === 0 ? (
          <div className="empty">No items found</div>
        ) : (
          items.map((item, index) => (
            <div 
              key={index}
              className={`browser-item ${item.playlist ? 'playlist' : item.directory ? 'directory' : 'file'}`}
            >
              <div className="item-content" onClick={() => handleItemClick(item)}>
                <span className="item-icon">
                  {item.directory ? '📁' : item.playlist ? '📃' : '🎵'}
                </span>
                <span className="item-name">
                  {item.directory ? item.directory.split('/').pop() : item.playlist ||
                   item.title || item.file?.split('/').pop() || 'Unknown'}
                </span>
              </div>
              {item.directory && (
                <button 
                  className="btn-add-folder"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddFolder(item.directory);
                  }}
                  title="Add entire folder to playlist"
                >
                  +
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default Browser;
