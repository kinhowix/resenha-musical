import React, { useState } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { RODA_POPULAR_SUGGESTIONS, searchSongsOnline } from '../services/cifraImporter';
import { getSongMatches } from '../utils/songSearch';

export default function SongLookup({
  songs, query, onQuery, onOpen, onSelect, onImport, importing,
}) {
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState('');
  const link = query.includes('cifraclub.com.br');
  const matches = link ? [] : getSongMatches(songs, RODA_POPULAR_SUGGESTIONS, results, query);
  const busy = importing || searching;

  async function search(event) {
    event.preventDefault();
    if (busy || !query.trim()) return;
    if (link) {
      onImport({ url: query.trim() });
      return;
    }

    setSearching(true);
    setMessage('');
    try {
      const online = await searchSongsOnline(query);
      setResults(online);
      if (!online.length) setMessage('Sem outros resultados. Tente incluir o nome do artista.');
    } catch {
      setMessage('A busca online está indisponível. Tente novamente em instantes.');
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={search} className="flex gap-2">
        <input
          autoFocus
          aria-label="Música, artista ou link"
          className="bg-zinc-950 rounded-xl border border-zinc-700 text-sm px-3 py-3 min-w-0 flex-1"
          placeholder="Música, artista ou link"
          value={query}
          disabled={busy}
          onChange={(event) => {
            onQuery(event.target.value);
            setResults([]);
            setMessage('');
          }}
        />
        <button className="roda-action primary" disabled={busy || !query.trim()}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
          {link ? 'Importar' : 'Buscar'}
        </button>
      </form>
      <p role="status" className="text-sm text-zinc-400">
        {importing ? 'Buscando a cifra…' : searching ? 'Buscando outros resultados…' :
          message || (matches.length ? 'Resultados por título e artista' :
            'Use Buscar para consultar o catálogo online ou abra Dados e cifra para preencher à mão.')}
      </p>
      {matches.map((song) => (
        <div className="roda-match" key={song.id || song.title + '/' + song.artist}>
          <div className="min-w-0">
            <h3 className="font-bold text-white break-words">{song.title}</h3>
            <p className="text-sm text-zinc-400">{song.artist} {song.rhythm && '· ' + song.rhythm}</p>
          </div>
          {song.id ? (
            <button className="roda-action primary" disabled={busy} onClick={() => onOpen(song)}>
              Tocar do repertório
            </button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button className="roda-action" disabled={busy} onClick={() => onSelect(song)}>Usar dados</button>
              <button className="roda-action primary" disabled={busy} onClick={() => onImport(song)}>Buscar cifra</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
