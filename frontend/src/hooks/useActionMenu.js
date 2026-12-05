import { useState, useEffect, useCallback } from 'react';

export function useActionMenu({ watchlists = [], currentWatchlistId = null, onMoveStock, onCopyStock, notify } = {}) {
  const [openMenuId, setOpenMenuId] = useState(null);
  const [menuCoords, setMenuCoords] = useState(null);
  const [transferContext, setTransferContext] = useState(null);

  const toggleMenu = useCallback((event, stockId) => {
    event.stopPropagation();
    setTransferContext(null);

    setOpenMenuId((prev) => {
      const willOpen = prev !== stockId;
      if (!willOpen) {
        setMenuCoords(null);
        return null;
      }

      try {
        const MENU_WIDTH = 240;
        const MENU_ESTIMATED_HEIGHT = 320;
        const winW = typeof window !== 'undefined' ? window.innerWidth : 1024;
        const winH = typeof window !== 'undefined' ? window.innerHeight : 768;
        const scrollY = typeof window !== 'undefined' ? window.scrollY || window.pageYOffset || 0 : 0;
        const scrollX = typeof window !== 'undefined' ? window.scrollX || window.pageXOffset || 0 : 0;

        let triggerEl = event.currentTarget
          || (event.target && event.target.closest && event.target.closest('.action-menu__trigger'))
          || event.target
          || null;

        if (!triggerEl || !(triggerEl instanceof Element) || !triggerEl.classList?.contains('action-menu__trigger')) {
          const byAttr = document.querySelector(`.action-menu__trigger[data-stock-id="${stockId}"]`);
          if (byAttr) triggerEl = byAttr;
        }

        const rect = triggerEl && triggerEl.getBoundingClientRect ? triggerEl.getBoundingClientRect() : null;
        if (rect) {
          const desiredLeft = rect.left + (rect.width / 2) - (MENU_WIDTH / 2);
          const clampedLeft = Math.round(Math.max(8, Math.min(desiredLeft, winW - MENU_WIDTH - 8)));
          const pageLeft = clampedLeft + scrollX;
          let pageTop = Math.round(rect.bottom + 18 + scrollY);
          if (rect.bottom + MENU_ESTIMATED_HEIGHT + 16 > winH) {
            pageTop = Math.round(Math.max(8, rect.top - MENU_ESTIMATED_HEIGHT - 8 + scrollY));
          }
          setMenuCoords({ top: pageTop, left: pageLeft, width: MENU_WIDTH, absolute: true });
        } else {
          const clientX = event.clientX || (event.nativeEvent && event.nativeEvent.clientX) || Math.round(winW / 2);
          const clientY = event.clientY || (event.nativeEvent && event.nativeEvent.clientY) || Math.round(winH / 2);
          const desiredLeft = clientX - (MENU_WIDTH / 2);
          const clampedLeft = Math.round(Math.max(8, Math.min(desiredLeft, winW - MENU_WIDTH - 8)));
          const pageLeft = clampedLeft + scrollX;
          let pageTop = Math.round(clientY + 18 + scrollY);
          if (clientY + MENU_ESTIMATED_HEIGHT + 16 > winH) {
            pageTop = Math.round(Math.max(8, clientY - MENU_ESTIMATED_HEIGHT - 8 + scrollY));
          }
          setMenuCoords({ top: pageTop, left: pageLeft, width: MENU_WIDTH, absolute: true });
        }
      } catch (err) {
        setMenuCoords(null);
      }

      return stockId;
    });
  }, []);

  const openTransferPanel = useCallback((event, stockId, availableTargets, action) => {
    event.stopPropagation();
    if (!Array.isArray(availableTargets) || availableTargets.length === 0) {
      if (typeof notify === 'function') notify('Keine anderen Watchlists verfügbar', 'info');
      setTransferContext(null);
      return;
    }

    setTransferContext((prev) => {
      if (prev && prev.stockId === stockId && prev.action === action) {
        return null;
      }
      const defaultTarget = availableTargets[0];
      return {
        stockId,
        action,
        selectedWatchlistId: defaultTarget ? String(defaultTarget.id) : '',
      };
    });
  }, [notify]);

  const handleTransferSelectionChange = useCallback((event) => {
    event.stopPropagation();
    const { value } = event.target;
    setTransferContext((prev) => (prev ? { ...prev, selectedWatchlistId: value } : null));
  }, []);

  const handleCancelTransfer = useCallback((event) => {
    event.stopPropagation();
    setTransferContext(null);
  }, []);

  const handleConfirmTransfer = useCallback((event, stockId, availableTargets) => {
    event.stopPropagation();
    if (!transferContext || transferContext.stockId !== stockId) {
      return;
    }

    const targetWatchlist = availableTargets.find(
      (wl) => String(wl.id) === String(transferContext.selectedWatchlistId)
    );

    if (!targetWatchlist) {
      if (typeof notify === 'function') notify('Bitte eine Ziel-Watchlist auswählen.', 'warning');
      return;
    }

    if (transferContext.action === 'copy') {
      if (typeof onCopyStock === 'function') {
        onCopyStock(stockId, targetWatchlist.id);
      } else if (typeof notify === 'function') {
        notify('Kopieren wird aktuell nicht unterstützt.', 'warning');
      }
    } else if (typeof onMoveStock === 'function') {
      onMoveStock(stockId, targetWatchlist.id);
    }

    setOpenMenuId(null);
    setMenuCoords(null);
    setTransferContext(null);
  }, [transferContext, onMoveStock, onCopyStock, notify]);

  useEffect(() => {
    if (openMenuId === null) {
      if (transferContext) {
        setTransferContext(null);
      }
      return undefined;
    }

    if (transferContext && transferContext.stockId !== openMenuId) {
      setTransferContext(null);
    }

    const closeMenu = () => {
      setOpenMenuId(null);
      setMenuCoords(null);
    };

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        closeMenu();
      }
    };

    document.addEventListener('click', closeMenu);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('click', closeMenu);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenuId, transferContext]);

  useEffect(() => {
    if (!transferContext) {
      return;
    }

    const availableWatchlists = watchlists.filter((wl) => wl.id !== currentWatchlistId);
    if (availableWatchlists.length === 0) {
      setTransferContext(null);
      return;
    }

    const isValidSelection = availableWatchlists.some(
      (wl) => String(wl.id) === String(transferContext.selectedWatchlistId)
    );

    if (!isValidSelection) {
      const fallback = availableWatchlists[0];
      const fallbackId = fallback ? String(fallback.id) : '';
      if (fallbackId && fallbackId !== transferContext.selectedWatchlistId) {
        setTransferContext((prev) => (prev ? { ...prev, selectedWatchlistId: fallbackId } : prev));
      }
    }
  }, [watchlists, currentWatchlistId, transferContext]);

  return {
    openMenuId,
    setOpenMenuId,
    menuCoords,
    setMenuCoords,
    transferContext,
    setTransferContext,
    toggleMenu,
    openTransferPanel,
    handleTransferSelectionChange,
    handleCancelTransfer,
    handleConfirmTransfer,
  };
}
