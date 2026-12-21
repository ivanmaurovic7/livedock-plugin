---
name: publish-app
description: Put an app online with LiveDock, update a live app, or check on one. Use when the user wants to publish, deploy, host, share or "put online" an app they built with Claude, publish changes to a live app, give a live app MCP tools, or asks why a published app is down.
---

# Publish an app with LiveDock

LiveDock runs the user's app on their own private server with HTTPS, nightly backups and an address they can share. Two connectors come with this plugin:

- **livedock-publish** runs on the user's computer (Cowork and Claude Code). It reads the app folder and publishes it.
- **livedock** is the LiveDock connector (all apps, including chat). It lists apps, shows status and logs, and exposes each published app's own tools, named `<app>__<tool>`.

## First time

1. If a call says the user is not signed in, call `livedock_sign_in`. A browser window opens; ask the user to sign in with Google and click **Connect**, then call `livedock_sign_in` again.
2. If `livedock_account` shows `canPublish: false`, LiveDock Cloud is not enabled for the account yet. Tell the user they can choose their own server or DigitalOcean account under **Hosting** in the dashboard (`livedock_open_dashboard`), or wait for approval.

## Publish

1. Find the folder. If the user didn't name it, call `livedock_find_projects` and confirm which one.
2. Call `livedock_publish` with the folder. Set `copy_data: true` only the first time, when the app keeps data locally (a `data/` folder, a SQLite file) that should go with it.
3. The first publish creates the server and can take a few minutes. If you get a `job_id`, follow it with `livedock_job_status` until it is done.
4. Reply with the address and one line on what happened. Don't paste the whole log.

If the app has no `livedock.json`, `livedock_publish` creates one. To review it first, call `livedock_prepare`.

## Publish changes

The user tries changes on their own computer first. Publishing again replaces the live version: LiveDock backs up the data first, and if the new version doesn't start, the previous one stays online. Say so in one line when it matters.

## Give the app tools for Claude

After an app is live, offer to add MCP tools so Claude can work with it (for example "add a client" in an accounting app):

1. Read the code with `livedock_read_project` and `livedock_read_file`.
2. Design a few clear tools that call the app's existing API routes, and save them with `livedock_save_config`.
3. Publish again. The tools then appear in the **livedock** connector as `<app>__<tool>`.

If a tool returns `pending_approval`, the user has set it to "Ask me": ask them to approve it in the LiveDock dashboard, then check the result with that app's `livedock_check_request` tool.

## When something is wrong

- App down or erroring: `livedock_status`, then `livedock_logs`. Explain the cause in plain words and fix the code locally before publishing again.
- Permissions, approvals, backups, custom domains and private access live in the dashboard: `livedock_open_dashboard`.

## Don't

- Don't add secrets to the app's code or `livedock.json`. LiveDock leaves `.env` files out when it publishes.
- Don't publish a folder the user hasn't confirmed.
- Never ask the user to paste passwords or tokens into the chat.
