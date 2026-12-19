# uc-agent-mcp

[![CI](https://github.com/abroroo/uc-agent-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/abroroo/uc-agent-mcp/actions/workflows/ci.yml)

A demo of AI agent tooling for a unified communications platform. It is an [MCP](https://modelcontextprotocol.io) server in TypeScript that lets any AI assistant look up colleagues, check presence, send chat messages, start calls and search help-desk articles. The design idea is a hybrid: **the LLM decides _what_ to do, and plain rules decide _whether_ it is allowed.** Every tool call passes a deterministic, tested policy layer before it runs, and every decision is logged.

![Terminal demo: a call to a colleague in do-not-disturb is refused and a chat message is sent instead](docs/demo.gif)

<sub>Output of `npm run dev`: a scripted client calls the real MCP server. The tool calls are fixed, so no LLM or API key is needed.</sub>

## Quick start

Needs Node.js 22.13 or newer.

```bash
npm install && npm run dev
```

The first run downloads a 23 MB embedding model. After that everything runs offline.

### Use it from Claude Desktop

Run `npm run build`, add this to `claude_desktop_config.json` with your own path, and restart the app:

```json
{
  "mcpServers": {
    "uc-agent": {
      "command": "node",
      "args": ["/absolute/path/to/uc-agent-mcp/dist/index.js"],
      "env": { "UC_NOW": "2026-12-16T14:10:00+09:00" }
    }
  }
}
```

`UC_NOW` starts the server clock on a Wednesday afternoon in Seoul. Without it the real time is used, and calls are refused outside the demo user's working hours.

Then try: _"Call Kim from Support"_, _"Summarize the headset thread `t_headsets`"_ or _"How do I set up voicemail?"_

<details>
<summary>Docker, tests and settings</summary>

```bash
docker build -t uc-agent-mcp . && docker run -i --rm uc-agent-mcp   # MCP over stdio
npm test
npm run lint
```

| Variable                 | Default   | Meaning                                    |
| ------------------------ | --------- | ------------------------------------------ |
| `UC_CALLER_ID`           | `u_alex`  | The signed-in user                         |
| `UC_NOW`                 | real time | Start time of the server clock             |
| `UC_MESSAGES_PER_MINUTE` | `5`       | Chat rate limit                            |
| `LOG_LEVEL`              | `info`    | `debug`, `info`, `warn`, `error`, `silent` |

</details>

## Architecture

```mermaid
flowchart LR
  A[AI assistant] -- "MCP tool call" --> S[MCP server]
  S --> G{Policy layer}
  G -- allowed --> U[Mock UC services<br/>contacts, presence, chat, calls]
  G -- allowed --> K[Help-desk search<br/>LangChain.js, local embeddings]
  G -- "refused: rule, reason, suggestion" --> A
  U -- "phones and emails masked" --> A
  K --> A
  G -. "tool, args, decision, latency" .-> L[(JSON logs)]
```

| Tool                                                  | Rules checked first                                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `start_call`                                          | Caller's working hours, callee's do-not-disturb, confirmation for external numbers |
| `send_chat_message`                                   | Thread members only, rate limit                                                    |
| `summarize_thread`                                    | Thread members only (returns the text; the assistant writes the summary)           |
| `get_call_history`                                    | Own history only                                                                   |
| `search_contacts`, `get_presence`, `search_knowledge` | None                                                                               |

Start reading at [`src/policy/rules.ts`](src/policy/rules.ts), then [`src/guard.ts`](src/guard.ts), which runs every call through the same steps: resolve, check, execute, mask, log.

## Design decisions

- **Policy is code, not a prompt.** A prompt can be ignored, or overridden by text inside a chat message. A rule in code gives the same answer every time and can be unit tested.
- **A refusal is a useful answer.** It carries the rule, a reason written for the user and, where possible, a next step: _"Kim Minji is in do-not-disturb until 15:00. I can send a chat message instead."_
- **The model cannot choose who it acts for.** The caller is set when the server starts and is not a tool argument.
- **Names and numbers are resolved before the rules run.** Dialling a colleague's mobile number directly still respects their do-not-disturb.
- **A new tool needs a policy decision.** The rule table is typed by tool name, so a tool without an entry does not compile.

## What is mocked, and what production would need

The people, presence, chats and calls are in-memory sample data. Nothing is dialled or sent, and state resets on restart. The rules, masking, search, logs and MCP server are real.

A production version would add:

- A real UC API behind the `UcPlatform` class, with PostgreSQL for history
- Redis: pub/sub for live presence, and a shared rate limit across server instances
- OAuth over HTTP transport, with the caller and tenant taken from the token
- Confirmation shown by the client through MCP elicitation. Today `confirm` is set by the model, so it guards against mistakes but does not prove that the user agreed
- Metrics and traces next to the logs, and an evaluation set for search quality

---

Developed using an AI-assisted workflow.
