# Forum — manual frontend tests (rewritten for this app + DevTools)

The live UI uses **`forum_posts.php`** (GET list, **POST** JSON `{ course_id, title, body }`), not **`create_post.php`**. The **Create Post** block is on the **forum page** (not a separate modal). Success text is **`Post created successfully.`** Errors use JSON **`message`** (the UI does **not** read **`error`**). Post cards use **`post.body`**, **`post.author_name`**, **`created_at`**.

**Login:** `https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/#/login`  
**Instructor:** `testinstructor@example.com` / `password`  
**Student (matches Postman / forum tests in repo):** `sp4test@buffalo.edu` / `password4`  
**Forum:** open a course → **Open Forum** → `#/course/<slug>/forum`

### Preparing the Network tab (do this whenever a test says to use DevTools / Network)

1. Open Chrome **DevTools**: press **F12** (Windows/Linux) or **Cmd+Option+I** (macOS), or menu **⋮ → More tools → Developer tools**.
2. Click the **Network** tab (top row of DevTools next to Elements, Console, etc.).
3. Enable **Preserve log** (checkbox in the Network toolbar). When it is **on**, navigating inside the SPA (e.g. **Back to Course** then **Open Forum** again) **does not wipe** the request table—so you can still see whether a **`forum_posts.php`** **POST** happened earlier or only **GET**s ran.
4. In the **Filter** box above the request table (sometimes labeled “Filter” with a funnel icon), type **`forum_posts`**. Chrome then shows only requests whose URL contains that substring—typically **`forum_posts.php?course_id=…`** (**GET**, load posts) and **`forum_posts.php`** (**POST**, create post)—and hides noise (fonts, `courses.php`, static assets) unless their URLs also match the filter.
5. **Optional:** Click **Clear** (circle with slash) before a scenario so the waterfall starts empty and any new **`forum_posts.php`** row is obvious.

### Local Overrides (only when a test mocks `forum_posts.php`)

1. In the **Network** tab, click **Enable local overrides** (or open **⋮ → Overrides**), choose a folder on disk, and leave overrides **enabled** while you edit mock responses.

---

## Test 1 – Full authenticated path: login as instructor, create valid forum post, verify success

1. Ensure you are connected to eduroam or using the UB VPN ([VPN guide](https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html)).
2. Open this Postman workspace: `https://go.postman.co/workspace/30c1be4a-2336-4d84-996b-27560d37dba8`.
3. Open the collection titled **Creating forum post**.
4. Open your terminal.
5. Run **POST 1a Login (instructor)** to log in and save the auth cookie:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/login.php' -H 'Content-Type: application/json' -d '{"email":"testinstructor@example.com","password":"password"}' -c cookies.txt -v
```

6. Verify HTTP response status is `200`, the response includes a `Set-Cookie` header for `auth_token` with `HttpOnly`, and the body contains `"success":true`.
7. In the same terminal, run **POST 1b Create forum post**:

```bash
curl -X POST 'https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api/forum_posts.php' -H 'Content-Type: application/json' -d '{"course_id":1,"title":"Welcome to Week 1","body":"Please introduce yourself and share one course goal."}' -b cookies.txt -v
```

8. Verify HTTP response status is `200` (or `201`), and the body is valid JSON with `success: true` and a message like `"Post created successfully"`.

---

## Test 2 — Finds bug if the created post does not appear on the forum feed

1. Ensure you are connected to eduroam or using the UB VPN ([VPN guide](https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html)).
2. Open this Postman workspace: `https://go.postman.co/workspace/30c1be4a-2336-4d84-996b-27560d37dba8`.
3. Open the collection titled **Creating forum post**.
4. Log in as **`sp4test@buffalo.edu`** / **`password4`** (or another account that can **Open Forum** for a course). Confirm homepage loads.
5. Follow **Preparing the Network tab** above; enable **Local Overrides**.
6. Override **`forum_posts.php`** **GET** (`?course_id=…`) with status **200** and body **`{"posts":[]}`** so the feed starts empty.
7. Override **`forum_posts.php`** **POST** with status **201** and body:

