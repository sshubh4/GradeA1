# Testing Guide: User Stories, Acceptance Tests & Task Tests

This guide synthesizes **CSE 442** material from **Lecture 02** (requirements & user stories), **Lecture 05** (Scrum, stories vs tasks), **Lecture 06** (acceptance tests), and **Lecture 07** (task tests). Use it to align backlog cards, sprint work, and how you verify **frontend**, **backend**, and **end-to-end** behavior. **Section 1b** walks through writing a user story. **Section 2b** is the format for **user-story acceptance tests** on **Cattle** (VPN first, plain-language steps, **Test 1** / **Test 2** headings). **Sections 4** and **5b** are **backend** (`curl`) and **frontend** (browser) **task tests**—both use **Aptitude** URLs in this project (`https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/...`).

---

## How to use this guide (not a fixed test script)

This document is a **conventions + lecture reference**. You can **paste it into a chat** so an assistant knows *how* to write tests (shapes, hosts, tone). It is **not** a single canonical checklist for every feature.

| Stays the same (follow the guide) | Changes every time (you or the chat decide) |
|-----------------------------------|-----------------------------------------------|
| Rules for **user stories** (template, observable outcomes) | The **role**, **action**, and **outcome** text on the card |
| **User-story acceptance** format in **section 2b**: VPN/eduroam step 1, **Cattle** URLs, plain **Test 1** / **Test 2** / … headings only, simple language | **How many** tests, **titles** are not limited to the samples—add or remove tests for the story |
| **Backend task** format in **section 4**: `curl`, cookies, verify status/JSON, **Aptitude** API base | **Endpoints**, payloads, file paths, accounts, expected messages, and **number** of task tests |
| **Frontend task** format in **section 5b**: **Test N — Title (Role)**, “Click this link…”, login steps, **Verify** lines, **Logout** | **Routes**, copy on screen, seed-dependent lines, **DevTools** tests, and **count** of tests |

**Sample blocks** in this file (for example My Performance Tests 1–4 in **section 2b**, `upload_student_schedule.php` in **section 4**, instructor home in **section 5b**) are **fixed teaching examples**. They stay in the document as **reference patterns** for humans and for AI. **Do not edit or replace those example tests** when working on a different user story—new acceptance tests for new stories belong in **your card, doc, or chat**, written by applying the **rules** and learning **from** the examples, not by overwriting the guide.

When you ask for tests in a chat, name the **feature or endpoint**, **environment** if non-default, and any **must-have scenarios**; the assistant should apply this guide’s **formats** and produce **new** titles and steps that match **your** topic—without changing the guide’s embedded examples.

---

## 1. What “correct” user stories look like (Lecture 02 & 05)

### Template (everyone must share the same shape)

**As a** `<role>`,  
**I want** `<action that starts the feature>`,  
**so I** `<observable outcome>`.

| Part | Rule |
|------|------|
| **Role** | Specific user (not “user”); enough detail that the need is clear. |
| **Action** | What the user does to *start* the feature (only the user’s actions). |
| **Observable outcome** | What the user *sees* or experiences to know it worked—must be **testable** and **observable**. |

### What stories are *not*

- They are not implementation (“the server does X”).
- They skip **how** engineers build it; that belongs in **tasks**.
- A feature **starts** at the action and **ends** when the observable outcome appears (Lecture 02).

### The “3 Cs” (Lecture 05 — Ron Jeffries)

1. **Conversation** — Discover needs; stories stay short on purpose.  
2. **Card** — One simple story per feature; template keeps it comparable across the team.  
3. **Confirmation** — **Agreement** is checked with **acceptance tests** (not vague trust).

So a “correct” user story is incomplete until it has **confirmation**: tests that say what “done” means for the client.

---

## 1b. How to write a user story (step by step)

Follow these steps in order. Do **not** skip straight to “how we will code it.”

1. **Name the real person type**  
   Ask: *Who* needs this? Write a **role** that is specific (e.g. “student enrolled in courses,” “instructor managing a section”), not the word “user.”

