import { useState } from 'react';
import { X, Printer } from 'lucide-react';

export default function PrintDialog({ doc, onConfirm, onCancel }) {
    const [blackAndWhite, setBlackAndWhite] = useState(false);
    const [includeDerivation, setIncludeDerivation] = useState(false);
    const [selectedTracks, setSelectedTracks] = useState(null); // null = all

    const tracks = doc.display?.tracks || [];

    const toggleTrack = (id) => {
        setSelectedTracks((prev) => {
            const current = prev || tracks.map((t) => t.id);
            return current.includes(id)
                ? current.filter((t) => t !== id)
                : [...current, id];
        });
    };

    const handlePrint = async () => {
        const options = {
            blackAndWhite,
            trackFilter: selectedTracks,
            includeDerivation,
        };
        onConfirm(options);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-panel border border-rule rounded shadow-lg w-80">
                <div className="flex items-center justify-between px-4 py-2 border-b border-rule">
                    <span className="text-xs text-parchment font-display">Export as PDF</span>
                    <button onClick={onCancel} className="text-muted hover:text-parchment">
                        <X size={14} />
                    </button>
                </div>

                <div className="px-4 py-3 space-y-3">
                    <label className="flex items-center gap-2 text-xs text-parchment cursor-pointer">
                        <input
                            type="checkbox"
                            checked={blackAndWhite}
                            onChange={(e) => setBlackAndWhite(e.target.checked)}
                            className="accent-amber-700"
                        />
                        Black &amp; white
                    </label>

                    <label className="flex items-center gap-2 text-xs text-parchment cursor-pointer">
                        <input
                            type="checkbox"
                            checked={includeDerivation}
                            onChange={(e) => setIncludeDerivation(e.target.checked)}
                            className="accent-amber-700"
                        />
                        Include derivation appendix
                    </label>

                    {tracks.length > 0 && (
                        <div>
                            <div className="text-micro text-muted uppercase tracking-wide mb-1">Tracks</div>
                            <div className="space-y-1">
                                {tracks.map((t) => (
                                    <label key={t.id} className="flex items-center gap-2 text-xs text-parchment cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={selectedTracks === null || selectedTracks.includes(t.id)}
                                            onChange={() => toggleTrack(t.id)}
                                            className="accent-amber-700"
                                        />
                                        <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: t.color }} />
                                        {t.label}
                                    </label>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className="px-4 py-2 border-t border-rule flex justify-end gap-2">
                    <button
                        onClick={onCancel}
                        className="text-xs text-muted hover:text-parchment px-2 py-1"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handlePrint}
                        className="text-xs text-parchment bg-brass/10 hover:bg-brass/20 border border-rule rounded px-3 py-1 flex items-center gap-1"
                    >
                        <Printer size={12} />
                        Generate PDF
                    </button>
                </div>
            </div>
        </div>
    );
}
