// Normaliza apenas a pesquisa, sem alterar os nomes salvos no repertório.
export function normalizeSongText(value = '') {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesSong(song, query) {
  const words = normalizeSongText(query).split(' ').filter(Boolean);
  const text = normalizeSongText([song.title, song.artist, song.rhythm].join(' '));
  return words.every((word) => text.includes(word));
}

export function findExistingSong(songs, title, artist) {
  const songTitle = normalizeSongText(title);
  const songArtist = normalizeSongText(artist);
  if (!songTitle || !songArtist) return null;

  return songs.find((song) =>
    normalizeSongText(song.title) === songTitle &&
    normalizeSongText(song.artist) === songArtist
  ) || null;
}

export function getSongMatches(songs, catalog, online, query) {
  const term = normalizeSongText(query);
  if (!term) return [];

  const local = songs.filter((song) => matchesSong(song, term));
  const matches = [...local];
  const suggestions = catalog.filter((song) => matchesSong(song, term));
  for (const song of [...suggestions, ...online]) {
    if (!findExistingSong(matches, song.title, song.artist)) matches.push(song);
  }

  const exact = (song) => Number(normalizeSongText(song.title) === term);
  return matches.sort((a, b) => exact(b) - exact(a) || Number(!!b.id) - Number(!!a.id));
}

export function getSongFields(selection, data = {}) {
  return {
    title: data.title?.trim() || selection.title?.trim() || '',
    artist: data.artist?.trim() || selection.artist?.trim() || '',
    rhythm: selection.rhythm?.trim() || data.rhythm?.trim() || '',
  };
}
