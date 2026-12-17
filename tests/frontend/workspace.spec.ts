import { test, expect, type Page } from "@playwright/test"
import fixtures from "../demo_data/fixtures.json" with { type: "json" }

async function sign_in(page: Page, account: keyof typeof fixtures.users) {
  const user = fixtures.users[account]
  await page.goto("/")
  await page.getByLabel("Email address").fill(user.email)
  await page.getByLabel("Password", { exact: true }).fill(user.password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(
    page.getByRole("heading", { name: "Workspace overview." })
  ).toBeVisible()
}

test("signed-out mobile navigation and accessible sign-up fields", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto("/projects")
  await expect(
    page.getByRole("heading", { name: "Welcome back" })
  ).toBeVisible()
  await page.getByRole("button", { name: "Show password" }).click()
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "text"
  )
  await page.getByRole("link", { name: "Create an account" }).click()
  await expect(page.getByLabel("Display name")).toBeVisible()
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "autocomplete",
    "new-password"
  )
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
})

test("freelancer can navigate contracts, delivery history, notifications and sign out", async ({
  page,
}) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await sign_in(page, "freelancer_asha")
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Projects", exact: true })
    .click()
  await page.getByLabel("Project name").fill("Harborlight")
  await page.getByRole("button", { name: "Filter" }).click()
  await page.getByRole("link", { name: "Harborlight Product Guide" }).click()
  await expect(page.getByRole("heading", { name: "Agreements" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Edit project" })).toBeVisible()
  await page
    .getByRole("link", { name: /Agreement v/ })
    .first()
    .click()
  await expect(page.getByRole("heading", { name: "Approvals" })).toBeVisible()
  await page.getByRole("link", { name: "Harborlight Product Guide" }).click()
  await page
    .getByRole("link", { name: /first delivery/i })
    .first()
    .click()
  await expect(
    page.getByRole("heading", { name: "Submission history" })
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: /Submission v1/i })
  ).toBeVisible()
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Notifications" })
    .click()
  await expect(
    page.getByRole("button", { name: "Mark all read" })
  ).toBeVisible()
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Profile" })
    .click()
  await expect(page.getByLabel("Display name")).toHaveValue(
    fixtures.users.freelancer_asha.displayName
  )
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(
    page.getByRole("heading", { name: "Welcome back" })
  ).toBeVisible()
  await page.goto("/workspace")
  await expect(
    page.getByRole("heading", { name: "Welcome back" })
  ).toBeVisible()
  expect(errors).toEqual([])
})

test("a client sees their own project role on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await sign_in(page, "client_omar")
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Projects", exact: true })
    .click()
  await page.getByRole("link", { name: "Harborlight Product Guide" }).click()
  await expect(
    page.getByRole("heading", { name: "Harborlight Product Guide" })
  ).toBeVisible()
  await expect(page.getByText("Client", { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Edit project" })).toHaveCount(0)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
})

test("draft editor sends structured milestones and preserves input on a conflict", async ({
  page,
}) => {
  await sign_in(page, "freelancer_asha")
  await page.getByRole("link", { name: "Juniper Editorial Toolkit" }).click()
  await page.getByRole("link", { name: "New draft" }).click()
  await page.getByLabel("Scope of work").fill("Deliver the approved layouts")
  await page.getByLabel("Milestone title").fill("Design review")
  await page.getByLabel("Deliverables", { exact: true }).fill("Review URL")
  await page.getByLabel(/^Amount/).fill("120.50")
  await page.getByLabel("Criterion 1").fill("Matches the brief")
  await page.getByRole("button", { name: "Add milestone" }).click()
  await page.getByRole("button", { name: "Remove milestone" }).last().click()
  let received
  await page.route("**/api/projects/*/agreements", async (route) => {
    received = route.request().postDataJSON()
    await route.fulfill({
      status: 409,
      json: { error: { message: "Draft changed. Refresh and try again." } },
    })
  })
  await page.getByRole("button", { name: "Save draft" }).click()
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Draft changed"
  )
  expect(received).toMatchObject({
    terms: {
      scope: "Deliver the approved layouts",
      milestones: [
        {
          title: "Design review",
          amount_minor: 12050,
          criteria: [{ description: "Matches the brief", mandatory: true }],
        },
      ],
    },
  })
  await expect(page.getByLabel("Milestone title")).toHaveValue("Design review")
})

test("new project collects priced milestones and dates in one request", async ({
  page,
}) => {
  await sign_in(page, "freelancer_asha")
  await page.getByRole("link", { name: "New project" }).click()
  await page.getByLabel("Project title").fill("Client handoff")
  for (let index = 0; index < 3; index++) {
    if (index) await page.getByRole("button", { name: "Add milestone" }).click()
    await page
      .getByLabel("Milestone title")
      .nth(index)
      .fill("Delivery " + (index + 1))
    await page
      .getByLabel("Deliverables", { exact: true })
      .nth(index)
      .fill("Reviewable work")
    await page.getByLabel("Fixed price (INR)").nth(index).fill("125.50")
    await page.getByLabel("Earliest start").nth(index).fill("2027-01-01")
    await page.getByLabel("Target delivery date").nth(index).fill("2027-01-01")
  }
  let payload
  await page.route("**/api/projects", async (route) => {
    payload = route.request().postDataJSON()
    await route.fulfill({
      status: 409,
      json: { error: { message: "Please retry" } },
    })
  })
  await page.getByRole("button", { name: "Create project" }).click()
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Please retry"
  )
  expect(payload).toMatchObject({
    title: "Client handoff",
    role: "client",
    sendProposal: true,
    milestones: [1, 2, 3].map((index) => ({
      title: "Delivery " + index,
      amount_minor: 12550,
      start_date: "2027-01-01",
      duration_days: 1,
    })),
  })
})

