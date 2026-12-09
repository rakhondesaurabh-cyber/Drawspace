import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { startMockSupabaseServer } from "./mock-supabase";

const COLLAB_PORT = 1244;
const COLLAB_ADMIN_PORT = 1245;
const WEB_PORT = 3100;
const SUPABASE_PORT = 54329;

let mockSupabase: Awaited<ReturnType<typeof startMockSupabaseServer>>;
let collabProc: ChildProcess;
let webProc: ChildProcess;

async function waitForHttp(url: string, timeoutMs = 40_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return;
    } catch {
      // Wait for boot
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test.describe("DRAWSPACE Multiplayer Whiteboard E2E", () => {
  test.beforeAll(async () => {
    mockSupabase = await startMockSupabaseServer(SUPABASE_PORT);

    const rootDir = process.cwd();
    const sharedEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: mockSupabase.url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
      SUPABASE_URL: mockSupabase.url,
      SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
      NEXT_PUBLIC_HOCUSPOCUS_URL: `ws://127.0.0.1:${COLLAB_PORT}`,
      COLLAB_TOKEN_SECRET: "e2e-test-collab-secret-32-chars-minimum",
      COLLAB_ADMIN_WEBHOOK_URL: `http://127.0.0.1:${COLLAB_ADMIN_PORT}`,
      COLLAB_ADMIN_SECRET: "e2e-test-admin-secret-32-chars-minimum",
      PORT: String(COLLAB_PORT),
      ADMIN_PORT: String(COLLAB_ADMIN_PORT),
    };

    let collabLogs = "";
    collabProc = spawn("node", ["apps/collab/dist/index.js"], {
      cwd: rootDir,
      env: sharedEnv,
      stdio: "pipe",
    });
    collabProc.stdout?.on("data", (d: Buffer) => { collabLogs += d.toString(); });
    collabProc.stderr?.on("data", (d: Buffer) => { collabLogs += d.toString(); });

    try {
      await waitForHttp(`http://127.0.0.1:${COLLAB_ADMIN_PORT}/health`, 15_000);
    } catch (err) {
      throw new Error(`${(err as Error).message}\nCollab logs:\n${collabLogs}`);
    }

    let webLogs = "";
    webProc = spawn(
      process.execPath,
      [path.join(rootDir, "node_modules/next/dist/bin/next"), "dev", "--turbopack", "-p", String(WEB_PORT), "-H", "127.0.0.1"],
      {
        cwd: path.join(rootDir, "apps/web"),
        env: { ...sharedEnv, NODE_ENV: "development" },
        stdio: "pipe",
      }
    );
    webProc.stdout?.on("data", (d: Buffer) => { webLogs += d.toString(); });
    webProc.stderr?.on("data", (d: Buffer) => { webLogs += d.toString(); });

    try {
      await waitForHttp(`http://127.0.0.1:${WEB_PORT}/`, 25_000);
    } catch (err) {
      throw new Error(`${(err as Error).message}\nWeb logs:\n${webLogs}`);
    }
  });

  test.afterAll(async () => {
    webProc?.kill();
    collabProc?.kill();
    await mockSupabase?.close();
  });

  test("verifies multi-session drawing, cursors, isolated undo, chat, stickers, persistence, and private room protection", async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    // 1. Player A signs in as Guest and creates a PRIVATE room
    await pageA.goto("/auth?mode=guest");
    await pageA.fill("#guest-username", "AlphaArtist");
    await pageA.click('button:has-text("Continue as Guest")');
    await pageA.waitForURL("**/dashboard");

    await pageA.click('button:has-text("Create Room")');
    await pageA.fill("#room-name", "E2E Arena");
    // Toggle Public Lobby off -> Private room
    await pageA.locator('[role="dialog"] [role="switch"]').click();
    await pageA.click('button:has-text("Launch Whiteboard Room")');
    await pageA.waitForURL("**/room/*");

    const roomUrl = pageA.url();
    const roomCode = roomUrl.split("/room/")[1]!;
    expect(roomCode).toMatch(/^[A-Z0-9]{8}$/);

    // Wait for Hocuspocus sync badge
    await expect(pageA.getByText("Synced")).toBeVisible();

    // 15. Unauthorized unauthenticated user cannot access private room or APIs
    const contextUnauth = await browser.newContext();
    const unauthPage = await contextUnauth.newPage();
    await unauthPage.goto(`/room/${roomCode}`);
    await unauthPage.waitForURL("**/auth**");

    const roomRecord = mockSupabase.tables.rooms[0]!;
    const collabDenied = await contextUnauth.request.post("/api/collab/token", {
      data: { roomId: roomRecord.id },
    });
    expect(collabDenied.status()).toBe(401);

    // Authenticated non-member cannot query private room details or collab token (403 Forbidden)
    await pageB.goto("/auth?mode=guest");
    await pageB.fill("#guest-username", "BetaSketcher");
    await pageB.click('button:has-text("Continue as Guest")');
    await pageB.waitForURL("**/dashboard");

    // Private room must NOT appear in Player B's public lobby
    await expect(pageB.getByText("E2E Arena")).not.toBeVisible();
    const nonMemberTokenRes = await contextB.request.post("/api/collab/token", {
      data: { roomId: roomRecord.id },
    });
    expect(nonMemberTokenRes.status()).toBe(403);
    await contextUnauth.close();

    // 2. Player B joins via Room Code on dashboard
    await pageB.fill('input[placeholder="ABCD2345"]', roomCode);
    await pageB.click('button:has-text("Join")');
    await pageB.waitForURL(`**/room/${roomCode}`);
    await expect(pageB.getByText("Synced")).toBeVisible();

    // Verify both players see "2 online"
    await expect(pageA.getByText("2 online")).toBeVisible();
    await expect(pageB.getByText("2 online")).toBeVisible();

    // 3 & 4 & 5. Player A moves mouse & draws a stroke on Konva canvas; Player B sees live cursor
    const canvasA = pageA.locator("canvas").first();
    const boxA = (await canvasA.boundingBox())!;
    await pageA.mouse.move(boxA.x + 180, boxA.y + 180);
    await expect(
      pageB.getByTestId("whiteboard-stage-container")
    ).toHaveAttribute("data-active-cursors", /AlphaArtist/);

    await pageA.mouse.down();
    await pageA.mouse.move(boxA.x + 320, boxA.y + 240, { steps: 6 });
    await pageA.mouse.up();

    // Verify Player A and Player B both see non-empty Export element count (1 element synced!)
    await pageA.click('button:has-text("Export")');
    await expect(pageA.getByText("1 element")).toBeVisible();
    await pageA.keyboard.press("Escape");

    await pageB.click('button:has-text("Export")');
    await expect(pageB.getByText("1 element")).toBeVisible();
    await pageB.keyboard.press("Escape");

    // 6 & 7. Player B selects Rectangle tool and draws a shape
    await pageB.click('button[aria-label="Rectangle"]');
    const canvasB = pageB.locator("canvas").first();
    const boxB = (await canvasB.boundingBox())!;
    await pageB.mouse.move(boxB.x + 420, boxB.y + 180);
    await pageB.mouse.down();
    await pageB.mouse.move(boxB.x + 540, boxB.y + 280, { steps: 5 });
    await pageB.mouse.up();

    // Both players now have 2 elements
    await pageA.click('button:has-text("Export")');
    await expect(pageA.getByText("2 elements")).toBeVisible();
    await pageA.keyboard.press("Escape");

    // 9. Player A presses Undo (Ctrl+Z) -> ONLY Player A's stroke is undone; Player B's shape remains!
    await pageA.keyboard.press("Control+z");
    await pageA.click('button:has-text("Export")');
    await expect(pageA.getByText("1 element")).toBeVisible();
    await pageA.keyboard.press("Escape");

    await pageB.click('button:has-text("Export")');
    await expect(pageB.getByText("1 element")).toBeVisible();
    await pageB.keyboard.press("Escape");

    // 10. Real-time Chat between Player A and Player B
    await pageA.fill('textarea[placeholder*="Message squad"]', "Hello BetaSketcher!");
    await pageA.keyboard.press("Enter");
    await expect(pageA.getByText("Hello BetaSketcher!")).toBeVisible();
    await expect(pageB.getByText("Hello BetaSketcher!")).toBeVisible();

    // 11. Stickers placement & simultaneous drawing verification
    await pageB.click('button:has-text("Stickers")');
    await pageB.click('button[title="Place GG!"]');
    await pageA.click('button:has-text("Export")');
    await expect(pageA.getByText("2 elements")).toBeVisible();
    await pageA.keyboard.press("Escape");

    // 12. Voice panel gracefully surfaces unconfigured LiveKit status with Retry
    await pageA.click('button:has-text("Join Voice")');
    await expect(pageA.getByText("Voice unavailable")).toBeVisible();

    // 13. Browser refresh restores board state from Hocuspocus / DB snapshots
    await pageB.waitForTimeout(3000); // Allow debounced 2.5s Hocuspocus DB snapshot store
    await pageB.reload();
    await expect(pageB.getByText("Synced")).toBeVisible();
    await pageB.click('button:has-text("Export")');
    await expect(pageB.getByText("2 elements")).toBeVisible();
    await pageB.keyboard.press("Escape");

    // 14. Leaving and rejoining a room works cleanly
    await pageB.click('button:has-text("Leave")');
    await pageB.waitForURL("**/dashboard");
    await pageB.fill('input[placeholder="ABCD2345"]', roomCode);
    await pageB.click('button:has-text("Join")');
    await pageB.waitForURL(`**/room/${roomCode}`);
    await expect(pageB.getByText("Synced")).toBeVisible();

    await contextA.close();
    await contextB.close();
  });
});
