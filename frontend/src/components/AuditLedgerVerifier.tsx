import React, { useState, useEffect } from 'react';
import type { AuditLedgerBlock } from '../types';
import { apiFetch } from '../lib/api';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  ArrowRight,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Database,
  FileCode,
} from 'lucide-react';

export const AuditLedgerVerifier: React.FC = () => {
  const [blocks, setBlocks] = useState<AuditLedgerBlock[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifyResult, setVerifyResult] = useState<any | null>(null);
  const [tamperResult, setTamperResult] = useState<any | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBlock, setSelectedBlock] = useState<AuditLedgerBlock | null>(null);

  const fetchLedger = async () => {
    try {
      setLoading(true);
      const data = await apiFetch<AuditLedgerBlock[]>('/api/v1/audit/ledger?limit=60');
      setBlocks(data);
      if (data.length > 0 && !selectedBlock) {
        setSelectedBlock(data[0]);
      }
    } catch (err: any) {
      console.warn('Failed to load ledger:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedger();
  }, []);

  // 1. Full Cryptographic Verification Check
  const handleVerifyLedger = async () => {
    try {
      setVerifying(true);
      setTamperResult(null);
      const data = await apiFetch<any>('/api/v1/audit/verify', {
        method: 'POST',
      });
      setVerifyResult(data);
    } catch (err: any) {
      setVerifyResult({ valid: false, error: err.message });
    } finally {
      setVerifying(false);
    }
  };

  // 2. Simulate Ledger Tampering (Demonstrate instantaneous detection)
  const handleSimulateTamper = async () => {
    try {
      setVerifying(true);
      setVerifyResult(null);
      const data = await apiFetch<any>('/api/v1/audit/simulate-tamper', {
        method: 'POST',
      });
      setTamperResult(data);
    } catch (err: any) {
      setTamperResult({ error: err.message });
    } finally {
      setVerifying(false);
    }
  };

  const filteredBlocks = blocks.filter((b) => {
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      return (
        b.record_id.toLowerCase().includes(q) ||
        b.event_type.toLowerCase().includes(q) ||
        b.actor.toLowerCase().includes(q) ||
        b.current_hash.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="flex flex-col h-full bg-[#02140d] text-[#eafff3] overflow-y-auto p-4 space-y-4 font-sans animate-fade-in">
      {/* Top Header & Actions */}
      <div className="border-b border-[#133e2d] pb-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <Lock className="w-5 h-5 text-[#2bd598]" />
            <h2 className="text-base font-bold text-[#2bd598]">
              Cryptographic Audit Ledger Verification (SHA-256 Hash Chain)
            </h2>
          </div>
          <p className="text-xs text-[#8db29f] mt-0.5">
            Tamper-evident immutable ledger linking incidents, AI predictions, safety gate evaluations, and signed pump actuations.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2">
          {/* Verify Entire Ledger Button */}
          <button
            onClick={handleVerifyLedger}
            disabled={verifying}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0b4b34] hover:bg-[#106647] disabled:opacity-50 text-[#eafff3] border border-[#2bd598]/40 rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            {verifying ? (
              <Clock className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-[#2bd598]" />
            )}
            <span>Verify Entire Ledger</span>
          </button>

          {/* Simulate Ledger Tampering Button (Step 3.4.4) */}
          <button
            onClick={handleSimulateTamper}
            disabled={verifying}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-white" />
            <span>Simulate Ledger Tampering</span>
          </button>
        </div>
      </div>

      {/* Verification Results Banner */}
      {verifyResult && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs animate-fade-in ${
            verifyResult.valid
              ? 'bg-emerald-500/15 border-emerald-400/40 text-[#34d399]'
              : 'bg-red-500/15 border-red-400/40 text-[#f87171]'
          }`}
        >
          <div className="flex items-center space-x-2.5">
            {verifyResult.valid ? (
              <CheckCircle2 className="w-5 h-5 text-[#34d399] shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-[#f87171] shrink-0" />
            )}
            <div>
              <span className="font-bold text-sm">
                {verifyResult.valid
                  ? `✓ Cryptographic Integrity Verified: ${verifyResult.verified_blocks} Blocks Validated`
                  : '✗ Chain Integrity Failure Detected!'}
              </span>
              <p className="text-[11px] opacity-90 mt-0.5">
                {verifyResult.valid
                  ? 'All SHA-256 block hashes and chronological linkages match Genesis baseline perfectly.'
                  : `Tampering detected at block: ${verifyResult.tampered_record_id || 'Unknown'}. Hash mismatch!`}
              </p>
            </div>
          </div>
          <button
            onClick={() => setVerifyResult(null)}
            className="text-xs underline hover:text-[#eafff3] ml-3 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tamper Simulation Demonstration Banner */}
      {tamperResult && (
        <div className="p-4 rounded-xl border bg-red-500/15 border-red-400/45 text-[#fca5a5] space-y-2 shadow-sm animate-fade-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 font-black text-sm text-[#f87171]">
              <ShieldAlert className="w-5 h-5 text-[#f87171] shrink-0 animate-bounce" />
              <span>🚨 Intentional Tamper Injection Detected Instantaneously!</span>
            </div>
            <button
              onClick={() => setTamperResult(null)}
              className="text-xs underline hover:text-[#eafff3] cursor-pointer"
            >
              Dismiss
            </button>
          </div>

          <p className="text-xs text-[#eafff3] leading-relaxed font-sans">
            {tamperResult.message}
          </p>

          <div className="bg-[#041911] p-2.5 rounded-lg border border-red-400/35 font-mono text-[11px] space-y-1">
            <div className="text-[#f87171] font-bold">
              Corrupted Block: {tamperResult.tampered_block} (Block #{tamperResult.tampered_index})
            </div>
            <div className="text-[#8db29f] truncate">
              Linkage Status: BROKEN HASH CHAIN at Index {tamperResult.tampered_index}
            </div>
            <div className="text-[#8db29f]">
              Integrity Valid: <strong className="text-[#f87171]">FALSE</strong>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Ledger Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
        {/* Left Column: Blocks Hash-Chain List */}
        <div className="lg:col-span-7 bg-[#062218] border border-[#133e2d] rounded-2xl p-4 flex flex-col space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Database className="w-4 h-4 text-[#2bd598]" />
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#2bd598]">
                Recent Audit Blocks ({filteredBlocks.length} / {blocks.length})
              </h3>
            </div>

            <button
              onClick={fetchLedger}
              className="text-[#8db29f] hover:text-[#2bd598] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#2bd598]' : ''}`} />
            </button>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#8db29f]" />
            <input
              type="text"
              placeholder="Search Record ID, Event Type, Actor, or Hash..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#041911] border border-[#133e2d] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#eafff3] placeholder-[#6b8e7b] focus:outline-none focus:border-[#2bd598]"
            />
          </div>

          {/* Blocks List */}
          <div className="flex-1 overflow-y-auto space-y-2 max-h-[460px] pr-1">
            {filteredBlocks.map((block) => {
              const isSelected = block.record_id === selectedBlock?.record_id;
              return (
                <div
                  key={block.record_id}
                  onClick={() => setSelectedBlock(block)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-[#0b4b34]/45 border-[#2bd598] shadow-xs ring-1 ring-[#2bd598]/60'
                      : 'bg-[#041911] border-[#133e2d] hover:bg-[#0a3022]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs font-mono text-[#2bd598]">
                      {block.record_id}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-[#2bd598]/15 text-[#2bd598] border border-[#2bd598]/30 truncate max-w-[150px]">
                      {block.event_type}
                    </span>
                  </div>

                  {/* Previous -> Current Hash Linkage Display (Step 3.4.4) */}
                  <div className="bg-[#02140d] p-2 rounded-lg border border-[#133e2d] font-mono text-[10px] space-y-1">
                    <div className="flex items-center space-x-1.5 text-[#8db29f] truncate">
                      <span className="text-[#8db29f] shrink-0">Prev:</span>
                      <span className="truncate">{block.previous_hash}</span>
                    </div>
                    <div className="flex items-center space-x-1 text-[#34d399] truncate">
                      <ArrowRight className="w-2.5 h-2.5 shrink-0" />
                      <span className="text-[#8db29f] shrink-0">Hash:</span>
                      <span className="truncate font-bold">{block.current_hash}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-[#8db29f] mt-1.5">
                    <span>Actor: <strong className="text-[#eafff3]">{block.actor}</strong></span>
                    <span>{block.timestamp}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Block Payload & Inspector */}
        <div className="lg:col-span-5 bg-[#062218] border border-[#133e2d] rounded-2xl p-4 flex flex-col justify-between shadow-xs">
          {selectedBlock ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#133e2d] pb-2">
                <div className="flex items-center space-x-2">
                  <FileCode className="w-4 h-4 text-[#2bd598]" />
                  <h3 className="font-bold text-xs uppercase tracking-wider text-[#2bd598]">
                    Block Payload Inspector
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-[#8db29f] bg-[#041911] border border-[#133e2d] px-2 py-0.5 rounded">
                  {selectedBlock.record_id}
                </span>
              </div>

              {/* Block Metadata */}
              <div className="space-y-2 text-xs bg-[#041911] p-3 rounded-xl border border-[#133e2d] font-mono text-[11px]">
                <div>
                  <span className="text-[#8db29f] block text-[10px]">EVENT TYPE</span>
                  <span className="text-[#eafff3] font-bold">{selectedBlock.event_type}</span>
                </div>
                <div>
                  <span className="text-[#8db29f] block text-[10px]">AUTHORIZED ACTOR</span>
                  <span className="text-[#2bd598] font-semibold">{selectedBlock.actor}</span>
                </div>
                <div>
                  <span className="text-[#8db29f] block text-[10px]">ASSOCIATED INCIDENT</span>
                  <span className="text-[#eafff3]">{selectedBlock.incident_id}</span>
                </div>
                <div>
                  <span className="text-[#8db29f] block text-[10px]">TIMESTAMP</span>
                  <span className="text-[#8db29f]">{selectedBlock.timestamp}</span>
                </div>
              </div>

              {/* SHA-256 Hashes */}
              <div className="space-y-2 text-xs bg-[#041911] p-3 rounded-xl border border-[#133e2d] font-mono text-[10px]">
                <div>
                  <span className="text-[#8db29f] block">PREVIOUS BLOCK HASH</span>
                  <span className="text-[#8db29f] break-all">{selectedBlock.previous_hash}</span>
                </div>
                <div className="pt-1 border-t border-[#133e2d]">
                  <span className="text-[#34d399] block font-bold">CURRENT BLOCK SHA-256 HASH</span>
                  <span className="text-[#34d399] break-all font-bold">{selectedBlock.current_hash}</span>
                </div>
              </div>

              {/* Payload JSON */}
              <div className="space-y-1">
                <span className="text-[10px] text-[#8db29f] uppercase font-mono block">
                  Immutable Payload Body
                </span>
                <div className="bg-[#041911] p-3 rounded-xl border border-[#133e2d] text-[11px] font-mono text-[#cbe4d6] overflow-x-auto max-h-40">
                  <pre>{JSON.stringify(JSON.parse(selectedBlock.payload_json || '{}'), null, 2)}</pre>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-[#8db29f]">
              Select an audit block to inspect its cryptographic payload.
            </div>
          )}

          <div className="pt-3 border-t border-[#133e2d] text-[10px] text-[#8db29f] flex items-center justify-between">
            <span>Model Version: {selectedBlock?.model_version || 'fusion-sim-1.0'}</span>
            <span className="text-[#34d399] font-semibold">Unbroken Ledger Chain</span>
          </div>
        </div>
      </div>
    </div>
  );
};
