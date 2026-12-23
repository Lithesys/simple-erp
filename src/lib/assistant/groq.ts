const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const GROQ_MODEL = "openai/gpt-oss-20b";
const GROQ_TEMPERATURE = 0.3;

export type GroqMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
};

export type GroqTool = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export type GroqCompletion = {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        id: string;
        type: "function";
        function: { name: string; arguments: string };
      }>;
    };
  }>;
};

export type AssistantProviderStatus = {
  configured: boolean;
  supported: boolean;
  mode: string;
};

function desktopGateway() {
  const baseUrl = process.env.ERP_DESKTOP_GATEWAY_URL?.trim().replace(
    /\/$/,
    "",
  );
  const serviceKey = process.env.ERP_DESKTOP_SERVICE_KEY?.trim();
  if (!baseUrl || !serviceKey) return null;
  return { baseUrl, serviceKey };
}

export async function getAssistantProviderStatus(): Promise<AssistantProviderStatus> {
  const desktop = desktopGateway();
  if (desktop) {
    try {
      const response = await fetch(
        `${desktop.baseUrl}/desktop/assistant/status`,
        {
          headers: { "x-erp-desktop-service-key": desktop.serviceKey },
          cache: "no-store",
          signal: AbortSignal.timeout(5_000),
        },
      );
      if (!response.ok)
        return { configured: false, supported: false, mode: "unknown" };
      const result = (await response.json()) as {
        configured?: boolean;
        mode?: string;
      };
      return {
        configured: result.configured === true,
        supported: result.mode === "supabase",
        mode: result.mode || "unknown",
      };
    } catch {
      return { configured: false, supported: false, mode: "unknown" };
    }
  }
  const isDesktop = process.env.ERP_DESKTOP_BUILD === "true";
  return {
    configured: Boolean(process.env.GROQ_API_KEY?.trim()),
    supported: !isDesktop,
    mode: isDesktop ? process.env.ERP_DESKTOP_MODE || "unknown" : "web",
  };
}

export async function createGroqCompletion(input: {
  messages: GroqMessage[];
  tools?: GroqTool[];
}): Promise<GroqCompletion> {
  const desktop = desktopGateway();
  const target = desktop
    ? `${desktop.baseUrl}/desktop/assistant/groq`
    : `${GROQ_BASE_URL}/chat/completions`;
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!desktop && !apiKey)
    throw new Error("Groq API key chưa được cấu hình trên máy chủ.");

  const response = await fetch(target, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(desktop
        ? { "x-erp-desktop-service-key": desktop.serviceKey }
        : { authorization: `Bearer ${apiKey}` }),
    },
    body: JSON.stringify({
      ...(desktop ? {} : { model: GROQ_MODEL, temperature: GROQ_TEMPERATURE }),
      max_tokens: 2000,
      messages: input.messages,
      ...(input.tools?.length
        ? { tools: input.tools, tool_choice: "auto" }
        : {}),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(90_000),
  });
  const body = (await response.json().catch(() => null)) as
    (GroqCompletion & { error?: { message?: string } }) | null;
  if (!response.ok || !body) {
    throw new Error(
      body?.error?.message || `Groq request failed (${response.status}).`,
    );
  }
  return body;
}
