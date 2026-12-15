import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { createClient } from "@supabase/supabase-js"

const fixtures = JSON.parse(
  await readFile(new URL("fixtures.json", import.meta.url), "utf8")
)
const app = new URL(process.argv[2] ?? "http://localhost:3000")
if (!["localhost", "127.0.0.1", "[::1]"].includes(app.hostname))
  throw new Error(
    "Start the app locally with disposable Supabase test settings"
  )
const [testFlag, projectRef] = process.argv.slice(3)
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const secretKey = process.env.SUPABASE_SECRET_KEY
assert.equal(
  testFlag,
  "--test-project",
  "Pass --test-project with your Supabase test project reference"
)
assert.match(
  projectRef ?? "",
  /^[a-z0-9]{20}$/,
  "Pass a Supabase test project reference"
)
assert.equal(
  new URL(supabaseUrl).hostname,
  `${projectRef}.supabase.co`,
  "The test project must match .env.local"
)
assert.notEqual(
  process.env.NODE_ENV,
  "production",
  "Demo seeding is restricted to test environments"
)
assert.ok(
  secretKey,
  "Load SUPABASE_SECRET_KEY from your test project's .env.local"
)
const admin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function _request(
  path,
  { method = "GET", body, cookies, expected = 200, token } = {}
) {
  const headers = new Headers()
  if (cookies?.size)
    headers.set(
      "cookie",
      [...cookies].map(([name, value]) => `${name}=${value}`).join("; ")
    )
  if (token) headers.set("authorization", `Bearer ${token}`)
  if (body !== undefined && !(body instanceof FormData)) {
    headers.set("content-type", "application/json")
    body = JSON.stringify(body)
  }
  const response = await fetch(new URL(path, app), { method, headers, body })
  const payload = await response.json()
  assert.equal(
    response.status,
    expected,
    `${method} ${path}: ${JSON.stringify(payload.error)}`
  )
  if (cookies)
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(";", 1)[0]
      const separator = pair.indexOf("=")
      cookies.set(pair.slice(0, separator), pair.slice(separator + 1))
    }
  return payload.data
}

const sessions = new Map()
const existingUsers = new Map()
for (let page = 1; ; page++) {
  const { data, error } = await admin.auth.admin.listUsers({
    page,
    perPage: 100,
  })
  if (error) throw new Error(`Could not list demo accounts (${error.code})`)
  for (const user of data.users) existingUsers.set(user.email, user)
  if (!data.nextPage) break
}

for (const [label, account] of Object.entries(fixtures.users)) {
  const cookies = new Map()
  let demoUser = existingUsers.get(account.email)
  if (demoUser) {
    assert.equal(
      demoUser.app_metadata.demo_fixture,
      true,
      `Account ${account.email} already exists outside the demo fixtures`
    )
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: account.email,
      password: account.password,
      email_confirm: true,
      user_metadata: { display_name: account.displayName },
      app_metadata: { demo_fixture: true },
    })
    if (error)
      throw new Error(
        `Could not create demo account ${account.email} (${error.code})`
      )
    demoUser = data.user
  }
  await _request("/api/auth/sign-in", {
    method: "POST",
    cookies,
    body: { email: account.email, password: account.password },
  })
  const session = await _request("/api/auth/session", { cookies })
  assert.equal(
    session.user.id,
    demoUser.id,
    "The running app must use the same test project"
  )
  assert.equal(session.profile.display_name, account.displayName)
  sessions.set(label, cookies)
}

