import React, { useState, useEffect, useMemo } from 'react';
import {
  Guitar, BookOpen, History, Share2, LogOut, Trophy, MessageSquarePlus,
} from 'lucide-react';
import RodaTabs from './components/RodaTabs';
import {
  DEFAULT_MASTER_PASSWORD,
  subscribeToSongs,
  saveSong,
  removeSong,
  subscribeToSession,
  updateLiveSession,
  registerSongPlayed,
  subscribeToConnectionStatus,
  subscribeToAppSettings,
  updateMasterPassword,
  saveMasterUser,
  deleteMasterUser,
  createOrSwitchRoom,
  deleteRoom,
  deleteOldRooms,
  clearRoomQueueAndHistory,
  voteOrAddSongToQueue,
  addSongSuggestion,
  removeSongSuggestion,
  clearRoomSuggestions,
  resetAllSongsPlayCount,
  resetSongPlayCount,
  clearRoomHistory,
  slugifyRoomId,
  setRoomCountdown,
  revealRoomChampion,
  hideRoomChampion,
} from './services/hybridStore';
import ChordViewer from './components/ChordViewer';
import SongListView from './components/SongListView';
import JukeboxView from './components/JukeboxView';
import HistoryView from './components/HistoryView';
import SongFormModal from './components/SongFormModal';
import GuestRoomView from './components/GuestRoomView';
import MasterMenuModal from './components/MasterMenuModal';
import MasterLoginForm from './components/MasterLoginForm';

const MASTER_AUTH_STORAGE_KEY = 'resenha_is_master_authenticated_v1';
const MASTER_USER_STORAGE_KEY = 'resenha_master_user_v1';

