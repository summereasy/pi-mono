import type { StopReason } from "@earendil-works/pi-ai";
import { visibleWidth } from "@earendil-works/pi-tui";
import { beforeAll, describe, expect, it } from "vitest";
import type { AgentSession } from "../src/core/agent-session.ts";
import { handleBillingResponse } from "../src/core/billing.ts";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.ts";
import type { SessionEntry } from "../src/core/session-manager.ts";
import { FooterComponent, formatCwdForFooter } from "../src/modes/interactive/components/footer.ts";
import { initTheme } from "../src/modes/interactive/theme/theme.ts";
import { stripAnsi } from "../src/utils/ansi.ts";

type AssistantUsage = {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	cost: { total: number };
};

function createSession(options: {
	sessionName: string;
	modelId?: string;
	provider?: string;
	reasoning?: boolean;
	thinkingLevel?: string;
	usage?: AssistantUsage;
	branchUsage?: AssistantUsage;
	compactionUsage?: AssistantUsage;
	toolUsage?: AssistantUsage;
	usingSubscription?: boolean;
	routedModel?: { model: { id: string }; thinkingLevel?: string };
}): AgentSession {
	const usage = options.usage;
	const entries: Array<Record<string, unknown>> = [];

	if (usage !== undefined) {
		entries.push({
			type: "message",
			message: {
				role: "assistant",
				usage,
			},
		});
	}

	if (options.branchUsage !== undefined) {
		entries.push({
			type: "branch_summary",
			usage: options.branchUsage,
		});
	}

	if (options.compactionUsage !== undefined) {
		entries.push({
			type: "compaction",
			usage: options.compactionUsage,
		});
	}

	if (options.toolUsage !== undefined) {
		entries.push({
			type: "message",
			message: {
				role: "toolResult",
				usage: options.toolUsage,
			},
		});
	}

	const model = {
		api: options.provider === "radius" ? "pi-messages" : "test",
		id: options.modelId ?? "test-model",
		provider: options.provider ?? "test",
		contextWindow: 200_000,
		reasoning: options.reasoning ?? false,
	};
	const session = {
		state: {
			model,
			thinkingLevel: options.thinkingLevel ?? "off",
		},
		sessionManager: {
			getEntries: () => entries,
			getEntryCount: () => entries.length,
			getSessionId: () => "test-session",
			getLeafId: () => null,
			getSessionName: () => options.sessionName,
			getCwd: () => "/tmp/project",
		},
		getContextUsage: () => ({ contextWindow: 200_000, percent: 12.3 }),
		routedModel: options.routedModel,
		modelRuntime: {
			isUsingSubscription: () => options.usingSubscription ?? false,
		},
	};

	return session as unknown as AgentSession;
}

function createFooterData(providerCount: number): ReadonlyFooterDataProvider {
	const provider = {
		getGitBranch: () => "main",
		getExtensionStatuses: () => new Map<string, string>(),
		getAvailableProviderCount: () => providerCount,
		onBranchChange: (callback: () => void) => {
			void callback;
			return () => {};
		},
	};

	return provider;
}

/** Assistant reply entry with the timing, usage split and content the footer's speed readout reads. */
function assistantEntry(
	output: number,
	fields: {
		durationMs?: number;
		firstTokenMs?: number;
		stopReason?: StopReason;
		reasoning?: number;
		thinking?: string;
	} = {},
): SessionEntry {
	const { durationMs, firstTokenMs, stopReason, reasoning, thinking } = fields;
	return {
		type: "message",
		message: {
			role: "assistant",
			content: thinking === undefined ? [] : [{ type: "thinking", thinking }],
			usage: {
				input: 100,
				output,
				cacheRead: 0,
				cacheWrite: 0,
				cost: { total: 0 },
				...(reasoning === undefined ? {} : { reasoning }),
			},
			...(durationMs === undefined ? {} : { durationMs }),
			...(firstTokenMs === undefined ? {} : { firstTokenMs }),
			...(stopReason === undefined ? {} : { stopReason }),
		},
	} as unknown as SessionEntry;
}