2. **Say what they do to start**  
   Ask: What **one action** does that person take in the app to begin this feature (click something, open a page, submit a form)? That is the **I want** line.

3. **Say what they see when it works**  
   Ask: What will they **see on the screen** (or hear, if audio) so they know it succeeded? That is the **so I** line. If you cannot point to something **visible or clearly observable**, the story is not ready.

4. **Check the three “gotchas” from lecture**  
   - Only the **user’s** actions (not “the database updates”).  
   - Only the **user’s** outcome (not internal logs).  
   - Add **only** details that belong in a short story; put the rest in **acceptance tests**.

5. **Write acceptance tests next**  
   Confirmation (tests) is part of the same card. See **section 2** and **section 2b** below.

### Format (copy-paste skeleton)

Use exactly three lines for the story text on the card:

```text
As a <role>,
I want <action that starts the feature>,
so I <observable outcome I can verify>.
```

### Starter lines (examples you can adapt)

Pick **one** opening and finish the second and third lines for your feature.

**Student-facing**

```text
As a student logged into the Wellness Hub,
I want to open the My Performance page from the top navigation,
so I can see my workload trend and stress information for the current week.
```

```text
As a student who needs to plan my week,
I want to see my upcoming deadlines in one place,
so I know what is due soon without opening each course.
```

**Instructor-facing**

```text
As an instructor logged into the Wellness Hub,
I want to open the My Performance page,
so I can see a high-level overview of workload across my courses.
```

Replace the middle and last lines with **your** action and **your** observable result. Keep the last line something a tester could check in the browser without reading code.

---

## 2. Acceptance tests = “correct” tests of user stories (Lecture 06)

Acceptance tests **add the detail** the story leaves out. They are run in a context like **production** (e.g. **Cattle** in course examples): the **client** (or PM acting as client) runs them at release to decide if the story is satisfied.

### What good acceptance tests do

- **Clear targets** — Step-by-step; anyone can follow.  
- **Confirm shared understanding** — Exact **inputs** and **outputs** (wording, capitalization, decimals, formats matter).  
- **Clarify errors** — What happens on bad input, empty search, invalid file, etc.  
- **Step-by-step instructions** — Include **links** to real pages so “their mistakes are your fault” is minimized (Lecture 06).  
- **Only the user’s experience** — Results **inside the app** as the user would see them.

### Happy path vs alternate paths (Lecture 06)

| Type | Meaning |
|------|--------|
| **Happy path** | Normal success flow—still required. |
| **Alternate paths** | Real users break things: long input, duplicates, invalid data, typos, “wrong” actions, edge cases. |

Examples of alternate-path themes from lecture: **input overflow**, **duplicate submissions**, **invalid/zero/negative data**, **typos**, **reloads**, **invalid files**, **empty search**—each should have an expected behavior (error message, no crash, readable result).

### Important limitation (Lecture 06 & 07)

Testing **shows the presence of bugs, not their absence**. You need **enough** tests that stakeholders **trust** the feature—not “trust me, bro.”

### Tie to sprints (Lecture 05 & 06)

- Sprints end with a **released** version; the **client verifies** each completed story using acceptance tests.  
- If expectations weren’t nailed down in tests, **misunderstandings** look like dev failure—even when the story text was vague (e.g. “final grade” without numeric vs letter agreement).

---

## 2b. Acceptance test format for user stories (Cattle only)

This subsection is **only** for **acceptance tests** tied to **user stories** in this project. Task-level developer tests do **not** need to follow this URL or VPN pattern.

**Rules**

