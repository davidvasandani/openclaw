import { describe, expect, it } from "vitest";
import { sanitizeEnvVars } from "./sanitize-env-vars.js";

describe("sanitizeEnvVars", () => {
  it("keeps normal env vars and blocks obvious credentials", () => {
    const result = sanitizeEnvVars({
      NODE_ENV: "test",
      OPENAI_API_KEY: "sk-live-xxx",
      FOO: "bar",
      GITHUB_TOKEN: "gh-token",
    });

    expect(result.allowed).toEqual({
      NODE_ENV: "test",
      FOO: "bar",
    });
    expect(result.blocked).toEqual(expect.arrayContaining(["OPENAI_API_KEY", "GITHUB_TOKEN"]));
  });

  it("blocks credentials even when suffix pattern matches", () => {
    const result = sanitizeEnvVars({
      MY_TOKEN: "abc",
      MY_SECRET: "def",
      USER: "alice",
    });

    expect(result.allowed).toEqual({ USER: "alice" });
    expect(result.blocked).toEqual(expect.arrayContaining(["MY_TOKEN", "MY_SECRET"]));
  });

  it("adds warnings for suspicious values", () => {
    const base64Like =
      "YWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYQ==";
    const result = sanitizeEnvVars({
      USER: "alice",
      SAFE_TEXT: base64Like,
      NULL: "a\0b",
    });

    expect(result.allowed).toEqual({ USER: "alice", SAFE_TEXT: base64Like });
    expect(result.blocked).toContain("NULL");
    expect(result.warnings).toContain("SAFE_TEXT: Value looks like base64-encoded credential data");
  });

  it("supports strict mode with explicit allowlist", () => {
    const result = sanitizeEnvVars(
      {
        NODE_ENV: "test",
        FOO: "bar",
      },
      { strictMode: true },
    );

    expect(result.allowed).toEqual({ NODE_ENV: "test" });
    expect(result.blocked).toEqual(["FOO"]);
  });

  it("allows AWS config file path environment variables", () => {
    const result = sanitizeEnvVars({
      AWS_CONFIG_FILE: "/home/user/.aws/config",
      AWS_SHARED_CREDENTIALS_FILE: "/home/user/.aws/credentials",
      AWS_PROFILE: "default",
      AWS_SECRET_ACCESS_KEY: "secret-key-value",
      AWS_ACCESS_KEY_ID: "AKIAIOSFODNN7EXAMPLE",
    });

    expect(result.allowed).toMatchObject({
      AWS_CONFIG_FILE: "/home/user/.aws/config",
      AWS_SHARED_CREDENTIALS_FILE: "/home/user/.aws/credentials",
      AWS_PROFILE: "default",
    });
    expect(result.blocked).toContain("AWS_SECRET_ACCESS_KEY");
    expect(result.blocked).toContain("AWS_ACCESS_KEY_ID");
  });

  it("allows AWS config file paths in strict mode", () => {
    const result = sanitizeEnvVars(
      {
        AWS_CONFIG_FILE: "/home/user/.aws/config",
        AWS_PROFILE: "default",
        RANDOM_VAR: "should-be-blocked",
      },
      { strictMode: true },
    );

    expect(result.allowed).toMatchObject({
      AWS_CONFIG_FILE: "/home/user/.aws/config",
      AWS_PROFILE: "default",
    });
    expect(result.blocked).toContain("RANDOM_VAR");
  });
});
