import argparse
import os
from typing import Any

import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from langchain_classic.agents import AgentExecutor, create_tool_calling_agent
from langchain_community.tools import DuckDuckGoSearchResults
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.tools import tool
from langchain_google_genai import ChatGoogleGenerativeAI

load_dotenv()


def _require_api_key() -> None:
    key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not key:
        raise RuntimeError("Missing GEMINI_API_KEY or GOOGLE_API_KEY in environment.")


@tool
def web_search(query: str) -> str:
    """Searches the web and returns top findings for a query."""
    search_tool = DuckDuckGoSearchResults(num_results=5)
    return search_tool.run(query)


@tool
def extract_page_text(url: str) -> str:
    """Extracts readable text from a webpage URL."""
    response = requests.get(url, timeout=20)
    response.raise_for_status()
    soup = BeautifulSoup(response.text, "html.parser")
    text = " ".join(soup.stripped_strings)
    return text[:5000]


@tool
def write_report(content: str, filename: str = "agentic_report.md") -> str:
    """Writes generated report content to a markdown file."""
    with open(filename, "w", encoding="utf-8") as file:
        file.write(content)
    return f"Report saved to {filename}"


def build_agent() -> AgentExecutor:
    _require_api_key()

    llm = ChatGoogleGenerativeAI(
        model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
        temperature=0.2,
    )

    tools = [web_search, extract_page_text, write_report]

    prompt = ChatPromptTemplate.from_messages(
        [
            (
                "system",
                "You are an agentic AI research assistant. "
                "Autonomously plan multi-step tasks, use tools, verify intermediate outputs, "
                "and produce a concise final report.",
            ),
            ("human", "{input}"),
            ("placeholder", "{agent_scratchpad}"),
        ]
    )

    agent = create_tool_calling_agent(llm, tools, prompt)
    return AgentExecutor(agent=agent, tools=tools, verbose=True)


def run_task(task: str) -> dict[str, Any]:
    executor = build_agent()
    result = executor.invoke({"input": task})
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Agentic AI with LangChain tools.")
    parser.add_argument(
        "--task",
        required=True,
        help=(
            "Task example: Research top 3 trends in retrieval-augmented generation, "
            "extract supporting points from one source, and generate a markdown report."
        ),
    )
    args = parser.parse_args()

    result = run_task(args.task)
    print(result.get("output", ""))


if __name__ == "__main__":
    main()