| Rule | Detail |
|------|--------|
| **Network** | Step **1** of every numbered test is always: connect from **UB eduroam** or **UB VPN** (include the VPN help link once per test). |
| **Environment** | For user-story acceptance tests, use **Cattle** base URLs only: `https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/...` |
| **Step 2** | Step **2** is always: open the **webpage under test**—usually “open your browser and in the address bar go to” the **full Cattle link**. If the test needs a **private/incognito** window first, combine that with pasting the link in **one** step so step 2 is still “open this page.” Be explicit—assume the reader has never used the site. |
| **Voice** | Short sentences. Name buttons and page titles exactly as they appear. Say “click,” “type,” “verify,” “you should see.” No jargon (no “endpoint,” “API,” “JSON”). |
| **Headings** | Number tests **Test 1**, **Test 2**, **Test 3**, … only—no extra words in the heading. |
| **Granular navigation** | For browser tests, spell out **where the tester is after each action**: e.g. after login you **land on the Home page** (address bar shows `…/homepage`); then **in the dark blue top bar** click **My Performance**—do not skip straight to the deep link unless you also give the long path. Name the bar (“top navigation,” “dark blue bar”), the **exact link label**, and what should appear next (page title, URL fragment). Assume the reader has never used the app. |

**VPN / network line (use as step 1 in every test)**

```text
Ensure you are connected to eduroam or using the UB VPN (https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html).
```

### Example: My Performance (sample acceptance tests on Cattle)

These examples match the format above. They are **reference material**—keep them as-is in this file; write **new** tests for other stories elsewhere (see **How to use this guide** at the top).

### Test 1

1. Ensure you are connected to eduroam or using the UB VPN (https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html).
2. Open your web browser. In the address bar, go to: `https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/homepage`
3. Log in with **test@example.com** and password **testpassword123** (type them in the boxes on the page and click the button to sign in).
4. Look at the **dark blue bar** at the top. Click **My Performance**.  
   (You can also open this link directly: `https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/my-performance`.)
5. Verify the page loads with **no error message** filling the screen.
6. Verify you see a section titled **Weekly Workload Trend** with **seven** day labels (Mon through Sun) and short text inviting you to click a day to see stress level.
7. Click **one** weekday (for example Monday). Verify text appears **under** that area naming that day and showing a stress level such as **Low**, **Medium**, or **High**.
8. Verify you see an **Overall Status** (or similar) area with **Overall Workload Level**, **Current Stress Trend**, and **Average Completion Rate**, with labels and filled bars.
9. Verify an **Interpretation Guide** (or similar) card explains workload in plain language.
10. Click the white **Logout** button. Verify you return to the **login** page.

### Test 2

1. Ensure you are connected to eduroam or using the UB VPN (https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html).
2. Open your web browser. In the address bar, go to: `https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/homepage`
3. Log in with an **instructor** account (for example **testinstructor@example.com** and **password**, if your team has that account on Cattle).
4. Open: `https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/my-performance`
5. Verify the text at the top describes an **instructor** or **overview** style message (not the same as the student-only view).
6. Verify **Weekly Workload Trend** shows seven days. Click one day and verify the text below uses **instructor**-style wording about stress or workload.
7. Click **Logout**. Verify you return to the **login** page.

### Test 3

1. Ensure you are connected to eduroam or using the UB VPN (https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html).
2. Open a **private** or **incognito** window (so you are not logged in). In the address bar, go to: `https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/my-performance`
3. Verify you are **not** shown the full My Performance content: you should be taken to the **login** page or otherwise blocked until you sign in.

### Test 4

1. Ensure you are connected to eduroam or using the UB VPN (https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html).
2. Open your web browser. In the address bar, go to: `https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/homepage`
3. Log in with **test@example.com** and **testpassword123**.
4. Click **My Performance** in the top bar (or open `https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/my-performance`).
5. Click **Monday** in the weekly trend. Read the line that names the day and the stress level.
6. Click **Wednesday**. Verify the line **updates** to say **Wednesday** and shows a stress level for that day.
7. Click **Logout**.

---

## 3. Tasks vs user stories (Lecture 05 & 07)

| | **User story** | **Task** |
|---|----------------|----------|
| **Audience** | Everyone (client, PM, team) | **Developers only** |
| **Language** | Non-technical, user view | Technical (APIs, DB, files, URLs) |
| **Scope** | One feature from outside the system | A **slice** of implementation work |
| **Tests** | **Acceptance tests** (client, prod-like) | **Task tests** (during development, **test** environment) |

