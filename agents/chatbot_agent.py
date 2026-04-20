import json
import os
import argparse
from typing import Literal, TypedDict

import google.generativeai as genai
from langgraph.graph import END, START, StateGraph
from dotenv import load_dotenv

load_dotenv()


class AgentState(TypedDict):
    user_input: str
    perceived_intent: Literal["pricing", "sentiment", "general"]
    intent_reason: str
    chosen_action: str
    decision_reason: str
    response: str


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


def perceive(state: AgentState) -> AgentState:
    prompt = f"""
You are an intent classifier for a dynamic-pricing platform assistant.
Classify the user query into one of: pricing, sentiment, general.

Return valid JSON with keys:
- intent: one of pricing|sentiment|general
- reason: short reason

User query: {state['user_input']}
"""
    result = _generate_content_with_fallback(prompt)
    data = _extract_json_block(result.text)

    intent = data.get("intent", "general")
    if intent not in {"pricing", "sentiment", "general"}:
        intent = "general"

    state["perceived_intent"] = intent  # type: ignore[assignment]
    state["intent_reason"] = str(data.get("reason", "Intent inferred from query."))
    return state


def decide(state: AgentState) -> AgentState:
    prompt = f"""
You are a planning node in a LangGraph chatbot.
Given the detected intent and user query, choose one action.

Allowed actions:
- fetch_pricing_strategy
- fetch_sentiment_summary
- answer_general_question

Return valid JSON with keys:
- action: one of the allowed actions
- reason: short reason

Intent: {state['perceived_intent']}
User query: {state['user_input']}
"""
    result = _generate_content_with_fallback(prompt)
    data = _extract_json_block(result.text)

    action = data.get("action", "answer_general_question")
    if action not in {
        "fetch_pricing_strategy",
        "fetch_sentiment_summary",
        "answer_general_question",
    }:
        action = "answer_general_question"

    state["chosen_action"] = str(action)
    state["decision_reason"] = str(data.get("reason", "Action selected from intent."))
    return state


import csv

def _fetch_pricing_rules() -> str:
    """Mock database/backend function to fetch actual pricing algorithm rules."""
    rules = """
【SYSTEM PRICING RULES】
1. High Sentiment (>0.1) + High Demand (>0.6): Increase price (supports higher margins).
2. Weak Sentiment (<-0.1) + Weak Demand (<0.4): Decrease price or maintain conservatively.
3. Negative Sentiment (<0) with Moderate Demand: Keep prices disciplined to avoid churn.
4. Default: Balanced approach suggests moderate optimization.
"""
    
    # Try reading the demo data to give the bot current stats!
    try:
        csv_path = os.path.join(os.path.dirname(__file__), "..", "demo.csv")
        if os.path.exists(csv_path):
            with open(csv_path, 'r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                rows = list(reader)
                
            stats = f"\n\n【CURRENT DASHBOARD DATA ({len(rows)} reviews)】\n"
            # Summarize just the first few products so the prompt isn't too huge
            products = {}
            for r in rows:
                pid = r.get("product_name", "Unknown")
                if pid not in products:
                    products[pid] = {"price": r.get("base_price", "0"), "views": r.get("page_views", "0"), "reviews": 0}
                products[pid]["reviews"] += 1
                
            for name, data in products.items():
                stats += f"- {name}: ₹{data['price']}, {data['views']} views, {data['reviews']} reviews logged.\n"
                
            return rules + stats
    except Exception as e:
        pass
        
    return rules

def act(state: AgentState) -> AgentState:
    action_data = ""
    if state["chosen_action"] == "fetch_pricing_strategy":
        action_data = _fetch_pricing_rules()

    prompt = f"""
You are DynaPrice Assistant.
Generate a concise helpful answer for the user.

Context:
- intent: {state['perceived_intent']}
- intent_reason: {state['intent_reason']}
- chosen_action: {state['chosen_action']}
- decision_reason: {state['decision_reason']}
- pulled_system_data: {action_data}

User query: {state['user_input']}
"""
    result = _generate_content_with_fallback(prompt)
    state["response"] = result.text.strip()

    return state


def build_chatbot_graph():
    graph = StateGraph(AgentState)
    graph.add_node("perceive", perceive)
    graph.add_node("decide", decide)
    graph.add_node("act", act)

    graph.add_edge(START, "perceive")
    graph.add_edge("perceive", "decide")
    graph.add_edge("decide", "act")
    graph.add_edge("act", END)

    return graph.compile()


def run_once(user_text: str) -> AgentState:
    app = build_chatbot_graph()
    output = app.invoke(
        {
            "user_input": user_text,
            "perceived_intent": "general",
            "intent_reason": "",
            "chosen_action": "",
            "decision_reason": "",
            "response": "",
        }
    )

    return output


def run_demo(user_text: str):
    output = run_once(user_text)

    print("Perception:", output["perceived_intent"])
    print("Perception reason:", output["intent_reason"])
    print("Decision:", output["chosen_action"])
    print("Decision reason:", output["decision_reason"])
    print("Action:", output["response"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run chatbot agent.")
    parser.add_argument(
        "--user-input",
        default="Can you suggest a pricing adjustment for my product?",
        help="User query for the agent.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print structured JSON output.",
    )
    args = parser.parse_args()

    if args.json:
        print(json.dumps(run_once(args.user_input), ensure_ascii=True))
    else:
        run_demo(args.user_input)
