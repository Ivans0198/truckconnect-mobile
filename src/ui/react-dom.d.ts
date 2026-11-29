// Solo lo que usa confirm-dialog.web.tsx. react-dom ya viene con Expo web,
// pero no sus tipos, y no vale un paquete nuevo por una sola función.
declare module "react-dom" {
  import type { ReactNode, ReactPortal } from "react";

  export function createPortal(
    children: ReactNode,
    container: Element,
  ): ReactPortal;
}