- Stories are decomposed into **tasks**; each story lists tasks that **block** it until done (Lecture 05).  
- Good decomposition: tasks **small enough to finish in ~1–2 days**, **minimize dependencies**, and—where it helps—**separate front-end and back-end** so each side can be tested (Lecture 05).

---

## 4. Task tests = “correct” tests during development (Lecture 07)

Task tests prove **your** piece of the story is done **before** the client runs acceptance tests. They can be:

- **Step-by-step manual** procedures, or  
- **Automated** tests (“unit tests” and similar).

Neither approach **guarantees** correctness; both have tradeoffs (speed vs effort, human error vs setup cost) (Lecture 07).

### Four conditions “good” task tests should satisfy (Lecture 07)

1. **Details state what must be developed** — Inputs/outputs are explicit.  
2. **Breadth creates trust** — Cover common cases and **boundaries** (statements/branches/paths thinking from lecture slides).  
3. **Examples of use** — Especially across team boundaries: tests document how to call or use your piece.  
4. **Narrow bug location** — Prefer **one bug per failing test** where practical; tests that only depend on **this** task isolate failures.

### “Details” means both inputs and outputs (Lecture 07)

**Inputs to specify (examples):**

- Paths, files, URLs called  
- Tables and **columns**  
- Usernames, passwords, sample text  

**Outputs to specify (examples):**

- Page/text the user sees (describe content; not “magic”)  
- Redirect **URL**  
- **DB** rows added/updated  
- **Error messages** shown  

### Backend task tests: `curl` against HTTP APIs (project convention)

For **PHP API** work under `backend/api/`, task tests are often written as **copy-paste `curl` commands** in the terminal. That matches Lecture 07’s idea of **explicit inputs and outputs**, and gives reviewers a **reproducible** script.

**How each task test is structured**

1. **Heading** — `Task Test N – <what you are proving>` (one main scenario per numbered test when possible).  
2. **Open your terminal.**  
3. **One or more `curl` commands** — Multiple curls in the **same** task test are fine when they belong together (for example: **log in** and save a cookie, then **call** the endpoint under test).  
4. **Verify** lines — After each curl (or after the group), state the expected **HTTP status**, important **headers** (for example `Set-Cookie` with `auth_token` and `HttpOnly`), and **JSON body** shape (`success`, `message`, `error`, etc.).

**Environment and URLs**

- **Backend task tests** for this project use **Aptitude** only. API base:  
  `https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/`  
- For **local development**, you may point `curl` at your machine’s PHP server instead; keep paths like `/backend/api/login.php` the same.  
- **User-story acceptance tests** in the browser follow **section 2b** (**Cattle** URLs). Do not mix Cattle and Aptitude on the same card without labeling which is which.

**`curl` habits that work well**

- **JSON login:** `-H 'Content-Type: application/json' -d '{"email":"...","password":"..."}'`  
- **Cookie jar:** `-c student_cookies.txt` on login; `-b student_cookies.txt` on later requests.  
- **File upload:** `-F "schedule_file=@/absolute/path/to/file.csv"`  
- **Visibility:** `-v` to see status line and response headers when verifying cookies or redirects.  
- **Paths:** Before running the examples, set your clone root so paths are portable:  
  `export REPO="/absolute/path/to/s26-gradea1"`  
  Then use `"$REPO/backend/test/work_schedule.csv"` in `-F` arguments (repo includes `backend/test/work_schedule.csv`).

**Breadth (be exhaustive)**

For an upload or similar endpoint, aim to cover **happy path** plus **real failure modes**: missing file, wrong file type, **unauthenticated**, payload **too large**, **malformed** content, and **wrong role** if the endpoint is student-only or instructor-only. Add more task tests if your API has extra branches (duplicate upload, wrong course id, etc.).

---

#### Example: `upload_student_schedule.php` (exhaustive task tests on Aptitude)

