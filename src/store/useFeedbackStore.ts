import { create } from 'zustand';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  type: ToastType;
  title: string;
  message?: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  hideCancel?: boolean;
  onConfirm?: () => void | Promise<void>;
}

interface FeedbackState {
  toast: ToastItem | null;
  confirm: ConfirmOptions | null;
  showToast: (type: ToastType, title: string, message?: string) => void;
  hideToast: () => void;
  showConfirm: (options: ConfirmOptions) => void;
  hideConfirm: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastSeq = 0;

export const useFeedbackStore = create<FeedbackState>((set) => ({
  toast: null,
  confirm: null,

  showToast: (type, title, message) => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastSeq += 1;
    const id = toastSeq;
    set({ toast: { id, type, title, message } });
    toastTimer = setTimeout(() => {
      set((state) => (state.toast?.id === id ? { toast: null } : state));
      toastTimer = null;
    }, 3200);
  },

  hideToast: () => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toast: null });
  },

  showConfirm: (options) => {
    set({ confirm: options });
  },

  hideConfirm: () => {
    set({ confirm: null });
  },
}));

export function showToast(type: ToastType, title: string, message?: string): void {
  useFeedbackStore.getState().showToast(type, title, message);
}

export function showConfirm(options: ConfirmOptions): void {
  useFeedbackStore.getState().showConfirm(options);
}
