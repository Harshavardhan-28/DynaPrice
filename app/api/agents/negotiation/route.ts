import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { NextRequest, NextResponse } from "next/server";

const execFileAsync = promisify(execFile);

interface NegotiationRequestBody {
  buyerOffer?: number;
  sellerOffer?: number;
  maxRounds?: number;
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

const runNegotiationScript = async (
  scriptPath: string,
  buyerOffer: number,
  sellerOffer: number,
  maxRounds: number,
): Promise<string> => {
  const args = [
    scriptPath,
    "--buyer-offer",
    String(buyerOffer),
    "--seller-offer",
    String(sellerOffer),
    "--max-rounds",
    String(maxRounds),
    "--json",
  ];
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
    const body = (await request.json()) as NegotiationRequestBody;
    const buyerOffer = Number(body.buyerOffer);
    const sellerOffer = Number(body.sellerOffer);
    const maxRounds = Number(body.maxRounds ?? 8);

    if (!Number.isInteger(buyerOffer) || buyerOffer <= 0) {
      return NextResponse.json({ error: "'buyerOffer' must be a positive integer." }, { status: 400 });
    }

    if (!Number.isInteger(sellerOffer) || sellerOffer <= 0) {
      return NextResponse.json({ error: "'sellerOffer' must be a positive integer." }, { status: 400 });
    }

    if (!Number.isInteger(maxRounds) || maxRounds <= 0) {
      return NextResponse.json({ error: "'maxRounds' must be a positive integer." }, { status: 400 });
    }

    const scriptPath = "agents/multi_agent_negotiation.py";

    const stdout = await runNegotiationScript(
      scriptPath,
      buyerOffer,
      sellerOffer,
      maxRounds,
    );

    const parsed = JSON.parse(stdout.trim()) as Record<string, unknown>;
    return NextResponse.json({ result: parsed }, { status: 200 });
  } catch (error) {
    const message = getExecErrorMessage(error, "Failed to run negotiation agent.");

    return NextResponse.json(
      {
        error: message,
      },
      { status: 500 },
    );
  }
}