test("create project validates top-level milestone fields on the live API", async ({
  page,
}) => {
  await sign_in(page, "freelancer_asha")
  const response = await page.request.post("/api/projects", {
    data: {
      title: "Project validation check",
      milestones: [
        {
          title: "Checkout prototype",
          deliverables: "A working preview URL",
          amount_minor: 150000,
          start_date: "2027-01-12",
          duration_days: 0,
        },
      ],
    },
  })
  expect(response.status()).toBe(400)
  expect(await response.json()).toMatchObject({
    error: {
      code: "invalid_input",
      details: [{ path: "milestones.0.duration_days" }],
    },
  })
})

test("closing a completed project requires confirmation and uses the loaded revision", async ({
  page,
}) => {
  await sign_in(page, "client_omar")
  await page.getByRole("link", { name: "Harborlight Product Guide" }).click()
  const close = page.getByRole("button", { name: "Close project" })
  await expect(close).toBeVisible()

  let request_body
  await page.route("**/api/projects/*/lifecycle", async (route) => {
    request_body = route.request().postDataJSON()
    await route.fulfill({
      status: 409,
      json: { error: { message: "The project has changed." } },
    })
  })

  await close.click()
  const dialog = page.getByRole("alertdialog", { name: "Close this project?" })
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  expect(request_body).toBeUndefined()

  await close.click()
  await dialog.getByRole("button", { name: "Close project" }).click()
  await expect(dialog.getByRole("alert")).toContainText(
    "The project has changed."
  )
  expect(request_body).toMatchObject({
    action: "close",
    updatedAt: expect.any(String),
  })
})

test("freelancer can send a revised delivery from the project and keep the form on conflict", async ({
  page,
}) => {
  await sign_in(page, "freelancer_neil")
  await page.getByRole("link", { name: "Tamarind Studio Portfolio" }).click()
  const deliveries = page.getByRole("region", { name: "Milestone deliveries" })
  await expect(
    deliveries.getByText("Revision requested", { exact: true })
  ).toBeVisible()
  await deliveries.getByRole("link", { name: /Send delivery for/ }).click()
  const send = page.getByRole("form", { name: "Send revised delivery" })
  await expect(send.getByLabel("Deliverable name")).toHaveValue(
    "Delivery preview"
  )
  await send
    .getByLabel("Delivery URL")
    .fill("https://example.com/updated-preview")
  await send.getByLabel("Delivery notes").fill("Updated the preview.")
  let request_body
  await page.route(
    "**/api/projects/*/milestones/*/submissions",
    async (route) => {
      request_body = route.request().postDataJSON()
      await route.fulfill({
        status: 409,
        json: { error: { message: "The milestone was just updated." } },
      })
    }
  )
  await send.getByRole("button", { name: "Send to client for review" }).click()
  await expect(send.getByRole("alert")).toContainText(
    "The milestone was just updated."
  )
  expect(request_body).toMatchObject({
    note: "Updated the preview.",
    artifacts: [
      {
        name: "Delivery preview",
        external_url: "https://example.com/updated-preview",
      },
    ],
  })
  await expect(send.getByLabel("Delivery URL")).toHaveValue(
    "https://example.com/updated-preview"
  )
})

test("participants are visible on mobile and before approval", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await sign_in(page, "freelancer_asha")
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Projects", exact: true })
    .click()
  const row = page
    .getByRole("row")
    .filter({ hasText: "Juniper Editorial Toolkit" })
  const client_name = fixtures.users.client_leah.displayName
  await expect(
    row.getByText(client_name)
  ).toBeVisible()
  await row.getByRole("link", { name: "Juniper Editorial Toolkit" }).click()
  await expect(page.getByText(client_name, { exact: true })).toBeVisible()
  await page
    .getByRole("link", { name: /Agreement v/ })
    .first()
    .click()
  const approvals = page.getByRole("region", { name: "Approvals" })
  await expect(approvals.getByText(client_name, { exact: true })).toBeVisible()
  await expect(
    approvals.getByText(fixtures.users.freelancer_asha.displayName, {
      exact: true,
    })
  ).toBeVisible()
  await expect(
    approvals.getByText("Awaiting approval", { exact: true })
  ).toBeVisible()
})
