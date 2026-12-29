import React, { useState, useMemo } from 'react';
import {
  Save,
  X,
  Eye,
  Code2,
  Wand2,
  ClipboardPaste,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  parseChordProSong,
  convertTraditionalCifraToChordPro,
  isChordLine,
} from '../utils/chordParser';
import { fetchCifraOnline } from '../services/cifraImporter';
import { findExistingSong, matchesSong, normalizeSongText, getSongFields } from '../utils/songSearch';
import SongLookup from './SongLookup';

const KEYS = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'D#m', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm',
];

export default function SongFormModal({
  isOpen,
  onClose,
  onSave,
  initialData,
  initialQuery = '',
  existingSongs = [],
  onOpenSong,
  onSwitchToEditSong,
}) {
  const [title, setTitle] = useState(initialData?.title || '');
  const [artist, setArtist] = useState(initialData?.artist || '');
  const [originalKey, setOriginalKey] = useState(initialData?.originalKey || 'G');
  const [rhythm, setRhythm] = useState(initialData?.rhythm || '');
  const [content, setContent] = useState(initialData?.content || '');
  const [showPreview, setShowPreview] = useState(false);
  const [convertFeedback, setConvertFeedback] = useState(null);

  const [onlineQuery, setOnlineQuery] = useState(initialData?.id ? '' : initialQuery);
  const [showLookup, setShowLookup] = useState(!initialData?.id);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState(null);
  const [saveError, setSaveError] = useState(null);

  // Verifica se o texto atual tem linhas de acordes tradicionais (tipo Cifra Club)
  const hasTraditionalFormat = useMemo(() => {
    if (!content) return false;
    return content.split(/\r?\n/).some((l) => isChordLine(l));
  }, [content]);

  const previewLines = useMemo(() => {
    return parseChordProSong(content, 0);
  }, [content]);

  // Verificação 100% local (sem requisições ao Firebase) se a música já está cadastrada
  const isEditingExisting = Boolean(initialData?.id);

  const duplicateMatches = useMemo(() => {
    if (isEditingExisting) return [];
    const candidateQuery = title.trim();
    if (
      !candidateQuery ||
      candidateQuery.includes('cifraclub.com.br') ||
      candidateQuery.length < 3
    ) {
      return [];
    }

    if (normalizeSongText(candidateQuery).length < 3) return [];

    if (title.trim() && artist.trim()) {
      const exact = findExistingSong(existingSongs, title, artist);
      if (exact) return existingSongs.filter((song) =>
        normalizeSongText(song.title) === normalizeSongText(title) &&
        normalizeSongText(song.artist) === normalizeSongText(artist)
      );
    }

    return existingSongs.filter((song) => matchesSong(song, candidateQuery));
  }, [title, artist, existingSongs, isEditingExisting]);

  if (!isOpen) return null;

  // Converte texto tradicional (acordes em cima da letra) para ChordPro [Acorde]
  const handleSmartConvert = (rawTextToConvert = content, customMsg = null) => {
    if (!rawTextToConvert.trim()) return;
    const { chordPro, detectedKey } =
      convertTraditionalCifraToChordPro(rawTextToConvert);

    setContent(chordPro);
    if (detectedKey && KEYS.includes(detectedKey)) {
      setOriginalKey(detectedKey);
      setConvertFeedback(
        customMsg ||
          `Cifra convertida e Tom "${detectedKey}" detectado automaticamente!`
      );
    } else {
      setConvertFeedback(
        customMsg || 'Cifra convertida para o padrão [Acorde] com sucesso!'
      );
    }
    setTimeout(() => setConvertFeedback(null), 5000);
  };

  function replaceDraft(selection, data) {
    const fields = getSongFields(selection, data);
    setTitle(fields.title);
    setArtist(fields.artist);
    setRhythm(fields.rhythm);
    setOriginalKey('G');
    setContent('');
    setConvertFeedback(null);
    setSaveError(null);
    setImportError(null);
    setShowPreview(false);
    setShowLookup(false);
  }

  function canReplaceDraft() {
    return !content.trim() || window.confirm('Substituir a cifra que você ainda não salvou?');
  }

  async function handleImportFromCifraClub(selection) {
    if (!canReplaceDraft()) return;
    setIsImporting(true);
    setImportError(null);
    try {
      const data = await fetchCifraOnline(selection);
      if (!data.rawCifra?.trim()) throw new Error('Cifra vazia');
      replaceDraft(selection, data);
      handleSmartConvert(data.rawCifra, 'Cifra carregada. Confira o tom antes de salvar.');
    } catch {
      if (selection.title) {
        replaceDraft(selection);
        setImportError('Música encontrada, mas a cifra não carregou. Mantivemos os dados abaixo. Volte à busca para tentar de novo ou cole uma cifra que você tenha.');
      } else {
        setImportError('Não foi possível carregar a cifra desse link. Confira o endereço ou procure pelo título.');
      }
    } finally {
      setIsImporting(false);
    }
  }

  // Colar direto da área de transferência e já converter!
  const handlePasteFromClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText) return;
      handleSmartConvert(clipText);
    } catch {
      setConvertFeedback(
        'Cole o texto na caixa abaixo (Ctrl+V ou Segurar e Colar) e clique em Converter!'
      );
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setSaveError(null);
    if (!title.trim() || !content.trim()) {
      setSaveError('Preencha o título e a cifra para salvar.');
      return;
    }

    const finalContent = hasTraditionalFormat
      ? convertTraditionalCifraToChordPro(content).chordPro
      : content;

    const duplicate = existingSongs.find((song) =>
      song.id !== initialData?.id &&
      normalizeSongText(song.title) === normalizeSongText(title) &&
      normalizeSongText(song.artist) === normalizeSongText(artist) &&
      song.originalKey === originalKey &&
      (song.content || '').trim() === finalContent.trim()
    );

    if (!isEditingExisting && duplicate) {
      setSaveError('Esta versão já está cadastrada no repertório. Abra a cifra existente para editar.');
      return;
    }

    onSave({
      ...(initialData || {}),
      title: title.trim(),
      artist: artist.trim() || 'Artista Desconhecido',
      originalKey,
      rhythm: rhythm.trim(),
      content: finalContent,
    });
    onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Cadastro de música" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto">
      <div className="bg-zinc-900 border-t sm:border border-zinc-800 rounded-t-3xl sm:rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden max-h-[94dvh] min-h-[62dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800 shrink-0">
          <h2 className="text-lg font-bold">{isEditingExisting ? 'Editar música' : 'Adicionar música'}</h2>
          <button className="roda-action" aria-label="Fechar" onClick={onClose}><X size={18} /></button>
        </div>
        {!isEditingExisting && (
          <div className="roda-switch mx-4 mt-4">
            {['Buscar música', 'Dados e cifra'].map((label, index) => (
              <button
                key={label}
                aria-pressed={showLookup === (index === 0)}
                disabled={isImporting}
                onClick={() => {
                  setShowLookup(index === 0);
                  setImportError(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div key={showLookup ? 'search' : 'edit'} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {importError && <p role="alert" className="roda-notice">{importError}</p>}
          {showLookup && (
            <SongLookup
              songs={existingSongs}
              query={onlineQuery}
              onQuery={(query) => {
                setImportError(null);
                setOnlineQuery(query);
              }}
              onOpen={(song) => {
                if (canReplaceDraft()) onOpenSong(song);
              }}
              onSelect={(song) => {
                if (canReplaceDraft()) replaceDraft(song);
              }}
              onImport={handleImportFromCifraClub}
              importing={isImporting}
            />
          )}
          {!showLookup && duplicateMatches.length > 0 && (
            <div className="bg-amber-500/15 border border-amber-500/50 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-amber-300 text-xs sm:text-sm font-extrabold">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>
                  Já existe uma versão parecida no repertório.
                </span>
              </div>
              <div className="space-y-1.5">
                {duplicateMatches.slice(0, 3).map((match) => (
                  <div
                    key={match.id}
                    className="flex flex-wrap items-center justify-between gap-2 bg-zinc-950/80 border border-amber-500/30 rounded-xl px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="text-xs sm:text-sm font-bold text-white">
                        {match.title}
                      </span>
                      <span className="text-xs text-zinc-400">
                        {' '}
                        — {match.artist} (Tom: {match.originalKey})
                      </span>
                    </div>
                    {onSwitchToEditSong && (
                      <button
                        type="button"
                        onClick={() => onSwitchToEditSong(match)}
                        className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-extrabold transition cursor-pointer shrink-0"
                      >
                        Abrir Cifra Existente
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <form hidden={showLookup} id="song-crud-form" onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                  Nome da Música *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Evidências"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                  Artista / Banda *
                </label>
                <input
                  type="text"
                  required
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  placeholder="Ex: Chitãozinho & Xororó"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                  Tom Original
                </label>
                <select
                  value={originalKey}
                  onChange={(e) => setOriginalKey(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-amber-400 font-mono font-bold focus:outline-none focus:border-amber-500"
                >
                  {KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-1 sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                  Estilo musical (opcional)
                </label>
                <input
                  type="text"
                  value={rhythm}
                  onChange={(e) => setRhythm(e.target.value)}
                  placeholder="Ex: Sertanejo, Pagode, Pop Rock..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* Barra de Colar Manualmente da Área de Transferência */}
            <div className="bg-zinc-950/90 border border-zinc-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs transition cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-amber-400" /> Colar & Converter
                </button>

                {hasTraditionalFormat && (
                  <button
                    type="button"
                    onClick={() => handleSmartConvert(content)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs shadow transition cursor-pointer animate-pulse"
                  >
                    <Wand2 className="w-3.5 h-3.5" /> Converter Acordes Agora
                  </button>
                )}
              </div>
            </div>

            {convertFeedback && (
              <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2.5 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{convertFeedback}</span>
              </div>
            )}

            {/* Editor / Preview Switch */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  Letra e Acordes *
                </label>

                <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setShowPreview(false)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                      !showPreview
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" /> Texto
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPreview(true)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                      showPreview
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" /> Ver Cifra Pronta
                  </button>
                </div>
              </div>

              {!showPreview ? (
                <textarea
                  rows={9}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={`Use a busca automática acima ou cole aqui a cifra copiada do Cifra Club...`}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 text-xs sm:text-sm font-mono text-zinc-100 focus:outline-none focus:border-amber-500 leading-relaxed"
                />
              ) : (
                <div className="w-full h-[240px] overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-xl p-4 chord-sheet-container text-sm">
                  {previewLines.map((line) => {
                    if (line.type === 'empty') return <div key={line.id} className="h-4" />;
                    if (line.type === 'comment') {
                      return (
                        <div key={line.id} className="my-1">
                          <span className="section-comment">{line.text}</span>
                        </div>
                      );
                    }
                    const wordGroups = line.words || line.pairs.map((p) => [p]);
                    return (
                      <div key={line.id} className="chord-row">
                        {wordGroups.map((wordPairs, wIdx) => (
                          <span key={`${line.id}-w-${wIdx}`} className="chord-word">
                            {wordPairs.map((pair) => {
                              const hasChord = Boolean(pair.chords?.trim());
                              return (
                                <span key={pair.id} className="chord-pair">
                                  <span
                                    className={`chord-symbol ${
                                      hasChord ? 'has-chord' : ''
                                    }`}
                                  >
                                    {pair.chords || '\u00A0'}
                                  </span>
                                  <span className="chord-lyrics">
                                    {pair.lyrics || (hasChord ? ' ' : '')}
                                  </span>
                                </span>
                              );
                            })}
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}

            </div>

            {saveError && (
              <p role="alert" className="text-xs text-red-300">{saveError}</p>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm font-medium transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-bold shadow-lg shadow-amber-500/20 transition cursor-pointer"
              >
                <Save className="w-4 h-4" /> Salvar Música
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