export default function App() {
  const [songs, setSongs] = useState([]);
  const [appSettings, setAppSettings] = useState({
    masterPassword: DEFAULT_MASTER_PASSWORD,
    activeRoomId: null,
    suggestions: [],
    masterUsers: [],
  });

  // Identifica a sala pelo link (?sala=nome-da-sala)
  const [urlRoomId, setUrlRoomId] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('sala') || null;
  });

  const [session, setSession] = useState(null);

  // Estado de autenticação do Mestre (persiste no navegador do Mestre)
  const [isMaster, setIsMaster] = useState(() => {
    return localStorage.getItem(MASTER_AUTH_STORAGE_KEY) === 'true';
  });

  // Sala exclusiva para quem recebeu o convite (?sala=...) ou para o Mestre logado
  const currentRoomId = isMaster
    ? urlRoomId || appSettings.activeRoomId || null
    : urlRoomId || null;
  const [currentMasterUser, setCurrentMasterUser] = useState(() => {
    try {
      const raw = localStorage.getItem(MASTER_USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : { id: 'owner', name: 'Mestre', isOwner: true };
    } catch {
      return { id: 'owner', name: 'Mestre', isOwner: true };
    }
  });
  const [isMasterModalOpen, setIsMasterModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    return ['repertoire', 'jukebox', 'suggestions', 'history'].includes(tab) ? tab : 'viewer';
  });

  const [syncRoom, setSyncRoom] = useState(true);
  const [localSongId, setLocalSongId] = useState(null);
  const [localTranspose, setLocalTranspose] = useState(0);

  // Modal de CRUD (Criar / Editar Música)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSong, setEditingSong] = useState(null);
  const [newSongQuery, setNewSongQuery] = useState('');

  const openNewSong = (query = '') => {
    setNewSongQuery(query);
    setEditingSong(null);
    setIsModalOpen(true);
  };
  const [toast, setToast] = useState(null);
  const [connStatus, setConnStatus] = useState({
    mode: 'connecting',
    error: null,
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // Inscreve nas configurações globais e lista de músicas
  useEffect(() => {
    const unsubSongs = subscribeToSongs((list) => {
      setSongs(list);
    });
    const unsubStatus = subscribeToConnectionStatus((st) => {
      setConnStatus(st);
    });
    const unsubSettings = subscribeToAppSettings((settings) => {
      setAppSettings(settings);
    });

    return () => {
      unsubSongs?.();
      unsubStatus?.();
      unsubSettings?.();
    };
  }, []);

  // Inscreve na sessão em tempo real da Sala atual (currentRoomId)
  useEffect(() => {
    const unsubSession = subscribeToSession((sess) => {
      setSession(sess);
      if (!sess && urlRoomId) {
        setUrlRoomId(null);
        window.history.replaceState({}, '', window.location.pathname);
        showToast('Sala não encontrada ou já encerrada pelo anfitrião.');
      }
    }, currentRoomId);

    return () => {
      unsubSession?.();
    };
  }, [currentRoomId, urlRoomId]);

  const hasActiveRoom = Boolean(currentRoomId && session?.id === currentRoomId);

  const effectiveSongId =
    hasActiveRoom && (!isMaster || syncRoom)
      ? session.currentSongId
      : localSongId || (hasActiveRoom ? session?.currentSongId : null) || songs[0]?.id;

  const effectiveTranspose =
    hasActiveRoom && (!isMaster || syncRoom)
      ? session?.transpose || 0
      : localTranspose;

  const currentSong = useMemo(() => {
    return songs.find((s) => s.id === effectiveSongId) || null;
  }, [songs, effectiveSongId]);

  const nextQueueItem = session?.queue?.[0] || null;
  const nextSongObj = useMemo(() => {
    if (!nextQueueItem) return null;
    return songs.find((s) => s.id === nextQueueItem.songId) || null;
  }, [songs, nextQueueItem]);

  // Fila Contínua Inteligente (Tier 2 - 0 votos):
  // Sugere músicas do repertório quando não há votos, priorizando as que ainda não tocaram na sessão
  const autoSuggestedSongs = useMemo(() => {
    const queuedIds = new Set((session?.queue || []).map((q) => q.songId));
    const historyOrder = new Map();
    (session?.history || []).forEach((h, idx) => {
      if (h?.songId && !historyOrder.has(h.songId)) {
        historyOrder.set(h.songId, idx);
      }
    });

    const candidates = songs.filter(
      (s) => s.id !== currentSong?.id && !queuedIds.has(s.id)
    );

    return candidates.sort((a, b) => {
      const aPlayedIdx = historyOrder.has(a.id) ? historyOrder.get(a.id) : null;
      const bPlayedIdx = historyOrder.has(b.id) ? historyOrder.get(b.id) : null;

      if (aPlayedIdx === null && bPlayedIdx !== null) return -1;
      if (aPlayedIdx !== null && bPlayedIdx === null) return 1;
      if (aPlayedIdx !== null && bPlayedIdx !== null) {
        return bPlayedIdx - aPlayedIdx;
      }
      return 0;
    });
  }, [songs, currentSong?.id, session?.queue, session?.history]);

  const nextAutoSong = autoSuggestedSongs[0] || null;
  const effectiveNextSong = nextSongObj || nextAutoSong;
  const isNextSongVoted = Boolean(nextSongObj);

  // Sugestões unificadas (funciona antes mesmo de criar sala + durante a sala)
  const combinedSuggestions = useMemo(() => {
    const map = new Map();
    const globalList = Array.isArray(appSettings.suggestions)
      ? appSettings.suggestions
      : [];
    const roomList = Array.isArray(session?.suggestions)
      ? session.suggestions
      : [];
    [...globalList, ...roomList].forEach((s) => {
      if (s && s.suggestionId) map.set(s.suggestionId, s);
    });
    return Array.from(map.values());
  }, [appSettings.suggestions, session?.suggestions]);

  // Autenticação Mestre
  const handleUnlockMaster = (userObj = { id: 'owner', name: 'Mestre Principal', isOwner: true }) => {
    setIsMaster(true);
    setCurrentMasterUser(userObj);
    localStorage.setItem(MASTER_AUTH_STORAGE_KEY, 'true');
    localStorage.setItem(MASTER_USER_STORAGE_KEY, JSON.stringify(userObj));
    showToast(`Modo Mestre desbloqueado! Bem-vindo, ${userObj.name}!`);
  };

  const leaveRoom = () => {
    setUrlRoomId(null);
    setSession(null);
    setLocalSongId(null);
    setLocalTranspose(0);
    setSyncRoom(true);
    setActiveTab('viewer');
    setIsMasterModalOpen(false);
    window.history.replaceState({}, '', window.location.pathname);
  };

  const handleLockMaster = () => {
    setIsMaster(false);
    setCurrentMasterUser(null);
    localStorage.removeItem(MASTER_AUTH_STORAGE_KEY);
    localStorage.removeItem(MASTER_USER_STORAGE_KEY);
    leaveRoom();
    showToast('Você saiu do modo mestre.');
  };

  const handleChangeMasterPassword = async (newPass) => {
    await updateMasterPassword(newPass);
    showToast('Senha Mestre alterada com sucesso!');
  };

  const handleSaveMasterUser = async (userData) => {
    await saveMasterUser(userData);
    showToast(
      userData.id
        ? `Usuário Mestre "${userData.username}" atualizado!`
        : `Usuário Mestre "${userData.username}" cadastrado!`
    );
  };

  const handleDeleteMasterUser = async (userId) => {
    await deleteMasterUser(userId);
    showToast('Usuário Mestre removido.');
  };

  // Criar ou alternar Sala pelo Mestre
  const handleCreateOrSwitchRoom = async (roomNameInput) => {
    const { roomId, roomName } = await createOrSwitchRoom(
      roomNameInput,
      currentSong?.id
    );
    setUrlRoomId(roomId);
    // Atualiza a URL sem recarregar a página para já facilitar o compartilhamento
    const newUrl = `${window.location.pathname}?sala=${encodeURIComponent(roomId)}`;
    window.history.replaceState({}, '', newUrl);
    showToast(`Sala "${roomName}" ativa e pronta para compartilhar!`);
  };

  // Excluir uma sala específica (Mestre) - inclusive a última sala existente
  const handleDeleteRoom = async (targetRoomId, targetRoomName) => {
    const nextRoom = await deleteRoom(targetRoomId);
    if (targetRoomId === currentRoomId) {
      if (nextRoom && nextRoom.id) {
        setUrlRoomId(nextRoom.id);
        const newUrl = `${window.location.pathname}?sala=${encodeURIComponent(nextRoom.id)}`;
        window.history.replaceState({}, '', newUrl);
      } else {
        setUrlRoomId(null);
        setSession(null);
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
    showToast(`Sala "${targetRoomName || targetRoomId}" apagada com sucesso!`);
  };

  // Apagar todas as salas antigas, mantendo apenas a atual (Mestre)
  const handleDeleteOldRooms = async () => {
    const count = await deleteOldRooms(currentRoomId);
    showToast(
      count > 0
        ? `${count} ${count === 1 ? 'sala antiga apagada' : 'salas antigas apagadas'}!`
        : 'Nenhuma sala antiga para apagar.'
    );
  };

  // Limpar fila e histórico da sala ativa (Mestre)
  const handleClearCurrentRoom = async () => {
    if (!currentRoomId) return;
    await clearRoomQueueAndHistory(currentRoomId);
    showToast(`Fila e histórico da sala "${session?.roomName || currentRoomId}" zerados!`);
  };

  // Definir ou parar o Cronômetro Regressivo "Aquecendo o Gogó" (Mestre) - 1 única gravação
  const handleSetCountdown = async (minutes) => {
    if (!currentRoomId) return;
    await setRoomCountdown(minutes, currentRoomId);
    if (minutes && Number(minutes) > 0) {
      showToast(`Cronômetro de ${minutes} min iniciado na sala!`);
    } else {
      showToast('Cronômetro encerrado! A roda começou!');
    }
  };

  // Convidado entra manualmente digitando o nome/código da sala (caso não tenha vindo pelo link)
  const handleJoinRoomByCode = (roomInput) => {
    const clean = (roomInput || '').trim();
    if (!clean) return;
    // Aceita tanto o link completo quanto apenas o nome/código da sala
    let extracted = clean;
    if (clean.includes('sala=')) {
      try {
        const u = new URL(clean);
        extracted = u.searchParams.get('sala') || clean;
      } catch {
        const match = clean.match(/sala=([^&]+)/);
        if (match) extracted = decodeURIComponent(match[1]);
      }
    }
    const slug = slugifyRoomId(extracted);
    if (slug !== urlRoomId) setSession(null);
    setUrlRoomId(slug);
    const newUrl = `${window.location.pathname}?sala=${encodeURIComponent(slug)}`;
    window.history.replaceState({}, '', newUrl);
  };

  // Selecionar música (Mestre)
  const handleSelectSong = async (songId) => {
    setLocalSongId(songId);
    setLocalTranspose(0);
    setActiveTab('viewer');
    window.scrollTo(0, 0);
    if (syncRoom && currentRoomId) {
      await updateLiveSession({ currentSongId: songId, transpose: 0 }, currentRoomId);
    }
  };

  // Alterar tom (+1 / -1 semitom)
  const handleTransposeChange = async (newTranspose) => {
    setLocalTranspose(newTranspose);
    if (syncRoom && currentRoomId) {
      await updateLiveSession({ transpose: newTranspose }, currentRoomId);
    }
  };

  // Votar / Escolher música para a Fila com Ranking de Pontos
  const handleVoteOrAddSong = async (songId, voterName = 'Amigo da Roda') => {
    if (!hasActiveRoom) {
      showToast('Abra uma sala para começar a votação.');
      if (isMaster) setIsMasterModalOpen(true);
      return;
    }
    await voteOrAddSongToQueue(songId, voterName, session, currentRoomId);
    const songTitle = songs.find((s) => s.id === songId)?.title || 'Música';
    showToast(`+1 ponto para "${songTitle}" no ranking da fila!`);
  };

  // Revelar ou ocultar Campeão(ã) de Participação da Noite
  const handleRevealChampion = async (champion) => {
    if (!currentRoomId || !champion) return;
    await revealRoomChampion(champion, currentRoomId);
    showToast(`🏆 Campeão "${champion.name}" revelado na tela de todos!`);
  };

  const handleHideChampion = async () => {
    if (!currentRoomId) return;
    await hideRoomChampion(currentRoomId);
    showToast('Banner do campeão ocultado da tela dos convidados.');
  };

  // Convidado envia uma sugestão de música nova
  const handleSuggestSong = async (suggestionData) => {
    await addSongSuggestion(suggestionData, session, currentRoomId);
    showToast(`Sugestão "${suggestionData.title}" enviada para o Mestre!`);
  };

  // Mestre remove uma sugestão individual
  const handleRemoveSuggestion = async (suggestionId) => {
    await removeSongSuggestion(suggestionId, session, currentRoomId);
    showToast('Sugestão removida.');
  };

  // Mestre limpa todas as sugestões da sala
  const handleClearSuggestions = async () => {
    await clearRoomSuggestions(currentRoomId);
    showToast('Lista de sugestões limpa!');
  };

  // Mestre abre o modal de Nova Cifra já preenchido com a sugestão do amigo
  const handleImportSuggestion = (sug) => {
    setNewSongQuery([sug.title, sug.artist].filter(Boolean).join(' '));
    setEditingSong({
      title: sug.title || '',
      artist: sug.artist || '',
      originalKey: 'G',
      rhythm: '',
      content: '',
      fromSuggestionId: sug.suggestionId,
    });
    setIsModalOpen(true);
  };

  // Remover item da fila (Mestre)
  const handleRemoveFromQueue = async (queueId) => {
    if (!currentRoomId) return;
    const updatedQueue = (session?.queue || []).filter(
      (item) => item.queueId !== queueId
    );
    await updateLiveSession({ queue: updatedQueue }, currentRoomId);
  };

  // Tocar item da fila imediatamente e registrar a anterior como tocada
  const handlePlayFromQueue = async (queueItem) => {
    const updatedQueue = (session?.queue || []).filter(
      (item) => item.queueId !== queueItem.queueId
    );
    if (currentSong) {
      await registerSongPlayed(
        currentSong.id,
        queueItem.songId,
        0,
        session,
        currentRoomId
      );
    }
    if (currentRoomId) {
      await updateLiveSession(
        {
          currentSongId: queueItem.songId,
          transpose: 0,
          queue: updatedQueue,
        },
        currentRoomId
      );
    } else {
      setLocalSongId(queueItem.songId);
      setLocalTranspose(0);
    }
    setActiveTab('viewer');
  };

  // Tocar música sugerida automaticamente (0 votos) quando a fila votada estiver vazia
  const handlePlayAutoSuggested = async (songObj) => {
    if (!songObj) return;
    if (currentSong) {
      await registerSongPlayed(
        currentSong.id,
        songObj.id,
        0,
        session,
        currentRoomId
      );
    }
    if (syncRoom && currentRoomId) {
      await updateLiveSession(
        {
          currentSongId: songObj.id,
          transpose: 0,
        },
        currentRoomId
      );
    } else {
      setLocalSongId(songObj.id);
      setLocalTranspose(0);
    }
    setActiveTab('viewer');
  };

  // Pular para a próxima música mais votada da fila (ou para a próxima sugerida automaticamente se não houver votos)
  const handleNextInQueue = async () => {
    if (nextQueueItem) {
      await handlePlayFromQueue(nextQueueItem);
      return;
    }
    if (nextAutoSong) {
      await handlePlayAutoSuggested(nextAutoSong);
    }
  };

  // Marcar música atual como tocada
  const handleMarkPlayed = async (songId) => {
    await registerSongPlayed(
      songId,
      songId,
      effectiveTranspose,
      session,
      currentRoomId
    );
    showToast('Música salva no histórico de Tocadas da Resenha!');
  };

  // Zerar contagem de todas as músicas ("As Campeãs da Resenha")
  const handleResetAllPlayCounts = async () => {
    await resetAllSongsPlayCount();
    showToast('Contagem das Campeãs da Resenha zerada!');
  };

  // Zerar contagem de uma música específica
  const handleResetSongPlayCount = async (songId, songTitle) => {
    await resetSongPlayCount(songId);
    showToast(`Contagem de "${songTitle}" zerada!`);
  };

  // Limpar histórico recente de tocadas da sala atual
  const handleClearHistory = async () => {
    await clearRoomHistory(currentRoomId);
    showToast('Histórico recente da roda limpo!');
  };

  // Salvar (Criar ou Atualizar) música
  const handleSaveSong = async (songData) => {
    const isEditing = Boolean(songData.id);
    const fromSuggestionId = songData.fromSuggestionId || editingSong?.fromSuggestionId;
    const cleanData = { ...songData };
    delete cleanData.fromSuggestionId;

    const saved = await saveSong(cleanData);
    showToast(`"${saved.title}" salva no repertório!`);
    if (fromSuggestionId) {
      await removeSongSuggestion(fromSuggestionId, session, currentRoomId);
    }
    if (!isEditing) await handleSelectSong(saved.id);
  };

  // Excluir música
  const handleDeleteSong = async (songId) => {
    const target = songs.find((s) => s.id === songId);
    if (!window.confirm(`Deseja excluir "${target?.title || 'esta música'}"?`)) {
      return;
    }
    await removeSong(songId);
    showToast('Música removida do repertório.');
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="roda-header">
        <div className="roda-bar">
          <div className="flex items-center min-w-0 gap-3">
            <span className="roda-logo"><Guitar size={23} /></span>
            <div className="min-w-0">
              <h1 className="font-extrabold text-base sm:text-lg tracking-tight truncate">
                {hasActiveRoom ? session.roomName : 'Resenha Musical'}
              </h1>
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <span className={connStatus.mode === 'cloud' ? 'roda-dot online' : 'roda-dot'} />
                {connStatus.mode === 'cloud' ? 'Online' : connStatus.mode === 'connecting' ? 'Conectando' : 'Local'}
                {isMaster ? ' · Mestre' : hasActiveRoom ? ' · Convidado' : ''}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isMaster && (
              <button className="roda-action primary" onClick={() => setIsMasterModalOpen(true)}>
                <Share2 size={16} /> {hasActiveRoom ? 'Sala' : 'Criar sala'}
              </button>
            )}
            {(isMaster || hasActiveRoom) && (
              <button className="roda-action" onClick={isMaster ? handleLockMaster : leaveRoom}>
                <LogOut size={16} /> Sair
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-6xl min-w-0 w-full mx-auto px-3 sm:px-6 pb-8">
        {isMaster && (
          <RodaTabs
            label="Navegação do mestre"
            active={activeTab}
            onChange={(tab) => {
              setActiveTab(tab);
              window.scrollTo(0, 0);
            }}
            items={[
              { id: 'viewer', label: 'Cifra', icon: Guitar },
              { id: 'repertoire', label: 'Músicas', icon: BookOpen },
              { id: 'jukebox', label: 'Ranking', icon: Trophy, count: session?.queue?.length },
              { id: 'suggestions', label: 'Pedidos', icon: MessageSquarePlus, count: combinedSuggestions.length },
              { id: 'history', label: 'Histórico', icon: History },
            ]}
          />
        )}
        {!isMaster ? (
          /* VISÃO INTUITIVA PARA OS AMIGOS / CONVIDADOS DA SALA */
          <GuestRoomView
            key={currentRoomId || 'login'}
            hasActiveRoom={hasActiveRoom}
            roomName={session?.roomName}
            countdownTargetAt={session?.countdownTargetAt || null}
            revealedChampion={session?.revealedChampion || null}
            songs={songs}
            currentSong={currentSong}
            transpose={effectiveTranspose}
            queue={session?.queue || []}
            history={session?.history || []}
            autoSuggestedSongs={autoSuggestedSongs}
            suggestions={combinedSuggestions}
            onVoteSong={handleVoteOrAddSong}
            onSuggestSong={handleSuggestSong}
            onJoinRoom={handleJoinRoomByCode}
            masterLogin={(
              <MasterLoginForm
                masterPassword={appSettings.masterPassword || DEFAULT_MASTER_PASSWORD}
                masterUsers={appSettings.masterUsers || []}
                onUnlockMaster={(user) => {
                  handleUnlockMaster(user);
                  setIsMasterModalOpen(true);
                }}
              />
            )}
          />
        ) : (
          /* VISÃO COMPLETA DO MESTRE */
          <>
            {activeTab === 'viewer' && (
              <ChordViewer
                song={currentSong}
                transpose={effectiveTranspose}
                onTransposeChange={handleTransposeChange}
                onNextInQueue={handleNextInQueue}
                onMarkPlayed={handleMarkPlayed}
                onEditSong={(song) => {
                  setEditingSong(song);
                  setIsModalOpen(true);
                }}
                queueCount={session?.queue?.length || 0}
                nextSongTitle={effectiveNextSong?.title}
                isNextSongVoted={isNextSongVoted}
                syncRoom={syncRoom}
                onToggleSyncRoom={() => {
                  setSyncRoom((prev) => !prev);
                  setLocalSongId(currentSong?.id);
                  setLocalTranspose(effectiveTranspose);
                }}
              />
            )}

            {activeTab === 'repertoire' && (
              <SongListView
                songs={songs}
                currentSongId={currentSong?.id}
                onSelectSong={handleSelectSong}
                onAddToQueue={handleVoteOrAddSong}
                onNewSong={openNewSong}
                onEditSong={(song) => {
                  setEditingSong(song);
                  setIsModalOpen(true);
                }}
                onDeleteSong={handleDeleteSong}
              />
            )}

            {(activeTab === 'jukebox' || activeTab === 'suggestions') && (
              <JukeboxView
                showRequests={activeTab === 'suggestions'}
                onOpenRoom={() => setIsMasterModalOpen(true)}
                roomId={currentRoomId}
                roomName={session?.roomName || 'Nenhuma Sala Ativa'}
                songs={songs}
                queue={session?.queue || []}
                autoSuggestedSongs={autoSuggestedSongs}
                suggestions={combinedSuggestions}
                voterStats={session?.voterStats || {}}
                revealedChampion={session?.revealedChampion || null}
                currentSong={currentSong}
                onPlayFromQueue={handlePlayFromQueue}
                onPlayAutoSong={handlePlayAutoSuggested}
                onRemoveFromQueue={handleRemoveFromQueue}
                onAddToQueue={handleVoteOrAddSong}
                onRemoveSuggestion={handleRemoveSuggestion}
                onClearSuggestions={handleClearSuggestions}
                onImportSuggestion={handleImportSuggestion}
                onRevealChampion={handleRevealChampion}
                onHideChampion={handleHideChampion}
              />
            )}

            {activeTab === 'history' && (
              <HistoryView
                songs={songs}
                history={session?.history || []}
                onSelectSong={handleSelectSong}
                onResetAllPlayCounts={handleResetAllPlayCounts}
                onResetSongPlayCount={handleResetSongPlayCount}
                onClearHistory={handleClearHistory}
              />
            )}
          </>
        )}
      </main>

      {/* Modal de Cadastro / Edição de Música (Mestre) */}
      <SongFormModal
        key={isModalOpen ? editingSong?.id || 'new' : 'closed'}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveSong}
        initialData={editingSong}
        initialQuery={newSongQuery}
        existingSongs={songs}
        onOpenSong={(song) => {
          setIsModalOpen(false);
          handleSelectSong(song.id);
        }}
        onSwitchToEditSong={(songToEdit) => {
          setEditingSong(songToEdit);
        }}
      />

      {/* Modal de Acesso Mestre / Criação de Sala & Link para Amigos */}
      <MasterMenuModal
        isOpen={isMasterModalOpen}
        onClose={() => setIsMasterModalOpen(false)}
        isMaster={isMaster}
        currentMasterUser={currentMasterUser}
        masterPassword={appSettings.masterPassword || DEFAULT_MASTER_PASSWORD}
        masterUsers={appSettings.masterUsers || []}
        onUnlockMaster={handleUnlockMaster}
        onLockMaster={handleLockMaster}
        onChangePassword={handleChangeMasterPassword}
        onSaveMasterUser={handleSaveMasterUser}
        onDeleteMasterUser={handleDeleteMasterUser}
        currentRoomId={hasActiveRoom ? currentRoomId : null}
        currentRoomName={hasActiveRoom ? session?.roomName : ''}
        countdownTargetAt={session?.countdownTargetAt || null}
        onSetCountdown={handleSetCountdown}
        onCreateOrSwitchRoom={handleCreateOrSwitchRoom}
        onDeleteRoom={handleDeleteRoom}
        onDeleteOldRooms={handleDeleteOldRooms}
        onClearCurrentRoom={handleClearCurrentRoom}
        connStatus={connStatus}
      />

      {/* Toast de Feedback */}
      {toast && (
        <div role="status" className="roda-toast">
          {toast}
        </div>
      )}
    </div>
  );
}