Use these as a **template** for other endpoints: same structure, swap URL, body, and expected status/message.

**Setup (once per terminal session)**

```text
export REPO="/absolute/path/to/s26-gradea1"
```

Replace `/absolute/path/to/s26-gradea1` with the full path to **your** clone of this repository.

##### Task Test 1 – Verify that uploading correct file works

1. Open your terminal.  
2. Paste the following and press Enter to log in as a student and save the auth cookie:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/login.php' \
  -H 'Content-Type: application/json' \
  -d '{"email":"test1@buffalo.edu","password":"password"}' \
  -c student_cookies.txt -v
```

3. Verify HTTP response status is **200**, the response includes a **Set-Cookie** header for **auth_token** with **HttpOnly**, and the body contains `"success":true`.  
4. In the same terminal, paste the following and press Enter to upload a valid schedule file:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/upload_student_schedule.php' \
  -F "schedule_file=@${REPO}/backend/test/work_schedule.csv" \
  -b student_cookies.txt -v
```

5. Verify HTTP response status is **200** and the body is valid JSON with **`success`: true** and a message like **`Schedule added`**.

##### Task Test 2 – Request without file

1. Open your terminal.  
2. Paste the following and press Enter to log in as a student and save the auth cookie:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/login.php' \
  -H 'Content-Type: application/json' \
  -d '{"email":"test1@buffalo.edu","password":"password"}' \
  -c student_cookies.txt -v
```

3. Verify HTTP response status is **200**, the response includes a **Set-Cookie** header for **auth_token** with **HttpOnly**, and the body contains `"success":true`.  
4. Paste the following to send the request **without** a file part:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/upload_student_schedule.php' \
  -b student_cookies.txt -v
```

5. Verify HTTP status is **400 Bad Request** and the body is valid JSON with an error message like **`No file uploaded`**.

##### Task Test 3 – Unsupported file type

1. Open your terminal.  
2. Paste the following and press Enter to log in as a student and save the auth cookie:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/login.php' \
  -H 'Content-Type: application/json' \
  -d '{"email":"test1@buffalo.edu","password":"password"}' \
  -c student_cookies.txt -v
```

3. Verify **200**, **Set-Cookie** / **auth_token** / **HttpOnly**, and `"success":true`.  
4. Paste the following to create a dummy **.exe** and upload it:

```bash
echo "fake" > /tmp/virus.exe && \
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/upload_student_schedule.php' \
  -F 'schedule_file=@/tmp/virus.exe' \
  -b student_cookies.txt -v
```

5. Verify HTTP status is **400 Bad Request** and the body is valid JSON with an error message like **`Invalid file type`**.

##### Task Test 4 – Upload schedule without logging in

1. Open your terminal.  
2. **Do not** log in.  
3. Paste the following to attempt upload **without** an auth cookie:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/upload_student_schedule.php' \
  -F "schedule_file=@${REPO}/backend/test/work_schedule.csv" \
  -v
```

4. Verify HTTP status is **401 Unauthorized**.  
5. Verify the body is valid JSON with an error message like **`Authentication required`**.

##### Task Test 5 – Upload file size too large

1. Open your terminal.  
2. Paste the following and press Enter to log in as a student and save the auth cookie:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/login.php' \
  -H 'Content-Type: application/json' \
  -d '{"email":"test1@buffalo.edu","password":"password"}' \
  -c student_cookies.txt -v
```

3. Verify **200**, **Set-Cookie** / **auth_token** / **HttpOnly**, and `"success":true`.  
4. Paste the following to create a **3 MB** dummy file and upload it:

```bash
dd if=/dev/zero of=/tmp/massive_dummy_file.csv bs=1048576 count=3 2>/dev/null && \
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/upload_student_schedule.php' \
  -F 'schedule_file=@/tmp/massive_dummy_file.csv' \
  -b student_cookies.txt -v
