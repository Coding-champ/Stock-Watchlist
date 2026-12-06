import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiJson } from '../hooks/useApiQuery';
import { queryKeys } from '../utils/queryKeys';
import './StockSearchBar.css';

function StockSearchBar({ onStockSelect, placeholder = 'Aktie suchen...' }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const searchRef = useRef(null);
  const resultsRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      setDropdownOpen(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
      setDropdownOpen(true);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const searchQueryHook = useQuery(
    queryKeys.stocks.search(debouncedQuery, 10),
    ({ signal }) => apiJson(`/stocks/search-db/?q=${encodeURIComponent(debouncedQuery)}&limit=10`, { signal }),
    {
      enabled: Boolean(debouncedQuery),
      staleTime: 30 * 1000,
      refetchOnWindowFocus: false,
    }
  );

  const searchResults = useMemo(
    () => (Array.isArray(searchQueryHook.data) ? searchQueryHook.data : []),
    [searchQueryHook.data]
  );

  const isSearching = Boolean(searchQuery.trim()) && (searchQuery.trim() !== debouncedQuery || searchQueryHook.isFetching);
  const showResults = dropdownOpen && Boolean(debouncedQuery);

  useEffect(() => {
    function handleClickOutside(event) {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setDropdownOpen(false);
        setSelectedIndex(-1);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (selectedIndex >= 0 && resultsRef.current) {
      const selectedElement = resultsRef.current.children[selectedIndex];
      if (selectedElement) {
        selectedElement.scrollIntoView({
          block: 'nearest',
          behavior: 'smooth',
        });
      }
    }
  }, [selectedIndex]);

  const handleSelectStock = (stock) => {
    if (onStockSelect) {
      onStockSelect(stock);
    }
    setSearchQuery('');
    setDebouncedQuery('');
    setDropdownOpen(false);
    setSelectedIndex(-1);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e) => {
    if (!showResults || searchResults.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) => (prev < searchResults.length - 1 ? prev + 1 : prev));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && searchResults[selectedIndex]) {
          handleSelectStock(searchResults[selectedIndex]);
        }
        break;
      case 'Escape':
        setDropdownOpen(false);
        setSelectedIndex(-1);
        break;
      default:
        break;
    }
  };

  const handleInputChange = (e) => {
    setSearchQuery(e.target.value);
    setSelectedIndex(-1);
  };

  const highlightMatch = (text, query) => {
    if (!text || !query) return text;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, index) => (
      part.toLowerCase() === query.toLowerCase() ? <mark key={index}>{part}</mark> : part
    ));
  };

  return (
    <div className="stock-search" ref={searchRef}>
      <div className="stock-search__input-wrapper">
        <svg
          className="stock-search__icon"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>

        <input
          ref={inputRef}
          type="text"
          className="stock-search__input"
          placeholder={placeholder}
          value={searchQuery}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => searchResults.length > 0 && setDropdownOpen(true)}
          role="combobox"
          aria-label="Aktien durchsuchen"
          aria-autocomplete="list"
          aria-controls="search-results"
          aria-expanded={showResults && searchResults.length > 0}
        />

        {isSearching && (
          <div className="stock-search__spinner">
            <div className="spinner spinner--small" />
          </div>
        )}

        {searchQuery && !isSearching && (
          <button
            type="button"
            className="stock-search__clear"
            onClick={() => {
              setSearchQuery('');
              setDebouncedQuery('');
              setDropdownOpen(false);
              inputRef.current?.focus();
            }}
            aria-label="Suche löschen"
          >
            ×
          </button>
        )}
      </div>

      {showResults && searchResults.length > 0 && (
        <ul
          id="search-results"
          className="stock-search__results"
          ref={resultsRef}
          role="listbox"
        >
          {searchResults.map((stock, index) => (
            <li
              key={stock.id}
              className={`stock-search__result-item ${index === selectedIndex ? 'is-selected' : ''}`}
              onClick={() => handleSelectStock(stock)}
              role="option"
              aria-selected={index === selectedIndex}
            >
              <div className="stock-search__result-main">
                <span className="stock-search__result-ticker">
                  {highlightMatch(stock.ticker_symbol, searchQuery)}
                </span>
                <span className="stock-search__result-name">
                  {highlightMatch(stock.name, searchQuery)}
                </span>
              </div>
              <div className="stock-search__result-meta">
                {stock.isin && (
                  <span className="stock-search__result-isin">
                    ISIN: {highlightMatch(stock.isin, searchQuery)}
                  </span>
                )}
                {stock.wkn && (
                  <span className="stock-search__result-wkn">
                    WKN: {highlightMatch(stock.wkn, searchQuery)}
                  </span>
                )}
                {stock.sector && (
                  <span className="stock-search__result-sector">
                    {stock.sector}
                  </span>
                )}
              </div>
              {stock.latest_data?.current_price && (
                <div className="stock-search__result-price">
                  {new Intl.NumberFormat('de-DE', {
                    style: 'currency',
                    currency: stock.currency || 'USD',
                  }).format(stock.latest_data.current_price)}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {showResults && searchQuery && !isSearching && searchResults.length === 0 && (
        <div className="stock-search__no-results">
          <p>Keine Aktien gefunden für "{searchQuery}"</p>
        </div>
      )}
    </div>
  );
}

export default StockSearchBar;
