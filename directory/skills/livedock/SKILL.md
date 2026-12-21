---
name: livedock
description: Work with apps published on LiveDock. Use when the user asks about their live apps, why an app is down, its logs, rolling back, pending approvals, or wants to use a live app's own tools (named like accounting__create_client). Also use when they want to publish or put an app online with LiveDock.
---

# LiveDock

LiveDock runs the user's apps on their own private server with HTTPS, nightly backups and an address they can share. The **livedock** connector lists their apps, shows status and logs, and exposes each published app's own tools, named `<app>__<tool>`.

## Check on an app

- List apps with `livedock_list_apps`.
- App down or erroring: `livedock_status`, then `livedock_logs`. Explain the cause in plain words.
- If a recent version broke the app, offer `livedock_rollback`, and say which version it goes back to before calling it.

## Use an app's tools

Call the app's own tools (for example `accounting__find_clients`). If a tool returns `pending_approval`, the user has set it to "Ask me": ask them to approve it in the LiveDock dashboard at https://livedock.app, then check the result with that app's `livedock_check_request` tool. `livedock_pending_approvals` lists what is waiting.

## Publish an app or changes

Publishing reads the app folder on the user's computer, so it needs the LiveDock desktop extension in the Claude desktop app. If its `livedock_publish` tool isn't available, tell the user to download it from https://livedock.app/download/livedock.mcpb, double-click the file to add it to Claude, and ask again.

## Don't

- Don't roll back or change settings without the user's go-ahead.
- Never ask the user to paste passwords or tokens into the chat.