```

5. Verify HTTP status is **413 Payload Too Large** or **400 Bad Request**, and the body is valid JSON with an error like **`File exceeds maximum allowed size`**.

##### Task Test 6 – Upload improperly formatted file

1. Open your terminal.  
2. Paste the following and press Enter to log in as a student and save the auth cookie:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/login.php' \
  -H 'Content-Type: application/json' \
  -d '{"email":"test1@buffalo.edu","password":"password"}' \
  -c student_cookies.txt -v
```

3. Verify **200**, **Set-Cookie** / **auth_token** / **HttpOnly**, and `"success":true`.  
4. Paste the following to create a corrupted CSV and upload it:

```bash
printf 'garbage,nonsense\nfoo,bar\n' > /tmp/corrupted_schedule.csv && \
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/upload_student_schedule.php' \
  -F 'schedule_file=@/tmp/corrupted_schedule.csv' \
  -b student_cookies.txt -v
```

5. Verify HTTP status is **422 Unprocessable Entity** or **400 Bad Request**, and the body is valid JSON with an error like **`Failed to parse schedule data`**.

##### Task Test 7 – Instructor upload to student endpoint

1. Open your terminal.  
2. Paste the following to log in as an **instructor** and save the cookie:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/login.php' \
  -H 'Content-Type: application/json' \
  -d '{"email":"testinstructor@buffalo.edu","password":"password"}' \
  -c instructor_cookies.txt -v
```

3. Verify **200**, **Set-Cookie** / **auth_token** / **HttpOnly**, and `"success":true`.  
4. Paste the following to call the **student** upload endpoint with the instructor cookie:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/upload_student_schedule.php' \
  -F "schedule_file=@${REPO}/backend/test/work_schedule.csv" \
  -b instructor_cookies.txt -v
```

5. Verify HTTP status is **403 Forbidden** and the body is valid JSON with an error like **`Endpoint restricted to student accounts`**.

---

## 5. Mapping to frontend vs backend (Lecture 05 & 07)

The course does **not** use “frontend test” and “backend test” as separate exam labels; it uses **acceptance** (whole story, client-facing) vs **task** (developer slice). Practically:

### Acceptance tests (whole user story — “E2E” from the user’s eyes)

- Flow through **real pages** (links in the test script).  
- Check **visible results** and behavior for happy + alternate paths.  
- Often crosses **UI + API + DB**; that’s expected for “story complete.”

### Task tests — **Static UI** (Lecture 07)

For Figma/HTML/UI work, specify:

- File/class/constant locations  
- Important widgets, **IDs**, names  
- **Default values** shown  

For **paste-ready browser scripts** (what the tester does in Chrome/Safari/Firefox), use **Aptitude** app URLs and the project format in **section 5b** (heading line, “Click this link…”, login steps, **Verify** lines, **Logout**).

### Task tests — **Databases** (Lecture 07)

- Table names; **column names and types**  
- Files that **create** schema  
- **Test data** used to initialize or verify rows  

### Task tests — **Backend HTTP APIs** (`curl`)

- Use **Aptitude** API URLs (see **section 4**).  
- Prefer **paste-ready `curl` commands** with explicit **verify** steps (status, headers, JSON).  
- Multiple curls in one numbered task test are fine when they are one flow (login → authenticated call).  
- Cover **happy path** and **failure** paths exhaustively for the branches your endpoint implements (see **section 4**, “Backend task tests: `curl`…”).

### Task tests — **Front-end vs back-end split** (Lecture 05)

Separating **UI tasks** from **API/DB tasks** is a **best practice** so each layer has its own task tests (mock or stub the other side when needed), then **acceptance tests** prove the full story once integrated.

---

## 5b. Frontend browser task tests (format)

These are **developer-facing task tests**: you exercise the **real UI** in a browser using **Aptitude** URLs (same host as backend task tests in **section 4**). They differ from **section 2b** user-story acceptance tests, which use **Cattle**, start with **VPN/eduroam**, and use headings **Test 1** / **Test 2** only (no em-dash titles).

### Heading line

