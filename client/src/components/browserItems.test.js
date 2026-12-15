import { test } from 'node:test';
import { deepStrictEqual } from 'node:assert';
import { prepareBrowserItems } from './browserItems.js';

test('merges duplicate playlist listings and sorts folders, playlists, then files', () => {
  const browseItems = [
    { file: 'z.mp3', title: 'Zoo' },
    { playlist: 'Mix.m3u' },
    { directory: 'zebra' },
    { playlist: 'Another.m3u' },
    { directory: 'Alpha' },
    { file: 'a.mp3', title: 'apple' }
  ];
  const playlists = [{ playlist: 'mix' }, { playlist: 'Mix' }, { playlist: 'Beats' }];

  deepStrictEqual(prepareBrowserItems(browseItems, playlists), [
    { directory: 'Alpha' },
    { directory: 'zebra' },
    { playlist: 'Another.m3u' },
    { playlist: 'Beats' },
    { playlist: 'mix' },
    { playlist: 'Mix' },
    { file: 'a.mp3', title: 'apple' },
    { file: 'z.mp3', title: 'Zoo' }
  ]);
});

test('matches playlist paths exactly apart from the m3u extension', () => {
  deepStrictEqual(prepareBrowserItems(
    [{ playlist: 'folder/Mix.M3U' }, { playlist: 'other/Mix.m3u' }],
    [{ playlist: 'folder/Mix' }]
  ), [{ playlist: 'folder/Mix' }, { playlist: 'other/Mix.m3u' }]);
});

test('keeps similarly named playlists from the same source', () => {
  deepStrictEqual(prepareBrowserItems(
    [{ playlist: 'Mix' }, { playlist: 'Mix.m3u' }],
    []
  ), [{ playlist: 'Mix' }, { playlist: 'Mix.m3u' }]);
});

test('sorts files by disc and track number before falling back to name', () => {
  deepStrictEqual(prepareBrowserItems([
    { file: 'disc-2-track-1.flac', title: 'A', disc: '2', track: '1' },
    { file: 'track-10.flac', title: 'B', disc: '1', track: '10' },
    { file: 'track-2.flac', title: 'Z', disc: '1', track: '2/10' },
    { file: 'track-2-alt.flac', title: 'A', disc: '1', track: '2' }
  ], []), [
    { file: 'track-2-alt.flac', title: 'A', disc: '1', track: '2' },
    { file: 'track-2.flac', title: 'Z', disc: '1', track: '2/10' },
    { file: 'track-10.flac', title: 'B', disc: '1', track: '10' },
    { file: 'disc-2-track-1.flac', title: 'A', disc: '2', track: '1' }
  ]);
});
