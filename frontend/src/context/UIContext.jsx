import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ConfirmDialogModal from '../components/ConfirmDialogModal';

const UIContext = createContext({
  showToast: () => {},
  dismissToast: () => {},
  confirm: () => Promise.resolve(false),
});

export function UIProvider({ children }) {
  const [toast, setToast] = useState(null);
  const toastTimeoutRef = useRef(null);

  const [confirmState, setConfirmState] = useState(null);
  const confirmResolverRef = useRef(null);

  const dismissToast = useCallback(() => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((message, appearance = 'info') => {
    if (!message) {
      dismissToast();
      return;
    }
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    setToast({ message, appearance });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
      toastTimeoutRef.current = null;
    }, 4000);
  }, [dismissToast]);

  const resolveConfirm = useCallback((accepted) => {
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    setConfirmState(null);
    if (resolver) {
      resolver(Boolean(accepted));
    }
  }, []);

  const confirm = useCallback((options = {}) => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false);
    }
    setConfirmState({
      title: options.title || 'Bestätigung erforderlich',
      message: options.message || '',
      note: options.note || null,
      confirmLabel: options.confirmLabel || 'Bestätigen',
      cancelLabel: options.cancelLabel || 'Abbrechen',
      confirmVariant: options.confirmVariant || (options.tone === 'primary' ? 'primary' : 'danger'),
    });
    return new Promise((resolve) => {
      confirmResolverRef.current = resolve;
    });
  }, []);

  useEffect(() => () => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false);
      confirmResolverRef.current = null;
    }
  }, []);

  const value = useMemo(() => ({
    showToast,
    dismissToast,
    confirm,
  }), [showToast, dismissToast, confirm]);

  const toastPortal = toast && typeof document !== 'undefined'
    ? createPortal(
        (
          <div className="toast-container" role="status" aria-live="polite">
            <div className={`toast toast--${toast.appearance}`}>
              <span className="toast__message">{toast.message}</span>
              <button
                type="button"
                className="toast__close"
                onClick={dismissToast}
                aria-label="Hinweis schließen"
              >
                ×
              </button>
            </div>
          </div>
        ),
        document.body
      )
    : null;

  return (
    <UIContext.Provider value={value}>
      {children}
      {toastPortal}
      <ConfirmDialogModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        note={confirmState?.note || null}
        confirmLabel={confirmState?.confirmLabel}
        cancelLabel={confirmState?.cancelLabel}
        confirmVariant={confirmState?.confirmVariant}
        onClose={() => resolveConfirm(false)}
        onConfirm={() => resolveConfirm(true)}
      />
    </UIContext.Provider>
  );
}

export function useUI() {
  return useContext(UIContext);
}

export default UIContext;