Use an **em dash** and a clear title, and name the **role** in parentheses at the end:

```text
Test N — <Short description of what you are checking> (<Student or Instructor>)
```

Examples: `Test 1 — Nav Bar and Weekly Academic Schedule Are Visible After Login (Instructor)`.

### First step: open the app

Always start with **one** line that gives the full URL (hash routes included for the SPA):

```text
Click this link to open the webpage: https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/#/homepage
```

Swap `#/homepage` for the route you are testing (`#/my-performance`, etc.) when the test is not the home page.

### Login block (repeat for each test that needs a fresh session)

Write in **plain, physical** language so a non-technical reader can follow:

1. Describe what appears (**login page**, **two white input boxes**, **Login** button).  
2. **Click** the first box labeled **Email address**, **type** the exact email.  
3. **Click** the second box labeled **Password**, **type** the password.  
4. **Click** the button labeled **Login**.

Use the accounts your seed data documents (for example `testinstructor@example.com` / `password`).

### Verify lines

Each **Verify** should name **one** observable thing: layout (dark blue bar, **Wellness Hub**), **presence** or **absence** of widgets (instructors **do not** see student-only links), exact **titles**, **legend** items, **column** headers, **hover** behavior (cursor, color change), **seed-dependent** lines (“If your database matches the instructor seed, verify …”).  
Use **do not** / **do** explicitly for role differences.

### End every flow that logged in

End with **Logout** and confirm return to the **login** page (two white boxes visible). Add one sentence that the session is cleared so the **next** test starts clean.

### Optional: separate tests with browser Developer Tools

Add **additional, independent** tests (still numbered **Test N — …**) that use **Developer Tools** when you need to go beyond what is visible:

- **Network** — Request/response status for API calls, failed fetches, CORS.  
- **Console** — No unexpected errors; note allowed warnings if any.  
- **Application / Storage** — Cookies or local storage only if your rubric expects it.  
- **Responsive / device toolbar** — Layout at narrow widths if the story requires it.

Keep DevTools tests **their own** numbered tests with explicit steps (“Open DevTools → Network tab → …”) so manual UI tests stay readable for everyone.

### Example: Instructor home (two tests)

The following illustrate the **full** style (link, login, verifies, logout). Adjust copy if your build’s labels or seed data differ.

**Test 1 — Nav Bar and Weekly Academic Schedule Are Visible After Login (Instructor)**

```text
Click this link to open the webpage: https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/#/homepage
You will see a login page with two white input boxes and a Login button below them.
Click inside the first white input box labeled Email address and type: testinstructor@example.com
Click inside the second white input box labeled Password and type: password
Click the button labeled "Login".
Verify that a new page loads — this is the Home page (the address bar should show …/homepage).
Verify that a dark blue bar is visible across the very top of the page with the words "Wellness Hub" on the left side.
Verify that you do not see nav links labeled "My Performance", "Work Schedule", "Settings", "Piazza", or "Schedule Upload" in that bar (instructors are not given those student links).
Verify that your email address appears on the dark blue bar (or next to it) toward the right.
Verify a white "Logout" button is on the far right of the dark blue bar — move your mouse over it and verify its color or style changes slightly.
Verify you do not see a white box titled "Weekly Stress Forecast" (that widget is for students only).
Verify you do see a section titled "Weekly Academic Schedule" with subtitle text that includes "Active teaching blocks and consultation windows for the week shown."
Verify a week range line is visible between "Previous" and "Next" buttons (for example a month and date range).
Verify a small legend shows "IN-CLASS" and "OFFICE HOURS" with matching color swatches.
Verify the main schedule area shows five column headers labeled Mon, Tue, Wed, Thu, Fri (with dates under them), not seven weekend columns.
Click the white "Logout" button on the far right of the dark blue bar — verify the page returns to the login page with the two white input boxes visible. This clears your session so the next test starts fresh.
```

**Test 2 — Course Cards and Aggregated Upcoming Deadlines Are Visible After Login (Instructor)**

