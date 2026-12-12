"use client";
import { CircleHelp, X } from "lucide-react";
import { useRef } from "react";
export default function Rules() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="secondary small"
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
          Adiviná al futbolista por sus clubes. Arrancás con cinco vidas. Cada
          error te cuesta una.
        </p>
        <p>
          Ordenar los clubes es gratis. Después podés pedir pistas por una vida
          cada una. Guardá la última para responder.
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
