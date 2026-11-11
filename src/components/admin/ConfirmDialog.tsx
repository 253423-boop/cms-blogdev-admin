import { useRef } from "react";

export function ConfirmDialog({ title, detail, trigger = "Confirmar accion" }: { title: string; detail: string; trigger?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  return <><button className="dialog-trigger" type="button" onClick={() => dialogRef.current?.showModal()}>{trigger}</button><dialog ref={dialogRef}><h2>{title}</h2><p>{detail}</p><form method="dialog"><button>Cancelar</button></form></dialog></>;
}
