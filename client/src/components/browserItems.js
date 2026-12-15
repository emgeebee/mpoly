export function getItemName(item) {
  return item.directory ? item.directory.split('/').pop() : item.playlist ||
    item.title || item.file?.split('/').pop() || 'Unknown';
}

export function prepareBrowserItems(browseItems, playlists) {
  const playlistNames = new Set(playlists.map(item => item.playlist.replace(/\.m3u$/i, '')));
  const items = browseItems.filter(item =>
    !item.playlist || !playlistNames.has(item.playlist.replace(/\.m3u$/i, ''))
  );
  const rank = item => item.directory ? 0 : item.playlist ? 1 : 2;

  return [...items, ...playlists].sort((a, b) =>
    rank(a) - rank(b) || getItemName(a).localeCompare(getItemName(b), undefined, { sensitivity: 'base' })
  );
}
