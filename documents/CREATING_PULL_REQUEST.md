# Creating a Pull Request Guide

This guide explains how to create a pull request to merge your completed task branch back into the `dev` branch.

## Prerequisites

- ✅ All task tests passing
- ✅ Code committed to your branch
- ✅ Branch pushed to remote repository

## Step-by-Step Process

### Step 1: Verify Your Work is Complete

Make sure:
- [ ] All tests pass:
 

**Check status:**
```bash
git status
git log --oneline -3
```

### Step 2: Push Your Branch (if not already pushed)

If you have uncommitted changes or unpushed commits:

```bash
# Add all changes
git add .

# Commit changes
git commit -m "Complete task: Setup backend server PHP connection"

# Push to remote
git push origin 13-setup-backend-server-PHP-connection
```

### Step 3: Create Pull Request on GitHub

#### Option A: Using GitHub Web Interface (Recommended)

1. **Go to your repository on GitHub:**
   - Navigate to: https://github.com/cse442-software-engineering-ub/s26-gradea1

2. **You should see a banner at the top** saying:
   ```
   "13-setup-backend-server-PHP-connection had recent pushes"
   [Compare & pull request] button
   ```
   - Click the **"Compare & pull request"** button

3. **If you don't see the banner:**
   - Click the **"Pull requests"** tab
   - Click **"New pull request"** button
   - Set **base:** `dev` (the branch you're merging INTO)
   - Set **compare:** `13-setup-backend-server-PHP-connection` (your branch)
   - Click **"Create pull request"**

4. **Fill out the Pull Request form:**
   - **Title:** `Setup backend server PHP connection`
   - **Description:** 
     ```markdown
     ## Task Completion
     - ✅ Test 1: Local environment connection passes
     - ✅ Test 2: Aptitude server connection passes
     - ✅ Test 3: Security test (no credential leakage) passes
     
     ## Changes Made
     - Created `backend/db_connection.php` with environment detection
     - Added security measures to prevent credential leakage
     - Created SQL setup documentation
     - Created Aptitude connection guide
     
     ## Files Changed
     - `backend/db_connection.php` - Database connection script
     - `documents/SQL_SETUP.md` - SQL setup instructions
     - `documents/APTITUDE_CONNECTION.md` - Server connection guide
     ```

5. **Review the changes:**
   - Check the "Files changed" tab to verify all changes are correct
   - Make sure no sensitive information is exposed

6. **Create the pull request:**
   - Click **"Create pull request"**

#### Option B: Using GitHub CLI (if installed)

```bash
gh pr create --base dev --head 13-setup-backend-server-PHP-connection --title "Setup backend server PHP connection" --body "Task completed with all tests passing"
```

### Step 4: Move Task Card to "Completed"

The task card is likely in one of these places:

#### If using GitHub Projects:

1. Go to your repository on GitHub
2. Click the **"Projects"** tab
3. Find your project board
4. Locate the card for task `13-setup-backend-server-PHP-connection`
5. Drag the card from its current column (e.g., "In Progress") to the **"Completed"** column

#### If using GitHub Issues:

1. Go to your repository
2. Click **"Issues"** tab
3. Find issue #13 (or the corresponding issue)
4. If there's a project board linked, the card should move automatically when you close the issue
5. Or manually move it in the Projects tab

#### If using other project management tools:

- **Jira/Linear/Asana:** Find the task card and move it to "Done" or "Completed" status
- **Trello:** Drag the card to the "Completed" list
- **Notion:** Update the task status to "Completed"

### Step 5: Request Review (if required)

If your team requires code reviews:

1. In the pull request, click **"Reviewers"** on the right sidebar
2. Add team members who should review your code
3. Wait for approval before merging

### Step 6: Merge the Pull Request

Once approved (or if no review is required):

1. Go to your pull request page
2. Click **"Merge pull request"** button
3. Choose merge type:
   - **"Create a merge commit"** - Preserves full history (recommended)
   - **"Squash and merge"** - Combines all commits into one
   - **"Rebase and merge"** - Linear history
4. Click **"Confirm merge"**

### Step 7: Clean Up

After merging:

1. **Delete the branch** (optional but recommended):
   - On the PR page, click **"Delete branch"** button
   - Or manually: `git push origin --delete 13-setup-backend-server-PHP-connection`

2. **Switch back to dev branch locally:**
   ```bash
   git checkout dev
   git pull origin dev
   ```

3. **Delete local branch** (optional):
   ```bash
   git branch -d 13-setup-backend-server-PHP-connection
   ```

## Handling Bugs After Merge

If a bug is found after merging:

1. **Create a new branch from dev:**
   ```bash
   git checkout dev
   git pull origin dev
   git checkout -b fix/13-backend-connection-bug
   ```

2. **Fix the bug and commit:**
   ```bash
   # Make your fixes
   git add .
   git commit -m "Fix: [describe the bug fix]"
   git push origin fix/13-backend-connection-bug
   ```

3. **Create a new pull request:**
   - Same process as above
   - Reference the original PR/issue in the description
   - Example: "Fixes bug found in #13 - [description]"

## Pull Request Best Practices

- ✅ Write clear, descriptive titles
- ✅ Include a detailed description of changes
- ✅ Reference related issues/tasks
- ✅ List all tests that pass
- ✅ Request reviews from teammates
- ✅ Respond to review comments promptly
- ✅ Keep PRs focused on a single task

## Quick Reference

```bash
# Check current branch
git branch --show-current

# Check status
git status

# Push branch
git push origin 13-setup-backend-server-PHP-connection

# After PR is merged, update local dev
git checkout dev
git pull origin dev
```

## Troubleshooting

### "No commits between dev and your branch"

**Solution:** Make sure you're comparing the right branches. Your branch should have commits that aren't in dev.

### "Can't create PR - branch is behind"

**Solution:** Update your branch with latest dev:
```bash
git checkout 13-setup-backend-server-PHP-connection
git merge dev
# Resolve any conflicts
git push origin 13-setup-backend-server-PHP-connection
```

### "Merge conflicts"

**Solution:** Resolve conflicts locally:
```bash
git checkout 13-setup-backend-server-PHP-connection
git merge dev
# Fix conflicts in files
git add .
git commit -m "Resolve merge conflicts"
git push origin 13-setup-backend-server-PHP-connection
```
