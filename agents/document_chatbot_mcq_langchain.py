import argparse
import json
import os
from typing import Any

from dotenv import load_dotenv
from langchain_classic.chains import create_retrieval_chain
from langchain_classic.chains.combine_documents import create_stuff_documents_chain
from langchain_community.document_loaders import PyPDFLoader, TextLoader, WebBaseLoader
from langchain_community.vectorstores import FAISS
from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter

load_dotenv()


def _require_api_key() -> None:
    key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not key:
        raise RuntimeError("Missing GEMINI_API_KEY or GOOGLE_API_KEY in environment.")


def _build_llm() -> ChatGoogleGenerativeAI:
    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    return ChatGoogleGenerativeAI(model=model_name, temperature=0.2)


def _build_embeddings() -> GoogleGenerativeAIEmbeddings:
    configured = os.getenv("GEMINI_EMBEDDING_MODEL")
    candidates = [
        configured,
        "models/gemini-embedding-001",
        "gemini-embedding-001",
        "models/text-embedding-004",
        "text-embedding-004",
        "models/embedding-001",
    ]

    last_error: Exception | None = None
    for model_name in candidates:
        if not model_name:
            continue

        try:
            return GoogleGenerativeAIEmbeddings(model=model_name)
        except Exception as error:  # pragma: no cover - external API behavior
            last_error = error if isinstance(error, Exception) else Exception(str(error))

    if last_error is not None:
        raise RuntimeError("No supported embedding model was available.") from last_error

    raise RuntimeError("Unable to configure embedding model.")


def _load_documents(source: str):
    if source.startswith("http://") or source.startswith("https://"):
        loader = WebBaseLoader(source)
        return loader.load()

    if source.lower().endswith(".pdf"):
        loader = PyPDFLoader(source)
        return loader.load()

    loader = TextLoader(source, encoding="utf-8")
    return loader.load()


def _build_retriever(source: str):
    docs = _load_documents(source)
    splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=150)
    chunks = splitter.split_documents(docs)

    if len(chunks) == 0:
        raise RuntimeError("No content found in source to index.")

    vector_store = FAISS.from_documents(chunks, _build_embeddings())
    return vector_store.as_retriever(search_kwargs={"k": 4})


def answer_question(source: str, question: str) -> dict[str, Any]:
    retriever = _build_retriever(source)
    llm = _build_llm()

    prompt = ChatPromptTemplate.from_template(
        """
You are a custom NLP document assistant.
Use ONLY the provided context to answer.
If context is insufficient, clearly state that.

Context:
{context}

Question:
{input}
"""
    )

    qa_chain = create_stuff_documents_chain(llm, prompt)
    retrieval_chain = create_retrieval_chain(retriever, qa_chain)

    result = retrieval_chain.invoke({"input": question})
    return {
        "question": question,
        "answer": result.get("answer", ""),
    }


def generate_mcqs(source: str, topic: str, count: int = 5) -> dict[str, Any]:
    retriever = _build_retriever(source)
    llm = _build_llm()

    related_docs = retriever.invoke(topic)
    context = "\n\n".join(doc.page_content for doc in related_docs)

    mcq_prompt = ChatPromptTemplate.from_template(
        """
You are an MCQ generator for NLP course mini projects.
Generate exactly {count} multiple-choice questions from the context.
Each question must include:
- question
- 4 options (A/B/C/D)
- correct option
- one-line explanation

Return strict JSON array format.

Topic: {topic}
Context:
{context}
"""
    )

    response = llm.invoke(mcq_prompt.format_messages(count=count, topic=topic, context=context))
    content = response.content if isinstance(response.content, str) else json.dumps(response.content)

    return {
        "topic": topic,
        "mcq_count": count,
        "mcqs": content,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Document/Website chatbot + MCQ generation using LangChain.")
    parser.add_argument("--source", required=True, help="Website URL, text file path, or PDF path")
    parser.add_argument("--question", default="", help="Question for chatbot")
    parser.add_argument("--mcq-topic", default="", help="Topic for MCQ generation")
    parser.add_argument("--mcq-count", type=int, default=5, help="Number of MCQs to generate")
    args = parser.parse_args()

    _require_api_key()

    output: dict[str, Any] = {"source": args.source}

    if args.question:
        output["chatbot"] = answer_question(args.source, args.question)

    if args.mcq_topic:
        output["mcq"] = generate_mcqs(args.source, args.mcq_topic, args.mcq_count)

    if not args.question and not args.mcq_topic:
        raise RuntimeError("Provide at least --question or --mcq-topic.")

    print(json.dumps(output, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
