import React from 'react';
import { Play, Pause, Plus, Minus, ArrowUpToLine } from 'lucide-react';

/**
 * Barra Flutuante Fixa na lateral direita da tela para nunca cobrir a cifra!
 * Permite Pausar/Rolar, aumentar (+) ou diminuir (-) a velocidade e voltar ao topo.
 */
export default function FloatingScrollControl({
  isAutoScrolling,
  onToggleScroll,
  scrollSpeed,
  onChangeSpeed,
}) {
  const handleDecrease = () => {
    const next = Math.max(0.5, Number((scrollSpeed - 0.5).toFixed(1)));
    onChangeSpeed(next);
  };

  const handleIncrease = () => {
    const next = Math.min(5.0, Number((scrollSpeed + 0.5).toFixed(1)));
    onChangeSpeed(next);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="fixed right-2 sm:right-4 bottom-6 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 z-40 flex flex-col items-center gap-1.5 bg-zinc-900/90 backdrop-blur-md border border-amber-500/40 rounded-2xl p-1.5 shadow-2xl shadow-black/80">
      {/* Botão Play / Pause Rolagem */}
      <button
        type="button"
        onClick={onToggleScroll}
        title={isAutoScrolling ? 'Pausar rolagem' : 'Rolar música automaticamente'}
        className={`w-10 h-11 sm:w-12 sm:h-12 flex flex-col items-center justify-center rounded-xl transition cursor-pointer ${
          isAutoScrolling
            ? 'bg-amber-500 text-zinc-950 shadow-lg shadow-amber-500/25'
            : 'bg-zinc-800 hover:bg-zinc-700 text-white'
        }`}
      >
        {isAutoScrolling ? (
          <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
        ) : (
          <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current ml-0.5" />
        )}
        <span className="text-[8px] sm:text-[9px] font-extrabold uppercase leading-none mt-0.5">
          {isAutoScrolling ? 'Pausa' : 'Rolar'}
        </span>
      </button>

      {/* Controle Vertical de Velocidade (+ e -) */}
      <div className="flex flex-col items-center bg-zinc-950 border border-zinc-800 rounded-xl p-1 gap-0.5 w-10 sm:w-12">
        <button
          type="button"
          onClick={handleIncrease}
          disabled={scrollSpeed >= 5.0}
          title="Aumentar velocidade de rolagem (+)"
          className="w-8 h-7 flex items-center justify-center rounded-lg text-zinc-200 hover:bg-zinc-800 active:bg-zinc-700 disabled:opacity-40 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>

        <div className="py-0.5 text-center leading-none">
          <span className="block text-[7px] sm:text-[8px] uppercase tracking-wider text-zinc-400 font-bold">
            Vel
          </span>
          <span className="text-[11px] sm:text-xs font-mono font-extrabold text-amber-400">
            {scrollSpeed.toFixed(1)}x
          </span>
        </div>

        <button
          type="button"
          onClick={handleDecrease}
          disabled={scrollSpeed <= 0.5}
          title="Diminuir velocidade de rolagem (-)"
          className="w-8 h-7 flex items-center justify-center rounded-lg text-zinc-200 hover:bg-zinc-800 active:bg-zinc-700 disabled:opacity-40 transition cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
      </div>

      {/* Botão rápido de Voltar ao Topo */}
      <button
        type="button"
        onClick={scrollToTop}
        title="Voltar para o início da música"
        className="w-10 h-9 sm:w-12 sm:h-10 flex items-center justify-center rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-amber-400 transition cursor-pointer"
      >
        <ArrowUpToLine className="w-4 h-4" />
      </button>
    </div>
  );
}