```json
{"success":true,"post":{"id":9002,"title":"Independent Test Post","body":"This should appear in the feed immediately.","author_name":"Test Instructor","created_at":"2026-04-19T16:40:00.000Z"}}
```

8. Open **Open Forum** for a course; reload once if needed.
9. **Title:** **`Independent Test Post`**. **Post:** **`This should appear in the feed immediately.`** (must match **`post.body`** in the mock).
10. Click **Create Post**.
11. **Do not** reload the tab; scroll to **Posts**.
12. Confirm a new card shows **that title** and **that body**, and the **green** success text is visible.

---

## Test 3 — Finds bug if the system allows saving a post with a too-short title

*(Blank title is usually blocked by HTML **`required`** before JavaScript runs. This test uses a **too-short** title so the app’s **React** check runs. No override is required; you **prove** no request with **Network**.)*

1. Ensure you are connected to eduroam or using the UB VPN ([VPN guide](https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html)).
2. Open this Postman workspace: `https://go.postman.co/workspace/30c1be4a-2336-4d84-996b-27560d37dba8`.
3. Open the collection titled **Creating forum post**.
4. Log in as **`testinstructor@example.com`** / **`password`**; open **Open Forum**.
5. Follow **Preparing the Network tab** above, then click **Clear** in the Network toolbar.
6. **Title:** **`ab`** (exactly 2 characters). **Post:** at least 10 characters, e.g. **`This post has a short title test.`**
7. Click **Create Post**.
8. In **Network**, confirm **no** **`forum_posts.php`** **POST** appears (validation stops before `fetch`).
9. Confirm a **red** line: **`Title must be at least 3 characters.`**
10. Confirm **no** new post card appears; the form stays on the same page with fields still filled so the user can fix the title.

---

## Test 4 — Finds bug if the system allows saving a post with blank content

This app has **no** “Create Post **modal**” — the form is **on the forum page**. The submit control is **Create Post** (not “Submit”). The browser talks to **`forum_posts.php`** (**POST** JSON with `body`, not `content`). The UI shows errors from **`message`** only (**`error` is ignored**). Empty **Post** is usually stopped by HTML **`required`** before any network call; a **too-short** body (1–9 characters after trim) is rejected in React with **`Post content must be at least 10 characters.`** — that is the string to expect, **not** “Post content cannot be blank.”

1. Ensure you are connected to eduroam or using the UB VPN ([VPN guide](https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html)).
2. Open this Postman workspace: `https://go.postman.co/workspace/30c1be4a-2336-4d84-996b-27560d37dba8`.
3. Open the collection titled **Creating forum post**.
4. Open `https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/#/login`.
5. Sign in as **`sp4test@buffalo.edu`** / **`password4`** (use this if **`teststudent@example.com`** is not on Aptitude).
6. Confirm you reach the homepage (`#/homepage` or equivalent).
7. Follow **Preparing the Network tab** above.
8. Open a course → **Open Forum**.
9. **Title:** **`Valid Title`** (≥3 characters).
10. Leave **Post** completely **empty**.
11. Click **Create Post**.
12. In **Network**, confirm **no** **`forum_posts.php`** **POST** (nothing should be sent while the body is empty / blocked).
13. Confirm **no** new row under **Posts** and no green **Post created successfully.**  
    *(Often the browser shows its own “please fill out this field” on the **Post** field because of **`required`** — that still means the post was not saved.)*
14. **Title:** still **`Valid Title`**. **Post:** type exactly **`Ninechars`** (9 letters — too short for the app rule).
15. Click **Create Post** again.
16. In **Network**, confirm again **no** **`forum_posts.php`** **POST**.
17. Confirm a **red** line under the form: **`Post content must be at least 10 characters.`**
18. Confirm **no** new post card; you stay on the forum page with the form still there so the user can fix the body.