const created = []
const signed = []
for (const fixture of fixtures.projects) {
  const freelancer = sessions.get(fixture.freelancer)
  const client = sessions.get(fixture.client)
  const outsider = [...sessions.values()].find(
    (cookies) => cookies !== freelancer && cookies !== client
  )
  const post = (path, cookies, body, expected = 200) =>
    _request(path, { method: "POST", body, cookies, expected })

  const project = await post(
    "/api/projects",
    freelancer,
    {
      title: fixture.title,
      summary: fixture.scope,
      details: { demo_fixture: fixture.target },
    },
    201
  )
  const projectPath = `/api/projects/${project.id}`
  assert.equal(
    (await _request(projectPath, { cookies: freelancer })).total_amount_minor,
    "0"
  )
  created.push({
    id: project.id,
    title: fixture.title,
    scenario: fixture.target,
  })
  await _request(projectPath, { cookies: outsider, expected: 404 })
  await _request(projectPath, {
    method: "PUT",
    cookies: freelancer,
    body: {
      title: fixture.title,
      summary: fixture.scope,
      details: { demo_fixture: fixture.target },
    },
  })
  const invite = await post(
    `${projectPath}/invites`,
    freelancer,
    { email: fixtures.users[fixture.client].email },
    201
  )
  await post("/api/invites/redeem", outsider, { token: invite.token }, 403)
  if (fixture.target === "invited") {
    const link = new URL(invite.url)
    const page = await fetch(new URL(link.pathname + link.search, app))
    assert.ok(page.ok)
    assert.match(await page.text(), /Sign in and accept/)
    created.at(-1).inviteUrl = invite.url
    continue
  }

  await post("/api/invites/redeem", client, { token: invite.token })
  await _request(projectPath, {
    method: "PUT",
    cookies: client,
    expected: 403,
    body: { title: "Unauthorized edit", summary: fixture.scope, details: {} },
  })
  const earliestStartDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
  }).format(new Date())
  const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString()
  const agreement = await post(
    `${projectPath}/agreements`,
    freelancer,
    {
      earliestStartDate,
      expiresAt,
      terms: {
        scope: fixture.scope,
        milestones: [
          {
            title: "First delivery",
            deliverables: fixture.deliverable,
            amount_minor: fixture.amount_minor,
            duration_days: 7,
            revision_allowance: 1,
            required_artifacts: ["Delivery preview"],
            criteria: [{ key: "delivery", description: fixture.deliverable }],
          },
        ],
      },
    },
    201
  )
  if (fixture.target === "draft") continue

  const documentPath = `${projectPath}/agreements/${agreement.id}`
  const { contentHash } = await post(`${documentPath}/publish`, freelancer)
  assert.equal(
    (await post(`${documentPath}/approve`, freelancer, { contentHash })).state,
    "published"
  )
  if (fixture.target === "one_approval") continue

  assert.equal(
    (await post(`${documentPath}/approve`, client, { contentHash })).state,
    "executed"
  )
  assert.equal(
    (await _request(projectPath, { cookies: client })).total_amount_minor,
    String(fixture.amount_minor)
  )
  signed.push({ path: documentPath, client, outsider })
  const [milestone] = await _request(`${projectPath}/milestones`, {
    cookies: freelancer,
  })
  const milestonePath = `${projectPath}/milestones/${milestone.id}`
  const form = new FormData()
  const file = `Demo artifact for ${fixture.title}\n`
  form.set("file", new File([file], "delivery.txt", { type: "text/plain" }))
  const upload = await post(`${milestonePath}/uploads`, freelancer, form, 201)
  assert.equal(upload.sha256, createHash("sha256").update(file).digest("hex"))
  const uploadPath = `${milestonePath}/uploads/${upload.upload_id}`
  await _request(uploadPath, { cookies: client, expected: 404 })
  const submission = await post(
    `${milestonePath}/submissions`,
    freelancer,
    {
      note: "Initial delivery for review.",
      artifacts: [
        {
          name: "Delivery preview",
          upload_id: upload.upload_id,
          criterion_keys: ["delivery"],
        },
        {
          name: "Project reference",
          external_url: "https://example.com/",
          criterion_keys: [],
        },
      ],
    },
    201
  )
  await _request(uploadPath, { cookies: outsider, expected: 404 })
  const download = await _request(uploadPath, { cookies: client })
  assert.equal(download.sha256, upload.sha256)
  assert.equal(await (await fetch(download.url)).text(), file)

  const reviewPath = `${milestonePath}/submissions/${submission.id}/review`
  if (fixture.target === "revision_requested") {
    const review = await post(reviewPath, client, {
      action: "defect",
      decisions: { delivery: "defect" },
      feedback: "Add descriptive captions before resubmitting.",
    })
    assert.equal(review.state, "revision_requested")
  } else {
    assert.equal(
      (
        await post(reviewPath, client, {
          action: "accept",
          decisions: { delivery: "satisfied" },
        })
      ).state,
      "accepted"
    )
    const completed = await _request(projectPath, { cookies: freelancer })
    assert.equal(completed.state, "completed")
  }
}

const workerToken = process.env.CRON_SECRET
if (workerToken) {
  await _request("/api/internal/pdfs", { method: "POST", expected: 401 })
  await _request("/api/internal/pdfs", { method: "POST", token: workerToken })
  for (const agreement of signed) {
    await _request(`${agreement.path}/document`, {
      cookies: agreement.outsider,
      expected: 404,
    })
    const document = await _request(`${agreement.path}/document`, {
      cookies: agreement.client,
    })
    const response = await fetch(document.url)
    assert.ok(response.ok)
    const bytes = Buffer.from(await response.arrayBuffer())
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      document.sha256
    )
  }
}

console.table(created)
