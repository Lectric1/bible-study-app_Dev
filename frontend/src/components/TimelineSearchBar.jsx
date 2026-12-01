import { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X } from 'lucide-react';

export default function TimelineSearchBar({
    searchOpen,
    searchQuery,
    setSearchOpen,
    setSearchQuery,
    matchCount = null,
}) {
    const [localValue, setLocalValue] = useState(searchQuery);
    const inputRef = useRef(null);
    const debounceRef = useRef(null);

    useEffect(() => {
        setLocalValue(searchQuery);
    }, [searchQuery]);

    useEffect(() => {
        if (searchOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [searchOpen]);

    const handleInput = useCallback((e) => {
        const val = e.target.value;
        setLocalValue(val);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            setSearchQuery(val);
        }, 200);
    }, [setSearchQuery]);

    const handleClose = useCallback(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        setLocalValue('');
        setSearchQuery('');
        setSearchOpen(false);
    }, [setSearchQuery, setSearchOpen]);

    const handleKeyDown = useCallback((e) => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            handleClose();
        }
    }, [handleClose]);

    // ─── Closed: compact icon button (fits in top bar) ─────────────────────
    if (!searchOpen) {
        return (
            <button
            onClick={() => setSearchOpen(true)}
            className="flex items-center gap-1 text-xs text-muted hover:text-parchment transition-colors"
            title="Search (Ctrl+F)"
            data-testid="search-toggle"
            >
            <Search size={13} />
            </button>
        );
    }

    // ─── Open: inline input (fits in top bar) ──────────────────────────────
    return (
        <div className="flex items-center gap-1">
        <Search size={12} className="text-muted shrink-0" />
        <input
        ref={inputRef}
        type="text"
        value={localValue}
        onChange={handleInput}
        onKeyDown={handleKeyDown}
        placeholder='Search… (kind:person, "phrase")'
    className="bg-transparent text-xs text-parchment placeholder:text-muted/50 focus:outline-none w-full"
    data-testid="search-input"
    />
    {matchCount != null && (
        <span className="text-micro text-muted whitespace-nowrap">
        {matchCount}
        </span>
    )}
    <button
    onClick={handleClose}
    className="p-0.5 rounded text-muted hover:text-parchment transition-colors"
    title="Close search (Esc)"
    >
    <X size={11} />
    </button>
    </div>
    );
}
