---
name: livedock
description: Publish apps the user built with Claude to LiveDock and work with them once live. Use when the user wants to publish, deploy, host, share or "put online" an app, publish changes to a live app, give a live app tools for Claude, or asks about their live apps, why one is down, its logs, rolling back, pending approvals, or wants to use a live app's own tools (named like accounting__create_client).
---

# LiveDock

LiveDock runs the user's apps on their own private server with HTTPS, nightly backups and an address they can share. The **livedock** connector publishes apps, lists them, shows status and logs, and exposes each published app's own tools, named `<app>__<tool>`.

## Publish an app (or publish changes)

Publishing sends the app's folder to LiveDock. You need to be able to read that folder:

- In Claude, the user adds the app's folder to the chat. If you cannot see the files, ask them to add the folder and try again.
- In Claude Code, it is the project folder.

Confirm which folder to publish before you start. Then:

1. **Check for `livedock.json`** in the folder. If it is there, it holds the app's name and settings. If it is not, choose a name for the app: 2–31 lowercase letters, digits or dashes, starting with a letter (for example from the folder name), and tell the user.

2. **Pack the folder** into a `.tar.gz` archive of its contents. Leave out dependencies, secrets and the app's data folders (the `persistent` folders in `livedock.json`, often `data`). LiveDock also strips these on its side. For example, run inside the folder:

   ```bash
   tar -czf /tmp/livedock-app.tgz --exclude=./node_modules --exclude=./.git --exclude='./.env*' --exclude=./data .
   ```

3. **Upload it.** Call `livedock_upload_start`. It returns an `upload_id` and an `upload_url`.
   - If you can run commands with internet access, send the archive with one PUT:

     ```bash
     curl -sS --fail -T /tmp/livedock-app.tgz "<upload_url>"
     ```

   - If that address cannot be reached (for example, your commands have no internet access), send the archive through the connector instead: base64-encode it, split the text into pieces of at most 60,000 characters, and call `livedock_upload_part` for each piece in order (`part` 1, 2, 3…) with the same `upload_id`. If your environment can fill a tool argument from a file, use that for `content` instead of typing the text.

4. **Publish.** Call `livedock_publish` with the `upload_id`, and with `app` set to the name when the folder has no `livedock.json`. It waits about 45 seconds. If it returns a `job_id`, follow it with `livedock_job_status` until it is done. The first publish creates the user's server and takes a few minutes.

5. **Reply** with the address and one line on what happened. Don't paste the whole log.

6. If the reply includes `livedock_json_created`, save it as `livedock.json` in the app folder, so the next publish keeps the same name and settings.

### The app's data on the first publish

If the app keeps data in its folder (a `data/` folder, a SQLite file) and this is its first publish, ask whether to copy that data to the server. If yes, pack only the data folders into a second archive (for example `tar -czf /tmp/livedock-data.tgz data`), upload it the same way with `livedock_upload_start` and `kind` set to `data`, and pass its `upload_id` as `data_upload_id` to `livedock_publish`. Data is copied only when the server has none yet, so publishing changes never overwrites live data.

### Publishing changes

Publishing again replaces the live version. LiveDock backs up the data first, and if the new version doesn't start, the previous one stays online. Say so in one line when it matters. Suggest the user tries changes on their own computer first.

## Give a live app tools for Claude

After an app is live, offer to add tools so Claude can work with it (for example "add a client" in an accounting app). Read the app's code, then add them to `livedock.json` under `mcp.tools`, and publish again. Each tool has:

- `name`, `description`, and `access`: `"read"` or `"write"`
- `input`: a JSON schema for its arguments
- `http`: `{ "method": "GET", "path": "/api/clients" }`, calling one of the app's own API routes

Write tools are set to "ask me first" on the live app until the user changes that in the dashboard. After the next publish, the tools appear in the **livedock** connector as `<app>__<tool>`.

## Check on an app

- List apps with `livedock_list_apps`.
- App down or erroring: `livedock_status`, then `livedock_logs`. Explain the cause in plain words, and fix the code in the folder before publishing again.
- If a recent version broke the app, offer `livedock_rollback`, and say which version it goes back to before calling it.

## Use an app's tools

Call the app's own tools (for example `accounting__find_clients`). If a tool returns `pending_approval`, the user has set it to "Ask me": ask them to approve it in the LiveDock dashboard at https://livedock.app, then check the result with that app's `livedock_check_request` tool. `livedock_pending_approvals` lists what is waiting.

## Don't

- Don't publish a folder the user hasn't confirmed.
- Don't put secrets in the app's code or `livedock.json`. Leave `.env` files out of the archive.
- Don't roll back or change settings without the user's go-ahead.
- Never ask the user to paste passwords or tokens into the chat.
