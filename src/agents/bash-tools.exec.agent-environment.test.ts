import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { OpenClawConfig } from "../config/config.js";
import { createExecTool } from "./bash-tools.exec.js";

describe("exec tool - agent environment injection (non-sandbox)", () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    process.env = {
      PATH: "/usr/bin:/bin",
      HOME: "/home/test",
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  test("should inject agent environment from config when running on gateway host", async () => {
    const config: OpenClawConfig = {
      agents: {
        list: [
          {
            id: "cuagent",
            environment: {
              AWS_CONFIG_FILE: "/home/cuagent/.aws/config",
              AWS_SHARED_CREDENTIALS_FILE: "/home/cuagent/.aws/credentials",
              CUSTOM_VAR: "agent-value",
            },
          },
        ],
      },
    };

    const tool = createExecTool({
      host: "gateway",
      security: "full",
      ask: "off",
      agentId: "cuagent",
      config,
    });

    const result = await tool.execute("call1", {
      command: 'echo "AWS_CONFIG_FILE=$AWS_CONFIG_FILE CUSTOM_VAR=$CUSTOM_VAR"',
    });

    const output = result.content.find((c) => c.type === "text")?.text || "";
    expect(output).toContain("AWS_CONFIG_FILE=/home/cuagent/.aws/config");
    expect(output).toContain("CUSTOM_VAR=agent-value");
  });

  test("should merge agent environment with process.env", async () => {
    process.env.EXISTING_VAR = "from-process";

    const config: OpenClawConfig = {
      agents: {
        list: [
          {
            id: "cuagent",
            environment: {
              AGENT_VAR: "from-agent",
            },
          },
        ],
      },
    };

    const tool = createExecTool({
      host: "gateway",
      security: "full",
      ask: "off",
      agentId: "cuagent",
      config,
    });

    const result = await tool.execute("call1", {
      command: 'echo "EXISTING=$EXISTING_VAR AGENT=$AGENT_VAR"',
    });

    const output = result.content.find((c) => c.type === "text")?.text || "";
    expect(output).toContain("EXISTING=from-process");
    expect(output).toContain("AGENT=from-agent");
  });

  test("should prioritize tool-call env over agent environment", async () => {
    const config: OpenClawConfig = {
      agents: {
        list: [
          {
            id: "cuagent",
            environment: {
              SHARED_VAR: "from-agent-config",
            },
          },
        ],
      },
    };

    const tool = createExecTool({
      host: "gateway",
      security: "full",
      ask: "off",
      agentId: "cuagent",
      config,
    });

    const result = await tool.execute("call1", {
      command: 'echo "SHARED_VAR=$SHARED_VAR"',
      env: {
        SHARED_VAR: "from-tool-call",
      },
    });

    const output = result.content.find((c) => c.type === "text")?.text || "";
    expect(output).toContain("SHARED_VAR=from-tool-call");
  });

  test("should not inject agent environment when agentId is not provided", async () => {
    const config: OpenClawConfig = {
      agents: {
        list: [
          {
            id: "cuagent",
            environment: {
              AGENT_VAR: "should-not-appear",
            },
          },
        ],
      },
    };

    const tool = createExecTool({
      host: "gateway",
      security: "full",
      ask: "off",
      // No agentId provided
      config,
    });

    const result = await tool.execute("call1", {
      command: 'echo "AGENT_VAR=$AGENT_VAR"',
    });

    const output = result.content.find((c) => c.type === "text")?.text || "";
    // Should be empty since agent environment wasn't injected
    expect(output).toContain("AGENT_VAR=");
    expect(output).not.toContain("should-not-appear");
  });

  test("should sanitize dangerous environment variables on host execution", async () => {
    const config: OpenClawConfig = {
      agents: {
        list: [
          {
            id: "cuagent",
            environment: {
              LD_PRELOAD: "/malicious/lib.so",
            },
          },
        ],
      },
    };

    const tool = createExecTool({
      host: "gateway",
      security: "full",
      ask: "off",
      agentId: "cuagent",
      config,
    });

    await expect(
      tool.execute("call1", {
        command: "echo test",
      }),
    ).rejects.toThrow(/Security Violation.*LD_PRELOAD.*forbidden/i);
  });
});
