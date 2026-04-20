import json
import os
import argparse
from typing import Literal, TypedDict

import google.generativeai as genai
from langgraph.graph import END, START, StateGraph
from dotenv import load_dotenv

load_dotenv()


class NegotiationState(TypedDict):
    buyer_offer: int
    seller_offer: int
    turn: Literal["buyer", "seller", "done"]
    rounds: int
    max_rounds: int
    agreed_price: int
    transcript: list[str]


def _get_model() -> genai.GenerativeModel:
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise RuntimeError(
            "Missing Gemini API key. Set GEMINI_API_KEY in your environment."
        )

    genai.configure(api_key=api_key)
    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    return genai.GenerativeModel(model_name=model_name)


def _model_candidates() -> list[str]:
    configured = os.getenv("GEMINI_MODEL")
    candidates: list[str] = []

    if configured:
        candidates.append(configured)

    for candidate in ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-1.5-flash"]:
        if candidate not in candidates:
            candidates.append(candidate)

    return candidates


def _generate_content_with_fallback(prompt: str):
    _get_model()
    last_error: Exception | None = None

    for model_name in _model_candidates():
        try:
            model = genai.GenerativeModel(model_name=model_name)
            return model.generate_content(prompt)
        except Exception as error:  # pragma: no cover - external API behavior
            message = str(error)
            last_error = error if isinstance(error, Exception) else Exception(message)
            if "no longer available" in message or "404" in message:
                continue
            raise

    if last_error is not None:
        raise RuntimeError(
            "Unable to use configured Gemini model. Set GEMINI_MODEL to an available model."
        ) from last_error

    raise RuntimeError("No Gemini model candidates configured.")


def _extract_json_block(text: str) -> dict:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        cleaned = cleaned.replace("json\n", "", 1).strip()
    return json.loads(cleaned)


def _bounded_offer(value: int, low: int = 1, high: int = 10_000) -> int:
    return max(low, min(high, value))


def buyer_agent(state: NegotiationState) -> NegotiationState:
    prompt = f"""
You are the BUYER agent in a negotiation.
Your goal is to minimize final price while reaching agreement quickly.

Return ONLY valid JSON with keys:
- proposed_offer: integer
- rationale: short sentence
- accept: true or false

Current state:
- buyer_offer: {state['buyer_offer']}
- seller_offer: {state['seller_offer']}
- rounds_used: {state['rounds']}
- rounds_limit: {state['max_rounds']}
"""

    data = _extract_json_block(_generate_content_with_fallback(prompt).text)
    accept = bool(data.get("accept", False))
    proposed_offer = _bounded_offer(int(data.get("proposed_offer", state["buyer_offer"])))
    rationale = str(data.get("rationale", "Buyer updates proposal."))

    if accept or state["seller_offer"] <= proposed_offer:
        state["agreed_price"] = state["seller_offer"]
        state["turn"] = "done"
        state["transcript"].append(
            f"Buyer accepts seller offer {state['seller_offer']} ({rationale})"
        )
        return state

    state["buyer_offer"] = proposed_offer
    state["turn"] = "seller"
    state["rounds"] += 1
    state["transcript"].append(
        f"Buyer proposes {state['buyer_offer']} ({rationale})"
    )
    return state


def seller_agent(state: NegotiationState) -> NegotiationState:
    prompt = f"""
You are the SELLER agent in a negotiation.
Your goal is to maximize final price while reaching agreement quickly.

Return ONLY valid JSON with keys:
- proposed_offer: integer
- rationale: short sentence
- accept: true or false

Current state:
- buyer_offer: {state['buyer_offer']}
- seller_offer: {state['seller_offer']}
- rounds_used: {state['rounds']}
- rounds_limit: {state['max_rounds']}
"""

    data = _extract_json_block(_generate_content_with_fallback(prompt).text)
    accept = bool(data.get("accept", False))
    proposed_offer = _bounded_offer(int(data.get("proposed_offer", state["seller_offer"])))
    rationale = str(data.get("rationale", "Seller updates proposal."))

    if accept or proposed_offer <= state["buyer_offer"]:
        agreed = min(state["seller_offer"], max(state["buyer_offer"], proposed_offer))
        state["agreed_price"] = agreed
        state["turn"] = "done"
        state["transcript"].append(
            f"Seller confirms agreement at {agreed} ({rationale})"
        )
        return state

    state["seller_offer"] = proposed_offer
    state["turn"] = "buyer"
    state["rounds"] += 1
    state["transcript"].append(
        f"Seller counters with {state['seller_offer']} ({rationale})"
    )
    return state


def router(state: NegotiationState) -> str:
    if state["turn"] == "done" or state["rounds"] >= state["max_rounds"]:
        return "finalize"

    return state["turn"]


def finalize(state: NegotiationState) -> NegotiationState:
    if state["agreed_price"] != -1:
        return state

    state["agreed_price"] = (state["buyer_offer"] + state["seller_offer"]) // 2
    state["transcript"].append(
        f"Timeout reached. Forced coordination at {state['agreed_price']}"
    )
    state["turn"] = "done"
    return state


def build_multi_agent_graph():
    graph = StateGraph(NegotiationState)
    graph.add_node("buyer", buyer_agent)
    graph.add_node("seller", seller_agent)
    graph.add_node("finalize", finalize)

    graph.add_edge(START, "buyer")
    graph.add_conditional_edges(
        "buyer",
        router,
        {"buyer": "buyer", "seller": "seller", "finalize": "finalize"},
    )
    graph.add_conditional_edges(
        "seller",
        router,
        {"buyer": "buyer", "seller": "seller", "finalize": "finalize"},
    )
    graph.add_edge("finalize", END)

    return graph.compile()


def run_once(buyer_offer: int, seller_offer: int, max_rounds: int) -> NegotiationState:
    app = build_multi_agent_graph()
    result = app.invoke(
        {
            "buyer_offer": buyer_offer,
            "seller_offer": seller_offer,
            "turn": "buyer",
            "rounds": 0,
            "max_rounds": max_rounds,
            "agreed_price": -1,
            "transcript": [],
        }
    )

    return result


def run_demo():
    result = run_once(70, 100, 8)

    print("Conversation transcript:")
    for line in result["transcript"]:
        print("-", line)
    print("Final agreed price:", result["agreed_price"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run multi-agent negotiation demo.")
    parser.add_argument("--buyer-offer", type=int, default=70, help="Initial buyer offer.")
    parser.add_argument("--seller-offer", type=int, default=100, help="Initial seller offer.")
    parser.add_argument("--max-rounds", type=int, default=8, help="Maximum rounds.")
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print structured JSON output.",
    )
    args = parser.parse_args()

    if args.json:
        print(
            json.dumps(
                run_once(args.buyer_offer, args.seller_offer, args.max_rounds),
                ensure_ascii=True,
            )
        )
    else:
        run_demo()
