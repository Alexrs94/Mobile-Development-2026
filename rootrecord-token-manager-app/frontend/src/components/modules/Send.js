import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, ShieldCheck, AlertTriangle, Eye, BookUser, Check } from "lucide-react";
import { useWallet } from "../../contexts/WalletContext";
import PageHeader from "../ui/PageHeader";
import NetworkPill from "../ui/NetworkPill";
import { useToast } from "../ui/Toast";
import {
  buildSolTransferTx, fetchSolBalance, isValidPubkey,
} from "../../lib/solana";
import { listContacts } from "../../lib/api";
import { formatSol, lamportsToSol, shortAddr, solToLamports } from "../../lib/format";

const STEPS = ["amount", "review", "sent"];

export default function Send() {
  const nav = useNavigate();
  const toast = useToast();
  const { pubkey, network, connection, canSign, signAndSend } = useWallet();
  const [step, setStep] = useState("amount");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [contacts, setContacts] = useState([]);
  const [balanceLamports, setBalanceLamports] = useState(0);
  const [busy, setBusy] = useState(false);
  const [signature, setSignature] = useState("");
  const [error, setError] = useState("");
  const [showContacts, setShowContacts] = useState(false);

  useEffect(() => {
    (async () => {
      try { const lamports = await fetchSolBalance(connection, pubkey); setBalanceLamports(lamports); } catch { /* ignore */ }
      try { const { data } = await listContacts(pubkey); setContacts(data || []); } catch { /* ignore */ }
    })();
  }, [pubkey, connection]);

  const lamportsAmount = useMemo(() => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return solToLamports(n);
  }, [amount]);

  const feeReserve = 5000; // ~0.000005 SOL reserved for fee
  const insufficient = lamportsAmount + feeReserve > balanceLamports;

  const validTo = isValidPubkey(to.trim());
  const canProceed = validTo && lamportsAmount > 0 && !insufficient && to.trim() !== pubkey;

  const onContinue = () => {
    setError("");
    if (!validTo) return setError("Recipient address is not a valid Solana public key.");
    if (lamportsAmount <= 0) return setError("Amount must be greater than 0.");
    if (insufficient) return setError("Not enough SOL to cover amount + network fee.");
    if (to.trim() === pubkey) return setError("Cannot send to your own address.");
    setStep("review");
  };

  const onConfirm = async () => {
    setBusy(true); setError("");
    try {
      if (!canSign) throw new Error("You're in Watch mode. Connect Phantom to sign transactions.");
      const tx = await buildSolTransferTx(connection, pubkey, to.trim(), lamportsAmount);
      const sig = await signAndSend(tx);
      setSignature(String(sig));
      setStep("sent");
      toast.success("Transaction sent");
    } catch (e) {
      const msg = e?.message || "Failed to send transaction.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const onMax = () => {
    const maxLamports = Math.max(0, balanceLamports - feeReserve);
    const sol = lamportsToSol(maxLamports);
    setAmount(sol ? String(sol.toFixed(6)).replace(/0+$/, "").replace(/\.$/, "") : "");
  };

  const explorerUrl = (sig) => {
    const cluster = network === "mainnet-beta" ? "" : `?cluster=${network}`;
    return `https://explorer.solana.com/tx/${sig}${cluster}`;
  };

  return (
    <div className="page-shell" data-testid="send-screen">
      <PageHeader
        title="Send SOL"
        subtitle={`From ${shortAddr(pubkey)}`}
        right={<NetworkPill network={network} />}
      />

      <div className="px-4 pt-4 space-y-3">
        {!canSign && (
          <div className="card p-3 text-sm flex items-start gap-2 border border-amber/30 bg-amber/5 text-amber" data-testid="watch-mode-warning">
            <Eye size={16} className="mt-0.5" />
            <span>
              You're watching a read-only address. To send, disconnect and reconnect with Phantom.
            </span>
          </div>
        )}

        <StepDots step={step} />

        {step === "amount" && (
          <div className="space-y-3" data-testid="send-step-amount">
            <div>
              <label className="label" htmlFor="send-to">Recipient</label>
              <div className="relative">
                <input
                  id="send-to"
                  className="input mono text-[13px] pr-12"
                  placeholder="Solana public key"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  data-testid="send-to-input"
                />
                <button
                  type="button"
                  onClick={() => setShowContacts((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-ink-secondary hover:bg-white/5"
                  aria-label="Open address book"
                  data-testid="send-contacts-toggle"
                >
                  <BookUser size={18} />
                </button>
              </div>
              {to && !validTo && (
                <div className="text-xs text-rose mt-1" data-testid="send-to-invalid">Not a valid Solana address.</div>
              )}
              {showContacts && (
                <div className="card mt-2 divide-y divide-white/5" data-testid="send-contacts-list">
                  {contacts.length === 0 && (
                    <div className="p-3 text-sm text-ink-tertiary">No contacts yet.</div>
                  )}
                  {contacts.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => { setTo(c.address); setShowContacts(false); }}
                      className="w-full flex items-center justify-between p-3 text-left hover:bg-white/5 transition-colors"
                      data-testid={`send-contact-${c.id}`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink-primary truncate">{c.label}</div>
                        <div className="mono text-[11px] text-ink-tertiary truncate">{c.address}</div>
                      </div>
                      <Check size={16} className="text-phos opacity-60" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="label" htmlFor="send-amount">Amount (SOL)</label>
                <button type="button" onClick={onMax} className="text-xs text-phos hover:text-phos/80 mono uppercase tracking-widest" data-testid="send-max-btn">
                  Max
                </button>
              </div>
              <input
                id="send-amount"
                className="input mono text-[20px]"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                data-testid="send-amount-input"
              />
              <div className="flex items-center justify-between text-xs text-ink-tertiary mt-1">
                <span>Balance: <span className="mono text-ink-secondary">{formatSol(balanceLamports, 4)} SOL</span></span>
                <span>Fee reserve: <span className="mono">~0.000005 SOL</span></span>
              </div>
              {insufficient && (
                <div className="text-xs text-rose mt-1" data-testid="send-insufficient">Insufficient balance.</div>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 text-sm text-rose bg-rose/5 border border-rose/30 rounded-xl p-3" data-testid="send-error-amount">
                <AlertTriangle size={16} className="mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              className="btn btn-primary w-full"
              onClick={onContinue}
              disabled={!canProceed || !canSign}
              data-testid="send-continue-btn"
            >
              <ArrowUpRight size={16} /> Review transfer
            </button>
          </div>
        )}

        {step === "review" && (
          <div className="signing-bg rounded-2xl p-4 border border-phos/25 shadow-phos" data-testid="send-step-review">
            <div className="flex items-center gap-2 text-phos mono text-xs uppercase tracking-widest">
              <ShieldCheck size={14} /> Confirm & sign
            </div>
            <div className="mt-4 space-y-3">
              <Row label="You send">
                <span className="mono text-ink-primary text-lg font-bold">{amount} SOL</span>
              </Row>
              <Row label="To">
                <span className="mono text-ink-primary text-sm break-all text-right">{to}</span>
              </Row>
              <Row label="Network">
                <NetworkPill network={network} />
              </Row>
              <Row label="Network fee">
                <span className="mono text-ink-secondary text-sm">~0.000005 SOL</span>
              </Row>
            </div>
            {error && (
              <div className="mt-3 flex items-start gap-2 text-sm text-rose bg-rose/5 border border-rose/30 rounded-xl p-3" data-testid="send-error-review">
                <AlertTriangle size={16} className="mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button className="btn btn-secondary" onClick={() => setStep("amount")} disabled={busy} data-testid="send-back-btn">
                Back
              </button>
              <button className="btn btn-primary" onClick={onConfirm} disabled={busy} data-testid="send-confirm-btn">
                {busy ? "Signing…" : "Sign & send"}
              </button>
            </div>
            <div className="mt-3 text-[11px] text-ink-tertiary">
              Your wallet app will open to approve this transaction. RootRecord never sees your keys.
            </div>
          </div>
        )}

        {step === "sent" && (
          <div className="card p-6 text-center" data-testid="send-step-sent">
            <div className="mx-auto w-14 h-14 rounded-full bg-phos/15 border border-phos/40 text-phos flex items-center justify-center pulse-phos">
              <Check size={28} />
            </div>
            <div className="mt-4 font-heading text-xl font-bold text-ink-primary">Sent</div>
            <div className="text-sm text-ink-secondary mt-1">Your transfer was submitted to the network.</div>
            <div className="mt-4 card p-3 text-left bg-bg-elevated">
              <div className="label">Signature</div>
              <div className="mono text-[11px] text-ink-primary break-all">{signature}</div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <a className="btn btn-secondary" href={explorerUrl(signature)} target="_blank" rel="noreferrer" data-testid="send-view-explorer">
                View on Explorer
              </a>
              <button className="btn btn-primary" onClick={() => { setStep("amount"); setAmount(""); setTo(""); setSignature(""); }} data-testid="send-another-btn">
                Send another
              </button>
            </div>
            <button className="mt-3 text-xs text-ink-tertiary hover:text-ink-secondary" onClick={() => nav("/dashboard")} data-testid="send-done-btn">
              Back to dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-white/5 last:border-b-0">
      <span className="label mt-1 mb-0 flex-shrink-0">{label}</span>
      <div className="flex-1 text-right min-w-0">{children}</div>
    </div>
  );
}

function StepDots({ step }) {
  const i = STEPS.indexOf(step);
  return (
    <div className="flex items-center gap-1.5" data-testid="send-stepdots">
      {STEPS.map((s, idx) => (
        <span
          key={s}
          className={`h-1.5 rounded-full transition-all ${
            idx === i ? "w-8 bg-phos" : idx < i ? "w-4 bg-phos/40" : "w-4 bg-white/10"
          }`}
        />
      ))}
    </div>
  );
}
