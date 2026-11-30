import { create } from "zustand";

type TrackingState = {
  // El número de la orden que se sigue, o null si no se sigue ninguna.
  orderNumber: string | null;
  setOrderNumber: (orderNumber: string | null) => void;
};

export const useTrackingState = create<TrackingState>()((set) => ({
  orderNumber: null,
  setOrderNumber: (orderNumber) => set({ orderNumber }),
}));