describe("formatCwdForFooter", () => {
	it("does not abbreviate sibling paths that share the home prefix", () => {
		expect(formatCwdForFooter("/home/user2", "/home/user")).toBe("/home/user2");
	});

	it("abbreviates the home directory and descendants", () => {
		expect(formatCwdForFooter("/home/user", "/home/user")).toBe("~");
		expect(formatCwdForFooter("/home/user/project", "/home/user")).toBe("~/project");
	});
});

describe("FooterComponent width handling", () => {
	beforeAll(() => {
		initTheme(undefined, false);
	});

	it("keeps all lines within width for wide session names", () => {
		const width = 93;
		const session = createSession({ sessionName: "한글".repeat(30) });
		const footer = new FooterComponent(session, createFooterData(1));

		const lines = footer.render(width);
		for (const line of lines) {
			expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
	});

	it("keeps stats line within width for wide model and provider names", () => {
		const width = 60;
		const session = createSession({
			sessionName: "",
			modelId: "模".repeat(30),
			provider: "공급자",
			reasoning: true,
			thinkingLevel: "high",
			usage: {
				input: 12_345,
				output: 6_789,
				cacheRead: 0,
				cacheWrite: 0,
				cost: { total: 1.234 },
			},
		});
		const footer = new FooterComponent(session, createFooterData(2));

		const lines = footer.render(width);
		for (const line of lines) {
			expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
	});

	it("shows the physical model a virtual model routed to", () => {
		const session = createSession({
			sessionName: "",
			modelId: "auto",
			reasoning: true,
			thinkingLevel: "high",
			routedModel: { model: { id: "gpt-5.6-luna" }, thinkingLevel: "medium" },
		});
		const footer = new FooterComponent(session, createFooterData(1));

		const statsLine = stripAnsi(footer.render(120)[1]);

		expect(statsLine).toContain("auto \u2022 high \u2192 gpt-5.6-luna \u2022 medium");
	});

	it("includes summary and tool result usage in the total cost", () => {
		const session = createSession({
			sessionName: "",
			usage: {
				input: 100,
				output: 10,
				cacheRead: 0,
				cacheWrite: 0,
				cost: { total: 0.5 },
			},
			branchUsage: {
				input: 20,
				output: 5,
				cacheRead: 0,
				cacheWrite: 0,
				cost: { total: 0.25 },
			},
			compactionUsage: {
				input: 5,
				output: 2,
				cacheRead: 0,
				cacheWrite: 0,
				cost: { total: 0.125 },
			},
			toolUsage: {
				input: 15,
				output: 3,
				cacheRead: 0,
				cacheWrite: 0,
				cost: { total: 0.375 },
			},
		});
		const footer = new FooterComponent(session, createFooterData(1));

		const statsLine = stripAnsi(footer.render(120)[1]);
		expect(statsLine).toContain("$1.250");
	});

	it("updates cached usage totals after an entry is appended", () => {
		const usage = { input: 10, output: 1, cacheRead: 0, cacheWrite: 0, cost: { total: 0.5 } };
		const session = createSession({ sessionName: "", usage });
		const footer = new FooterComponent(session, createFooterData(1));
		expect(stripAnsi(footer.render(120)[1])).toContain("$0.500");

		session.sessionManager.getEntries().push({ type: "message", message: { role: "assistant", usage } } as never);
		expect(stripAnsi(footer.render(120)[1])).toContain("$1.000");
	});

	it("shows the latest cache hit rate when cache usage is present", () => {
		const session = createSession({
			sessionName: "",
			usage: {
				input: 100,
				output: 10,
				cacheRead: 50,
				cacheWrite: 50,
				cost: { total: 0.001 },
			},
		});
		const footer = new FooterComponent(session, createFooterData(1));

		const statsLine = stripAnsi(footer.render(120)[1]);
		expect(statsLine).toContain("CH25.0%");
	});

	it("marks Kimi Coding costs as subscription estimates", () => {
		const session = createSession({
			sessionName: "",
			provider: "kimi-coding",
			usage: {
				input: 100,
				output: 10,
				cacheRead: 0,
				cacheWrite: 0,
				cost: { total: 1.234 },
			},
		});
		const footer = new FooterComponent(session, createFooterData(1));

		expect(stripAnsi(footer.render(120)[1])).toContain("$1.234 (sub)");
	});

	it("does not infer billing from Radius membership eligibility", () => {
		const session = createSession({ sessionName: "", provider: "radius" });
		Object.assign(session.state.model, { creditPool: "plan" });
		const footer = new FooterComponent(session, createFooterData(1));
		const stats = () => stripAnsi(footer.render(120)[1]);
		expect(stats()).not.toMatch(/\((sub|payg)\)/);
		handleBillingResponse(session, session.state.model, { status: 200, headers: {} });
		expect(stats()).not.toMatch(/\((sub|payg)\)/);
	});

	it("clears the PAYG marker when the same Radius model switches to BYOK", () => {
		const session = createSession({ sessionName: "", provider: "radius" });
		const footer = new FooterComponent(session, createFooterData(1));
		const model = session.state.model;
		handleBillingResponse(session, model, { status: 200, headers: { "x-radius-credit-pool": "payg" } });
		expect(stripAnsi(footer.render(120)[1])).toContain("(payg)");
		handleBillingResponse(session, model, { status: 200, headers: {} });
		expect(stripAnsi(footer.render(120)[1])).not.toMatch(/\((sub|payg)\)/);
	});

	it("keeps the last Radius response local to its session", () => {
		const first = createSession({ sessionName: "", provider: "radius" });
		const second = createSession({ sessionName: "", provider: "radius" });
		handleBillingResponse(first, first.state.model, { status: 200, headers: { "x-radius-credit-pool": "plan" } });
		const footer = new FooterComponent(second, createFooterData(1));
		expect(stripAnsi(footer.render(120)[1])).not.toContain("(sub)");
	});

	it("forgets the previous Radius label after a response from another model or provider", () => {
		const session = createSession({ sessionName: "", provider: "radius" });
		const model = session.state.model;
		const footer = new FooterComponent(session, createFooterData(1));
		const plan = { status: 200, headers: { "x-radius-credit-pool": "plan" } };
		for (const other of [
			{ ...model, id: "other-model" },
			{ ...model, provider: "radius-dev" },
			{ ...model, api: "openai-responses" },
		]) {
			handleBillingResponse(session, model, plan);
			expect(stripAnsi(footer.render(120)[1])).toContain("(sub)");
			handleBillingResponse(session, other, plan);
			expect(stripAnsi(footer.render(120)[1])).not.toMatch(/\((sub|payg)\)/);
		}
	});

	it("follows Radius overflow and replenishment without changing session cost", () => {
		const session = createSession({
			sessionName: "",
			provider: "radius",
			usage: { input: 10, output: 1, cacheRead: 0, cacheWrite: 0, cost: { total: 0.5 } },
		});
		const footer = new FooterComponent(session, createFooterData(1));
		const stats = () => stripAnsi(footer.render(120)[1]);
		const model = session.state.model;
		const payg = { status: 200, headers: { "x-radius-credit-pool": "payg" } };
		handleBillingResponse(session, model, { status: 200, headers: { "x-radius-credit-pool": "plan" } });
		expect(stats()).toContain("$0.500 (sub)");
		handleBillingResponse(session, model, payg);
		expect(stats()).toContain("$0.500 (payg)");
		handleBillingResponse(session, model, { status: 502, headers: {} });
		expect(stats()).toContain("$0.500 (payg)");
		handleBillingResponse(session, model, { status: 200, headers: { "x-radius-credit-pool": "plan" } });
		expect(stats()).toContain("$0.500 (sub)");
	});

	it("marks explicitly identified subscription auth", () => {
		const session = createSession({ sessionName: "", provider: "anthropic", usingSubscription: true });
		const footer = new FooterComponent(session, createFooterData(1));

		expect(stripAnsi(footer.render(120)[1])).toContain("$0.000 (sub)");
	});

	it("does not mark generic OAuth sign-in as a subscription", () => {
		const session = createSession({
			sessionName: "",
			provider: "openrouter",
			usage: {
				input: 100,
				output: 10,
				cacheRead: 0,
				cacheWrite: 0,
				cost: { total: 1.234 },
			},
		});
		const footer = new FooterComponent(session, createFooterData(1));
		const stats = stripAnsi(footer.render(120)[1]);

		expect(stats).toContain("$1.234");
		expect(stats).not.toContain("(sub)");
	});

	it("shows the latest reply's decode speed next to output tokens", () => {
		const session = createSession({ sessionName: "" });
		session.sessionManager
			.getEntries()
			.push(assistantEntry(900, { durationMs: 6_000, firstTokenMs: 1_000, stopReason: "stop" }));
		const footer = new FooterComponent(session, createFooterData(1));

		expect(stripAnsi(footer.render(120)[1])).toContain("↑100 ↓900 180t/s 12.3%");
	});

	it("uses the full duration when the reply has no first-token timing", () => {
		const session = createSession({ sessionName: "" });
		session.sessionManager.getEntries().push(assistantEntry(120, { durationMs: 2_000, stopReason: "stop" }));
		const footer = new FooterComponent(session, createFooterData(1));

		expect(stripAnsi(footer.render(120)[1])).toContain("↓120 60t/s");
	});

	it("shows speeds below ten tokens per second with one decimal", () => {
		const session = createSession({ sessionName: "" });
		session.sessionManager
			.getEntries()
			.push(assistantEntry(4, { durationMs: 1_000, firstTokenMs: 500, stopReason: "stop" }));
		const footer = new FooterComponent(session, createFooterData(1));

		expect(stripAnsi(footer.render(120)[1])).toContain("↓4 8.0t/s");
	});

	it("leaves out reasoning tokens the reply did not stream", () => {
		const session = createSession({ sessionName: "" });
		session.sessionManager
			.getEntries()
			.push(assistantEntry(1_000, { durationMs: 5_000, firstTokenMs: 1_000, stopReason: "stop", reasoning: 600 }));
		const footer = new FooterComponent(session, createFooterData(1));

		expect(stripAnsi(footer.render(120)[1])).toContain("↓1.0k 100t/s");
	});

	it("counts reasoning tokens the reply streamed as thinking", () => {
		const session = createSession({ sessionName: "" });
		session.sessionManager.getEntries().push(
			assistantEntry(1_000, {
				durationMs: 5_000,
				firstTokenMs: 1_000,
				stopReason: "stop",
				reasoning: 600,
				thinking: "deliberating",
			}),
		);
		const footer = new FooterComponent(session, createFooterData(1));

		expect(stripAnsi(footer.render(120)[1])).toContain("↓1.0k 250t/s");
	});

	it("shows cumulative time-weighted decode speed and skips unmeasurable replies", () => {
		const session = createSession({ sessionName: "" });
		const entries = session.sessionManager.getEntries();
		entries.push(assistantEntry(10, { durationMs: 1_000, firstTokenMs: 500, stopReason: "stop" }));
		const footer = new FooterComponent(session, createFooterData(1));

		expect(stripAnsi(footer.render(120)[1])).toContain("20t/s");

		// Weighted average: (10 + 1000) / (500 + 10000) * 1000 ≈ 96.2 -> 96t/s (not simple mean 60t/s).
		entries.push(assistantEntry(1_000, { durationMs: 11_000, firstTokenMs: 1_000, stopReason: "stop" }));
		expect(stripAnsi(footer.render(120)[1])).toContain("96t/s");

		entries.push(assistantEntry(400, { durationMs: 1_000, firstTokenMs: 100, stopReason: "error" }));
		entries.push(assistantEntry(400, { durationMs: 1_000, firstTokenMs: 100, stopReason: "aborted" }));
		entries.push(assistantEntry(400, { stopReason: "stop" }));
		expect(stripAnsi(footer.render(120)[1])).toContain("96t/s");
	});

	it("omits speed when no reply can be measured", () => {
		const session = createSession({ sessionName: "" });
		const entries = session.sessionManager.getEntries();
		entries.push(assistantEntry(400, { durationMs: 1_000, firstTokenMs: 100, stopReason: "error" }));
		entries.push(assistantEntry(400, { stopReason: "stop" }));
		const footer = new FooterComponent(session, createFooterData(1));

		expect(stripAnsi(footer.render(120)[1])).not.toContain("t/s");
	});
});
