"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

interface ChatbotResult {
  perceived_intent: string;
  intent_reason: string;
  chosen_action: string;
  decision_reason: string;
  response: string;
}

interface NegotiationResult {
  buyer_offer: number;
  seller_offer: number;
  rounds: number;
  max_rounds: number;
  agreed_price: number;
  transcript: string[];
}

export default function AgentsPage() {
  const [userInput, setUserInput] = useState("Can you suggest a pricing adjustment for my product?");
  const [chatbotResult, setChatbotResult] = useState<ChatbotResult | null>(null);
  const [chatbotLoading, setChatbotLoading] = useState(false);

  const [buyerOffer, setBuyerOffer] = useState(70);
  const [sellerOffer, setSellerOffer] = useState(100);
  const [maxRounds, setMaxRounds] = useState(8);
  const [negotiationResult, setNegotiationResult] = useState<NegotiationResult | null>(null);
  const [negotiationLoading, setNegotiationLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const runChatbot = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setChatbotLoading(true);

    try {
      const response = await fetch("/api/agents/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userInput }),
      });

      const data = (await response.json()) as {
        result?: ChatbotResult;
        error?: string;
      };

      if (!response.ok || !data.result) {
        throw new Error(data.error ?? "Unable to run chatbot agent.");
      }

      setChatbotResult(data.result);
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "Unexpected chatbot error.");
    } finally {
      setChatbotLoading(false);
    }
  };

  const runNegotiation = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNegotiationLoading(true);

    try {
      const response = await fetch("/api/agents/negotiation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ buyerOffer, sellerOffer, maxRounds }),
      });

      const data = (await response.json()) as {
        result?: NegotiationResult;
        error?: string;
      };

      if (!response.ok || !data.result) {
        throw new Error(data.error ?? "Unable to run negotiation agent.");
      }

      setNegotiationResult(data.result);
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "Unexpected negotiation error.");
    } finally {
      setNegotiationLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-12 text-slate-100">
      <div className="mx-auto w-full max-w-6xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-cyan-400">Agent Studio</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">Chatbot and Multi-Agent UI</h1>
            <p className="mt-2 text-slate-300">
              Run both agent experiments directly from the browser using your Python LangGraph scripts.
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Requires GEMINI_API_KEY or GOOGLE_API_KEY in your environment.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-cyan-400 hover:text-cyan-300"
          >
            Back to Home
          </Link>
        </div>

        {error ? (
          <div className="mb-6 rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
            <h2 className="text-xl font-semibold">Single Chatbot Agent</h2>
            <p className="mt-2 text-sm text-slate-300">
              Demonstrates perception, decision, and action for one user prompt.
            </p>

            <form onSubmit={runChatbot} className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-slate-200">
                User Input
                <textarea
                  value={userInput}
                  onChange={(event) => setUserInput(event.target.value)}
                  className="mt-2 min-h-28 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-400 transition focus:ring-2"
                  placeholder="Ask about pricing, sentiment, or a general question"
                  required
                />
              </label>

              <button
                type="submit"
                disabled={chatbotLoading}
                className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {chatbotLoading ? "Running..." : "Run Chatbot Agent"}
              </button>
            </form>

            {chatbotResult ? (
              <div className="mt-6 space-y-3 rounded-lg border border-slate-700 bg-slate-950/70 p-4 text-sm">
                <p>
                  <span className="text-slate-400">Perceived intent:</span> {chatbotResult.perceived_intent}
                </p>
                <p>
                  <span className="text-slate-400">Intent reason:</span> {chatbotResult.intent_reason}
                </p>
                <p>
                  <span className="text-slate-400">Chosen action:</span> {chatbotResult.chosen_action}
                </p>
                <p>
                  <span className="text-slate-400">Decision reason:</span> {chatbotResult.decision_reason}
                </p>
                <div>
                  <p className="mb-2 text-slate-400">Final response:</p>
                  <p className="rounded bg-slate-900 px-3 py-2 leading-relaxed text-slate-100">
                    {chatbotResult.response}
                  </p>
                </div>
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
            <h2 className="text-xl font-semibold">Buyer vs Seller Multi-Agent</h2>
            <p className="mt-2 text-sm text-slate-300">
              Simulates iterative negotiation until agreement or max rounds reached.
            </p>

            <form onSubmit={runNegotiation} className="mt-5 grid gap-4">
              <label className="block text-sm font-medium text-slate-200">
                Buyer Initial Offer
                <input
                  type="number"
                  min={1}
                  value={buyerOffer}
                  onChange={(event) => setBuyerOffer(Number(event.target.value))}
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-400 transition focus:ring-2"
                />
              </label>

              <label className="block text-sm font-medium text-slate-200">
                Seller Initial Offer
                <input
                  type="number"
                  min={1}
                  value={sellerOffer}
                  onChange={(event) => setSellerOffer(Number(event.target.value))}
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-400 transition focus:ring-2"
                />
              </label>

              <label className="block text-sm font-medium text-slate-200">
                Max Rounds
                <input
                  type="number"
                  min={1}
                  value={maxRounds}
                  onChange={(event) => setMaxRounds(Number(event.target.value))}
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-400 transition focus:ring-2"
                />
              </label>

              <button
                type="submit"
                disabled={negotiationLoading}
                className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {negotiationLoading ? "Negotiating..." : "Run Negotiation"}
              </button>
            </form>

            {negotiationResult ? (
              <div className="mt-6 rounded-lg border border-slate-700 bg-slate-950/70 p-4 text-sm">
                <p>
                  <span className="text-slate-400">Final agreed price:</span> {negotiationResult.agreed_price}
                </p>
                <p>
                  <span className="text-slate-400">Rounds used:</span> {negotiationResult.rounds} / {negotiationResult.max_rounds}
                </p>
                <p className="mt-3 mb-2 text-slate-400">Transcript</p>
                <div className="max-h-56 space-y-2 overflow-y-auto rounded bg-slate-900 p-3">
                  {negotiationResult.transcript.map((line, index) => (
                    <p key={`${index}-${line}`} className="text-slate-100">
                      - {line}
                    </p>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </main>
  );
}
