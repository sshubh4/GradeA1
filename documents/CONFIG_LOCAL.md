# Backend config.local.php

This document explains how local backend configuration works, especially the database password on UB servers (Aptitude/Cattle).

## What it is

- **`backend/config.local.php.example`** – A template checked into git. It defines the variable(s) your app expects for local/server-specific config (e.g. `$db_password`).
- **`backend/config.local.php`** – Your actual secret config. You create this by copying the example and filling in real values. **This file is gitignored and must never be committed.**

## Why we use it

On **Aptitude** (and Cattle), the app connects to MySQL as user `murray87` (or your team’s DB user). The password is your **8-digit person number**. We don’t put that password in code or in git. Instead we:

1. Keep a template in git: `config.local.php.example`
2. Each developer (and the server) has their own `config.local.php` with the real password
3. `db_connection.php` loads `config.local.php` when it exists and uses `$db_password` for the connection

So teammates can see *what* is configured (from the example) without ever committing the real secret.

## Setup for teammates

1. Go to the backend directory:
   ```bash
   cd backend
   ```
2. Copy the example to create your local config:
   ```bash
   cp config.local.php.example config.local.php
   ```
3. Edit `config.local.php` and set your 8-digit person number:
   ```php
   $db_password = '12345678';   // your actual 8-digit person number
   ```
4. **Do not commit `config.local.php`.** It should stay in `.gitignore`. Only the `.example` file is committed.

## How the backend uses it

- **`backend/db_connection.php`** detects when it’s running on Aptitude/Cattle (via hostname). In that case it:
  - Uses host `localhost`, user `murray87`, database `cse442_2026_spring_team_b_db`
  - Sets the password from (in order):
    1. `config.local.php` → `$db_password` (if the file exists and is non-empty)
    2. Environment variable `DB_PASSWORD` (if set)
  - If neither is set, the password is empty and the DB connection will fail (by design; we don’t hardcode it).

So for the app to work on Aptitude, you need either a valid `config.local.php` with `$db_password` set, or `DB_PASSWORD` set in the environment.

## Summary

| File                     | In git? | Purpose                                      |
|--------------------------|--------|----------------------------------------------|
| `config.local.php.example` | Yes    | Template; shows what to configure            |
| `config.local.php`       | No     | Your real secrets; never commit this file   |

Copy the example → edit with your 8-digit person number → never commit the real file.
