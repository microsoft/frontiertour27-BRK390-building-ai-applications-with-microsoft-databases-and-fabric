import { afterEach, describe, expect, it, vi } from "vitest";

const apiUrl = "https://example.test/backend";

describe("Rayfin Functions client", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it.each([
        {
            mode: "deployed",
            localProxy: false,
            expectedUrl: `${apiUrl}/functions/askCaldovaAnalyst/invoke`,
        },
        {
            mode: "local",
            localProxy: true,
            expectedUrl: `${window.location.origin}/.rayfin/api/askCaldovaAnalyst`,
        },
    ])("invokes the analyst via the $mode route", async ({ localProxy, expectedUrl }) => {
        vi.resetModules();
        vi.stubEnv("VITE_RAYFIN_API_URL", apiUrl);
        vi.stubEnv("VITE_RAYFIN_PUBLISHABLE_KEY", "pk-test");
        vi.stubGlobal("__RAYFIN_LOCAL_FUNCTIONS_PROXY__", localProxy);
        const output = { answer: "Analysis complete." };
        const fetch = vi.fn().mockResolvedValue(Response.json({ status: "Success", output }));
        vi.stubGlobal("fetch", fetch);

        const { getRayfinClient } = await import("./rayfin-client");
        const client = getRayfinClient();
        try {
            const input = { question: "Which products are furthest from plan?" };
            await expect(client.functions.askCaldovaAnalyst.invoke(input)).resolves.toEqual(output);
            expect(fetch).toHaveBeenCalledWith(expectedUrl, expect.objectContaining({
                method: "POST",
                body: JSON.stringify(input),
            }));
        } finally {
            client.dispose();
        }
    });
});
