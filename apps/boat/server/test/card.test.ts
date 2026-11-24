import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import express from "express";
import { createFakeDb, type SqlParam } from "../src/db/pool.js";
import { createCardRouter, counts, storedCard } from "../src/card/routes.js";
import { sendError } from "../src/http.js";
import type { AuthedRequest } from "../src/types.js";

const u = "00000000-0000-4000-8000-000000000002";

function dbWith(state: Record<string, unknown> | null) {
  let stored = state;
  const db = createFakeDb((sql, params: SqlParam[]) => {
    if (/SELECT state FROM user_app_state/.test(sql)) return { rows: stored ? [{ state: stored }] : [], rowCount: stored ? 1 : 0 };
    if (/INSERT INTO user_app_state/.test(sql)) {
      const json = params.find((p): p is string => typeof p === "string" && p.startsWith("{"));
      if (json) stored = JSON.parse(json);
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  return { db, read: () => stored };
}

function app(db: ReturnType<typeof dbWith>["db"]) {
  const a = express();
  a.use(express.json());
  a.use((req, _res, next) => {
    (req as AuthedRequest).user = {
      id: u, email: "teacher@example.com", username: "桃桃", role: "user", token_version: 0, email_verified_at: "yes",
    } as AuthedRequest["user"];
    next();
  });
  a.use("/api", createCardRouter({ db }));
  a.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => sendError(res, error));
  return a;
}

async function withServer(db: ReturnType<typeof dbWith>["db"], run: (base: string) => Promise<void>) {
  const server = app(db).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  try { await run(base); } finally { server.closeAllConnections(); await new Promise<void>(r => server.close(() => r())); }
}

describe("digital card", () => {
  it("falls back to the account name and keeps email private by default", async () => {
    const { db } = dbWith(null);
    await withServer(db, async base => {
      const body = await (await fetch(`${base}/card`)).json();
      assert.equal(body.card.name, "桃桃");
      assert.equal(body.card.email, "");
      assert.equal(body.card.showEmail, false);
      assert.equal(body.card.bio, "");
    });
  });

  it("counts only the owner's own records", () => {
    const state = {
      version: 1,
      todo: [{ id: "a" }, { id: "b", completed: Date.now() }],
      done: [{ id: "c" }],
      ideas: [{ id: "i1" }, { id: "i2" }],
      routines: [{ id: "r1" }],
    };
    assert.deepEqual(counts(state), { open: 1, done: 1, ideas: 2, checklists: 1 });
  });

  it("saves edits next to the rest of the state and exposes email only when allowed", async () => {
    const { db, read } = dbWith({ version: 1, todo: [{ id: "a" }], ideas: [], projects: ["P"] });
    await withServer(db, async base => {
      const saved = await (await fetch(`${base}/card`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "桃桃老师", title: "教师", bio: "做工具的人", phone: "13800000000", website: "https://example.com", showEmail: true }),
      })).json();
      assert.equal(saved.card.name, "桃桃老师");
      assert.equal(saved.card.email, "teacher@example.com");
      assert.equal(saved.card.title, "教师");
      const listed = await (await fetch(`${base}/card`)).json();
      assert.equal(listed.card.name, "桃桃老师");
      assert.equal(listed.card.phone, "13800000000");
      assert.equal(listed.stats.open, 1);
      const state = read() as Record<string, unknown>;
      assert.deepEqual(state.projects, ["P"]);
      assert.equal((state.digitalCard as Record<string, unknown>).showEmail, true);
    });
  });

  it("validates fields and rejects bad input", async () => {
    const { db } = dbWith({ version: 1, todo: [], done: [], ideas: [], routines: [] });
    await withServer(db, async base => {
      const patch = (body: Record<string, unknown>) => fetch(`${base}/card`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      assert.equal((await patch({ name: "字".repeat(25) })).status, 400);
      assert.equal((await patch({ website: "example.com" })).status, 400);
      assert.equal((await patch({ showEmail: "yes" })).status, 400);
      assert.equal((await patch({ bio: 123 })).status, 400);
      assert.equal((await patch({ title: "就这样" })).status, 200);
    });
  });

  it("ignores invalid stored values instead of crashing", () => {
    assert.deepEqual(
      storedCard({ name: 42, title: "x".repeat(100), showEmail: "yes", website: "javascript:alert(1)" }),
      { name: "", title: "", bio: "", phone: "", website: "", showEmail: false },
    );
  });
});
