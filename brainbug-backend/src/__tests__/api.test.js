import { describe, it, expect, jest, beforeEach } from "@jest/globals";

/**
 * Drives the real Express app with supertest. The two Mongoose models are
 * replaced by small in-memory fakes that support the queries the
 * controllers use, so the routes, auth, analysis pipeline and response
 * shapes are all exercised without a database. Gemini is not configured,
 * so analyses come from the built-in checks.
 */

let users = [];
let bugs = [];
let nextId = 1;
const oid = () => (nextId++).toString(16).padStart(24, "0");

function matches(doc, filter) {
  return Object.entries(filter).every(([k, v]) => {
    if (v && typeof v === "object" && "$gte" in v) return doc[k] >= v.$gte;
    return String(doc[k]) === String(v);
  });
}

class Query {
  constructor(rows) {
    this.rows = rows;
  }
  sort(spec) {
    const [[key, dir]] = Object.entries(spec);
    this.rows = [...this.rows].sort((a, b) => (a[key] < b[key] ? -dir : a[key] > b[key] ? dir : 0));
    return this;
  }
  skip(n) {
    this.rows = this.rows.slice(n);
    return this;
  }
  limit(n) {
    this.rows = this.rows.slice(0, n);
    return this;
  }
  select() {
    return this;
  }
  lean() {
    return this;
  }
  then(resolve, reject) {
    return Promise.resolve(this.rows.map((r) => ({ ...r }))).then(resolve, reject);
  }
}

const FakeUser = {
  findOne: (filter) => {
    const found = users.find((u) => matches(u, filter));
    const q = Promise.resolve(found ? { ...found } : null);
    q.select = () => q;
    return q;
  },
  findById: async (id) => users.find((u) => u._id === String(id)) ?? null,
  create: async (data) => {
    const u = { _id: oid(), ...data };
    users.push(u);
    return u;
  },
};

function FakeBugEntry(data) {
  Object.assign(this, data);
}
FakeBugEntry.prototype.save = async function save() {
  const row = { _id: oid(), timestamp: new Date(), ...this, userId: String(this.userId) };
  bugs.push(row);
  return row;
};
FakeBugEntry.find = (filter) => new Query(bugs.filter((b) => matches(b, filter)));
FakeBugEntry.countDocuments = async (filter) => bugs.filter((b) => matches(b, filter)).length;
FakeBugEntry.distinct = async (field, filter) => [...new Set(bugs.filter((b) => matches(b, filter)).map((b) => b[field]))];
FakeBugEntry.deleteOne = async (filter) => {
  const before = bugs.length;
  bugs = bugs.filter((b) => !matches(b, filter));
  return { deletedCount: before - bugs.length };
};

jest.unstable_mockModule("../models/user.model.js", () => ({ default: FakeUser }));
jest.unstable_mockModule("../models/bugEntry.model.js", () => ({ default: FakeBugEntry }));

delete process.env.GEMINI_API_KEY;
delete process.env.HF_ENDPOINT_URL;
const request = (await import("supertest")).default;
const { createApp } = await import("../app.js");
const app = createApp();

async function signup(email = "dev@example.com") {
  const res = await request(app).post("/api/auth/signup").send({ name: "Dev", email, password: "longenough" });
  return res.body.token;
}

beforeEach(() => {
  users = [];
  bugs = [];
});

describe("auth", () => {
  it("validates sign-up input", async () => {
    const short = await request(app).post("/api/auth/signup").send({ name: "A", email: "a@b.co", password: "123" });
    expect(short.status).toBe(400);
    const badEmail = await request(app).post("/api/auth/signup").send({ name: "A", email: "nope", password: "longenough" });
    expect(badEmail.status).toBe(400);
  });

  it("signs up, refuses a duplicate, logs in and stores only a hash", async () => {
    const token = await signup();
    expect(token).toBeTruthy();
    expect(users[0].passwordHash).not.toBe("longenough");
    const dup = await request(app).post("/api/auth/signup").send({ name: "B", email: "DEV@example.com", password: "longenough" });
    expect(dup.status).toBe(409);
    const ok = await request(app).post("/api/auth/login").send({ email: "dev@example.com", password: "longenough" });
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ name: "Dev", email: "dev@example.com" });
    const wrong = await request(app).post("/api/auth/login").send({ email: "dev@example.com", password: "wrongpass" });
    expect(wrong.status).toBe(401);
  });

  it("protects every data route", async () => {
    for (const [method, path] of [["get", "/api/dashboard"], ["get", "/api/analytics"], ["get", "/api/bug-history"], ["get", "/api/bug-types"], ["post", "/api/analyze"]]) {
      const res = await request(app)[method](path);
      expect(res.status).toBe(401);
    }
    const bad = await request(app).get("/api/dashboard").set("Authorization", "Bearer not-a-token");
    expect(bad.status).toBe(401);
  });
});

