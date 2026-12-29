import test from 'node:test';
import assert from 'node:assert/strict';
import { RODA_POPULAR_SUGGESTIONS } from '../src/services/cifraImporter.js';
import { findExistingSong, matchesSong, getSongFields, getSongMatches } from '../src/utils/songSearch.js';

const songs = [
  { id: '1', title: 'Caminhão Azul', artist: 'João & Maria', rhythm: 'Baião' },
  { id: '2', title: 'Caminhão Azul', artist: 'Outra Banda', rhythm: 'Rock' },
  { id: '3', title: 'Estrada', artist: 'João & Maria' },
];

test('encontra títulos e gêneros sem acento', () => {
  assert.equal(matchesSong(songs[0], 'caminhao'), true);
  assert.equal(matchesSong(songs[0], 'baiao'), true);
});

test('combina título e artista em qualquer ordem', () => {
  assert.deepEqual(songs.filter((song) => matchesSong(song, 'maria caminhao')), [songs[0]]);
});

test('não confunde músicas homônimas de artistas diferentes', () => {
  assert.equal(findExistingSong(songs, 'caminhao azul', 'joao e maria').id, '1');
  assert.equal(findExistingSong(songs, 'caminhao azul', 'outra banda').id, '2');
  assert.equal(findExistingSong(songs, 'caminhao azul', 'artista desconhecido'), null);
});

test('busca vazia mostra o repertório e lida com campos ausentes', () => {
  assert.equal(matchesSong(songs[2], ''), true);
  assert.equal(matchesSong({ title: 'Estrada' }, 'samba'), false);
});

test('encontra a sugestão pelo título mesmo sem acesso à internet', () => {
  const result = getSongMatches([], RODA_POPULAR_SUGGESTIONS, [], '  DEIXA a vida me levar  ');
  assert.equal(result[0].artist, 'Zeca Pagodinho');
  assert.equal(result[0].rhythm, 'Samba');
  assert.equal(getSongMatches([], RODA_POPULAR_SUGGESTIONS, [], 'zeca deixa a vida')[0], result[0]);
});

test('prioriza a versão salva e mantém artistas diferentes', () => {
  const online = [{ title: 'Caminhao azul', artist: 'Joao e Maria' }];
  assert.deepEqual(getSongMatches(songs, [], online, 'caminhao'), songs.slice(0, 2));
});

test('cada seleção traz o próprio estilo, inclusive quando ele está ausente', () => {
  assert.deepEqual(songs.map(song => getSongFields(song).rhythm), ['Baião', 'Rock', '']);
  assert.equal(getSongFields({}, { rhythm: ' Samba ' }).rhythm, 'Samba');
  assert.equal(getSongFields(songs[1], { rhythm: 'Pop' }).rhythm, 'Rock');
});
