import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { NextRequest, NextResponse } from "next/server";

const execFileAsync = promisify(execFile);

interface ChatbotRequestBody {
  userInput?: string;
}

const getExecErrorMessage = (error: unknown, fallback: string): string => {
  if (error && typeof error === "object") {
    const maybeStderr = (error as { stderr?: string }).stderr;
    if (typeof maybeStderr === "string" && maybeStderr.trim().length > 0) {
      const stderrLines = maybeStderr
        .trim()
        .split("\n")
        .filter((line) => line.trim().length > 0);

      if (stderrLines.length > 0) {
        return stderrLines.slice(-8).join(" | ");
      }
    }
  }

  return error instanceof Error ? error.message : fallback;
};

const resolvePythonCandidates = (): string[] => {
  if (process.platform === "win32") {
    return [".venv/Scripts/python.exe", "python", "py"];
  }

  return [".venv/bin/python", "python3", "python"];
};

const runChatbotScript = async (scriptPath: string, userInput: string): Promise<string> => {
  const args = [scriptPath, "--user-input", userInput, "--json"];
  let lastError: unknown;

  for (const executable of resolvePythonCandidates()) {
    try {
      const { stdout } = await execFileAsync(executable, args, {
        cwd: process.cwd(),
        timeout: 60_000,
        maxBuffer: 1024 * 1024,
      });

      return stdout;
    } catch (error) {
      lastError = error;

      const err = error as NodeJS.ErrnoException;
      if (err.code !== "ENOENT") {
        throw error;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Python executable not found.");
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ChatbotRequestBody;
    const userInput = body.userInput?.trim();

    if (!userInput) {
      return NextResponse.json({ error: "'userInput' is required." }, { status: 400 });
    }

    const scriptPath = "agents/chatbot_agent.py";

    const stdout = await runChatbotScript(scriptPath, userInput);

    const parsed = JSON.parse(stdout.trim()) as Record<string, unknown>;
    return NextResponse.json({ result: parsed }, { status: 200 });
  } catch (error) {
    const message = getExecErrorMessage(error, "Failed to run chatbot agent.");

    return NextResponse.json(
      {
        error: message,
      },
      { status: 500 },
    );
  }
}