describe("analysis", () => {
  it("analyses buggy code with the built-in checks, saves it and spots repeats", async () => {
    const token = await signup();
    const code = "def avg(xs):\n    return sum(xs) / len(xs)\n";
    const first = await request(app).post("/api/analyze").set("Authorization", `Bearer ${token}`).send({ code, filePath: "stats/avg.py" });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ saved: true, source: "static", language: "Python", repeat: null });
    expect(first.body.analysis.bugType).toBe("Division by Zero");
    expect(bugs[0]).toMatchObject({ projectName: "stats", language: "Python", bugType: "Division by Zero" });

    const second = await request(app).post("/api/analyze").set("Authorization", `Bearer ${token}`).send({ code, filePath: "stats/avg.py" });
    expect(second.body.repeat).toEqual({ bugType: "Division by Zero", count: 1 });
    expect(bugs[1].isRepeat).toBe(true);
  });

  it("does not save clean code, and rejects empty input", async () => {
    const token = await signup();
    const clean = await request(app).post("/api/analyze").set("Authorization", `Bearer ${token}`).send({ code: "const a = 1;" });
    expect(clean.body).toMatchObject({ saved: false });
    expect(clean.body.analysis.hasBug).toBe(false);
    expect(bugs).toHaveLength(0);
    const empty = await request(app).post("/api/analyze").set("Authorization", `Bearer ${token}`).send({ code: "  " });
    expect(empty.status).toBe(400);
  });
});

describe("history, dashboard and analytics", () => {
  async function seeded() {
    const token = await signup();
    const auth = { Authorization: `Bearer ${token}` };
    await request(app).post("/api/analyze").set(auth).send({ code: "for (let i = 0; i <= xs.length; i++) {}", filePath: "web/a.js" });
    await request(app).post("/api/analyze").set(auth).send({ code: "return total / len(xs)", filePath: "api/b.py" });
    await request(app).post("/api/analyze").set(auth).send({ code: "return total / len(ys)", filePath: "api/c.py" });
    return auth;
  }

  it("returns the shapes the frontend reads", async () => {
    const auth = await seeded();
    const dash = await request(app).get("/api/dashboard").set(auth);
    expect(dash.body.stats).toMatchObject({ totalBugs: 3, mostCommonMistake: "Division by Zero" });
    expect(dash.body.bugsOverTime).toHaveLength(30);
    expect(dash.body.recentBugs[0]).toEqual(expect.objectContaining({ type: expect.any(String), file: expect.any(String), line: 1 }));

    const ana = await request(app).get("/api/analytics?tzOffset=0").set(auth);
    expect(ana.body.bugTypeDistribution[0]).toEqual({ name: "Division by Zero", value: 2 });
    expect(ana.body.bugsByProject).toEqual(expect.arrayContaining([{ project: "api", bugs: 2 }]));
    expect(ana.body.bugsByLanguage).toEqual(expect.arrayContaining([{ language: "Python", bugs: 2 }]));
    expect(ana.body.heatmap).toHaveLength(12);
    expect(ana.body.roadmap.length).toBeGreaterThan(0);

    const types = await request(app).get("/api/bug-types").set(auth);
    expect(types.body).toEqual(["Division by Zero", "Off-by-One Error"]);

    const hist = await request(app).get("/api/bug-history?type=Division%20by%20Zero").set(auth);
    expect(hist.body.data).toHaveLength(2);
    expect(hist.body.pagination.total).toBe(2);
  });

  it("keeps each user's bugs private, ignoring any userId in the query", async () => {
    await seeded();
    const otherToken = await signup("other@example.com");
    const ownerId = users[0]._id;
    const hist = await request(app).get(`/api/bug-history?userId=${ownerId}`).set("Authorization", `Bearer ${otherToken}`);
    expect(hist.body.data).toHaveLength(0);
    const del = await request(app).delete(`/api/bug-history/${bugs[0]._id}`).set("Authorization", `Bearer ${otherToken}`);
    expect(del.status).toBe(404);
    expect(bugs).toHaveLength(3);
  });

  it("lets a user delete their own entry", async () => {
    const auth = await seeded();
    const res = await request(app).delete(`/api/bug-history/${bugs[0]._id}`).set(auth);
    expect(res.status).toBe(204);
    expect(bugs).toHaveLength(2);
  });
});
