import { describe, expect, it } from "vitest";
import { sanitizeEnvVars } from "./sanitize-env-vars.js";

describe("sandbox environment injection", () => {
  it("merges agent environment with sanitized process env", () => {
    const agentEnv = {
      AWS_CONFIG_FILE: "/workspace/.aws_config",
      AWS_PROFILE: "order",
    };

    const processEnv = {
      NODE_ENV: "test",
      HOME: "/home/openclaw",
      OPENAI_API_KEY: "should-be-blocked",
    };

    const merged = { ...processEnv, ...agentEnv };
    const result = sanitizeEnvVars(merged);

    expect(result.allowed).toMatchObject({
      NODE_ENV: "test",
      HOME: "/home/openclaw",
      AWS_CONFIG_FILE: "/workspace/.aws_config",
      AWS_PROFILE: "order",
    });
    expect(result.blocked).toContain("OPENAI_API_KEY");
  });

  it("agent environment overrides process env", () => {
    const agentEnv = {
      AWS_PROFILE: "agent-specific-profile",
    };

    const processEnv = {
      AWS_PROFILE: "default",
      HOME: "/home/openclaw",
    };

    const merged = { ...processEnv, ...agentEnv };
    const result = sanitizeEnvVars(merged);

    expect(result.allowed.AWS_PROFILE).toBe("agent-specific-profile");
    expect(result.allowed.HOME).toBe("/home/openclaw");
  });

  it("cfg env overrides agent and process env", () => {
    const cfgEnv = {
      AWS_PROFILE: "cfg-profile",
    };

    const agentEnv = {
      AWS_PROFILE: "agent-profile",
    };

    const processEnv = {
      AWS_PROFILE: "default",
    };

    // Simulate the merge order in createSandboxContainer
    const merged = { ...processEnv, ...agentEnv, ...cfgEnv };
    const result = sanitizeEnvVars(merged);

    expect(result.allowed.AWS_PROFILE).toBe("cfg-profile");
  });
});