```text
Click this link to open the webpage: https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/#/homepage
You will see a login page with two white input boxes and a Login button below them.
Click inside the first white input box labeled Email address and type: testinstructor@example.com
Click inside the second white input box labeled Password and type: password
Click the button labeled "Login".
Verify that a new page loads — this is the Home page.
Verify a section titled "Current Courses" is visible with a dark blue "+" button on the right — hover over the "+" and verify its color or style changes.
Verify a white course card shows "CSE 442", "Database Systems", a line that starts with "Next class:", a blue progress bar, "Course Progress", and "45%" — move the mouse over the card and verify it looks clickable (for example pointer cursor or hover styling).
Verify a second white course card shows "CSE 101", "Introduction to Programming", a line that starts with "Next class:", a blue progress bar, and "60%" — hover over that card the same way.
Verify each course card has a small delete (trash) icon in the corner for instructor use — do not click it unless you intend to delete a course.
Verify on the right side of the layout (or below the main column on a narrow window) there is an "Upcoming Deadlines" section with a legend: green — "Lighter expected stress", yellow — "Moderate", red — "Heavier expected stress".
Verify the deadline list shows multiple rows, each with a colored dot, an assignment title, a course code line, and a date line with a calendar icon (dates are week-based; they appear like "Mar 24 · 5:00 PM" rather than fixed calendar dates from last year).
If your database matches the instructor seed, verify "Grade Homework 3" appears with a red dot and "CSE 442".
If your database matches the instructor seed, verify "Office Hours - CSE 101" appears with a yellow dot and "CSE 101".
Verify deadlines for CSE 442 and CSE 101 appear together in one "Upcoming Deadlines" list (aggregated across the courses you teach).
Click the white "Logout" button on the far right of the dark blue bar — verify the page returns to the login page with the two white input boxes visible. This clears your session so the next test starts fresh.
```

---

## 6. Quick checklist

### User story

- [ ] Role / action / **observable** outcome filled in.  
- [ ] Outcome is something a tester could **verify** without reading code.  
- [ ] **Acceptance tests** exist (confirmation)—not only the story sentence.

### Acceptance tests

- [ ] Steps + links; **inputs** and **outputs** exact where it matters.  
- [ ] **Happy path** + several **alternate paths**.  
- [ ] Error/empty/invalid cases have expected behavior.  
- [ ] For this course’s **user-story** cards on Cattle: follow **section 2b** (step 1 = VPN/eduroam, Cattle URLs, step 2 = open the page, headings **Test 1** / **Test 2** / … only, wording a non-technical reader can follow).

### Tasks & task tests

- [ ] Each task has tests that meet the **four conditions** where possible.  
- [ ] UI tasks: widgets, IDs, defaults, files.  
- [ ] Frontend **browser** task tests: **Aptitude** URLs; follow **section 5b** (**Test N — Title (Role)**, “Click this link…”, explicit login steps, **Verify** lines, **Logout**); add separate **DevTools** tests when you need Network/Console/responsive checks.  
- [ ] DB tasks: tables, columns, migrations, seed data.  
- [ ] Backend API tasks: **Aptitude** **`curl`** task tests with expected HTTP status + JSON; **exhaustive** coverage of success and failure modes where practical (see **section 4**).  
- [ ] Enough **breadth** (boundaries, branches) to justify trust.

---

## 7. References (lecture PDFs in repo)

| Lecture | File (in `documents/`) | Focus |
|---------|-------------------------|--------|
| 02 | `Lecture02-2.pdf` | Requirements, user story template, observable outcomes |
| 05 | `Lecture05-5.pdf` | Scrum, 3 Cs, backlog vs sprint, stories vs tasks, testing column on board |
| 06 | `Lecture06-4.pdf` | Acceptance tests, happy/alternate paths, good test writing |
| 07 | `Lecture07-3.pdf` | Task tests, four conditions, UI/DB task tests, automation vs manual |

Also follow your team’s **Development Standards** and **rubric** for card format and required fields.
