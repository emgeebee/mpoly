export function getItemName(item) {
  return item.directory ? item.directory.split('/').pop() : item.playlist ||
    item.title || item.file?.split('/').pop() || 'Unknown';
}

function getTagNumber(value) {
  const match = /^\s*(\d+)/.exec(value || '');
  return match ? Number(match[1]) : null;
}

function compareFiles(a, b) {
  const discA = getTagNumber(a.disc) ?? 1;
  const discB = getTagNumber(b.disc) ?? 1;
  const trackA = getTagNumber(a.track) ?? Number.POSITIVE_INFINITY;
  const trackB = getTagNumber(b.track) ?? Number.POSITIVE_INFINITY;

  return discA - discB || trackA - trackB ||
    getItemName(a).localeCompare(getItemName(b), undefined, { sensitivity: 'base' });
}

export function prepareBrowserItems(browseItems, playlists) {
  const playlistNames = new Set(playlists.map(item => item.playlist.replace(/\.m3u$/i, '')));
  const items = browseItems.filter(item =>
    !item.playlist || !playlistNames.has(item.playlist.replace(/\.m3u$/i, ''))
  );
  const rank = item => item.directory ? 0 : item.playlist ? 1 : 2;

  return [...items, ...playlists].sort((a, b) => {
    const rankDifference = rank(a) - rank(b);
    if (rankDifference) return rankDifference;
    return rank(a) === 2 ? compareFiles(a, b) :
      getItemName(a).localeCompare(getItemName(b), undefined, { sensitivity: 'base' });
  });
}
