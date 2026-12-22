---
name: livedock
description: Publish apps the user built with Claude to LiveDock and work with them once live. Use when the user wants to publish, deploy, host, share or "put online" an app, publish changes to a live app, or asks about their live apps, why one is down, its logs, rolling back, pending approvals, or wants to use a live app's own tools (named like accounting__create_client).
---

# LiveDock

LiveDock runs the user's apps on their own private server, with nightly backups and a public page they can share. The **livedock** connector publishes apps, lists them, shows status and logs, and exposes each published app's own tools, named `<app>__<tool>`.

## Publish an app (or publish changes)

Publishing sends the app's folder to LiveDock, so you need to be able to read that folder. In Claude, the user adds the app's folder to the chat; if you cannot see the files, ask them to add it. In Claude Code, it is the project folder.

Confirm which folder to publish before you start. Then:

1. **Pick the app name.** Use the folder's name in lowercase, with dashes instead of spaces (2 to 31 letters, digits or dashes, starting with a letter). If the folder already has LiveDock settings with a name, LiveDock uses that one instead.

2. **Pack the folder** into one compressed archive of its contents, with the files at the top level. Leave out installed dependencies, version control data, secret files and the app's data folders. LiveDock also removes these on its side.

3. **Upload it.** Call `livedock_upload_start` and send the archive the way its reply describes. Its reply gives two ways; use the second when the first one cannot reach LiveDock from where you run commands.

4. **Publish.** Call `livedock_publish` with the upload and the app name. It waits about 45 seconds. If it returns a `job_id`, follow it with `livedock_job_status` until it is done. The first publish creates the user's server and takes a few minutes.

5. **Reply** with where the app is live and one line on what happened. Don't paste the whole log.

6. If the reply includes settings to save, save them in the app folder as it says, so the next publish keeps the same name and settings.

### The app's data on the first publish

If the app keeps data in its folder and this is its first publish, ask whether to copy that data to the server. If yes, pack only the data folders into a second archive, upload it the same way with `kind` set to `data`, and pass it as `data_upload_id` to `livedock_publish`. Data is copied only when the server has none yet, so publishing changes never overwrites live data.

### Publishing changes

Publishing again replaces the live version. LiveDock backs up the data first, and if the new version doesn't start, the previous one stays online. Say so in one line when it matters, and suggest the user tries changes on their own computer first.

## Give a live app tools for Claude

After an app is live, offer to add tools so Claude can work with it (for example "add a client" in an accounting app). Read the app's code, add the tools to the app's LiveDock settings, and publish again. After that publish, the tools appear in the **livedock** connector as `<app>__<tool>`. Write tools ask the owner first until the user changes that in the LiveDock dashboard.

## Check on an app

- List apps with `livedock_list_apps`.
- App down or erroring: `livedock_status`, then `livedock_logs`. Explain the cause in plain words, and fix the code in the folder before publishing again.
- If a recent version broke the app, offer `livedock_rollback`, and say which version it goes back to before calling it.

## Use an app's tools

Call the app's own tools (for example `accounting__find_clients`). If a tool returns `pending_approval`, the user has set it to "Ask me": ask them to approve it in the LiveDock dashboard, then check the result with that app's `livedock_check_request` tool. `livedock_pending_approvals` lists what is waiting.

## Don't

- Don't publish a folder the user hasn't confirmed.
- Don't put secrets in the app's code or settings, and leave secret files out of the archive.
- Don't roll back or change settings without the user's go-ahead.
- Never ask the user to paste passwords or tokens into the chat.