**Optional (DevTools Local Override):** To prove the **red** banner reads **`message`** from a failed API response, override **POST** **`forum_posts.php`** to **422** with **`{"success":false,"message":"Post content must be at least 10 characters"}`**, then submit with a **valid** title and **valid** long body so a real **POST** fires — you should see that same **red** text and **no** new post. Remove the override afterward.

---

## Test 5 — Finds bug if unsaved post draft persists after leaving the page

The **Create Post** UI is **on the forum page** (not a modal). There is **no** **Cancel** button and **no** **“X”** to close a dialog — to “leave” without saving, use **Back to Course** and open the forum again.

1. Ensure you are connected to eduroam or using the UB VPN ([VPN guide](https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html)).
2. Open this Postman workspace: `https://go.postman.co/workspace/30c1be4a-2336-4d84-996b-27560d37dba8`.
3. Open the collection titled **Creating forum post**.
4. Open `https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/#/login`.
5. Sign in: **Email** `testinstructor@example.com`, **Password** `password`.
6. Confirm navigation to the homepage (`#/homepage` or equivalent).
7. Follow **Preparing the Network tab** above (optional for this test, but it makes it easy to confirm **no** **`forum_posts.php`** **POST** was sent for the draft).
8. Open a course from the UI, then click **Open Forum** (you should see **Create Post** with **Title** and **Post** fields on the same page).
9. In **Title**, type: **`Temporary Draft Title`**.
10. In **Post**, type: **`This text should be discarded.`**
11. **Do not** click **Create Post** (do not submit).
12. Click **Back to Course** (link/button at the top of the forum page — **not** Cancel / **X**, which this UI does not provide).
13. Open **Open Forum** again for the **same** course.
14. Confirm **Title** and **Post** are **completely empty** (draft did not persist).
15. In **Network**, confirm there was **no** **`forum_posts.php`** **POST** while you typed the draft (only a **`forum_posts.php`** **GET** when the forum reloaded is expected).

---

## Test 6 — Finds bug if malicious scripts can be injected through forum post fields

The forum UI talks to **`forum_posts.php`**, not **`create_post.php`**. There is **no** separate **modal** — **Create Post** is the submit button on the forum page. Overrides must use valid JSON with **`post.body`**, **`post.author_name`**, and **`post.created_at`** (ISO). The list renders **`post.title`** as **text** (React), so script tags must **not** execute as JS.

1. Ensure you are connected to eduroam or using the UB VPN ([VPN guide](https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html)).
2. Open this Postman workspace: `https://go.postman.co/workspace/30c1be4a-2336-4d84-996b-27560d37dba8`.
3. Open the collection titled **Creating forum post**.
4. Open `https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/#/login`.
5. Sign in as **`sp4test@buffalo.edu`** / **`password4`** (use this on Aptitude; **`teststudent@example.com`** may not exist unless your DB has that user).
6. Confirm navigation to the homepage (`#/homepage` or equivalent).
7. Follow **Preparing the Network tab** above; enable **Local Overrides** (see **Local Overrides** subsection).
8. Open a course → **Open Forum**.
9. In **Network**, find a **`forum_posts.php`** request, **right‑click** → **Override content** (Chrome). Configure the **POST** override (not GET) for **`forum_posts.php`**.
10. Set response status **201** and paste this **complete** JSON (note **`body`** / **`author_name`** / **`created_at`** — not `content` / `author` / `timestamp`):

```json
{"success":true,"post":{"id":9003,"title":"<script>alert('XSS')</script>","body":"Checking for safe display in the UI.","author_name":"Test Student","created_at":"2026-04-19T16:45:00.000Z"}}
```

*(Optional alternate mock: put HTML entities in **`title`** in the JSON if you want to simulate an escaped string from a server; the card should still show **readable** angle brackets / script text, not an executed script.)*

