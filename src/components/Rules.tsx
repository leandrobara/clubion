"use client";
import { CircleHelp, X } from "lucide-react";
import { useRef } from "react";
export default function Rules() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        aria-label="Cómo jugar" className="secondary small"
        onClick={() => ref.current?.showModal()}
      >
        <CircleHelp size={18} />
        Cómo jugar
      </button>
      <dialog className="panel" ref={ref}>
        <button
          className="float-right"
          aria-label="Cerrar"
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
        <h2>Cómo jugar</h2>
        <p>
          Adiviná al futbolista por sus clubes. Arrancás con tres vidas. Cada
          error te cuesta una.
        </p>
        <p>
          Algunos clubes empiezan ocultos. Podés descubrirlos por tandas.
          Ordenar la trayectoria solo cambia el orden. Al terminar, se ven
          todos.
        </p>
        <p>
          Podés elegir cualquier pista desde el inicio. Cada una cuesta una
          vida, incluso el orden cronológico. La última vida es para responder.
        </p>
        <p>
          Si acertás, sumás 100 puntos menos 15 por error y 10 por pista paga.
          Ganás 25 extra si no usaste pistas pagas. Si perdés, terminás con
          cero.
        </p>
      </dialog>
    </>
  );
}
