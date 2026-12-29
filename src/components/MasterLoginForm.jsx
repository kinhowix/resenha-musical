import React, { useState } from 'react';
import { KeyRound, User } from 'lucide-react';

export default function MasterLoginForm({ masterPassword, masterUsers = [], onUnlockMaster, onCancel }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const handleLogin = (e) => {
    e.preventDefault();
    const cleanUser = username.trim();
    const cleanPass = password.trim();

    if (cleanPass === masterPassword) {
      onUnlockMaster({ id: 'owner', name: cleanUser || 'Mestre Principal', isOwner: true });
      return;
    }

    const matchedUser = masterUsers.find((user) =>
      user.password === cleanPass &&
      (!cleanUser || user.username.toLowerCase() === cleanUser.toLowerCase())
    );

    if (matchedUser) {
      onUnlockMaster({ id: matchedUser.id, name: matchedUser.username, isOwner: false });
      return;
    }

    setLoginError('Usuário ou senha incorretos. Tente novamente.');
  };

  return (
    <form onSubmit={handleLogin} className="space-y-4">
      <div>
        <label className="block text-sm font-semibold text-zinc-300 mb-1.5" htmlFor="master-username">
          Usuário <span className="text-xs text-zinc-500 font-normal">(opcional para o mestre principal)</span>
        </label>
        <div className="relative">
          <User className="w-5 h-5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="master-username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Seu usuário"
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-11 pr-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>
      <div>
        <label className="block text-sm font-semibold text-zinc-300 mb-1.5" htmlFor="master-password">Senha</label>
        <div className="relative">
          <KeyRound className="w-5 h-5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="master-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Sua senha"
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-11 pr-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>
      {loginError && <p role="alert" className="text-xs text-red-400">{loginError}</p>}
      <button type="submit" className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold transition cursor-pointer">
        Entrar como mestre
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel} className="w-full py-2 text-sm text-zinc-400 hover:text-white cursor-pointer">
          Voltar como convidado
        </button>
      )}
    </form>
  );
}