11. **Save** the override file; **reload** the forum tab if Chrome does not pick up the rule immediately.
12. In the **Create Post** form on the same page (**not** a modal), set **Title** to **`<script>alert('XSS')</script>`** and **Post** to **`Checking for safe display in the UI.`** (must match **`post.body`** in the mock so the card matches your intent).
13. Click **Create Post** (not labeled “Submit”).
14. Confirm **no** JavaScript **`alert`** dialog appears.
15. Under **Posts**, confirm the new card’s title shows the **literal** characters **`<script>alert('XSS')</script>`** (or the entity-decoded equivalent), not a blank title and not a running script.
16. In **Network**, click the **POST** → **Response** tab: confirm your JSON is what was returned; the browser must not have executed the script from that response body alone.

---

## Test 7 — Finds bug if users can create a forum post outside their enrolled course

**Reality check:** The forum page always sends **`course_id`** for the **course you opened** from **`courses.php`**. You usually **cannot** pick a different course’s id from the UI alone. To test **“not allowed to post here”** in a **repeatable** way without depending on roster edge cases, use **Chrome Local Overrides** on **`forum_posts.php`** **POST** (not **`create_post.php`** — this app does not call that URL). The red banner reads **`payload.message`** only — put your sentence in **`message`**, not **`error`**.

1. Ensure you are connected to eduroam or using the UB VPN ([VPN guide](https://www.buffalo.edu/ubit/service-guides/connecting/vpn/computer.html)).
2. Open this Postman workspace: `https://go.postman.co/workspace/30c1be4a-2336-4d84-996b-27560d37dba8`.
3. Open the collection titled **Creating forum post**.
4. Open `https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/#/login`.
5. Sign in as **`test1@buffalo.edu`** / **`Test1pass!`** if that user exists on Aptitude and can open the app; otherwise use **`sp4test@buffalo.edu`** / **`password4`** or **`testinstructor@example.com`** / **`password`** — the override below still drives the **same** UI error path.
6. Confirm navigation to the homepage (`#/homepage` or equivalent).
7. Follow **Preparing the Network tab** above; enable **Local Overrides**.
8. Open a course → **Open Forum** (inline **Create Post** form — **no** modal).
9. In **Network**, **right‑click** a **`forum_posts.php`** row → **Override content**. Target the **POST** handler for **`forum_posts.php`**.
10. Set response status **403 Forbidden** (or **404** if you prefer). Paste **valid JSON** using **`message`** (do **not** rely on **`error`** — the UI ignores it):

```json
{"success":false,"message":"You do not have permission for this course forum."}
```

11. **Save** the override; **reload** the forum page so the rule applies.
12. Enter a valid **Title** (≥3 characters) and **Post** (≥10 characters), then click **Create Post** (not “Submit”).
13. In **Network**, select the **POST** → **Headers** shows **403** (or **404**); **Response** shows your JSON.
14. Confirm a **red** error line under the form: **`You do not have permission for this course forum.`** (exactly the **`message`** string).
15. Confirm **no** new post appears in **Posts** for that attempt.
16. Confirm the button returns from **Posting…** to **Create Post** and is clickable again (not stuck — user sees a handled rejection, not a crash).
17. Remove or disable the override when finished.

**Optional (no DevTools):** If **`test1@buffalo.edu`** truly has **no** access to a given course but can still open a forum URL (unlikely in this SPA), a **real** **403/404** from **`forum_posts.php`** would also show via **`message`** — use that only if you can reproduce it reliably.

---

## Quick reference

| Old / generic name | This app |
|--------------------|----------|
| `create_post.php` | **`forum_posts.php`** |
| `content` / `author` / `timestamp` | **`body`** / **`author_name`** / **`created_at`** (ISO) |
| `error` field | **`message`** (required for red banner) |
| Modal + Cancel | Inline form; **Back to Course** for draft test |
| “Submit” | **Create Post** button |
